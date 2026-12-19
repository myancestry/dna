import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'vite';

const source: string | undefined = process.env.FreeDNA_SOURCE_ZIP;

const archive = source
  ? `data:application/zip;base64,${(await readFile(source)).toString('base64')}`
  : undefined;

const bundle: Awaited<ReturnType<typeof build>> = await build({
  define: archive
    ? { 'import.meta.env.VITE_SOURCE_URL': JSON.stringify(archive) }
    : {},
  mode: 'reports',
  publicDir: false,
  build: {
    write: false,
    modulePreload: false,
    assetsInlineLimit: 100_000,
    rollupOptions: {
      input: resolve('frontend/src/viewer.ts'),
      output: {
        codeSplitting: false,
      },
    },
  },
});

if (!('output' in bundle)) {
  throw new Error('Expected one static output');
}

const scripts = bundle.output.filter((file) => file.type === 'chunk');

const styles = bundle.output.filter(
  (file) => file.type === 'asset' && file.fileName.endsWith('.css'),
);

if (scripts.length !== 1 || styles.length !== 1 || bundle.output.length !== 2) {
  throw new Error('Unexpected external assets');
}

const script = scripts[0].code.replace(/<\/script/gi, '<\\/script');

const css = styles
  .map((asset) => (asset.type === 'asset' ? asset.source : ''))
  .join('');

const hash = createHash('sha256').update(script).digest('base64');

const csp = `default-src 'none'; script-src 'sha256-${hash}'; style-src 'unsafe-inline'; font-src data:; img-src data: blob:; base-uri 'none'; form-action 'none'`;

const licenses: string = await readFile(
  'frontend/public/Font-Licenses.txt',
  'utf8',
);

const template: string = await readFile('frontend/index.html', 'utf8');

const html = template
  .replace(
    /^[ \t]*<link rel="(?:icon|apple-touch-icon|manifest)"[^>]*>\r?\n?/gm,
    '',
  )
  .replace(
    '</head>',
    () =>
      `<meta http-equiv="Content-Security-Policy" content="${csp}"><style>${css}</style></head>`,
  )
  .replace(
    /<script[^>]*src="\/src\/main.ts"[^>]*><\/script>/,
    () =>
      `<template id="font-licenses">${licenses}</template><script type="module">${script}</script>`,
  );

if (!html.includes(hash) || !html.includes(script)) {
  throw new Error('Incomplete report viewer');
}

await mkdir('reports-dist', { recursive: true });
await writeFile('reports-dist/FreeDNA-Viewer.html', html);
