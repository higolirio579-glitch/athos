// Auditoria 8: acessibilidade medida no Chrome (Supabase falso). Uso: node a11y.js <web/> [saida.json]
// Mede: alvos de toque < 44 px, controles sem nome para leitor de tela, contraste de texto (WCAG AA).
const B = require('../04-treino-testes/base.js'); const { chromium } = require('playwright-core'); const fs = require('fs');
const OUT = process.argv[3] || 'saidas/a11y.json';
const SCAN = () => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', { willReadFrequently: true });
  const rgba = c => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255] };
  const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4) }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b) };
  const vis = e => { const r = e.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false; const s = getComputedStyle(e); if (s.visibility === 'hidden' || s.display === 'none' || +s.opacity === 0) return false; return r.bottom > 0 && r.top < innerHeight + 4000 };
  const root = document.querySelector('#sheets .sheet') || document.querySelector('#view');
  const scope = (document.querySelector('#sheets .sheet') ? [document.querySelector('#sheets .sheet')] : [document.querySelector('header.top'), document.querySelector('#view'), document.querySelector('.tabbar')]).filter(Boolean);
  const all = sel => scope.flatMap(s => [...s.querySelectorAll(sel)]);
  const name = e => { let n = (e.getAttribute('aria-label') || '').trim(); if (n) return n; const lb = e.getAttribute('aria-labelledby'); if (lb) { n = lb.split(' ').map(i => (document.getElementById(i) || {}).textContent || '').join(' ').trim(); if (n) return n } n = (e.innerText || e.textContent || '').trim(); if (n) return n; if (e.title) return e.title; if (e.alt) return e.alt; if (e.id) { const l = document.querySelector('label[for="' + e.id + '"]'); if (l && l.textContent.trim()) return l.textContent.trim() } const l = e.closest('label'); if (l && l.textContent.trim()) return l.textContent.trim(); if (e.placeholder) return '(só placeholder) ' + e.placeholder; const im = e.querySelector('img[alt]'); if (im && im.alt) return im.alt; return '' };
  const tag = e => e.tagName.toLowerCase() + (e.dataset && (e.dataset.act || e.dataset.s || e.dataset.tab) ? '[' + (e.dataset.act || e.dataset.s || e.dataset.tab) + ']' : '') + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
  const ctl = all('button,a[href],input:not([type=hidden]),select,textarea,[role=button],[data-act],[tabindex="0"]').filter(vis);
  const small = [], noname = [];
  for (const e of ctl) { const r = e.getBoundingClientRect(); const w = r.width, h = r.height; if (Math.min(w, h) < 44 && !(e.type === 'checkbox' || e.type === 'radio')) small.push({ el: tag(e), w: Math.round(w), h: Math.round(h), t: name(e).slice(0, 24) }); if (!name(e) || /^\(só placeholder\)/.test(name(e))) noname.push({ el: tag(e), t: name(e).slice(0, 30) }) }
  // contraste
  const bgOf = e => { let layers = []; for (let n = e; n && n.nodeType === 1; n = n.parentElement) { const s = getComputedStyle(n); if (s.backgroundImage && s.backgroundImage !== 'none') return null; const c = rgba(s.backgroundColor); if (c[3] > 0) { layers.push(c); if (c[3] >= .99) break } } let base = [255, 255, 255]; if (!layers.length || layers[layers.length - 1][3] < .99) base = rgba(getComputedStyle(document.documentElement).backgroundColor).slice(0, 3); let out = base.slice(); for (let i = layers.length - 1; i >= 0; i--) { const [r, g, b, a] = layers[i]; out = [r * a + out[0] * (1 - a), g * a + out[1] * (1 - a), b * a + out[2] * (1 - a)] } return out };
  const low = []; const seen = new Set(); let n = 0;
  for (const s of scope) { const w = document.createTreeWalker(s, NodeFilter.SHOW_TEXT); let t; while ((t = w.nextNode())) { const txt = t.textContent.trim(); if (!txt || /^[\u2000-\u2BFF\u{1F000}-\u{1FFFF}•·▾▴‹›✕✓+−×\-–—]+$/u.test(txt)) continue; const e = t.parentElement; if (!e || !vis(e)) continue; n++;
    const cs = getComputedStyle(e); const bg = bgOf(e); if (!bg) continue; let fg = rgba(cs.color); const a = fg[3] * (+cs.opacity); fg = [fg[0] * a + bg[0] * (1 - a), fg[1] * a + bg[1] * (1 - a), fg[2] * a + bg[2] * (1 - a)];
    const L1 = lum(fg), L2 = lum(bg), ratio = (Math.max(L1, L2) + .05) / (Math.min(L1, L2) + .05); const px = parseFloat(cs.fontSize), bold = +cs.fontWeight >= 700; const large = px >= 24 || (px >= 18.66 && bold); const need = large ? 3 : 4.5;
    if (ratio < need) { const key = tag(e) + '|' + cs.color + '|' + txt.slice(0, 18); if (!seen.has(key)) { seen.add(key); low.push({ el: tag(e), ratio: +ratio.toFixed(2), need, px: Math.round(px), t: txt.slice(0, 32), fg: cs.color }) } } } }
  return { controles: ctl.length, textos: n, pequenos: small, semNome: noname, contrasteBaixo: low };
};
(async () => {
  await new Promise(r => B.srv.listen(0, r));
  const br = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  const res = {};
  for (const theme of ['light', 'dark']) {
    const cloud = B.mkCloud(); const pr = B.goodProfile(); pr.templates = [{ id: 't1', name: 'Ficha A', exercises: ['Supino reto (barra)', 'Rosca direta (barra)'].map(n => ({ name: n, group: 'Peito', type: 'w', sets: 3, reps: '8-12' })) }]; cloud.put('profile', pr);
    const p = await B.device(br, cloud, { 'athos.theme': theme });
    const close = async () => { for (const x of await p.$$('#sheets [data-close]')) { try { await x.click({ timeout: 500 }) } catch (e) { } } await p.waitForTimeout(250) };
    const scan = async k => { await p.waitForTimeout(450); res[theme + ':' + k] = await p.evaluate(SCAN); if (process.env.SHOTS) await p.screenshot({ path: 'saidas/a11y_' + theme + '_' + k + '.png' }) };
    for (const t of ['hoje', 'treino', 'dieta', 'evolucao', 'perfil']) { await p.click('[data-tab=' + t + ']'); await scan(t) }
    await p.click('[data-tab=social]'); await scan('social');
    for (const s of ['Desafios', 'Chat', 'Clubes', 'Pessoas', 'Eu']) { await p.click('[data-act=socSub] >> text=' + s); await scan('social_' + s.toLowerCase()) }
    await p.click('[data-tab=hoje]'); await p.waitForTimeout(300);
    await p.click('[data-act=quickMeal]'); await scan('sheet_refeicao'); await close();
    await p.click('[data-act=weightSheet]'); await scan('sheet_peso'); await close();
    await p.click('#gear'); await scan('sheet_config'); await close();
    await p.context().close();
  }
  fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
  const sum = {}; for (const k in res) { const r = res[k]; if (!r) continue; sum[k] = `ctl=${r.controles} pequenos=${r.pequenos.length} semNome=${r.semNome.length} contraste=${r.contrasteBaixo.length}` }
  console.log(Object.entries(sum).map(([k, v]) => k.padEnd(24) + v).join('\n'));
  await br.close(); B.srv.close();
})();
