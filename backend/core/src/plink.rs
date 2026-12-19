use std::{fmt::Write, num::NonZeroUsize};

use crate::{
    Error, Result,
    analysis::{Analysis, Denominator, RohConfig, RohSegment, summarize},
    model::{Autosome, Dataset, Position},
};

pub const FAM: &str = "DNA SAMPLE 0 0 0 -9\n";

fn kb(bp: u64) -> String {
    format!("{}.{:03}", bp / 1_000, bp % 1_000)
}

pub fn bed_bim(dataset: &Dataset) -> (Vec<u8>, String) {
    let mut bed = vec![0x6c, 0x1b, 1];
    let mut bim = String::new();

    for snp in dataset.snps() {
        writeln!(
            bim,
            "{}\tchr{}:{}\t0\t{}\tA\tC",
            snp.chromosome, snp.chromosome, snp.position, snp.position
        )
        .expect("String write");

        bed.push(crate::bed::bed_code(snp.genotype.is_homozygous()));
    }

    (bed, bim)
}

pub fn args(config: &RohConfig) -> Vec<String> {
    [
        "--bfile",
        "input",
        "--threads",
        "1",
        "--memory",
        "640",
        "require",
        "--homozyg",
        "--homozyg-maf",
        "0",
        "--homozyg-snp",
        &config.min_snps.to_string(),
        "--homozyg-kb",
        &kb(config.min_length_bp.get()),
        "--homozyg-density",
        &kb(config.max_density_bp_per_snp.get()),
        "--homozyg-gap",
        &kb(config.max_gap_bp.get()),
        "--homozyg-het",
        &config.max_heterozygous.to_string(),
        "--homozyg-window-het",
        &config.max_heterozygous.to_string(),
        "--homozyg-window-snp",
        &config.window_snps.to_string(),
        "--homozyg-window-missing",
        "5",
        "--homozyg-window-threshold",
        "0.05",
        "--out",
        "roh",
    ]
    .iter()
    .map(|arg| arg.to_string())
    .collect()
}

pub fn parse_hom(dataset: &Dataset, text: &str) -> Result<Vec<RohSegment>> {
    let invalid = || Error::InvalidInput("Invalid PLINK 2 ROH report".into());

    let mut lines = text.lines().filter(|line| !line.trim().is_empty());

    let header: Vec<_> = lines
        .next()
        .ok_or_else(invalid)?
        .split_whitespace()
        .map(|column| column.trim_start_matches('#'))
        .collect();

    let column_index =
        |name: &str| header.iter().position(|&column| column == name).ok_or_else(invalid);

    let start_index = column_index("ID1")?;
    let end_index = column_index("ID2")?;
    let iid_index = column_index("IID")?;
    let count_index = header.iter().position(|&column| column == "NSNP");

    let marker = |id: &str| -> Result<(Autosome, Position, usize)> {
        let (chromosome, position) =
            id.strip_prefix("chr").and_then(|value| value.split_once(':')).ok_or_else(invalid)?;

        let chromosome: Autosome = chromosome.parse()?;
        let position: Position = position.parse()?;

        let index = dataset
            .snps()
            .binary_search_by_key(&(chromosome, position), |snp| (snp.chromosome, snp.position))
            .map_err(|_| invalid())?;

        Ok((chromosome, position, index))
    };

    let mut result = Vec::new();

    for line in lines {
        let row: Vec<_> = line.split_whitespace().collect();

        if row.len() != header.len() || row[iid_index] != "SAMPLE" {
            return Err(invalid());
        }

        let (chromosome, start, first) = marker(row[start_index])?;
        let (end_chromosome, end, last) = marker(row[end_index])?;

        if chromosome != end_chromosome || last < first {
            return Err(invalid());
        }

        let count = NonZeroUsize::new(last - first + 1).ok_or_else(invalid)?;

        if count_index.is_some_and(|index| row[index].parse::<usize>().ok() != Some(count.get())) {
            return Err(invalid());
        }

        result.push(RohSegment::new(chromosome, start, end, Some(count))?);
    }

    Ok(result)
}

pub fn report(dataset: &Dataset, config: &RohConfig, hom: &str) -> Result<Analysis> {
    summarize(dataset, config, Denominator::ObservedSpan, parse_hom(dataset, hom)?)
}
