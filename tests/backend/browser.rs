use free_dna_browser::prepare;
use serde_json::{Value, json};

#[test]
fn browser_bridge_preserves_the_reports_measurements_and_provenance() {
    let input = b"rsid\tchromosome\tposition\tgenotype\nrs1\t1\t1\tAA\nrs2\t1\t500000\tCT\n";
    let data = prepare(input.to_vec(), "kit.txt", "GRCh37").unwrap();

    assert_eq!(data.bed(), [108, 27, 1, 0, 2]);
    assert_eq!(data.bim().lines().count(), 2);
    assert_eq!(data.fam().lines().count(), 1);

    let args: Vec<String> = serde_json::from_str(&data.arguments().unwrap()).unwrap();

    assert!(args.windows(2).any(|pair| pair == ["--homozyg-kb", "500.000"]));

    let hom = "#IID CHROM POS1 ID1 ID2 NSNP\nSAMPLE 1 1 chr1:1 chr1:500000 2\n";
    let encoded = data.finish(hom, "revision", "test", "upstream").unwrap();
    let report: Value = serde_json::from_str(&encoded).unwrap();

    assert_eq!(report["engine_revision"], "revision");
    assert_eq!(report["upstream_revision"], "upstream");
    assert_eq!(report["engine_version"], "test");
    assert_eq!(report["denominator_bp"], 500_000);
    assert_eq!(report["f_roh"], json!(1.0));
    assert_eq!(report["heterozygous_snps"], 1);
}
