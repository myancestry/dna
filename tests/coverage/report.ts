import { globSync, readFileSync, writeFileSync } from 'node:fs';
import { normalize } from 'node:path';
import coverage, {
  type CoverageMap,
  type CoverageMapData,
  type FileCoverageData,
} from 'istanbul-lib-coverage';
import report from 'istanbul-lib-report';
import maps from 'istanbul-lib-source-maps';
import reports from 'istanbul-reports';
import { codes } from '../../frontend/src/i18n/languages.ts';
import { metric, requireCoverage } from './gate.ts';

const dir = '.cache/coverage/frontend';
const source = maps.createSourceMapStore();

async function remap(input: CoverageMap): Promise<CoverageMap> {
  const output = await source.transformCoverage(input);
  const files = new Set(output.files().map(normalize));

  for (const file of input.files()) {
    if (
      !files.has(normalize(file)) &&
      Object.keys(input.fileCoverageFor(file).statementMap).length > 0
    ) {
      throw new Error(`Coverage source map dropped ${file}`);
    }
  }

  return output;
}

const raw = coverage.createCoverageMap({});

for (const file of globSync(`${dir}/*.json`)) {
  const input: {
    coverage: FileCoverageData;
    map: Parameters<typeof source.registerMap>[1];
  } = JSON.parse(readFileSync(file, 'utf8'));

  raw.addFileCoverage(input.coverage);
  source.registerMap(input.coverage.path, input.map);
}

const modules = [
  'i18n/languages.ts',
  'i18n/locale.ts',
  'app/Language.svelte',
  'shared/format/numbers.ts',
];

const languageFiles = raw
  .files()
  .filter((file) => modules.some((path) => file.endsWith(`/${path}`)));

if (languageFiles.length !== modules.length) {
  throw new Error('Missing localization instrumentation');
}

const languageCoverage = Object.fromEntries(
  await Promise.all(
    codes.map(async (code) => {
      const file = `${dir}/runs/locale-${code}.json`;
      const [browser]: CoverageMapData[] = JSON.parse(
        readFileSync(file, 'utf8'),
      );

      const single = coverage.createCoverageMap({});

      for (const path of languageFiles) {
        if (!browser[path]) {
          throw new Error(`Missing ${code} coverage for ${path}`);
        }

        single.addFileCoverage(browser[path]);
      }

      const mapped = await remap(single);
      const { lines, branches } = mapped.getCoverageSummary();

      return [
        code,
        {
          lines: metric(lines),
          branches: metric(branches),
        },
      ] as const;
    }),
  ),
);

for (const file of globSync(`${dir}/runs/*.json`)) {
  const runs: CoverageMapData[] = JSON.parse(readFileSync(file, 'utf8'));

  for (const run of runs) {
    raw.merge(run);
  }
}

const coverageMap: CoverageMap = await remap(raw);
const context = report.createContext({
  dir: 'coverage/frontend',
  coverageMap,
});

for (const kind of ['text', 'html', 'lcovonly', 'json-summary'] as const) {
  reports.create(kind).execute(context);
}

const { lines, branches } = coverageMap.getCoverageSummary();

requireCoverage('frontend', lines, branches);

writeFileSync(
  'coverage/frontend/locales.json',
  `${JSON.stringify(languageCoverage, null, 2)}\n`,
);

const failures = Object.entries(languageCoverage).filter(
  ([, result]) => !result.lines.pass || !result.branches.pass,
);

if (failures.length > 0) {
  const failedCodes = failures.map(([code]) => code).join(', ');

  throw new Error(
    `Localization coverage below the required threshold for ${failedCodes}`,
  );
}

console.log(
  `${codes.length} languages passed individual line and branch coverage checks.`,
);
