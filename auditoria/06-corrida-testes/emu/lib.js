// Emulador: instala o APK de teste, liga o Playwright ao WebView e manda GPS com velocidade e altitude.
const { chromium } = require('playwright-core'); const { execFile, execFileSync } = require('child_process');
const ADB = 'C:/Users/higol/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const sh = (...a) => { try { return execFileSync(ADB, a).toString().trim() } catch (e) { return 'ERR ' + String(e.message).slice(0, 120) } };
const shA = a => new Promise(r => execFile(ADB, a, (e, o) => r(String(o || '').trim())));
const wait = ms => new Promise(r => setTimeout(r, ms));
async function connect() {
  const pid = sh('shell', 'pidof', 'br.higo.ficha'); sh('forward', '--remove-all'); sh('forward', 'tcp:9222', 'localabstract:webview_devtools_remote_' + pid);
  const br = await chromium.connectOverCDP('http://127.0.0.1:9222'); const ctx = br.contexts()[0];
  for (let i = 0; i < 20 && !ctx.pages().length; i++) await wait(500);
  return { br, ctx, page: ctx.pages()[0], pid };
}
// geo fix <lon> <lat> <alt> <satélites> <velocidade em nós>: o emulador entrega a velocidade ao app (NMEA não chegou no Android 17)
function gpsFix(lat, lon, alt, mps) { return shA(['emu', 'geo', 'fix', lon.toFixed(7), lat.toFixed(7), String(alt), '10', (mps * 1.943844).toFixed(2)]) }
module.exports = { ADB, sh, shA, wait, connect, gpsFix };
