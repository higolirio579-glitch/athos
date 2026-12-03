process.argv[2] = process.env.P + '/web';
const { chromium } = require('playwright-core'); const B = require('./base.js');
(async () => { await new Promise(r => B.srv.listen(0, '127.0.0.1', r));
  const br = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  // 1) novidades 2.5.13 (quem vem da 2.5.12)
  process.env.NEWSV = '2.5.12';
  let cloud = B.mkCloud(); cloud.put('profile', { ...B.goodProfile(), coachStyle: 'tecnico', theme: 'dark' });
  let p = await B.device(br, cloud, {}, { settle: 3500 }); await p.emulateMedia({ colorScheme: 'dark' }); await p.waitForTimeout(800);
  await p.screenshot({ path: 'shot_novidades.png' }); await p.$eval('[data-t=next]', e => e.click()); await p.waitForTimeout(1200); await p.screenshot({ path: 'shot_novidades2.png' }); await p.context().close();
  // 2) Coach: resposta cortada + servidor travado
  cloud = B.mkCloud(); cloud.put('profile', { ...B.goodProfile(), coachStyle: 'tecnico', theme: 'dark', newsV: '2.5.13' });
  p = await B.device(br, cloud, {}, { settle: 1500 }); await p.emulateMedia({ colorScheme: 'dark' });
  let n = 0; await p.context().route(B.SB + '/functions/v1/ai', rt => { if (rt.request().method() === 'OPTIONS') return rt.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
    n++; if (n === 1) return rt.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ text: 'Bora: 3 exercícios, 3 séries de 8 a 12.\n- Supino reto\n- Crucifixo\n<ficha>{"nome":"Peito 30 min","exercicios":[{"nome":"Supino', remaining: 18 }) });
    if (n === 2) return rt.abort('internetdisconnected'); });
  await p.context().route(B.SB + '/rest/v1/rpc/coach_search', rt => rt.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '[]' }));
  await B.act(p, 'coachAsk', { q: 'Monta um treino de peito de 30 min' }); await p.waitForTimeout(1500);
  await B.act(p, 'coachAsk', { q: 'E quanto de creatina eu tomo?' }); await p.waitForTimeout(500);
  const ta = await p.$('#cin'); if (ta) { await ta.fill('E quanto de creatina eu tomo?'); await p.$eval('[data-c=send]', e => e.click()) } await p.waitForTimeout(1500);
  await p.screenshot({ path: 'shot_coach.png' }); await br.close(); B.srv.close() })();
