// Auditoria 8: casos de UX no Chrome com Supabase falso. Uso: node ux.js <web/ ou android/assets> [android]
// Cada caso imprime  ID | OK/FALHA | detalhe. Os de "TOQUES" só medem (sempre OK) e mostram o número.
const B = require('../04-treino-testes/base.js'); const { chromium } = require('playwright-core'); const fs = require('fs');
const { srv, mkCloud, device, act, SB, UID, ANDROID } = B;
const CH = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const tpl = () => ({ id: 't1', name: 'Ficha A', exercises: ['Supino reto (barra)', 'Rosca direta (barra)'].map(n => ({ name: n, group: 'Peito', type: 'w', sets: 3, reps: '8-12' })) });
const prof = () => { const p = B.goodProfile(); p.templates = [tpl()]; return p };
const out = []; const rep = (id, ok, msg) => { out.push([id, ok]); console.log(id.padEnd(5), ok ? 'OK   ' : 'FALHA', msg) };
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const mkJwt = exp => b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: UID, role: 'authenticated', exp }) + '.sig';
const USER = { id: UID, aud: 'authenticated', role: 'authenticated', email: 'teste@exemplo.com', user_metadata: { name: 'Teste' }, app_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const sessionOf = exp => ({ access_token: mkJwt(exp), token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r', user: USER });
// conta toques: cada clique feito pelo caminho da pessoa
const mk = p => { const t = { n: 0, log: [] }; t.tap = async (sel, label) => { await p.click(sel, { timeout: 4000 }); t.n++; t.log.push(label || sel); await p.waitForTimeout(250) }; return t };
const closeSheets = async p => { for (const x of await p.$$('#sheets [data-close]')) { try { await x.click({ timeout: 400 }) } catch (e) { } } await p.waitForTimeout(250) };

async function toques(br) {
  const cloud = mkCloud(); cloud.put('profile', prof());
  const p = await device(br, cloud, {});
  let t = mk(p);
  await t.tap('#view [data-act=water] >> text=+250', '+250'); rep('T1', true, `registrar água: ${t.n} toque(s)`);
  t = mk(p); await t.tap('#view [data-act=weightSheet] >> text=+ Peso', '+ Peso'); await p.fill('[name=wK], #wK', '81'); await t.tap('#sheets [data-act=ok], #sheets .sheet button >> text=Salvar', 'Salvar'); rep('T2', true, `registrar peso: ${t.n} toques (+ digitar o número)`); await closeSheets(p);
  t = mk(p); await t.tap('#view [data-act=quickMeal]', '+ Refeição'); await t.tap('#sheets .sheet button >> text=Arroz branco', 'alimento'); await t.tap('#sheets button >> text=/^Adicionar$/', 'Adicionar'); const kc = await p.evaluate(() => /2\.6\d\d/.test(document.getElementById('view').innerText) ? 1 : 0); rep('T3', true, `registrar refeição (alimento da lista, porção padrão): ${t.n} toques; entrou=${kc}`); await closeSheets(p);
  t = mk(p); await t.tap('#view [data-act=start]', 'Iniciar'); for (let i = 0; i < 6; i++) await t.tap(`#session [data-act=sDone] >> nth=${i}`, '✓'); await t.tap('#session [data-act=finish]', 'Finalizar'); await p.waitForTimeout(500);
  const rel = await p.evaluate(() => !!document.querySelector('#sheets .sheet') && /kcal|Volume|volume/.test(document.querySelector('#sheets .sheet').innerText)); rep('T4', true, `treino da ficha (2 exercícios × 3 séries) até o relatório: ${t.n} toques (1 Iniciar + 6 ✓ + 1 Finalizar); relatório aberto=${rel}`); await closeSheets(p);
  t = mk(p); await t.tap('[data-tab=social]', 'Social'); await t.tap('[data-act=socNewPost] >> nth=0', '+ Postar'); await p.fill('#npT', 'treinei'); await t.tap('#sheets button >> text=/^Postar$/', 'Postar'); rep('T5', true, `postar texto: ${t.n} toques (+ digitar)`); await closeSheets(p);
  t = mk(p); await t.tap('[data-act=socSub] >> text=Pessoas', 'Pessoas'); rep('T6', true, `chegar na busca de amigos a partir do Hoje: ${t.n + 1} toques (Social + Pessoas), depois digitar o nome e tocar em Seguir (+2)`);
  t = mk(p); await t.tap('[data-tab=hoje]', 'Hoje'); await t.tap('#view .card .list button >> nth=0', 'treino do dia'); await p.waitForTimeout(400);
  const rb = await p.$('[data-s=rep]'); if (rb) await t.tap('[data-s=rep]', 'Ver relatório'); rep('T7', true, `abrir relatório de treino já feito, a partir do Hoje: ${t.n} toques (treino do dia + Ver relatório); botão achado=${!!rb}`);
  await p.context().close();
  // gear → Ajuda → tutorial
  const p2 = await device(br, mkCloud(), {}); t = mk(p2); await t.tap('#gear', '⚙'); await t.tap('#sheets [data-act=cfgTour]', 'Ver o tutorial'); rep('T8', true, `rever o tutorial: ${t.n} toques`); await p2.context().close();
}

async function tutorial(br) {
  const cloud = mkCloud(); cloud.put('profile', prof());
  const p = await device(br, cloud, {}); 
  await p.click('#gear'); await p.waitForTimeout(300); await p.click('#sheets [data-act=cfgTour]'); await p.waitForTimeout(500);
  const total = await p.evaluate(() => { const m = document.querySelector('#tour .ts'); return m ? +m.textContent.match(/de (\d+)/)[1] : 0 });
  for (let i = 0; i < 4; i++) { await p.click('#tour [data-t=next]'); await p.waitForTimeout(200) }
  const skip = await p.$('#tour [data-t=skip]');
  const passo = await p.evaluate(() => (document.querySelector('#tour .ts') || {}).textContent);
  for (const w of [400, 360]) { await p.setViewportSize({ width: w, height: 760 }); await p.waitForTimeout(200); const fit = await p.evaluate(() => { const n = document.querySelector('#tour .next').getBoundingClientRect(), c = document.querySelector('#tour .tc').getBoundingClientRect(); return { dentro: n.right <= c.right - 8 && n.left >= c.left, folga: Math.round(c.right - n.right) } }); rep('U4' + (w === 400 ? 'a' : 'b'), fit.dentro, `botão Próximo cabe dentro do cartão do tutorial em ${w} px de largura (folga ${fit.folga} px)`) }
  rep('U1', !!skip, `tutorial de primeira vez tem ${total} passos; no ${passo} há botão "Pular": ${!!skip} (antes: só no passo 1, 14 toques para sair)`);
  if (skip) { await skip.click(); await p.waitForTimeout(300); rep('U2', !(await p.$('#tour')), 'Pular no meio do tutorial fecha e volta ao Hoje') } else { await p.keyboard.press('Escape'); await p.waitForTimeout(300) }
  await p.context().close();
  // novidades: quem estava na 2.5.17 e abre a 2.5.19 vê as novidades das duas versões, sem repetir o que já viu
  const c2 = mkCloud(); const pr = prof(); pr.newsV = '2.5.17'; c2.put('profile', pr);
  const p3 = await device(br, c2, { 'athos.news': '2.5.17' }, { settle: 5000 });
  const info = await p3.evaluate(() => { const t = document.querySelector('#tour'); if (!t) return null; const m = t.querySelector('.ts'); return { de: m ? m.textContent : 'intro', words: t.innerText.split(/\s+/).length } });
  let steps = 0, words = [];
  if (info) { for (let i = 0; i < 6; i++) { const w = await p3.evaluate(() => { const t = document.querySelector('#tour'); return t ? t.innerText.split(/\s+/).length : -1 }); if (w < 0) break; words.push(w); steps++; const nx = await p3.$('#tour [data-t=next]'); if (!nx) break; await nx.click(); await p3.waitForTimeout(250) } }
  rep('U3', !!info && words.length <= 4, `novidades da 2.5.17→2.5.19 (2 versões seguidas): aviso automático aparece=${!!info}; passos=${words.length}; palavras por passo=${JSON.stringify(words)}`);
}

async function recuperar(br) {
  for (const cenario of ['normal', 'fraca-depois-forte']) {
    const cloud = mkCloud(); const ctx = await br.newContext({ viewport: { width: 400, height: 800 } }); await B.route(ctx, cloud);
    const st = { verify: 0, put: 0, recover: 0 }; const sess = sessionOf(4102444800);
    await ctx.route(SB + '/auth/v1/**', async rt => {
      const req = rt.request(), u = new URL(req.url()), m = req.method(); const json = (b, s = 200) => rt.fulfill({ status: s, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(b) });
      if (m === 'OPTIONS') return rt.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
      if (u.pathname.endsWith('/recover')) { st.recover++; return json({}) }
      if (u.pathname.endsWith('/verify')) { st.verify++; if (st.verify > 1) return json({ code: 'otp_expired', error_code: 'otp_expired', msg: 'Token has expired or is invalid' }, 403); return json(sess) }
      if (u.pathname.endsWith('/user') && m === 'PUT') { st.put++; if (cenario === 'fraca-depois-forte' && st.put === 1) return json({ code: 'weak_password', error_code: 'weak_password', msg: 'Password should contain at least one character of each: abcdefghijklmnopqrstuvwxyz, ABCDEFGHIJKLMNOPQRSTUVWXYZ, 0123456789.' }, 422); return json(USER) }
      if (u.pathname.endsWith('/user')) return json({ code: 401, msg: 'no session' }, 401);
      if (u.pathname.endsWith('/logout')) return json({});
      return json({}, 400);
    });
    await ctx.addInitScript(() => { localStorage.setItem('athos.tour', '2'); localStorage.setItem('athos.news', '2.5.19'); localStorage.setItem('athos.termsOk', '2026-10') });
    const p = await ctx.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(String(e).slice(0, 160)));
    await p.goto('http://127.0.0.1:' + srv.address().port + '/index.html'); await p.waitForSelector('#authGate[data-v=login]', { timeout: 8000 });
    await p.click('[data-g=v][data-v=forgot]'); await p.fill('#gEmail', 'teste@exemplo.com'); await p.click('#authGate button[type=submit]'); await p.waitForSelector('#authGate[data-v=reset]', { timeout: 4000 });
    await p.fill('#gCode', '123456'); await p.fill('#gPass', 'senha123'); await p.fill('#gPass2', 'senha123'); await p.click('#authGate button[type=submit]'); await p.waitForTimeout(900);
    let msg = await p.evaluate(() => (document.querySelector('#authGate .err') || {}).textContent || '');
    if (cenario === 'normal') { const hidden = await p.evaluate(() => document.getElementById('authGate').hidden); rep('R1', hidden && st.put === 1, `recuperar senha (código + nova senha): tela fechou=${hidden}, chamadas verify=${st.verify} put=${st.put}`) }
    else {
      const first = msg; await p.fill('#gPass', 'Senha1234'); await p.fill('#gPass2', 'Senha1234'); await p.click('#authGate button[type=submit]'); await p.waitForTimeout(900);
      const hidden = await p.evaluate(() => document.getElementById('authGate').hidden); const m2 = await p.evaluate(() => (document.querySelector('#authGate .err') || {}).textContent || '');
      rep('R2', hidden, `senha rejeitada pelo servidor (1ª: "${first.slice(0, 50)}"), segunda tentativa com o MESMO código: tela fechou=${hidden}${hidden ? '' : ', erro="' + m2.slice(0, 60) + '"'} verify=${st.verify} put=${st.put}`)
    }
    await ctx.close();
  }
}

async function offline(br) {
  // O1: abre sem internet com sessão válida e dados locais
  let cloud = mkCloud(); cloud.offline = true; const seed = { 'ficha.v1': JSON.stringify({ profile: prof(), days: {}, sessions: {} }) };
  let p = await device(br, cloud, seed, { settle: 2500 }); await p.context().setOffline(true);
  let gate = await p.evaluate(() => { const g = document.getElementById('authGate'); return g && !g.hidden ? g.dataset.v : null });
  let tabs = await p.evaluate(() => (document.getElementById('view').innerText || '').length);
  rep('O1', !gate && tabs > 50, `abrir SEM internet com a conta já entrada: tela de entrada=${gate}, conteúdo do Hoje=${tabs} caracteres`);
  // O3: registrar offline
  await p.click('#view [data-act=water] >> text=+250'); await p.waitForTimeout(300);
  const chip = await p.evaluate(() => document.querySelector('#sync').innerText.replace(/\s+/g, ' ').trim());
  rep('O3', /Sem internet|para enviar|Sincronizando/.test(chip), `registrar água offline: indicador mostra "${chip}"`);
  cloud.offline = false; await p.context().setOffline(false); await p.evaluate(() => window.dispatchEvent(new Event('online'))); await p.waitForTimeout(2500);
  await p.waitForTimeout(6000); const pk = await p.evaluate(() => Object.keys((JSON.parse(localStorage.getItem('athos.sync') || '{}').pend) || {})); rep('O4', pk.length === 0, `voltou a internet: itens pendentes depois de 8,5 s = ${JSON.stringify(pk)}`);
  await p.context().close();
  // O2: token vencido + offline
  cloud = mkCloud(); cloud.offline = true;
  const ctx = await br.newContext({ viewport: { width: 400, height: 800 } }); await B.route(ctx, cloud);
  await ctx.addInitScript(([s, seed]) => { if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1'); localStorage.setItem('sb-shvphmajljvlnqlhryfw-auth-token', s); localStorage.setItem('athos.tour', '2'); localStorage.setItem('athos.news', '2.5.19'); localStorage.setItem('athos.termsOk', '2026-10'); for (const k in seed) localStorage.setItem(k, seed[k]) }, [JSON.stringify(sessionOf(Math.floor(Date.now() / 1000) - 7200)), seed]);
  p = await ctx.newPage(); await p.goto('http://127.0.0.1:' + srv.address().port + '/index.html'); await p.waitForTimeout(4500); const g4 = await p.evaluate(() => (document.getElementById('authGate') || {}).dataset && document.getElementById('authGate').dataset.v); await p.waitForTimeout(16000); const g20 = await p.evaluate(() => { const g = document.getElementById('authGate'); return g && !g.hidden ? g.dataset.v : null }); console.log('      (token vencido offline: aos 4,5 s gate=' + g4 + '; aos 20 s gate=' + g20 + ')');
  gate = await p.evaluate(() => { const g = document.getElementById('authGate'); return g && !g.hidden ? g.dataset.v : null });
  rep('O2', !gate, `abrir SEM internet com o token de acesso vencido (2 h): tela de entrada=${gate} (se aparecer "login", a pessoa é deslogada sem rede)`);
  await ctx.close();
}

async function portao(br) {
  if (!ANDROID) return;
  const cloud = mkCloud(); cloud.offline = true; const upd = JSON.stringify({ code: 99999, nome: '9.9.9', apk: 'https://athos-app.github.io/ATHOS.apk', notas: ['Teste'] });
  const p = await device(br, cloud, { 'ficha.v1': JSON.stringify(prof()), 'athos.upd': upd }, { settle: 1500 });
  const g = await p.evaluate(() => { const e = document.getElementById('updGate'); return e ? { btns: [...e.querySelectorAll('button')].map(b => b.textContent.trim()), txt: e.innerText.replace(/\s+/g, ' ').slice(0, 160) } : null });
  rep('G1', true, `portão de atualização com versão nova já conhecida e SEM internet: aparece=${!!g}; botões=${g ? JSON.stringify(g.btns) : '-'}`);
  if (g) { await p.evaluate(() => window.androidUpd('error')); await p.waitForTimeout(200); const t = await p.evaluate(() => document.getElementById('updGate').innerText.replace(/\s+/g, ' ')); rep('G2', /Atualizar agora/.test(t), `depois de falhar o download sem rede: "${t.slice(60, 170)}…"`) }
  await p.context().close();
}

async function vazios(br) {
  // usuário novo: abas sem dado
  const cloud = mkCloud(); const p = await device(br, cloud, {});
  const res = {}; for (const t of ['hoje', 'treino', 'dieta', 'evolucao', 'perfil']) { await p.click('[data-tab=' + t + ']'); await p.waitForTimeout(350); res[t] = await p.evaluate(() => ({ n: document.getElementById('view').innerText.length, vazio: !!document.querySelector('#view .empty, #view .hint') })); if (process.env.SHOTS) await p.screenshot({ path: 'saidas/vazio_' + t + '.png' }) }
  rep('V1', Object.values(res).every(r => r.n > 40), 'abas sem nenhum dado (conta nova) mostram conteúdo: ' + Object.entries(res).map(([k, v]) => k + '=' + v.n).join(' '));
  // erro de rede no Social
  await p.context().close();
  const c2 = mkCloud(); const p2 = await device(br, c2, {}, { settle: 200 });
  await p2.route(SB + '/rest/v1/**', rt => { const u = rt.request().url(); if (/user_data/.test(u)) return rt.fallback(); return rt.fulfill({ status: 500, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"message":"erro"}' }) });
  await p2.click('[data-tab=social]'); await p2.waitForTimeout(800); await p2.click('[data-act=socReload]'); await p2.waitForTimeout(1500);
  const sx = await p2.evaluate(() => ({ txt: document.getElementById('view').innerText.replace(/\s+/g, ' ').slice(0, 260), retry: !!document.querySelector('#view [data-act=socReload], #view [data-act=socRetry]') }));
  rep('V2', /Não consegui carregar o feed/.test(sx.txt) && !/Seu feed está vazio/.test(sx.txt), `Social com o servidor dando erro 500 (deve dizer que não carregou, não "feed vazio"): "${sx.txt.slice(0, 200)}"; botão para tentar de novo=${sx.retry}; erros de JS=${p2.errors.length}`);
  await p2.context().close();
}

// RPCs falsas do painel e do clube; guarda o que foi chamado
async function rpcFalso(ctx, role, calls) {
  await ctx.route(SB + '/rest/v1/rpc/**', async rt => {
    const req = rt.request(), fn = new URL(req.url()).pathname.split('/').pop(); if (req.method() === 'OPTIONS') return rt.fallback();
    const body = req.postData() ? JSON.parse(req.postData()) : {}; calls.push([fn, body]);
    const json = b => rt.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(b) });
    const err = m => rt.fulfill({ status: 400, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ message: m }) });
    if (fn === 'is_mod') return json(!!role);
    if (fn === 'mod_role') return role && role !== 'legacy' ? json(role) : err('Could not find the function public.mod_role');
    if (fn === 'mod_stats') return json({ usuarios: 3, novos_7d: 1, novos_hoje: 0, posts_7d: 2, mensagens_7d: 4, clubes: 1, denuncias_abertas: 0, suspensos: 0, novos_por_dia: [] });
    if (fn === 'mod_reports') return json([]);
    if (fn === 'mod_stats2') return role === 'legacy' ? err('Could not find the function public.mod_stats2') : json({ ativos_hoje: 2, ativos_7d: 5, ativos_30d: 9, treinos_7d: 7, corridas_7d: 3, ia_usos_7d: 21, volta_7d_pct: 40, volta_7d_base: 5, ativos_por_dia: [{ d: '2026-12-01', n: 3 }, { d: '2026-12-02', n: 4 }] });
    if (fn === 'mod_team') return role === 'admin' ? json([{ user_id: UID, name: 'Higo', public_id: '1234567', role: 'admin', added_at: '2026-01-01' }, { user_id: 'u9', name: 'Bia', public_id: '7654321', role: 'mod', added_at: '2026-02-01' }]) : err('sem_permissao');
    if (fn === 'mod_log_list') return json([{ at: new Date().toISOString(), mod_name: 'Bia', action: 'suspendeu', target_type: 'user', target_id: 'x', detail: '1d: spam' }, { at: new Date().toISOString(), mod_name: 'Higo', action: 'adicionou_moderador', target_type: 'user', target_id: 'u9', detail: 'mod' }]);
    if (fn === 'mod_add') return body.p_public_id === '0000000' ? err('pessoa_nao_encontrada') : json(null);
    return rt.fallback();
  });
}
async function moderacao(br) {
  const run = async (role) => {
    const cloud = mkCloud(); cloud.put('profile', prof()); const calls = [];
    const ctx = await br.newContext({ viewport: { width: 400, height: 800 } }); await B.route(ctx, cloud); await rpcFalso(ctx, role, calls);
    await ctx.addInitScript(([s]) => { localStorage.setItem('sb-shvphmajljvlnqlhryfw-auth-token', s); localStorage.setItem('athos.tour', '2'); localStorage.setItem('athos.news', '2.5.19'); localStorage.setItem('athos.termsOk', '2026-10') }, [JSON.stringify(sessionOf(4102444800))]);
    const p = await ctx.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(String(e).slice(0, 160)));
    await p.goto('http://127.0.0.1:' + srv.address().port + '/index.html'); await p.waitForTimeout(1500);
    await p.click('[data-tab=perfil]'); await p.waitForSelector('[data-act=modOpen]', { timeout: 8000 }); await p.click('[data-act=modOpen]'); await p.waitForTimeout(900);
    return { p, ctx, calls };
  };
  // admin: aba Equipe, lista, adicionar, remover, registro
  let { p, ctx, calls } = await run('admin');
  const tabs = await p.evaluate(() => [...document.querySelectorAll('#mod .m-tabs [data-m=tab]')].map(b => b.textContent));
  rep('M1', tabs.includes('Equipe'), `painel do administrador tem as abas ${JSON.stringify(tabs)}`);
  await p.click('#mod [data-k=eq]'); await p.waitForTimeout(700);
  await p.evaluate(() => { document.querySelector('#mod details').open = true }); const txt = await p.evaluate(() => document.getElementById('mod').innerText.replace(/\s+/g, ' '));
  rep('M2', /Higo/.test(txt) && /Bia/.test(txt) && /Administrador/.test(txt) && /Moderador/.test(txt) && /suspendeu uma conta/.test(txt), 'aba Equipe lista a equipe com papéis e o registro de ações');
  if (process.env.SHOTS) { await p.screenshot({ path: 'saidas/depois_equipe.png' }); await p.evaluate(() => { document.querySelector('#mod details').open = true; document.querySelector('#mod details').scrollIntoView() }); await p.waitForTimeout(300); await p.screenshot({ path: 'saidas/depois_equipe_registro.png' }) }
  await p.fill('#mtId', '123'); await p.click('#mod [data-m=madd]'); await p.waitForTimeout(300);
  rep('M3', !calls.some(c => c[0] === 'mod_add'), 'ID curto demais não chama o servidor');
  await p.fill('#mtId', '000 0000'); await p.click('#mod [data-m=madd]'); await p.waitForTimeout(500);
  const t1 = await p.evaluate(() => (document.getElementById('toast') || document.querySelector('.toast') || {}).innerText || document.body.innerText.slice(-200));
  rep('M4', /Não achei ninguém/.test(t1), `ID que não existe mostra "Não achei ninguém com esse ID." (toast: ${String(t1).replace(/\s+/g, ' ').slice(0, 60)})`);
  await p.fill('#mtId', '555 6667'); await p.click('#mod [data-k=admin]'); await p.click('#mod [data-m=madd]'); await p.waitForTimeout(600);
  const add = calls.filter(c => c[0] === 'mod_add').pop();
  rep('M5', add && add[1].p_public_id === '5556667' && add[1].p_role === 'admin', `adicionar manda ${JSON.stringify(add && add[1])}`);
  await p.click('#mod [data-m=mrem]'); await p.waitForTimeout(300); await p.click('#sheets [data-s=yes]'); await p.waitForTimeout(500);
  const rem = calls.filter(c => c[0] === 'mod_remove').pop(); rep('M6', rem && rem[1].p_user === 'u9', `tirar da equipe pede confirmação e manda ${JSON.stringify(rem && rem[1])}; sem botão para tirar a si mesmo=${(await p.$$('#mod [data-m=mrem]')).length === 1}`);
  await p.click('#mod [data-k=num]'); await p.waitForTimeout(700); const num = await p.evaluate(() => document.getElementById('mod').innerText.replace(/\s+/g, ' '));
  rep('M10', /uso do app/i.test(num) && /pessoas ativas hoje/.test(num) && /40%/.test(num), 'aba Números mostra o uso do app (ativos, treinos, IA, volta em 7 dias)');
  if (process.env.SHOTS) { await p.evaluate(() => document.querySelector('#mod .m-b').scrollTop = 600); await p.waitForTimeout(250); await p.screenshot({ path: 'saidas/depois_numeros.png' }) }
  rep('M7', p.errors.length === 0, 'sem erro de JS no painel: ' + p.errors.join(';')); await ctx.close();
  // moderador comum: sem aba Equipe; suspender só até 7 dias
  ({ p, ctx, calls } = await run('mod'));
  const tabs2 = await p.evaluate(() => [...document.querySelectorAll('#mod .m-tabs [data-m=tab]')].map(b => b.textContent));
  rep('M8', !tabs2.includes('Equipe'), `moderador comum não vê a aba Equipe: ${JSON.stringify(tabs2)}`);
  await ctx.close();
  // sem moderacao_2.sql (sem mod_role): o painel antigo continua igual
  ({ p, ctx, calls } = await run('legacy'));
  const tabs3 = await p.evaluate(() => [...document.querySelectorAll('#mod .m-tabs [data-m=tab]')].map(b => b.textContent));
  await p.click('#mod [data-k=num]'); await p.waitForTimeout(600); const num3 = await p.evaluate(() => document.getElementById('mod').innerText.replace(/\s+/g, ' ')); rep('M11', /contas no total/.test(num3) && !/uso do app/i.test(num3), 'sem o metricas.sql no banco a aba Números continua como era (sem "Uso do app", sem erro)');
  rep('M9', tabs3.length === 3 && !tabs3.includes('Equipe'), `sem o moderacao_2.sql no banco (mod_role não existe) o painel continua com as 3 abas: ${JSON.stringify(tabs3)}`); await ctx.close();
}
async function clube(br) {
  const cloud = mkCloud(); cloud.put('profile', prof()); const calls = [];
  const T = '2026-11-01T00:00:00Z';
  cloud.tables = { profiles: [{ id: UID, name: 'Higo', xp: 1, public_id: '1234567' }, { id: 'u1', name: 'Ana', xp: 400, public_id: '1000001' }], clubs: [{ id: 'c1', name: 'Corre SP', owner: UID, kind: 'corrida', city: 'São Paulo', created_at: T, goal_km: 100 }], club_members: [{ club_id: 'c1', user_id: UID }, { club_id: 'c1', user_id: 'u1' }] };
  const ctx = await br.newContext({ viewport: { width: 400, height: 800 } }); await B.route(ctx, cloud); await rpcFalso(ctx, null, calls);
  await ctx.addInitScript(([s]) => { localStorage.setItem('sb-shvphmajljvlnqlhryfw-auth-token', s); localStorage.setItem('athos.tour', '2'); localStorage.setItem('athos.news', '2.5.19'); localStorage.setItem('athos.termsOk', '2026-10') }, [JSON.stringify(sessionOf(4102444800))]);
  const p = await ctx.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(String(e).slice(0, 160)));
  await p.goto('http://127.0.0.1:' + srv.address().port + '/index.html'); await p.waitForTimeout(1500);
  await p.click('[data-tab=social]'); await p.click('[data-act=socSub] >> text=Clubes'); await p.waitForTimeout(900);
  await p.click('[data-act=socClub]'); await p.waitForTimeout(800); await p.click('#sheets .cltabs [data-t=membros]'); await p.waitForTimeout(500);
  const has = await p.$('#sheets [data-s=cpass]'); rep('C1', !!has, 'o criador vê "Passar o clube" ao lado de Remover em cada membro');
  if (process.env.SHOTS) await p.screenshot({ path: 'saidas/depois_passar_clube.png' });
  if (has) { await has.click(); await p.waitForTimeout(400); const ct = await p.evaluate(() => [...document.querySelectorAll('#sheets .sheet')].pop().innerText.replace(/\s+/g, ' ')); await p.click('#sheets [data-s=yes]'); await p.waitForTimeout(700);
    const tc = calls.filter(c => c[0] === 'transfer_club').pop(); rep('C2', tc && tc[1].p_club === 'c1' && tc[1].p_to === 'u1', `confirmar manda ${JSON.stringify(tc && tc[1])}; texto do aviso: "${ct.slice(0, 110)}…"`) }
  rep('C3', p.errors.length === 0, 'sem erro de JS: ' + p.errors.join(';')); await ctx.close();
}

async function leitor(br) {
  const cloud = mkCloud(); cloud.put('profile', prof()); const p = await device(br, cloud, {});
  await p.focus('#gear'); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
  const dentro = await p.evaluate(() => !!document.activeElement && !!document.activeElement.closest('#sheets .sheet'));
  rep('A1', dentro, 'ao abrir uma folha (Configurações) o foco do teclado/leitor de tela vai para dentro dela');
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  rep('A2', (await p.$$('#sheets .sheet')).length === 0, 'a tecla Esc fecha a folha');
  const volta = await p.evaluate(() => document.activeElement && document.activeElement.id);
  rep('A3', volta === 'gear', `ao fechar, o foco volta para o botão que abriu (foco em: ${volta})`);
  await act(p, 'accSync'); await p.waitForTimeout(400);
  const live = await p.evaluate(() => { const l = document.getElementById('toastLive'); return l ? { t: l.textContent, a: l.getAttribute('aria-live') } : null });
  rep('A4', !!live && live.t.length > 0 && live.a === 'polite', `aviso (toast) é anunciado por uma região aria-live: ${JSON.stringify(live)}`);
  await p.context().close();
}

(async () => {
  await new Promise(r => srv.listen(0, r));
  const br = await chromium.launch({ executablePath: CH });
  const only = process.argv[4] ? process.argv[4].split(',') : ['toques', 'tutorial', 'recuperar', 'offline', 'portao', 'vazios', 'moderacao', 'clube', 'leitor'];
  const F = { toques, tutorial, recuperar, offline, portao, vazios, moderacao, clube, leitor };
  for (const k of only) { try { await F[k](br) } catch (e) { rep(k.toUpperCase(), false, 'EXCEÇÃO ' + String(e).split('\n').filter(l => /waiting for|Timeout|Error/.test(l)).slice(0, 6).join(' | ').slice(0, process.env.FULLERR ? 2000 : 330)) } }
  const bad = out.filter(x => !x[1]).length; console.log(`\n${out.length} casos, ${bad} falharam`);
  await br.close(); srv.close();
})();
