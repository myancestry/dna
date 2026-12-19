use std::num::NonZeroUsize;

use super::{ColumnMapping, Delimiter};
use crate::{
    Error, Result,
    model::{
        AssayAllele, Assembly, Autosome, Base, CallCoding, Genotype, InputFormat, MarkerId,
        NumericAllele, Position, Rejection, SampleId, Snp,
    },
    units::{InputByteLimit, PhredScore, ReadDepth},
};

#[derive(Clone, Debug, Default)]
pub enum SampleSelection {
    #[default]
    Single,
    Name(SampleId),
    Index(NonZeroUsize),
}

impl SampleSelection {
    pub fn choose(&self, samples: &[SampleId]) -> Result<usize> {
        match self {
            Self::Single if samples.len() == 1 => Ok(0),
            Self::Name(name) => {
                let matches: Vec<_> = samples
                    .iter()
                    .enumerate()
                    .filter(|(_, id)| {
                        *id == name
                            || id
                                .as_str()
                                .split_once(':')
                                .is_some_and(|(_, iid)| iid == name.as_str())
                    })
                    .map(|(index, _)| index)
                    .collect();

                if matches.len() == 1 { Ok(matches[0]) } else { Err(sample_error(samples)) }
            }
            Self::Index(index) if index.get() <= samples.len() => Ok(index.get() - 1),
            _ => Err(sample_error(samples)),
        }
    }
}

pub(crate) fn sample_error(samples: &[SampleId]) -> Error {
    if samples.is_empty() {
        return Error::InvalidInput("no individuals are declared in the sample metadata".into());
    }

    Error::Ambiguous {
        kind: "sample",
        option: "a single-sample file or explicit sample selection",
        choices: samples.iter().take(20).map(ToString::to_string).collect::<Vec<_>>().join(", "),
    }
}

#[derive(Clone, Debug)]
pub struct ImportOptions {
    pub format: InputFormat,
    pub assembly: Assembly,
    pub sample: SampleSelection,
    pub member: Option<String>,
    pub cols: Option<ColumnMapping>,
    pub delimiter: Delimiter,
    pub coding: Option<CallCoding>,
    pub strict: bool,
    pub include_filtered: bool,
    pub min_depth: Option<ReadDepth>,
    pub min_genotype_quality: Option<PhredScore>,
    pub max_bytes: InputByteLimit,
}

impl Default for ImportOptions {
    fn default() -> Self {
        Self {
            format: InputFormat::Auto,
            assembly: Assembly::Unknown,
            sample: SampleSelection::Single,
            member: None,
            cols: None,
            delimiter: Delimiter::Auto,
            coding: None,
            strict: false,
            include_filtered: false,
            min_depth: None,
            min_genotype_quality: None,
            max_bytes: InputByteLimit::try_from(16 * 1_024 * 1_024 * 1_024)
                .expect("nonzero constant"),
        }
    }
}

pub fn locus(
    id: &str,
    chromosome: &str,
    position: &str,
    genotype: std::result::Result<Genotype, Rejection>,
) -> std::result::Result<Snp, Rejection> {
    let chromosome = chromosome.parse::<Autosome>().map_err(|_| Rejection::NonAutosomal)?;

    let position = position.parse::<Position>().map_err(|_| Rejection::Malformed)?;

    let genotype = genotype?;

    let id: MarkerId = id.parse().unwrap_or_else(|_| {
        format!("chr{chromosome}:{position}").parse().expect("generated valid identifier")
    });

    Ok(Snp { id, chromosome, position, genotype })
}

pub fn call(alleles: &[&str], coding: CallCoding) -> std::result::Result<Genotype, Rejection> {
    if alleles.iter().any(|allele| {
        matches!(
            allele.trim().to_ascii_uppercase().as_str(),
            "" | "." | "0" | "-" | "--" | "00" | "NN" | "N" | "?" | "NC" | "NOCALL" | "NO_CALL"
        )
    }) {
        return Err(Rejection::Missing);
    }

    if alleles.len() != 2 {
        return Err(Rejection::Haploid);
    }

    if coding == CallCoding::Assay {
        let parse = |allele: &str| match allele.trim().to_ascii_uppercase().as_str() {
            "A" => Ok(AssayAllele::A),
            "B" => Ok(AssayAllele::B),
            _ => Err(Rejection::Malformed),
        };

        return Ok(Genotype::Assay([parse(alleles[0])?, parse(alleles[1])?]));
    }

    if matches!(coding, CallCoding::Auto | CallCoding::Numeric)
        && let (Some(first), Some(second)) =
            (NumericAllele::parse(alleles[0]), NumericAllele::parse(alleles[1]))
    {
        return Ok(Genotype::Numeric([first, second]));
    }

    if coding == CallCoding::Numeric {
        return Err(Rejection::Malformed);
    }

    let first = Base::parse(alleles[0]).ok_or(Rejection::NonSnp)?;
    let second = Base::parse(alleles[1]).ok_or(Rejection::NonSnp)?;

    Ok(Genotype::Dna([first, second]))
}

pub(crate) fn combined_call(
    value: &str,
    coding: CallCoding,
) -> std::result::Result<Genotype, Rejection> {
    let value = value.trim().to_ascii_uppercase();

    if value.is_empty() {
        return Err(Rejection::Missing);
    }

    if value.contains(['/', '|', ' ']) {
        return call(
            &value.split(['/', '|', ' ']).filter(|allele| !allele.is_empty()).collect::<Vec<_>>(),
            coding,
        );
    }

    if value.len() == 1 && coding == CallCoding::Iupac {
        let iupac = match value.as_str() {
            "A" => Some([Base::A; 2]),
            "C" => Some([Base::C; 2]),
            "G" => Some([Base::G; 2]),
            "T" => Some([Base::T; 2]),
            "R" => Some([Base::A, Base::G]),
            "Y" => Some([Base::C, Base::T]),
            "S" => Some([Base::C, Base::G]),
            "W" => Some([Base::A, Base::T]),
            "K" => Some([Base::G, Base::T]),
            "M" => Some([Base::A, Base::C]),
            _ => None,
        };

        if let Some(pair) = iupac {
            return Ok(Genotype::Dna(pair));
        }
    }

    let characters: Vec<String> = value.chars().map(|character| character.to_string()).collect();

    call(&characters.iter().map(String::as_str).collect::<Vec<_>>(), coding)
}
