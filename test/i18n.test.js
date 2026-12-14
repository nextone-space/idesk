// Every t('…') / tx('…') in the source has an English entry.
import test from 'node:test';
import assert from 'node:assert';
import { readFileSync, readdirSync } from 'node:fs';
import en from '../src/shared/locales/en/index.js';

const files = readdirSync('src', { recursive: true }).map((f) => f.replaceAll('\\', '/'))
  .filter((f) => /\.(tsx?|js)$/.test(f) && !f.endsWith('.d.ts') && !f.startsWith('shared/locales/'));

/** Text of the string literal(s) passed to t / tx / tn. */
export function keys(source) {
  const code = source.replace(/^\s*\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  return [...code.matchAll(/(?<![\w.])(?:t|tx|tn)\(\s*'((?:[^'\\\n]|\\.)*)'/g)].map((m) => JSON.parse('"' + m[1].replace(/\\'/g, "'").replace(/(?<!\\)"/g, '\\"') + '"'));
}

test('English covers every UI string', () => {
  const missing = new Set();
  for (const f of files) for (const k of keys(readFileSync('src/' + f, 'utf8'))) if (!(k in en)) missing.add(k);
  assert.deepStrictEqual([...missing], []);
});
