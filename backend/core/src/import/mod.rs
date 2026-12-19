mod shared;
mod table;
mod vcf;

use std::io::{BufRead, Cursor};

pub use shared::{ImportOptions, SampleSelection, call, locus};
pub(crate) use shared::{combined_call, sample_error};
pub use table::{ColumnMapping, Delimiter};

use crate::{
    Error, Result,
    model::{Assembly, Dataset, DatasetBuilder, InputFormat, Source},
};

pub fn read_text(
    reader: Box<dyn BufRead>,
    format: InputFormat,
    options: &ImportOptions,
    builder: &mut DatasetBuilder,
) -> Result<()> {
    match format {
        InputFormat::Table => table::read(reader, options, builder),
        InputFormat::Vcf => vcf::read(reader, options, builder),
        _ => Err(Error::InvalidInput("expected genotype table or VCF".into())),
    }
}

pub fn prepare_text(bytes: Vec<u8>, filename: &str, assembly: Assembly) -> Result<Dataset> {
    if bytes.len() > 128 * 1_024 * 1_024 {
        return Err(Error::InvalidInput("Input exceeds 128 MiB".into()));
    }

    let offset = if bytes.starts_with(b"\xef\xbb\xbf") { 3 } else { 0 };

    let text = std::str::from_utf8(&bytes[offset..]).map_err(|_| {
        Error::InvalidInput("Use an uncompressed UTF-8 genotype table or VCF".into())
    })?;

    let prefix = text.trim_start();

    let format = if filename.to_ascii_lowercase().ends_with(".vcf")
        || prefix.starts_with("##fileformat=VCF")
        || prefix.starts_with("#CHROM\tPOS\t")
    {
        InputFormat::Vcf
    } else {
        InputFormat::Table
    };

    let options = ImportOptions { assembly, ..Default::default() };

    let mut builder =
        DatasetBuilder::new(Source { format, assembly, ..Default::default() }, options.strict);

    let mut input = Cursor::new(bytes);
    input.set_position(offset as u64);

    read_text(Box::new(input), format, &options, &mut builder)?;

    let dataset = builder.finish();

    if dataset.snps().is_empty() {
        return Err(Error::NoUsableCalls);
    }

    Ok(dataset)
}
