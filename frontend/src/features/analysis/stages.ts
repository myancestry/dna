import contract from '../../../../contracts/analysis-stages.json';

export const STAGES = contract.map((stage) => stage.label);

export const JSON_STAGES = [
  'Read analysis JSON report',
  'Validate report schema',
  'Verify ROH segment coordinates',
  'Check segment length sum',
  'Check genotype counts',
  'Check denominator',
  'Prepare visual report',
];
