import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { type TestContext, test } from 'node:test';
import { required as paths, verifyAssets } from '../../scripts/stage-plink.ts';

function fixture(t: TestContext): string {
  const dir = mkdtempSync(join(tmpdir(), 'atlas-plink-'));

  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  const assets: Record<string, string> = {};

  for (const path of paths) {
    const target = join(dir, path);

    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, path);
    assets[path] = createHash('sha256').update(path).digest('hex');
  }

  writeFileSync(
    join(dir, 'receipt.json'),
    JSON.stringify({ fingerprint: 'a'.repeat(64), assets }),
  );

  return dir;
}

test('staging receipt accepts all matching files', (t) => {
  assert.equal(verifyAssets(fixture(t)).fingerprint, 'a'.repeat(64));
});

test('staging receipt rejects modified assets', (t) => {
  const dir = fixture(t);

  writeFileSync(join(dir, paths[0]), 'modified');

  assert.throws(() => verifyAssets(dir), /hash mismatch/);
});

test('staging receipt rejects unlisted files', (t) => {
  const dir = fixture(t);

  writeFileSync(join(dir, 'extra'), 'extra');

  assert.throws(() => verifyAssets(dir), /hash mismatch/);
});

test('staging receipt rejects missing files', (t) => {
  const dir = fixture(t);

  rmSync(join(dir, paths[0]));

  assert.throws(() => verifyAssets(dir), /Missing assets/);
});

test('staging receipt rejects symlinks', {
  skip: process.platform === 'win32',
}, (t) => {
  const dir = fixture(t);

  symlinkSync(join(dir, paths[0]), join(dir, 'link'));

  assert.throws(() => verifyAssets(dir), /non-regular/);
});
