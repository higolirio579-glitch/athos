// Auditoria 7/9: telas do Social (Playwright, Supabase falso). Uso: node social.js <pasta web/> [android]
// Reaproveita o Supabase falso de ../04-treino-testes/base.js. Saída: linhas "OK/FALHA id | descrição | detalhe".
const { chromium } = require('playwright-core');
const base = require('../04-treino-testes/base.js');
const { srv, mkCloud, device, act, goodProfile, UID, SB } = base;
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const res = []; const report = (id, desc, ok, det) => { const l = `${ok ? 'OK   ' : 'FALHA'} ${id} | ${desc} | ${det}`; res.push(l); console.log(l) };
const until = async (f, ms = 4000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise(r => setTimeout(r, 120)) } return false };
const iso = m => new Date(Date.now() - m * 60000).toISOString();
const post = (id, o = {}) => ({ id, user_id: 'u1', kind: 'run', title: 'T' + id, body: null, visibility: 'public', photo_url: null, route: [[-23.5, -46.6], [-23.501, -46.601], [-23.502, -46.603]], stats: { dist: 5000, moving: 1500, ex: [], prs: [] }, created_at: iso(+id.replace(/\D/g, '') || 1), ...o });
const PROFILES = [{ id: 'u1', name: 'Ana', xp: 10, public_id: '1000001' }, { id: UID, name: 'Teste', xp: 1, public_id: '1234567' }];
async function openSocial(br, tables, sess) { const cloud = mkCloud(); cloud.put('profile', goodProfile()); if (sess) cloud.put(sess.id, sess); cloud.tables = Object.assign({ profiles: PROFILES, likes: [], comments: [] }, tables);
  const p = await device(br, cloud); await p.evaluate(() => { location.hash = 'social' }); await p.waitForTimeout(1200); return p }
const cards = p => p.evaluate(() => document.querySelectorAll('#view article.post2').length);

const T = {
  async F1(br) { const p = await openSocial(br, { posts: [post('p1'), post('p2', { route: { a: 1 } }), post('p3', { stats: 'texto' }), post('p4', { stats: { ex: 'abc', prs: 5, dist: 'x' } }), post('p5', { route: 'bad' }), post('p6', { kind: 'workout', route: null, stats: { sets: 3, ex: 'abc' } })] });
    const n = await cards(p); const err = [...new Set(p.errors)].slice(0, 2).join(' / ');
    report('F1', 'feed: 6 posts, 5 com formato errado (percurso objeto/texto, stats texto, ex texto) → abre e mostra os 6 (caso S2 do smoke.js)', n === 6 && !p.errors.length, `cartões=${n} erros=${p.errors.length} ${err}`); await p.context().close() },
  async F2(br) { const p = await openSocial(br, { posts: [post('p1')] });
    const reqs = []; p.on('request', r => { if (/rest\/v1\/likes/.test(r.url())) reqs.push(r.method()) });
    await p.route(SB + '/rest/v1/likes*', async rt => { await new Promise(r => setTimeout(r, 300)); return rt.fulfill({ status: 201, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '[]' }) });
    const b = p.locator('[data-act=socLike]').first(); await b.click(); await b.click(); await p.waitForTimeout(900);
    const pressed = await b.getAttribute('aria-pressed'), txt = (await b.textContent()).trim();
    report('F2', 'curtir: dois toques rápidos → 1 pedido só, fica curtido com 1', reqs.length === 1 && pressed === 'true' && /1$/.test(txt), `pedidos=${reqs.join(',')} pressed=${pressed} texto="${txt}"`); await p.context().close() },
  async F3(br) { const p = await openSocial(br, { posts: [post('p1')] });
    await p.route(SB + '/rest/v1/likes*', rt => rt.fulfill({ status: 500, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"message":"boom"}' }));
    const b = p.locator('[data-act=socLike]').first(); await b.click(); await p.waitForTimeout(700);
    const pressed = await b.getAttribute('aria-pressed'), txt = (await b.textContent()).trim();
    report('F3', 'curtir: o servidor falha → o coração volta ao que era (não fica curtido)', pressed === 'false' && /0$/.test(txt), `pressed=${pressed} texto="${txt}"`); await p.context().close() },
  async F4(br) { const all = Array.from({ length: 45 }, (_, i) => post('p' + (i + 1), { created_at: iso(i + 1) }));
    const p = await openSocial(br, { posts: [] });
    await p.route(SB + '/rest/v1/posts*', rt => { const u = new URL(rt.request().url()); const lim = +u.searchParams.get('limit') || 1000; const lt = (u.searchParams.get('created_at') || '').replace('lt.', '');
      const rows = all.filter(x => !lt || x.created_at < lt).slice(0, lim); return rt.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'content-range': '0-0/' + rows.length }, body: JSON.stringify(rows) }) });
    await act(p, 'socReload'); await until(async () => (await cards(p)) > 0); const a = await cards(p); const btn = () => p.locator('[data-act=socMore]').count();
    const hasBtn = await btn(); await act(p, 'socMore'); await until(async () => (await cards(p)) > a); const b2 = await cards(p);
    await act(p, 'socMore'); await until(async () => (await cards(p)) > b2); const c = await cards(p); await p.waitForTimeout(300);
    report('F4', 'feed: 45 posts → 20, "Ver mais" → 40, → 45 e o botão some, sem repetir', a === 20 && hasBtn === 1 && b2 === 40 && c === 45 && (await btn()) === 0, `páginas=${a},${b2},${c} botão=${hasBtn}/${await btn()}`); await p.context().close() },
  async F5(br) { const p = await openSocial(br, { posts: [post('p1')], blocks: [{ blocker: UID, blocked: 'u1', created_at: iso(5) }] });
    await act(p, 'socSub', { k: 'eu' }); await p.waitForTimeout(500); const has = await p.locator('[data-act=socBlocked]').count();
    const dels = []; p.on('request', r => { if (r.method() === 'DELETE' && /rest\/v1\/blocks/.test(r.url())) dels.push(decodeURIComponent(r.url().split('?')[1] || '')) });
    let listed = false, un = false;
    if (has) { await p.locator('[data-act=socBlocked]').click(); listed = await until(() => p.evaluate(() => document.body.innerText.includes('Ana') && document.body.innerText.includes('Desbloquear')));
      if (listed) { await p.locator('[data-un]').first().click(); un = await until(async () => dels.length > 0) } }
    report('F5', 'Eu → Pessoas bloqueadas: lista e desbloqueia', !!has && listed && un, `botão=${has} lista=${listed} DELETE=${dels.join('|')}`); await p.context().close() },
  async F6(br) { const pts = []; let lat = -23.5, lng = -46.6; for (let i = 0; i < 1200; i++) { lat -= 0.00005; lng -= 0.00003; pts.push([+lat.toFixed(6), +lng.toFixed(6), 800, 1000 * i]) }
    const p = await openSocial(br, { posts: [post('p1')] }, { kind: 'session', id: 'sx', name: 'Corrida', date: '2026-12-02', ts: Date.now(), exercises: [], run: { type: 'run', dist: 8000, moving: 2400, pts, steps: 9000 } });
    const rows = []; await p.route(SB + '/rest/v1/posts*', async rt => { const m = rt.request().method(); if (m === 'POST') { rows.push(JSON.parse(rt.request().postData() || '{}')); return rt.fulfill({ status: 201, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify([Object.assign({ id: 'pn', created_at: iso(0), user_id: UID }, rows[rows.length - 1])]) }) } return rt.fallback() });
    await act(p, 'socShare', { id: 'sx' }); await p.waitForTimeout(600);
    const sheet = await p.locator('[data-s=send]').count(); if (sheet) { await p.locator('[data-s=send]').first().click(); await p.waitForTimeout(800) }
    const row = rows[0] || {}; const n = row.route ? row.route.length : 0;
    report('F6', 'postar corrida de 1.200 pontos: o post leva ≤300 pontos, com ref e date da atividade', sheet && n > 1 && n <= 300 && row.stats && row.stats.ref === 'sx' && row.stats.date === '2026-12-02', `pontos=${n} ref=${row.stats && row.stats.ref} date=${row.stats && row.stats.date} erros=${p.errors.length}`); await p.context().close() },
};
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  for (const k of (process.env.ONLY || Object.keys(T).join(',')).split(',')) { try { await T[k](browser) } catch (e) { report(k, 'erro do teste', false, String(e).slice(0, 160)) } }
  await browser.close(); srv.close(); const bad = res.filter(l => l.startsWith('FALHA')).length; console.log(`\n${res.length - bad} ok, ${bad} falhas`);
  process.exit(0);
})();
