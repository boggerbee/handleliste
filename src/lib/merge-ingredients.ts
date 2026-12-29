import { addQuantities } from '@/lib/quantity';

type Ingredient = { name: string; quantity: string | null };
type ListItem = { id: string; name: string; quantity: string | null };

const MAX_QUANTITY = 50; // samme grense som i databasen

const keyOf = (name: string) => name.trim().toLocaleLowerCase('nb');

/**
 * Regner ut hva som skal skje når ingredienser legges i en handleliste:
 * like ingredienser (også fra flere måltider) slås sammen, og står varen allerede
 * uavhuket på lista, legges mengden til på den i stedet for å lage en ny rad.
 */
export function planIngredientMerge(ingredients: Ingredient[], uncheckedItems: ListItem[]) {
  const existing = new Map<string, { id: string; quantity: string | null; changed: boolean }>();
  for (const item of uncheckedItems) {
    const key = keyOf(item.name);
    if (!existing.has(key)) existing.set(key, { id: item.id, quantity: item.quantity, changed: false });
  }
  const inserts = new Map<string, Ingredient>();
  const extra: Ingredient[] = []; // ble for lange til å slås sammen

  for (const ing of ingredients) {
    const name = ing.name.trim();
    if (!name) continue;
    const key = keyOf(name);
    const quantity = ing.quantity?.trim() || null;

    const onList = existing.get(key);
    if (onList) {
      const merged = addQuantities(onList.quantity, quantity);
      if (merged.length <= MAX_QUANTITY) {
        onList.quantity = merged;
        onList.changed = true;
        continue;
      }
    }
    const pending = inserts.get(key);
    if (pending) {
      const merged = addQuantities(pending.quantity, quantity);
      if (merged.length <= MAX_QUANTITY) {
        pending.quantity = merged;
        continue;
      }
    }
    if (pending || onList) extra.push({ name, quantity });
    else inserts.set(key, { name, quantity });
  }

  return {
    inserts: [...inserts.values(), ...extra],
    updates: [...existing.values()].filter((e) => e.changed).map(({ id, quantity }) => ({ id, quantity: quantity! })),
  };
}
