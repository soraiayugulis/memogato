import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CARD_CATALOG } from '../../src/game/levels.js';

const WWW = fileURLToPath(new URL('../../www', import.meta.url));

function listJs(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry =>
    entry.isDirectory() ? listJs(join(dir, entry.name)) : entry.name.endsWith('.js') ? [join(dir, entry.name)] : []);
}

function importsOf(file) {
  const source = readFileSync(file, 'utf8');
  return [...source.matchAll(/\b(?:import|export)\b[^;'"]*?\bfrom\s*['"]([^'"]+)['"]|\bimport\s*['"]([^'"]+)['"]|\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g)]
    .map(([, from, bare, dynamic]) => from ?? bare ?? dynamic)
    .filter(specifier => specifier.startsWith('.'))
    .map(specifier => resolve(dirname(file), specifier));
}

test('D-01: www package contains the application entry and assets', () => {
  assert.ok(existsSync(join(WWW, 'index.html')), 'www/index.html missing');
  assert.ok(existsSync(join(WWW, 'styles.css')), 'www/styles.css missing');
  assert.ok(existsSync(join(WWW, 'src/main.js')), 'www/src/main.js missing');
  assert.ok(existsSync(join(WWW, 'img')), 'www/img missing');
  assert.ok(existsSync(join(WWW, 'fonts')), 'www/fonts missing');
});

test('D-01: index.html references src/main.js and every module import resolves inside www', () => {
  const html = readFileSync(join(WWW, 'index.html'), 'utf8');
  const script = html.match(/<script[^>]+src="(\.\/?[^"]+)"/)?.[1];
  assert.equal(script, './src/main.js');
  const entry = join(WWW, script);
  const seen = new Set();
  const queue = [entry];
  while (queue.length) {
    const file = queue.shift();
    if (seen.has(file)) continue;
    seen.add(file);
    assert.ok(existsSync(file), `missing module ${file}`);
    assert.ok(file.startsWith(WWW), `import escapes the package: ${file}`);
    queue.push(...importsOf(file));
  }
});

test('D-04: flash integration, translations and target assets match the current sources', () => {
  const root = fileURLToPath(new URL('../..', import.meta.url));
  for (const file of ['styles.css', 'src/app/app.js', 'src/app/daily-controller.js', 'src/daily/calendar.js',
    'src/challenges/flash-session.js', 'src/challenges/flash-controller.js', 'src/challenges/challenge-dialogs.js',
    'src/ui/flash-targets-view.js', 'src/i18n/locales/en.js', 'src/i18n/locales/pt-BR.js']) {
    assert.ok(readFileSync(join(WWW, file)).equals(readFileSync(join(root, file))), `stale packaged file: ${file}`);
  }
  for (const imageId of CARD_CATALOG) {
    assert.ok(existsSync(join(WWW, 'img', `${imageId}.jpeg`)), `missing flash target asset: ${imageId}`);
  }
});

test('D-02: the package does not contain test or tooling files', () => {
  const forbidden = ['tests', 'docs', '.devin', 'node_modules', 'test-results', '.playwright-mcp'];
  for (const name of forbidden) {
    assert.ok(!existsSync(join(WWW, name)), `www/${name} must not be packaged`);
  }
  const jsFiles = listJs(join(WWW, 'src')).map(file => file.slice(WWW.length));
  assert.ok(jsFiles.every(file => !/\.(test|spec)\.js$/.test(file)), 'no spec files allowed in src/');
  assert.ok(jsFiles.every(file => !/fixtures/.test(file)), 'no fixtures allowed in src/');
});

test('D-03: image sources referenced by JavaScript and CSS exist in the package', () => {
  const sources = [];
  for (const file of listJs(join(WWW, 'src'))) {
    for (const match of readFileSync(file, 'utf8').matchAll(/['"`](img\/[^'"`$]+)['"`]/g)) {
      sources.push(match[1]);
    }
  }
  const css = readFileSync(join(WWW, 'styles.css'), 'utf8');
  for (const match of css.matchAll(/url\(["']?(img\/[^"')]+)["']?\)/g)) {
    sources.push(match[1]);
  }
  assert.ok(sources.length > 0, 'no image references found');
  for (const source of sources) {
    assert.ok(existsSync(join(WWW, source)), `missing asset ${source}`);
  }
});
