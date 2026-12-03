// Auditoria 6: corrida (lado JS) com window.Android falso. Uso: node corrida.js <pasta com index.html do build Android>
const path = require('path'); const B = require('../04-treino-testes/base.js'); const { chromium } = require('playwright-core');
const NEWSV = process.env.NEWSV || '2.5.16';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const UIDKEY = 'sb-shvphmajljvlnqlhryfw-auth-token';
// gravação "terminada" no formato do RunService.full(): 2,1 km com tempo fracionado (relógio novo)
const FULL = (o = {}) => JSON.stringify(Object.assign({ active: true, type: 'run', paused: false, auto: false, start: Date.now() - 800e3, end: Date.now(), elapsed: 712.6, moving: 700.4, dist: 2105.3, elev: 12.4, hasSteps: true, steps: 2290, cad: 165, speed: 3, acc: 5, fix: true, n: 4,
  splits: [[1, 331.7, 1090, 5.1], [2, 668.2, 2180, 10.2]], pts: [[-23.55, -46.63, 760, 0, 0], [-23.5455, -46.63, 762, 166.2, 500.1], [-23.541, -46.63, 765, 332.1, 1000.6], [-23.5361, -46.63, 772, 700.4, 2105.3]] }, o));
async function dev(browser, stub) {
  const cloud = B.mkCloud(); const ctx = await browser.newContext({ viewport: { width: 400, height: 800 } }); await B.route(ctx, cloud);
  await ctx.addInitScript(([sess, NEWSV, stub]) => {
    const st = {}; window.__calls = [];
    const S = Object.assign({ getItem: k => (k in st ? st[k] : null), setItem: (k, v) => { st[k] = v }, isDark: () => false, musicState: () => '{}', appVersion: () => 9999,
      runActive: () => false, gpsOn: () => true, runState: () => '{"active":false}', runRecovered: () => null,
      runPermissions: id => setTimeout(() => window.androidPermDone(id, { loc: true, fine: true, steps: true }), 10),
      runStart: () => true, runStop: () => null, runClear: () => true }, Object.fromEntries(Object.entries(stub).map(([k, v]) => [k, new Function('return ' + v)()])));
    window.Android = new Proxy(S, { get(t, p) { const f = p in t ? t[p] : () => null; return (...a) => { window.__calls.push(p); return f(...a) } } });
    localStorage.setItem('sb-shvphmajljvlnqlhryfw-auth-token', sess);
    localStorage.setItem('athos.tour', '2'); localStorage.setItem('athos.news', NEWSV); localStorage.setItem('athos.termsOk', '2026-10');
  }, [JSON.stringify({ access_token: 'x', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, refresh_token: 'r', user: { id: B.UID } }), NEWSV, stub]);
  const page = await ctx.newPage(); page.errors = []; page.on('pageerror', e => page.errors.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:' + B.srv.address().port + '/index.html');
  await page.waitForFunction(() => document.getElementById('view') && document.getElementById('view').children.length, null, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(900); return page;
}
const calls = p => p.evaluate(() => window.__calls);
const sheet = p => p.evaluate(() => [...document.querySelectorAll('.sheet h2,.sheet h3,.sheet .ttl,.sheet p')].map(e => e.textContent).join(' | '));
const runs = p => p.evaluate(() => { const d = JSON.parse(window.Android.getItem('ficha.v1') || 'null'); return d ? Object.values(d.sessions || {}).filter(s => s.run) : [] });
const tests = [];
const T = (id, nome, fn) => tests.push({ id, nome, fn });

T('R1', 'Começar corrida com outra interrompida pendente não apaga a pendente (pergunta antes)', async br => {
  const p = await dev(br, { runRecovered: `()=>${JSON.stringify(FULL())}` });
  await p.evaluate(() => { document.querySelectorAll('.sheet [data-close], .sheet .btn').forEach(b => { if (/Descartar|Salvar/.test(b.textContent)) return }); window.closeSheet && document.querySelectorAll('.sheet').forEach(s => closeSheet(s)) });
  await p.evaluate(() => { const s = [...document.querySelectorAll('.sheet')]; s.forEach(x => x.remove()) }); // fechou a folha sem escolher
  await B.act(p, 'runStart', { type: 'run' }); await p.waitForTimeout(4500);
  const c = await calls(p); const started = c.includes('runStart'); const txt = await sheet(p);
  return { ok: !started && /interrompida/i.test(txt), det: `runStart chamado: ${started}; folha: ${txt.slice(0, 80)}` };
});
T('R2', 'Salvar com leitura da gravação falhando não apaga o arquivo', async br => {
  const p = await dev(br, { runActive: '()=>true', runState: `()=>${JSON.stringify(FULL())}`, runStop: '()=>"{quebrado"' });
  await p.waitForTimeout(600);
  await p.evaluate(() => { window.Android.runActive = () => false });
  await B.act(p, 'runFinish'); await p.waitForTimeout(300);
  await p.evaluate(() => { const b = [...document.querySelectorAll('.sheet [data-s=yes]')].pop(); b && b.click() }); await p.waitForTimeout(500);
  const c = await calls(p); const toast = await p.evaluate(() => [...document.querySelectorAll('.toast,#toast')].map(e => e.textContent).join(' '));
  return { ok: !c.includes('runClear') && !/descartada/i.test(toast), det: `runClear chamado: ${c.includes('runClear')}; aviso: ${toast.slice(0, 90)}` };
});
T('R3', 'Gravação com tempo fracionado (relógio novo) salva certinho: tempo, parciais, kcal, ritmo', async br => {
  const p = await dev(br, { runRecovered: `()=>${JSON.stringify(FULL())}` });
  await p.evaluate(() => { const b = [...document.querySelectorAll('.sheet [data-s=yes]')].pop(); b && b.click() }); await p.waitForTimeout(700);
  const r = (await runs(p))[0]; if (!r) return { ok: false, det: 'não salvou' };
  const x = r.run, kg = 70; // sem peso no perfil o app usa 70 kg
  const txt = await sheet(p); const html = await p.evaluate(() => document.querySelector('.sheet') ? document.querySelector('.sheet').innerText : '');
  const ok = x.moving === 700 && x.elapsed === 713 && x.dist === 2105 && JSON.stringify(x.splits) === '[[1,332,1090,5],[2,668,2180,10]]' && x.kcal === Math.round(kg * 2.1053) && /Parciais por km/.test(html) && /5'32"/.test(html) && !p.errors.length;
  return { ok, det: `moving ${x.moving}, elapsed ${x.elapsed}, splits ${JSON.stringify(x.splits)}, kcal ${x.kcal} (peso ${kg}), parcial 1 "5'32\\"" na tela: ${/5'32"/.test(html)}, erros ${p.errors.length}` };
});
T('R4', 'Tela da corrida mostra a parcial do último km com o tempo fracionado', async br => {
  const p = await dev(br, { runActive: '()=>true', runState: `()=>${JSON.stringify(JSON.stringify(Object.assign(JSON.parse(FULL()), { pts: [] })))}` });
  await p.waitForTimeout(1500);
  const dbg = await p.evaluate(() => ({ run: !!document.getElementById('run'), calls: window.__calls.slice(0, 12) })); if (!dbg.run) return { ok: false, det: JSON.stringify(dbg) + ' ' + p.errors.join(';') };
  await p.evaluate(() => { document.getElementById('run').dataset.mode = 'num' });
  const t = await p.evaluate(() => ({ s: document.getElementById('rSplit') && document.getElementById('rSplit').textContent, tm: document.getElementById('rTime') && document.getElementById('rTime').textContent }));
  return { ok: /Km 2 em 5'37"/.test(t.s || '') && t.tm === '11:40' && !p.errors.length, det: JSON.stringify(t) + ' erros ' + p.errors.length };
});
module.exports = { dev, FULL, B };
if (require.main === module) (async () => {
  await new Promise(r => B.srv.listen(0, r)); 
  const browser = await chromium.launch({ executablePath: CHROME }); let ok = 0;
  for (const t of tests) { let r; try { r = await t.fn(browser) } catch (e) { r = { ok: false, det: 'ERRO ' + String(e.message).slice(0, 150) } } if (r.ok) ok++; console.log(`${r.ok ? 'PASSA' : 'FALHA'} ${t.id} ${t.nome} :: ${r.det}`) }
  console.log(`\n${ok} de ${tests.length}`); await browser.close(); B.srv.close(); process.exit(0);
})();
