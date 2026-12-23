import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';

const read = file => fs.readFile(new URL('../' + file, import.meta.url), 'utf8');

test('catalogue, coupons and group photos no longer come from the Supabase cloud', async () => {
  for (const file of ['scripts/build-site.mjs', 'server/main.mjs', 'server/http-server.mjs', 'catalogue.js'])
    assert.doesNotMatch(await read(file), /supabase\.co\/storage/, file);
});

test('browser helper optimizes only photos under /midia/imagens/', async () => {
  const context = { URL, URLSearchParams, window: { location: { hostname: 'sorefrigeracao.com' }, REFRI_CATALOGUE: { imageOptimization: true, imageProvider: 'vps' } } };
  vm.runInNewContext(await read('catalogue-images.js'), context);
  const good = 'https://sorefrigeracao.com/midia/imagens/produto_1.jpg';
  assert.match(context.window.catalogueImageUrl(good), /^\/\.netlify\/images\?/);
  for (const bad of ['https://sorefrigeracao.com/midia/refri-catalogue/a.jpg', 'https://sorefrigeracao.com.evil.example/midia/imagens/a.jpg', 'http://sorefrigeracao.com/midia/imagens/a.jpg'])
    assert.equal(context.window.catalogueImageUrl(bad), bad);
});

test('todo filtro de foto do navegador aceita as fotos da VPS', async () => {
  for (const file of ['catalogue.js', 'carousel.js']) {
    const source = await read(file);
    const filters = [...source.matchAll(/\/\(\^\|\\\.\)\(([^)]*mlstatic[^)]*)\)\$\//g)];
    assert.ok(filters.length >= 1, file);
    for (const [, hosts] of filters) assert.ok(new RegExp('(^|\\.)(' + hosts + ')$').test('sorefrigeracao.com'), file + ': ' + hosts);
  }
});
