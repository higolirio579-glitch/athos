// Corrida simulada (GPS do emulador a 1 Hz, 3,0 m/s para o norte), tela apagada aos 120 s. Mede tempo e distância. DUR em s.
const L = require('./lib'); const DUR = +(process.env.DUR || 600);
(async () => {
  let { page } = await L.connect();
  let lat = -23.5505, lon = -46.6333; const dLat = 3.0 / 110751.8; // 3,0 m/s na latitude -23,55
  for (let i = 0; i < 5; i++) { await L.gpsFix(lat, lon, 760, 0); await L.wait(1000) } // sinal antes de começar
  console.log('runStart', await page.evaluate(() => Android.runStart('run', false)));
  const t0 = Date.now(); let n = 0, slept = false;
  while (Date.now() - t0 < DUR * 1000) {
    n++; lat += dLat; L.gpsFix(lat, lon, 760, 3.0);
    if (!slept && Date.now() - t0 > 120000) { L.sh('shell', 'input', 'keyevent', 'KEYCODE_SLEEP'); slept = true; console.log('tela apagada') }
    await L.wait(Math.max(0, t0 + n * 1000 - Date.now()));
  }
  const wall = (Date.now() - t0) / 1000;
  L.sh('shell', 'input', 'keyevent', 'KEYCODE_WAKEUP'); await L.wait(2500);
  ({ page } = await L.connect());
  const st = await page.evaluate(() => JSON.parse(Android.runStop()));
  const out = { DUR, wall_s: +wall.toFixed(1), end_menos_start_s: (st.end - st.start) / 1000, elapsed: +st.elapsed.toFixed(2), moving: +st.moving.toFixed(2), dist_app_m: Math.round(st.dist), dist_real_m: Math.round(n * 3.0), pts: st.pts.length, splits: st.splits };
  out.deriva_s = +(out.end_menos_start_s - out.elapsed).toFixed(2);
  console.log(JSON.stringify(out)); process.exit(0);
})().catch(e => { console.error(e); process.exit(1) });
