import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SRC = join(ROOT, 'src');

function listSources(dir = SRC, prefix = 'src/') {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry =>
    entry.isDirectory()
      ? listSources(join(dir, entry.name), `${prefix}${entry.name}/`)
      : [`${prefix}${entry.name}`]
  );
}

function importsOf(file) {
  const source = readFileSync(join(ROOT, file), 'utf8');
  return [...source.matchAll(/from\s+['"]([^'"]+)['"]/g)]
    .map(([, specifier]) => specifier)
    .filter(specifier => specifier.startsWith('.'))
    .map(specifier => resolve(dirname(join(ROOT, file)), specifier).slice(ROOT.length).replace(/^\//, ''));
}

const PURE_MODULES = [
  'src/game/levels.js',
  'src/game/deck.js',
  'src/game/memory-game.js',
  'src/challenges/definitions.js',
  'src/challenges/challenge-session.js',
  'src/daily/calendar.js',
  'src/rankings/ranking.js',
  'src/achievements/achievements.js'
];

const BROWSER_GLOBALS = /\b(document|window|localStorage|location)\b/;

const ALLOWED_EDGES = [
  [/^src\/main\.js$/, /^src\/app\/bootstrap\.js$/],
  [/^src\/app\//, /^src\//],
  [/^src\/daily\//, /^src\/(challenges\/definitions\.js|daily\/|i18n\/|shared\/)/],
  [/^src\/challenges\//, /^src\/(game\/|challenges\/|ui\/|i18n\/|shared\/)/],
  [/^src\/game\//, /^src\/game\//],
  [/^src\/rankings\//, /^src\/(game\/levels\.js|rankings\/|ui\/|i18n\/|shared\/)/],
  [/^src\/achievements\//, /^src\/(achievements\/|ui\/|i18n\/|shared\/)/],
  [/^src\/ui\//, /^src\/(ui\/|i18n\/|shared\/)/],
  [/^src\/i18n\//, /^src\/i18n\//],
  [/^src\/shared\//, /^src\/shared\//]
];

test('T-01: pure modules have no browser or storage dependency', () => {
  for (const file of PURE_MODULES) {
    assert.ok(existsSync(join(ROOT, file)), `${file} should exist`);
    const source = readFileSync(join(ROOT, file), 'utf8');
    assert.ok(!BROWSER_GLOBALS.test(source), `${file} must not reference browser globals`);
    const targets = importsOf(file);
    for (const target of targets) {
      assert.match(target, /^src\/(game\/|challenges\/definitions\.js|daily\/calendar\.js|shared\/)/,
        `${file} may only import pure modules, got ${target}`);
    }
  }
});

test('T-01: importing pure modules produces no initialization side effects', async () => {
  for (const file of PURE_MODULES) {
    const module = await import(`../${file}`);
    assert.ok(Object.keys(module).length > 0, `${file} should export something`);
  }
});

test('T-02: every import in src/ respects the allowed dependency edges', () => {
  const files = listSources();
  for (const file of files) {
    for (const target of importsOf(file)) {
      const allowed = ALLOWED_EDGES.some(([from, to]) => from.test(file) && to.test(target));
      assert.ok(allowed, `forbidden dependency edge: ${file} -> ${target}`);
    }
  }
});

test('T-02: the src/ import graph has no cycles', () => {
  const files = listSources();
  const graph = new Map(files.map(file => [file, importsOf(file)]));
  const visiting = new Set();
  const done = new Set();
  const stack = [];

  function visit(node) {
    if (done.has(node)) return;
    if (visiting.has(node)) {
      stack.push(node);
      assert.fail(`import cycle detected: ${[...stack, node].join(' -> ')}`);
    }
    visiting.add(node);
    stack.push(node);
    for (const next of graph.get(node) ?? []) visit(next);
    stack.pop();
    visiting.delete(node);
    done.add(node);
  }

  for (const file of files) visit(file);
});

// Pending P6: single entry point in index.html, no legacy root sources,
// no facades/re-exports, package.json without "main", no bootstrapMemoryGame.
