import { start } from './app/mount';
import { setupLanguage } from './i18n/locale';

void setupLanguage(false).then(() => start());
