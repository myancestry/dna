mod imports;

use std::io::Cursor;

use free_dna_core::{
    analysis::{Denominator, Method, RohConfig, RohSegment, summarize},
    import::{ImportOptions, prepare_text, read_text},
    model::{Dataset, DatasetBuilder, InputFormat, Source},
    plink::{args, bed_bim, parse_hom},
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

    assert!(
        summarize(&dataset, &RohConfig::default(), Denominator::ObservedSpan, vec![],).is_err()
    );
}

#[test]
fn plink2_codec_resolves_exact_marker_ids_and_rejects_bad_endpoints() {
    let dataset = fixture();
    let (bed, bim) = bed_bim(&dataset);

    assert_eq!(&bed[..3], &[0x6c, 0x1b, 1]);
    assert_eq!(bed.len(), 123);
    assert_eq!(bim.lines().count(), 120);

    let arguments = args(&RohConfig::default());

    assert!(arguments.windows(2).any(|pair| pair[0] == "--homozyg-maf" && pair[1] == "0"));
    assert!(arguments.windows(2).any(|pair| pair[0] == "--homozyg-kb" && pair[1] == "500.000"));

    let header = "#IID CHROM POS1 ID1 ID2 NSNP\n";

    assert!(parse_hom(&dataset, header).unwrap().is_empty());

    let rows = format!("{header}SAMPLE 1 1 chr1:1 chr1:2380001 120\n");
    let segments = parse_hom(&dataset, &rows).unwrap();

    assert_eq!(segments[0].length_bp().get(), 2_380_001);
    assert!(
        parse_hom(&dataset, &format!("{header}SAMPLE 1 1 chr1:1 chr1:2380000 120\n"),).is_err()
    );
    assert!(
        parse_hom(&dataset, &format!("{header}SAMPLE 1 1 chr1:1 chr1:2380001 119\n"),).is_err()
    );
}

#[test]
fn denominator_bounds_and_endpoint_order_are_checked() {
    let chromosome = 1u8.try_into().unwrap();
    let position = |value: u32| value.try_into().unwrap();

    assert!(RohSegment::new(chromosome, position(2), position(1), None).is_err());

    let segment = RohSegment::new(chromosome, position(2), position(3), None).unwrap();

    assert_eq!((segment.start(), segment.end()), (position(2), position(3)));

    let dataset = fixture();

    let run = |denominator: u64| {
        summarize(
            &dataset,
            &RohConfig::default(),
            Denominator::Provided(denominator.try_into().unwrap()),
            vec![segment.clone()],
        )
    };

    assert!(run(1).is_err());

    let report = run(4).unwrap();

    assert_eq!(report.f_roh().percent(), 50.0);
    assert_eq!(report.import().accepted_snps, 120);
    assert_eq!(report.config().min_length_bp.get(), 500_000);
    assert_eq!(report.src().assembly, dataset.src().assembly);
    assert!(matches!(report.method(), Method::Plink));
    assert!(matches!(report.denominator(), Denominator::Provided(_)));
}

#[test]
fn plink_reports_reject_inconsistent_rows() {
    let dataset = fixture();

    for text in [
        "",
        "IID ID1",
        "IID ID1 ID2\nSAMPLE chr1:1",
        "IID ID1 ID2\nOTHER chr1:1 chr1:1",
        "IID ID1 ID2\nSAMPLE chr1:20001 chr1:1",
        "IID ID1 ID2\nSAMPLE invalid chr1:1",
        "IID ID1 ID2 NSNP\nSAMPLE chr1:1 chr1:20001 1",
    ] {
        assert!(parse_hom(&dataset, text).is_err(), "{text}");
    }
}

#[test]
fn chromosome_boundaries_prevent_union_and_cross_chromosome_endpoints() {
    let chromosome = |value: u8| value.try_into().unwrap();
    let position = |value: u32| value.try_into().unwrap();

    let segment =
        |value| RohSegment::new(chromosome(value), position(2), position(5), None).unwrap();

    let report = summarize(
        &fixture(),
        &RohConfig::default(),
        Denominator::Provided(10.try_into().unwrap()),
        vec![segment(1), segment(2)],
    )
    .unwrap();

    assert_eq!(report.segments().len(), 2);
    assert_eq!(report.total_roh_bp().get(), 8);

    let dataset =
        prepare_text(b"chr pos gt\n1 1 AA\n2 1 TT".to_vec(), "multi.tsv", Default::default())
            .unwrap();

    assert!(parse_hom(&dataset, "IID ID1 ID2\nSAMPLE chr1:1 chr2:1").is_err());
}
