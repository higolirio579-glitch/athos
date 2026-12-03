
// Auditoria 1/9: cenários de perda de dados no sync do ATHOS (web build, Supabase falso).
// Uso: node sync_test.js <pasta web/>
const { chromium } = require('playwright-core'); const NEWSV = process.env.NEWSV || '2.5.13';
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
  }, [JSON.stringify(SESSION), seed, ANDROID, NEWSV]);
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


const dayOf = p => p.evaluate(() => { const t = new Date(); return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0') });
module.exports={srv,mkCloud,route,device,act,local,goodProfile,SB,UID,ANDROID,dayOf};
