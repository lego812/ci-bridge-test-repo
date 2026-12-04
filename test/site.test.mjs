import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { test } from 'node:test';

const entry = new URL('../src/index.html', import.meta.url);
const html = await readFile(entry, 'utf8');
const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
const uniqueIds = new Set(ids);

test('internal links point to unique section IDs', () => {
  assert.equal(ids.length, uniqueIds.size, 'HTML IDs must be unique');

  const links = [...html.matchAll(/\shref="#([^"]+)"/g)];
  assert.ok(links.length > 0, 'Expected in-page navigation');
  for (const [, target] of links) {
    assert.ok(uniqueIds.has(target), `Missing link target #${target}`);
  }
});

test('local assets exist and use relative paths', async () => {
  const assets = [...html.matchAll(/\s(?:src|href)="([^"#]+)"/g)]
    .map((match) => match[1])
    .filter((reference) => !reference.startsWith('https://'));

  assert.ok(assets.length > 0, 'Expected local assets');
  for (const reference of assets) {
    assert.ok(reference.startsWith('./'), `Use a relative path for ${reference}`);
    const asset = await stat(new URL(reference, entry));
    assert.ok(asset.isFile(), `Missing asset ${reference}`);
  }
});

test('each scenario tab has its own panel', () => {
  const targets = [...html.matchAll(/\saria-controls="([^"]+)"/g)].map((match) => match[1]);
  const panels = [...html.matchAll(/<section class="scenario-panel" id="([^"]+)"/g)]
    .map((match) => match[1]);

  assert.equal(targets.length, 4, 'Expected four scenario steps');
  assert.deepEqual(targets, panels);
});
