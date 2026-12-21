/**
 * Finner et forhåndsvisningsbilde for en oppskriftsside: og:image, twitter:image
 * eller «image» i JSON-LD (schema.org/Recipe). Returnerer null hvis ingenting finnes.
 * Kjøres direkte fra telefonen (ingen CORS-begrensning i native-appen).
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
    // Metadata står i <head>; begrens hvor mye vi leter i.
    const html = (await res.text()).slice(0, 500_000);
    const candidate = findMetaImage(html) ?? findJsonLdImage(html);
    return candidate ? absolutize(decodeEntities(candidate), res.url || pageUrl) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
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
  const scripts = html.matchAll(/<script[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi);
  for (const [, body] of scripts) {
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

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&#x2F;/gi, '/')
    .replace(/&#47;/g, '/')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function absolutize(src: string, base: string): string | null {
  try {
    const url = new URL(src, base).toString();
    return /^https?:\/\/\S+$/.test(url) && url.length <= 2000 ? url : null;
  } catch {
    return null;
  }
}
