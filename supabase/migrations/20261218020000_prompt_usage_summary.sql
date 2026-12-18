-- Prompt usage summary for one agency, or one business inside it.
-- Agency members see runs, concepts and credits. Only platform admins also get our real dollar cost and margin.
create or replace function public.prompt_usage(p_ws uuid, p_brand uuid default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  is_admin boolean := private.is_platform_admin();
  per_credit numeric;
  out jsonb;
begin
  if not (is_admin or private.is_workspace_member(p_ws)) then
    raise exception 'Not allowed';
  end if;
  select l.pack_price_cents / 100.0 / greatest(l.pack_credits, 1) into per_credit from public.platform_limits l limit 1;

  with runs as (
    select r.id, r.brand_id, r.created_at, r.credits, r.concept_count,
      count(c.id) filter (where c.status = 'complete') as done,
      count(c.id) filter (where c.status = 'failed') as failed
    from public.prompt_runs r
    left join public.prompt_concepts c on c.run_id = r.id
    where r.workspace_id = p_ws and (p_brand is null or r.brand_id = p_brand) and r.engine like 'v1%'
    group by r.id
  ),
  per_run as (
    select r.*, (r.credits / greatest(r.concept_count, 1)) * r.done as used,
      (select coalesce(sum(pc.cost_usd), 0) from public.prompt_costs pc where pc.run_id = r.id) as cost
    from runs r
  ),
  scans as (
    select coalesce(sum(pc.cost_usd), 0) as cost
    from public.prompt_costs pc
    join public.site_snapshots s on s.id = pc.snapshot_id
    where s.workspace_id = p_ws and (p_brand is null or s.brand_id = p_brand) and pc.run_id is null
  ),
  extras as (
    select coalesce(sum(pc.cost_usd), 0) as cost
    from public.prompt_costs pc
    where p_brand is null and pc.workspace_id = p_ws and pc.run_id is null and pc.snapshot_id is null
  ),
  by_brand as (
    select b.id as brand_id, b.name, count(p.id) as runs, coalesce(sum(p.done), 0) as concepts, coalesce(sum(p.used), 0) as credits_used,
      max(p.created_at) as last_run_at, coalesce(sum(p.cost), 0) as cost
    from per_run p join public.brands b on b.id = p.brand_id
    group by b.id, b.name
  )
  select jsonb_build_object(
    'admin', is_admin,
    'totals', jsonb_build_object(
      'runs', (select count(*) from per_run),
      'concepts', (select coalesce(sum(done), 0) from per_run),
      'failed', (select coalesce(sum(failed), 0) from per_run),
      'credits_used', (select coalesce(sum(used), 0) from per_run),
      'last_run_at', (select max(created_at) from per_run)
    ) || case when is_admin then jsonb_build_object(
      'cost_usd', round((select coalesce(sum(cost), 0) from per_run) + (select cost from scans) + (select cost from extras), 4),
      'worth_usd', round((select coalesce(sum(used), 0) from per_run) * coalesce(per_credit, 0), 2),
      'per_credit_usd', per_credit
    ) else '{}'::jsonb end,
    'brands', case when p_brand is not null then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('brand_id', brand_id, 'name', name, 'runs', runs, 'concepts', concepts, 'credits_used', credits_used, 'last_run_at', last_run_at)
        || case when is_admin then jsonb_build_object('cost_usd', round(cost, 4), 'worth_usd', round(credits_used * coalesce(per_credit, 0), 2)) else '{}'::jsonb end
        order by last_run_at desc)
      from by_brand), '[]'::jsonb) end
  ) into out;
  return out;
end $$;
revoke execute on function public.prompt_usage(uuid, uuid) from public, anon;
grant execute on function public.prompt_usage(uuid, uuid) to authenticated;
