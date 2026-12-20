-- Handleliste + måltidsplan: skjema, tilgangsregler (RLS) og RPC-er.

-------------------------------------------------------------------------------
-- Tabeller
-------------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 50),
  created_at timestamptz not null default now()
);

create table public.lists (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 100),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.list_members (
  list_id uuid not null references public.lists (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  created_at timestamptz not null default now(),
  primary key (list_id, user_id)
);
create index list_members_user_idx on public.list_members (user_id);

create table public.items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.lists (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  quantity text check (char_length(quantity) <= 50),
  checked boolean not null default false,
  checked_by uuid references public.profiles (id) on delete set null,
  position double precision not null default extract(epoch from clock_timestamp()),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index items_list_idx on public.items (list_id);

create table public.meal_plans (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 100),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.meal_plan_members (
  meal_plan_id uuid not null references public.meal_plans (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  created_at timestamptz not null default now(),
  primary key (meal_plan_id, user_id)
);
create index meal_plan_members_user_idx on public.meal_plan_members (user_id);

create table public.meals (
  id uuid primary key default gen_random_uuid(),
  meal_plan_id uuid not null references public.meal_plans (id) on delete cascade,
  date date not null,
  title text not null default '' check (char_length(title) <= 200),
  description text check (char_length(description) <= 5000),
  recipe_url text check (recipe_url is null or recipe_url ~* '^https?://\S+$'),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (meal_plan_id, date)
);

create table public.meal_ingredients (
  id uuid primary key default gen_random_uuid(),
  meal_id uuid not null references public.meals (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  quantity text check (char_length(quantity) <= 50),
  position integer not null default 0
);
create index meal_ingredients_meal_idx on public.meal_ingredients (meal_id);

create table public.invites (
  code text primary key,
  list_id uuid references public.lists (id) on delete cascade,
  meal_plan_id uuid references public.meal_plans (id) on delete cascade,
  created_by uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  check (num_nonnulls(list_id, meal_plan_id) = 1)
);

-------------------------------------------------------------------------------
-- Hjelpefunksjoner (security definer for å unngå rekursive RLS-sjekker)
-------------------------------------------------------------------------------

create function public.is_list_member(p_list_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.list_members
    where list_id = p_list_id and user_id = auth.uid()
  );
$$;

create function public.is_meal_plan_member(p_meal_plan_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.meal_plan_members
    where meal_plan_id = p_meal_plan_id and user_id = auth.uid()
  );
$$;

create function public.can_access_meal(p_meal_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.meals m
    join public.meal_plan_members pm on pm.meal_plan_id = m.meal_plan_id
    where m.id = p_meal_id and pm.user_id = auth.uid()
  );
$$;

-- Sant hvis innlogget bruker er p_user selv, eller deler en liste/plan med p_user.
create function public.shares_group_with(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_user = auth.uid()
    or exists (
      select 1 from public.list_members a
      join public.list_members b on a.list_id = b.list_id
      where a.user_id = auth.uid() and b.user_id = p_user
    )
    or exists (
      select 1 from public.meal_plan_members a
      join public.meal_plan_members b on a.meal_plan_id = b.meal_plan_id
      where a.user_id = auth.uid() and b.user_id = p_user
    );
$$;

-------------------------------------------------------------------------------
-- Triggere
-------------------------------------------------------------------------------

-- Ny bruker -> profil
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, split_part(new.email, '@', 1));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Eier blir automatisk medlem
create function public.add_list_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.list_members (list_id, user_id, role) values (new.id, new.owner_id, 'owner');
  return new;
end;
$$;

create trigger on_list_created
  after insert on public.lists
  for each row execute function public.add_list_owner();

create function public.add_meal_plan_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.meal_plan_members (meal_plan_id, user_id, role) values (new.id, new.owner_id, 'owner');
  return new;
end;
$$;

create trigger on_meal_plan_created
  after insert on public.meal_plans
  for each row execute function public.add_meal_plan_owner();

-- updated_at
create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger items_touch before update on public.items
  for each row execute function public.touch_updated_at();
create trigger meals_touch before update on public.meals
  for each row execute function public.touch_updated_at();

-------------------------------------------------------------------------------
-- RLS
-------------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.lists enable row level security;
alter table public.list_members enable row level security;
alter table public.items enable row level security;
alter table public.meal_plans enable row level security;
alter table public.meal_plan_members enable row level security;
alter table public.meals enable row level security;
alter table public.meal_ingredients enable row level security;
alter table public.invites enable row level security;

-- profiles
create policy "se profiler man deler noe med" on public.profiles
  for select to authenticated using (public.shares_group_with(id));
create policy "oppdatere egen profil" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- lists
create policy "medlemmer ser lister" on public.lists
  for select to authenticated using (owner_id = auth.uid() or public.is_list_member(id));
create policy "opprette egne lister" on public.lists
  for insert to authenticated with check (owner_id = auth.uid());
create policy "medlemmer endrer navn" on public.lists
  for update to authenticated using (public.is_list_member(id)) with check (public.is_list_member(id));
create policy "eier sletter liste" on public.lists
  for delete to authenticated using (owner_id = auth.uid());

-- list_members (innsetting skjer kun via trigger/RPC)
create policy "medlemmer ser medlemmer" on public.list_members
  for select to authenticated using (public.is_list_member(list_id));
create policy "forlate eller fjerne medlem" on public.list_members
  for delete to authenticated using (
    role <> 'owner' and (
      user_id = auth.uid()
      or exists (select 1 from public.lists l where l.id = list_id and l.owner_id = auth.uid())
    )
  );

-- items
create policy "medlemmer håndterer varer" on public.items
  for all to authenticated
  using (public.is_list_member(list_id))
  with check (public.is_list_member(list_id));

-- meal_plans
create policy "medlemmer ser planer" on public.meal_plans
  for select to authenticated using (owner_id = auth.uid() or public.is_meal_plan_member(id));
create policy "opprette egne planer" on public.meal_plans
  for insert to authenticated with check (owner_id = auth.uid());
create policy "medlemmer endrer navn på plan" on public.meal_plans
  for update to authenticated using (public.is_meal_plan_member(id)) with check (public.is_meal_plan_member(id));
create policy "eier sletter plan" on public.meal_plans
  for delete to authenticated using (owner_id = auth.uid());

-- meal_plan_members
create policy "medlemmer ser planmedlemmer" on public.meal_plan_members
  for select to authenticated using (public.is_meal_plan_member(meal_plan_id));
create policy "forlate eller fjerne planmedlem" on public.meal_plan_members
  for delete to authenticated using (
    role <> 'owner' and (
      user_id = auth.uid()
      or exists (select 1 from public.meal_plans p where p.id = meal_plan_id and p.owner_id = auth.uid())
    )
  );

-- meals / meal_ingredients
create policy "medlemmer håndterer måltider" on public.meals
  for all to authenticated
  using (public.is_meal_plan_member(meal_plan_id))
  with check (public.is_meal_plan_member(meal_plan_id));

create policy "medlemmer håndterer ingredienser" on public.meal_ingredients
  for all to authenticated
  using (public.can_access_meal(meal_id))
  with check (public.can_access_meal(meal_id));

-- invites: lesbare for medlemmer; opprettes via create_invite(), brukes via join_by_code()
create policy "medlemmer ser invitasjoner" on public.invites
  for select to authenticated using (
    (list_id is not null and public.is_list_member(list_id))
    or (meal_plan_id is not null and public.is_meal_plan_member(meal_plan_id))
  );
create policy "medlemmer sletter invitasjoner" on public.invites
  for delete to authenticated using (
    (list_id is not null and public.is_list_member(list_id))
    or (meal_plan_id is not null and public.is_meal_plan_member(meal_plan_id))
  );

-------------------------------------------------------------------------------
-- RPC-er
-------------------------------------------------------------------------------

-- Lager en invitasjonskode (8 tegn uten forvekslbare tegn) for en liste eller plan.
create function public.create_invite(p_list_id uuid default null, p_meal_plan_id uuid default null)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
  i int;
begin
  if auth.uid() is null then
    raise exception 'Ikke innlogget';
  end if;
  if num_nonnulls(p_list_id, p_meal_plan_id) <> 1 then
    raise exception 'Oppgi enten liste eller måltidsplan';
  end if;
  if p_list_id is not null and not public.is_list_member(p_list_id) then
    raise exception 'Ingen tilgang til lista';
  end if;
  if p_meal_plan_id is not null and not public.is_meal_plan_member(p_meal_plan_id) then
    raise exception 'Ingen tilgang til måltidsplanen';
  end if;

  loop
    v_code := '';
    for i in 1..8 loop
      v_code := v_code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    begin
      insert into public.invites (code, list_id, meal_plan_id, created_by)
      values (v_code, p_list_id, p_meal_plan_id, auth.uid());
      exit;
    exception when unique_violation then
      -- prøv en ny kode
    end;
  end loop;
  return v_code;
end;
$$;

-- Blir med i lista/planen som koden peker på. Returnerer {type, id}.
create function public.join_by_code(p_code text)
returns json
language plpgsql security definer set search_path = '' as $$
declare
  inv public.invites;
begin
  if auth.uid() is null then
    raise exception 'Ikke innlogget';
  end if;

  select * into inv from public.invites
  where code = upper(btrim(p_code)) and expires_at > now();
  if not found then
    raise exception 'Ugyldig eller utløpt kode';
  end if;

  if inv.list_id is not null then
    insert into public.list_members (list_id, user_id) values (inv.list_id, auth.uid())
    on conflict do nothing;
    return json_build_object('type', 'list', 'id', inv.list_id);
  else
    insert into public.meal_plan_members (meal_plan_id, user_id) values (inv.meal_plan_id, auth.uid())
    on conflict do nothing;
    return json_build_object('type', 'meal_plan', 'id', inv.meal_plan_id);
  end if;
end;
$$;

-- Kopierer ingredienser fra ett eller flere måltider inn i en handleliste.
-- Hopper over varer som allerede står uavhuket på lista (samme navn, uavhengig av store/små bokstaver).
-- Kjører som innlogget bruker, så RLS gjelder for både lesing og skriving.
create function public.add_meal_ingredients_to_list(p_meal_ids uuid[], p_list_id uuid)
returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  v_count integer;
begin
  if not public.is_list_member(p_list_id) then
    raise exception 'Ingen tilgang til lista';
  end if;

  insert into public.items (list_id, name, quantity, position)
  select p_list_id, src.name, src.quantity,
         extract(epoch from clock_timestamp()) + src.rn * 0.001
  from (
    select distinct on (lower(btrim(mi.name)))
      btrim(mi.name) as name,
      mi.quantity,
      row_number() over (order by m.date, mi.position) as rn
    from public.meal_ingredients mi
    join public.meals m on m.id = mi.meal_id
    where mi.meal_id = any (p_meal_ids)
    order by lower(btrim(mi.name)), m.date, mi.position
  ) src
  where not exists (
    select 1 from public.items it
    where it.list_id = p_list_id
      and not it.checked
      and lower(btrim(it.name)) = lower(src.name)
  );

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- Kun innloggede brukere skal kunne kalle RPC-ene
revoke execute on function public.create_invite(uuid, uuid) from public, anon;
revoke execute on function public.join_by_code(text) from public, anon;
revoke execute on function public.add_meal_ingredients_to_list(uuid[], uuid) from public, anon;
grant execute on function public.create_invite(uuid, uuid) to authenticated;
grant execute on function public.join_by_code(text) to authenticated;
grant execute on function public.add_meal_ingredients_to_list(uuid[], uuid) to authenticated;

-------------------------------------------------------------------------------
-- Sanntid
-------------------------------------------------------------------------------

alter publication supabase_realtime add table
  public.lists, public.list_members, public.items,
  public.meal_plans, public.meal_plan_members, public.meals, public.meal_ingredients;
