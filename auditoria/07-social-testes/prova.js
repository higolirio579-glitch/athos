// Auditoria 7/9: provas de RLS e funções (pglite). Uso: node prova.js antes|depois > saidas/banco_<modo>.txt
// "antes" = .sql do repositório; "depois" = + social_2.sql e moderacao_2.sql.
const path = require('path');
const { build, mkUsers, as, tryq, U, PGlite } = require('./schema');
const PROJ = path.resolve(__dirname, '../../projeto');
const MODE = process.argv[2] || 'antes';
const EXTRA = MODE === 'depois' ? [path.join(PROJ, 'social_2.sql'), path.join(PROJ, 'moderacao_2.sql')] : [];
const out = []; const say = (id, txt) => { out.push(id + ' | ' + txt); console.log(id + ' | ' + txt) };
const yn = r => r.ok ? 'PERMITIDO' : 'NEGADO (' + r.err + ')';
async function fresh(n = 6) { const db = new PGlite(); const errs = await build(db, EXTRA); if (errs.length) say('ERRO-SQL', errs.join(' ; ')); await mkUsers(db, n); return db }
const q = (db, n, s, p) => tryq(db, n, s, p);
const post = (db, n, kind, stats, vis = 'public', extra = '') => q(db, n, `insert into posts (user_id, kind, stats, visibility ${extra ? ',' + extra.split('=')[0] : ''}) values ('${U(n)}', '${kind}', $1::jsonb, '${vis}' ${extra ? ',' + extra.split('=')[1] : ''}) returning id`, [JSON.stringify(stats)]);
const follow = (db, a, b) => q(db, a, `insert into follows (follower, following) values ('${U(a)}', '${U(b)}')`);
const mkClub = async (db, owner) => (await q(db, owner, `insert into clubs (name, owner) values ('Clube', '${U(owner)}') returning id`)).rows[0].id;
async function joinClub(db, club, owner, n) { await q(db, n, `insert into club_requests (club_id) values ('${club}')`); return q(db, owner, `select approve_club_member('${club}', '${U(n)}')`) }

(async () => {
  say('MODO', MODE);
  // A1 clube: dono sai
  { const db = await fresh(); const c = await mkClub(db, 1);
    const r = await q(db, 1, `delete from club_members where club_id='${c}' and user_id='${U(1)}'`);
    const m = await db.query(`select count(*)::int n from conversation_members cm join conversations v on v.id=cm.conversation_id where v.club_id='${c}' and cm.user_id='${U(1)}'`);
    const ow = await db.query(`select count(*)::int n from clubs where id='${c}' and owner='${U(1)}'`);
    say('A1 dono do clube sai de si mesmo (DELETE em club_members)', yn(r) + ` | ainda é dono: ${ow.rows[0].n} | ainda está no chat do clube: ${m.rows[0].n}`); }
  // A2 entrar sem pedido
  { const db = await fresh(); const c = await mkClub(db, 1);
    say('A2 entrar no clube sem pedido', yn(await q(db, 2, `insert into club_members (club_id, user_id) values ('${c}', '${U(2)}')`))); }
  // A3/A4/A5/A6 ranking
  { const db = await fresh(); await follow(db, 1, 2); await follow(db, 1, 3);
    const rk = async n => { const r = await q(db, n, `select * from weekly_ranking()`); return r.ok ? r.rows.map(x => `${x.user_id.slice(-1)}:${x.km}km/${x.atividades}a`).join(' ') : 'ERRO ' + r.err };
    await post(db, 3, 'run', { dist: 10000, moving: 3000, ref: 's1' });
    say('A5a ranking com 1 corrida de 10 km', await rk(1));
    await post(db, 3, 'run', { dist: 10000, moving: 3000, ref: 's1' }); await post(db, 3, 'run', { dist: 10000, moving: 3000, ref: 's1' });
    say('A5 mesma corrida (mesmo ref) postada 3 vezes', await rk(1));
    await post(db, 3, 'run', { dist: 42000, moving: 12000, date: '2025-01-05', ref: 'velha' });
    say('A6 corrida de janeiro/2025 postada agora (+42 km)', await rk(1));
    await post(db, 2, 'run', { dist: 1e9, moving: 1 });
    say('A4 post com dist = 1.000.000 km', await rk(1));
    await post(db, 2, 'run', { dist: 'abc', moving: 1 });
    say('A3 post com dist = "abc" (texto)', await rk(1)); }
  // A7 ranking do clube depende de quem olha
  { const db = await fresh(); const c = await mkClub(db, 1); await joinClub(db, c, 1, 2); await joinClub(db, c, 1, 3);
    await follow(db, 3, 2);
    await post(db, 2, 'run', { dist: 10000, moving: 3000 }, 'followers');
    await q(db, 2, `insert into activity_log (ref, day, kind, km) values ('s:1', (now() at time zone 'America/Sao_Paulo')::date, 'run', 10)`);
    const rk = async n => { const r = await q(db, n, `select * from weekly_ranking('${c}')`); return r.ok ? r.rows.map(x => `${x.user_id.slice(-1)}:${x.km}km`).join(' ') || '(vazio)' : 'ERRO ' + r.err };
    say('A7 ranking do clube visto pelo dono (não segue o membro, post só p/ seguidores)', await rk(1));
    say('A7 ranking do clube visto por quem segue o membro', await rk(3)); }
  // A8 denúncias repetidas
  { const db = await fresh(); await db.exec(`insert into athos_private.moderators values ('${U(1)}')`);
    const p = (await post(db, 3, 'text', {})).rows[0].id; let ok = 0;
    for (let i = 0; i < 5; i++) if ((await q(db, 2, `insert into reports (post_id, reason) values ('${p}', 'spam')`)).ok) ok++;
    const r = await q(db, 1, `select author_reports from mod_reports('aberta') limit 1`);
    say('A8 mesma pessoa denuncia o mesmo post 5 vezes', `${ok} aceitas | autor aparece com ${r.ok && r.rows[0] ? r.rows[0].author_reports : '?'} denúncias`); }
  // A9 bloqueio e seguidor / A10 DM antiga
  { const db = await fresh(); await follow(db, 2, 1); await follow(db, 1, 2);
    const conv = (await q(db, 1, `select start_dm('${U(2)}') c`)).rows[0].c;
    await q(db, 1, `insert into blocks (blocked) values ('${U(2)}')`);
    await q(db, 1, `delete from follows where follower='${U(1)}' and following='${U(2)}'`); // o que o app faz hoje
    const f = await db.query(`select count(*)::int n from follows where follower='${U(2)}' and following='${U(1)}'`);
    say('A9 depois de bloquear, quem foi bloqueado continua seguindo?', f.rows[0].n ? 'SIM (follows ainda existe)' : 'NÃO');
    say('A10 bloqueado manda mensagem na DM antiga', yn(await q(db, 2, `insert into messages (conversation_id, body) values ('${conv}', 'oi')`)));
    say('A10b quem bloqueou manda mensagem na DM antiga', yn(await q(db, 1, `insert into messages (conversation_id, body) values ('${conv}', 'oi')`))); }
  // A11 antispam
  { const db = await fresh(); let okp = 0, okc = 0, okm = 0, okk = 0, okr = 0;
    const p0 = (await post(db, 2, 'text', {})).rows[0].id;
    for (let i = 0; i < 80; i++) if ((await post(db, 1, 'text', { i })).ok) okp++;
    for (let i = 0; i < 80; i++) if ((await q(db, 1, `insert into comments (post_id, body) values ('${p0}', 'x${i}')`)).ok) okc++;
    const conv = (await q(db, 1, `select start_dm('${U(2)}') c`)).rows[0].c;
    for (let i = 0; i < 150; i++) if ((await q(db, 1, `insert into messages (conversation_id, body) values ('${conv}', 'm${i}')`)).ok) okm++;
    for (let i = 0; i < 12; i++) if ((await q(db, 1, `insert into clubs (name, owner) values ('C${i}', '${U(1)}')`)).ok) okk++;
    for (let i = 0; i < 40; i++) if ((await q(db, 1, `insert into reports (user_id, reason) values ('${U(3)}', 'r${i}')`)).ok) okr++;
    say('A11 antispam (tentativas em sequência)', `posts ${okp}/80 | comentários ${okc}/80 | mensagens ${okm}/150 | clubes ${okk}/12 | denúncias ${okr}/40`); }
  // A12 XP
  { const db = await fresh(); let ok = 0;
    for (let i = 0; i < 700; i++) { const r = await q(db, 4, `insert into activity_log (ref, day, kind, points) values ('x${i}', (now() at time zone 'America/Sao_Paulo')::date - ${i}, 'workout', 100)`); if (r.ok) ok++ }
    const xp = (await db.query(`select xp from profiles where id='${U(4)}'`)).rows[0].xp;
    say('A12 XP: 700 treinos inventados em dias passados (1 por dia)', `${ok} linhas aceitas → xp ${xp}`);
    await q(db, 4, `update profiles set xp = 999999 where id='${U(4)}'`);
    say('A12b UPDATE direto de xp', 'xp depois = ' + (await db.query(`select xp from profiles where id='${U(4)}'`)).rows[0].xp);
    await db.exec(`delete from profiles where id='${U(5)}'`);
    await q(db, 5, `insert into profiles (id, name, xp) values ('${U(5)}', 'X', 99999)`);
    say('A12c INSERT de perfil novo com xp=99999', 'xp = ' + (await db.query(`select xp from profiles where id='${U(5)}'`)).rows[0].xp); }
  // A13/A14 suspensão
  { const db = await fresh(); await db.exec(`insert into athos_private.moderators values ('${U(1)}')`); await follow(db, 3, 2);
    const p3 = (await post(db, 3, 'text', {})).rows[0].id;
    await q(db, 1, `select mod_suspend('${U(2)}', 30, 'motivo secreto')`);
    const r = await q(db, 3, `select ban_reason from profiles where id='${U(2)}'`);
    say('A13 quem segue o suspenso lê o motivo da suspensão', r.ok && r.rows[0] ? JSON.stringify(r.rows[0].ban_reason) : 'não lê');
    const t = async (n, s) => (await q(db, 2, s)).ok ? 'ok' : 'bloq';
    say('A14 suspenso consegue…', `postar:${await t(1, `insert into posts (user_id,kind) values ('${U(2)}','text')`)} curtir:${await t(1, `insert into likes (post_id) values ('${p3}')`)} seguir:${await t(1, `insert into follows (follower,following) values ('${U(2)}','${U(4)}')`)} pedir clube:${await t(1, `insert into follow_requests (target) values ('${U(5)}')`).catch(() => '?')} mudar nome/bio:${await t(1, `update profiles set bio='ofensivo' where id='${U(2)}'`)}`); }
  // A15 moderação: registro
  { const db = await fresh(); await db.exec(`insert into athos_private.moderators values ('${U(1)}')`);
    const c = await db.query(`select column_name from information_schema.columns where table_name='reports' and column_name in ('resolved_by')`);
    const lg = await db.query(`select count(*)::int n from information_schema.tables where table_name in ('mod_log')`);
    say('A15 moderação: guarda QUEM resolveu / tabela de registro', `resolved_by: ${c.rows.length ? 'sim' : 'não'} | mod_log: ${lg.rows[0].n ? 'sim' : 'não'}`); }
  // A16 formato errado do post
  { const db = await fresh();
    const a = await q(db, 2, `insert into posts (user_id, kind, route, stats) values ('${U(2)}', 'run', '{"a":1}'::jsonb, '"texto"'::jsonb)`);
    const b = await q(db, 2, `insert into posts (user_id, kind, route, stats) values ('${U(2)}', 'run', '"x"'::jsonb, '{"ex":"abc","prs":5}'::jsonb)`);
    say('A16 post com route=objeto e stats=texto', yn(a)); say('A16b post com route=texto, stats.ex=texto', yn(b)); }
  // A17 curtida duplicada
  { const db = await fresh(); const p = (await post(db, 3, 'text', {})).rows[0].id;
    const a = await q(db, 2, `insert into likes (post_id) values ('${p}')`), b = await q(db, 2, `insert into likes (post_id) values ('${p}')`);
    say('A17 duas curtidas seguidas (toque duplo)', `1ª ${yn(a)} | 2ª ${yn(b)}`); }
  // A18 S1 conversation_members
  { const db = await fresh(); const c34 = (await q(db, 3, `select start_dm('${U(4)}') c`)).rows[0].c; const c25 = (await q(db, 2, `select start_dm('${U(5)}') c`)).rows[0].c;
    await q(db, 3, `insert into messages (conversation_id, body) values ('${c34}', 'segredo')`);
    const r = await q(db, 2, `update conversation_members set conversation_id='${c34}' where conversation_id='${c25}' and user_id='${U(2)}'`);
    const m = await q(db, 2, `select count(*)::int n from messages where conversation_id='${c34}'`);
    say('A18 (S1) trocar conversation_id do próprio vínculo e ler a DM de outros', `${yn(r)} | mensagens lidas da DM alheia: ${m.ok ? m.rows[0].n : 0}`); }
  // A19 S3 notifications.actor_id
  { const db = await fresh(); const p = (await post(db, 2, 'text', {})).rows[0].id; await q(db, 3, `insert into likes (post_id) values ('${p}')`);
    const r = await q(db, 2, `update notifications set actor_id='${U(5)}' where user_id='${U(2)}'`);
    say('A19 (S3) mudar o actor_id da própria notificação', yn(r)); }
  // A20 S5 denunciar DM que não é sua
  { const db = await fresh(); const c = (await q(db, 3, `select start_dm('${U(4)}') c`)).rows[0].c; const m = (await q(db, 3, `insert into messages (conversation_id, body) values ('${c}', 'privado') returning id`)).rows[0].id;
    say('A20 (S5) denunciar mensagem de DM da qual não faz parte', yn(await q(db, 2, `insert into reports (message_id, reason) values (${m}, 'x')`))); }

  // A21 apagar clube e conta de dono continuam funcionando
  { const db = await fresh(); const c = await mkClub(db, 1); const c2 = await mkClub(db, 2);
    const r = await q(db, 1, `delete from clubs where id='${c}'`);
    let r2; try { await db.exec(`delete from auth.users where id='${U(2)}'`); r2 = 'ok' } catch (e) { r2 = 'ERRO ' + String(e.message).slice(0, 80) }
    const left = (await db.query(`select count(*)::int n from clubs where id in ('${c}','${c2}')`)).rows[0].n;
    say('A21 dono apaga o clube / dono tem a conta apagada (cascata)', `${yn(r)} | apagar conta: ${r2} | clubes que sobraram: ${left}`); }
  // A22 passar o clube
  { const db = await fresh(); const c = await mkClub(db, 1); await joinClub(db, c, 1, 2);
    const a = await q(db, 3, `select transfer_club('${c}', '${U(2)}')`), b = await q(db, 1, `select transfer_club('${c}', '${U(2)}')`);
    const ow = (await db.query(`select owner from clubs where id='${c}'`)).rows[0].owner;
    say('A22 passar o clube a um membro (não-dono / dono)', `${a.ok ? 'PERMITIDO' : 'NEGADO'} / ${b.ok ? 'PERMITIDO' : 'NEGADO (' + b.err + ')'} | dono agora: ${ow.slice(-1)}`); }
  // A23 vários moderadores (só existe depois: antes não há papéis nem registro, ver A15)
  if (MODE === 'depois') { const db = await fresh(); await db.exec(`insert into athos_private.moderators (user_id) values ('${U(1)}')`);
    const m = async (n, s) => { const r = await q(db, n, s); return r.ok ? 'ok' : 'NEGADO(' + r.err.slice(0, 40) + ')' };
    const add = await m(1, `select mod_add('${(await db.query(`select public_id from profiles where id='${U(2)}'`)).rows[0].public_id}', 'mod')`);
    const p3 = (await post(db, 3, 'text', {})).rows[0].id; await q(db, 4, `insert into reports (post_id, reason) values ('${p3}', 'x')`);
    const rid = (await db.query(`select id from reports limit 1`)).rows[0].id;
    const r = {};
    r.addPorMod = await m(2, `select mod_add('0000000', 'mod')`);
    r.suspende30 = await m(2, `select mod_suspend('${U(3)}', 30, 'x')`);
    r.suspende3 = await m(2, `select mod_suspend('${U(3)}', 3, 'ofensa')`);
    r.suspendeMod = await m(2, `select mod_suspend('${U(1)}', 3, 'x')`);
    r.resolve = await m(2, `select mod_resolve('${rid}', 'descartar')`);
    r.logPorMod = await m(2, `select * from mod_log_list()`);
    r.logPorAdmin = await m(1, `select * from mod_log_list()`);
    const lg = (await db.query(`select count(*)::int n from athos_private.mod_log`)).rows[0].n;
    const who = (await db.query(`select resolved_by from reports where id='${rid}'`)).rows[0].resolved_by;
    const ban = await q(db, 1, `select * from mod_banned()`);
    const rs = await q(db, 2, `select author_reports from mod_reports('todas') limit 1`);
    say('A23 vários moderadores', `admin adiciona mod: ${add} | ${Object.entries(r).map(([k, v]) => k + ':' + v).join(' ')} | registros no log: ${lg} | resolvida por: ${who ? who.slice(-1) : '-'} | mod_banned motivo: ${ban.ok && ban.rows[0] ? ban.rows[0].ban_reason : '(vazio)'} | painel de denúncias: ${rs.ok ? 'abre' : rs.err}`); }
  // A24 semana virando (fuso de São Paulo) e empate
  { const db = await fresh(); await follow(db, 1, 2); await follow(db, 1, 3); await follow(db, 1, 4);
    const ws = (await db.query(`select (date_trunc('week', now() at time zone 'America/Sao_Paulo')) at time zone 'America/Sao_Paulo' as t`)).rows[0].t.toISOString();
    for (const [n, off] of [[2, "- interval '1 minute'"], [3, "+ interval '1 minute'"]])
      await db.exec(`insert into posts (user_id, kind, stats, visibility, created_at) values ('${U(n)}', 'run', '{"dist":5000}', 'public', '${ws}'::timestamptz ${off})`);
    await db.exec(`insert into posts (user_id, kind, stats, visibility) values ('${U(4)}', 'run', '{"dist":5000}', 'public')`);
    const r = await q(db, 1, `select * from weekly_ranking()`);
    say('A24 corrida 1 min ANTES da segunda 00:00 (SP) e 1 min DEPOIS; 4 empata com 3', r.ok ? r.rows.map(x => x.user_id.slice(-1) + ':' + x.km).join(' ') + ' (esperado: 3 e 4 na semana, 2 fora)' : r.err);
    const r2 = await q(db, 1, `select * from weekly_ranking()`); say('A24b mesma consulta de novo (ordem estável?)', r2.rows.map(x => x.user_id.slice(-1)).join(',') === r.rows.map(x => x.user_id.slice(-1)).join(',') ? 'estável' : 'mudou'); }
  // A25 XP e medalhas: o servidor corrige o que o cliente manda
  { const db = await fresh();
    await q(db, 2, `insert into activity_log (ref, day, kind, km, points) values ('a', (now() at time zone 'America/Sao_Paulo')::date, 'workout', 0, 9999)`);
    await q(db, 2, `insert into activity_log (ref, day, kind, km, points) values ('b', (now() at time zone 'America/Sao_Paulo')::date, 'run', 9999, 9999)`);
    await q(db, 2, `insert into activity_log (ref, day, kind, km, points) values ('c', (now() at time zone 'America/Sao_Paulo')::date + 5, 'run', 50, 300)`);
    const rows = (await db.query(`select ref, km, points from activity_log where user_id='${U(2)}' order by ref`)).rows.map(x => `${x.ref}:${x.km}km/${x.points}pts`).join(' ');
    const med = await q(db, 2, `insert into medals (key, title) values ('${new Date().toISOString().slice(0, 7)}:km50', 'x')`);
    const med2 = await q(db, 3, `insert into medals (key, title) values ('2030-01:km50', 'x')`);
    say('A25 pontos/km que o cliente manda (9999) viram', rows); say('A25b medalha sem ter feito o desafio / de mês futuro', `${yn(med)} / ${yn(med2)}`); }
  // A26 curtir, comentar e seguir bloqueado
  { const db = await fresh(); const p = (await post(db, 3, 'text', {})).rows[0].id; await q(db, 3, `insert into blocks (blocked) values ('${U(2)}')`);
    say('A26 bloqueado curte / comenta / segue quem bloqueou', `${(await q(db, 2, `insert into likes (post_id) values ('${p}')`)).ok ? 'curte' : 'negado'} / ${(await q(db, 2, `insert into comments (post_id, body) values ('${p}', 'x')`)).ok ? 'comenta' : 'negado'} / ${(await q(db, 2, `insert into follows (follower, following) values ('${U(2)}', '${U(3)}')`)).ok ? 'segue' : 'negado'}`); }
  require('fs').mkdirSync(path.join(__dirname, 'saidas'), { recursive: true });
  require('fs').writeFileSync(path.join(__dirname, 'saidas', 'banco_' + MODE + '.txt'), out.join('\n') + '\n');
})();
