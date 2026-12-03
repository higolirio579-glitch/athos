// Imagens para o Higo: relatório da barra fixa (antes e depois) e o aviso de novidades. Uso: node shots.js <build> <prefixo> [novidades]
const { chromium } = require('playwright-core'); const B = require('./base.js'); const { srv, mkCloud, device, act, goodProfile } = B;
const DAY = 864e5, ds = n => { const d = new Date(Date.now() - n * DAY); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') };
const ex = sets => ({ name: 'Barra fixa', group: 'Costas', type: 'bw', sets: sets.map(r => ({ kg: 0, reps: r, rir: null, done: true })) });
const S = (id, n, sets) => ({ kind: 'session', id, date: ds(n), ts: Date.now() - n * DAY - 3600e3, end: Date.now() - n * DAY, name: 'Costas e bíceps', templateId: 't1', exercises: [ex(sets)] });
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const br = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const cloud = mkCloud(); cloud.put('profile', { ...goodProfile(), templates: [{ id: 't1', name: 'Costas e bíceps', exercises: [{ name: 'Barra fixa', group: 'Costas', type: 'bw', sets: 3, reps: '8-12' }] }] });
  cloud.put('s_prev', S('s_prev', 3, [8, 8, 8])); cloud.put('s_now', S('s_now', 0, [8, 10, 12]));
  const p = await device(br, cloud); await act(p, 'sessDetail', { id: 's_now' }); await p.waitForSelector('[data-s=rep]'); await p.click('[data-s=rep]'); await p.waitForTimeout(500);
  await p.screenshot({ path: process.argv[3] + '_relatorio.png' });
  if (process.argv[4]) { const p2 = await device(br, mkCloud(), {}); await p2.waitForSelector('#tour', { timeout: 6000 }); await p2.waitForTimeout(500); const tx = await p2.evaluate(() => document.getElementById('tour').innerText); console.log(tx.slice(0, 300)); await p2.screenshot({ path: process.argv[3] + '_novidades.png' }) }
  await br.close(); srv.close();
})();
