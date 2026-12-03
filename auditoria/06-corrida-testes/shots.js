// Imagens para o Higo conferir: novidades 2.5.17, pergunta antes de começar com atividade pendente, detalhe da corrida.
// Uso: NODE_PATH=... NEWSV=2.5.16 node shots.js <pasta com index.html do build Android>
const { chromium } = require('playwright-core'); const { dev, FULL, B } = require('./corrida.js');
(async () => {
  await new Promise(r => B.srv.listen(0, r));
  const br = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  let p = await dev(br, {}); await p.waitForSelector('#tour', { timeout: 6000 }).catch(() => {}); await p.click('#tour [data-t=next]').catch(() => {}); await p.waitForTimeout(700); await p.screenshot({ path: 'depois_novidades.png' }); await p.context().close();
  p = await dev(br, { runRecovered: `()=>${JSON.stringify(FULL())}` }); await p.evaluate(() => document.querySelectorAll('.sheet').forEach(x => x.remove()));
  await p.evaluate(() => { const b = document.createElement('button'); b.dataset.act = 'runStart'; b.dataset.type = 'run'; document.body.appendChild(b); b.click() }); await p.waitForTimeout(900); await p.screenshot({ path: 'depois_pendente.png' });
  await p.evaluate(() => { const b = [...document.querySelectorAll('.sheet [data-s=yes]')].pop(); b && b.click() }); await p.waitForTimeout(1200); await p.screenshot({ path: 'depois_detalhe.png', fullPage: false }); await p.context().close();
  await br.close(); B.srv.close(); process.exit(0);
})();
