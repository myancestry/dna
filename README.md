# FreeDNA: Ancestry Analysis

[![Tests on main](https://github.com/myancestry/dna/actions/workflows/test.yml/badge.svg?branch=main&event=push)](https://github.com/myancestry/dna/actions/workflows/test.yml?query=branch%3Amain+event%3Apush) ![Frontend line and branch coverage](https://myancestry.github.io/dna/badges/frontend.svg) ![Backend line and branch coverage](https://myancestry.github.io/dna/badges/backend.svg)

Free privacy-first downloadable DNA ancestry analysis using [PLINK 2 WASM](https://github.com/myancestry/plink-wasm) [[1]](#ref-1) locally in your browser.

DNA data never leaves your device. Supports 23andMe, AncestryDNA, MyHeritage, FamilyTreeDNA, Living DNA, etc.

# Install

```sh
npm config set allow-remote=all --location=project
npm install
```

```sh
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli --version 0.2.129 --locked
cargo metadata --locked --format-version 1 >/dev/null
```

# Test

```sh
npm run test
```

# Dev

```sh
npm run dev
```

# Build

```sh
npm run build
npm run preview
```

# Contribute

Before making an Issue-linked Pull Request, verify it passes CI checks:

```sh
npm run verify:fix
```

# References

### Software and methods

The `plink-wasm` library [[1]](#ref-1) uses [genomics-wasm](https://github.com/comparativechrono/genomics-wasm) [[2]](#ref-2) to run PLINK 2 [[3]](#ref-3) [[4]](#ref-4) [[5]](#ref-5) [[6]](#ref-6).

<a id="ref-1"></a>[1] myancestry. *PLINK-2 WASM Library*. GitHub. Accessed: Dec. 14, 2026. [Online]. Available: <https://github.com/myancestry/plink-wasm>

<a id="ref-2"></a>[2] comparativechrono. *Genomics WebAssembly tools*. GitHub. Accessed: Dec. 14, 2026. [Online]. Available: <https://github.com/comparativechrono/genomics-wasm>

<a id="ref-3"></a>[3] S. Purcell, C. Chang, and B. Demaille. *PLINK 2.0*. Accessed: Dec. 14, 2026. [Online]. Available: <https://www.cog-genomics.org/plink/2.0/>

<a id="ref-4"></a>[4] PLINK developers. *PLINK 2.0 source code (plink-ng)*. GitHub. Accessed: Dec. 14, 2026. [Online]. Available: <https://github.com/chrchang/plink-ng/tree/master/2.0/>

<a id="ref-5"></a>[5] C. C. Chang, C. C. Chow, L. C. A. M. Tellier, S. Vattikuti, S. M. Purcell, and J. J. Lee, “Second-generation PLINK: Rising to the challenge of larger and richer datasets,” *GigaScience*, vol. 4, no. 1, Feb. 2015, Art. no. 7, doi: [10.1186/s13742-015-0047-8](https://doi.org/10.1186/s13742-015-0047-8).

<a id="ref-6"></a>[6] S. Purcell *et al.*, “PLINK: A tool set for whole-genome association and population-based linkage analyses,” *Am. J. Hum. Genet.*, vol. 81, no. 3, pp. 559–575, Sep. 2007, doi: [10.1086/519795](https://doi.org/10.1086/519795).

### ROH interpretation and measurement

ROH length reflects population history [[7]](#ref-7) [[8]](#ref-8). Genotyping technology affects which runs are detected [[9]](#ref-9). Parental relatedness and population structure are both of significance when interpreting these estimates [[10]](#ref-10) [[11]](#ref-11).

<a id="ref-7"></a>[7] T. J. Pemberton, D. Absher, M. W. Feldman, R. M. Myers, N. A. Rosenberg, and J. Z. Li, “Genomic patterns of homozygosity in worldwide human populations,” *Am. J. Hum. Genet.*, vol. 91, no. 2, pp. 275–292, Aug. 2012, doi: [10.1016/j.ajhg.2012.06.014](https://doi.org/10.1016/j.ajhg.2012.06.014).

<a id="ref-8"></a>[8] F. C. Ceballos, P. K. Joshi, D. W. Clark, M. Ramsay, and J. F. Wilson, “Runs of homozygosity: Windows into population history and trait architecture,” *Nat. Rev. Genet.*, vol. 19, no. 4, pp. 220–234, Apr. 2018, doi: [10.1038/nrg.2017.109](https://doi.org/10.1038/nrg.2017.109).

<a id="ref-9"></a>[9] F. C. Ceballos, S. Hazelhurst, and M. Ramsay, “Assessing runs of homozygosity: A comparison of SNP array and whole genome sequence low coverage data,” *BMC Genomics*, vol. 19, no. 1, Jan. 2018, Art. no. 106, doi: [10.1186/s12864-018-4489-0](https://doi.org/10.1186/s12864-018-4489-0).

<a id="ref-10"></a>[10] N. A. Rosenberg, T. J. Pemberton, J. Z. Li, and J. W. Belmont, “Runs of homozygosity and parental relatedness,” *Genet. Med.*, vol. 15, no. 9, pp. 753–754, Sep. 2013, doi: [10.1038/gim.2013.108](https://doi.org/10.1038/gim.2013.108).

<a id="ref-11"></a>[11] T. J. Pemberton and N. A. Rosenberg, “Population-genetic influences on genomic estimates of the inbreeding coefficient: A global perspective,” *Hum. Hered.*, vol. 77, nos. 1–4, pp. 37–48, 2014, doi: [10.1159/000362878](https://doi.org/10.1159/000362878).

### Published comparison data

[Kirin et al. (2010)](#ref-13) compared runs across HGDP populations using a minimum of 50 markers, a 100 kb gap limit and a fixed denominator of 2,682.410 Mb. The direct comparison reanalyses the [HGDP 650K panel](#ref-17) and the kit with the same settings. Both use a minimum of 100 markers, a 1 Mb gap limit and each sample’s measured autosomal spans. Differences in marker density can still affect which runs are detected, especially short ones.

<a id="ref-12"></a>[12] R. McQuillan *et al.*, “Runs of homozygosity in European populations,” *Am. J. Hum. Genet.*, vol. 83, no. 3, pp. 359–372, Sep. 2008, doi: [10.1016/j.ajhg.2008.08.007](https://doi.org/10.1016/j.ajhg.2008.08.007).

<a id="ref-13"></a>[13] M. Kirin, R. McQuillan, C. S. Franklin, H. Campbell, P. M. McKeigue, and J. F. Wilson, “Genomic runs of homozygosity record population history and consanguinity,” *PLoS ONE*, vol. 5, no. 11, Nov. 2010, Art. no. e13996, doi: [10.1371/journal.pone.0013996](https://doi.org/10.1371/journal.pone.0013996).

<a id="ref-14"></a>[14] R. McQuillan *et al.*, “Evidence of inbreeding depression on human height,” *PLoS Genet.*, vol. 8, no. 7, Jul. 2012, Art. no. e1002655, doi: [10.1371/journal.pgen.1002655](https://doi.org/10.1371/journal.pgen.1002655).

<a id="ref-15"></a>[15] National Human Genome Research Institute (NHGRI). *Founder Effect*. [Online]. Available: <https://www.genome.gov/genetics-glossary/Founder-Effect>

<a id="ref-16"></a>[16] O. Deshpande, S. Batzoglou, M. W. Feldman, and L. L. Cavalli-Sforza, “A serial founder effect model for human settlement out of Africa,” *Proc. R. Soc. B*, vol. 276, no. 1655, pp. 291–300, Jan. 2009, doi: [10.1098/rspb.2008.0750](https://doi.org/10.1098/rspb.2008.0750).

<a id="ref-17"></a>[17] J. Z. Li *et al.*, “Worldwide human relationships inferred from genome-wide patterns of variation,” *Science*, vol. 319, no. 5866, pp. 1100–1104, Feb. 2008, doi: [10.1126/science.1153717](https://doi.org/10.1126/science.1153717).
