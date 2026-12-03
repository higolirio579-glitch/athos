// A1: derruba o processo de renderização do WebView no meio de uma corrida. O app e a gravação devem continuar.
const L = require('./lib');
(async () => {
  let { ctx, page, pid } = await L.connect();
  console.log('runStart', await page.evaluate(() => Android.runStart('run', false)));
  let lat = -23.56, lon = -46.64; const gps = setInterval(() => { lat += 2.7e-5; L.gpsFix(lat, lon, 760, 3.0) }, 1000);
  await L.wait(20000);
  L.sh('logcat', '-c');
  const cdp = await ctx.newCDPSession(page); cdp.send('Page.crash').catch(() => {});
  await L.wait(12000);
  const pid2 = L.sh('shell', 'pidof', 'br.higo.ficha');
  const svc = L.sh('shell', 'dumpsys', 'activity', 'services', 'br.higo.ficha').split('\n').some(l => /ServiceRecord.*RunService/.test(l));
  console.log('pid antes', pid, '| depois', pid2, '| RunService vivo', svc);
  console.log(L.sh('logcat', '-d', '-t', '300').split('\n').filter(l => /Render process|render process|FATAL|has died|onRenderProcessGone/i.test(l)).slice(0, 6).join('\n'));
  if (pid2 && !pid2.startsWith('ERR')) {
    await L.wait(3000); const c2 = await L.connect();
    const st = await c2.page.evaluate(() => ({ active: Android.runActive(), tela: !!document.querySelector('#run:not([hidden])'), st: JSON.parse(Android.runState(0)) }));
    console.log('depois da recriação:', JSON.stringify({ runActive: st.active, telaDaCorridaAberta: st.tela, dist: Math.round(st.st.dist), moving: Math.round(st.st.moving) }));
    await c2.page.evaluate(() => Android.runStop());
  }
  clearInterval(gps); process.exit(0);
})().catch(e => { console.error(e); process.exit(1) });
