// Testa a Edge Function edge_ai.ts no Node (tipos removidos), com Deno, Supabase e motores falsos. Nenhuma IA de verdade.
import fs from 'fs'; import { pathToFileURL } from 'url';
const SRC = process.argv[2];
let code = fs.readFileSync(SRC, 'utf8').replace(/import \{ createClient \} from "npm:@supabase\/supabase-js@[^"]+";/, 'const createClient = (...a) => globalThis.__sb(...a);');
fs.writeFileSync('edge_run.mts', code);
const ENV = { SUPABASE_URL: 'http://sb', SUPABASE_ANON_KEY: 'a', SUPABASE_SERVICE_ROLE_KEY: 's', GEMINI_KEY: 'g', GROQ_KEY: 'q' };
const st = { left: 5, gave: 0 };
globalThis.Deno = { env: { get: k => ENV[k] }, serve: h => { globalThis.H = h } };
globalThis.__sb = () => ({ auth: { getUser: async () => ({ data: { user: { id: 'u1' } } }) }, rpc: async (fn) => { if (fn === 'ai_take') return { data: st.left-- > 0 ? st.left : -1 }; if (fn === 'ai_give_back') { st.gave++; return { data: null } } return { data: null } } });
let F = null; const realFetch = globalThis.fetch;
globalThis.fetch = (url, opt = {}) => F(String(url), opt);
const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
const hang = opt => new Promise((_, no) => { if (opt.signal) opt.signal.addEventListener('abort', () => no(Object.assign(new Error('timeout'), { name: 'TimeoutError' }))) });
const gemOk = (text, fin = 'STOP') => J({ candidates: [{ content: { parts: [{ text }] }, finishReason: fin }] });
const groqOk = (text, fin = 'stop') => J({ choices: [{ message: { content: text }, finish_reason: fin }] });
const MODELS_G = J({ models: [{ name: 'models/gemini-3.0-flash', supportedGenerationMethods: ['generateContent'] }] });
const MODELS_Q = J({ data: [{ id: 'openai/gpt-oss-120b' }, { id: 'meta-llama/llama-4-scout-17b-16e-instruct' }] });
await import(pathToFileURL(process.cwd() + '/edge_run.mts').href);
const call = async body => { const t0 = Date.now(); const r = await Promise.race([H(new Request('http://x', { method: 'POST', headers: { Authorization: 'Bearer t' }, body: JSON.stringify(body) })), new Promise(ok => setTimeout(() => ok(null), 60000))]); return { r, ms: Date.now() - t0, j: r ? await r.json() : null, status: r && r.status } };
const T = (q, json, imgs) => ({ turns: [{ role: 'user', content: q }], json, images: imgs || [] });
const res = []; const rep = (id, n, ok, d) => { res.push(ok); console.log((ok ? 'PASSOU    ' : 'QUEBROU   ') + id + ' ' + n + ' | ' + d) };
const only = (process.env.ONLY || '').split(',').filter(Boolean); const go = id => !only.length || only.includes(id);

if (go('G1')) { st.left = 5; st.gave = 0; F = (u, o) => u.includes('generativelanguage') ? hang(o) : u.endsWith('/models') ? MODELS_Q : groqOk('{"itens":[]}');
  const x = await call(T('foto', true, ['aGVsbG8='])); rep('G1', 'lista de modelos do Gemini travada: pula para o Groq dentro do prazo', x.status === 200 && x.ms < 30000, `status=${x.status} ${x.ms}ms usado=${x.j && x.j.used}`) }
if (go('G2')) { st.left = 5; st.gave = 0; F = (u, o) => u.includes('generativelanguage') ? (u.includes('?pageSize') ? MODELS_G : gemOk('{"refeicoes":[]}')) : u.endsWith('/models') ? MODELS_Q : groqOk('{"refeicoes":[{"refeicao":"cafe","op', 'length');
  const x = await call(T('plano', true)); rep('G2', 'Groq devolve JSON cortado (finish_reason=length): usa o próximo motor', x.status === 200 && /Gemini/.test(x.j.used) && x.j.text === '{"refeicoes":[]}', `status=${x.status} usado=${x.j && x.j.used} texto=${x.j && x.j.text && x.j.text.slice(0, 40)}`) }
if (go('G3')) { st.left = 5; st.gave = 0; F = (u, o) => u.includes('generativelanguage') ? (u.includes('?pageSize') ? MODELS_G : gemOk('{"itens":[{"nome":"Arr', 'MAX_TOKENS')) : u.endsWith('/models') ? MODELS_Q : groqOk('{"itens":[]}');
  const x = await call(T('foto', true, ['aGVsbG8='])); rep('G3', 'Gemini devolve JSON cortado (MAX_TOKENS): usa o próximo motor', x.status === 200 && /Groq/.test(x.j.used), `status=${x.status} usado=${x.j && x.j.used}`) }
if (go('G4')) { st.left = 5; st.gave = 0; F = (u, o) => u.includes('?pageSize') ? MODELS_G : u.endsWith('/models') ? MODELS_Q : J({ error: 'quota' }, 429);
  const x = await call(T('oi')); rep('G4', 'todos os motores com 429: 503 rate_limited e devolve o uso', x.status === 503 && x.j.code === 'rate_limited' && st.gave === 1, `status=${x.status} code=${x.j && x.j.code} devolvidos=${st.gave} ${x.ms}ms`) }
if (go('G5')) { st.left = 5; st.gave = 0; F = (u, o) => u.includes('?pageSize') ? MODELS_G : u.includes('generativelanguage') ? J({ candidates: [{ finishReason: 'SAFETY' }] }) : u.endsWith('/models') ? MODELS_Q : J({}, 500);
  const x = await call(T('foto', false, ['aGVsbG8='])); rep('G5', 'Gemini recusa (SAFETY): 422 refused e devolve o uso', x.status === 422 && st.gave === 1, `status=${x.status} code=${x.j && x.j.code} devolvidos=${st.gave}`) }
if (go('G6')) { st.left = 0; st.gave = 0; F = () => J({}); const x = await call(T('oi')); rep('G6', 'sem usos no dia: 429 user_limit sem chamar motor', x.status === 429 && x.j.code === 'user_limit', `status=${x.status} code=${x.j && x.j.code}`) }
if (go('G7')) { st.left = 5; st.gave = 0; F = (u, o) => u.includes('?pageSize') ? MODELS_G : u.includes('generativelanguage') ? gemOk('Olá!') : u.endsWith('/models') ? MODELS_Q : J({ outro: 'formato' });
  const x = await call(T('oi')); rep('G7', 'Groq muda o formato da resposta: cai para o Gemini', x.status === 200 && /Gemini/.test(x.j.used), `status=${x.status} usado=${x.j && x.j.used}`) }
if (go('G8')) { st.left = 5; st.gave = 0; F = (u, o) => u.endsWith('/models') && u.includes('groq') ? MODELS_Q : u.includes('?pageSize') ? MODELS_G : u.includes('generativelanguage') ? gemOk('ok') : groqOk('ok');
  const big = 'x'.repeat(61000); const x = await call(T(big)); rep('G8', 'pedido com mais de 60.000 caracteres: 413 sem gastar uso', x.status === 413 && st.left === 5, `status=${x.status} code=${x.j && x.j.code} usos=${st.left}`) }
console.log(`\n${res.length} casos | ${res.filter(Boolean).length} passaram | ${res.filter(x => !x).length} quebraram`); process.exit(res.every(Boolean) ? 0 : 1);
