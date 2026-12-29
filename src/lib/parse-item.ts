/**
 * Tolker fritekst som «Melk 2L», «2 l melk» eller «Egg 12» til navn og mengde.
 * Står det et tall i teksten, blir tallet (med ev. enhet rett etter) mengden og resten navnet.
 */

// Enheter som hører til tallet når de står rett etter det («2 l», «500g», «3 pk»).
const UNITS = [
  'l',
  'liter',
  'dl',
  'cl',
  'ml',
  'kg',
  'kilo',
  'g',
  'gr',
  'gram',
  'hg',
  'stk',
  'st',
  'pk',
  'pakke',
  'pakker',
  'pk.',
  'stk.',
  'boks',
  'bokser',
  'flaske',
  'flasker',
  'fl',
  'glass',
  'pose',
  'poser',
  'beger',
  'bunt',
  'bunter',
  'brett',
  'skive',
  'skiver',
  'rull',
  'ruller',
  'kartong',
  'kartonger',
  'tube',
  'tuber',
  'x',
  // Vanlige i oppskrifter
  'ss',
  'ts',
  'krm',
  'klype',
  'klyper',
  'stykk',
  'stykker',
  'plate',
  'plater',
  'kurv',
  'kurver',
  'fedd',
  'båt',
  'båter',
  'neve',
  'never',
  'kopp',
  'kopper',
  'porsjon',
  'porsjoner',
];

const NUMBER = String.raw`\d+(?:[.,]\d+)?(?:\/\d+)?`;
const RANGE = String.raw`${NUMBER}(?:\s*[-–]\s*${NUMBER})?`;
const UNIT = UNITS.map((u) => u.replace('.', String.raw`\.`))
  .sort((a, b) => b.length - a.length)
  .join('|');

// Tall, eventuelt etterfulgt av enhet. Enheten må slutte ved ordgrense så «2 lett» ikke blir «2 l».
// Enheten kan ha flertallsendelse i parentes, som i «3 plate(r)».
const QUANTITY = new RegExp(
  String.raw`(?<![\p{L}\d])(${RANGE})(?:\s*((?:${UNIT})(?:\(e?r\))?)(?![\p{L}]))?(?![\p{L}\d])`,
  'iu',
);

export function parseItem(input: string): { name: string; quantity: string | null } {
  const text = input.trim().replace(/\s+/g, ' ');
  const match = QUANTITY.exec(text);
  if (!match) return { name: text, quantity: null };

  const before = text.slice(0, match.index);
  const after = text.slice(match.index + match[0].length);
  const name = `${before} ${after}`.replace(/\s+/g, ' ').replace(/^[\s,:-]+|[\s,:-]+$/g, '');
  // Uten noe navn igjen (f.eks. bare «2 l») beholder vi teksten som navn.
  if (!name) return { name: text, quantity: null };

  // Mengden beholdes slik den ble skrevet («2L» forblir «2L»).
  return { name, quantity: match[0] };
}
