export const sources = {
  europe: {
    author: 'McQuillan et al. (2008)',
    title: 'Runs of Homozygosity in European Populations',
    doi: '10.1016/j.ajhg.2008.08.007',
  },
  hgdp: {
    author: 'Kirin et al. (2010)',
    title:
      'Genomic Runs of Homozygosity Record Population History and Consanguinity',
    doi: '10.1371/journal.pone.0013996',
  },
  founder: {
    author: 'NHGRI glossary',
    title: 'National Human Genome Research Institute - Founder Effect',
    url: 'https://www.genome.gov/genetics-glossary/Founder-Effect',
  },
  serial: {
    author: 'Deshpande et al. (2009)',
    title: 'A serial founder effect model for human settlement out of Africa',
    doi: '10.1098/rspb.2008.0750',
  },
  panel: {
    author: 'Li et al. (2008)',
    title:
      'Worldwide Human Relationships Inferred from Genome-Wide Patterns of Variation',
    doi: '10.1126/science.1153717',
  },
  worldwide: {
    author: 'Pemberton et al. (2012)',
    title: 'Genomic Patterns of Homozygosity in Worldwide Human Populations',
    doi: '10.1016/j.ajhg.2012.06.014',
  },
  cohorts: {
    author: 'McQuillan et al. (2012)',
    title: 'Evidence of Inbreeding Depression on Human Height',
    doi: '10.1371/journal.pgen.1002655',
  },
  review: {
    author: 'Ceballos et al. (2018)',
    title:
      'Runs of homozygosity: windows into population history and trait architecture',
    doi: '10.1038/nrg.2017.109',
  },
} as const;

export type Source = keyof typeof sources;
