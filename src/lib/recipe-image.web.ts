import type { RecipeInfo } from '../../supabase/functions/_shared/recipe-image-parse';
import { supabase } from '@/lib/supabase';

export type { RecipeInfo };

/**
 * Web: nettleseren får ikke hente andre nettsider direkte (CORS), så siden leses av
 * Edge Function `recipe-image`, som bare kan brukes av innloggede brukere.
 */
export async function fetchRecipe(pageUrl: string): Promise<RecipeInfo | null> {
  try {
    const { data, error } = await supabase.functions.invoke<Partial<RecipeInfo>>('recipe-image', {
      body: { url: pageUrl },
    });
    if (error || !data) return null;
    return {
      image: typeof data.image === 'string' ? data.image : null,
      ingredients: Array.isArray(data.ingredients) ? data.ingredients.filter((i) => typeof i === 'string') : [],
      servings: Number.isInteger(data.servings) ? (data.servings as number) : null,
    };
  } catch {
    return null;
  }
}

export async function fetchRecipeImage(pageUrl: string): Promise<string | null> {
  return (await fetchRecipe(pageUrl))?.image ?? null;
}
