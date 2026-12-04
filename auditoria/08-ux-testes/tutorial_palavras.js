// conta passos e palavras do tutorial de primeira vez. node tutorial_palavras.js <web/ ou assets> [android]
const B = require('../04-treino-testes/base.js'); const { chromium } = require('playwright-core');
(async () => {
  await new Promise(r => B.srv.listen(0, r));
  const br = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  const cloud = B.mkCloud(); cloud.put('profile', B.goodProfile());
  const p = await B.device(br, cloud, {});
  await p.click('#gear'); await p.waitForTimeout(300); await p.click('#sheets [data-act=cfgTour]'); await p.waitForTimeout(400);
  const w = [];
  for (let i = 0; i < 30; i++) {
    const n = await p.evaluate(() => { const t = document.querySelector('#tour'); if (!t) return -1; const c = t.querySelector('.tc').cloneNode(true); c.querySelectorAll('.tb,.th').forEach(x => x.remove()); return c.innerText.split(/\s+/).filter(Boolean).length });
    if (n < 0) break; w.push(n);
    const nx = await p.$('#tour [data-t=next]'); if (!nx) break; const last = await p.evaluate(() => /Configurar metas|Entendi/.test(document.querySelector('#tour .next').textContent)); await nx.click(); await p.waitForTimeout(150); if (last) break;
  }
  const tot = w.reduce((a, b) => a + b, 0);
  console.log(`passos=${w.length} palavras=${tot} (≈${Math.round(tot / 200 * 60)} s de leitura a 200 palavras/min) por passo=${JSON.stringify(w)}`);
  await br.close(); B.srv.close();
})();
