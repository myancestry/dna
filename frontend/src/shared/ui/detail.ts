import type { Source } from '../../domain/sources';

export interface Detail {
  title: string;
  sourceUrl?: string;
  notes?: string[];
  citations?: Source[];
  headers?: string[];
  rows?: string[][];
}

export function paginateNotes(notes: readonly string[]): string[][] {
  const pages: string[][] = [];

  for (const note of notes) {
    const last = pages.at(-1);

    if (!last || last.join('').length + note.length > 360) {
      pages.push([note]);
    } else {
      last.push(note);
    }
  }

  return pages;
}

export function wrapRows(rows: readonly string[][]): string[][] {
  return rows.flatMap((cells) => {
    if (cells.every((cell) => cell.length <= 64)) {
      return [cells];
    }

    const parts = cells.map((cell) => cell.match(/[\s\S]{1,64}/gu) ?? ['']);

    return Array.from(
      { length: Math.max(...parts.map((part) => part.length)) },
      (_, index) => parts.map((part) => part[index] ?? ''),
    );
  });
}
