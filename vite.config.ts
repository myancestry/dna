import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig, type Plugin } from 'vite';
import { codes, direction, type Language, pageTitle } from './frontend/src/i18n/languages.ts';
import { isolation, policy } from './frontend/src/infrastructure/policy.ts';

const SITE_URL = 'https://myancestry.github.io/dna';

function sourceUrl() {
  const { VITE_SOURCE_URL, GITHUB_SERVER_URL, GITHUB_REPOSITORY } = process.env;
  const url =
    VITE_SOURCE_URL ||
    (GITHUB_REPOSITORY && `${GITHUB_SERVER_URL || 'https://github.com'}/${GITHUB_REPOSITORY}`);
  if (url && new URL(url).protocol !== 'https:') {
    throw Error('Use an HTTPS source URL');
  }
  return url ?? '';
}

const frontend = (path: string) => resolve('frontend', path);

function localizedIndex(html: string, language: Language) {
  const key = 'Shared Ancestry';
  const messages: Record<typeof key, string> =
    language === 'en'
      ? { [key]: key }
      : JSON.parse(readFileSync(frontend(`src/i18n/${language}.json`), 'utf8'));
  const name = pageTitle(messages[key]);
  const title = name.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
  const locale = new Intl.Locale(language).maximize();
  const localeUrl = `${SITE_URL}/${language}/`;

  return html
    .replace(/<title>.*?<\/title>/, () => `<title>${title}</title>`)
    .replace(
      /<meta property="og:title" content="[^"]*"\s*\/?>/,
      () => `<meta property="og:title" content="${title}" />`
    )
    .replace(
      /<meta name="twitter:title" content="[^"]*"\s*\/?>/,
      () => `<meta name="twitter:title" content="${title}" />`
    )
    .replace(
      /<link rel="canonical" href="[^"]*"\s*\/?>/,
      () => `<link rel="canonical" href="${localeUrl}" />`
    )
    .replace(
      /<meta property="og:url" content="[^"]*"\s*\/?>/,
      () => `<meta property="og:url" content="${localeUrl}" />`
    )
    .replace(
      'property="og:locale" content="en_US"',
      `property="og:locale" content="${language}_${locale.region}"`
    )
    .replace(
      /(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/,
      (_: string, open: string, raw: string, close: string) => {
        const data: Record<string, unknown> = JSON.parse(raw);
        const json = JSON.stringify({ ...data, name, url: localeUrl, inLanguage: language }).replaceAll(
          '<',
          '\\u003c'
        );
        return `${open}${json}${close}`;
      }
    )
    .replace(
      '<html lang="en">',
      `<html lang="${language}" dir="${direction(language)}" data-language="${language}">`
    )
    .replace('<head>', '<head><base href="../">');
}

function buildSitemap() {
  const urls = [`${SITE_URL}/`, ...codes.map(code => `${SITE_URL}/${code}/`)];
  const entries = urls.map(url => `  <url><loc>${url}</loc></url>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}

const integration: Plugin = {
  name: 'mydna',
  enforce: 'post',
  generateBundle(_, bundle) {
    const html = bundle['index.html'];
    if (html?.type !== 'asset') {
      return;
    }
    for (const language of codes) {
      this.emitFile({
        type: 'asset',
        fileName: `${language}/index.html`,
        source: localizedIndex(String(html.source), language)
      });
    }
    this.emitFile({
      type: 'asset',
      fileName: 'sitemap.xml',
      source: buildSitemap()
    });
  },
  configureServer(server) {
    const stamp = frontend('public/engines/rust/.build-stamp');
    const reload = (path: string) => {
      if (path === stamp) {
        server.ws.send({ type: 'full-reload', path: '*' });
      }
    };
    server.watcher.add(stamp).on('add', reload).on('change', reload);
  },
  transformIndexHtml(html, ctx) {
    if (ctx.server) {
      const locale = codes.find(code => ctx.originalUrl?.split('?')[0] === `/${code}/`);
      return locale ? localizedIndex(html, locale) : html;
    }
    return [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: policy },
        injectTo: 'head-prepend'
      },
      {
        tag: 'link',
        attrs: { rel: 'alternate', hreflang: 'x-default', href: `${SITE_URL}/` },
        injectTo: 'head'
      },
      ...codes.map(code => ({
        tag: 'link',
        attrs: { rel: 'alternate', hreflang: code, href: `${SITE_URL}/${code}/` },
        injectTo: 'head' as const
      }))
    ];
  }
};

export default defineConfig(({ mode }) => ({
  root: frontend('.'),
  base: './',
  optimizeDeps: { entries: ['index.html', 'src/infrastructure/analysis.worker.ts'] },
  plugins: [svelte({ configFile: false }), integration],
  define: { 'import.meta.env.VITE_SOURCE_URL': JSON.stringify(sourceUrl()) },
  build: {
    outDir: resolve('dist'),
    emptyOutDir: true,
    rollupOptions:
      mode === 'reports'
        ? {}
        : {
            input: {
              index: frontend('index.html'),
              'isolation-sw': frontend('src/infrastructure/isolation-sw.ts')
            },
            output: {
              entryFileNames: chunk =>
                chunk.name === 'isolation-sw' ? 'isolation-sw.js' : 'assets/[name]-[hash].js'
            }
          }
  },
  worker: { format: 'es' },
  server: { headers: isolation },
  preview: { headers: { ...isolation, 'Content-Security-Policy': policy } }
}));
