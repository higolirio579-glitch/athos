// Imagens para o Higo ver antes de qualquer APK. Uso: node shots.js <pasta web/>
const { chromium } = require('playwright-core'); const base = require('../04-treino-testes/base.js'); const { srv, mkCloud, device, act, goodProfile, UID } = base;
const iso = m => new Date(Date.now() - m * 60000).toISOString();
const post = (i) => ({ id: 'p' + i, user_id: 'u1', kind: 'run', title: 'Corrida ' + i, visibility: 'public', photo_url: null, route: [[-23.5, -46.6], [-23.5005, -46.601], [-23.502, -46.6025], [-23.503, -46.604]], stats: { dist: 5000 + i * 100, moving: 1500, ex: [], prs: [] }, created_at: iso(i * 30) });
(async () => { await new Promise(r => srv.listen(0, '127.0.0.1', r)); const br = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const cloud = mkCloud(); cloud.put('profile', goodProfile());
  cloud.tables = { profiles: [{ id: 'u1', name: 'Ana', xp: 400, public_id: '1000001' }, { id: UID, name: 'Higo', xp: 1, public_id: '1234567' }], posts: Array.from({ length: 21 }, (_, i) => post(i + 1)), blocks: [{ blocker: UID, blocked: 'u1', created_at: iso(5) }], likes: [], comments: [] };
  const p = await device(br, cloud); await p.evaluate(() => { location.hash = 'social' }); await p.waitForTimeout(1500);
  await p.evaluate(() => { const b = document.querySelector('[data-act=socMore]'); b && b.scrollIntoView({ block: 'center' }) }); await p.waitForTimeout(400); await p.screenshot({ path: 'saidas/depois_ver_mais.png' });
  await act(p, 'socSub', { k: 'eu' }); await p.waitForTimeout(500); await p.evaluate(() => { const b = document.querySelector('[data-act=socBlocked]'); b && b.scrollIntoView({ block: 'center' }) }); await p.waitForTimeout(300); await p.screenshot({ path: 'saidas/depois_eu_bloqueados_botao.png' });
  await act(p, 'socBlocked'); await p.waitForTimeout(700); await p.screenshot({ path: 'saidas/depois_pessoas_bloqueadas.png' });
  await br.close(); srv.close(); process.exit(0) })();
