import { mount } from 'svelte';
import ExperimentChart from '../../frontend/src/features/comparison/ExperimentChart.svelte';
import { experiments } from '../../frontend/src/features/comparison/experiment';

export {
  resolveLocale,
  savedLanguage,
} from '../../frontend/src/i18n/languages';
export {
  chooseLanguage,
  issue,
  localize,
  setupLanguage,
  tr,
} from '../../frontend/src/i18n/locale';
export { needsIsolationReload } from '../../frontend/src/infrastructure/isolation';

export function renderPartialComparison(target: HTMLElement): void {
  const base = experiments[0];

  const experiment = {
    ...base,
    rows: [
      {
        scope: 'region',
        label: 'Subset',
        value: 0.015,
        bp: 500_000,
        n: 2,
        strict: false,
      },
      {
        scope: 'research_region',
        label: 'Subset',
        value: 0.012,
        bp: 500_000,
        n: 4,
        strict: false,
      },
      {
        scope: 'region',
        label: 'Subset',
        value: 0.005,
        bp: 1_000_000,
        n: 3,
        strict: false,
      },
      {
        scope: 'global',
        label: 'All',
        value: 0.012,
        bp: 500_000,
        n: 4,
        strict: false,
      },
    ],
  };

  mount(ExperimentChart, {
    target,
    props: {
      experiment,
      hasReport: true,
      onMinimum(): void {},
      minimum: 0.5,
      result: {
        id: base.id,
        reference_sha256: base.checksum,
        scores: [
          {
            cutoff_bp: 500_000,
            strict: false,
            flagged: true,
            total_bp: 0,
            fraction: 0,
          },
        ],
      },
    },
  });
}
