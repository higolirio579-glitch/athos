-- ATHOS: números de uso para o painel de moderação (Moderação → Números).
-- SÓ CONTAGENS: nenhum nome, e-mail, treino ou refeição sai daqui, e o app não manda nada novo.
-- Usa o que já existe: user_data (quem gravou algo e quando), activity_log e ai_usage.
-- Quem lê: qualquer moderador (is_mod). Pode rodar de novo.
create or replace function public.mod_stats2() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  tz constant text := 'America/Sao_Paulo';
  hoje date := (now() at time zone tz)::date;
begin
  if not public.is_mod() then raise exception 'sem_permissao'; end if;
  return jsonb_build_object(
    -- "ativo" = a pessoa gravou algo na conta (treino, refeição, água, peso) no período
    'ativos_hoje', (select count(distinct user_id) from public.user_data where (updated_at at time zone tz)::date = hoje),
    'ativos_7d', (select count(distinct user_id) from public.user_data where (updated_at at time zone tz)::date > hoje - 7),
    'ativos_30d', (select count(distinct user_id) from public.user_data where (updated_at at time zone tz)::date > hoje - 30),
    'treinos_7d', (select count(*) from public.activity_log where kind in ('workout', 'checkin') and day > hoje - 7),
    'corridas_7d', (select count(*) from public.activity_log where kind in ('run', 'walk', 'bike') and day > hoje - 7),
    'ia_usos_7d', (select coalesce(sum(n), 0) from public.ai_usage where day > hoje - 7),
    -- das contas criadas de 8 a 14 dias atrás, quantas voltaram a gravar algo nos últimos 7 dias
    'volta_7d_pct', (select case when count(*) = 0 then null else round(100.0 * count(*) filter (where exists (
          select 1 from public.user_data d where d.user_id = p.id and (d.updated_at at time zone tz)::date > hoje - 7)) / count(*)) end
        from public.profiles p where (p.created_at at time zone tz)::date between hoje - 14 and hoje - 8),
    'volta_7d_base', (select count(*) from public.profiles p where (p.created_at at time zone tz)::date between hoje - 14 and hoje - 8),
    'ativos_por_dia', (select coalesce(jsonb_agg(jsonb_build_object('d', d, 'n', n) order by d), '[]'::jsonb) from (
        select (updated_at at time zone tz)::date as d, count(distinct user_id) as n from public.user_data
        where (updated_at at time zone tz)::date > hoje - 14 group by 1) s)
  );
end $$;
revoke execute on function public.mod_stats2() from public, anon;
grant execute on function public.mod_stats2() to authenticated;
