// Auditoria 5/9 (Dieta): precisão do registro, metas, porções, código de barras, plano, suplementos, troca de dia.
// Uso: NODE_PATH=<onde está playwright-core> node dieta.js <pasta do build> [android]
// F* extraem funções/constantes do próprio build e rodam no Node; E* rodam no Chrome com Supabase falso (harness base.js da 4/9).
const { chromium } = require('playwright-core');
const fs = require('fs'), path = require('path');
const B = require('../04-treino-testes/base.js');
const { srv, mkCloud, device, act, local, goodProfile, ANDROID, dayOf } = B;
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
  const need = ['num', 'r1', 'z', 'ymd', 'today', 'addDays', ...names];
  const env = { S, MEALS: [['cafe'], ['almoco'], ['lanche'], ['jantar'], ['ceia']], ...extra };
  const dec = need.filter(n => !(n in env)).map(extract).join('\n');
  return new Function(...Object.keys(env), dec + '\nreturn {' + names.join(',') + '};')(...Object.values(env));
}
const FOODS = (() => { const i = HTML.indexOf('const FOODS=['), j = HTML.indexOf('\n].map', i); return new Function('return ' + HTML.slice(i + 12, j + 2))().map(([name, kcal, p, c, f, pg, pl]) => ({ name, kcal, p, c, f, pg, pl })) })();
const results = [];
function report(id, name, ok, detail) { results.push({ id, name, ok }); console.log((ok ? 'PASSOU    ' : 'QUEBROU   ') + id + ' ' + name + ' | ' + detail) }
const near = (a, b, tol) => Math.abs(a - b) <= tol * Math.abs(b);
const DAY = 864e5, ds = n => { const d = new Date(Date.now() - n * DAY); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') };
const until = async (fn, ms = 5000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await new Promise(r => setTimeout(r, 100)) } return false };
const emptyMeals = () => ({ cafe: [], almoco: [], lanche: [], jantar: [], ceia: [] });
const rice = (id = 'a1', g = 100) => { const per = { kcal: 128, p: 2.5, c: 28.1, f: 0.2 }; return { id, name: 'Arroz branco cozido', grams: g, per, kcal: +(per.kcal * g / 100).toFixed(1), p: +(per.p * g / 100).toFixed(1), c: +(per.c * g / 100).toFixed(1), f: +(per.f * g / 100).toFixed(1) } };
const manual = (id, name, kcal, p = 0, c = 0, f = 0) => ({ id, name, grams: null, kcal, p, c, f });
const dayObj = (date, meals = {}, extra = {}) => ({ kind: 'day', date, meals: { ...emptyMeals(), ...meals }, water: 0, weight: null, ...extra });
const profD = (extra = {}) => ({ ...goodProfile(), sex: 'm', age: 30, height: 178, weight: 80, activity: 1.55, goal: 'manter', auto: true, ...extra });
const goDieta = async p => { await p.click('.tab[data-tab=dieta]'); await p.waitForTimeout(250) };
const days = async p => { const l = await local(p); return (l && l.days) || {} };
const lastItems = async (p, date, meal) => ((await days(p))[date] || { meals: {} }).meals[meal] || [];

const TESTS = {
  // ---------------- funções puras ----------------
  async F1() { // metas: Mifflin-St Jeor e fator de atividade contra valores de referência
    const { calcGoals } = load(['calcGoals', 'GOALS'], {});
    const A = calcGoals({ sex: 'm', age: 30, height: 178, activity: 1.55, goal: 'manter' }, 80), Bf = calcGoals({ sex: 'f', age: 25, height: 165, activity: 1.375, goal: 'perder' }, 60), C = calcGoals({ sex: 'm', age: 22, height: 180, activity: 1.725, goal: 'ganhar' }, 75);
    // referência feita à mão: M 30a 178cm 80kg: TMB 1767,5; x1,55 = 2739,6 -> 2740. F 25a 165cm 60kg: TMB 1345,25; x1,375 = 1849,7; -500 -> 1350. M 22a 180cm 75kg: TMB 1775 (750+1125-110+5=1770)
    const refC = Math.round((1770 * 1.725 + 300) / 10) * 10;
    const ok = A.kcal === 2740 && A.bmr === 1768 && Bf.kcal === 1350 && C.kcal === refC && A.water === 2800;
    report('F1', 'metas: Mifflin-St Jeor, atividade, objetivo e água batem com a conta feita à mão', ok, `A=${A.kcal}/${A.bmr} (2740/1768) B=${Bf.kcal} (1350) C=${C.kcal} (${refC}) água=${A.water}`) },
  async F1b() { // macros fecham com as calorias
    const { calcGoals } = load(['calcGoals', 'GOALS'], {});
    const L = [[{ sex: 'm', age: 30, height: 178, activity: 1.55, goal: 'manter' }, 80], [{ sex: 'f', age: 25, height: 165, activity: 1.375, goal: 'perder' }, 60], [{ sex: 'm', age: 22, height: 180, activity: 1.725, goal: 'ganhar' }, 75]];
    const bad = L.map(([p, w]) => { const g = calcGoals(p, w); return Math.abs(4 * g.p + 4 * g.c + 9 * g.f - g.kcal) }).filter(d => d > 10);
    report('F1b', 'proteína, carbo e gordura somam as calorias da meta (±10 kcal)', !bad.length, `desvios acima de 10 kcal: ${JSON.stringify(bad)}`) },
  async F1c() { // piso: meta automática não pode ficar abaixo de 1.200 kcal
    const { calcGoals } = load(['calcGoals', 'GOALS'], {});
    const g = calcGoals({ sex: 'f', age: 30, height: 155, activity: 1.2, goal: 'perder' }, 50), g2 = calcGoals({ sex: 'f', age: 60, height: 150, activity: 1.2, goal: 'perder' }, 45);
    report('F1c', 'meta automática nunca abaixo de 1.200 kcal (mulher de 50 kg, sedentária, perder gordura)', g.kcal >= 1200 && g2.kcal >= 1200, `kcal=${g.kcal} e ${g2.kcal}; carbo=${g.c} g`) },
  async F1d() { // entrada absurda não vira meta
    const { calcGoals } = load(['calcGoals', 'GOALS'], {});
    const bad = [[{ sex: 'm', age: 250, height: 178, activity: 1.55, goal: 'manter' }, 80], [{ sex: 'm', age: 30, height: 17, activity: 1.55, goal: 'manter' }, 80], [{ sex: 'm', age: 30, height: 178, activity: 1.55, goal: 'manter' }, 8000], [{ sex: 'm', age: 3, height: 178, activity: 1.55, goal: 'manter' }, 80]].map(([p, w]) => calcGoals(p, w));
    report('F1d', 'idade 250, altura 17 cm, peso 8.000 kg e idade 3 não geram meta', bad.every(x => x === null), `resultados=${JSON.stringify(bad.map(x => x && x.kcal))}`) },
  async F2() { // tabela de alimentos: calorias fecham com 4P+4C+9G (Atwater) e porções fazem sentido
    const out = []; for (const { name: n, kcal: k, p, c, f, pg } of FOODS) { const a = 4 * p + 4 * c + 9 * f; if (Math.abs(a - k) > 25 && Math.abs(a - k) / Math.max(k, 1) > .2 && !/cerveja/i.test(n)) out.push(n + ' ' + k + '≠' + Math.round(a)); if (!(pg > 0) && !/creatina/i.test(n)) out.push(n + ' sem porção') }
    report('F2', `tabela de ${FOODS.length} alimentos: kcal fecha com os macros (exceto álcool)`, !out.length, out.length ? out.join('; ') : 'nenhum desvio acima de 20% e 25 kcal') },
  async F2b() { // nada de dose de suplemento na lista de alimentos
    const sup = FOODS.map(o => o.name).filter(n => /creatina|cafe[ií]na|vitamina|[oô]mega|bcaa|pr[eé]-treino/i.test(n));
    report('F2b', 'a lista de alimentos não traz suplemento com "dose" (creatina 3 g = recomendação de dose)', !sup.length, `encontrado: ${JSON.stringify(sup)}`) },
  async F3() { // porção versus grama e arredondamento
    const { fromFood } = load(['fromFood', 'scaleItem'], {}, { newId: () => 'x' });
    const f = FOODS.find(o => o.name === 'Arroz branco cozido'), a = fromFood(f, 150), b = fromFood(f, 0.1), c = fromFood(f, 1000);
    let tot = 0, tp = 0; for (let i = 0; i < 40; i++) { const it = fromFood(FOODS.find(o => o.name === 'Banana prata'), 33); tot += it.kcal; tp += it.p } const exact = 40 * 98 * 0.33, exactP = 40 * 1.3 * .33;
    const ok = a.kcal === 192 && a.p === 3.8 && a.c === 42.2 && b.kcal === 0.1 && c.kcal === 1280 && Math.abs(tot - exact) / exact < .01 && Math.abs(tp - exactP) / 40 <= .05; // cada item arredonda a 0,1 g: erro de até 0,05 g por item
    report('F3', 'gramas: 150 g de arroz = 192 kcal; 40 registros de 33 g de banana: desvio de macros ≤ 0,05 g por item', ok, `150g=${a.kcal}/${a.p}/${a.c}; 0,1g=${b.kcal}; 1kg=${c.kcal}; 40x banana=${tot.toFixed(1)} (exato ${exact.toFixed(1)}); prot ${tp.toFixed(1)} (${exactP.toFixed(1)})`) },
  async F4() { // soma do dia com dado fora do formato
    const S = { days: { '2026-12-01': { meals: { cafe: [{ kcal: '120,5', p: '2', c: 'x', f: null }, { kcal: 80.25, p: 1, c: 2, f: 3 }], almoco: undefined } }, '2026-12-02': { meals: null }, '2026-12-03': {} } };
    const { dayTotals } = load(['dayTotals'], S);
    const t = dayTotals('2026-12-01'), e1 = dayTotals('2026-12-02'), e2 = dayTotals('2026-12-03'), e3 = dayTotals('2026-12-09');
    report('F4', 'soma do dia: vírgula decimal, texto, nulo, dia sem refeições, dia que não existe', t.kcal === 200.75 && t.p === 3 && t.c === 2 && t.f === 3 && t.n === 2 && e1.kcal === 0 && e2.kcal === 0 && e3.kcal === 0, JSON.stringify(t)) },
  async F5() { // plano da IA: o ajuste de calorias não pode deixar grama e kcal incoerentes
    const { fitKcal, aiToItems } = load(['fitKcal', 'aiToItems', 'aiArr', 'scaleItem'], {}, { newId: () => 'x' });
    const mk = L => aiToItems({ itens: L.map(([n, g, k, p, c, f]) => ({ nome: n, gramas: g, kcal: k, proteina: p, carbo: c, gordura: f })) });
    const sets = [[['Ovo cozido', 100, 146, 13.3, .6, 9.5], ['Pão francês', 50, 150, 4, 29, 1.5], ['Banana', 70, 69, .9, 18, .1]], [['Arroz', 130, 166, 3.2, 36.5, .3], ['Frango', 120, 191, 38, 0, 3], ['Brócolis', 60, 20, 1.6, 4, .2]], [['Whey', 30, 120, 24, 3, 1.5], ['Aveia', 30, 118, 4, 20, 2.5], ['Leite', 200, 90, 6, 9, 3.6]]];
    let worst = 0, off = 0; for (const s of sets) for (const tgt of [350, 520, 700]) { const L = mk(s); fitKcal(L, tgt); for (const it of L) if (it.per && it.grams) worst = Math.max(worst, Math.abs(it.kcal - it.per.kcal * it.grams / 100) / Math.max(it.kcal, 1)); const tot = L.reduce((a, x) => a + x.kcal, 0); off = Math.max(off, Math.abs(tot - tgt) / tgt) }
    report('F5', 'plano ajustado: kcal de cada item bate com gramas × valor por 100 g (≤ 2%) e a refeição fica a ≤ 5% do alvo', worst <= .02 && off <= .05, `pior item=${(worst * 100).toFixed(1)}% | pior refeição vs alvo=${(off * 100).toFixed(1)}%`) },
  async F6() { // IA com valor negativo ou absurdo
    const { aiToItems } = load(['aiToItems', 'aiArr'], {}, { newId: () => 'x' });
    const L = aiToItems({ itens: [{ nome: 'A', gramas: -50, kcal: -100, proteina: -3, carbo: 5, gordura: 1 }, { nome: 'B', gramas: 100, kcal: 'abc', proteina: null }] });
    report('F6', 'IA com kcal ou macros negativos não registra valor negativo', L.every(x => x.kcal >= 0 && x.p >= 0 && x.c >= 0 && x.f >= 0), JSON.stringify(L.map(x => [x.kcal, x.p, x.c, x.f]))) },

  // ---------------- cenários no navegador ----------------
  async E1(br) { // adicionar alimento pela busca: 150 g
    const cloud = mkCloud(); cloud.put('profile', profD()); const p = await device(br, cloud); const t = await dayOf(p);
    await act(p, 'addFood', { date: t, meal: 'almoco' }); await p.waitForSelector('#q'); await p.fill('#q', 'arroz branco'); await p.click('[data-k="Arroz branco cozido"]'); await p.waitForSelector('#pg');
    await p.fill('#pg', '150'); await p.click('[data-s=addPicked]'); await until(async () => (await lastItems(p, t, 'almoco')).length === 1, 4000); const it = (await lastItems(p, t, 'almoco'))[0] || {};
    report('E1', 'busca + 150 g de arroz grava 192 kcal no almoço', it.kcal === 192 && it.grams === 150, `item=${JSON.stringify({ n: it.name, g: it.grams, k: it.kcal, p: it.p })}`); await p.context().close() },
  async E2(br) { // botão da porção
    const cloud = mkCloud(); cloud.put('profile', profD()); const p = await device(br, cloud); const t = await dayOf(p);
    await act(p, 'addFood', { date: t, meal: 'cafe' }); await p.waitForSelector('#q'); await p.fill('#q', 'pao frances'); await p.click('[data-k="Pão francês"]'); await p.waitForSelector('#pg');
    const g0 = await p.inputValue('#pg'); await p.click('[data-pg="100"]'); await p.waitForTimeout(150); const g1 = await p.inputValue('#pg'); await p.click('[data-s=addPicked]'); await until(async () => (await lastItems(p, t, 'cafe')).length === 1, 4000); const it = (await lastItems(p, t, 'cafe'))[0] || {};
    report('E2', 'porção padrão do pão francês = 50 g (150 kcal); chip "100 g" troca para 300 kcal', g0 === '50' && g1 === '100' && it.kcal === 300, `padrão=${g0} g, depois=${g1} g, gravado=${it.kcal} kcal`); await p.context().close() },
  async E3(br) { // repetir ontem
    const cloud = mkCloud(), y = ds(1); cloud.put('profile', profD()); cloud.put('d-' + y, dayObj(y, { cafe: [rice('y1', 100), manual('y2', 'Ovo', 70, 6, 0.5, 5)], jantar: [manual('y3', 'Sopa', 200, 8, 20, 6)] }));
    const p = await device(br, cloud); const t = await dayOf(p); await goDieta(p);
    const has = await p.$('[data-act=copyMeal][data-meal=cafe]'); const noLanche = await p.$('[data-act=copyMeal][data-meal=lanche]');
    await p.click('[data-act=copyMeal][data-meal=cafe]'); await until(async () => (await lastItems(p, t, 'cafe')).length === 2, 4000); const L = await lastItems(p, t, 'cafe'), Y = (await days(p))[y].meals.cafe;
    const idsNew = L.every(a => !Y.some(b => b.id === a.id)), again = await p.$('[data-act=copyMeal][data-meal=cafe]');
    report('E3', 'repetir o café de ontem: 2 itens copiados com ids novos, mesmas calorias, botão some; sem botão onde ontem não tem nada', !!has && !noLanche && L.length === 2 && idsNew && L.reduce((a, x) => a + x.kcal, 0) === 198 && !again, `copiados=${L.length} kcal=${L.reduce((a, x) => a + x.kcal, 0)} idsNovos=${idsNew}`); await p.context().close() },
  async E4(br) { // editar gramas, mover de refeição e apagar
    const cloud = mkCloud(), t0 = ds(0); cloud.put('profile', profD()); cloud.put('d-' + t0, dayObj(t0, { almoco: [rice('e1', 100), manual('e2', 'Ovo', 70, 6, .5, 5)] }));
    const p = await device(br, cloud); const t = await dayOf(p);
    await act(p, 'editFood', { date: t, meal: 'almoco', id: 'e1' }); await p.waitForSelector('#eG'); await p.fill('#eG', '200'); await p.selectOption('#eM', 'jantar'); await p.click('[data-s=save]');
    await until(async () => (await lastItems(p, t, 'jantar')).length === 1, 4000); const j = (await lastItems(p, t, 'jantar'))[0] || {}, a = await lastItems(p, t, 'almoco');
    await act(p, 'editFood', { date: t, meal: 'almoco', id: 'e2' }); await p.waitForSelector('[data-s=del]'); await p.click('[data-s=del]'); await until(async () => (await lastItems(p, t, 'almoco')).length === 0, 4000);
    const j2 = await lastItems(p, t, 'jantar');
    report('E4', 'editar: 200 g = 256 kcal e muda para o jantar; apagar um item não mexe nos outros', j.kcal === 256 && j.grams === 200 && a.length === 1 && j2.length === 1, `jantar=${j.kcal} kcal/${j.grams} g, almoço antes de apagar=${a.length}, jantar depois=${j2.length}`); await p.context().close() },
  async E5(br) { // anel do Hoje x treino (o CLAUDE.md dizia "descontando as calorias do treino")
    const mk = async withSess => { const cloud = mkCloud(), t0 = ds(0); cloud.put('profile', profD()); cloud.put('d-' + t0, dayObj(t0, { almoco: [manual('r1', 'Marmita', 500, 30, 50, 15)] }));
      if (withSess) cloud.put('s1', { kind: 'session', id: 's1', date: t0, ts: Date.now() - 3600e3, end: Date.now() - 600e3, name: 'Treino A', kcal: 300, exercises: [{ name: 'Supino reto (barra)', group: 'Peito', type: 'w', sets: [{ kg: 60, reps: 10, done: true }] }] });
      const p = await device(br, cloud); const r = await p.evaluate(() => ({ ring: document.querySelector('.khero .ring-c .num').innerText, burn: (document.querySelector('.khero').innerText.match(/🔥\s*([\d.]+)/) || [])[1] || '' })); await p.context().close(); return r };
    const a = await mk(false), b = await mk(true);
    report('E5', 'anel do Hoje: "kcal restam" NÃO muda com o treino (mostra as gastas à parte). Meta já tem o fator de atividade, somar de novo contaria em dobro', a.ring === b.ring && a.ring === '2.240' && b.burn !== '', `sem treino=${a.ring}, com treino de 300 kcal=${b.ring}, kcal gastas mostradas=${b.burn}`) },
  async E6(br) { // troca de dia com o app aberto (meia-noite)
    const cloud = mkCloud(); cloud.put('profile', profD()); const p = await device(br, cloud); await goDieta(p);
    const lbl0 = await p.evaluate(() => document.querySelector('.daysw b').innerText);
    await p.clock.setFixedTime(Date.now() + 9 * 3600e3 + 14 * 3600e3); // 23 h depois: já é outro dia
    await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')) }); await p.waitForTimeout(500);
    await p.click('.tab[data-tab=hoje]'); await p.click('.tab[data-tab=dieta]'); await p.waitForTimeout(300); const lbl1 = await p.evaluate(() => document.querySelector('.daysw b').innerText);
    report('E6', 'app aberto de um dia para o outro: a aba Dieta passa a ser "Hoje" (e não fica em "Ontem")', lbl0 === 'Hoje' && lbl1 === 'Hoje', `antes="${lbl0}" depois da virada="${lbl1}"`); await p.context().close() },
  async E7(br) { // plano da IA: "adicionar o plano inteiro" duas vezes
    const it = { id: 'p1', name: 'Ovo cozido', grams: 100, kcal: 146, p: 13, c: 1, f: 10, per: { kcal: 146, p: 13, c: 1, f: 10 } }, it2 = { id: 'p2', name: 'Arroz branco cozido', grams: 150, kcal: 192, p: 4, c: 42, f: 0.3, per: { kcal: 128, p: 2.5, c: 28.1, f: 0.2 } };
    const cloud = mkCloud(); cloud.put('profile', profD({ plan: { refeicoes: [{ meal: 'cafe', options: [[it]], items: [it], sel: 0 }, { meal: 'almoco', options: [[it2]], items: [it2], sel: 0 }], dica: 'x', created: 1 } }));
    const p = await device(br, cloud); const t = await dayOf(p);
    const total = async () => { const d = (await days(p))[t]; return d ? Object.values(d.meals).flat().length : 0 };
    await act(p, 'viewPlan'); await p.waitForSelector('[data-s=all]'); await p.click('[data-s=all]'); await until(async () => (await total()) === 2, 4000);
    await act(p, 'viewPlan'); await p.waitForSelector('[data-s=all]'); await p.click('[data-s=all]'); await p.waitForTimeout(800); const n2 = await total();
    const pend = await p.evaluate(() => !!document.querySelector('[data-s=yes]')); if (pend) { await p.click('[data-s=yes]'); await p.waitForTimeout(500) } const n3 = await total();
    report('E7', 'plano inteiro duas vezes: a segunda pergunta antes de duplicar (e duplica só se a pessoa confirmar)', n2 === 2 && pend && n3 === 4, `após 2º toque=${n2} itens, pergunta=${pend}, após confirmar=${n3}`); await p.context().close() },
  async E8(br) { // código de barras (Open Food Facts falso)
    const cloud = mkCloud(); cloud.put('profile', profD()); const p = await device(br, cloud); const t = await dayOf(p);
    const prods = { '7891000100103': { product_name_pt: 'Leite em pó', brands: 'Marca X', nutriments: { 'energy-kcal_100g': 500, proteins_100g: 26, carbohydrates_100g: 38, fat_100g: 27 }, serving_quantity: 26 }, '7891000100110': { product_name: 'Biscoito kJ', nutriments: { energy_100g: 1046, proteins_100g: 6, carbohydrates_100g: 70, fat_100g: 10 } }, '7891000100127': { product_name: 'Produto quebrado', nutriments: { 'energy-kcal_100g': 'abc', proteins_100g: 1 } }, '7891000100134': { product_name: 'Produto absurdo', nutriments: { 'energy-kcal_100g': 3200, proteins_100g: 1 } } };
    await p.route('https://world.openfoodfacts.org/**', rt => { const code = decodeURIComponent(rt.request().url().match(/product\/([^.]+)\.json/)[1]); const pr = prods[code]; rt.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(pr ? { status: 1, product: pr } : { status: 0 }) }) });
    const look = async code => { await act(p, 'addFood', { date: t, meal: 'lanche' }); await p.waitForSelector('[data-bc]'); await p.click('[data-bc]'); await p.waitForSelector('#bcIn'); await p.fill('#bcIn', code); await p.click('[data-s=go]'); await p.waitForTimeout(700); return p.evaluate(() => ({ msg: document.querySelector('#bcMsg') && document.querySelector('#bcMsg').innerText, t: document.querySelector('#bcT') && document.querySelector('#bcT').innerText, g: document.querySelector('#bcG') && document.querySelector('#bcG').value, box: (document.querySelector('#bcRes') || {}).innerText || '' })) };
    const r1 = await look('7891000100103'); await p.fill('#bcG', '52'); await p.click('#bcRes [data-s=add]'); await until(async () => (await lastItems(p, t, 'lanche')).length === 1, 4000); const it = (await lastItems(p, t, 'lanche'))[0] || {}, cf = ((await local(p)).profile.customFoods || [])[0] || {};
    report('E8a', 'código de barras: porção da embalagem (26 g) já vem preenchida; 52 g = 260 kcal gravados', r1.g === '26' && it.kcal === 260 && it.grams === 52, `porção=${r1.g} g, gravado=${it.kcal} kcal/${it.grams} g`);
    report('E8b', 'ao salvar em "Meus alimentos" guarda também a porção da embalagem (não volta a 100 g)', cf.pg === 26, `customFoods[0]=${JSON.stringify(cf)}`);
    const r2 = await look('7891000100110'); report('E8c', 'só kJ na base: 1.046 kJ por 100 g viram 250 kcal', /250 kcal/.test(r2.box + r2.t), `texto="${(r2.t || r2.box).replace(/\n/g, ' ')}"`);
    await p.click('[data-close]').catch(() => {}); await p.keyboard.press('Escape'); await p.evaluate(() => document.querySelectorAll('#sheets .sheet').forEach(s => s.remove()));
    const r3 = await look('7891000100127'); report('E8d', 'kcal ilegível ("abc") na base: avisa em vez de mostrar NaN', !/NaN/.test(r3.box + r3.t) && !/NaN/.test(r3.msg), `msg="${r3.msg}" box="${(r3.box || '').replace(/\n/g, ' ').slice(0, 80)}"`);
    await p.evaluate(() => document.querySelectorAll('#sheets .sheet').forEach(s => s.remove()));
    const r4 = await look('7891000100134'); report('E8e', '3.200 kcal por 100 g (impossível: gordura pura tem 900) não é aceito sem aviso', !/3\.?200/.test(r4.box + r4.t), `msg="${r4.msg}" box="${(r4.box || '').replace(/\n/g, ' ').slice(0, 100)}"`); await p.context().close() },
  async E9(br) { // busca por palavras fora de ordem
    const cloud = mkCloud(); cloud.put('profile', profD()); const p = await device(br, cloud); const t = await dayOf(p);
    await act(p, 'addFood', { date: t, meal: 'almoco' }); await p.waitForSelector('#q'); const res = async q => { await p.fill('#q', q); await p.waitForTimeout(150); return p.evaluate(() => [...document.querySelectorAll('#res [data-k]')].map(x => x.dataset.k)) };
    const a = await res('frango peito'), b = await res('PEITO de frango'), c = await res('peito');
    report('E9', 'busca "frango peito" acha "Peito de frango grelhado" (palavras em qualquer ordem, sem acento nem maiúscula)', a.includes('Peito de frango grelhado') && b.includes('Peito de frango grelhado') && c.length > 0, `"frango peito"=${a.length} resultado(s), "PEITO de frango"=${b.length}`); await p.context().close() },
  async E10(br) { // entrada manual com valor negativo
    const cloud = mkCloud(); cloud.put('profile', profD()); const p = await device(br, cloud); const t = await dayOf(p);
    await act(p, 'addFood', { date: t, meal: 'cafe' }); await p.click('[data-m=manual]'); await p.fill('#mName', 'Teste'); await p.fill('#mK', '-300'); await p.fill('#mP', '-5'); await p.click('[data-s=manual]'); await until(async () => (await lastItems(p, t, 'cafe')).length === 1, 4000); const it = (await lastItems(p, t, 'cafe'))[0] || {};
    report('E10', 'alimento manual com kcal "-300" não grava valor negativo', it.kcal >= 0 && it.p >= 0, `kcal=${it.kcal} prot=${it.p}`); await p.context().close() },
  async E11(br) { // suplementos: Tomei entra na dieta, desmarcar tira, sem duplicar
    const cloud = mkCloud(); cloud.put('profile', profD({ supps: [{ id: 'sp1', name: 'Whey protein', dose: '1 scoop', times: ['08:00'], kcal: 120, p: 24, c: 3, f: 1.5, remind: true }, { id: 'sp2', name: 'Creatina', dose: '', times: [], kcal: 0, p: 0, c: 0, f: 0, remind: false }] }));
    const p = await device(br, cloud); const t = await dayOf(p); const items = async () => Object.values((((await days(p))[t]) || { meals: {} }).meals).flat();
    await act(p, 'suppTk', { id: 'sp1' }); await act(p, 'suppTk', { id: 'sp2' }); await p.waitForTimeout(900); const a = await items(); const d1 = (await days(p))[t];
    await act(p, 'suppTk', { id: 'sp1' }); await p.waitForTimeout(900); const b = await items(); const d2 = (await days(p))[t];
    report('E11', 'Tomei põe o whey (120 kcal) na dieta uma vez; creatina sem calorias não cria item; desmarcar tira', a.length === 1 && a[0].kcal === 120 && !!d1.supp.sp1 && !!d1.supp.sp2 && b.length === 0 && !d2.supp.sp1, `itens ao marcar=${a.length} (${a[0] && a[0].kcal} kcal), depois de desmarcar=${b.length}`); await p.context().close() },
  async E12(br) { // água
    const cloud = mkCloud(); cloud.put('profile', profD()); const p = await device(br, cloud); const t = await dayOf(p);
    for (const ml of [250, 250, 500, -250, -2000, 250]) await act(p, 'water', { date: t, ml }); await p.waitForTimeout(1800); const d = (await days(p))[t] || {};
    report('E12', 'água: +250 +250 +500 −250 −2000 +250 termina em 250 ml (nunca negativa) e fica salva', d.water === 250, `água=${d.water}`); await p.context().close() },
  async E13(br) { // dia sem refeições / dia com formato antigo não derruba a tela
    const cloud = mkCloud(), t0 = ds(0), y = ds(1); cloud.put('profile', profD()); cloud.put('d-' + t0, { kind: 'day', date: t0, water: 500 }); cloud.put('d-' + y, { kind: 'day', date: y, meals: null });
    const p = await device(br, cloud); await goDieta(p); const txt = await p.evaluate(() => document.getElementById('view').innerText); await p.click('[data-act=dietDay][data-n="-1"]'); await p.waitForTimeout(300); const txt2 = await p.evaluate(() => document.getElementById('view').innerText);
    report('E13', 'dia sem "meals" (hoje) e com "meals: null" (ontem) abrem a aba Dieta sem erro', /dieta/i.test(txt) && /dieta/i.test(txt2) && !p.errors.length, `erros=${JSON.stringify(p.errors)}`); await p.context().close() },
  async E14(br) { // fuso: perto da meia-noite o dia registrado é o dia LOCAL (Brasil, UTC-3)
    const ctx = await br.newContext({ timezoneId: 'America/Sao_Paulo' }); const pg = await ctx.newPage(); await pg.goto('about:blank');
    const out = await pg.evaluate(() => { const fake = new Date('2026-12-04T01:30:00Z'), z = n => String(n).padStart(2, '0'); return { local: fake.getFullYear() + '-' + z(fake.getMonth() + 1) + '-' + z(fake.getDate()), iso: fake.toISOString().slice(0, 10) } }); await ctx.close();
    const bad = (HTML.match(/toISOString\(\)\.slice\(0,\s*10\)/g) || []).length;
    report('E14', 'datas do app usam o relógio local: 22:30 de 03/12 em Brasília é dia 03 (o ISO daria 04); nenhum toISOString().slice(0,10) no build', out.local === '2026-12-03' && out.iso === '2026-12-04' && bad === 0, `local=${out.local} iso=${out.iso} usos de ISO como data=${bad}`) },
  async E15(br) { // item que sumiu enquanto a tela de editar estava aberta: salvar não pode apagar o vizinho
    const cloud = mkCloud(), t0 = ds(0); cloud.put('profile', profD()); cloud.put('d-' + t0, dayObj(t0, { almoco: [rice('e1', 100), manual('e2', 'Ovo', 70, 6, .5, 5)] }));
    const p = await device(br, cloud); const t = await dayOf(p);
    await act(p, 'editFood', { date: t, meal: 'almoco', id: 'e1' }); await act(p, 'editFood', { date: t, meal: 'almoco', id: 'e1' }); await p.waitForTimeout(300);
    await p.evaluate(() => { const L = document.querySelectorAll('#sheets [data-s=del]'); L[L.length - 1].click() }); await p.waitForTimeout(500); // apaga pela 2ª tela
    await p.evaluate(() => document.querySelector('#sheets [data-s=save]').click()); await p.waitForTimeout(1200); // salva pela 1ª (o item já não existe)
    const L = await lastItems(p, t, 'almoco'), all = Object.values((await days(p))[t].meals).flat();
    report('E15', 'salvar a edição de um item que já foi apagado não apaga outro item (antes: splice(-1) levava o último)', L.some(x => x.id === 'e2') && all.length === 1, `almoço=${JSON.stringify(L.map(x => x.id))} total=${all.length}`); await p.context().close() },
};

(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  const t0 = Date.now(); const only = (process.env.ONLY || '').split(',').filter(Boolean);
  const ids = Object.keys(TESTS).filter(k => !only.length || only.some(o => k.startsWith(o)));
  const q = [...ids];
  await Promise.all(Array.from({ length: +(process.env.CONC || 4) }, async () => { while (q.length) { const id = q.shift(); try { await TESTS[id](browser) } catch (e) { report(id, 'erro do teste', false, String(e).slice(0, 220)) } } }));
  await browser.close(); srv.close();
  results.sort((a, b) => a.id.localeCompare(b.id));
  const bad = results.filter(r => !r.ok).length;
  console.log(`\n${results.length} casos | ${results.filter(r => r.ok).length} passaram | ${bad} quebraram | ${((Date.now() - t0) / 1000).toFixed(1)} s (${ANDROID ? 'android' : 'web'})`);
  process.exit(bad ? 1 : 0);
})();
