use std::{env, error::Error, fs, path::PathBuf};

use free_dna_core::{analysis::RohConfig, import::prepare_text, plink};

fn main() -> Result<(), Box<dyn Error>> {
    let dir = PathBuf::from(env::args_os().nth(1).ok_or("test fixture directory required")?);

    let dataset =
        prepare_text(fs::read(dir.join("fixture.txt"))?, "fixture.txt", "GRCh37".parse()?)?;

    let config = RohConfig::default();
    let (bed, bim) = plink::bed_bim(&dataset);

    fs::write(dir.join("input.bed"), bed)?;
    fs::write(dir.join("input.bim"), bim)?;
    fs::write(dir.join("input.fam"), plink::FAM)?;
    fs::write(dir.join("args.json"), serde_json::to_string(&plink::args(&config))?)?;

    let hom_path = dir.join("roh.hom");

    if hom_path.exists() {
        let report = plink::report(&dataset, &config, &fs::read_to_string(&hom_path)?)?;

        fs::write(dir.join("report.json"), serde_json::to_string(&report)?)?;
    }

    Ok(())
}
