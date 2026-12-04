-- ATHOS 2.5.18 (auditoria 7/9): social e gamificação mais certinhos.
-- Rode INTEIRO no SQL Editor do Supabase (depois de privacy_rules.sql, chat_club.sql e moderacao.sql). Pode rodar de novo sem problema.
-- Cada bloco tem a prova em auditoria/07-social-testes/prova.js (antes/depois). Nada aqui apaga dado de verdade, exceto:
--   item 4 (apaga denúncia REPETIDA da mesma pessoa sobre o mesmo alvo) e item 5 (tira seguidor de quem já tinha bloqueio).

------------------------------------------------------------------
-- 0) conta suspensa: gatilho genérico (sem depender do nome da coluna) e em mais tabelas
------------------------------------------------------------------
create or replace function public.block_banned() returns trigger
language plpgsql security definer set search_path = public as $$
declare j jsonb := to_jsonb(new); who uuid; until timestamptz;
begin
  who := coalesce(j ->> 'user_id', j ->> 'owner', j ->> 'follower', j ->> 'requester')::uuid;
  select banned_until into until from public.profiles where id = who;
  if until is not null and until > now() then raise exception 'conta_suspensa'; end if;
  return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['posts', 'comments', 'messages', 'clubs', 'likes', 'follows', 'follow_requests', 'club_requests', 'message_reactions'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_block_banned', t);
    execute format('create trigger %I before insert on public.%I for each row execute function public.block_banned()', t || '_block_banned', t);
  end loop;
end $$;
-- suspenso também não troca nome, foto, bio e cidade (ofensas no perfil)
create or replace function public.ban_profile_edit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.banned_until is not null and old.banned_until > now() and current_setting('role', true) = 'authenticated'
     and (new.name is distinct from old.name or new.bio is distinct from old.bio or new.avatar_url is distinct from old.avatar_url or new.city is distinct from old.city) then
    raise exception 'conta_suspensa';
  end if;
  return new;
end $$;
drop trigger if exists profiles_ban_edit on public.profiles;
create trigger profiles_ban_edit before update on public.profiles for each row execute function public.ban_profile_edit();

------------------------------------------------------------------
-- 1) XP: perfil novo nunca nasce com XP; só os gatilhos mexem
------------------------------------------------------------------
create or replace function public.protect_xp() returns trigger
language plpgsql as $$
begin
  if current_setting('role', true) = 'authenticated' and pg_trigger_depth() = 1 then
    if tg_op = 'INSERT' then new.xp := 0;
    elsif new.xp is distinct from old.xp then new.xp := old.xp; end if;
  end if;
  return new;
end $$;
drop trigger if exists profiles_protect_xp on public.profiles;
create trigger profiles_protect_xp before insert or update on public.profiles for each row execute function public.protect_xp();

------------------------------------------------------------------
-- 2) post com formato errado não entra (route = lista, stats = objeto)
------------------------------------------------------------------
alter table public.posts drop constraint if exists posts_format_check;
alter table public.posts add constraint posts_format_check check (
  (route is null or case when jsonb_typeof(route) = 'array' then jsonb_array_length(route) <= 3000 else false end)
  and jsonb_typeof(stats) = 'object'
  and (stats -> 'prs' is null or jsonb_typeof(stats -> 'prs') = 'array')
  and (stats -> 'ex' is null or jsonb_typeof(stats -> 'ex') = 'array')
  and octet_length(stats::text) < 8000) not valid;  -- "not valid": posts antigos ruins não travam o script

------------------------------------------------------------------
-- 3) ranking da semana
--    * seguindo: lê os posts, mas ignora texto em "dist", limita 100 km por atividade, não conta a mesma atividade
--      (stats.ref) duas vezes nem uma de outra semana (stats.date), e desempata sempre igual
--    * clube: soma o que o servidor guardou em activity_log dos MEMBROS (igual para todos os membros; antes mudava
--      conforme quem olhava, porque dependia de quem segue quem). Só membros do clube veem.
------------------------------------------------------------------
create or replace function public.safe_date(t text) returns date
language plpgsql immutable as $$
begin return t::date; exception when others then return null; end $$;

create or replace function public.club_week_ranking(p_club uuid)
returns table (user_id uuid, km numeric, atividades bigint, treinos bigint)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare ws date := date_trunc('week', now() at time zone 'America/Sao_Paulo')::date;
begin
  if auth.uid() is null or not exists (select 1 from public.club_members cm where cm.club_id = p_club and cm.user_id = auth.uid()) then return; end if;
  return query
    select a.user_id,
           round(coalesce(sum(a.km) filter (where a.kind in ('run', 'walk', 'bike')), 0), 1),
           count(*) filter (where a.kind in ('run', 'walk', 'bike') and a.points > 0),
           count(*) filter (where a.kind in ('workout', 'checkin') and a.points > 0)
      from public.activity_log a
     where a.day >= ws and a.kind <> 'day'
       and a.user_id in (select cm.user_id from public.club_members cm where cm.club_id = p_club)
       and not public.is_blocked(a.user_id, auth.uid())
     group by a.user_id
     order by 2 desc, 4 desc, 3 desc, a.user_id
     limit 50;
end $$;
revoke execute on function public.club_week_ranking(uuid) from public, anon;
grant execute on function public.club_week_ranking(uuid) to authenticated;

create or replace function public.weekly_ranking(p_club uuid default null) returns table (user_id uuid, km numeric, atividades bigint, treinos bigint)
language plpgsql stable security invoker set search_path = public as $$
#variable_conflict use_column
declare ws date := date_trunc('week', now() at time zone 'America/Sao_Paulo')::date;
begin
  if p_club is not null then return query select * from public.club_week_ranking(p_club); return; end if;
  return query
  with src as (
    select distinct on (p.user_id, coalesce(p.stats ->> 'ref', p.id::text))
           p.user_id, p.kind,
           case when jsonb_typeof(p.stats -> 'dist') = 'number' then least(greatest((p.stats ->> 'dist')::numeric, 0), 100000) else 0 end as dist
      from public.posts p
     where p.user_id = any (array(select f.following from public.follows f where f.follower = auth.uid()) || auth.uid())
       and p.kind in ('run', 'workout')
       and least((p.created_at at time zone 'America/Sao_Paulo')::date,
                 coalesce(public.safe_date(p.stats ->> 'date'), (p.created_at at time zone 'America/Sao_Paulo')::date)) >= ws
     order by p.user_id, coalesce(p.stats ->> 'ref', p.id::text), p.created_at)
  select s.user_id,
         round(coalesce(sum(s.dist) filter (where s.kind = 'run'), 0) / 1000, 1),
         count(*) filter (where s.kind = 'run'),
         count(*) filter (where s.kind = 'workout')
    from src s
   group by s.user_id
   order by 2 desc, 4 desc, 3 desc, s.user_id
   limit 50;
end $$;

------------------------------------------------------------------
-- 4) denúncia: uma por pessoa e alvo; só do que a pessoa consegue ver (DM alheia não)
------------------------------------------------------------------
delete from public.reports a using public.reports b
 where a.ctid > b.ctid and a.reporter = b.reporter
   and a.post_id is not distinct from b.post_id and a.comment_id is not distinct from b.comment_id and a.message_id is not distinct from b.message_id
   and a.club_id is not distinct from b.club_id and a.user_id is not distinct from b.user_id;
create unique index if not exists reports_once_post on public.reports (reporter, post_id) where post_id is not null;
create unique index if not exists reports_once_comment on public.reports (reporter, comment_id) where comment_id is not null;
create unique index if not exists reports_once_message on public.reports (reporter, message_id) where message_id is not null;
create unique index if not exists reports_once_club on public.reports (reporter, club_id) where club_id is not null;
create unique index if not exists reports_once_user on public.reports (reporter, user_id) where user_id is not null and post_id is null and comment_id is null and message_id is null and club_id is null;
drop policy if exists "denuncia" on public.reports;
create policy "denuncia" on public.reports for insert to authenticated with check (
  reporter = auth.uid()
  and (post_id is null or public.can_see_post_id(post_id))
  and (message_id is null or public.is_member(public.msg_conv(message_id)))
  and (comment_id is null or exists (select 1 from public.comments c where c.id = comment_id)));

------------------------------------------------------------------
-- 5) bloquear de verdade: some seguidor, pedido e pedido de clube nos dois sentidos
------------------------------------------------------------------
create or replace function public.blocks_cleanup() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.follows where (follower = new.blocker and following = new.blocked) or (follower = new.blocked and following = new.blocker);
  delete from public.follow_requests where (requester = new.blocker and target = new.blocked) or (requester = new.blocked and target = new.blocker);
  delete from public.club_requests where (user_id = new.blocked and club_id in (select id from public.clubs where owner = new.blocker))
                                      or (user_id = new.blocker and club_id in (select id from public.clubs where owner = new.blocked));
  return new;
end $$;
drop trigger if exists blocks_cleanup on public.blocks;
create trigger blocks_cleanup after insert on public.blocks for each row execute function public.blocks_cleanup();
delete from public.follows f using public.blocks b
 where (f.follower = b.blocker and f.following = b.blocked) or (f.follower = b.blocked and f.following = b.blocker);

-- quem foi bloqueado (ou bloqueou) não manda mensagem em conversa privada que já existia
create or replace function public.dm_allowed(conv uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select c.is_group from public.conversations c where c.id = conv), false)
    or (
      not exists (select 1 from public.conversation_members m where m.conversation_id = conv and m.user_id <> auth.uid() and public.is_blocked(m.user_id, auth.uid()))
      and not exists (
        select 1 from public.conversation_members m join public.profiles p on p.id = m.user_id
        where m.conversation_id = conv and m.user_id <> auth.uid() and p.dm_policy = 'following'
          and not exists (select 1 from public.follows f where f.follower = m.user_id and f.following = auth.uid())));
$$;

------------------------------------------------------------------
-- 6) colunas travadas: notificação só muda "lida"; reação só o emoji; vínculo da conversa só leitura e silêncio
------------------------------------------------------------------
revoke update on public.notifications from anon, authenticated;
grant update (read) on public.notifications to authenticated;
revoke update on public.message_reactions from anon, authenticated;
grant update (emoji) on public.message_reactions to authenticated;
revoke update on public.conversation_members from anon, authenticated;
grant update (last_read, muted) on public.conversation_members to authenticated;

------------------------------------------------------------------
-- 7) antispam: limites por pessoa. Mensagem de erro "limite_<tabela>" (o app mostra "Calma!").
--    Quem roda como service_role / SQL Editor não é limitado. Ajuste os números na lista abaixo se achar apertado.
------------------------------------------------------------------
create index if not exists comments_user_created on public.comments (user_id, created_at desc);
create index if not exists messages_user_created on public.messages (user_id, created_at desc);
create index if not exists likes_user_created on public.likes (user_id, created_at desc);
create index if not exists reports_reporter_created on public.reports (reporter, created_at desc);
create index if not exists clubs_owner on public.clubs (owner);
create index if not exists follows_follower_created on public.follows (follower, created_at desc);

-- argumentos: coluna da pessoa, depois pares (máximo, janela em segundos)
create or replace function public.rate_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare uid uuid; i int := 1; n bigint;
begin
  if current_setting('role', true) is distinct from 'authenticated' then return new; end if;
  uid := (to_jsonb(new) ->> tg_argv[0])::uuid;
  while i + 1 <= tg_nargs - 1 loop
    execute format('select count(*) from public.%I where %I = $1 and created_at > now() - make_interval(secs => $2)', tg_table_name, tg_argv[0])
      into n using uid, tg_argv[i + 1]::int;
    if n >= tg_argv[i]::int then raise exception 'limite_%', tg_table_name; end if;
    i := i + 2;
  end loop;
  return new;
end $$;
do $$ declare r record; begin
  for r in select * from (values
    ('posts',           'user_id',   '10, 600, 40, 86400'),   -- 10 a cada 10 min, 40 por dia
    ('comments',        'user_id',   '20, 300, 200, 86400'),
    ('messages',        'user_id',   '30, 60, 1500, 86400'),
    ('likes',           'user_id',   '60, 600'),
    ('follows',         'follower',  '60, 3600, 300, 86400'),
    ('follow_requests', 'requester', '30, 3600'),
    ('club_requests',   'user_id',   '20, 3600'),
    ('clubs',           'owner',     '5, 86400'),
    ('reports',         'reporter',  '20, 3600, 60, 86400')) as v(t, c, lim) loop
    execute format('drop trigger if exists %I on public.%I', r.t || '_rate', r.t);
    execute format('create trigger %I before insert on public.%I for each row execute function public.rate_limit(%L, %s)', r.t || '_rate', r.t, r.c, r.lim);
  end loop;
end $$;

------------------------------------------------------------------
-- 8) clube: o criador não sai do próprio clube (ficaria dono sem chat); pode passar o clube para um membro
------------------------------------------------------------------
create or replace function public.club_keep_owner() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- só barra o pedido direto da pessoa (apagar conta e apagar clube passam por gatilho, com profundidade maior)
  if pg_trigger_depth() = 1 and current_setting('role', true) = 'authenticated'
     and exists (select 1 from public.clubs c where c.id = old.club_id and c.owner = old.user_id) then
    raise exception 'dono_nao_sai';
  end if;
  return old;
end $$;
drop trigger if exists club_members_keep_owner on public.club_members;
create trigger club_members_keep_owner before delete on public.club_members for each row execute function public.club_keep_owner();

create or replace function public.transfer_club(p_club uuid, p_to uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.club_owner(p_club) is distinct from auth.uid() then raise exception 'só o criador do clube pode passar o clube'; end if;
  if not exists (select 1 from public.club_members where club_id = p_club and user_id = p_to) then raise exception 'a pessoa precisa ser membro do clube'; end if;
  update public.clubs set owner = p_to where id = p_club;
end $$;
revoke execute on function public.transfer_club(uuid, uuid) from public, anon;
grant execute on function public.transfer_club(uuid, uuid) to authenticated;
