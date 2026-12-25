import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const CLOUD = 'https://xlwiwxaghbkdwbtwagwo.supabase.co', VPS = 'https://conta.sorefrigeracao.com';
const HASH = 'a'.repeat(56);
const script = fs.readFileSync(new URL('../nova-senha/index.html', import.meta.url), 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];

// Navegador falso: so o que a pagina usa. `respond` decide a resposta de cada chamada.
function open(search, respond) {
  const nodes = {}, calls = [], bar = { replaced: null };
  const el = id => nodes[id] ??= { id, hidden: !['form-card'].includes(id), textContent: '', innerHTML: '', value: '', disabled: false, dataset: {},
    listeners: {}, addEventListener(t, f) { this.listeners[t] = f; }, focus() {}, setAttribute() {} };
  const context = { document: { getElementById: el, querySelectorAll: () => [] }, history: { replaceState: (_a, _b, p) => { bar.replaced = p; assert.equal(calls.length, 0); } },
    location: { search, pathname: '/nova-senha/' }, URLSearchParams, TextEncoder, AbortSignal, encodeURIComponent, JSON, Array, Boolean, Map, Object, Promise,
    fetch: async (url, o = {}) => { const c = { url: String(url), method: o.method || 'GET', apikey: o.headers?.apikey, auth: o.headers?.Authorization, destino: o.headers?.['x-destino'], body: o.body && JSON.parse(o.body) }; calls.push(c);
      const [status, body] = respond(c); return { ok: status < 400, status, json: async () => body }; } };
  vm.runInNewContext(script, context);
  const submit = async (password, { confirm = password, code = '' } = {}) => { el('password').value = password; el('confirm').value = confirm; el('mfa-code').value = code;
    await el('form').listeners.submit({ preventDefault() {} }); await new Promise(r => setImmediate(r)); };
  const visible = () => ['form-card', 'done-card', 'invalid-card', 'other-card'].filter(id => !el(id).hidden);
  return { calls, bar, el, submit, visible, ready: Boolean(nodes.form?.listeners.submit), steps: () => calls.map(c => c.method + ' ' + c.url.replace(CLOUD, 'NUVEM').replace(VPS, 'VPS')) };
}
const appUser = { id: 'u1', app_metadata: { application: 'so_refrigeracao' } };
const panelUser = { id: 'p1', app_metadata: {}, factors: [{ id: 'f1', factor_type: 'totp', status: 'verified' }] };
const server = (user, { admins = [] } = {}) => c => {
  if (c.url.endsWith('/auth/v1/verify')) return [200, { access_token: 't1', user }];
  if (c.url.includes('/acbot_admins')) return [200, admins];
  if (c.url.endsWith('/challenge')) return [200, { id: 'c1' }];
  if (/\/factors\/f1\/verify$/.test(c.url)) return [200, { access_token: 't2' }];
  if (c.url.endsWith('/auth/v1/user')) return [200, {}];
  return [204, {}];
};
const link = extra => `?token_hash=${HASH}&type=recovery${extra}`;

test('link sem marca, conta do app: tudo no Supabase online, como hoje', async () => {
  const page = open(link(''), server(appUser));
  assert.equal(page.calls.length, 0); assert.equal(page.bar.replaced, '/nova-senha/');
  await page.submit('senha-nova-1');
  assert.deepEqual(page.steps(), ['POST NUVEM/auth/v1/verify', 'PUT NUVEM/auth/v1/user', 'POST NUVEM/auth/v1/logout?scope=local']);
  assert.deepEqual(page.visible(), ['done-card']);
  assert.ok(page.calls.every(c => c.apikey.startsWith('sb_publishable_') && c.destino === undefined));
});
test('link sem marca, ADM do painel: 12 caracteres e autenticador, como hoje', async () => {
  const page = open(link(''), server(panelUser, { admins: [{ user_id: 'p1' }] }));
  await page.submit('senha-de-painel-1');
  assert.equal(page.el('mfa').hidden, false);
  await page.submit('senha-de-painel-1', { code: '123456' });
  assert.deepEqual(page.steps(), ['POST NUVEM/auth/v1/verify', 'GET NUVEM/rest/v1/acbot_admins?select=user_id&user_id=eq.p1', 'POST NUVEM/auth/v1/factors/f1/challenge',
    'POST NUVEM/auth/v1/factors/f1/verify', 'PUT NUVEM/auth/v1/user', 'POST NUVEM/auth/v1/logout?scope=local']);
  assert.deepEqual(page.visible(), ['done-card']);
});
test('link da VPS, conta do app: fala só com o endereço do login e força a VPS em todas as chamadas', async () => {
  const page = open(link('&em=vps'), server(appUser));
  assert.equal(page.calls.length, 0); assert.equal(page.bar.replaced, '/nova-senha/');
  await page.submit('senha-nova-1');
  assert.deepEqual(page.steps(), ['POST VPS/auth/v1/verify', 'PUT VPS/auth/v1/user', 'POST VPS/auth/v1/logout?scope=local']);
  assert.ok(page.calls.every(c => c.destino === 'vps' && c.apikey.startsWith('sb_publishable_')));
  assert.deepEqual(page.calls[0].body, { type: 'recovery', token_hash: HASH }); assert.equal(page.calls[1].auth, 'Bearer t1');
  assert.deepEqual(page.visible(), ['done-card']);
});
test('link da VPS, conta que não é do app: recusada sem trocar senha e sem consultar administradores', async () => {
  const page = open(link('&em=vps'), server(panelUser, { admins: [{ user_id: 'p1' }] }));
  await page.submit('senha-de-painel-1');
  assert.deepEqual(page.steps(), ['POST VPS/auth/v1/verify', 'POST VPS/auth/v1/logout?scope=local']);
  assert.deepEqual(page.visible(), ['other-card']);
});
test('marca desconhecida nunca vira endereço nem chamada', () => {
  for (const em of ['https://evil.example', 'VPS', 'vps2', 'constructor', '__proto__', 'nuvem', '%20vps']) {
    const page = open(link('&em=' + em), () => { throw new Error('nao devia chamar'); });
    assert.equal(page.calls.length, 0, em); assert.deepEqual(page.visible(), ['invalid-card'], em); assert.equal(page.ready, false, em);
  }
});
test('link vencido, nos dois servidores, manda pedir outro no app', async () => {
  for (const [marca, onde] of [['', 'NUVEM'], ['&em=vps', 'VPS']]) {
    const page = open(link(marca), () => [403, { error_code: 'otp_expired' }]);
    await page.submit('senha-nova-1');
    assert.deepEqual(page.steps(), [`POST ${onde}/auth/v1/verify`]); assert.deepEqual(page.visible(), ['invalid-card']);
  }
});
test('a página só conhece os dois endereços', () => {
  assert.deepEqual([...new Set([...script.matchAll(/https:\/\/[^'"\s]+/g)].map(m => new URL(m[0]).origin))].sort(), [VPS, CLOUD].sort());
});
