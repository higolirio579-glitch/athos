// Imagens para o Higo conferir (plano pedindo confirmação, piso de 1.200 no Perfil, novidades 2.5.16).
// Uso: NODE_PATH=... NEWSV=2.5.16 node shots.js <pasta web/>
const { chromium } = require('playwright-core');
const B = require('../04-treino-testes/base.js'); const { srv, mkCloud, device, act, goodProfile, dayOf } = B;
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const br = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const it = { id: 'p1', name: 'Ovo cozido', grams: 100, kcal: 146, p: 13, c: 1, f: 10, per: { kcal: 146, p: 13, c: 1, f: 10 } };
  const mk = extra => { const c = mkCloud(); c.put('profile', { ...goodProfile(), sex: 'f', age: 30, height: 155, weight: 50, activity: 1.2, goal: 'perder', auto: true, ...extra }); return c };
  if (process.env.NEWSV === '2.5.15') { // quem está na 2.5.15 vê o aviso da 2.5.16
    const p = await device(br, mk({}), {}, { settle: 1500 }); await p.waitForSelector('#tour', { timeout: 5000 }).catch(() => {}); await p.click('#tour [data-t=next]').catch(() => {}); await p.waitForTimeout(600); await p.screenshot({ path: 'depois_novidades.png' }); await p.context().close();
  } else {
    let p = await device(br, mk({ plan: { refeicoes: [{ meal: 'cafe', options: [[it]], items: [it], sel: 0 }], dica: 'x', created: 1 } })); await act(p, 'viewPlan'); await p.waitForSelector('[data-s=all]'); await p.click('[data-s=all]'); await p.waitForTimeout(500);
    await act(p, 'viewPlan'); await p.waitForSelector('[data-s=all]'); await p.click('[data-s=all]'); await p.waitForTimeout(600); await p.screenshot({ path: 'depois_plano_confirma.png' }); await p.context().close();
    p = await device(br, mk({})); await act(p, 'profileSheet'); await p.waitForSelector('#pPrev'); await p.waitForTimeout(400); await p.screenshot({ path: 'depois_piso_1200.png' }); await p.context().close();
  }
  await br.close(); srv.close();
})();
