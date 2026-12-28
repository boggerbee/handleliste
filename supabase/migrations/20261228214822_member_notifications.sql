-- Legg til personer man allerede deler noe med direkte (uten invitasjonskode),
-- og gi dem et varsel i appen om at de er lagt til.

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  list_id uuid references public.lists (id) on delete cascade,
  meal_plan_id uuid references public.meal_plans (id) on delete cascade,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  check (num_nonnulls(list_id, meal_plan_id) = 1)
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_actor_idx on public.notifications (actor_id);
create index notifications_list_idx on public.notifications (list_id);
create index notifications_meal_plan_idx on public.notifications (meal_plan_id);

alter table public.notifications enable row level security;

-- Varsler opprettes bare av add_member(). Mottakeren kan lese, markere som lest og slette egne.
create policy "se egne varsler" on public.notifications
  for select to authenticated using (user_id = (select auth.uid()));
create policy "markere egne varsler som lest" on public.notifications
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "slette egne varsler" on public.notifications
  for delete to authenticated using (user_id = (select auth.uid()));

grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

alter publication supabase_realtime add table public.notifications;

-- Legger p_user_id til i en liste eller plan som innlogget bruker er medlem av.
-- Bare personer man allerede deler en liste/plan med kan legges til slik; andre må inviteres med kode.
-- Returnerer true hvis personen ble lagt til, false hvis de allerede var med.
create function public.add_member(p_user_id uuid, p_list_id uuid default null, p_meal_plan_id uuid default null)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_added integer;
begin
  if auth.uid() is null then
    raise exception 'Ikke innlogget';
  end if;
  if num_nonnulls(p_list_id, p_meal_plan_id) <> 1 then
    raise exception 'Oppgi enten liste eller måltidsplan';
  end if;
  if p_user_id is null or p_user_id = auth.uid() or not public.shares_group_with(p_user_id) then
    raise exception 'Du kan bare legge til personer du allerede deler noe med';
  end if;

  if p_list_id is not null then
    if not public.is_list_member(p_list_id) then
      raise exception 'Ingen tilgang til lista';
    end if;
    insert into public.list_members (list_id, user_id) values (p_list_id, p_user_id)
    on conflict do nothing;
  else
    if not public.is_meal_plan_member(p_meal_plan_id) then
      raise exception 'Ingen tilgang til måltidsplanen';
    end if;
    insert into public.meal_plan_members (meal_plan_id, user_id) values (p_meal_plan_id, p_user_id)
    on conflict do nothing;
  end if;

  get diagnostics v_added = row_count;
  if v_added > 0 then
    insert into public.notifications (user_id, actor_id, list_id, meal_plan_id)
    values (p_user_id, auth.uid(), p_list_id, p_meal_plan_id);
  end if;
  return v_added > 0;
end;
$$;

revoke execute on function public.add_member(uuid, uuid, uuid) from public, anon;
grant execute on function public.add_member(uuid, uuid, uuid) to authenticated;
