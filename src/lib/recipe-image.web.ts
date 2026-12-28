import { supabase } from '@/lib/supabase';

/**
 * Web: nettleseren får ikke hente andre nettsider direkte (CORS), så bildet
 * finnes av Edge Function `recipe-image`, som bare kan brukes av innloggede brukere.
 */
export async function fetchRecipeImage(pageUrl: string): Promise<string | null> {
  try {
    const { data, error } = await supabase.functions.invoke<{ image: string | null }>('recipe-image', {
      body: { url: pageUrl },
    });
    if (error) return null;
    return data?.image ?? null;
  } catch {
    return null;
  }
}
