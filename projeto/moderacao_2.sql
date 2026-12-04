-- ATHOS 2.5.18 (auditoria 7/9): moderação com mais de uma pessoa (papéis e registro) e três correções do painel.
-- Rode INTEIRO no SQL Editor do Supabase (depois de moderacao.sql). Pode rodar de novo sem problema.
-- CONFERIR depois: select * from public.mod_reports();  (antes dava "column reference id is ambiguous")

------------------------------------------------------------------
-- 1) papéis: admin (você) e mod. Quem já é moderador vira admin.
------------------------------------------------------------------
alter table athos_private.moderators add column if not exists role text not null default 'admin';
alter table athos_private.moderators drop constraint if exists moderators_role_check;
alter table athos_private.moderators add constraint moderators_role_check check (role in ('admin', 'mod'));
alter table athos_private.moderators add column if not exists added_by uuid;
alter table athos_private.moderators add column if not exists added_at timestamptz not null default now();

create table if not exists athos_private.mod_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  mod_id uuid not null,
  action text not null,
  target_type text,
  target_id text,
  detail text
);
create index if not exists mod_log_at on athos_private.mod_log (at desc);
alter table public.reports add column if not exists resolved_by uuid;

create or replace function public.mod_role() returns text
language sql stable security definer set search_path = athos_private, public as $$
  select role from athos_private.moderators where user_id = auth.uid();
$$;

create or replace function athos_private.log_mod(p_action text, p_type text, p_target text, p_detail text) returns void
language sql security definer set search_path = athos_private, public as $$
  insert into athos_private.mod_log (mod_id, action, target_type, target_id, detail) values (auth.uid(), p_action, p_type, p_target, left(p_detail, 300));
$$;

------------------------------------------------------------------
-- 2) o painel de denúncias (corrige "id" ambíguo; conta pessoas diferentes, não denúncias repetidas)
------------------------------------------------------------------
create or replace function public.mod_reports(p_status text default 'aberta') returns table (
  id uuid, created_at timestamptz, status text, reason text, action text,
  kind text, target_id text, preview text, photo text,
  reporter_name text, author_id uuid, author_name text, author_public_id text, author_banned_until timestamptz, author_reports bigint)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not public.is_mod() then raise exception 'sem_permissao'; end if;
  return query
  select r.id, r.created_at, r.status, r.reason, r.action,
    case when r.post_id is not null then 'post' when r.comment_id is not null then 'comment'
         when r.message_id is not null then 'message' when r.club_id is not null then 'club' else 'user' end,
    coalesce(r.post_id::text, r.comment_id::text, r.message_id::text, r.club_id::text, r.user_id::text),
    coalesce(
      case when r.post_id is not null then (select concat_ws(' — ', p.title, p.body) from public.posts p where p.id = r.post_id) end,
      case when r.comment_id is not null then (select c.body from public.comments c where c.id = r.comment_id) end,
      case when r.message_id is not null then (select m.body from public.messages m where m.id = r.message_id) end,
      case when r.club_id is not null then (select concat_ws(' — ', k.name, k.description) from public.clubs k where k.id = r.club_id) end,
      r.snapshot,
      case when r.post_id is null and r.comment_id is null and r.message_id is null and r.club_id is null then (select concat_ws(' — ', u.name, u.bio) from public.profiles u where u.id = r.user_id) end),
    (select p.photo_url from public.posts p where p.id = r.post_id),
    (select rp.name from public.profiles rp where rp.id = r.reporter),
    a.id, a.name, a.public_id, a.banned_until,
    (select count(distinct x.reporter) from public.reports x
      where x.status <> 'descartada' and (x.user_id = a.id or x.post_id in (select pp.id from public.posts pp where pp.user_id = a.id)))
  from public.reports r
  left join lateral (
    select coalesce(
      (select p.user_id from public.posts p where p.id = r.post_id),
      (select c.user_id from public.comments c where c.id = r.comment_id),
      (select m.user_id from public.messages m where m.id = r.message_id),
      (select k.owner from public.clubs k where k.id = r.club_id),
      r.user_id) as uid
  ) t on true
  left join public.profiles a on a.id = t.uid
  where p_status = 'todas' or r.status = p_status
  order by r.created_at desc
  limit 200;
end $$;

------------------------------------------------------------------
-- 3) suspensão que funciona: o gatilho protect_ban desfazia a suspensão feita pelo próprio painel
--    (a função roda com o papel "authenticated"). Agora a função avisa o gatilho com um sinal só dela.
------------------------------------------------------------------
create or replace function public.protect_ban() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.banned_until is distinct from old.banned_until or new.ban_reason is distinct from old.ban_reason)
     and current_setting('role', true) = 'authenticated' and pg_trigger_depth() = 1
     and coalesce(current_setting('athos.mod_action', true), '') <> '1' then
    new.banned_until := old.banned_until; new.ban_reason := old.ban_reason;
  end if;
  return new;
end $$;

-- mod: suspende de 1 a 7 dias. admin: qualquer prazo, tira a suspensão (0) e suspende para sempre (-1).
create or replace function public.mod_suspend(p_user uuid, p_days int, p_reason text default null) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare until timestamptz; rl text := public.mod_role();
begin
  if rl is null then raise exception 'sem_permissao'; end if;
  if rl = 'mod' and (p_days < 1 or p_days > 7) then raise exception 'so_admin_suspende_mais_de_7_dias'; end if;
  if exists (select 1 from athos_private.moderators where user_id = p_user) then raise exception 'nao_pode_suspender_moderador'; end if;
  until := case when p_days = 0 then null when p_days < 0 then 'infinity'::timestamptz else now() + make_interval(days => p_days) end;
  perform set_config('athos.mod_action', '1', true);
  -- o motivo fica só no registro dos moderadores (profiles.ban_reason é lido por qualquer pessoa que veja o perfil)
  update public.profiles set banned_until = until, ban_reason = null where id = p_user;
  perform set_config('athos.mod_action', '', true);
  perform athos_private.log_mod(case when p_days = 0 then 'tirou_suspensao' else 'suspendeu' end, 'user', p_user::text, p_days || 'd: ' || coalesce(p_reason, ''));
  return until;
end $$;

------------------------------------------------------------------
-- 4) resolver denúncia guarda quem resolveu e entra no registro
------------------------------------------------------------------
create or replace function public.mod_resolve(p_report uuid, p_action text) returns void
language plpgsql security definer set search_path = public as $$
declare r public.reports; snap text;
begin
  if not public.is_mod() then raise exception 'sem_permissao'; end if;
  select * into r from public.reports where id = p_report;
  if not found then raise exception 'nao_encontrada'; end if;
  if p_action = 'descartar' then
    update public.reports set status = 'descartada', action = 'descartada', resolved_at = now(), resolved_by = auth.uid() where id = p_report;
    perform athos_private.log_mod('descartou', 'report', p_report::text, null); return;
  end if;
  if p_action = 'apagar' then
    if r.post_id is not null then select concat_ws(' — ', title, body) into snap from public.posts where id = r.post_id; delete from public.posts where id = r.post_id;
    elsif r.comment_id is not null then select body into snap from public.comments where id = r.comment_id; delete from public.comments where id = r.comment_id;
    elsif r.message_id is not null then select body into snap from public.messages where id = r.message_id; delete from public.messages where id = r.message_id;
    elsif r.club_id is not null then select concat_ws(' — ', name, description) into snap from public.clubs where id = r.club_id; delete from public.clubs where id = r.club_id;
    end if;
    update public.reports set status = 'resolvida', action = 'conteúdo apagado', resolved_at = now(), resolved_by = auth.uid(), snapshot = coalesce(snap, snapshot)
      where status = 'aberta' and (id = p_report
        or (r.post_id is not null and post_id = r.post_id) or (r.comment_id is not null and comment_id = r.comment_id)
        or (r.message_id is not null and message_id = r.message_id) or (r.club_id is not null and club_id = r.club_id));
    perform athos_private.log_mod('apagou conteúdo', 'report', p_report::text, snap);
    return;
  end if;
  update public.reports set status = 'resolvida', action = coalesce(nullif(p_action, ''), 'resolvida'), resolved_at = now(), resolved_by = auth.uid() where id = p_report;
  perform athos_private.log_mod('resolveu', 'report', p_report::text, p_action);
end $$;

------------------------------------------------------------------
-- 5) equipe: só admin adiciona, remove e vê o registro
------------------------------------------------------------------
create or replace function public.mod_add(p_public_id text, p_role text default 'mod') returns void
language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  if public.mod_role() is distinct from 'admin' then raise exception 'sem_permissao'; end if;
  if p_role not in ('admin', 'mod') then raise exception 'papel_invalido'; end if;
  select id into u from public.profiles where public_id = replace(p_public_id, ' ', '');
  if u is null then raise exception 'pessoa_nao_encontrada'; end if;
  insert into athos_private.moderators (user_id, role, added_by) values (u, p_role, auth.uid())
    on conflict (user_id) do update set role = excluded.role;
  perform athos_private.log_mod('adicionou_moderador', 'user', u::text, p_role);
end $$;

create or replace function public.mod_remove(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.mod_role() is distinct from 'admin' then raise exception 'sem_permissao'; end if;
  if p_user = auth.uid() and (select count(*) from athos_private.moderators where role = 'admin') <= 1 then raise exception 'ultimo_admin'; end if;
  delete from athos_private.moderators where user_id = p_user;
  perform athos_private.log_mod('removeu_moderador', 'user', p_user::text, null);
end $$;

create or replace function public.mod_team() returns table (user_id uuid, name text, public_id text, role text, added_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if public.mod_role() is distinct from 'admin' then raise exception 'sem_permissao'; end if;
  return query select m.user_id, p.name, p.public_id, m.role, m.added_at from athos_private.moderators m left join public.profiles p on p.id = m.user_id order by m.added_at;
end $$;

create or replace function public.mod_log_list(p_limit int default 100) returns table (at timestamptz, mod_name text, action text, target_type text, target_id text, detail text)
language plpgsql stable security definer set search_path = public as $$
begin
  if public.mod_role() is distinct from 'admin' then raise exception 'sem_permissao'; end if;
  return query select l.at, p.name, l.action, l.target_type, l.target_id, l.detail
    from athos_private.mod_log l left join public.profiles p on p.id = l.mod_id order by l.id desc limit least(greatest(p_limit, 1), 500);
end $$;

create or replace function public.mod_banned() returns table (id uuid, name text, public_id text, banned_until timestamptz, ban_reason text)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not public.is_mod() then raise exception 'sem_permissao'; end if;
  return query select p.id, p.name, p.public_id, p.banned_until,
    (select regexp_replace(l.detail, '^-?[0-9]+d: ', '') from athos_private.mod_log l where l.target_id = p.id::text and l.action = 'suspendeu' order by l.id desc limit 1)
    from public.profiles p where p.banned_until > now() order by p.banned_until;
end $$;
update public.profiles set ban_reason = null where ban_reason is not null;

do $$ declare f text; begin
  foreach f in array array['mod_role()', 'mod_add(text, text)', 'mod_remove(uuid)', 'mod_team()', 'mod_log_list(int)', 'mod_reports(text)', 'mod_resolve(uuid, text)', 'mod_suspend(uuid, int, text)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
revoke all on function athos_private.log_mod(text, text, text, text) from public, anon, authenticated;
