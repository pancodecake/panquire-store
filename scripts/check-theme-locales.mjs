import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../', import.meta.url);
const read = (file) => readFileSync(new URL(file, root), 'utf8');
const parse = (text) => JSON.parse(text.replace(/^\s*\/\*[\s\S]*?\*\//, '').replace(/^\s*\/\/.*$/gm, ''));
const flatten = (node, prefix = '') => Object.entries(node).flatMap(([name, value]) => {
  const key = prefix + name;
  return value && typeof value === 'object' ? flatten(value, key + '.') : [[key, value]];
});
const placeholderNames = (value) => [...new Set(
  [...String(value).matchAll(/{{\s*([\w.-]+)\s*}}/g)].map(([, name]) => name)
)].sort().join(',');
const walk = (dir) => readdirSync(new URL(dir + '/', root), { withFileTypes: true })
  .flatMap((entry) => entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]);
const baseline = new Map(flatten(parse(read('locales/en.default.json'))));
const requested = process.argv.slice(2);
const locales = requested.length ? requested : walk('locales')
  .filter((file) => file.endsWith('.json') && !file.endsWith('.schema.json') && !file.endsWith('en.default.json'))
  .map((file) => file.split(/[/\\]/).at(-1).replace(/\.json$/, ''));
const themeFiles = ['layout', 'templates', 'sections', 'blocks', 'snippets'].flatMap(walk);
const referenced = new Map();
const candidates = [];
for (const path of themeFiles.filter((file) => file.endsWith('.liquid'))) {
  const file = path.replaceAll('\\', '/');
  const source = read(file);
  for (const [, key] of source.matchAll(/['"]([\w.-]+)['"]\s*\|\s*t\b/g)) {
    if (!key.endsWith('.')) referenced.set(key, file);
  }
  const markup = source.replace(/{%\s*(schema|style|stylesheet|javascript|comment|doc)\b[^%]*%}[\s\S]*?{%\s*end\1\s*%}/g, '');
  const literals = [...markup.matchAll(/>\s*([A-Z][^<>{}\n]*\s+[\w][^<>{}\n]*)\s*</g)]
    .map(([, label]) => label.trim()).filter((label) => label.length > 8 && /[a-z]{3}/.test(label));
  if (literals.length) candidates.push({ file, count: literals.length, examples: literals.slice(0, 2) });
}

const results = locales.map((locale) => {
  const translations = new Map(flatten(parse(read(`locales/${locale}.json`))));
  const missing = [];
  const interpolation = [];
  const inactiveInterpolation = [];
  let identical = 0;
  for (const [key, english] of baseline) {
    const value = translations.get(key);
    if (typeof value !== 'string' || !value.trim()) missing.push(key);
    else if (placeholderNames(value) !== placeholderNames(english)) {
      (referenced.has(key) ? interpolation : inactiveInterpolation).push(key);
    }
    if (value === english) identical++;
  }
  return { locale, total: baseline.size, present: baseline.size - missing.length, missing, interpolation, inactiveInterpolation, identical };
});
const unreferenced = [...baseline.keys()].filter((key) => !referenced.has(key));
const unresolved = [...referenced].filter(([key]) => !baseline.has(key) &&
  ![...baseline.keys()].some((candidate) => candidate.startsWith(key + '.')));
const templateCount = themeFiles.filter((file) => /^templates[/\\]/.test(file)).length;
console.log(JSON.stringify({
  templateCount, literalKeyCount: referenced.size, defaultKeys: baseline.size, locales: results,
  unresolved, unreferenced, hardcodedCandidates: candidates,
}, null, 2));
if (unresolved.length || results.some(({ missing, interpolation }) => missing.length || interpolation.length)) {
  process.exitCode = 1;
}
