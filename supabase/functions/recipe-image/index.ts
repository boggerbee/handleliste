// Finner forhåndsvisningsbilde for en oppskriftslenke (brukes av webversjonen av appen,
// der nettleseren ikke kan hente andre nettsider direkte på grunn av CORS).
//
// Sikkerhet:
// - verify_jwt (standard) er på: bare innloggede brukere når fram hit.
// - Kun http/https på standardporter, og vertsnavnet må ikke peke til private/interne adresser.
// - Omdirigeringer følges manuelt (maks 3) og sjekkes på nytt.
// - Tidsgrense og maks 1 MB lest. Returnerer bare bilde, ingredienser og porsjoner, aldri sideinnholdet.
import { extractRecipe, type RecipeInfo } from '../_shared/recipe-image-parse.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const MAX_BYTES = 1_000_000;
const TIMEOUT_MS = 8000;
const MAX_REDIRECTS = 3;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

function isPrivateIPv4(ip: string): boolean {
  const p = ip.split('.').map(Number);
  if (p.length !== 4 || p.some((n) => Number.isNaN(n))) return true;
  const [a, b] = p;
  return (
    a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224
  );
}

function isPrivateIPv6(ip: string): boolean {
  const v = ip.toLowerCase();
  if (v === '::' || v === '::1') return true;
  const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPrivateIPv4(mapped[1]);
  return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(v);
}

async function assertPublicUrl(raw: string): Promise<URL> {
  const url = new URL(raw);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('protocol');
  if (url.port && url.port !== '80' && url.port !== '443') throw new Error('port');
  if (url.username || url.password) throw new Error('credentials');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    if (isPrivateIPv4(host)) throw new Error('private');
    return url;
  }
  if (host.includes(':')) {
    if (isPrivateIPv6(host)) throw new Error('private');
    return url;
  }
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.internal') || !host.includes('.')) {
    throw new Error('host');
  }
  const [v4, v6] = await Promise.all([
    Deno.resolveDns(host, 'A').catch(() => [] as string[]),
    Deno.resolveDns(host, 'AAAA').catch(() => [] as string[]),
  ]);
  if (v4.length + v6.length === 0) throw new Error('dns');
  if (v4.some(isPrivateIPv4) || v6.some(isPrivateIPv6)) throw new Error('private');
  return url;
}

async function readLimited(res: Response): Promise<string> {
  if (!res.body) return '';
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (total < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.byteLength;
  }
  await reader.cancel().catch(() => {});
  const all = new Uint8Array(Math.min(total, MAX_BYTES));
  let offset = 0;
  for (const c of chunks) {
    const slice = c.subarray(0, Math.min(c.byteLength, all.byteLength - offset));
    all.set(slice, offset);
    offset += slice.byteLength;
    if (offset >= all.byteLength) break;
  }
  return new TextDecoder().decode(all);
}

async function findRecipe(pageUrl: string): Promise<RecipeInfo | null> {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  let current = await assertPublicUrl(pageUrl);
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    const res = await fetch(current, {
      redirect: 'manual',
      signal,
      headers: { Accept: 'text/html,application/xhtml+xml', 'User-Agent': 'Mozilla/5.0 (compatible; RecipePreview/1.0)' },
    });
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      await res.body?.cancel();
      if (!location) return null;
      current = await assertPublicUrl(new URL(location, current).toString());
      continue;
    }
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('html')) {
      await res.body?.cancel();
      return null;
    }
    return extractRecipe(await readLimited(res), current.toString());
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  let url: unknown;
  try {
    ({ url } = await req.json());
  } catch {
    return json({ error: 'body' }, 400);
  }
  if (typeof url !== 'string' || url.length > 2000) return json({ error: 'url' }, 400);
  try {
    // Svaret har fortsatt «image» øverst, så eldre versjoner av appen virker som før.
    const recipe = await findRecipe(url);
    return json({
      image: recipe?.image ?? null,
      ingredients: recipe?.ingredients ?? [],
      servings: recipe?.servings ?? null,
    });
  } catch {
    return json({ image: null, ingredients: [], servings: null });
  }
});
