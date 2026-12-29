/**
 * Leser en oppskriftsside: forhåndsvisningsbilde (og:image, twitter:image eller «image» i JSON-LD)
 * og ingredienslista (recipeIngredient i schema.org/Recipe). Rene funksjoner uten avhengigheter,
 * slik at de deles mellom appen (native) og Edge Function `recipe-image` (web).
 */

export type RecipeInfo = { image: string | null; ingredients: string[] };

const MAX_INGREDIENTS = 100;
const MAX_INGREDIENT_LENGTH = 200;

export function extractRecipe(html: string, baseUrl: string): RecipeInfo {
  return { image: extractRecipeImage(html, baseUrl), ingredients: extractIngredients(html) };
}

/** Ingrediensene fra første schema.org/Recipe i sidens JSON-LD, ryddet og uten duplikater. */
export function extractIngredients(html: string): string[] {
  for (const body of jsonLdBlocks(html)) {
    try {
      const raw = ingredientsFrom(JSON.parse(body));
      if (!raw) continue;
      const seen = new Set<string>();
      const result: string[] = [];
      for (const item of raw) {
        if (typeof item !== 'string') continue;
        const text = decodeEntities(item.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
        const key = text.toLocaleLowerCase('nb');
        if (!text || text.length > MAX_INGREDIENT_LENGTH || seen.has(key)) continue;
        seen.add(key);
        result.push(text);
        if (result.length >= MAX_INGREDIENTS) break;
      }
      if (result.length > 0) return result;
    } catch {
      // Ugyldig JSON-LD; prøv neste.
    }
  }
  return [];
}

function isRecipe(obj: Record<string, unknown>): boolean {
  const type = obj['@type'];
  return type === 'Recipe' || (Array.isArray(type) && type.includes('Recipe'));
}

function ingredientsFrom(node: unknown): unknown[] | null {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const n of node) {
      const found = ingredientsFrom(n);
      if (found) return found;
    }
    return null;
  }
  const obj = node as Record<string, unknown>;
  if (isRecipe(obj)) {
    const list = obj.recipeIngredient ?? obj.ingredients;
    if (Array.isArray(list) && list.length > 0) return list;
  }
  return ingredientsFrom(obj['@graph']);
}

function* jsonLdBlocks(html: string): Generator<string> {
  const scripts = html.matchAll(/<script[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi);
  for (const [, body] of scripts) yield body;
}

export function extractRecipeImage(html: string, baseUrl: string): string | null {
  const head = html.slice(0, 500_000);
  const candidate = findMetaImage(head) ?? findJsonLdImage(head);
  return candidate ? absolutize(decodeEntities(candidate), baseUrl) : null;
}

function findMetaImage(html: string): string | null {
  const keys = ['og:image:secure_url', 'og:image', 'og:image:url', 'twitter:image', 'twitter:image:src'];
  const found = new Map<string, string>();
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const key = attr(tag, 'property') ?? attr(tag, 'name');
    const content = attr(tag, 'content');
    if (key && content && !found.has(key.toLowerCase())) found.set(key.toLowerCase(), content);
  }
  for (const key of keys) {
    const value = found.get(key);
    if (value) return value;
  }
  return null;
}

function attr(tag: string, name: string): string | null {
  const m = tag.match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));
  return m ? (m[1] ?? m[2] ?? m[3] ?? null) : null;
}

function findJsonLdImage(html: string): string | null {
  for (const body of jsonLdBlocks(html)) {
    try {
      const image = imageFrom(JSON.parse(body));
      if (image) return image;
    } catch {
      // Ugyldig JSON-LD; prøv neste.
    }
  }
  return null;
}

function imageFrom(node: unknown): string | null {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const n of node) {
      const image = imageFrom(n);
      if (image) return image;
    }
    return null;
  }
  const obj = node as Record<string, unknown>;
  const image = obj.image;
  if (typeof image === 'string') return image;
  if (Array.isArray(image) && typeof image[0] === 'string') return image[0];
  if (Array.isArray(image) && image[0] && typeof image[0] === 'object') {
    const url = (image[0] as Record<string, unknown>).url;
    if (typeof url === 'string') return url;
  }
  if (image && typeof image === 'object' && typeof (image as Record<string, unknown>).url === 'string') {
    return (image as Record<string, unknown>).url as string;
  }
  return imageFrom(obj['@graph']);
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ',
  aring: 'å', Aring: 'Å', aelig: 'æ', AElig: 'Æ', oslash: 'ø', Oslash: 'Ø',
  frac12: '½', frac14: '¼', frac34: '¾', reg: '®', deg: '°',
};

function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (m, hex) => safeChar(parseInt(hex, 16), m))
    .replace(/&#(\d+);/g, (m, dec) => safeChar(Number(dec), m))
    .replace(/&([a-z]+\d*);/gi, (m, name) => NAMED_ENTITIES[name] ?? m)
    .trim();
}

function safeChar(code: number, fallback: string): string {
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : fallback;
}

function absolutize(src: string, base: string): string | null {
  try {
    const url = new URL(src, base).toString();
    return /^https?:\/\/\S+$/.test(url) && url.length <= 2000 ? url : null;
  } catch {
    return null;
  }
}
