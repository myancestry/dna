use std::num::NonZeroUsize;

use super::{ColumnMapping, Delimiter};
use crate::{
    Error, Result,
    model::*,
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
                    .map(|(i, _)| i)
                    .collect();
                if matches.len() == 1 { Ok(matches[0]) } else { Err(sample_error(samples)) }
            }
            Self::Index(idx) if idx.get() <= samples.len() => Ok(idx.get() - 1),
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
            max_bytes: InputByteLimit::try_from(16 * 1024 * 1024 * 1024).expect("nonzero constant"),
        }
    }
}

pub fn locus(
    id: &str,
    chromosome: &str,
    position: &str,
    genotype: std::result::Result<Genotype, Rejection>,
) -> std::result::Result<Snp, Rejection> {
    let chromosome: Autosome =
        chromosome.parse::<Autosome>().map_err(|_| Rejection::NonAutosomal)?;
    let position: Position = position.parse::<Position>().map_err(|_| Rejection::Malformed)?;
    let genotype: Genotype = genotype?;
    let id: MarkerId = id.parse().unwrap_or_else(|_| {
        format!("chr{chromosome}:{position}").parse().expect("generated valid identifier")
    });
    Ok(Snp { id, chromosome, position, genotype })
}

pub fn call(alleles: &[&str], coding: CallCoding) -> std::result::Result<Genotype, Rejection> {
    if alleles.iter().any(|a| {
        matches!(
            a.trim().to_ascii_uppercase().as_str(),
            "" | "." | "0" | "-" | "--" | "00" | "NN" | "N" | "?" | "NC" | "NOCALL" | "NO_CALL"
        )
    }) {
        return Err(Rejection::Missing);
    }
    if alleles.len() != 2 {
        return Err(Rejection::Haploid);
    }
    if coding == CallCoding::Assay {
        let parse = |s: &str| match s.trim().to_ascii_uppercase().as_str() {
            "A" => Ok(AssayAllele::A),
            "B" => Ok(AssayAllele::B),
            _ => Err(Rejection::Malformed),
        };
        Ok(Genotype::Assay([parse(alleles[0])?, parse(alleles[1])?]))
    } else {
        if matches!(coding, CallCoding::Auto | CallCoding::Numeric)
            && let (Some(a), Some(b)) =
                (NumericAllele::parse(alleles[0]), NumericAllele::parse(alleles[1]))
        {
            return Ok(Genotype::Numeric([a, b]));
        }
        if coding == CallCoding::Numeric {
            return Err(Rejection::Malformed);
        }
        let a: Base = Base::parse(alleles[0]).ok_or(Rejection::NonSnp)?;
        let b: Base = Base::parse(alleles[1]).ok_or(Rejection::NonSnp)?;
        Ok(Genotype::Dna([a, b]))
    }
}

pub(crate) fn combined_call(
    val: &str,
    coding: CallCoding,
) -> std::result::Result<Genotype, Rejection> {
    let val: String = val.trim().to_ascii_uppercase();
    if val.is_empty() {
        return Err(Rejection::Missing);
    }
    if val.contains(['/', '|', ' ']) {
        return call(
            &val.split(['/', '|', ' ']).filter(|s| !s.is_empty()).collect::<Vec<_>>(),
            coding,
        );
    }
    if val.len() == 1 && coding == CallCoding::Iupac {
        let iupac = match val.as_str() {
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
    let chars: Vec<String> = val.chars().map(|c| c.to_string()).collect();
    call(&chars.iter().map(String::as_str).collect::<Vec<_>>(), coding)
}
