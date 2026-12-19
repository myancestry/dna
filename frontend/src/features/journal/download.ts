import type { Dashboard } from '../../domain/dashboard';
import { makeJournal } from './journal';

export function downloadJournal(model: Dashboard): void {
  const file = new Blob([makeJournal(model)], { type: 'application/pdf' });
  const link = document.createElement('a');

  link.download = `FreeDNA-${model.minimum}Mb.pdf`;
  link.href = URL.createObjectURL(file);

  document.body.append(link);

  try {
    link.click();
  } finally {
    link.remove();

    window.setTimeout(() => URL.revokeObjectURL(link.href), 30_000);
  }
}
