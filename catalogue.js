(() => {
  'use strict';
  // Cupons de hoje: Mercado Livre vem do arquivo publicado pelo listao (so do dia; some quando o dia vira).
  // Shopee: botao para a pagina de cupons da Shopee.
  const box = document.querySelector('#cupons');
  if (!box) return;
  const URL_CUPONS = '/midia/refri-catalogue/cupons-do-dia.json';
  const URL_VOTOS = '/dados/cupom-voto';
  let votos = {};
  const chaveVoto = code => `cupom-voto:${hoje()}:${code}`;
  const meuVoto = code => { try { return Number(localStorage.getItem(chaveVoto(code))) || 0; } catch { return 0; } };
  const guardarVoto = (code, v) => { try { localStorage.setItem(chaveVoto(code), String(v)); } catch { /* sem armazenamento */ } };
  const placar = code => votos[code] || { up: 0, down: 0 };
  // Cupom com 3+ "nao funcionou" e mais negativos que positivos sai da lista.
  const derrubado = c => { const p = placar(c.code); return p.down >= 3 && p.down > p.up; };
  const list = box.querySelector('.coupons-list'), more = box.querySelector('.coupons-more'), mlLink = box.querySelector('.coupon-ml-link'), shLink = box.querySelector('.coupon-shopee-link');
  const money = v => 'R$ ' + Number(v).toLocaleString('pt-BR', { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 });
  const escape = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const host = (u, re) => { try { const x = new URL(u); return x.protocol === 'https:' && re.test(x.hostname) ? x.href : null; } catch { return null; } };
  const hoje = () => new Date(Date.now() - 4 * 3600e3).toISOString().slice(0, 10);
  const num = v => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);
  let todos = [], aberto = false, diaDados = '';
  function votosHtml(code) {
    const p = placar(code), mv = meuVoto(code);
    return `<div class="coupon-votes" role="group" aria-label="Este cupom funcionou?"><span>Funcionou?</span>`
      + `<button type="button" class="vote" data-code="${escape(code)}" data-voto="1" aria-pressed="${mv === 1}" aria-label="Sim, funcionou (${p.up})">👍 <b>${p.up}</b></button>`
      + `<button type="button" class="vote" data-code="${escape(code)}" data-voto="-1" aria-pressed="${mv === -1}" aria-label="Não funcionou (${p.down})">👎 <b>${p.down}</b></button></div>`;
  }
  async function carregarVotos() {
    try { const r = await fetch(URL_VOTOS, { cache: 'no-store', signal: AbortSignal.timeout(8000) }); const d = await r.json(); if (d?.dia === hoje() && d.votos && typeof d.votos === 'object') votos = d.votos; } catch { /* sem votos: segue sem placar */ }
  }
  function render() {
    if (diaDados !== hoje()) todos = [];
    const ativos = todos.filter(c => !derrubado(c))
      .sort((a, b) => (placar(b.code).up - placar(b.code).down) - (placar(a.code).up - placar(a.code).down) || (b.pct || 0) - (a.pct || 0) || (b.max || 0) - (a.max || 0));
    const visiveis = aberto ? ativos : ativos.slice(0, 8);
    list.innerHTML = visiveis.map(c => {
      const off = c.pct ? `${c.pct}% OFF` : `${money(c.fixo)} OFF`;
      const regras = [c.min ? `Mínimo ${money(c.min)}` : '', c.max ? `Limite ${money(c.max)}` : ''].filter(Boolean).join(' · ');
      return `<li class="coupon"><div class="coupon-info"><p class="coupon-top"><span class="coupon-off">${off}</span><span class="coupon-store-tag">Mercado Livre</span></p><p class="coupon-code">${escape(c.code)}</p><p class="coupon-rules">${regras || 'Sem mínimo informado'}</p>${votosHtml(c.code)}</div><button type="button" class="coupon-copy" data-code="${escape(c.code)}" aria-label="Copiar cupom ${escape(c.code)}">Copiar</button></li>`;
    }).join('');
    more.hidden = aberto || ativos.length <= 8;
    more.textContent = `Ver todos os ${ativos.length} cupons`;
    box.classList.toggle('sem-ml', ativos.length === 0);
    box.querySelector('.coupons-empty').hidden = ativos.length > 0;
  }
  async function load() {
    try {
      const r = await fetch(URL_CUPONS, { cache: 'no-cache', signal: AbortSignal.timeout(10000) });
      if (!r.ok) throw new Error('indisponivel');
      const d = await r.json();
      diaDados = typeof d?.dia === 'string' ? d.dia : '';
      const ml = host(d?.link, /(^|\.)meli\.la$|(^|\.)mercadolivre\.com\.br$/); if (ml) mlLink.href = ml;
      const sh = host(d?.shopeeLink, /(^|\.)shopee\.com\.br$/); if (sh) shLink.href = sh;
      todos = (Array.isArray(d?.cupons) ? d.cupons : [])
        .filter(c => c && /^[A-Z][A-Z0-9]{3,24}$/.test(c.code) && ((num(c.pct) && c.pct <= 90) || num(c.fixo)))
        .map(c => ({ code: c.code, pct: num(c.pct), fixo: num(c.fixo), min: num(c.min), max: num(c.max) }))
        .sort((a, b) => (b.pct || 0) - (a.pct || 0) || (b.max || 0) - (a.max || 0));
    } catch { todos = []; }
    await carregarVotos();
    render();
  }
  list.addEventListener('click', async event => {
    const vote = event.target.closest('.vote');
    if (vote) {
      const code = vote.dataset.code, v = Number(vote.dataset.voto), antes = meuVoto(code);
      if (antes === v) return;
      const p = { ...placar(code) };
      if (antes === 1) p.up--; if (antes === -1) p.down--;
      if (v === 1) p.up++; else p.down++;
      votos[code] = p; guardarVoto(code, v); render();
      try {
        const r = await fetch(URL_VOTOS, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, voto: v }), signal: AbortSignal.timeout(8000) });
        const d = await r.json().catch(() => null);
        if (r.ok && d?.votos) { votos[code] = d.votos; render(); }
      } catch { /* o voto fica marcado aqui; o placar volta a sincronizar no proximo carregamento */ }
      return;
    }
    const button = event.target.closest('.coupon-copy'); if (!button) return;
    const code = button.dataset.code;
    try { await navigator.clipboard.writeText(code); }
    catch { const t = document.createElement('textarea'); t.value = code; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0'; document.body.append(t); t.select(); try { document.execCommand('copy'); } catch { /* sem copia */ } t.remove(); }
    button.textContent = 'Copiado ✓'; button.classList.add('copiado');
    setTimeout(() => { button.textContent = 'Copiar'; button.classList.remove('copiado'); }, 2200);
  });
  more.addEventListener('click', () => { aberto = true; render(); });
  load();
  setInterval(() => { if (!document.hidden) load(); }, 5 * 60000);
})();

(() => {
  'use strict';
  // "Descontos do dia": calcula, a partir do catalogo carregado (evento catalogue:updated),
  // os produtos com maior desconto e mostra um destaque + lista. Mercado Livre e Shopee.
  const section = document.querySelector('#descontos');
  if (!section) return;
  const top = section.querySelector('.deal-top');
  const list = section.querySelector('.deals-list');
  const updated = section.querySelector('.deals-updated');
  const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const escape = text => String(text ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const imageUrl = (url, width) => (window.catalogueImageUrl || (u => u))(url, width);
  const safeImage = value => { try { const u = new URL(value); return u.protocol === 'https:' && /(^|\.)(sorefrigeracao\.com|supabase\.co|mlstatic\.com)$/.test(u.hostname); } catch { return false; } };
  const MIN_DISCOUNT = 15, LIST_SIZE = 8, PER_CATEGORY = 2;
  const NICHE = new Set(['Bombas de vácuo', 'Acessórios para bombas de vácuo', 'Manifolds e manômetros', 'Vacuômetros', 'Flangeadores e alargadores',
    'Cortadores e curvadores de tubos', 'Recolhedoras e recuperadoras', 'Gases e óleos refrigerantes', 'Detectores de vazamento',
    'Multímetros e alicates amperímetros', 'Suportes para split', 'Fitas e isolamento', 'Tubos e drenos', 'Válvulas e núcleos',
    'Limpeza e higienização', 'Bombas de dreno', 'Serras-copo']);
  // Dentro dessas categorias ainda cai item de carro e de lavadora de alta pressão: fica fora da vitrine.
  const OFF_NICHE = /automotiv|veicul|\bcarros?\b|\bmotos?\b|lavadora|lava[ -]?jato/;
  const inNiche = p => NICHE.has(p.category) && !OFF_NICHE.test(String(p.title).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase());
  const FEATURED = new Set(['Manifolds e manômetros', 'Vacuômetros', 'Bombas de vácuo', 'Flangeadores e alargadores', 'Cortadores e curvadores de tubos',
    'Recolhedoras e recuperadoras', 'Detectores de vazamento']);
  const isShopee = p => p.store === 'shopee' || /(^|\.)shopee\.com\.br$/.test((() => { try { return new URL(p.url).hostname; } catch { return ''; } })());
  const flame = '<svg class="flame" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12.6 1.8c.4 3-1 4.9-2.5 6.6-1.4 1.6-2.9 3.2-2.9 5.7 0 1.3.5 2.4 1.3 3.2-.2-2 1-3.3 2.2-4.5 1-1 2-2 2.3-3.6 1.9 1.6 3.4 4 3.4 6.4 0 1-.3 1.9-.8 2.6 1.9-1 3.2-3 3.2-5.4 0-4.4-3.3-8-6.2-11Z"/><path fill="currentColor" opacity=".55" d="M12.3 22.2c-2.4 0-4.4-1.8-4.4-4.2 0-2 1.3-3.2 2.4-4.3.9-.9 1.6-1.6 1.9-2.8 1.6 1.4 3.4 3.4 3.4 5.9 0 3-1.5 5.4-3.3 5.4Z"/></svg>';

  function pick(products) {
    // Muda todo dia: sorteio com semente na data (fuso de Cuiaba) entre os 60 maiores descontos.
    // No mesmo dia todo visitante ve a mesma selecao; no dia seguinte, outra.
    const dia = new Date(Date.now() - 4 * 3600e3).toISOString().slice(0, 10);
    let seed = 0; for (const ch of dia) seed = Math.imul(seed ^ ch.charCodeAt(0), 2654435761) >>> 0;
    const random = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const valid = products
      .filter(p => p && p.price > 0 && Number.isInteger(p.discount) && p.discount >= MIN_DISCOUNT && p.discount < 100 && p.url && p.image)
      .sort((a, b) => b.discount - a.discount || b.price - a.price);
    // 29/12/2026 (Max): a vitrine mostra o que o refrigerista usa na instalacao e na manutencao.
    // Ferramenta geral (parafusadeira, esmerilhadeira, chave, maleta) continua no catalogo, fora do destaque.
    // Com menos de tres produtos do nicho em oferta, vale o catalogo todo para a vitrine nao sumir.
    const fromNiche = choose(valid.filter(inNiche), random);
    const chosen = fromNiche.length >= 3 ? fromNiche : choose(valid, random);
    // Do maior para o menor desconto; o destaque e a primeira ferramenta principal da area, se houver.
    chosen.sort((a, b) => b.discount - a.discount || b.price - a.price);
    const main = chosen.findIndex(p => FEATURED.has(p.category));
    if (main > 0) chosen.unshift(chosen.splice(main, 1)[0]);
    return chosen;
  }

  function choose(ranked, random) {
    const pool = ranked.slice(0, 60);
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const candidates = pool.concat(ranked.slice(60));
    // Variedade: no maximo 2 por categoria e sem titulos quase iguais.
    // Equilibrio entre lojas: no maximo 5 de cada uma.
    const perCategory = new Map(), perStore = new Map(), seenTitles = new Set(), chosen = [];
    for (const p of candidates) {
      const key = String(p.title).toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').slice(0, 5).join(' ');
      const store = isShopee(p) ? 'shopee' : 'ml';
      const used = perCategory.get(p.category) || 0, usedStore = perStore.get(store) || 0;
      if (seenTitles.has(key) || used >= PER_CATEGORY || usedStore >= 5) continue;
      seenTitles.add(key); perCategory.set(p.category, used + 1); perStore.set(store, usedStore + 1); chosen.push(p);
      if (chosen.length === LIST_SIZE + 1) break;
    }
    return chosen;
  }

  function storeButton(p, placement) {
    const shopee = isShopee(p);
    return `<a class="deal-cta${shopee ? ' deal-cta--shopee' : ' deal-cta--ml'}" href="${escape(p.url)}" target="_blank" rel="sponsored noopener noreferrer" data-track-event="affiliate_click" data-product-id="${escape(p.id)}" data-placement="${placement}" data-page-type="home">${shopee ? 'Ver na Shopee' : 'Ver no Mercado Livre'}</a>`;
  }
  function oldPrice(p) {
    const before = p.price / (1 - p.discount / 100);
    return Number.isFinite(before) && before > p.price ? `<s aria-label="Preço anterior estimado">${money.format(Math.round(before * 100) / 100)}</s>` : '';
  }
  function card(p, featured) {
    const placement = featured ? 'home_deal_top' : 'home_deal_list';
    const img = imageUrl(p.image, featured ? 640 : 240);
    const title = p.title.length > 90 ? p.title.slice(0, 87).replace(/\s+\S*$/, '') + '…' : p.title;
    return `<a class="deal-photo" href="${escape(p.url)}" target="_blank" rel="sponsored noopener noreferrer" tabindex="-1" aria-hidden="true" data-track-event="affiliate_click" data-product-id="${escape(p.id)}" data-placement="${placement}" data-page-type="home"><img src="${escape(img)}" data-original="${escape(p.image)}" alt="" width="${featured ? 640 : 240}" height="${featured ? 640 : 240}" loading="${featured ? 'eager' : 'lazy'}" decoding="async"></a>
      <div class="deal-body">
        <p class="deal-off">${flame}<span>${p.discount}%</span> OFF</p>
        <h3 title="${escape(p.title)}">${escape(title)}</h3>
        <p class="deal-price"><strong>${money.format(p.price)}</strong>${oldPrice(p)}</p>
        ${storeButton(p, placement)}
      </div>`;
  }

  function render(products) {
    const deals = pick(Array.isArray(products) ? products : []);
    if (deals.length < 3) { section.hidden = true; return; }
    const [first, ...rest] = deals;
    top.innerHTML = card(first, true);
    top.classList.toggle('is-shopee', isShopee(first));
    list.innerHTML = rest.map(p => `<li class="deal">${card(p, false)}</li>`).join('');
    // Servico de miniaturas ocupado (429) ou falha: tenta a foto original uma vez antes de desistir.
    section.querySelectorAll('img').forEach(img => { let retried = false; img.addEventListener('error', () => { const original = img.dataset.original; if (!retried && original && original !== img.getAttribute('src') && safeImage(original)) { retried = true; img.src = original; return; } img.closest('.deal-photo')?.classList.add('no-photo'); img.remove(); }); });
    updated.textContent = `Calculado agora com ${products.length.toLocaleString('pt-BR')} produtos do catálogo. Confira o preço no anúncio.`;
    section.hidden = false;
  }

  document.addEventListener('catalogue:updated', event => render(event.detail?.products));
  if (Array.isArray(window.REFRI_CURRENT_CATALOGUE) && window.REFRI_CURRENT_CATALOGUE.length) render(window.REFRI_CURRENT_CATALOGUE);

  // "Ver todos com desconto": abre o catalogo ja filtrado.
  section.querySelector('[data-deals-all]')?.addEventListener('click', event => {
    const button = document.querySelector('.filters button[data-filter="__desconto"]');
    if (button) { event.preventDefault(); button.click(); document.querySelector('#catalogo')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); button.focus({ preventScroll: true }); }
  });
})();

(() => {
  'use strict';
  const input = document.querySelector('#search');
  const select = document.querySelector('#category'), pills = document.querySelector('.filters');
  const grid = document.querySelector('#products'), count = document.querySelector('#result-count');
  const empty = document.querySelector('#empty'), note = document.querySelector('.catalogue-note');
  const normalize = text => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const stopwords = new Set(['a','o','as','os','de','da','do','das','dos','e','com','para','por','em','no','na','nos','nas']);
  const pluralForms = new Map([['gases','gas'],['manifolds','manifold'],['kits','kit'],['bits','bit']]);
  function singular(word){
    if(pluralForms.has(word))return pluralForms.get(word);
    // Normalize complete words conservatively; leave model numbers unchanged.
    if(word.length<4||/\d/.test(word))return word;
    if(/(?:oes|aes)$/.test(word))return word.slice(0,-3)+'ao';
    if(word.length>4&&/[aeou]is$/.test(word))return word.slice(0,-2)+'l';
    if(/ns$/.test(word))return word.slice(0,-2)+'m';
    if(/[rz]es$/.test(word))return word.slice(0,-2);
    return /[aeiou]s$/.test(word)?word.slice(0,-1):word;
  }
  function searchTokens(text){
    const words=normalize(text).replace(/\bserras?copos?\b/g,'serra copo').match(/[a-z0-9]+/g)||[];
    return words.filter(word=>!stopwords.has(word));
  }
  const money = new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
  const settings = window.REFRI_CATALOGUE || {catalogueUrl:'./catalogue-public.json',preview:false,maxAgeMs:900000,refreshMs:300000};
  const cacheKey = `refri-catalogue:v1:${settings.catalogueUrl}`, cacheTtl = 60000;
  let snapshotTime = 0, loading = false, cacheExpiresAt = 0, cacheTimer, loadVersion = 0;
  let partial = false, catalogueTotal = 0;
  const orderSeed = Math.random().toString(36);
  function orderScore(id){
    let hash=2166136261;
    for(const character of orderSeed+String(id))hash=Math.imul(hash^character.charCodeAt(0),16777619);
    return hash>>>0;
  }
  function publishCatalogue(rows){window.REFRI_CURRENT_CATALOGUE=rows;document.dispatchEvent(new CustomEvent('catalogue:updated',{detail:{products:rows}}));}
  const escape = text => String(text ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const safeUrl = (value,image=false) => {try {const u=new URL(value);return u.protocol==='https:'&&(image ? /(^|\.)(sorefrigeracao\.com|supabase\.co|mlstatic\.com)$/.test(u.hostname):/(^|\.)(meli\.la|mercadolivre\.com\.br|mercadolibre\.com|s\.shopee\.com\.br)$/.test(u.hostname))?u.href:null;}catch{return null;}};
  let products=[], filtered=[], category='all', shown=24, debounce;
  let renderedMarkup = null, renderedCategories = null;
  const more=document.createElement('button');more.type='button';more.className='load-more';more.hidden=true;more.textContent='Mostrar mais produtos';grid.after(more);
  function render(){
    const imageUrl=window.catalogueImageUrl||((url)=>url);
    const markup=filtered.slice(0,shown).map(product=>{
      const title=product.title.length>96?product.title.slice(0,93).replace(/\s+\S*$/,'')+'…':product.title;
      const image=imageUrl(product.image,400);
      const responsive=image!==product.image?` srcset="${[240,400,640].map(width=>`${escape(imageUrl(product.image,width))} ${width}w`).join(', ')}" sizes="(max-width: 600px) calc((100vw - 48px) / 2), (max-width: 900px) 30vw, 280px" data-original="${escape(product.image)}"`:'';
      const discountBadge=product.discount?`<span class="catalogue-discount" title="Confirme o desconto no anúncio.">${product.discount}% OFF</span>`:'';
      const shopee=product.store==='shopee'||/(^|\.)shopee\.com\.br$/.test((()=>{try{return new URL(product.url).hostname}catch{return''}})());
      return `<article class="product${shopee?' product--shopee':''}"><a class="product-photo" href="${escape(product.url)}" data-track-event="affiliate_click" data-product-id="${escape(product.id)}" data-placement="home_card" data-page-type="home" target="_blank" rel="sponsored noopener noreferrer" aria-label="Ver ${escape(product.title)} ${shopee?'na Shopee':'no Mercado Livre'}"><img src="${escape(image)}"${responsive} alt="${escape(product.title)}" width="400" height="400" loading="lazy" decoding="async"></a><div class="product-info"><p class="product-type">${escape(product.category)}</p><h3 title="${escape(product.title)}">${escape(title)}</h3><p class="catalogue-price">${product.price>0?money.format(product.price):'Consulte o preço'}${product.price>0?discountBadge:'<span>No anúncio</span>'}</p><a class="product-link${shopee?' product-link--shopee':''}" href="${escape(product.url)}" data-track-event="affiliate_click" data-product-id="${escape(product.id)}" data-placement="home_card" data-page-type="home" target="_blank" rel="sponsored noopener noreferrer"><span class="cta-long">${shopee?'Ver na Shopee':'Ver no Mercado Livre'}</span><span class="cta-short">${shopee?'Shopee':'Mercado Livre'}</span> <span aria-hidden="true">↗</span></a></div></article>`;
    }).join('');
    // Keep the actual image/card nodes when only the unfinished query or feed timestamp changes.
    if(markup!==renderedMarkup){
      grid.innerHTML=markup;renderedMarkup=markup;
      grid.querySelectorAll('img').forEach(img=>{
        let retried=false, failed=false;
        img.addEventListener('error',()=>{
          if(!retried&&img.dataset.original){retried=true;img.removeAttribute('srcset');img.src=img.dataset.original;return;}
          if(failed)return;failed=true;img.hidden=true;
          const fallback=document.createElement('span');fallback.className='image-unavailable';fallback.textContent='Foto indisponível';img.parentElement.append(fallback);
        });
      });
    }
    count.textContent=partial
      ? (searchTokens(input.value).length||category!=='all'?'Carregando resultados de todo o catálogo…':`${Math.min(shown,filtered.length)} de ${catalogueTotal.toLocaleString('pt-BR')} produtos · carregando restante…`)
      : filtered.length?`${Math.min(shown,filtered.length)} de ${filtered.length.toLocaleString('pt-BR')} produtos`:'Nenhum produto encontrado';
    more.hidden=partial||shown>=filtered.length;empty.hidden=partial||filtered.length>0;select.value=category;
    pills.querySelectorAll('button').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.filter===category)));
  }
  function filter(resetPagination=true){
    const tokens=searchTokens(input.value), words=tokens.map(singular), last=words.length-1;
    grid.dataset.searchFiltered=String(words.length>0);
    grid.dataset.categoryFiltered=String(category!=='all');
    function matchIndex(product,queryIndex,partial=false){
      return product.searchWords.findIndex((word,titleIndex)=>{
        const matches=partial
          ? product.searchTokens[titleIndex].startsWith(tokens[queryIndex])||word.startsWith(tokens[queryIndex])
          : word===words[queryIndex];
        // Apply hose exclusions to the matched word, not to ambiguous prefixes like "man".
        return matches&&(word!=='mangueira'||(product.searchWords[titleIndex-1]==='sem')===(words[queryIndex-1]==='sem'));
      });
    }
    filtered=products.filter(p=>(category==='all'||(category==='__desconto'?p.discount>0:p.category===category))&&words.slice(0,last).every((word,index)=>matchIndex(p,index)>=0));
    if(words.length){
      // Prefer whole words within the current filters; otherwise complete the word being typed.
      const partial=tokens[last].length>=2&&!filtered.some(p=>matchIndex(p,last)>=0);
      filtered=filtered.filter(p=>matchIndex(p,last,partial)>=0);
      // Keep genuine kits/accessories; titles naming the searched item first appear first.
      filtered.sort((a,b)=>matchIndex(a,0,partial&&last===0)-matchIndex(b,0,partial&&last===0));
    }
    // "Com desconto": maiores descontos primeiro quando nao ha busca.
    if(category==='__desconto'&&!words.length)filtered.sort((a,b)=>(b.discount||0)-(a.discount||0));
    if(resetPagination)shown=24;render();
  }
  function forgetCache(){try{window.localStorage.removeItem(cacheKey);}catch{/* Storage may be blocked or unavailable. */}}
  function clearCatalogue(message){
    clearTimeout(cacheTimer);cacheExpiresAt=0;snapshotTime=0;partial=false;catalogueTotal=0;products=[];filtered=[];renderedMarkup=null;
    grid.innerHTML='';count.textContent='O catálogo está sendo atualizado.';more.hidden=true;empty.hidden=true;note.textContent=message;publishCatalogue([]);
  }
  function validateSnapshot(data){
    if(!data||!Array.isArray(data.products))throw new Error('Catálogo inválido');
    const time=Date.parse(data.generatedAt);
    if(!settings.preview&&(!Number.isFinite(time)||Date.now()-time>=settings.maxAgeMs||time>Date.now()+60000))throw new Error('Catálogo desatualizado');
    return time;
  }
  function applySnapshot(data,firstPage=false){
    if(firstPage&&(!Number.isSafeInteger(data?.total)||data.total<0||!Array.isArray(data.categories)||data.categories.some(c=>typeof c!=='string'||c.length>150)||data.products?.length>24||data.total<data.products?.length))throw new Error('Primeira página inválida');
    const previousOrder=new Map(products.map((p,index)=>[String(p.id),index]));
    snapshotTime=validateSnapshot(data);
    partial=firstPage;catalogueTotal=firstPage?data.total:data.products.length;
    const ids=new Set();products=data.products.flatMap(p=>{
      if(!p||typeof p.title!=='string')return[];
      const url=safeUrl(p.url),image=safeUrl(p.image,true);
      if(!url||!image||!p.title||ids.has(String(p.id)))return[];
      ids.add(String(p.id));const category=typeof p.category==='string'&&p.category?p.category:window.catalogueCategory(p.title),tokens=searchTokens(p.title);
      const price=Number(p.price),discount=Number.isFinite(price)&&price>0&&Number.isInteger(p.discount)&&p.discount>0&&p.discount<100?p.discount:null;
      return[{...p,url,image,category,price,discount,searchTokens:tokens,searchWords:tokens.map(singular)}];
    });
    if(settings.randomOrder&&!firstPage){
      // Keep visible products in place as the complete feed arrives or refreshes.
      // New entries receive a stable order for this visit, not a new shuffle per render.
      products.sort((a,b)=>{
        const ai=previousOrder.get(String(a.id)),bi=previousOrder.get(String(b.id));
        return ai!==undefined||bi!==undefined?(ai??Infinity)-(bi??Infinity):orderScore(a.id)-orderScore(b.id)||String(a.id).localeCompare(String(b.id));
      });
    }
    const categories=[...new Set(firstPage?data.categories:products.map(p=>p.category))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
    if(category!=='all'&&category!=='__desconto'&&!categories.includes(category))category='all';
    const categoryKey=JSON.stringify(categories);
    if(categoryKey!==renderedCategories){
      select.innerHTML='<option value="all">Todas as categorias</option><option value="__desconto">Com desconto</option>'+categories.map(c=>`<option value="${escape(c)}">${escape(c)}</option>`).join('');
      const quick=['Bombas de vácuo','Bombas de limpeza','Serras-copo','Manifolds e manômetros','Multímetros e alicates amperímetros'].filter(c=>categories.includes(c));
      pills.innerHTML='<button type="button" data-filter="all" aria-pressed="true">Todos</button><button type="button" data-filter="__desconto" aria-pressed="false">Com desconto</button>'+quick.map(c=>`<button type="button" data-filter="${escape(c)}" aria-pressed="false">${escape(c)}</button>`).join('');
      renderedCategories=categoryKey;
    }
    const date=new Date(data.generatedAt);note.textContent=`Base consultada em ${Number.isNaN(date.getTime())?'data não informada':date.toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'})}. Isso não indica atualização dos preços e descontos. Confira o valor e a disponibilidade no anúncio.`;
    document.querySelector('.results-meta>span').textContent=firstPage?'Seleção do catálogo':'Catálogo completo';filter(false);
    // Carousel and browser cache must never mistake the first page for the full catalogue.
    if(!firstPage)publishCatalogue(products);
  }
  function expireRestoredCache(){
    if(cacheExpiresAt&&Date.now()>=cacheExpiresAt){forgetCache();clearCatalogue('Aguardando uma base recente para exibir os produtos.');}
  }
  function restoreCache(){
    if(settings.preview)return;
    try{
      const entry=JSON.parse(window.localStorage.getItem(cacheKey));
      if(!entry)return;
      if(!Number.isFinite(entry.receivedAt)||entry.receivedAt>Date.now()||Date.now()-entry.receivedAt>=cacheTtl)throw new Error('Cache vencido');
      const time=validateSnapshot(entry.data);
      applySnapshot(entry.data);
      // Reading a cached response never renews its lease or the feed's freshness deadline.
      cacheExpiresAt=Math.min(entry.receivedAt+cacheTtl,time+settings.maxAgeMs);
      cacheTimer=setTimeout(expireRestoredCache,cacheExpiresAt-Date.now());
    }catch{forgetCache();}
  }
  function rememberSnapshot(){
    if(settings.preview)return;
    const rows=products.map(({id,title,image,url,price,discount,category,store})=>({id,title,image,url,price,discount,category,store}));
    try{window.localStorage.setItem(cacheKey,JSON.stringify({receivedAt:Date.now(),data:{generatedAt:new Date(snapshotTime).toISOString(),products:rows}}));}catch{/* Live results work even without storage. */}
  }
  async function readResponse(request){
    const response=await request;
    if(!response.ok)throw new Error('Catálogo indisponível');
    return response.json();
  }
  async function load(){
    if (loading) return;
    loading = true;
    const version=++loadVersion;
    let complete=false;
    expireRestoredCache();
    grid.setAttribute('aria-busy','true');if(!snapshotTime)count.textContent='Carregando catálogo conferido…';
    try{
      const early=window.REFRI_CATALOGUE_PRELOAD;delete window.REFRI_CATALOGUE_PRELOAD;
      const request=()=>readResponse(fetch(settings.catalogueUrl,{cache:'no-cache',...(settings.firstPageUrl?{priority:'low'}:{}),signal:AbortSignal.timeout(15000)}));
      if(settings.firstPageUrl&&!snapshotTime){
        const firstRequest=early?.url===settings.firstPageUrl?early.request:fetch(settings.firstPageUrl,{cache:'no-cache',priority:'high',signal:AbortSignal.timeout(15000)});
        // Race the small same-origin response against the full public feed. Neither
        // request blocks the other; a late first page cannot replace complete results.
        readResponse(firstRequest).then(data=>{
          if(version===loadVersion&&!complete&&!snapshotTime)applySnapshot(data,true);
        }).catch(()=>{/* The full feed remains the fallback. */});
      }
      // A slow page can outlive the early request's timeout. Retry it once, including body read failures.
      let data;
      if(early?.url===settings.catalogueUrl){try{data=await readResponse(early.request);}catch{data=await request();}}
      else data=await request();
      complete=true;applySnapshot(data);
      clearTimeout(cacheTimer);cacheExpiresAt=0;rememberSnapshot();
    }catch{complete=true;forgetCache();clearCatalogue('Não foi possível obter uma base recente. Tente novamente em alguns minutos.');}
    finally{grid.setAttribute('aria-busy','false');loading=false;}
  }
  input.addEventListener('input',()=>{clearTimeout(debounce);debounce=setTimeout(filter,120);});
  select.addEventListener('change',()=>{category=select.value;filter();});
  document.querySelector('#catalogue-search').addEventListener('submit', event => event.preventDefault());
  pills.addEventListener('click',event=>{const button=event.target.closest('button[data-filter]');if(button){category=button.dataset.filter;filter();}});
  more.addEventListener('click',()=>{const next=shown;shown+=24;render();grid.querySelectorAll('.product-photo')[next]?.focus({preventScroll:true});});
  document.querySelector('#reset-search').addEventListener('click', () => { category = 'all'; input.value = ''; filter(); input.focus(); });
  document.addEventListener('keydown', event => {
    if (event.key === '/' && !['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName) && !document.activeElement?.isContentEditable) {event.preventDefault(); input.focus();}
  });
  const dock = document.querySelector('.mobile-join');
  if ('IntersectionObserver' in window) {
    const visible = new Set();
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) entry.isIntersecting ? visible.add(entry.target) : visible.delete(entry.target);
      dock.classList.toggle('is-visible', visible.size === 0);
    });
    document.querySelectorAll('.hero-join,.how-join,.final-join').forEach(cta => observer.observe(cta));
  } else dock.classList.add('is-visible');
  restoreCache();load();
  if (!settings.preview) {
    setInterval(()=>{if(!document.hidden)load();},settings.refreshMs);
    setInterval(()=>{expireRestoredCache();if(snapshotTime&&Date.now()-snapshotTime>=settings.maxAgeMs){forgetCache();clearCatalogue('Aguardando uma base recente para exibir os produtos.');}},60000);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)load();});
  }
})();
