import { extractRecipeImage } from '../../supabase/functions/_shared/recipe-image-parse';

/**
 * Finner et forhåndsvisningsbilde for en oppskriftsside. Returnerer null hvis ingenting finnes.
 * Native: henter siden direkte fra telefonen (ingen CORS-begrensning).
 * Web bruker recipe-image.web.ts, som går via en Edge Function.
 */
export async function fetchRecipeImage(pageUrl: string, timeoutMs = 8000): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(pageUrl, {
      signal: controller.signal,
      headers: { Accept: 'text/html,application/xhtml+xml' },
    });
    if (!res.ok) return null;
    return extractRecipeImage(await res.text(), res.url || pageUrl);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
