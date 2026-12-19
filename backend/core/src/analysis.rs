use std::{collections::BTreeMap, num::NonZeroUsize};

use serde::Serialize;
use sha2::{Digest, Sha256};

use crate::{
    Error, Result,
    model::{Autosome, Dataset, ImportStats, Position, Source},
    units::{BasePairCount, BasePairLength, SnpDensity},
};

#[derive(Clone, Copy, Debug, Default, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Method {
    #[default]
    Plink,
}

#[derive(Clone, Debug, Serialize)]
pub struct RohConfig {
    pub min_snps: NonZeroUsize,
    pub min_length_bp: BasePairLength,
    pub max_gap_bp: BasePairLength,
    pub max_heterozygous: usize,
    pub max_density_bp_per_snp: SnpDensity,
    pub window_snps: NonZeroUsize,
}

impl Default for RohConfig {
    fn default() -> Self {
        Self {
            min_snps: NonZeroUsize::new(100).expect("nonzero constant"),
            min_length_bp: BasePairLength::try_from(500_000).expect("nonzero constant"),
            max_gap_bp: BasePairLength::try_from(1_000_000).expect("nonzero constant"),
            max_heterozygous: 1,
            max_density_bp_per_snp: SnpDensity::try_from(50_000).expect("nonzero constant"),
            window_snps: NonZeroUsize::new(50).expect("nonzero constant"),
        }
    }
}

#[derive(Clone, Copy, Debug, Default, Serialize)]
#[serde(tag = "kind", content = "length_bp", rename_all = "snake_case")]
pub enum Denominator {
    #[default]
    ObservedSpan,
    Provided(BasePairLength),
}

#[derive(Clone, Debug, Serialize)]
pub struct RohSegment {
    pub chromosome: Autosome,
    start: Position,
    end: Position,
    pub marker_count: Option<NonZeroUsize>,
}

impl RohSegment {
    pub fn new(
        chromosome: Autosome,
        start: Position,
        end: Position,
        marker_count: Option<NonZeroUsize>,
    ) -> Result<Self> {
        if end < start {
            return Err(Error::InvalidInput("ROH endpoint precedes its start".into()));
        }

        Ok(Self { chromosome, start, end, marker_count })
    }

    pub fn start(&self) -> Position {
        self.start
    }

    pub fn end(&self) -> Position {
        self.end
    }

    pub fn length_bp(&self) -> BasePairLength {
        BasePairLength::try_from(u64::from(self.end.get() - self.start.get()) + 1)
            .expect("validated inclusive interval")
    }
}

#[derive(Clone, Copy, Debug, Serialize)]
#[serde(transparent)]
pub struct Fraction(f64);

impl Fraction {
    pub fn value(self) -> f64 {
        self.0
    }

    pub fn percent(self) -> f64 {
        self.0 * 100.0
    }
}

#[derive(Debug, Serialize)]
pub struct Analysis {
    src: Source,
    import: ImportStats,
    method: Method,
    config: RohConfig,
    homozygous_snps: usize,
    heterozygous_snps: usize,
    marker_panel_sha256: String,
    denominator: Denominator,
    denominator_bp: BasePairLength,
    total_roh_bp: BasePairCount,
    f_roh: Fraction,
    segments: Vec<RohSegment>,
}

impl Analysis {
    pub fn src(&self) -> &Source {
        &self.src
    }

    pub fn import(&self) -> &ImportStats {
        &self.import
    }

    pub fn method(&self) -> Method {
        self.method
    }

    pub fn config(&self) -> &RohConfig {
        &self.config
    }

    pub fn homozygous_snps(&self) -> usize {
        self.homozygous_snps
    }

    pub fn heterozygous_snps(&self) -> usize {
        self.heterozygous_snps
    }

    pub fn denominator(&self) -> Denominator {
        self.denominator
    }

    pub fn denominator_bp(&self) -> BasePairLength {
        self.denominator_bp
    }

    pub fn total_roh_bp(&self) -> BasePairCount {
        self.total_roh_bp
    }

    pub fn f_roh(&self) -> Fraction {
        self.f_roh
    }

    pub fn segments(&self) -> &[RohSegment] {
        &self.segments
    }
}

pub fn summarize(
    dataset: &Dataset,
    config: &RohConfig,
    denominator: Denominator,
    segments: Vec<RohSegment>,
) -> Result<Analysis> {
    if dataset.snps().is_empty() {
        return Err(Error::NoUsableCalls);
    }

    let segments: Vec<RohSegment> = union(segments);

    let total_roh_bp: u64 = segments.iter().try_fold(0_u64, |sum, segment| {
        sum.checked_add(segment.length_bp().get()).ok_or(Error::Overflow)
    })?;

    let denominator_bp: BasePairLength = match denominator {
        Denominator::ObservedSpan => observed_span(dataset)?,
        Denominator::Provided(value) => value,
    };

    if total_roh_bp > denominator_bp.get() {
        return Err(Error::InvalidInput(
            "ROH length exceeds the denominator; check coordinates and denominator".into(),
        ));
    }

    let homozygous_snps: usize =
        dataset.snps().iter().filter(|snp| snp.genotype.is_homozygous()).count();

    let mut panel = Sha256::new();

    for snp in dataset.snps() {
        panel.update([snp.chromosome.get()]);
        panel.update(snp.position.get().to_be_bytes());
    }

    let marker_panel_sha256 =
        panel.finalize().iter().map(|byte| format!("{byte:02x}")).collect::<String>();

    Ok(Analysis {
        src: dataset.src().clone(),
        import: dataset.stats().clone(),
        method: Method::Plink,
        config: config.clone(),
        homozygous_snps,
        heterozygous_snps: dataset.snps().len() - homozygous_snps,
        marker_panel_sha256,
        denominator,
        denominator_bp,
        total_roh_bp: total_roh_bp.into(),
        f_roh: Fraction(total_roh_bp as f64 / denominator_bp.get() as f64),
        segments,
    })
}

fn observed_span(dataset: &Dataset) -> Result<BasePairLength> {
    let mut ranges = BTreeMap::<Autosome, (Position, Position)>::new();

    for snp in dataset.snps() {
        ranges
            .entry(snp.chromosome)
            .and_modify(|range| range.1 = snp.position)
            .or_insert((snp.position, snp.position));
    }

    let total: u64 = ranges.values().try_fold(0_u64, |sum, (start, end)| {
        sum.checked_add(u64::from(end.get() - start.get()) + 1).ok_or(Error::Overflow)
    })?;

    total.try_into()
}

fn union(mut segments: Vec<RohSegment>) -> Vec<RohSegment> {
    segments.sort_by_key(|segment| (segment.chromosome, segment.start));

    let mut merged: Vec<RohSegment> = Vec::new();

    for segment in segments {
        if let Some(last) = merged
            .last_mut()
            .filter(|last| last.chromosome == segment.chromosome && segment.start <= last.end)
        {
            last.end = last.end.max(segment.end);
            last.marker_count = None;
        } else {
            merged.push(segment);
        }
    }

    merged
}
