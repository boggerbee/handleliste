import { useEffect } from 'react';

import { useRealtimeQuery } from '@/hooks/use-realtime-query';
import { useUserId } from '@/lib/auth';
import { planIngredientMerge } from '@/lib/merge-ingredients';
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
/** Antall uavhukede varer ligger i open_items[0].count (bare for handlelister). */
export type ListOverview = WithMembers<ShoppingList> & { open_items?: { count: number }[] };

/** Handlelister eller måltidsplaner brukeren er medlem av, med medlemmene (og antall varer for lister). */
export function useCollections(type: 'list'): ReturnType<typeof useRealtimeQuery<ListOverview[]>>;
export function useCollections(type: 'meal_plan'): ReturnType<typeof useRealtimeQuery<WithMembers<MealPlan>[]>>;
export function useCollections(type: ShareTarget) {
  const userId = useUserId();
  const t = TARGETS[type];
  return useRealtimeQuery<WithMembers<ShoppingList | MealPlan>[]>({
    key: `${t.table}:${userId}`,
    fetcher: async () => {
      const members = `members:${t.membersTable}(user_id, role, profiles(display_name))`;
      const query =
        type === 'list'
          ? supabase
              .from(t.table)
              .select(`*, ${members}, open_items:items(count)`)
              .eq('open_items.checked', false)
          : supabase.from(t.table).select(`*, ${members}`);
      const { data, error } = await query.order('created_at');
      if (error) throw error;
      return data as unknown as WithMembers<ShoppingList | MealPlan>[];
    },
    // Ufiltrert: RLS gjør at vi bare får hendelser for medlemmer av våre egne lister/planer.
    sources: [
      { table: t.table },
      { table: t.membersTable },
      // Antall varer: endringer i varene i våre lister (slettinger kan ikke filtreres).
      ...(type === 'list' ? [{ table: 'items', refetchOnAnyDelete: true }] : []),
    ],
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

/**
 * Legger ingrediensene fra måltidene i en handleliste. Like varer slås sammen, og mengden
 * legges til på varer som allerede står uavhuket på lista. RLS gjelder for alle spørringene.
 */
export async function addIngredientsToList(
  mealIds: string[],
  listId: string,
): Promise<{ added: number; updated: number }> {
  const [ingRes, itemRes] = await Promise.all([
    supabase.from('meal_ingredients').select('name, quantity, position, meals!inner(date)').in('meal_id', mealIds),
    supabase.from('items').select('id, name, quantity').eq('list_id', listId).eq('checked', false),
  ]);
  if (ingRes.error) throw ingRes.error;
  if (itemRes.error) throw itemRes.error;

  // Samme rekkefølge som i måltidsplanen: dag for dag, så rekkefølgen i oppskriften.
  const ingredients = (ingRes.data as unknown as (MealIngredient & { meals: { date: string } })[]).sort(
    (a, b) => a.meals.date.localeCompare(b.meals.date) || a.position - b.position,
  );
  const { inserts, updates } = planIngredientMerge(ingredients, itemRes.data);

  for (const u of updates) {
    const { error } = await supabase.from('items').update({ quantity: u.quantity }).eq('id', u.id);
    if (error) throw error;
  }
  if (inserts.length > 0) {
    const base = Date.now() / 1000;
    const { error } = await supabase
      .from('items')
      .insert(inserts.map((i, n) => ({ list_id: listId, name: i.name, quantity: i.quantity, position: base + n * 0.001 })));
    if (error) throw error;
  }
  return { added: inserts.length, updated: updates.length };
}
