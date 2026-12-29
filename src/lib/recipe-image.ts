import { extractRecipe, type RecipeInfo } from '../../supabase/functions/_shared/recipe-image-parse';

export type { RecipeInfo };

const MAX_HTML = 2_000_000;

/**
 * Leser en oppskriftsside: forhåndsvisningsbilde og ingredienser. Returnerer null ved feil.
 * Native: henter siden direkte fra telefonen (ingen CORS-begrensning).
 * Web bruker recipe-image.web.ts, som går via en Edge Function.
 */
export async function fetchRecipe(pageUrl: string, timeoutMs = 8000): Promise<RecipeInfo | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(pageUrl, {
      signal: controller.signal,
      headers: { Accept: 'text/html,application/xhtml+xml' },
    });
    if (!res.ok) return null;
    return extractRecipe((await res.text()).slice(0, MAX_HTML), res.url || pageUrl);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchRecipeImage(pageUrl: string): Promise<string | null> {
  return (await fetchRecipe(pageUrl))?.image ?? null;
}
