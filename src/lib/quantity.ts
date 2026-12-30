/**
 * Legger sammen to mengder: «2L» + «1 l» → «3L», «2» + «3» → «5», «1 l» + «5 dl» → «1,5 l».
 * Mengder som ikke kan legges sammen (ulike enheter, intervaller) skjøtes: «2 pk» + «500 g» → «2 pk + 500 g».
 * Manglende mengde regnes som 1 (ett stykk).
 */

// Synonymer → felles nøkkel. Tellenheter (stk) regnes som det samme som ingen enhet.
const SYNONYMS: Record<string, string> = {
  liter: 'l', kilo: 'kg', gr: 'g', gram: 'g',
  st: '', stk: '', pakke: 'pk', pakker: 'pk', bokser: 'boks', flasker: 'flaske', fl: 'flaske',
  poser: 'pose', bunter: 'bunt', skiver: 'skive', ruller: 'rull', kartonger: 'kartong', tuber: 'tube',
  stykk: '', stykker: '', plater: 'plate', kurver: 'kurv', klyper: 'klype', båter: 'båt', never: 'neve',
  kopper: 'kopp', porsjoner: 'porsjon',
};

// Enheter som kan regnes om innenfor samme dimensjon (faktor til grunnenhet).
const SCALE: Record<string, { dim: string; factor: number }> = {
  l: { dim: 'volum', factor: 1 },
  dl: { dim: 'volum', factor: 0.1 },
  cl: { dim: 'volum', factor: 0.01 },
  ml: { dim: 'volum', factor: 0.001 },
  kg: { dim: 'vekt', factor: 1 },
  hg: { dim: 'vekt', factor: 0.1 },
  g: { dim: 'vekt', factor: 0.001 },
};

type Parsed = { value: number; unit: string; key: string; separator: string };

function parse(quantity: string | null): Parsed | null {
  if (quantity == null || !quantity.trim()) return { value: 1, unit: '', key: '', separator: '' };
  const m = /^\s*(\d+(?:[.,]\d+)?)(?:\/(\d+))?(\s*)([\p{L}]+(?:\.|\(e?r\))?)?\s*$/u.exec(quantity);
  if (!m) return null;
  const value = Number(m[1].replace(',', '.')) / (m[2] ? Number(m[2]) : 1);
  if (!Number.isFinite(value)) return null;
  const unit = m[4] ?? '';
  const lower = unit.toLocaleLowerCase('nb').replace(/(\.|\(e?r\))$/, '');
  const key = lower in SYNONYMS ? SYNONYMS[lower] : lower;
  return { value, unit, key, separator: unit ? m[3] : '' };
}

function format(value: number): string {
  return String(Math.round(value * 1000) / 1000).replace('.', ',');
}

export function addQuantities(existing: string | null, added: string | null): string {
  const a = parse(existing);
  const b = parse(added);
  const fallback = [existing?.trim() || '1', added?.trim() || '1'].join(' + ');
  if (!a || !b) return fallback;

  // Behold skrivemåten til den eksisterende mengden; mangler den enhet, bruk den nye sin.
  const target = a.unit ? a : b;
  const unitText = (p: Parsed) => (p.unit ? `${p.separator}${p.unit}` : '');

  if (a.key === b.key) return `${format(a.value + b.value)}${unitText(target)}`;

  const sa = SCALE[a.key];
  const sb = SCALE[b.key];
  if (sa && sb && sa.dim === sb.dim) {
    const total = (a.value * sa.factor + b.value * sb.factor) / sa.factor;
    return `${format(total)}${unitText(a)}`;
  }
  return fallback;
}


/**
 * Skalerer alle tall i en mengde, f.eks. for et annet antall porsjoner:
 * «400 g» × 1,5 → «600 g», «1/2 ts» × 2 → «1 ts», «2-3 fedd» × 2 → «4-6 fedd». Uten mengde: uendret.
 */
export function scaleQuantity(quantity: string | null, factor: number): string | null {
  if (quantity == null || factor === 1) return quantity;
  return quantity.replace(/\d+(?:[.,]\d+)?(?:\/\d+)?/g, (n) => {
    const [num, den] = n.split('/');
    const value = (Number(num.replace(',', '.')) / (den ? Number(den) : 1)) * factor;
    if (!Number.isFinite(value)) return n;
    // Store tall rundes til hele, små til én eller to desimaler.
    const decimals = value >= 10 ? 0 : value >= 1 ? 1 : 2;
    const rounded = Math.round(value * 10 ** decimals) / 10 ** decimals;
    return format(rounded || value);
  });
}
