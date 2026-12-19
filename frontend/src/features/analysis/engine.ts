import type { Assembly } from '../../domain/report';

export type EngineRequest =
  { file: File; assembly: Assembly; base: string } | { cancel: true };

export type EngineMessage =
  | { type: 'event'; completed: number }
  | { type: 'error'; message: string }
  | { type: 'result'; report: unknown };

export type EngineFactory = (
  file: File,
  assembly: Assembly,
  signal: AbortSignal,
  progress: (completed: number) => void,
) => Promise<unknown>;

export type Engine = EngineFactory | 'restricted';
