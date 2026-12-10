import { start } from './app/mount';
import { setupLanguage } from './i18n/locale';
import { browserEngine } from './infrastructure/browser-engine';
import { needsIsolationReload } from './infrastructure/isolation';

async function launch() {
  const isolated = globalThis.crossOriginIsolated;
  if (!isolated && import.meta.env.PROD && (await needsIsolationReload())) {
    return location.reload();
  }
  await setupLanguage(true);
  start(isolated ? browserEngine : 'restricted');
}

void launch();
