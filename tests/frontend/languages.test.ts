import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { publications } from '../../frontend/src/domain/published-references.ts';
import { thresholds } from '../../frontend/src/domain/roh.ts';
import { codes, languages, resolveLocale, supported } from '../../frontend/src/i18n/languages.ts';

test('browser preference order, regional variants, invalid locales and explicit choices', () => {
  assert.deepEqual(resolveLocale('auto', ['eo', 'de-CH', 'en-GB']), { language: 'de', region: 'de-CH' });
  assert.deepEqual(resolveLocale('auto', ['bad tag', 'en-GB', 'de']), { language: 'en', region: 'en-GB' });
  assert.equal(resolveLocale('auto', ['eo-DE', 'zu-ZA']).language, 'en');
  assert.equal(resolveLocale('de', ['en-US', 'de-AT']).region, 'de-AT');
  assert.equal(resolveLocale('auto', []).language, 'en');
  assert.equal(resolveLocale('en', ['de-DE']).language, 'en');
});
const english = Object.keys(JSON.parse(readFileSync('frontend/src/i18n/de.json', 'utf8')));
test('50 distinct languages and safe fallback', () => {
  assert.equal(codes.length, 50);
  assert.equal(new Set(Object.values(languages)).size, 50);
  for (const invalid of ['', null, undefined, 'constructor', 'toString', '__proto__', 'de-AT', '../fr']) {
    assert.equal(supported(invalid), false);
  }
  assert.equal(resolveLocale('auto', ['no-NO']).language, 'nb');
});
for (const code of codes) {
  test(`complete messages, valid substitutions and regional matching for ${code}`, () => {
    const tag = new Intl.Locale(code).maximize().baseName;
    assert.deepEqual(resolveLocale('auto', ['not valid', 'eo', tag, 'en']), { language: code, region: tag });
    assert.equal(resolveLocale(code, ['eo']).language, code);
    const translations: Record<string, string> =
      code === 'en'
        ? Object.fromEntries(english.map(s => [s, s]))
        : JSON.parse(readFileSync(`frontend/src/i18n/${code}.json`, 'utf8'));
    assert.deepEqual(Object.keys(translations).sort(), [...english].sort());
    for (const title of ['Shared Ancestry', 'Runs of homozygosity']) {
      assert.ok(translations[title]);
      if (code !== 'en') {
        assert.notEqual(translations[title], title);
      }
    }
    const slots = (s: string) => [...s.matchAll(/\{\d+\}/g)].map(m => m[0]).sort();
    for (const [original, translated] of Object.entries(translations)) {
      assert.ok(translated.trim());
      assert.doesNotMatch(translated, /<unk>|\uFFFD/u);
      assert.deepEqual(slots(translated), slots(original), original);
    }
    const descriptions = thresholds.map(t => translations[t.detail]);
    assert.equal(new Set(descriptions).size, thresholds.length);
    if (code !== 'en') {
      for (const t of thresholds) {
        assert.notEqual(translations[t.detail], t.detail);
      }
    }
    for (const label of [
      ...thresholds.map(t => t.detail),
      ...Object.values(publications).flatMap(p => [
        p.note,
        p.label,
        `${p.group} average`,
        `${p.group} averages`
      ]),
      'Compare uses the published length thresholds for each study.',
      'Published means'
    ]) {
      assert.ok(Object.hasOwn(translations, label), label);
    }
  });
}
