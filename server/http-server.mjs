import http from 'node:http';
import fs from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { BLOG_COVER_FILES } from '../blog/covers.mjs';
import { FONT_FILES, fontHead } from '../site-identity.mjs';

const ORIGIN = 'https://sorefrigeracao.com';
const MAX_BODY_BYTES = 512;
const MAX_STATIC_BYTES = 10 * 1024 * 1024;
// Public artifacts only. A file being present in dist does not make it public.
export const PUBLIC_FILES = Object.freeze([
  ...BLOG_COVER_FILES, ...FONT_FILES,
  'index.html', 'site-config.js', 'site-clicks.js', 'blog-clicks.js', 'blog.css', 'privacidade/index.html', 'nova-senha/index.html',
  'styles.css', 'mobile-refinements.css', 'carousel.css', 'floating-join.css', 'seo-pages.css',
  'catalogue.js', 'categories.js', 'catalogue-images.js', 'carousel.js',
  'assets/produto_149.jpg', 'assets/produto_263.jpg', 'assets/produto_1980.jpg', 'assets/produto_2164.jpg',
  'assets/favicon.svg', 'assets/favicon.ico', 'assets/apple-touch-icon.png',
  'assets/icon-192.png', 'assets/icon-512.png', 'assets/compartilhamento.png',
]);
const PUBLIC_SET = new Set(PUBLIC_FILES);
const MIME = Object.freeze({ '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' });
const SECURITY_HEADERS = Object.freeze({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()' });

// ---------------------------------------------------------------------------
// /grupos: página de entrada para tráfego do Instagram (impulsionamento).
// Uma única ação: entrar no grupo. Quando o grupo lotar, troque só GROUP_INVITE.
// Grupo atual: Só Refrigeração Promoções #8 (G8).
export const GROUP_INVITE = 'https://chat.whatsapp.com/Hwnf3PvtVqBBLRtRcc1meD';
// Segundos até abrir o convite sozinho (0 = na hora). O botão verde entra antes, a qualquer momento.
// 30 s a pedido do Carlos em 05/12: dá tempo de ver as ofertas antes de ir para o WhatsApp.
export const GROUP_REDIRECT_SECONDS = 30;
// Ferramentas boas e de marca conhecida (nada de bomba barata): id do produto no catálogo, tipo e modelo.
const GROUP_TOOLS = Object.freeze([
  [746, 'Bomba de vácuo', 'Wipcool 5 CFM a bateria'], [2558, 'Serra copo', 'Braskoki diamantada 65 mm'],
  [116341, 'Manifold digital', 'Testo 558s 4 vias'], [2196, 'Bomba de vácuo', 'Bravo BV-07 anti-faísca'],
  [288, 'Vacuômetro digital', 'Testo 552 Bluetooth'], [2190, 'Serra copo', 'Cortag diamantada 65 mm'],
  [364, 'Bomba de vácuo', 'Suryha 12 CFM duplo estágio'], [2954, 'Flangeador elétrico', 'Hiatsu a bateria'],
  [599, 'Manifold digital', 'Elitech MS-4000'], [3184, 'Alicate amperímetro', 'Minipa True RMS'],
]);
const toolImage = (id, width) => '/.netlify/images?url=' + encodeURIComponent(
  `https://xlwiwxaghbkdwbtwagwo.supabase.co/storage/v1/object/public/imagens/produto_${id}.jpg`)
  + `&amp;w=${width}&amp;q=75&amp;fm=webp&amp;fit=contain`;
const WA_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M17.5 14.4c-.3-.1-1.8-.9-2-1s-.5-.1-.7.1-.8 1-1 1.2-.4.2-.7.1a8.2 8.2 0 0 1-4-3.5c-.3-.5.3-.5.9-1.6.1-.2 0-.4 0-.5l-.9-2.2c-.2-.6-.5-.5-.7-.5h-.6a1.2 1.2 0 0 0-.8.4 3.6 3.6 0 0 0-1.1 2.6 6.2 6.2 0 0 0 1.3 3.3 14 14 0 0 0 5.5 4.8c2 .9 2.8 1 3.8.8a3.2 3.2 0 0 0 2.1-1.5 2.6 2.6 0 0 0 .2-1.5c-.1-.1-.3-.2-.6-.4ZM12 21.8a9.9 9.9 0 0 1-5-1.4l-.4-.2-3.7 1 1-3.6-.2-.4A9.8 9.8 0 1 1 12 21.8Zm8.4-18.2A11.8 11.8 0 0 0 1.7 17.9L0 24l6.3-1.6A11.8 11.8 0 0 0 24 12a11.7 11.7 0 0 0-3.6-8.4Z"/></svg>';
const LOGO = '<svg aria-hidden="true" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#86dae6"/><g fill="none" stroke="#10232d" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M32 9v46M12 20l40 24M12 44l40-24M24 13l8 8 8-8M24 51l8-8 8 8M12 29l10-3-2-10M52 35l-10 3 2 10M20 48l2-10-10-3M44 16l-2 10 10 3"/></g></svg>';

const GROUPS_CSS = `:root{--navy:#0f222b;--navy2:#16313c;--line:#26444f;--ice:#8fdde8;--green:#4fdc8a;--green2:#7ff0ae;--copper:#f0a874;--text:#eef4f2;--soft:#b9cbcf;--muted:#93a9ae}
*{box-sizing:border-box}html,body{margin:0}html{-webkit-text-size-adjust:100%}
body{min-height:100dvh;background:radial-gradient(130% 60% at 50% -8%,#204654 0,var(--navy) 58%) fixed,var(--navy);color:var(--text);font-family:Inter,system-ui,Arial,sans-serif;-webkit-font-smoothing:antialiased;display:flex;flex-direction:column}
a{-webkit-tap-highlight-color:transparent}svg{display:block}
.g{width:100%;max-width:460px;margin:0 auto;padding:16px 20px 20px;flex:1}
.top{display:flex;align-items:center;gap:9px;font-family:'Barlow Condensed',sans-serif;font-weight:700;font-size:18px;letter-spacing:.06em}.top svg{width:28px;height:28px}
.tag{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;margin:22px 0 0;font-size:11px;font-weight:700;letter-spacing:.11em;text-transform:uppercase;color:var(--green)}
.tag .pill{display:inline-flex;align-items:center;gap:7px;padding:6px 11px;border:1px solid var(--line);border-radius:99px;background:rgba(79,220,138,.07)}
.tag .who{color:var(--soft);letter-spacing:.04em;text-transform:none;font-weight:600;font-size:12px}.tag .who b{color:var(--copper);font-weight:800}
.dot{width:7px;height:7px;border-radius:50%;background:var(--green);box-shadow:0 0 0 0 rgba(79,220,138,.6);animation:pulse 1.8s infinite}
@keyframes pulse{70%{box-shadow:0 0 0 8px rgba(79,220,138,0)}100%{box-shadow:0 0 0 0 rgba(79,220,138,0)}}
h1{font-family:'Barlow Condensed','Arial Narrow',sans-serif;font-weight:700;text-transform:uppercase;font-size:clamp(36px,10.5vw,48px);line-height:.96;letter-spacing:-.005em;margin:12px 0 0}h1 span{color:var(--ice)}
.lead{font-size:15px;line-height:1.5;color:var(--soft);margin:12px 0 0;max-width:34ch}
.toolshead{display:flex;align-items:baseline;justify-content:space-between;margin:22px 0 0;font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--copper)}
.toolshead small{font-size:11px;letter-spacing:.02em;text-transform:none;font-weight:600;color:var(--muted)}
.tools{list-style:none;margin:10px -20px 0;padding:4px 20px 10px;display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;scroll-padding-inline:20px;scrollbar-width:none;-webkit-overflow-scrolling:touch}.tools::-webkit-scrollbar{display:none}
.tools li{flex:0 0 158px;scroll-snap-align:start;background:#fff;border-radius:16px;overflow:hidden;color:var(--navy);box-shadow:0 8px 22px rgba(0,0,0,.28),0 0 0 1px rgba(255,255,255,.06)}
.tools .ph{display:block;height:132px;background:linear-gradient(180deg,#fff 0,#f1f5f4 100%)}
.tools img{width:158px;height:132px;object-fit:contain;padding:12px;display:block}
.tools .cap{display:block;padding:9px 11px 12px;border-top:1px solid #e6ecea}
.tools .k{display:block;font-size:10px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:#b5652f}
.tools .m{display:block;margin-top:3px;font-size:13px;font-weight:700;line-height:1.25;min-height:2.5em;color:var(--navy)}
.why{list-style:none;margin:18px 0 0;padding:0;display:grid;gap:10px}
.why li{display:flex;gap:10px;align-items:flex-start;font-size:14px;line-height:1.45;color:#dce7e8}
.why b{color:#fff}.why svg{width:19px;height:19px;flex-shrink:0;margin-top:1px;color:var(--green)}
.cta{position:sticky;bottom:0;z-index:2;width:100%;max-width:460px;margin:0 auto;padding:18px 20px max(14px,env(safe-area-inset-bottom));background:linear-gradient(rgba(15,34,43,0),var(--navy) 30%)}
.btn{position:relative;overflow:hidden;display:flex;align-items:center;gap:12px;min-height:60px;padding:0 10px 0 18px;border-radius:16px;background:var(--green);color:#082316;text-decoration:none;font-weight:800;font-size:17px;box-shadow:0 12px 30px rgba(79,220,138,.3),inset 0 1px 0 rgba(255,255,255,.35)}
.btn svg{width:26px;height:26px;position:relative}.btn .t{position:relative;flex:1;white-space:nowrap}
.btn .n{position:relative;display:grid;place-items:center;width:40px;height:40px;border-radius:12px;background:#082316;color:var(--green2);font-size:15px;font-weight:800;font-variant-numeric:tabular-nums}
.btn .fill{position:absolute;inset:0 auto 0 0;width:0;background:var(--green2)}
.btn:active{transform:scale(.985)}.btn:focus-visible{outline:3px solid #fff;outline-offset:3px}
.status{margin:9px 0 0;text-align:center;font-size:12.5px;color:var(--soft);min-height:18px}
.legal{max-width:460px;margin:0 auto;padding:2px 20px 18px;font-size:11px;line-height:1.6;color:var(--muted);text-align:center}
@media (max-height:700px){.g{padding-top:12px}.tag{margin-top:14px}h1{font-size:clamp(32px,9.5vw,40px)}.lead{font-size:14px}.toolshead{margin-top:16px}.tools .ph,.tools img{height:112px}}
@media (min-height:800px){.g{padding-top:26px}.tag{margin-top:30px}}
@media (max-width:360px){.g{padding-left:16px;padding-right:16px}.tools{margin-left:-16px;margin-right:-16px;padding-left:16px;padding-right:16px;scroll-padding-inline:16px}.cta{padding-left:16px;padding-right:16px}.btn{gap:10px;padding-left:14px;font-size:16px}.btn .x{display:none}.btn .n{width:36px;height:36px}.toolshead small{display:none}.tools li{flex-basis:146px}.tools img{width:146px}}
@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important;scroll-behavior:auto!important}}`;

const GROUPS_SCRIPT = `(()=>{'use strict';
const INVITE=${JSON.stringify(GROUP_INVITE)},SECONDS=${GROUP_REDIRECT_SECONDS},KEY='sr-grupos-aberto';
const btn=document.getElementById('join'),num=document.getElementById('n'),fill=document.getElementById('fill'),status=document.getElementById('status');
let left=SECONDS,timer=0,sent=false,done=false;
function track(){if(sent)return;sent=true;try{if(location.hostname!=='sorefrigeracao.com'||navigator.doNotTrack==='1'||navigator.globalPrivacyControl===true)return;
fetch('/api/site-click',{method:'POST',body:JSON.stringify({event_type:'whatsapp_click',product_id:0,placement:'home_direct',page_type:'home'}),headers:{'Content-Type':'application/json'},credentials:'omit',referrerPolicy:'no-referrer',keepalive:true,cache:'no-store',redirect:'error'}).catch(()=>{});}catch(e){}}
function remember(){try{sessionStorage.setItem(KEY,'1')}catch(e){}}
function manual(text){clearInterval(timer);num.textContent='\\u2192';fill.style.transition='none';fill.style.width='0';status.textContent=text;}
function go(){if(done)return;done=true;clearInterval(timer);track();remember();status.textContent='Abrindo o WhatsApp\\u2026';location.href=INVITE;}
btn.addEventListener('click',()=>{done=true;clearInterval(timer);track();remember();});
let seen=false;try{seen=sessionStorage.getItem(KEY)==='1'}catch(e){}
if(seen){manual('N\\u00e3o abriu? Toque no bot\\u00e3o verde para entrar.');}
else if(SECONDS<=0){go();setTimeout(()=>{if(!document.hidden)manual('N\\u00e3o abriu? Toque no bot\\u00e3o verde para entrar.');},2500);}
else{requestAnimationFrame(()=>{fill.style.transition='width '+SECONDS+'s linear';fill.style.width='100%';});
timer=setInterval(()=>{left--;if(left<=0){num.textContent='0';go();return;}num.textContent=String(left);status.textContent='O grupo abre sozinho em '+left+' s';},1000);}
// Vitrine passa sozinha enquanto conta (1 cartão a cada 3 s); para quando a pessoa mexe nela ou sai da aba.
const list=document.querySelector('.tools');let roll=0,touched=false;
if(list&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
const tick=()=>{if(touched||document.hidden)return;const card=list.querySelector('li');if(!card)return;const step=card.getBoundingClientRect().width+12;
list.scrollTo({left:list.scrollLeft+step>=list.scrollWidth-list.clientWidth+2?0:list.scrollLeft+step,behavior:'smooth'});};
setTimeout(()=>{roll=setInterval(tick,3000);},1800);
['pointerdown','touchstart','wheel'].forEach(t=>list.addEventListener(t,()=>{touched=true;clearInterval(roll);},{passive:true,once:true}));}
addEventListener('pageshow',e=>{if(e.persisted){done=false;manual('N\\u00e3o abriu? Toque no bot\\u00e3o verde para entrar.');}});
})();`;

const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" d="m5 12.5 4.5 4.5L19 7.5"/></svg>';

export const GROUPS_PAGE_HTML = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0f222b"><meta name="robots" content="noindex,nofollow">
<title>Grupo de ofertas para refrigerista | Só Refrigeração</title>
<meta name="description" content="Grupo grátis no WhatsApp com ofertas de ferramentas boas para refrigerista: bomba de vácuo, serra copo, manifold digital, vacuômetro e mais.">
<meta property="og:type" content="website"><meta property="og:url" content="https://sorefrigeracao.com/grupos">
<meta property="og:title" content="Grupo grátis de ofertas para refrigerista"><meta property="og:description" content="Ofertas de ferramentas de refrigeração todo dia no seu WhatsApp.">
<meta property="og:image" content="https://sorefrigeracao.com/assets/compartilhamento.png">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
<link rel="preconnect" href="https://chat.whatsapp.com">
${GROUP_TOOLS.slice(0, 2).map(([id]) => `<link rel="preload" as="image" href="${toolImage(id, 320)}" fetchpriority="high">`).join('')}
${fontHead()}<style>${GROUPS_CSS}</style></head>
<body>
<main class="g">
<header class="top">${LOGO}<span>SÓ REFRIGERAÇÃO</span></header>
<p class="tag"><span class="pill"><span class="dot"></span>Grupo grátis no WhatsApp</span><span class="who"><b>+6 mil</b> técnicos nos grupos</span></p>
<h1>Ofertas para<br><span>refrigerista</span><br>todo dia.</h1>
<p class="lead">Ferramenta de marca boa com preço baixo, garimpada no Mercado Livre e enviada no seu WhatsApp.</p>
<p class="toolshead">O que chega no grupo<small>deslize para ver mais</small></p>
<ul class="tools" aria-label="Exemplos de ferramentas que aparecem no grupo">
${GROUP_TOOLS.map(([id, kind, model], i) => `<li><span class="ph"><img src="${toolImage(id, 320)}" alt="${kind} ${model}" width="158" height="132" ${i < 2 ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"></span><span class="cap"><span class="k">${kind}</span><span class="m">${model}</span></span></li>`).join('')}
</ul>
<ul class="why">
<li>${CHECK}<span><b>Só ferramenta de refrigeração.</b> Nada de oferta aleatória.</span></li>
<li>${CHECK}<span><b>Cupons conferidos</b> antes de chegar ao grupo.</span></li>
<li>${CHECK}<span><b>Grátis.</b> Silencie ou saia quando quiser.</span></li>
</ul>
</main>
<div class="cta">
<a class="btn" id="join" href="${GROUP_INVITE}" rel="noopener"><span class="fill" id="fill"></span>${WA_ICON}<span class="t">Entrar no grupo<span class="x"> grátis</span></span><span class="n" id="n" aria-hidden="true">${GROUP_REDIRECT_SECONDS > 0 ? GROUP_REDIRECT_SECONDS : '→'}</span></a>
<p class="status" id="status">${GROUP_REDIRECT_SECONDS > 0 ? `O grupo abre sozinho em ${GROUP_REDIRECT_SECONDS} s` : 'Abrindo o WhatsApp…'}</p>
</div>
<p class="legal">Links de afiliado do Mercado Livre. Os preços podem mudar. CMN DIGITAL · <a href="/privacidade/" style="color:inherit">Privacidade</a></p>
<script>${GROUPS_SCRIPT}</script>
</body></html>`;

function groupsResponse(method) {
  return new Response(method === 'HEAD' ? null : GROUPS_PAGE_HTML, { headers: {
    'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=0, must-revalidate' } });
}
// ---------------------------------------------------------------------------

function failure(status, extra = {}) {
  return new Response(null, { status, headers: { 'Cache-Control': 'no-store', ...extra } });
}

function safeRoute(target) {
  if (typeof target !== 'string' || target.length > 4096 || !target.startsWith('/') || target.includes('#')) return null;
  const route = target.split('?')[0];
  // Inspect the raw path before URL removes dot segments. Encoded query values
  // are allowed for the bounded image endpoint; encoded path aliases are not.
  if (/%|\\|[\u0000-\u0020\u007f]|\/\//.test(route) || /(?:^|\/)\.{1,2}(?:\/|$)/.test(route)) return null;
  return route;
}

const isAssetRoute = route => route.startsWith('/assets/') || /(?:^|\/)\./.test(route)
  || /\.(?:css|js|mjs|cjs|map|json|txt|xml|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|env|ts|py|sh|zip|gz)$/i.test(route);
const hasBody = req => Boolean(req.headers['transfer-encoding']) || Number(req.headers['content-length'] || 0) > 0;
const isSeo = route => /^\/(?:blog|produtos|categorias|catalogo|seo)(?:\/|$)/.test(route)
  || route === '/sitemap.xml' || route === '/robots.txt' || route === '/api/catalogue-first';

function readBody(req, timeoutMs) {
  const declared = req.headers['content-length'];
  if (declared && (!/^\d+$/.test(declared) || Number(declared) > MAX_BODY_BYTES)) {
    req.pause();
    return Promise.reject(413);
  }
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    const finish = (status, body) => {
      clearTimeout(timer);
      req.off('data', onData); req.off('end', onEnd); req.off('error', onError); req.off('aborted', onError);
      if (status) { req.pause(); reject(status); } else resolve(body);
    };
    const onData = chunk => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) finish(413);
      else chunks.push(chunk);
    };
    const onEnd = () => finish(null, Buffer.concat(chunks, size));
    const onError = () => finish(400);
    const timer = setTimeout(() => finish(408), timeoutMs);
    req.on('data', onData); req.once('end', onEnd); req.once('error', onError); req.once('aborted', onError);
  });
}

function fetchRequest(req, body, { image = false } = {}) {
  // Do not pass cookies, inbound authorization, IPs or proxy headers to handlers.
  const headers = new Headers();
  const names = image ? ['accept'] : ['origin', 'content-type', 'sec-fetch-site', 'sec-fetch-mode', 'sec-fetch-dest', 'dnt', 'sec-gpc'];
  for (const name of names) if (typeof req.headers[name] === 'string') headers.set(name, req.headers[name]);
  if (body) headers.set('content-length', String(body.length));
  return new Request(ORIGIN + req.url, { method: image && req.method === 'HEAD' ? 'GET' : req.method,
    headers, ...(body ? { body } : {}) });
}

async function boundedHandler(handler, request, timeoutMs) {
  let expired = false, timer;
  const work = Promise.resolve().then(() => handler(request)).then(response => {
    if (expired) response?.body?.cancel().catch(() => {});
    return response;
  });
  try {
    return await Promise.race([work, new Promise(resolve => {
      timer = setTimeout(() => { expired = true; resolve(failure(504)); }, timeoutMs);
    })]);
  } finally { clearTimeout(timer); }
}

async function staticResponse(root, name, method, requestHeaders, revision) {
  let handle;
  try {
    const rootStat = await fs.lstat(root);
    if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) return failure(404);
    const rootReal = await fs.realpath(root);
    const segments = name.split('/');
    let target = root;
    for (const [index, segment] of segments.entries()) {
      target = path.join(target, segment);
      const stat = await fs.lstat(target);
      if (stat.isSymbolicLink() || (index < segments.length - 1 ? !stat.isDirectory() : !stat.isFile())) return failure(404);
    }
    const targetReal = await fs.realpath(target);
    if (path.relative(rootReal, targetReal) !== segments.join(path.sep)) return failure(404);
    // The runtime filesystem is read-only. O_NOFOLLOW also protects the final
    // component if a caller uses this adapter outside the hardened container.
    handle = await fs.open(target, constants.O_RDONLY | (constants.O_NOFOLLOW || 0));
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > MAX_STATIC_BYTES) { await handle.close(); return failure(404); }
    // Weak validator survives transfer compression. A new release always gets
    // a different tag; HTML/config still revalidate instead of hiding updates.
    const etag = `W/"${revision || 'local'}-${stat.size.toString(16)}-${stat.mtimeMs.toString(16)}"`;
    const headers = { 'Content-Type': MIME[path.extname(name)],
      'Cache-Control': name.startsWith('assets/blog/') ? 'public, max-age=31536000, immutable' : 'public, max-age=0, must-revalidate', ETag: etag };
    const validators = requestHeaders['if-none-match'];
    if (typeof validators === 'string' && validators.split(',').some(value => value.trim() === '*' || value.trim().replace(/^W\//, '') === etag.replace(/^W\//, ''))) {
      await handle.close();
      return new Response(null, { status: 304, headers });
    }
    headers['Content-Length'] = String(stat.size);
    if (method === 'HEAD') { await handle.close(); return new Response(null, { headers }); }
    return new Response(Readable.toWeb(handle.createReadStream({ autoClose: true })), { headers });
  } catch {
    if (handle) await handle.close().catch(() => {});
    return failure(404);
  }
}

function sendResponse(req, res, response) {
  if (!(response instanceof Response)) throw new Error('Invalid HTTP handler response');
  if (res.destroyed) { response.body?.cancel().catch(() => {}); return; }
  res.statusCode = response.status;
  for (const [key, value] of response.headers) res.setHeader(key, value);
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(key, value);
  if (req.method === 'HEAD' || !response.body) {
    response.body?.cancel().catch(() => {});
    res.end();
    return;
  }
  const stream = Readable.fromWeb(response.body);
  stream.once('error', () => res.destroy());
  res.once('close', () => stream.destroy());
  stream.pipe(res);
}

export function createVpsServer({ distDir, seoHandler, clickHandler, blogClickHandler, imageHandler, revision,
  bodyTimeoutMs = 3000, handlerTimeoutMs = 10_000 } = {}) {
  if (!distDir || ![seoHandler, clickHandler, imageHandler].every(value => typeof value === 'function')) throw new Error('Missing VPS runtime configuration');
  if (revision !== undefined && !/^[a-f0-9]{40}$/.test(revision)) throw new Error('Invalid site revision');
  const root = path.resolve(distDir);
  let active = 0;
  const server = http.createServer({ maxHeaderSize: 8192, headersTimeout: 5000, requestTimeout: 10_000,
    keepAliveTimeout: 5000, connectionsCheckingInterval: 1000 }, (req, res) => {
    if (active >= 64) { sendResponse(req, res, failure(503, { 'Retry-After': '1', Connection: 'close' })); return; }
    active++;
    let released = false;
    const release = () => { if (!released) { active--; released = true; } };
    res.once('finish', release); res.once('close', release);
    (async () => {
      const route = safeRoute(req.url);
      if (!route) return failure(404, { Connection: 'close' });
      if (route === '/api/site-click' || route === '/api/blog-click') {
        const eventHandler = route === '/api/blog-click' ? blogClickHandler : clickHandler;
        if (typeof eventHandler !== 'function') return failure(503);
        if (!['POST', 'OPTIONS'].includes(req.method)) return failure(405, { Allow: 'POST, OPTIONS', Connection: 'close' });
        if (req.method === 'OPTIONS' && hasBody(req)) return failure(400, { Connection: 'close' });
        let body;
        try { if (req.method === 'POST') body = await readBody(req, bodyTimeoutMs); }
        catch (status) { return failure(status, { Connection: 'close' }); }
        return boundedHandler(eventHandler, fetchRequest(req, body), handlerTimeoutMs);
      }
      if (!['GET', 'HEAD'].includes(req.method)) return failure(405, { Allow: 'GET, HEAD', Connection: 'close' });
      if (hasBody(req)) return failure(400, { Connection: 'close' });
      if (route === '/grupos') return groupsResponse(req.method);
      if (route === '/grupos/' || route === '/grupo' || route === '/grupo/') {
        const query = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
        return failure(301, { Location: '/grupos' + query });
      }
      if (route === '/healthz') return Response.json({ ok: true, ...(revision ? { revision } : {}) }, { headers: { 'Cache-Control': 'no-store' } });
      if (route === '/.netlify/images') return boundedHandler(imageHandler, fetchRequest(req, null, { image: true }), handlerTimeoutMs);
      if (isSeo(route)) return boundedHandler(seoHandler, fetchRequest(req), handlerTimeoutMs);
      if (route === '/index.html' || route === '/privacidade' || route === '/privacidade/index.html') {
        return failure(301, { Location: route === '/index.html' ? '/' : '/privacidade/' });
      }
      // Página da troca de senha do app (link do e-mail do Supabase). O 301 mantém a query com o token.
      if (route === '/nova-senha' || route === '/nova-senha/index.html') {
        const query = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
        return failure(301, { Location: '/nova-senha/' + query });
      }
      const name = route === '/' ? 'index.html' : route === '/privacidade/' ? 'privacidade/index.html'
        : route === '/nova-senha/' ? 'nova-senha/index.html' : route.slice(1);
      if (PUBLIC_SET.has(name)) return staticResponse(root, name, req.method, req.headers, revision);
      // Pages get the branded 404; assets, dotfiles and source files stay an empty 404.
      if (typeof seoHandler.notFound === 'function' && !isAssetRoute(route)) return seoHandler.notFound(req.method);
      return failure(404);
    })().then(response => sendResponse(req, res, response)).catch(() => {
      if (!res.headersSent) sendResponse(req, res, failure(500)); else res.destroy();
    });
  });
  server.maxConnections = 256;
  server.maxRequestsPerSocket = 100;
  server.setTimeout(15_000, socket => socket.destroy());
  server.on('clientError', (_error, socket) => {
    if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
    else socket.destroy();
  });
  return server;
}
