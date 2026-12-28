import { useEffect } from 'react';

import { useRealtimeQuery } from '@/hooks/use-realtime-query';
import { useUserId } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import type {
  AppNotification,
  Item,
  ItemHistory,
  Meal,
  MealIngredient,
  MealPlan,
  Member,
  Profile,
  ShareTarget,
  ShoppingList,
} from '@/lib/types';

/** Tabellnavn og tekster for de to typene som kan deles. */
export const TARGETS = {
  list: {
    table: 'lists',
    membersTable: 'list_members',
    fk: 'list_id',
    noun: 'handlelista',
    rpcArg: 'p_list_id',
  },
  meal_plan: {
    table: 'meal_plans',
    membersTable: 'meal_plan_members',
    fk: 'meal_plan_id',
    noun: 'måltidsplanen',
    rpcArg: 'p_meal_plan_id',
  },
} as const;

const ids = <T extends { id: string }>(rows: T[]) => rows.map((r) => r.id);

export type WithMembers<T> = T & { members: Member[] };

/** Handlelister eller måltidsplaner brukeren er medlem av, med medlemmene. */
export function useCollections(type: 'list'): ReturnType<typeof useRealtimeQuery<WithMembers<ShoppingList>[]>>;
export function useCollections(type: 'meal_plan'): ReturnType<typeof useRealtimeQuery<WithMembers<MealPlan>[]>>;
export function useCollections(type: ShareTarget) {
  const userId = useUserId();
  const t = TARGETS[type];
  return useRealtimeQuery<WithMembers<ShoppingList | MealPlan>[]>({
    key: `${t.table}:${userId}`,
    fetcher: async () => {
      const { data, error } = await supabase
        .from(t.table)
        .select(`*, members:${t.membersTable}(user_id, role, profiles(display_name))`)
        .order('created_at');
      if (error) throw error;
      return data as unknown as WithMembers<ShoppingList | MealPlan>[];
    },
    // Ufiltrert: RLS gjør at vi bare får hendelser for medlemmer av våre egne lister/planer.
    sources: [{ table: t.table }, { table: t.membersTable }],
    idsOf: ids,
  });
}

export function useCollection(type: ShareTarget, id: string) {
  const t = TARGETS[type];
  return useRealtimeQuery<ShoppingList | MealPlan | null>({
    key: `${t.table}:one:${id}`,
    fetcher: async () => {
      const { data, error } = await supabase.from(t.table).select('*').eq('id', id).maybeSingle();
      if (error) throw error;
      return data;
    },
    sources: [{ table: t.table, filter: `id=eq.${id}` }],
    idsOf: (row) => (row ? [row.id] : []),
  });
}

/** Varehistorikk for forslag. Hentes på nytt når noen legger til varer i lista. */
export function useItemHistory(listId: string) {
  return useRealtimeQuery<ItemHistory[]>({
    key: `item_history:${listId}`,
    fetcher: async () => {
      const { data, error } = await supabase
        .from('item_history')
        .select('*')
        .eq('list_id', listId)
        .order('use_count', { ascending: false })
        .limit(1000);
      if (error) throw error;
      return data;
    },
    sources: [{ table: 'items', filter: `list_id=eq.${listId}` }],
  });
}

export async function forgetItem(listId: string, name: string) {
  const { error } = await supabase.from('item_history').delete().eq('list_id', listId).eq('name', name);
  if (error) throw error;
}

export function useItems(listId: string) {
  return useRealtimeQuery<Item[]>({
    key: `items:${listId}`,
    fetcher: async () => {
      const { data, error } = await supabase.from('items').select('*').eq('list_id', listId).order('position');
      if (error) throw error;
      return data;
    },
    sources: [{ table: 'items', filter: `list_id=eq.${listId}` }],
    idsOf: ids,
  });
}

export function useMembers(type: ShareTarget, id: string) {
  const t = TARGETS[type];
  return useRealtimeQuery<Member[]>({
    key: `${t.membersTable}:${id}`,
    fetcher: async () => {
      const { data, error } = await supabase
        .from(t.membersTable)
        .select('user_id, role, profiles(display_name)')
        .eq(t.fk, id)
        .order('created_at');
      if (error) throw error;
      return data as unknown as Member[];
    },
    // Medlemstabellene har sammensatt nøkkel (ingen id), så slettinger gir alltid ny henting.
    sources: [{ table: t.membersTable, filter: `${t.fk}=eq.${id}` }],
  });
}

/** Personer man allerede deler en liste eller plan med (RLS på profiles avgrenser til disse). */
export function useKnownPeople() {
  const userId = useUserId();
  return useRealtimeQuery<Profile[]>({
    key: `known_people:${userId}`,
    fetcher: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, display_name')
        .neq('id', userId)
        .order('display_name');
      if (error) throw error;
      return data;
    },
    sources: [{ table: 'list_members' }, { table: 'meal_plan_members' }],
  });
}

/** Legger en kjent person direkte til; de får et varsel i appen. */
export async function addMember(type: ShareTarget, id: string, userId: string) {
  const { error } = await supabase.rpc('add_member', { p_user_id: userId, [TARGETS[type].rpcArg]: id });
  if (error) throw error;
}

/** Uleste varsler for innlogget bruker. */
export function useNotifications() {
  const userId = useUserId();
  return useRealtimeQuery<AppNotification[]>({
    key: `notifications:${userId}`,
    fetcher: async () => {
      const { data, error } = await supabase
        .from('notifications')
        .select(
          'id, created_at, list_id, meal_plan_id, actor:profiles!notifications_actor_id_fkey(display_name), list:lists(name), meal_plan:meal_plans(name)',
        )
        .is('read_at', null)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data as unknown as AppNotification[];
    },
    sources: [{ table: 'notifications', filter: `user_id=eq.${userId}` }],
    idsOf: ids,
  });
}

export async function markNotificationsRead(ids: string[]) {
  if (ids.length === 0) return;
  const { error } = await supabase.from('notifications').update({ read_at: new Date().toISOString() }).in('id', ids);
  if (error) throw error;
}

/** Markerer varsler om en bestemt liste/plan som lest når man åpner den. */
export function useMarkSeen(type: ShareTarget, id: string) {
  useEffect(() => {
    void supabase
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq(TARGETS[type].fk, id)
      .is('read_at', null);
  }, [type, id]);
}

export type MealWithCount = Meal & { meal_ingredients: { count: number }[] };

export function useWeekMeals(planId: string, from: string, to: string) {
  return useRealtimeQuery<MealWithCount[]>({
    key: `meals:${planId}:${from}`,
    fetcher: async () => {
      const { data, error } = await supabase
        .from('meals')
        .select('*, meal_ingredients(count)')
        .eq('meal_plan_id', planId)
        .gte('date', from)
        .lte('date', to);
      if (error) throw error;
      return data as MealWithCount[];
    },
    sources: [{ table: 'meals', filter: `meal_plan_id=eq.${planId}` }],
    idsOf: ids,
  });
}

export async function fetchMeal(planId: string, date: string) {
  const { data, error } = await supabase
    .from('meals')
    .select('*, meal_ingredients(*)')
    .eq('meal_plan_id', planId)
    .eq('date', date)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const { meal_ingredients, ...meal } = data as Meal & { meal_ingredients: MealIngredient[] };
  return {
    meal: meal as Meal,
    ingredients: [...meal_ingredients].sort((a, b) => a.position - b.position),
  };
}

export async function addIngredientsToList(mealIds: string[], listId: string): Promise<number> {
  const { data, error } = await supabase.rpc('add_meal_ingredients_to_list', {
    p_meal_ids: mealIds,
    p_list_id: listId,
  });
  if (error) throw error;
  return data as number;
}
