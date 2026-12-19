import type { thresholds } from '../../domain/roh';
import { tr } from '../../i18n/locale';

export const meaning = (entry: (typeof thresholds)[number]): string =>
  tr(entry.meaning);
