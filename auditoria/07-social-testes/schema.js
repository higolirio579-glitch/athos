// Auditoria 7/9: banco de teste (pglite) com RLS ligado e os .sql do ATHOS na ordem certa.
// Uso: NODE_PATH=<pasta com @electric-sql/pglite> node schema.js
const { PGlite } = require('@electric-sql/pglite');
const fs = require('fs'), path = require('path');
const SQLDIR = process.env.PROJETO || path.resolve(__dirname, '../../projeto');
const BASE = ['social_schema.sql', 'notifications.sql', 'chat_club.sql', 'chat_media.sql', 'compete.sql', 'privacy_rules.sql', 'people_id.sql', 'presence.sql', 'moderacao.sql'];
async function shim(db) {
  // Harness: o pglite é PostgreSQL 19 (dev), que recusa o CASE com new.owner/new.user_id de block_banned (moderacao.sql).
  // No Postgres do Supabase isso funciona; aqui trocamos por IF com a MESMA regra para o teste rodar.
  await db.exec(`create or replace function public.block_banned() returns trigger language plpgsql security definer set search_path = public as $$
    declare who uuid; until timestamptz;
    begin if tg_table_name = 'clubs' then who := new.owner; else who := new.user_id; end if;
      select banned_until into until from public.profiles where id = who;
      if until is not null and until > now() then raise exception 'conta_suspensa'; end if; return new; end $$;`);
}
async function build(db, extra = []) {
  await db.exec(`
    create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth; create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}', created_at timestamptz default now());
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create schema storage; create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text, owner uuid, metadata jsonb, created_at timestamptz default now());
    create function storage.foldername(name text) returns text[] language sql as $$ select string_to_array(name, '/') $$;
    alter table storage.objects enable row level security;
    create publication supabase_realtime;
    create function public.digest(t text, a text) returns bytea language sql immutable as $$ select decode(md5(t), 'hex') $$;
    grant usage on schema public, auth to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant all on functions to anon, authenticated;
    alter default privileges in schema public grant all on sequences to anon, authenticated;
  `);
  const errs = [];
  let shimDone = false;
  for (const f of [...BASE, ...extra]) {
    if (!shimDone && extra.includes(f)) { await shim(db); shimDone = true }
    const file = path.isAbsolute(f) ? f : path.join(SQLDIR, f);
    try { await db.exec(fs.readFileSync(file, 'utf8').replace(/create extension[^;]*;/gi, '')); } catch (e) { errs.push(f + ': ' + String(e.message).slice(0, 240)) }
  }
  if (!shimDone) await shim(db);
  return errs;
}
// usuários de teste e execução "como" um usuário (RLS vale)
const U = n => `00000000-0000-4000-8000-00000000000${n}`;
async function mkUsers(db, n = 5) { for (let i = 1; i <= n; i++) await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values ('${U(i)}', 'u${i}@t.com', '{"name":"User${i}"}')`) }
async function as(db, n, fn) {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${U(n)}', false)`);
  try { return await fn() } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false)`) }
}
// tenta rodar e devolve 'ok' ou a mensagem de erro
async function tryq(db, n, sql, params) { try { const r = await as(db, n, () => db.query(sql, params)); return { ok: true, rows: r.rows, n: r.affectedRows } } catch (e) { return { ok: false, err: String(e.message).slice(0, 120) } } }
module.exports = { build, mkUsers, as, tryq, U, PGlite };
if (require.main === module) (async () => { const db = new PGlite(); const errs = await build(db); console.log('ERROS', errs); })();
