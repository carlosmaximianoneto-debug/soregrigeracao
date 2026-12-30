import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';

const source = await fs.readFile(new URL('../catalogue.js', import.meta.url), 'utf8');

// Só a vitrine "Descontos do dia" existe nesta página de teste; os outros blocos do arquivo saem cedo.
function vitrine() {
  const node = () => ({ innerHTML: '', textContent: '', hidden: true, classList: { toggle() {} }, addEventListener() {} });
  const top = node(), list = node(), updated = node(), events = {};
  const section = { hidden: true, querySelector: s => ({ '.deal-top': top, '.deals-list': list, '.deals-updated': updated })[s] || null, querySelectorAll: () => [] };
  const document = { querySelector: s => (s === '#descontos' ? section : null), addEventListener: (type, fn) => { (events[type] ||= []).push(fn); } };
  const context = vm.createContext({ document, window: {}, Intl, URL, Date, Math, Number, String, Array, Map, Set, console });
  try { vm.runInContext(source, context); } catch { /* o bloco do catálogo precisa de outros elementos */ }
  return { section, top, list, show: products => events['catalogue:updated'].forEach(fn => fn({ detail: { products } })) };
}
const item = (id, title, category, discount, price = 100) => ({ id, title, category, discount, price,
  image: `https://http2.mlstatic.com/${id}.jpg`, url: `https://meli.la/${id}`, store: 'mercadolivre' });
const gerais = [
  item('p1', 'Parafusadeira Furadeira de Impacto 12V', 'Furadeiras e parafusadeiras', 76),
  item('p2', 'Parafusadeira Furadeira Brushless 21V', 'Furadeiras e parafusadeiras', 74),
  item('p3', 'Chave de Impacto Sem Fio 350Nm', 'Chaves e alicates', 70),
  item('p4', 'Esmerilhadeira Angular 850W', 'Esmerilhadeiras', 68),
  item('p5', 'Maleta de Ferramentas 18 Polegadas', 'Maletas, bolsas e organização', 66),
  item('p6', 'Kit Recarga Ar Condicionado Automotivo com Bomba de Vácuo', 'Bombas de vácuo', 60),
  item('p7', 'Mangueira de Engate Rápido para Lavadora', 'Mangueiras e conexões', 60),
  item('p8', 'Nível Laser Verde 16 Linhas', 'Termômetros e medição', 55),
];
const nicho = [
  item('n1', 'Tubo Cobre Flexível 1/4 Panqueca 15 Metros', 'Tubos e drenos', 40),
  item('n2', 'Manifold Digital Agetherm', 'Manifolds e manômetros', 35),
  item('n3', 'Bomba de Vácuo 5 CFM Duplo Estágio', 'Bombas de vácuo', 30),
  item('n4', 'Vacuômetro Digital Elitech', 'Vacuômetros', 25),
  item('n5', 'Suporte Split 450mm', 'Suportes para split', 20),
];

test('a vitrine mostra só ferramenta de refrigeração quando há pelo menos três', () => {
  const ui = vitrine();
  ui.show([...gerais, ...nicho]);
  assert.equal(ui.section.hidden, false);
  const html = ui.top.innerHTML + ui.list.innerHTML;
  for (const p of gerais) assert.ok(!html.includes(`data-product-id="${p.id}"`), `${p.title} não deveria aparecer`);
  for (const p of nicho) assert.ok(html.includes(`data-product-id="${p.id}"`), `${p.title} deveria aparecer`);
});

test('o destaque é a ferramenta principal do refrigerista, mesmo sem o maior desconto', () => {
  const ui = vitrine();
  ui.show([...gerais, ...nicho]);
  assert.ok(ui.top.innerHTML.includes('data-product-id="n2"'), 'o manifold deveria ser o destaque');
  assert.ok(ui.list.innerHTML.indexOf('data-product-id="n1"') < ui.list.innerHTML.indexOf('data-product-id="n3"'), 'o resto segue do maior para o menor desconto');
});

test('sem três produtos de refrigeração com desconto, a vitrine usa o catálogo todo', () => {
  const ui = vitrine();
  ui.show([...gerais, nicho[0]]);
  assert.equal(ui.section.hidden, false);
  assert.ok((ui.top.innerHTML + ui.list.innerHTML).includes('data-product-id="p1"'));
});
