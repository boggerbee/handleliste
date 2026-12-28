-- Varehistorikk per handleliste: brukes til forslag mens man skriver inn nye varer.
-- Fylles automatisk av en trigger når varer legges til, og overlever at varer slettes.

create table public.item_history (
  list_id uuid not null references public.lists (id) on delete cascade,
  name text not null check (length(name) between 1 and 200),
  quantity text,
  use_count integer not null default 1,
  last_used timestamptz not null default now()
);

-- Én rad per vare per liste, uavhengig av store/små bokstaver.
create unique index item_history_list_name_key on public.item_history (list_id, lower(name));

alter table public.item_history enable row level security;

create policy "medlemmer ser varehistorikk" on public.item_history
  for select to authenticated using (public.is_list_member(list_id));

create policy "medlemmer kan glemme varer" on public.item_history
  for delete to authenticated using (public.is_list_member(list_id));

-- Innsetting skjer bare via triggeren under.
grant select, delete on public.item_history to authenticated;

create function public.remember_item() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.item_history (list_id, name, quantity)
  values (new.list_id, btrim(new.name), nullif(btrim(new.quantity), ''))
  on conflict (list_id, lower(name)) do update
    set name = excluded.name,
        quantity = coalesce(excluded.quantity, public.item_history.quantity),
        use_count = public.item_history.use_count + 1,
        last_used = now();
  return new;
end;
$$;

revoke execute on function public.remember_item() from public, anon, authenticated;

create trigger remember_item after insert on public.items
  for each row execute function public.remember_item();

-- Ta med varer som allerede ligger i listene.
insert into public.item_history (list_id, name, quantity, use_count, last_used)
select distinct on (list_id, lower(btrim(name)))
  list_id, btrim(name), nullif(btrim(quantity), ''),
  count(*) over (partition by list_id, lower(btrim(name))),
  max(updated_at) over (partition by list_id, lower(btrim(name)))
from public.items
where length(btrim(name)) between 1 and 200
order by list_id, lower(btrim(name)), updated_at desc;
