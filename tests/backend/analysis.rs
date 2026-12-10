mod imports;
use std::io::Cursor;

use dna_roh_core::{
    analysis::{Denominator, RohConfig, RohSegment, summarize},
    import::{ImportOptions, read_text},
    model::{Dataset, DatasetBuilder, InputFormat, Source},
};

fn fixture() -> Dataset {
    let mut text = String::from("# genome build GRCh37\nrsid\tchromosome\tposition\tgenotype\n");
    for i in 0..120 {
        text.push_str(&format!("rs{i}\t1\t{}\tAA\n", 1 + i * 20_000));
    }
    let mut builder =
        DatasetBuilder::new(Source { format: InputFormat::Table, ..Default::default() }, false);
    read_text(
        Box::new(Cursor::new(text.into_bytes())),
        InputFormat::Table,
        &ImportOptions::default(),
        &mut builder,
    )
    .unwrap();
    builder.finish()
}

#[test]
fn report_uses_inclusive_coordinates() {
    let segment = RohSegment::new(
        1u8.try_into().unwrap(),
        1u32.try_into().unwrap(),
        2_380_001u32.try_into().unwrap(),
        None,
    )
    .unwrap();
    let report =
        summarize(&fixture(), &RohConfig::default(), Denominator::ObservedSpan, vec![segment])
            .unwrap();
    assert_eq!(report.segments().len(), 1);
    assert_eq!(report.homozygous_snps(), 120);
    assert_eq!(report.heterozygous_snps(), 0);
    assert_eq!(report.total_roh_bp().get(), 2_380_001);
    assert_eq!(report.denominator_bp().get(), 2_380_001);
    assert_eq!(report.f_roh().value(), 1.0);
}

#[test]
fn report_builder_unions_overlapping_segments() {
    let chromosome = 1u8.try_into().unwrap();
    let first =
        RohSegment::new(chromosome, 1u32.try_into().unwrap(), 100u32.try_into().unwrap(), None)
            .unwrap();
    let second =
        RohSegment::new(chromosome, 50u32.try_into().unwrap(), 200u32.try_into().unwrap(), None)
            .unwrap();
    let report = summarize(
        &fixture(),
        &RohConfig::default(),
        Denominator::ObservedSpan,
        vec![first, second],
    )
    .unwrap();
    assert_eq!(report.segments().len(), 1);
    assert_eq!(report.total_roh_bp().get(), 200);
}

#[test]
fn empty_dataset_is_rejected() {
    let dataset = Dataset::from_snps([]).unwrap();
    assert!(summarize(&dataset, &RohConfig::default(), Denominator::ObservedSpan, vec![]).is_err());
}

#[test]
fn plink2_codec_resolves_exact_marker_ids_and_rejects_bad_endpoints() {
    use dna_roh_core::plink::{args, bed_bim, parse_hom};
    let dataset = fixture();
    let (bed, bim) = bed_bim(&dataset);
    assert_eq!(&bed[..3], &[0x6c, 0x1b, 1]);
    assert_eq!(bed.len(), 123);
    assert_eq!(bim.lines().count(), 120);
    assert!(args(&RohConfig::default()).windows(2).any(|x| x[0] == "--homozyg-maf" && x[1] == "0"));
    assert!(
        args(&RohConfig::default()).windows(2).any(|x| x[0] == "--homozyg-kb" && x[1] == "500.000")
    );
    let h = "#IID CHROM POS1 ID1 ID2 NSNP\n";
    assert!(parse_hom(&dataset, h).unwrap().is_empty());
    let rows = format!("{h}SAMPLE 1 1 chr1:1 chr1:2380001 120\n");
    let segments = parse_hom(&dataset, &rows).unwrap();
    assert_eq!(segments[0].length_bp().get(), 2_380_001);
    assert!(parse_hom(&dataset, &format!("{h}SAMPLE 1 1 chr1:1 chr1:2380000 120\n")).is_err());
    assert!(parse_hom(&dataset, &format!("{h}SAMPLE 1 1 chr1:1 chr1:2380001 119\n")).is_err());
}

#[test]
fn denominator_bounds_and_endpoint_order_are_checked() {
    let chr = 1u8.try_into().unwrap();
    let pos = |x: u32| x.try_into().unwrap();
    assert!(RohSegment::new(chr, pos(2), pos(1), None).is_err());
    let s = RohSegment::new(chr, pos(2), pos(3), None).unwrap();
    assert_eq!((s.start(), s.end()), (pos(2), pos(3)));
    let data = fixture();
    let run = |n: u64| {
        summarize(
            &data,
            &RohConfig::default(),
            Denominator::Provided(n.try_into().unwrap()),
            vec![s.clone()],
        )
    };
    assert!(run(1).is_err());
    let report = run(4).unwrap();
    assert_eq!(report.f_roh().percent(), 50.0);
    assert_eq!(report.import().accepted_snps, 120);
    assert_eq!(report.config().min_length_bp.get(), 500_000);
    assert_eq!(report.src().assembly, data.src().assembly);
    assert!(matches!(report.method(), dna_roh_core::analysis::Method::Plink));
    assert!(matches!(report.denominator(), Denominator::Provided(_)));
}

#[test]
fn plink_reports_reject_inconsistent_rows() {
    let data = fixture();
    for text in [
        "",
        "IID ID1",
        "IID ID1 ID2\nSAMPLE chr1:1",
        "IID ID1 ID2\nOTHER chr1:1 chr1:1",
        "IID ID1 ID2\nSAMPLE chr1:20001 chr1:1",
        "IID ID1 ID2\nSAMPLE invalid chr1:1",
        "IID ID1 ID2 NSNP\nSAMPLE chr1:1 chr1:20001 1",
    ] {
        assert!(dna_roh_core::plink::parse_hom(&data, text).is_err(), "{text}");
    }
}

#[test]
fn chromosome_boundaries_prevent_union_and_cross_chromosome_endpoints() {
    let chr = |n: u8| n.try_into().unwrap();
    let pos = |n: u32| n.try_into().unwrap();
    let run = |n| RohSegment::new(chr(n), pos(2), pos(5), None).unwrap();
    let report = summarize(
        &fixture(),
        &RohConfig::default(),
        Denominator::Provided(10.try_into().unwrap()),
        vec![run(1), run(2)],
    )
    .unwrap();
    assert_eq!(report.segments().len(), 2);
    assert_eq!(report.total_roh_bp().get(), 8);
    let data = dna_roh_core::import::prepare_text(
        b"chr pos gt\n1 1 AA\n2 1 TT".to_vec(),
        "multi.tsv",
        Default::default(),
    )
    .unwrap();
    assert!(dna_roh_core::plink::parse_hom(&data, "IID ID1 ID2\nSAMPLE chr1:1 chr2:1").is_err());
}
