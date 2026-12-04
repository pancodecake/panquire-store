import assert from 'node:assert/strict';
import { test } from 'node:test';
import { languageForCountry } from '../assets/pq-country-languages.js';

test('country selection uses its recommended language when English is also offered', () => {
  assert.equal(languageForCountry('JP', ['en', 'ja'], '', ['en-US']), 'ja');
  assert.equal(languageForCountry('FR', ['en', 'fr', 'de']), 'fr');
  assert.equal(languageForCountry('US', ['en', 'ja']), 'en');
});

test('an explicit language selection takes precedence when offered by the new market', () => {
  assert.equal(languageForCountry('FR', ['en', 'de', 'fr'], 'de'), 'de');
  assert.equal(languageForCountry('JP', ['en', 'ja'], 'de'), 'ja');
});

test('regional and browser fallbacks choose only languages available for that market', () => {
  assert.equal(languageForCountry('BR', ['pt', 'en']), 'pt');
  assert.equal(languageForCountry('BR', ['en', 'pt-BR']), 'pt-BR');
  assert.equal(languageForCountry('ZZ', ['en', 'de'], '', ['de-AT']), 'de');
  assert.equal(languageForCountry('BR', [], 'pt-BR'), '');
});
