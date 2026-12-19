import { directComparison } from '../../domain/direct';
import { type Report, validate } from '../../domain/report';
import { readReport } from '../../infrastructure/reports';
import { experiments, originalId } from '../comparison/experiment';
import type { Engine, EngineFactory } from './engine';
import { JSON_STAGES, STAGES } from './stages';

export class Analysis {
  report: Report | null = $state.raw(null);
  filename = $state('No file selected');
  stages = $state.raw(STAGES);
  shown = $state(0);
  running = $state(false);
  failure: string | null = $state(null);

  progress = $derived(
    this.report
      ? 100
      : Math.min(99, Math.round((this.shown / this.stages.length) * 100)),
  );

  phase = $derived.by(() => {
    if (this.failure) {
      return 'Error';
    }

    if (this.running) {
      return 'Analysing';
    }

    return this.report ? 'Complete' : 'Ready';
  });

  private controller?: AbortController;
  private readonly engine?: EngineFactory;
  readonly reportHint?: string;

  constructor(engine?: Engine) {
    if (typeof engine === 'function') {
      this.engine = engine;
    } else {
      this.stages = JSON_STAGES;
      this.reportHint =
        engine === 'restricted'
          ? 'Browser isolation is unavailable. Reload before selecting a raw DNA file or open a JSON report.'
          : 'Use the full FreeDNA app to analyse raw DNA files.';
    }
  }

  destroy(): void {
    this.controller?.abort();
    this.controller = undefined;
    this.running = false;
  }

  async choose(file: File): Promise<void> {
    this.destroy();
    this.controller = new AbortController();

    const { signal } = this.controller;
    const json = /\.json$/i.test(file.name);

    this.filename = file.name;
    this.stages = json ? JSON_STAGES : STAGES;
    this.shown = 0;
    this.report = null;
    this.failure = null;
    this.running = true;

    try {
      const result = json
        ? await readReport(file)
        : await this.analyse(file, signal);

      if (signal.aborted) {
        return;
      }

      this.report = result;
      this.shown = this.stages.length;
    } catch (error) {
      if (!signal.aborted) {
        this.failure = error instanceof Error ? error.message : String(error);
      }
    } finally {
      if (!signal.aborted) {
        this.destroy();
      }
    }
  }

  private async analyse(file: File, signal: AbortSignal): Promise<Report> {
    if (!this.engine) {
      throw new Error(
        `This viewer opens FreeDNA JSON reports. ${this.reportHint}`,
      );
    }

    const raw = await this.engine(file, 'auto', signal, (completed) => {
      if (!signal.aborted) {
        this.shown = completed;
      }
    });

    const report = validate(raw);

    if (report.method !== 'plink') {
      throw new Error('Expected a PLINK report.');
    }

    const reference = experiments.find(
      (experiment) => experiment.id === originalId,
    );

    const direct = directComparison(report, reference);

    return direct ? { ...report, direct } : report;
  }
}
