-- Eksplisitt API-tilgang for innloggede brukere.
-- Nyere Supabase-prosjekter eksponerer ikke nye tabeller automatisk via Data API.
-- Hvilke rader man faktisk ser/endrer styres fortsatt av RLS-reglene i init-migreringen.
-- `anon` får ingen tilgang: alt i appen krever innlogging.

grant usage on schema public to authenticated;

grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.lists to authenticated;
grant select, delete on public.list_members to authenticated;
grant select, insert, update, delete on public.items to authenticated;
grant select, insert, update, delete on public.meal_plans to authenticated;
grant select, delete on public.meal_plan_members to authenticated;
grant select, insert, update, delete on public.meals to authenticated;
grant select, insert, update, delete on public.meal_ingredients to authenticated;
grant select, delete on public.invites to authenticated;

-- Hjelpefunksjonene brukes inne i RLS-reglene og må kunne kjøres av innloggede brukere.
-- De avslører bare innlogget brukers egne medlemskap.
revoke execute on function public.is_list_member(uuid) from public, anon;
revoke execute on function public.is_meal_plan_member(uuid) from public, anon;
revoke execute on function public.can_access_meal(uuid) from public, anon;
revoke execute on function public.shares_group_with(uuid) from public, anon;
grant execute on function public.is_list_member(uuid) to authenticated;
grant execute on function public.is_meal_plan_member(uuid) to authenticated;
grant execute on function public.can_access_meal(uuid) to authenticated;
grant execute on function public.shares_group_with(uuid) to authenticated;

-- Triggerfunksjoner skal ikke kunne kalles via API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.add_list_owner() from public, anon, authenticated;
revoke execute on function public.add_meal_plan_owner() from public, anon, authenticated;
revoke execute on function public.touch_updated_at() from public, anon, authenticated;
