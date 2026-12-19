use thiserror::Error;

pub type Result<T> = std::result::Result<T, Error>;

#[derive(Debug, Error)]
#[non_exhaustive]
pub enum Error {
    #[error("{0}")]
    InvalidInput(String),

    #[error("invalid {kind}: {value:?}")]
    InvalidValue { kind: &'static str, value: String },

    #[error("choose one {kind} with {option}; available: {choices}")]
    Ambiguous { kind: &'static str, option: &'static str, choices: String },

    #[error("no usable autosomal diploid SNP calls; inspect the import statistics")]
    NoUsableCalls,

    #[error("numeric range exceeded")]
    Overflow,

    #[error(transparent)]
    Io(#[from] std::io::Error),

    #[error(transparent)]
    Csv(#[from] csv::Error),
}
