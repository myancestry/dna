use std::{io::Cursor, num::NonZeroU64};

use free_dna_core::{
    Result,
    import::{
        ColumnMapping, Delimiter, ImportOptions, SampleSelection, call, locus, prepare_text,
        read_text,
    },
    model::{
        Assembly, Autosome, CallCoding, Dataset, DatasetBuilder, InputFormat, MarkerId, Rejection,
        SampleId, Source,
    },
    units::{BasePairCount, InputByteLimit, Position, SnpDensity},
};

fn read(input: &str, format: InputFormat, options: ImportOptions) -> Result<Dataset> {
    let mut builder = DatasetBuilder::new(Source { format, ..Source::default() }, options.strict);
    read_text(Box::new(Cursor::new(input.as_bytes().to_vec())), format, &options, &mut builder)?;
    Ok(builder.finish())
}

fn table(input: &str) -> Result<Dataset> {
    prepare_text(input.as_bytes().to_vec(), "calls.txt", Assembly::Unknown)
}

fn genotypes(data: &Dataset) -> Vec<String> {
    data.snps().iter().map(|s| s.genotype.to_string()).collect()
}

#[test]
fn mixed_tables_normalise_and_remove_conflicts_permanently() {
    let data = table(
        "\u{feff}\n# genome build GRCh38\n# sample: X\n# rsid\tchromosome\tposition\tgenotype\nr1\t1\t5\tTA\nr1\t1\t5\tAT\nr2\t1\t4\tCC\nr3\t1\t4\tAC\nr4\t1\t4\tCC\nr5\t1\t6\t--\nr6\tX\t8\tTT\nr7\t2\t0\tAA\nr8\t1\t10\tA\nr9\t2\t77\tD/I\n",
    )
    .unwrap();

    assert_eq!(genotypes(&data), ["AT"]);
    assert_eq!(data.src().sample.as_ref().unwrap().as_str(), "X");
    assert_eq!(data.src().assembly, Assembly::GRCh38);
    let stats = data.stats();

    assert_eq!(
        (stats.records_seen, stats.accepted_snps, stats.duplicate_rows, stats.conflicting_loci),
        (10, 1, 3, 1)
    );
    assert_eq!(
        (
            stats.missing_calls,
            stats.non_autosomal,
            stats.malformed,
            stats.haploid_or_polyploid,
            stats.non_snps,
        ),
        (1, 1, 1, 1, 1)
    );
}
#[test]
fn header_aliases_delimiters_and_inferred_layouts() {
    for (text, expected) in [
        ("\"RSID\",\"CHROMOSOME\",\"POSITION\",\"RESULT\"\r\nrs1,1,10,GA", "AG"),
        ("cromossomo;posição;genótipo\n1;2;CT", "CT"),
        ("rs1 1 1 G T\n# tail\n", "GT"),
        ("rs1\tNC_000022.11\t10\tTC", "CT"),
        ("chr bp allele1ab allele2ab\n1 1 B A", "AB"),
        ("chr bp abgenotype\nchr1 1 AA", "AA"),
        ("# build 36\nchrom pos a1 a2\n1 1 3 1", "1/3"),
    ] {
        assert_eq!(genotypes(&table(text).unwrap()), [expected], "{text}");
    }
    assert_eq!(
        genotypes(
            &table("chr pos iupac\n1 1 A\n1 2 C\n1 3 G\n1 4 T\n1 5 R\n1 6 Y\n1 7 S\n1 8 W\n1 9 K\n1 10 M")
                .unwrap()
        ),
        ["AA", "CC", "GG", "TT", "AG", "CT", "CG", "AT", "GT", "AC"]
    );
}

#[test]
fn coding_selection_and_rejections_are_explicit() {
    let dataset = table(
        "chr,pos,gt,coding\n1,1,AT,bases\n1,2,42,numeric\n1,3,BA,assay\n1,4,K,iupac\n1,5,AA,bad\n1,6,,dna\n1,7\n1,8,55,numeric\n1,9,AX,ab\n1,10,BB,ab\n1,11,33,numeric",
    )
    .unwrap();

    assert_eq!(genotypes(&dataset), ["AT", "2/4", "AB", "GT", "BB", "3/3"]);
    assert_eq!(
        (dataset.stats().encoded_calls, dataset.stats().malformed, dataset.stats().missing_calls),
        (4, 4, 1)
    );
    assert_eq!(dataset.snps().iter().filter(|marker| marker.genotype.is_homozygous()).count(), 2);
    assert_eq!(call(&["A", "-"], CallCoding::Dna), Err(Rejection::Missing));
    let marker = locus("invalid marker", "chr1", "1", call(&["C", "A"], CallCoding::Dna)).unwrap();

    assert_eq!(marker.id.as_str(), "chr1:1");
    assert_eq!(genotypes(&Dataset::from_snps([marker]).unwrap()), ["AC"]);
}

#[test]
fn schema_errors_duplicates_and_strict_mode() {
    for mapping in [
        "chr",
        "wat=1",
        "chr=0",
        "gt=1,gt=2",
        "chr=1,pos=2",
        "chr=1,pos=2,gt=2",
        "gt=2",
        "chr=1,pos=2,gt=3,ab=4",
    ] {
        assert!(mapping.parse::<ColumnMapping>().is_err(), "{mapping}");
    }
    for (cols, text, wanted) in [
        ("chr=1,pos=2,gt=3", "1;2;GG", "GG"),
        ("chr=1,pos=2,ab=3", "1;2;BA", "AB"),
        ("chr=1,pos=2,a1=3,a2=4", "1;2;G;A", "AG"),
    ] {
        let dataset = read(
            text,
            InputFormat::Table,
            ImportOptions {
                cols: Some(cols.parse().unwrap()),
                delimiter: Delimiter::Semicolon,
                ..Default::default()
            },
        )
        .unwrap();
        assert_eq!(genotypes(&dataset), [wanted]);
    }
    assert!(
        read(
            "chr pos gt\n1 0 AA",
            InputFormat::Table,
            ImportOptions { strict: true, ..Default::default() }
        )
        .is_err()
    );
    assert!(read("rs1 1 2 CC", InputFormat::Auto, Default::default()).is_err());
    for bad in [
        "",
        "# nothing",
        "123 1 2 GG",
        "chr pos gt\n1 2 --",
        "# sample: a\n# sample: b\nrs1 1 1 AA",
        "# build 37\n# build 38\nrs1 1 1 AA",
    ] {
        assert!(table(bad).is_err(), "{bad}");
    }
    assert!(prepare_text(vec![255], "file.txt", Assembly::Unknown).is_err());
}
#[test]
fn ambiguous_and_out_of_range_samples_never_fall_back_to_the_first() {
    let text = "chr,pos,gt,sample\n1,1,AA,A\n1,2,CC,B\n1,3,TT,B\n1,4,GT\n";

    assert!(table(text).is_err());
    let selected =
        |sample| read(text, InputFormat::Table, ImportOptions { sample, ..Default::default() });
    for sample in
        [SampleSelection::Index(2.try_into().unwrap()), SampleSelection::Name("B".parse().unwrap())]
    {
        let dataset = selected(sample).unwrap();
        assert_eq!(genotypes(&dataset), ["CC", "TT"]);
        assert_eq!(dataset.stats().malformed, 1);
    }
    assert!(selected(SampleSelection::Index(3.try_into().unwrap())).is_err());
    assert!(SampleSelection::Single.choose(&[]).is_err());
    let ids: Vec<SampleId> = ["F:one", "G:one", "F:two"].map(|s| s.parse().unwrap()).to_vec();
    let by_name = |name: &str| SampleSelection::Name(name.parse().unwrap()).choose(&ids);

    assert_eq!(by_name("two").unwrap(), 2);
    assert!(by_name("one").is_err());
    assert!(
        read(
            "rs1 1 1 AA",
            InputFormat::Table,
            ImportOptions {
                sample: SampleSelection::Name("A".parse().unwrap()),
                ..Default::default()
            }
        )
        .is_err()
    );
}

const VCF: &str = "##fileformat=VCFv4.2\n##reference=hg19\n#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO\tFORMAT\tA";

#[test]
fn vcf_qc_classifies_invalid_calls_and_keeps_equal_quality_boundaries() {
    let mut text = format!("{VCF}\n# note\n\n");
    for (i, (reference, alt, filter, info, format, values)) in [
        ("A", "C,G", "PASS", ".", "DP:GT:GQ", "5:2|0:10"),
        ("T", "G", ".", ".", "DP:GT:GQ", "5:1/1:10"),
        ("A", "C", "low", ".", "GT", "0/1"),
        ("A", "C", "PASS", ".", "FT:GT", "low:0/1"),
        ("A", "C", "PASS", "END=30", "GT", "0/0"),
        ("A", "C", "PASS", ".", "GT:LEN", "0/0:3"),
        ("A", "C", "PASS", ".", "GT:DP:GQ", "1/1:4:10"),
        ("A", "C", "PASS", ".", "GT:DP:GQ", "1/1:5:9"),
        ("A", "C", "PASS", ".", "DP:GQ", "5:10"),
        ("A", "C", "PASS", ".", "GT:DP:GQ", "./1:5:10"),
        ("A", "C", "PASS", ".", "GT:DP:GQ", "1:5:10"),
        ("AA", "C", "PASS", ".", "GT:DP:GQ", "0/1:5:10"),
        ("A", "<DEL>", "PASS", ".", "GT:DP:GQ", "0/1:5:10"),
        ("A", "C", "PASS", ".", "GT:DP:GQ", "0/2:5:10"),
        ("A", "C", "PASS", ".", "GT:DP:GQ", "0/x:5:10"),
    ]
    .iter()
    .enumerate()
    {
        text.push_str(&format!(
            "1\t{}\t.\t{reference}\t{alt}\t.\t{filter}\t{info}\t{format}\t{values}\n",
            i + 1
        ));
    }
    text.push_str("short\trow\n");
    let dataset = read(
        &text,
        InputFormat::Vcf,
        ImportOptions {
            min_depth: Some(5.into()),
            min_genotype_quality: Some(10.into()),
            ..Default::default()
        },
    )
    .unwrap();

    assert_eq!(genotypes(&dataset), ["AG", "GG"]);
    assert_eq!(dataset.src().assembly, Assembly::GRCh37);
    let stats = dataset.stats();

    assert_eq!(
        (
            stats.filtered,
            stats.reference_blocks,
            stats.missing_calls,
            stats.haploid_or_polyploid,
            stats.non_snps,
            stats.malformed
        ),
        (4, 2, 2, 1, 2, 3)
    );
}
#[test]
fn vcf_headers_and_sample_counts_must_agree() {
    for text in [
        "##fileformat=VCFv4.1",
        "1\t123",
        "#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO",
        &format!("{VCF}\tB"),
    ] {
        assert!(prepare_text(text.as_bytes().to_vec(), "s.VCF", Assembly::Unknown).is_err());
    }
    let row = "1\t1\t.\tA\tC\t.\tPASS\t.\tGT\t0/1";
    let data = table(&format!("{VCF}\n{row}")).unwrap();

    assert_eq!(genotypes(&data), ["AC"]);
    assert_eq!(data.src().format, InputFormat::Vcf);
    let dataset = read(
        &format!("{VCF}\tB\n{row}\t1/1"),
        InputFormat::Vcf,
        ImportOptions {
            sample: SampleSelection::Index(2.try_into().unwrap()),
            ..Default::default()
        },
    )
    .unwrap();

    assert_eq!(genotypes(&dataset), ["CC"]);
}
#[test]
fn coordinate_and_unit_limits_do_not_wrap() {
    for (name, build) in [
        ("auto", Assembly::Unknown),
        ("hg18", Assembly::GRCh36),
        ("b37", Assembly::GRCh37),
        ("38", Assembly::GRCh38),
    ] {
        assert_eq!(name.parse::<Assembly>().unwrap(), build);
    }
    assert!("39".parse::<Assembly>().is_err());
    for bad in ["0", "23", "X", "Y", "MT"] {
        assert!(bad.parse::<Autosome>().is_err());
    }
    assert_eq!(u8::from("Chr22".parse::<Autosome>().unwrap()), 22);
    assert!(Position::try_from(0).is_err());
    assert!("4294967296".parse::<Position>().is_err());
    assert_eq!(u32::from(u32::MAX.to_string().parse::<Position>().unwrap()), u32::MAX);
    assert_eq!(SnpDensity::from_kilobases(NonZeroU64::MIN).unwrap().get(), 1_000);
    assert!(SnpDensity::from_kilobases(NonZeroU64::MAX).is_err());
    assert!(InputByteLimit::try_from(0).is_err());
    assert_eq!(BasePairCount::from(0).to_string(), "0");
}

#[test]
fn metadata_aliases_and_conflicts_are_distinguished() {
    for (tag, expected) in [
        ("##assembly=b36", Assembly::GRCh36),
        ("##assembly=GRCh36", Assembly::GRCh36),
        ("# hg18", Assembly::GRCh36),
        ("##assembly=b37", Assembly::GRCh37),
        ("##reference=hs37d5", Assembly::GRCh37),
        ("##assembly=b38", Assembly::GRCh38),
        ("##contig=<ID=1,assembly=hg38>", Assembly::GRCh38),
    ] {
        let text = format!("##contig=<ID=hg18>\n{tag}\n{tag}\nrs1 1 1 AA");
        assert_eq!(table(&text).unwrap().src().assembly, expected);
    }
    assert!(table("##assembly=b36\n##contig=<ID=1,assembly=b38>\nrs1 1 1 AA").is_err());
}

#[test]
fn bare_vcf_header_and_filter_override() {
    let header = "#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO\tFORMAT\tA";
    let row = "1\t1\trs1\tA\tT\t.\tPASS\t.\tGT\t0/1";

    assert_eq!(genotypes(&table(&format!("{header}\n{row}")).unwrap()), ["AT"]);
    assert!(
        read(&header.replace("FORMAT", "VALUE"), InputFormat::Vcf, Default::default()).is_err()
    );
    let text = format!("\n{header}\n1\t8\trs1\tA\tT\t.\tlow\t.\tGT:FT\t0/1:fail");
    let dataset = read(
        &text,
        InputFormat::Vcf,
        ImportOptions { include_filtered: true, ..Default::default() },
    )
    .unwrap();

    assert_eq!(genotypes(&dataset), ["AT"]);
    assert_eq!(read(&text, InputFormat::Vcf, Default::default()).unwrap().stats().filtered, 1);
}

#[test]
fn single_sample_selection_and_strict_missing_calls() {
    let text = "[Data]\n# sample: A\nchr pos gt\n\n1 1 --\n1 2 AC";
    let select = |sample| {
        read(text, InputFormat::Table, ImportOptions { sample, strict: true, ..Default::default() })
    };
    for sample in
        [SampleSelection::Index(1.try_into().unwrap()), SampleSelection::Name("A".parse().unwrap())]
    {
        let dataset = select(sample).unwrap();
        assert_eq!(genotypes(&dataset), ["AC"]);
        assert_eq!(dataset.stats().missing_calls, 1);
    }
    assert!(select(SampleSelection::Index(2.try_into().unwrap())).is_err());
    for bad in ["rs1 X 12 AT", "rs1 3 0 AT", "rs1 3 3"] {
        assert!(table(bad).is_err());
    }
    let dataset = read(
        "a,b\n1,2,AC",
        InputFormat::Table,
        ImportOptions {
            cols: Some("chr=1,pos=2,gt=3".parse().unwrap()),
            delimiter: Delimiter::Comma,
            ..Default::default()
        },
    )
    .unwrap();

    assert_eq!(genotypes(&dataset), ["AC"]);
    assert_eq!(genotypes(&table("chr pos iupac\n1 2 Z\n1 3 R").unwrap()), ["AG"]);
}

#[test]
fn oversized_inputs_fail_before_decoding() {
    let err =
        prepare_text(vec![0; 128 * 1024 * 1024 + 1], "large.txt", Assembly::Unknown).err().unwrap();
    assert!(err.to_string().contains("128 MiB"));
}

#[test]
fn unicode_identifiers_preserve_script_and_disallow_control_characters() {
    for id in ["東京", "مصر", "Київ", "São_Paulo", "বাংলা"] {
        let padded = format!("\u{2003}{id}\u{a0}");
        assert_eq!(String::from(padded.parse::<SampleId>().unwrap()), id);
        assert_eq!(String::from(padded.parse::<MarkerId>().unwrap()), id);
        let invalid = format!("{id}\0x");
        assert!(invalid.parse::<SampleId>().is_err());
        assert!(invalid.parse::<MarkerId>().is_err());
    }
    assert!("साझा डेटा".parse::<SampleId>().is_ok());
    assert!("साझा डेटा".parse::<MarkerId>().is_err());
}
