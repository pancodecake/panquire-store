import assert from 'node:assert/strict';
import { test } from 'node:test';
import { languageForCountry } from '../assets/pq-country-languages.js';

test('changing market keeps the active language when the market supports it', () => {
  assert.equal(languageForCountry('FR', ['en', 'fr', 'de'], 'de', 'fr', 'en-US'), 'de');
});

test('saved language and browser preferences precede the country suggestion', () => {
  assert.equal(languageForCountry('FR', ['de', 'fr'], 'ja', 'de', 'fr-CA'), 'de');
  assert.equal(languageForCountry('FR', ['de', 'fr'], 'ja', '', 'de-AT'), 'de');
});

test('regional locales fall back to the base, then the existing market recommendation', () => {
  assert.equal(languageForCountry('BR', ['pt', 'en'], 'pt-BR'), 'pt');
  assert.equal(languageForCountry('BR', ['en', 'pt-BR'], 'ja'), 'pt-BR');
  assert.equal(languageForCountry('BR', ['en'], 'ja'), 'en');
  assert.equal(languageForCountry('BR', [], 'pt-BR'), '');
});
