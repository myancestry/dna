import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { publications } from '../../frontend/src/domain/published-references.ts';
import { thresholds } from '../../frontend/src/domain/roh.ts';
import {
  codes,
  isEnglish,
  languages,
  resolveLocale,
  savedLanguage,
  supported,
} from '../../frontend/src/i18n/languages.ts';

import { englishWording } from '../../frontend/src/i18n/locale.ts';

test('browser preference order, regional variants, invalid locales and explicit choices', () => {
  assert.deepEqual(resolveLocale('auto', ['eo', 'de-CH', 'en-GB']), {
    language: 'de',
    region: 'de-CH',
  });

  assert.deepEqual(resolveLocale('auto', ['bad tag', 'en-GB', 'de']), {
    language: 'en-GB',
    region: 'en-GB',
  });

  assert.equal(resolveLocale('auto', ['eo-DE', 'zu-ZA']).language, 'zu');
  assert.equal(resolveLocale('de', ['en-US', 'de-AT']).region, 'de-AT');
  assert.equal(resolveLocale('auto', []).language, 'en-GB');
  assert.equal(resolveLocale('en-GB', ['de-DE']).language, 'en-GB');
});

const english = Object.keys(
  JSON.parse(readFileSync('frontend/src/i18n/de.json', 'utf8')),
);

test('regional Spanish and Portuguese retain browser formatting and old preferences', () => {
  for (const [tag, language] of Object.entries({
    'es-MX': 'es-419',
    'es-AR': 'es-419',
    'es-US': 'es-419',
    'es-419': 'es-419',
    'es-ES': 'es-ES',
    es: 'es-ES',
    'pt-BR': 'pt-BR',
    pt: 'pt-BR',
    'pt-PT': 'pt-PT',
    'pt-AO': 'pt-PT',
  })) {
    assert.deepEqual(resolveLocale('auto', [tag]), { language, region: tag });
    assert.equal(savedLanguage(tag.slice(0, 2), ['fr', tag]), language);
  }
  assert.equal(savedLanguage('es', ['pt-PT']), 'es-ES');
  assert.equal(savedLanguage('pt', []), 'pt-BR');
  assert.equal(savedLanguage('constructor', []), undefined);
  assert.equal(resolveLocale('pt-PT', ['pt-BR']).region, 'pt-PT');
  assert.equal(resolveLocale('es-ES', ['es-AR']).region, 'es-ES');
});

test('British and American English share messages with regional spelling', () => {
  assert.equal(savedLanguage('en', ['en-US']), 'en-GB');
  assert.equal(resolveLocale('auto', ['en-US']).language, 'en-US');
  assert.equal(resolveLocale('auto', ['en']).language, 'en-GB');
  assert.deepEqual(resolveLocale('auto', ['en-NZ']), {
    language: 'en-GB',
    region: 'en-NZ',
  });
  assert.equal(resolveLocale('en-US', ['en-GB']).region, 'en-US');
  assert.equal(englishWording['en-GB']['Color theme'], 'Colour theme');
  assert.equal(englishWording['en-US'].Analysing, 'Analyzing');
});

test('96 distinct locales and safe fallback', () => {
  assert.equal(codes.length, 96);
  assert.equal(new Set(Object.values(languages)).size, 96);

  for (const invalid of [
    '',
    null,
    undefined,
    'constructor',
    'toString',
    '__proto__',
    'de-AT',
    '../fr',
  ]) {
    assert.equal(supported(invalid), false);
  }

  assert.equal(resolveLocale('auto', ['no-NO']).language, 'nb');

  for (const tag of ['pnb-PK', 'pa-Arab', 'pa-PK', 'lah-PK']) {
    assert.equal(resolveLocale('auto', [tag]).language, 'pnb');
  }

  assert.equal(resolveLocale('auto', ['pa-IN', 'ur-PK']).language, 'pa-Guru');
  assert.equal(resolveLocale('auto', ['pa-Guru-PK']).language, 'pa-Guru');
  assert.equal(resolveLocale('auto', ['pa-Arab-IN']).language, 'pnb');
  assert.equal(resolveLocale('auto', ['kmr-TR']).language, 'ku');
  assert.equal(resolveLocale('auto', ['ku-Arab', 'ar']).language, 'ar');
  assert.equal(resolveLocale('auto', ['gd-GB']).language, 'gd');
  assert.equal(resolveLocale('auto', ['tl-PH']).language, 'fil');
});

for (const code of codes) {
  test(`complete messages, valid substitutions and regional matching for ${code}`, () => {
    const tag = new Intl.Locale(code).maximize().baseName;

    assert.deepEqual(resolveLocale('auto', ['not valid', 'eo', tag, 'en']), {
      language: code,
      region: tag,
    });

    assert.equal(resolveLocale(code, ['eo']).language, code);

    const translations: Record<string, string> = isEnglish(code)
      ? {
          ...Object.fromEntries(english.map((message) => [message, message])),
          ...englishWording[code],
        }
      : JSON.parse(readFileSync(`frontend/src/i18n/${code}.json`, 'utf8'));

    assert.deepEqual(Object.keys(translations).sort(), [...english].sort());

    for (const title of ['Ancestry Analysis', 'Shared Ancestry']) {
      assert.ok(translations[title]);

      if (!isEnglish(code)) {
        assert.notEqual(translations[title], title);
      }
    }

    const slots = (message: string): string[] =>
      [...message.matchAll(/\{\d+\}/g)].map((match) => match[0]).sort();

    for (const [original, translated] of Object.entries(translations)) {
      assert.ok(translated.trim());
      assert.doesNotMatch(translated, /<unk>|\uFFFD/u);
      assert.deepEqual(slots(translated), slots(original), original);
    }

    const descriptions = thresholds.map(
      (threshold) => translations[threshold.meaning],
    );

    assert.equal(new Set(descriptions).size, thresholds.length);

    if (!isEnglish(code)) {
      for (const threshold of thresholds) {
        assert.notEqual(translations[threshold.meaning], threshold.meaning);
      }
    }

    for (const label of [
      ...thresholds.flatMap((threshold) => [
        threshold.meaning,
        threshold.category,
        ...(threshold.context
          ? [threshold.context.heading, threshold.context.text]
          : []),
      ]),
      ...Object.values(publications).flatMap((publication) => [
        publication.note,
        publication.label,
        `${publication.group} average`,
        `${publication.group} averages`,
      ]),
      'Compare uses the published length thresholds for each study.',
      'Published means',
    ]) {
      assert.ok(Object.hasOwn(translations, label), label);
    }
  });
}
