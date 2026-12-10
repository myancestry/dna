import { validate } from '../domain/report';
import { checkFile } from '../features/analysis/files';

export async function readReport(file: File) {
  checkFile(file, false);
  const text = await file.text();
  let input: unknown;
  try {
    input = JSON.parse(text);
  } catch {
    throw Error('Could not read this JSON report.');
  }
  return validate(input);
}
