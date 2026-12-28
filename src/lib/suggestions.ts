import type { ItemHistory } from '@/lib/types';

const normalize = (s: string) => s.trim().toLocaleLowerCase('nb');

/**
 * Forslag fra varehistorikken som matcher det brukeren skriver.
 * Rangering: starter med teksten > et ord starter med teksten > inneholder teksten,
 * deretter mest brukt og sist brukt. Varer som allerede står uavhuket på lista hoppes over.
 */
export function suggestItems(history: ItemHistory[], query: string, alreadyOnList: string[], limit = 6): ItemHistory[] {
  const q = normalize(query);
  if (!q) return [];
  const skip = new Set(alreadyOnList.map(normalize));
  const scored: { item: ItemHistory; rank: number }[] = [];
  for (const item of history) {
    const name = normalize(item.name);
    if (skip.has(name)) continue;
    let rank: number;
    if (name.startsWith(q)) rank = 0;
    else if (name.split(/[\s\-/]+/).some((word) => word.startsWith(q))) rank = 1;
    else if (name.includes(q)) rank = 2;
    else continue;
    scored.push({ item, rank });
  }
  scored.sort(
    (a, b) =>
      a.rank - b.rank || b.item.use_count - a.item.use_count || b.item.last_used.localeCompare(a.item.last_used),
  );
  return scored.slice(0, limit).map((s) => s.item);
}
