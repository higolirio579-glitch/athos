
// Auditoria 1/9: cenários de perda de dados no sync do ATHOS (web build, Supabase falso).
// Uso: node sync_test.js <pasta web/>
const { chromium } = require('playwright-core');
const http = require('http'), fs = require('fs'), path = require('path');
const WEB = path.resolve(process.argv[2]);
const ANDROID = process.argv[3] === 'android';
const SB = 'https://shvphmajljvlnqlhryfw.supabase.co';
const UID = '11111111-1111-4111-8111-111111111111';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

// ---------- servidor estático ----------
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(WEB, p); if (!f.startsWith(WEB) || !fs.existsSync(f)) { r.writeHead(404); return r.end() }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});

// ---------- nuvem falsa (user_data) ----------
function mkCloud() {
  let clock = Date.parse('2026-12-01T12:00:00Z');
  const rows = new Map();
  const c = {
    rows, failPull: false, offline: false, pushes: [],
    put(key, data, deleted = false) { clock += 1000; rows.set(key, { key, data, deleted, updated_at: new Date(clock).toISOString() }) },
    get(key) { const r = rows.get(key); return r && r.data },
  };
  return c;
}
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const JWT = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: UID, role: 'authenticated', exp: 4102444800 }) + '.sig';
const USER = { id: UID, aud: 'authenticated', role: 'authenticated', email: 'teste@exemplo.com', user_metadata: { name: 'Teste' }, app_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const SESSION = { access_token: JWT, token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, refresh_token: 'r', user: USER };

async function route(ctx, cloud) {
  await ctx.route(SB + '/**', async rt => {
    const req = rt.request(), u = new URL(req.url()), m = req.method();
    if (cloud.offline) return rt.abort('internetdisconnected');
    const json = (b, s = 200, h = {}) => rt.fulfill({ status: s, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', ...h }, body: JSON.stringify(b) });
    if (m === 'OPTIONS') return rt.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (u.pathname.startsWith('/auth/v1/user')) return json(USER);
    if (u.pathname.startsWith('/auth/v1/token')) return json(SESSION);
    if (u.pathname === '/rest/v1/user_data') {
      if (m === 'GET') {
        if (cloud.failPull) return json({ message: 'timeout' }, 500);
        let list = [...cloud.rows.values()].sort((a, b) => a.updated_at < b.updated_at ? -1 : 1);
        const gt = u.searchParams.get('updated_at'); if (gt && gt.startsWith('gt.')) list = list.filter(r => r.updated_at > gt.slice(3));
        const off = +(u.searchParams.get('offset') || 0), lim = +(u.searchParams.get('limit') || 1000);
        return json(list.slice(off, off + lim));
      }
      if (m === 'POST') {
        const body = JSON.parse(req.postData() || '[]');
        for (const r of [].concat(body)) cloud.put(r.key, r.data, r.deleted);
        cloud.pushes.push(body.map(r => r.key));
        return json([], 201);
      }
    }
    { const t = u.pathname.replace('/rest/v1/', ''); if (cloud.tables && m === 'GET' && cloud.tables[t]) return json(cloud.tables[t], 200, { 'content-range': '0-0/' + cloud.tables[t].length }) }
    if (u.pathname.startsWith('/rest/v1/rpc')) return json(null);
    if (u.pathname.startsWith('/rest/v1')) return m === 'GET' || m === 'HEAD' ? json([], 200, { 'content-range': '0-0/0' }) : json([], 201);
    return json({}, 200);
  });
}

async function device(browser, cloud, seed = {}, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 400, height: 800 } });
  await route(ctx, cloud);
  await ctx.addInitScript(([sess, seed, android, NEWSV]) => {
    if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1');
    if (android) { window.__store = {}; const st = window.__store; window.Android = new Proxy({ getItem: k => (k in st ? st[k] : null), setItem: (k, v) => { st[k] = v }, isDark: () => false, runActive: () => false, musicState: () => '{}', stepsInfo: () => '{}', appVersion: () => 9999 }, { get(t, p) { if (p in t) return t[p]; return () => null } }) }
    localStorage.setItem('sb-shvphmajljvlnqlhryfw-auth-token', sess);
    localStorage.setItem('athos.tour', '2'); localStorage.setItem('athos.news', NEWSV); localStorage.setItem('athos.termsOk', '2026-10');
    for (const k in seed) { if (android && /^(ficha.|athos.sync)/.test(k)) window.__store[k] = seed[k]; else localStorage.setItem(k, seed[k]) }
  }, [JSON.stringify(SESSION), seed, ANDROID, process.env.NEWSV || '2.5.14']);
  const page = await ctx.newPage();
  page.errors = []; page.on('pageerror', e => page.errors.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:' + srv.address().port + '/index.html');
  await page.waitForFunction(() => document.getElementById('view') && document.getElementById('view').children.length, null, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(opts.settle == null ? 800 : opts.settle);
  return page;
}
// dispara uma ação do app pelo mesmo caminho do clique (data-act)
const act = (page, a, ds = {}) => page.evaluate(([a, ds]) => { const b = document.createElement('button'); b.dataset.act = a; Object.assign(b.dataset, ds); b.hidden = true; document.body.appendChild(b); b.click(); b.remove() }, [a, ds]);
const local = page => page.evaluate(() => JSON.parse((window.__store ? window.__store['ficha.v1'] : localStorage.getItem('ficha.v1')) || 'null'));
const names = p => ((p && p.templates) || []).map(t => t.name);
const goodProfile = () => ({ kind: 'profile', ts: 0, name: 'Higo', age: 30, weight: 80, height: 178, rest: 90, templates: [{ id: 't1', name: 'Ficha A', exercises: [] }, { id: 't2', name: 'Ficha B', exercises: [] }], customFoods: [], customEx: [], plan: null });


const results = [];
const KNOWN = {}; // casos que a auditoria 1/9 provou quebrados: contam como "conhecido" até a correção entrar
for (const k of (process.env.KNOWN || 'C3,C5,C7,C8,C9,C10,S2').split(',')) KNOWN[k] = 1;
function report(id, name, ok, detail) { const known = !ok && KNOWN[id]; results.push({ id, name, ok, known: !!known }); console.log((ok ? 'PASSOU    ' : known ? 'CONHECIDO  ' : 'QUEBROU   ') + id + ' ' + name + ' | ' + detail) }
async function until(fn, ms = 6000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await new Promise(r => setTimeout(r, 100)) } return false }
const TABS = ['hoje', 'treino', 'dieta', 'evolucao', 'perfil'];
async function tabsOk(p) { const lens = []; for (const t of TABS) { await p.evaluate(t => { location.hash = t }, t); await p.waitForTimeout(150); lens.push(await p.evaluate(() => document.getElementById('view').innerText.trim().length)) } return lens }
const profWith = tpl => ({ ...goodProfile(), templates: tpl });
const dayOf = p => p.evaluate(() => { const t = new Date(); return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0') });

const TESTS = {
  async B1(br) { const cloud = mkCloud(); cloud.put('profile', goodProfile()); const p = await device(br, cloud); const lens = await tabsOk(p);
    report('B1', 'abre e desenha as 5 abas sem erro de JS', p.errors.length === 0 && lens.every(n => n > 50), `erros=${p.errors.length} texto por aba=${lens}`); await p.context().close() },
  async P1(br) { const cloud = mkCloud(); const p = await device(br, cloud); const lens = await tabsOk(p); await p.waitForTimeout(1800);
    report('P1', 'conta nova sem nada na nuvem: as 5 abas desenham sem erro', p.errors.length === 0 && lens.every(n => n > 50), `erros=${p.errors.length} pushes=${JSON.stringify(cloud.pushes)}`); await p.context().close() },
  async C1(br) { const cloud = mkCloud(); cloud.put('profile', goodProfile()); const p = await device(br, cloud);
    await until(async () => names((await local(p) || {}).profile).length === 2);
    report('C1', 'aparelho novo baixa as fichas da nuvem', names((await local(p) || {}).profile).length === 2, `local=${JSON.stringify(names((await local(p) || {}).profile))}`); await p.context().close() },
  async C2(br) { const cloud = mkCloud(); cloud.put('profile', goodProfile()); cloud.failPull = true; const p = await device(br, cloud); await p.waitForTimeout(2500);
    report('C2', 'download falha + perfil vazio nao apaga a nuvem', names(cloud.get('profile')).length === 2, `nuvem=${JSON.stringify(names(cloud.get('profile')))}`); await p.context().close() },
  async C3(br) { const cloud = mkCloud(); cloud.put('profile', goodProfile()); cloud.failPull = true; const p = await device(br, cloud); await act(p, 'addModel', { i: '0' }); await p.waitForTimeout(3000);
    const c = names(cloud.get('profile')); report('C3', 'download falha + cria ficha nao apaga as 2 da nuvem', c.includes('Ficha A') && c.includes('Ficha B'), `nuvem=${JSON.stringify(c)}`); await p.context().close() },
  async C5(br) { const cloud = mkCloud(); cloud.put('profile', goodProfile()); const [A, B] = [await device(br, cloud), await device(br, cloud)];
    await act(A, 'addModel', { i: '0' }); await until(async () => names(cloud.get('profile')).length === 3); await act(B, 'restDef', { s: '120' }); await B.waitForTimeout(2500);
    report('C5', 'dois aparelhos: ficha criada em A sobrevive a edicao em B', names(cloud.get('profile')).length === 3, `nuvem=${JSON.stringify(names(cloud.get('profile')))}`); await A.context().close(); await B.context().close() },
  async C7(br) { const cloud = mkCloud(); cloud.put('profile', goodProfile()); const [A, B] = [await device(br, cloud), await device(br, cloud)]; const d = await dayOf(A);
    await act(A, 'water', { date: d, ml: '500' }); await until(async () => (cloud.get('d-' + d) || {}).water === 500); await act(B, 'water', { date: d, ml: '300' }); await B.waitForTimeout(3000);
    const w = (cloud.get('d-' + d) || {}).water; report('C7', 'mesmo dia em 2 aparelhos soma (800 ml)', w === 800, `agua=${w}`); await A.context().close(); await B.context().close() },
  async C8(br) { const cloud = mkCloud(); cloud.put('profile', goodProfile()); const last = [...cloud.rows.values()].map(r => r.updated_at).sort().pop();
    const p = await device(br, cloud, { 'ficha.v1': '{"profile":{"templ', 'athos.sync': JSON.stringify({ uid: UID, pend: {}, last }) }); await act(p, 'restDef', { s: '60' }); await p.waitForTimeout(3000);
    report('C8', 'arquivo local corrompido nao apaga as fichas da nuvem', names(cloud.get('profile')).length === 2, `nuvem=${JSON.stringify(names(cloud.get('profile')))}`); await p.context().close() },
  async C9(br) { const cloud = mkCloud(); cloud.put('profile', { ...goodProfile(), templates: 'x' }); cloud.put('s_bad', { kind: 'session' }); cloud.put('d-2026-11-29', { kind: 'day', date: '2026-11-29' }); const p = await device(br, cloud); await tabsOk(p);
    report('C9', 'dado fora do formato vindo da nuvem nao quebra as telas', p.errors.length === 0, `erros=${[...new Set(p.errors)].slice(0, 2)}`); await p.context().close() },
  async C10(br) { const cloud = mkCloud(); cloud.put('profile', goodProfile()); const p = await device(br, cloud); await p.route('**/rest/v1/user_data*', rt => rt.request().method() === 'POST' ? rt.fulfill({ status: 500, body: '{}' }) : rt.fallback());
    await act(p, 'restDef', { s: '45' }); await p.waitForTimeout(3500); const chip = await p.evaluate(() => (document.querySelector('#sync span') || {}).textContent);
    report('C10', 'envio falhando mostra erro ao usuario', /falh|erro|não/i.test(chip), `chip="${chip}"`); await p.context().close() },
  async T1(br) { const cloud = mkCloud(); const prof = profWith([{ id: 't1', name: 'Ficha A', exercises: [{ name: 'Supino reto (barra)', group: 'Peito', type: 'w', sets: 2, reps: '8' }] }]); cloud.put('profile', prof);
    const p = await device(br, cloud); await act(p, 'start', { id: 't1' }); await p.waitForSelector('#session:not([hidden]) .set', { timeout: 4000 }).catch(() => {});
    const inp = p.locator('#session .set').first().locator('input'); const n = await inp.count(); if (n >= 2) { await inp.nth(0).fill('60'); await inp.nth(1).fill('8') }
    await p.locator('#session [data-act=sDone]').first().click(); await act(p, 'finish'); await p.waitForTimeout(600);
    const ok = await until(async () => { const l = await local(p); return l && Object.keys(l.sessions || {}).length === 1 }, 4000);
    const l = await local(p); const s = l && Object.values(l.sessions || {})[0];
    report('T1', 'treino: iniciar ficha, marcar serie, finalizar grava a sessao', ok && s && s.exercises[0].sets[0].kg === 60 && (await p.evaluate(() => JSON.parse((window.__store ? window.__store['ficha.active'] : localStorage.getItem('ficha.active')) || 'null'))) === null, `sessoes=${l && Object.keys(l.sessions || {}).length} serie=${s && JSON.stringify(s.exercises[0].sets[0])} erros=${p.errors.length}`); await p.context().close() },
  async D1(br) { const cloud = mkCloud(); cloud.put('profile', goodProfile()); const p = await device(br, cloud); const d = await dayOf(p); await act(p, 'addFood', { date: d, meal: 'cafe' });
    await p.waitForSelector('.seg [data-m=manual]', { timeout: 4000 }); await p.click('.seg [data-m=manual]'); await p.fill('#mName', 'Teste ovo'); await p.fill('#mK', '155'); await p.click('[data-s=manual]'); await p.waitForTimeout(500);
    const l = await local(p); const it = l && l.days && l.days[d] && l.days[d].meals.cafe[0];
    report('D1', 'dieta: adicionar alimento manual grava no dia', !!it && it.kcal === 155, `item=${JSON.stringify(it && { n: it.name, k: it.kcal })} erros=${p.errors.length}`); await p.context().close() },
  async S1(br) { return SOC_TEST(br, false) },
  async S2(br) { return SOC_TEST(br, true) },
};
async function SOC_TEST(br, bad) { const cloud = mkCloud(); cloud.put('profile', goodProfile());
    const post = (id, route) => ({ id, user_id: 'u1', kind: 'run', visibility: 'public', caption: 'x' + id, photo_url: null, route, stats: { dist: 5000, moving: 1500, ex: route === 'bad' ? 'bad' : [] }, created_at: new Date().toISOString() });
    cloud.tables = { posts: bad ? [post('p2', 'bad')] : [post('p1', [[-23.5, -46.6], [-23.501, -46.601]])], profiles: [{ id: 'u1', name: 'Ana', xp: 10, public_id: '1000001' }, { id: UID, name: 'Teste', xp: 1, public_id: '1234567' }],
      conversations: [{ id: 'c1', is_group: false, name: null, last_at: new Date().toISOString() }], conversation_members: [{ conversation_id: 'c1', user_id: UID, last_read: null, muted: false }, { conversation_id: 'c1', user_id: 'u1', last_read: null, muted: false }],
      messages: [{ id: 1, conversation_id: 'c1', user_id: 'u1', body: 'oi tudo bem', kind: 'text', meta: null, reply_to: null, created_at: new Date().toISOString() }] };
    const p = await device(br, cloud); await p.evaluate(() => { location.hash = 'social' }); await p.waitForTimeout(1500); const feed = await p.evaluate(() => document.getElementById('view').innerText.length);
    const errsFeed = p.errors.length; await act(p, 'socChat', { id: 'c1' }); const chat = await until(() => p.evaluate(() => document.body.innerText.includes('oi tudo bem')), 3000);
    report(bad ? 'S2' : 'S1', bad ? 'social: post com percurso fora do formato nao derruba o feed' : 'social: feed e chat abrem e mostram a mensagem', errsFeed === 0 && (bad || chat), `erros no feed=${errsFeed} chatMostraMensagem=${chat} ${[...new Set(p.errors)].slice(0, 1)}`); await p.context().close() }
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  const t0 = Date.now(); const only = (process.env.ONLY || '').split(',').filter(Boolean);
  const ids = Object.keys(TESTS).filter(k => !only.length || only.includes(k));
  const CONC = +(process.env.CONC || 4); const q = [...ids];
  await Promise.all(Array.from({ length: CONC }, async () => { while (q.length) { const id = q.shift(); const t = Date.now(); try { await TESTS[id](browser) } catch (e) { report(id, 'erro do teste', false, String(e).slice(0, 160)) } } }));
  await browser.close(); srv.close();
  const bad = results.filter(r => !r.ok && !r.known).length, known = results.filter(r => r.known).length;
  console.log(`\n${results.length} casos | ${results.filter(r => r.ok).length} passaram | ${known} conhecidos (auditoria 1/9) | ${bad} NOVOS quebrados | ${((Date.now() - t0) / 1000).toFixed(1)} s (${ANDROID ? 'android' : 'web'}, CONC=${CONC})`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2) });

