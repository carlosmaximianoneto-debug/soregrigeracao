import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import { createGroupsPage, createVpsServer, GROUP_INVITE, GROUP_REDIRECT_SECONDS, GROUPS_PAGE_HTML, renderGroupsPage } from '../server/http-server.mjs';

async function start(t) {
  const distDir = await fs.mkdtemp(path.join(os.tmpdir(), 'refri-grupos-'));
  const server = createVpsServer({ distDir,
    seoHandler: async () => new Response('seo', { status: 404 }),
    clickHandler: async () => new Response(null, { status: 204 }),
    imageHandler: async () => new Response('image') });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}`;
}

test('a página /grupos aponta para um convite válido e abre sozinha em até 30 s', () => {
  assert.match(GROUP_INVITE, /^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]{20,24}$/);
  assert.ok(GROUP_REDIRECT_SECONDS >= 0 && GROUP_REDIRECT_SECONDS <= 30);
  assert.ok(GROUPS_PAGE_HTML.includes(`href="${GROUP_INVITE}"`), 'o botão funciona sem JavaScript');
  assert.match(GROUPS_PAGE_HTML, /name="viewport"[^>]*width=device-width/);
  assert.match(GROUPS_PAGE_HTML, /noindex/);
  assert.ok(!/fonts\.googleapis/.test(GROUPS_PAGE_HTML), 'fontes servidas pelo próprio site');
  for (const src of GROUPS_PAGE_HTML.matchAll(/src="([^"]+)"/g)) {
    const url = new URL(src[1].replaceAll('&amp;', '&'), 'https://sorefrigeracao.com');
    assert.equal(url.pathname, '/.netlify/images');
    assert.deepEqual([...url.searchParams.keys()].sort(), ['fit', 'fm', 'q', 'url', 'w']);
    assert.match(url.searchParams.get('url'), /^https:\/\/sorefrigeracao\.com\/midia\/imagens\/produto_\d+\.jpg$/);
  }
  // O evento usa uma combinação já aceita pelo coletor e pela tabela diária.
  assert.match(GROUPS_PAGE_HTML, /"placement":"home_direct"|placement:'home_direct'/);
});

test('/grupos responde HTML e os apelidos redirecionam preservando UTM', async t => {
  const base = await start(t);
  const page = await fetch(base + '/grupos?utm_source=instagram');
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type'), /^text\/html/);
  assert.equal(page.headers.get('x-frame-options'), 'DENY');
  assert.ok((await page.text()).includes(GROUP_INVITE));
  for (const alias of ['/grupos/', '/grupo', '/grupo/']) {
    const moved = await fetch(base + alias + '?utm_source=ig', { redirect: 'manual' });
    assert.equal(moved.status, 301);
    assert.equal(moved.headers.get('location'), '/grupos?utm_source=ig');
  }
  assert.equal((await fetch(base + '/grupos', { method: 'POST' })).status, 405);
  const head = await fetch(base + '/grupos?fbclid=abc', { method: 'HEAD' });
  assert.equal(head.status, 200);
});

test('/grupos sem marca de anúncio vai direto para o convite, sem carregar a página', async t => {
  const base = await start(t);
  for (const method of ['GET', 'HEAD']) {
    for (const url of ['/grupos', '/grupos?x=1', '/grupos?ref=utm_source']) {
      const direct = await fetch(base + url, { method, redirect: 'manual' });
      assert.equal(direct.status, 302);
      assert.equal(direct.headers.get('location'), GROUP_INVITE);
      assert.equal(direct.headers.get('cache-control'), 'no-store');
      assert.equal(await direct.text(), '');
    }
  }
  for (const url of ['/grupos?fbclid=abc', '/grupos?a=1&utm_campaign=x', '/grupos?pagina=1']) {
    const page = await fetch(base + url, { redirect: 'manual' });
    assert.equal(page.status, 200);
    assert.ok((await page.text()).includes(GROUP_INVITE));
  }
});

const ids = [...GROUPS_PAGE_HTML.matchAll(/<img src="[^"]*produto_(\d+)\.jpg/g)].map(match => Number(match[1]));
const rows = (price = 137, discount = 54) => ids.map(id => ({ id, price, discount }));
const catalogue = products => async () => Response.json({ products });

test('a pessoa pode impedir a abertura automática do grupo', () => {
  assert.match(GROUPS_PAGE_HTML, /<button class="stop" id="stop" type="button">Não abrir<\/button>/);
});

test('sem catálogo a vitrine aparece sem preço e sem valor quebrado', () => {
  assert.ok(ids.length >= 8);
  assert.ok(!/R\$|undefined|NaN|null/.test(GROUPS_PAGE_HTML.replace(/<script>[\s\S]*?<\/script>/g, '')));
});

test('a vitrine usa preço e desconto do catálogo e esconde produto que saiu', () => {
  const map = new Map(ids.slice(1).map(id => [id, { price: 1234.5, discount: 3 }]));
  map.set(ids[1], { price: 87.35, discount: 43 });
  const html = renderGroupsPage(map);
  assert.ok(!html.includes('produto_' + ids[0] + '.jpg'));
  assert.ok(html.includes('R$ 87,35') && html.includes('R$ 1.234,50'));
  assert.equal([...html.matchAll(/class="off"/g)].length, 1, 'desconto menor que 5% não vira selo');
  assert.ok(html.includes('−43%'));
});

test('a vitrine guarda a leitura por 5 min e mantém a última boa quando o catálogo falha', async () => {
  let clock = 0, calls = 0, answer = catalogue(rows());
  const page = createGroupsPage({ now: () => clock, fetchImpl: async () => { calls++; return answer(); } });
  assert.ok((await page()).includes('R$ 137,00'));
  await page(); assert.equal(calls, 1);
  answer = async () => { throw new Error('fora do ar'); };
  clock += 6 * 60_000; await page(); await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls, 2);
  assert.ok((await page()).includes('R$ 137,00'));
  clock += 7 * 3600_000; await page(); await new Promise(resolve => setImmediate(resolve));
  assert.equal(await page(), GROUPS_PAGE_HTML, 'preço velho demais não fica no ar');
});

test('catálogo fora do ar na primeira visita não derruba a página', async () => {
  const page = createGroupsPage({ fetchImpl: async () => new Response('', { status: 502 }) });
  assert.equal(await page(), GROUPS_PAGE_HTML);
});
