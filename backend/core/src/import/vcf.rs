use std::{io::BufRead, str::FromStr};

use super::{ImportOptions, call, locus};
use crate::{
    Error, Result,
    model::{Base, CallCoding, DatasetBuilder, Genotype, Rejection, SampleId},
};

fn below_min<T: FromStr + PartialOrd>(value: Option<&str>, minimum: Option<T>) -> bool {
    minimum.is_some_and(|minimum| {
        value.and_then(|text| text.parse::<T>().ok()).is_none_or(|value| value < minimum)
    })
}

pub(crate) fn read(
    mut reader: Box<dyn BufRead>,
    options: &ImportOptions,
    builder: &mut DatasetBuilder,
) -> Result<()> {
    let mut line = String::new();

    let (sample, expected_cols) = loop {
        line.clear();

        if reader.read_line(&mut line)? == 0 {
            return Err(Error::InvalidInput("VCF #CHROM header is missing".into()));
        }

        builder.source.observe(&line)?;

        if line.starts_with("#CHROM\t") {
            let columns: Vec<_> = line.trim_end_matches(['\r', '\n']).split('\t').collect();

            if columns.len() < 10 || columns.get(8) != Some(&"FORMAT") {
                return Err(Error::InvalidInput(
                    "VCF must contain FORMAT/GT and at least one individual; site lists are not genotypes"
                        .into(),
                ));
            }

            let samples: Vec<SampleId> =
                columns[9..].iter().map(|name| name.parse()).collect::<Result<_>>()?;

            let sample = options.sample.choose(&samples)?;
            builder.source.sample = Some(samples[sample].clone());

            break (sample + 9, columns.len());
        }

        if !line.starts_with('#') && !line.trim().is_empty() {
            return Err(Error::InvalidInput("VCF data precedes the #CHROM header".into()));
        }
    };

    builder.source.notes.push(
        "Only explicit diploid SNP GT calls are used; gVCF blocks are not expanded. Variant-only or imputed data can bias ROH estimates."
            .into(),
    );

    while {
        line.clear();
        reader.read_line(&mut line)? != 0
    } {
        if line.starts_with('#') || line.trim().is_empty() {
            continue;
        }

        let row: Vec<_> = line.trim_end_matches(['\r', '\n']).split('\t').collect();

        let snp = if row.len() != expected_cols {
            Err(Rejection::Malformed)
        } else {
            locus(row[2], row[0], row[1], genotype(&row, sample, options))
        };

        builder.push(snp)?;
    }

    Ok(())
}

fn genotype(
    row: &[&str],
    sample: usize,
    options: &ImportOptions,
) -> std::result::Result<Genotype, Rejection> {
    if !options.include_filtered && !matches!(row[6], "PASS" | ".") {
        return Err(Rejection::Filtered);
    }

    if row[7].split(';').filter_map(|value| value.strip_prefix("END=")).any(|end| {
        end.parse::<u64>()
            .ok()
            .zip(row[1].parse::<u64>().ok())
            .is_some_and(|(end, start)| end > start)
    }) {
        return Err(Rejection::ReferenceBlock);
    }

    let format: Vec<_> = row[8].split(':').collect();
    let values: Vec<_> = row[sample].split(':').collect();

    let field = |name| {
        format.iter().position(|key| *key == name).and_then(|index| values.get(index).copied())
    };

    if !options.include_filtered && field("FT").is_some_and(|value| !matches!(value, "PASS" | "."))
    {
        return Err(Rejection::Filtered);
    }

    if field("LEN").and_then(|value| value.parse::<u64>().ok()).is_some_and(|length| length > 1) {
        return Err(Rejection::ReferenceBlock);
    }

    if below_min(field("DP"), options.min_depth)
        || below_min(field("GQ"), options.min_genotype_quality)
    {
        return Err(Rejection::Filtered);
    }

    let genotype = field("GT").ok_or(Rejection::Missing)?;
    let genotype = genotype.strip_prefix(['/', '|']).unwrap_or(genotype);
    let indices: Vec<_> = genotype.split(['/', '|']).collect();

    if indices.iter().any(|allele| *allele == "." || allele.is_empty()) {
        return Err(Rejection::Missing);
    }

    if indices.len() != 2 {
        return Err(Rejection::Haploid);
    }

    if Base::parse(row[3]).is_none() {
        return Err(Rejection::NonSnp);
    }

    let alternates: Vec<_> = row[4].split(',').collect();

    if !alternates
        .iter()
        .any(|allele| Base::parse(allele).is_some() || matches!(*allele, "." | "<NON_REF>" | "<*>"))
    {
        return Err(Rejection::NonSnp);
    }

    let allele = |index: &str| -> std::result::Result<&str, Rejection> {
        let index = index.parse::<usize>().map_err(|_| Rejection::Malformed)?;

        if index == 0 {
            Ok(row[3])
        } else {
            alternates.get(index - 1).copied().ok_or(Rejection::Malformed)
        }
    };

    call(&[allele(indices[0])?, allele(indices[1])?], CallCoding::Dna)
}
