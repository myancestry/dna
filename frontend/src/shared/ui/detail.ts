export interface Detail {
  title: string;
  sourceUrl?: string;
  notes?: string[];
  headers?: string[];
  rows?: string[][];
}
export function paginateNotes(notes: readonly string[]) {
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
export function wrapRows(rows: readonly string[][]) {
  return rows.flatMap(cells => {
    if (cells.every(c => c.length <= 64)) {
      return [cells];
    }
    const parts = cells.map(c => c.match(/[\s\S]{1,64}/gu) ?? ['']);
    return Array.from({ length: Math.max(...parts.map(c => c.length)) }, (_, i) =>
      parts.map(c => c[i] ?? '')
    );
  });
}
