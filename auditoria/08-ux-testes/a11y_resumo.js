// resume a11y_*.json: node a11y_resumo.js saidas/a11y_antes.json
const r = require('./' + (process.argv[2] || 'saidas/a11y_antes.json'));
const agg = (k, f, onlyTheme) => { const m = {}; for (const s in r) { if (!r[s]) continue; if (onlyTheme && !s.startsWith(onlyTheme)) continue; for (const x of r[s][k]) { const key = f(x); (m[key] = m[key] || new Set()).add(s) } } return Object.entries(m).sort((a, b) => b[1].size - a[1].size) };
console.log('--- PEQUENOS (<44 px) em quantas telas (tema claro)');
agg('pequenos', x => x.el + ' ' + x.w + 'x' + x.h + ' "' + x.t + '"', 'light').slice(0, 45).forEach(([k, v]) => console.log(String(v.size).padStart(2), k));
console.log('--- SEM NOME'); agg('semNome', x => x.el + ' ' + x.t).forEach(([k, v]) => console.log(v.size, k));
console.log('--- CONTRASTE');
for (const s in r) if (r[s]) for (const x of r[s].contrasteBaixo) console.log(s, x.ratio, '/', x.need, x.px + 'px', x.el, '"' + x.t + '"', x.fg);
