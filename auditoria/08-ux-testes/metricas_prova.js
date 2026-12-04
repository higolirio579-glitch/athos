// Auditoria 8: prova do metricas.sql no banco de teste (pglite com RLS). Uso: NODE_PATH=<pw/node_modules> node metricas_prova.js
const { build, mkUsers, as, tryq, U, PGlite } = require('../07-social-testes/schema.js');
const ok = (id, c, m) => { console.log(id.padEnd(4), c ? 'OK   ' : 'FALHA', m); if (!c) process.exitCode = 1 };
(async () => {
  const db = new PGlite();
  const errs = await build(db, ['user_data.sql', 'ai_usage.sql', 'moderacao_2.sql', 'metricas.sql']); console.log('erros ao montar:', JSON.stringify(errs));
  await mkUsers(db, 5);
  await db.exec(`alter table public.user_data disable trigger user_data_touch;
    insert into public.profiles (id, name) select id, 'U' from auth.users on conflict do nothing;
    update public.profiles set created_at = now() - interval '10 days' where id in ('${U(1)}','${U(2)}','${U(3)}');
    insert into athos_private.moderators (user_id, role) values ('${U(1)}', 'admin') on conflict do nothing;
    insert into public.user_data (user_id, key, data, updated_at) values
      ('${U(1)}', 'profile', '{}', now()), ('${U(1)}', 'd-2026-12-01', '{}', now() - interval '1 day'),
      ('${U(2)}', 'profile', '{}', now() - interval '3 days'),
      ('${U(3)}', 'profile', '{}', now() - interval '20 days'),
      ('${U(4)}', 'profile', '{}', now() - interval '40 days');
    insert into public.activity_log (user_id, ref, day, kind, km, points) values
      ('${U(1)}', 'a1', current_date, 'workout', 0, 50), ('${U(2)}', 'a2', current_date - 1, 'run', 5, 70), ('${U(2)}', 'a3', current_date - 20, 'run', 5, 70);
    insert into public.ai_usage (user_id, day, n) values ('${U(1)}', current_date, 3), ('${U(2)}', current_date - 2, 4), ('${U(2)}', current_date - 30, 9);`);
  const r = await as(db, 1, () => db.query('select public.mod_stats2() as s')); const s = r.rows[0].s; console.log(JSON.stringify(s));
  ok('K1', s.ativos_hoje === 1, 'ativos hoje = 1 (só a conta 1 gravou hoje): ' + s.ativos_hoje);
  ok('K2', s.ativos_7d === 2 && s.ativos_30d === 3, `ativos 7 dias = 2 e 30 dias = 3: ${s.ativos_7d} e ${s.ativos_30d}`);
  ok('K3', s.treinos_7d === 1 && s.corridas_7d === 1, `treinos 7d = 1, corridas 7d = 1 (a de 20 dias atrás não entra): ${s.treinos_7d}, ${s.corridas_7d}`);
  ok('K4', Number(s.ia_usos_7d) === 7, 'usos de IA em 7 dias = 7 (o de 30 dias atrás não entra): ' + s.ia_usos_7d);
  ok('K5', s.volta_7d_base === 3 && Number(s.volta_7d_pct) === 67, `volta: das 3 contas criadas há 10 dias, 2 gravaram algo nos últimos 7 dias → 67%: ${s.volta_7d_pct}% de ${s.volta_7d_base}`);
  ok('K6', Array.isArray(s.ativos_por_dia) && s.ativos_por_dia.length === 3, 'ativos por dia (14 dias) tem 3 dias com movimento: ' + s.ativos_por_dia.length);
  const txt = JSON.stringify(s); ok('K7', !/@|User|teste/i.test(txt) && !/0000-4000/.test(txt), 'a resposta não leva nome, e-mail nem id de pessoa');
  const n = await tryq(db, 4, 'select public.mod_stats2()'); ok('K8', !n.ok && /sem_permissao/.test(n.err), 'conta comum recebe sem_permissao: ' + (n.err || '').slice(0, 40));
  await db.exec(`reset role`); const a = await db.query(`select has_function_privilege('anon', 'public.mod_stats2()', 'execute') as x`); ok('K9', a.rows[0].x === false, 'visitante (anon) não pode executar');
  process.exit(process.exitCode || 0);
})();
