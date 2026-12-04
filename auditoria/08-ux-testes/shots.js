// Imagens antes/depois para o Higo ver antes de qualquer APK. Uso: node shots.js <pasta web/> <prefixo: antes|depois>
const B = require('../04-treino-testes/base.js'); const { chromium } = require('playwright-core');
const PRE = process.argv[3] || 'depois';
(async () => {
  await new Promise(r => B.srv.listen(0, r));
  const br = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  const cloud = B.mkCloud(); const pr = B.goodProfile(); pr.templates = [{ id: 't1', name: 'Ficha A', exercises: [{ name: 'Supino reto (barra)', group: 'Peito', type: 'w', sets: 3, reps: '8-12' }] }]; cloud.put('profile', pr);
  const p = await B.device(br, cloud, { 'athos.theme': 'light' });
  const S = n => p.screenshot({ path: `saidas/${PRE}_${n}.png` });
  await S('hoje_claro');
  await p.click('[data-tab=social]'); await p.waitForTimeout(500); await p.click('[data-act=socSub] >> text=Desafios'); await p.waitForTimeout(700);
  const d = await p.$('.lvcard details'); if (d) await d.evaluate(e => e.open = true); await p.waitForTimeout(250); await S('desafios_claro');
  await p.click('[data-tab=hoje]'); await p.waitForTimeout(300); await p.click('#gear'); await p.waitForTimeout(400);
  await p.evaluate(() => { const b = document.querySelector('#sheets .sheet-b'); b.scrollTop = b.scrollHeight }); await p.waitForTimeout(300); await S('config_ajuda');
  await p.evaluate(() => document.querySelectorAll('#sheets [data-close]').forEach(x => x.click())); await p.waitForTimeout(300);
  await p.click('#gear'); await p.waitForTimeout(300); await p.click('#sheets [data-act=cfgTour]'); await p.waitForTimeout(400);
  for (let i = 0; i < 4; i++) { await p.click('#tour [data-t=next]'); await p.waitForTimeout(200) } await S('tutorial_passo5');
  await br.close(); B.srv.close();
})();
