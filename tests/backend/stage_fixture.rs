use std::{fs, path::PathBuf};

use dna_roh_core::{analysis::RohConfig, import::prepare_text, plink};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let dir = PathBuf::from(std::env::args_os().nth(1).ok_or("test fixture directory required")?);
    let dataset =
        prepare_text(fs::read(dir.join("fixture.txt"))?, "fixture.txt", "GRCh37".parse()?)?;
    let config = RohConfig::default();
    let (bed, bim) = plink::bed_bim(&dataset);
    fs::write(dir.join("input.bed"), bed)?;
    fs::write(dir.join("input.bim"), bim)?;
    fs::write(dir.join("input.fam"), plink::FAM)?;
    fs::write(dir.join("args.json"), serde_json::to_string(&plink::args(&config))?)?;
    if dir.join("roh.hom").exists() {
        let report = plink::report(&dataset, &config, &fs::read_to_string(dir.join("roh.hom"))?)?;
        fs::write(dir.join("report.json"), serde_json::to_string(&report)?)?;
    }
    Ok(())
}
