// Auditoria 4/9 (Treino): testes de evolução, descanso, calendário, sessão interrompida, relatório e cardio.
// Uso: NODE_PATH=<onde está playwright-core> node treino.js <pasta do build> [android]
// Funções puras (F*) são extraídas do próprio build e rodam no Node; cenários (E*) rodam no Chrome com Supabase falso.
const { chromium } = require('playwright-core');
const fs = require('fs'), path = require('path');
const B = require('./base.js');
const { srv, mkCloud, device, act, local, goodProfile, ANDROID } = B;
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const HTML = fs.readFileSync(path.join(path.resolve(process.argv[2]), 'index.html'), 'utf8');

// ---------- extrai funções do build ----------
function extract(name) {
  const i = HTML.search(new RegExp('^(function ' + name + '\\(|const ' + name + '=)', 'm')); if (i < 0) throw new Error('nao achei ' + name);
  if (HTML.startsWith('const', i)) return HTML.slice(i, HTML.indexOf('\n', i));
  let k = HTML.indexOf('{', HTML.indexOf(')', i)), d = 0;
  for (; k < HTML.length; k++) { const c = HTML[k]; if (c === '{') d++; else if (c === '}' && !--d) break }
  return HTML.slice(i, k + 1);
}
function load(names, S, extra = {}) {
  const need = ['num', 'r1', 'z', 'ymd', 'today', 'tOf', 'addDays', ...names];
  const env = { S, MEALS: [['cafe'], ['almoco'], ['lanche'], ['jantar'], ['ceia']], isDistEx: n => /esteira|corrida|bicic|el[ií]ptico|escada/i.test(n), curWeight: () => 80, ...extra };
  const dec = need.filter(n => !(n in env)).map(extract).join('\n');
  return new Function(...Object.keys(env), dec + '\nreturn {' + names.join(',') + '};')(...Object.values(env));
}
const results = [];
function report(id, name, ok, detail) { results.push({ id, name, ok }); console.log((ok ? 'PASSOU    ' : 'QUEBROU   ') + id + ' ' + name + ' | ' + detail) }
async function until(fn, ms = 6000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await new Promise(r => setTimeout(r, 100)) } return false }
const near = (a, b, tol) => Math.abs(a - b) <= tol * Math.abs(b);
const DAY = 864e5, ds = n => { const d = new Date(Date.now() - n * DAY); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') };
const sess = (id, n, name, tid, exs, h = 10) => ({ kind: 'session', id, date: ds(n), ts: Date.now() - n * DAY - h * 3600e3 + 12 * 3600e3, end: Date.now() - n * DAY - h * 3600e3 + 12 * 3600e3 + 3600e3, name, templateId: tid, exercises: exs });
const ex = (name, type, sets, group = 'Peito') => ({ name, group, type, sets: sets.map(([kg, reps, rir]) => ({ kg, reps, rir: rir == null ? null : rir, done: true })) });
const TPL = (id, name, exs) => ({ id, name, exercises: exs.map(n => ({ name: n, group: 'Peito', type: 'w', sets: 3, reps: '8-12' })) });
const activeOf = (o) => JSON.stringify({ id: 'sA1', name: 'Treino A', templateId: 't1', music: null, start: Date.now() - 3600e3, exercises: [{ name: 'Supino reto (barra)', group: 'Peito', type: 'w', target: '8-12', sets: [{ kg: '60', reps: '10', rir: '', done: true }, { kg: '', reps: '', rir: '', done: false }] }], ...o });
const profT = (tpl = [TPL('t1', 'Treino A', ['Supino reto (barra)'])]) => ({ ...goodProfile(), templates: tpl });
const view = p => p.evaluate(() => document.getElementById('view').innerText);
const stored = async p => { const l = await local(p); return l && l.sessions ? Object.values(l.sessions) : [] };

const TESTS = {
  // ---------------- F: funções puras ----------------
  async F1() { const { e1rm } = load(['e1rm'], {});
    const v = [e1rm(100, 1), e1rm(100, 5), e1rm(100, 12), e1rm(100, 30), e1rm(0, 10), e1rm(80, 0)];
    report('F1', '1RM estimado (Epley, teto de 12 reps)', near(v[0], 103.33, .001) && near(v[1], 116.67, .001) && v[2] === 140 && v[3] === 140 && v[4] === 0 && v[5] === 0, JSON.stringify(v.map(x => +x.toFixed(1)))) },
  async F2() { const { cardioCalc } = load(['cardioCalc', 'paceToKmh', 'CARDIO_MET'], {});
    const c = o => cardioCalc({ kind: 'esteira', min: '30', kmh: '', pace: '', incl: '', lvl: 1, watts: '', ...o });
    // referências: Compêndio de Atividades Físicas (caminhar 4,8 km/h = 3,5 MET; correr 9,7 km/h = 9,8 MET; correr 11,3 km/h = 11 MET), ACSM
    const w5 = c({ kmh: '5' }), r10 = c({ kmh: '10' }), r113 = c({ kmh: '11.3' }), up = c({ kmh: '5', incl: '10' }), pace = c({ pace: '6:30' }), bike = c({ kind: 'bike', watts: '100' }), r97 = c({ kmh: '9.7' });
    const ok = near(w5.met, 3.5, .1) && near(r97.met, 9.8, .1) && near(r113.met, 11, .1) && near(up.met, 7.67, .02) && near(pace.kmh, 9.2, .01) && near(bike.met, 5.9, .03) && near(r10.kcal, 381, .01) && near(w5.dist, 2.5, .001);
    report('F2', 'cardio na esteira/bike contra ACSM e Compêndio (±10%)', ok, `5km/h=${w5.met}MET 9,7=${r97.met} 10=${r10.met}(${r10.kcal}kcal/30min,80kg) 11,3=${r113.met} 5km/h+10%=${up.met} ritmo6:30=${pace.kmh}km/h bike100W=${bike.met}`);
    const t = CARDIO_TEST(load(['CARDIO_MET'], {}).CARDIO_MET); report('F2b', 'tabela de MET (bike/elíptico/escada/remo/corda/natação) bate com o Compêndio', t.ok, t.d) },
  async F3() { const { cardioCalc } = load(['cardioCalc', 'paceToKmh', 'CARDIO_MET'], {});
    const c = o => cardioCalc({ kind: 'esteira', min: '30', kmh: '', pace: '', incl: '', lvl: 1, watts: '', ...o });
    const r = [c({ kmh: '90' }), c({ pace: '1:00' }), c({ kmh: '9', min: '3000' }), c({ kmh: '9', min: '0' }), c({ kmh: '0' })];
    report('F3', 'entradas absurdas (90 km/h, 3000 min) são recusadas', r[0] === null && r[1] === null && r[2] === null && r[3] === null && r[4] === null, JSON.stringify(r.map(x => x && x.kcal))) },
  async F4() { const { loadSug } = load(['loadSug'], {});
    const xw = { type: 'w', target: '8-12' }, set = (kg, reps, rir) => ({ kg, reps, rir: rir == null ? '' : rir });
    const old = n => ds(n);
    const A = loadSug(xw, { date: old(3), sets: [set(60, 12), set(60, 12), set(60, 12)] }), Bc = loadSug(xw, { date: old(3), sets: [set(60, 6), set(60, 6), set(60, 5)] }), C = loadSug(xw, { date: old(3), sets: [set(60, 10), set(60, 10)] }),
      D = loadSug(xw, { date: old(3), sets: [set(60, 12, 0), set(60, 12, 0)] }), E = loadSug(xw, { date: old(100), sets: [set(60, 12), set(60, 12), set(60, 12)] }), L = loadSug(xw, { date: old(3), sets: [set(10, 12), set(10, 12)] });
    const ok1 = A && A.up && A.kg === 62.5 && A.reps === 8 && Bc.kg === 60 && Bc.reps === 8 && !Bc.up && C.kg === 60 && C.reps === 11 && L.kg === 11;
    report('F4a', 'dupla progressão: sobe, mantém e +1 rep', ok1, `topo=${JSON.stringify(A)} abaixo=${JSON.stringify(Bc)} meio=${JSON.stringify(C)} leve=${JSON.stringify(L)}`);
    report('F4b', 'sugestão não manda subir carga depois de 100 dias parado', !(E && E.up), `100 dias=${JSON.stringify(E)}`);
    report('F4c', 'com RIR 0 não diz "tente 1 rep a mais" quando já está no topo', !(D && D.reps === 12 && /1 rep a mais/.test(D.why)), `rir0=${JSON.stringify(D)}`) },
  async F5() { const S = { profile: { templates: ['A', 'B', 'C'].map(n => ({ id: n, name: n })) }, sessions: {} };
    const { nextTemplate } = load(['nextTemplate', 'sessList'], S); const add = (id, tid, date, ts) => { S.sessions[id] = { id, templateId: tid, date, ts } };
    const r = [];
    r.push(nextTemplate().id); add('1', 'A', ds(3), Date.now() - 3 * DAY); r.push(nextTemplate().id); add('2', 'B', ds(2), Date.now() - 2 * DAY); r.push(nextTemplate().id); add('3', 'C', ds(1), Date.now() - DAY); r.push(nextTemplate().id);
    const okSeq = r.join('') === 'ABCA'; // do zero: A, depois B, C e volta para A
    // dois treinos no mesmo dia, ordem do array diferente da ordem em que foram feitos
    S.sessions = {}; S.profile.templates = ['B', 'A'].map(n => ({ id: n, name: n })); add('x', 'A', ds(0), Date.now() - 6 * 3600e3); add('y', 'B', ds(0), Date.now() - 2 * 3600e3);
    const tie = nextTemplate().id; // A foi feito antes (de manhã): é o mais antigo, então A
    report('F5a', 'próximo treino gira A, B, C e volta (também pulando dias)', okSeq, r.join(''));
    report('F5b', 'dois treinos no mesmo dia: sugere o feito há mais tempo', tie === 'A', `sugeriu ${tie}, esperado A`) },
  async F6() { const S = { days: {}, sessions: {} }; const { streak } = load(['streak', 'isActive'], S);
    const add = (n) => { S.sessions['k' + n] = { date: ds(n) } };
    const none = streak(); add(1); add(2); add(3); const y = streak(); add(0); const t = streak(); delete S.sessions.k2; const gap = streak();
    report('F6', 'sequência: ontem conta, hoje soma, buraco zera', none.n === 0 && y.n === 3 && !y.on && t.n === 4 && t.on && gap.n === 2, JSON.stringify({ none, y, t, gap })) },
  async F7() { const S = { sessions: { a: { date: ds(2), ts: 1, exercises: [ex('Supino', 'w', [['40', '20']])] } } };
    const { exSeries, e1rm } = load(['exSeries', 'e1rm', 'sessList'], S); const v = exSeries('Supino', '1rm')[0].v, rep = e1rm(40, 20);
    report('F7', 'gráfico "1RM estimado" usa a mesma conta do relatório (40 kg x 20)', v === Math.round(rep * 10) / 10, `gráfico=${v} relatório=${rep}`) },
  async F8() { const { bestSet } = load(['bestSet', 'e1rm'], {});
    const b = bestSet({ type: 'bw', sets: [{ kg: 0, reps: 8 }, { kg: 0, reps: 12 }, { kg: 0, reps: 10 }] }), c = bestSet({ type: 'bw', sets: [{ kg: 0, reps: 12 }, { kg: 5, reps: 6 }] });
    report('F8', 'peso do corpo: melhor série é a de mais reps (e depois a de mais carga extra)', b.reps === 12 && c.kg === 5, `melhor=${b.reps} reps; com carga extra=${c.kg} kg`) },
  async F9() { const S = { profile: { weight: 80 }, sessions: {} }; const L = load(['sessKcal', 'sessStats', 'timeMet'], S, { curWeight: () => 80 });
    const mk = (min, nex) => ({ ts: 0, end: min * 60000, exercises: Array.from({ length: nex }, () => ({ name: 'X', type: 'w', sets: [1, 2, 3, 4].map(() => ({ kg: 50, reps: 10, rir: 2 })) })) });
    const k60 = L.sessKcal(mk(60, 5)).kcal, k45 = L.sessKcal(mk(45, 4)).kcal, forgot = L.sessKcal(mk(20 * 60, 1)).kcal;
    // referência: Compêndio, musculação geral 3,5 a 6 MET; líquido (MET-1) x 80 kg x 1 h = 200 a 400 kcal
    report('F9a', 'musculação 60 min / 80 kg gasta de 200 a 450 kcal', k60 >= 200 && k60 <= 450, `60min=${k60} kcal, 45min=${k45} kcal`);
    report('F9b', 'treino de 20 h (esquecido aberto) não passa de 900 kcal', forgot <= 900, `20 h = ${forgot} kcal`) },

  // ---------------- E: cenários no navegador ----------------
  async E1(br) { // treino esquecido: começou há 20 h, fez as séries há 19 h, só finaliza agora
    const cloud = mkCloud(); cloud.put('profile', profT());
    const p = await device(br, cloud, { 'ficha.active': activeOf({ start: Date.now() - 20 * 3600e3, last: Date.now() - 19 * 3600e3 }) }, {});
    await act(p, 'finish'); await until(async () => (await stored(p)).length === 1, 4000); const s = (await stored(p))[0] || {};
    const hrs = (s.end - s.ts) / 3600e3;
    report('E1', 'finalizar um treino que ficou aberto 20 h não conta 20 h nem milhares de kcal', s.kcal <= 900 && hrs <= 5, `duração=${hrs.toFixed(1)} h kcal=${s.kcal} erros=${p.errors.length}`); await p.context().close() },
  async E2(br) { // relatório com exercício de peso do corpo
    const cloud = mkCloud(); cloud.put('profile', profT([TPL('t1', 'Treino A', ['Barra fixa'])]));
    cloud.put('s_prev', sess('s_prev', 3, 'Treino A', 't1', [ex('Barra fixa', 'bw', [[0, 8], [0, 8], [0, 8]], 'Costas')]));
    cloud.put('s_now', sess('s_now', 0, 'Treino A', 't1', [ex('Barra fixa', 'bw', [[0, 8], [0, 10], [0, 12]], 'Costas')]));
    const p = await device(br, cloud); await act(p, 'sessDetail', { id: 's_now' }); await p.waitForSelector('[data-s=rep]', { timeout: 4000 }); await p.click('[data-s=rep]'); await p.waitForTimeout(300);
    const t = await p.evaluate(() => (document.querySelector('.rp-ex') || {}).innerText || '');
    report('E2', 'relatório de barra fixa (8,10,12 contra 8,8,8) mostra 12 reps e subida', /12/.test(t) && /▲/.test(t) && !/igual/.test(t), JSON.stringify(t.replace(/\n/g, ' | '))); await p.context().close() },
  async E3(br) { // Hoje sugere o treino que falta
    const cloud = mkCloud(); cloud.put('profile', profT([TPL('t1', 'Peito e tríceps', ['Supino reto (barra)']), TPL('t2', 'Costas e bíceps', ['Puxada frontal']), TPL('t3', 'Pernas completo', ['Agachamento livre'])]));
    cloud.put('s1', sess('s1', 2, 'Peito e tríceps', 't1', [ex('Supino reto (barra)', 'w', [[60, 10]])])); cloud.put('s2', sess('s2', 1, 'Costas e bíceps', 't2', [ex('Puxada frontal', 'w', [[50, 10]], 'Costas')]));
    const p = await device(br, cloud); await p.evaluate(() => { location.hash = 'hoje' }); await p.waitForTimeout(400); const t = await view(p);
    const i3 = t.indexOf('Pernas completo');
    report('E3', 'tela Hoje sugere "Pernas completo" depois de peito e costas', i3 >= 0 && (t.indexOf('Peito e tríceps') < 0 || i3 < t.indexOf('Peito e tríceps')), `achou Pernas na posição ${i3}; erros=${p.errors.length}`); await p.context().close() },
  async E4(br) { // treino aberto ontem, volta no outro dia: barra de "em andamento", finalizar grava com a data de ontem
    const cloud = mkCloud(); cloud.put('profile', profT());
    const p = await device(br, cloud, { 'ficha.active': activeOf({ start: Date.now() - 26 * 3600e3, last: Date.now() - 25 * 3600e3 }) });
    const bar = await p.evaluate(() => { const b = document.getElementById('activebar'); return b && !b.hidden });
    await act(p, 'openActive'); await act(p, 'finish'); await until(async () => (await stored(p)).length === 1, 4000); const s = (await stored(p))[0] || {};
    const act2 = await p.evaluate(() => (window.__store ? window.__store['ficha.active'] : localStorage.getItem('ficha.active')));
    const exp = new Date(Date.now() - 26 * 3600e3); const expD = exp.getFullYear() + '-' + String(exp.getMonth() + 1).padStart(2, '0') + '-' + String(exp.getDate()).padStart(2, '0');
    report('E4', 'treino interrompido: sobrevive ao fechar, aparece a barra e grava com a data em que começou', bar === true && s.date === expD && (act2 == null || act2 === 'null') && s.exercises && s.exercises[0].sets.length === 1, `barra=${bar} data=${s.date} esperado=${expD} ativo depois=${act2}`); await p.context().close() },
  async E5(br) { // meia-noite: começa 23:30, termina 00:20 do dia seguinte
    const cloud = mkCloud(); cloud.put('profile', profT()); const d0 = new Date(2026, 5, 10, 23, 30, 0), d1 = new Date(2026, 5, 11, 0, 20, 0);
    const p = await device(br, cloud, { 'ficha.active': activeOf({ start: d0.getTime(), last: d0.getTime() + 40 * 60000 }) }); await p.clock.setFixedTime(d1); await p.waitForTimeout(100);
    await act(p, 'openActive'); await act(p, 'finish'); await until(async () => (await stored(p)).length === 1, 4000); const s = (await stored(p))[0] || {};
    await p.context().close();
    report('E5', 'treino que passa da meia-noite fica no dia em que começou (10/06)', s.date === '2026-06-10', `data=${s.date} duração=${((s.end - s.ts) / 60000).toFixed(0)} min`) },
  async R(br) { // descanso e alarme nativo (stub do Android)
    if (!ANDROID) { report('R1', 'alarme do descanso (só no build Android)', true, 'n/a no web'); return }
    const cloud = mkCloud(); cloud.put('profile', profT()); const p = await device(br, cloud, { 'ficha.active': activeOf({}) });
    await p.evaluate(() => { window.__calls = []; window.Android.restAlarm = (e, on) => window.__calls.push(['alarm', e, on]); window.Android.restCancel = () => window.__calls.push(['cancel']) });
    const t0 = Date.now(); await act(p, 'openActive'); await p.waitForSelector('#session .set', { timeout: 4000 });
    await p.click('#session [data-act=sDone] >> nth=1'); await p.waitForTimeout(1200); let c = await p.evaluate(() => window.__calls); const a1 = c.filter(x => x[0] === 'alarm').pop();
    report('R1', 'tocar ✓ agenda o alarme nativo no fim dos 90 s', !!a1 && a1[2] === true && near(a1[1] - t0, 90000, .05), JSON.stringify(a1 && [a1[1] - t0, a1[2]]));
    await act(p, 'restAdj', { n: '15' }); await p.waitForTimeout(1200); c = await p.evaluate(() => window.__calls); const a2 = c.filter(x => x[0] === 'alarm').pop();
    report('R2', '+15 s reagenda o alarme', !!a2 && !!a1 && near(a2[1] - a1[1], 15000, .05), JSON.stringify(a2 && a1 && [a2[1] - a1[1]]));
    await act(p, 'restSkip'); await p.waitForTimeout(1200); c = await p.evaluate(() => window.__calls);
    report('R3', 'Pular cancela o alarme', c[c.length - 1][0] === 'cancel', JSON.stringify(c.map(x => x[0])));
    await p.click('#session [data-act=sDone] >> nth=1'); await p.click('#session [data-act=sDone] >> nth=1'); await p.waitForTimeout(1000); await p.evaluate(() => { window.__calls.length = 0 }); // desmarca e marca de novo: recomeça o descanso
    await act(p, 'finish'); await p.waitForTimeout(1200); c = await p.evaluate(() => window.__calls);
    report('R4', 'finalizar o treino com descanso rodando cancela o alarme', c.some(x => x[0] === 'cancel'), JSON.stringify(c.map(x => x[0]))); await p.context().close() },
  async E8(br) { // recorde só quando supera uma carga anterior: exercício novo não conta
    const cloud = mkCloud(); cloud.put('profile', profT()); cloud.put('s_old', sess('s_old', 5, 'Treino A', 't1', [ex('Supino reto (barra)', 'w', [[60, 10]])]));
    const mk = (n, kg) => ({ name: n, group: 'Peito', type: 'w', target: '8-12', sets: [{ kg: String(kg), reps: '10', rir: '', done: true }] });
    const p = await device(br, cloud, { 'ficha.active': activeOf({ exercises: [mk('Supino reto (barra)', 62.5), mk('Rosca direta (barra)', 20)] }) });
    await act(p, 'finish'); await until(async () => (await stored(p)).some(s => s.id === 'sA1'), 4000); const s = (await stored(p)).find(x => x.id === 'sA1') || {}; const prs = (s.prs || []).map(x => x.name);
    report('E8', 'recorde só com carga anterior para superar (Supino 62,5 conta; Rosca nova não)', prs.length === 1 && prs[0] === 'Supino reto (barra)', `recordes=${JSON.stringify(prs)}`); await p.context().close() },
  async E6(br) { // fechar o app no meio do descanso e voltar
    if (ANDROID) { report('E6', 'descanso continua depois de recarregar (só web)', true, 'n/a no android'); return }
    const cloud = mkCloud(); cloud.put('profile', profT()); const p = await device(br, cloud, { 'ficha.active': activeOf({}) });
    await act(p, 'openActive'); await p.waitForSelector('#session .set', { timeout: 4000 }); await p.click('#session [data-act=sDone] >> nth=1'); await p.waitForTimeout(500);
    const before = await p.evaluate(() => !document.getElementById('restbar').hidden); await p.reload(); await p.waitForTimeout(1500);
    await act(p, 'openActive'); await p.waitForTimeout(300); const after = await p.evaluate(() => { const b = document.getElementById('restbar'); return b && !b.hidden });
    report('E6', 'recarregar o app no meio do descanso mantém a contagem', before === true && after === true, `antes=${before} depois=${after}`); await p.context().close() },
  async E7(br) { // sugestão "Usar" com dados reais: 1 ano de supino subindo
    const cloud = mkCloud(); cloud.put('profile', profT());
    for (let w = 0; w < 52; w++) { cloud.put('w' + w, sess('w' + w, 364 - w * 7, 'Treino A', 't1', [ex('Supino reto (barra)', 'w', [[40 + Math.floor(w / 2) * 2.5, 10 - (w % 2) * 2 + 2], [40 + Math.floor(w / 2) * 2.5, 9], [40 + Math.floor(w / 2) * 2.5, 8]])])) }
    const p = await device(br, cloud, { 'ficha.active': activeOf({ exercises: [{ name: 'Supino reto (barra)', group: 'Peito', type: 'w', target: '8-12', sets: [{ kg: '', reps: '', rir: '', done: false }, { kg: '', reps: '', rir: '', done: false }] }] }) });
    await act(p, 'openActive'); await p.waitForSelector('.sug', { timeout: 4000 }); const t = await p.evaluate(() => document.querySelector('.sug').innerText.replace(/\n/g, ' '));
    await p.click('[data-act=useSug]'); await p.waitForTimeout(300); const vals = await p.evaluate(() => [...document.querySelectorAll('#session .set input')].map(i => i.value).join(','));
    report('E7', 'com 52 semanas de supino, "Usar" preenche as séries com a sugestão', /\d/.test(t) && /^(\d+(\.\d+)?),(\d+),/.test(vals), `sugestão="${t}" campos=${vals}`); await p.context().close() },
};
function CARDIO_TEST(T) { // Compêndio de Atividades Físicas 2011: [bike 50/100/150/200 W]=3,5/6,8/8,8/11; remo 4,8/7/8,5/12; corda 8,8/11,8/12,3; escada 9; elíptico ~5
  const ref = { bike: [3.5, 6.8, 8.8, 11], remo: [4.8, 7, 8.5, 12] }; let bad = []; for (const k in ref) ref[k].forEach((v, i) => { if (!near(T[k][i], v, .1)) bad.push(k + i + ':' + T[k][i] + '≠' + v) });
  if (!near(T.corda[2], 11.8, .1)) bad.push('corda moderada ' + T.corda[2]); if (!near(T.escada[2], 9, .1)) bad.push('escada ' + T.escada[2]); if (!near(T.eliptico[1], 5, .1)) bad.push('eliptico ' + T.eliptico[1]);
  return { ok: !bad.length, d: bad.length ? bad.join(' ') : 'bike, remo, corda, escada e elíptico dentro de 10%' } }

(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  const t0 = Date.now(); const only = (process.env.ONLY || '').split(',').filter(Boolean);
  const ids = Object.keys(TESTS).filter(k => !only.length || only.some(o => k.startsWith(o)));
  const q = [...ids];
  await Promise.all(Array.from({ length: +(process.env.CONC || 4) }, async () => { while (q.length) { const id = q.shift(); try { await TESTS[id](browser) } catch (e) { report(id, 'erro do teste', false, String(e).slice(0, 200)) } } }));
  await browser.close(); srv.close();
  results.sort((a, b) => a.id.localeCompare(b.id));
  const bad = results.filter(r => !r.ok).length;
  console.log(`\n${results.length} casos | ${results.filter(r => r.ok).length} passaram | ${bad} quebraram | ${((Date.now() - t0) / 1000).toFixed(1)} s (${ANDROID ? 'android' : 'web'})`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2) });
