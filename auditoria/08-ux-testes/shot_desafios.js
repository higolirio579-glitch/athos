// imagem da aba Desafios no tema pedido. node shot_desafios.js <web/> <light|dark> <saida.png>
const B = require('../04-treino-testes/base.js'); const { chromium } = require('playwright-core');
(async () => {
  await new Promise(r => B.srv.listen(0, r));
  const br = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  const cloud = B.mkCloud(); cloud.put('profile', B.goodProfile());
  const p = await B.device(br, cloud, { 'athos.theme': process.argv[3] || 'light' });
  await p.click('[data-tab=social]'); await p.waitForTimeout(500);
  await p.click('[data-act=socSub] >> text=Desafios'); await p.waitForTimeout(800);
  const d = await p.$('details'); if (d) { await d.evaluate(e => e.open = true); }
  await p.waitForTimeout(300);
  await p.screenshot({ path: process.argv[4] || 'saidas/desafios.png' });
  console.log(await p.evaluate(() => { const e = document.querySelector('details'); let o = []; for (let n = e; n && n.tagName !== 'BODY'; n = n.parentElement) { const s = getComputedStyle(n); o.push(n.tagName + '.' + (n.className || '') + ' bg=' + s.backgroundColor + ' img=' + s.backgroundImage.slice(0, 40)) } return o.join('\n') }));
  await br.close(); B.srv.close();
})();
