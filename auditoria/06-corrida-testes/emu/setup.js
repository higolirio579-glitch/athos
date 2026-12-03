// node setup.js <teste.apk>: instala, dá permissões e abre o app
const L = require('./lib'); const apk = process.argv[2];
(async () => {
  console.log('uninstall', L.sh('uninstall', 'br.higo.ficha')); console.log('install', L.sh('install', '-r', apk));
  for (const p of ['ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'ACTIVITY_RECOGNITION', 'POST_NOTIFICATIONS']) L.sh('shell', 'pm', 'grant', 'br.higo.ficha', 'android.permission.' + p);
  L.sh('shell', 'settings', 'put', 'secure', 'location_mode', '3');
  L.sh('shell', 'am', 'start', '-n', 'br.higo.ficha/.MainActivity'); await L.wait(6000);
  console.log('pid', L.sh('shell', 'pidof', 'br.higo.ficha'));
})();
