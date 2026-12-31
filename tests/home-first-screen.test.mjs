import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

const read = name => fs.readFile(new URL(`../${name}`, import.meta.url), 'utf8');
const html = await read('index.html');

test('o topo traz atalhos por ferramenta que apontam para categorias existentes', () => {
  const nav = html.match(/<nav class="hero-shortcuts"[^>]*>(.*?)<\/nav>/s);
  assert.ok(nav, 'atalhos ausentes no topo');
  const links = [...nav[1].matchAll(/href="([^"]+)"/g)].map(m => m[1]);
  assert.equal(links.length, 5);
  const categorias = html.slice(html.indexOf('<nav class="home-categories"'));
  for (const link of links) assert.ok(categorias.includes(`href="${link}"`), `${link} não está na lista de categorias`);
  assert.ok(html.indexOf('hero-shortcuts') < html.indexOf('class="hero-visual'), 'atalhos devem vir antes do carrossel');
});

test('no celular a vitrine é uma fileira só e o convite fica em barra fixa', async () => {
  const mobile = await read('mobile-refinements.css');
  assert.match(mobile, /\.deals-layout\{display:flex;[^}]*overflow-x:auto/);
  assert.match(mobile, /\.deals-list\{display:contents\}/);
  const join = await read('floating-join.css');
  assert.match(join, /@media\(max-width:700px\)\{\s*\.mobile-join\{left:0;right:0;bottom:0/);
  assert.match(join, /body\{padding-bottom:calc\(64px \+ env\(safe-area-inset-bottom\)\)\}/);
});

test('o tema novo carrega por último e está na lista de arquivos servidos', async () => {
  assert.match(html, /href="floating-join\.css"><link rel="stylesheet" href="tema\.css">/);
  for (const file of ['server/http-server.mjs', 'scripts/build-site.mjs']) assert.ok((await read(file)).includes("'tema.css'"), file);
  const tema = await read('tema.css');
  assert.match(tema, /\.hero-band,\.hero\{background:var\(--ice\)/);
  assert.match(tema, /\.catalogue-discount\{position:absolute/);
});
