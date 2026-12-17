-- Server-side jobs and the database console (no signed-in user) may set billing fields too.
create or replace function private.guard_agency_billing()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.is_platform_admin() or (select auth.uid()) is null then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.billing_status := 'pending';
    new.plan := 'standard';
    new.pitch_limit := null;
  else
    new.billing_status := old.billing_status;
    new.plan := old.plan;
    new.pitch_limit := old.pitch_limit;
  end if;
  return new;
end $$;
revoke execute on function private.guard_agency_billing() from public, anon, authenticated;
