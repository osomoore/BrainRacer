import sourceCsv from './horse_catalog.csv?raw';

export type HorseBody = 'Standard' | 'Lean' | 'Elegant' | 'Heavy' | 'Pony';
export type HairStyle = 'Upright' | 'Short' | 'Normal' | 'Long' | 'Extravagant';
export type TailStyle = 'Thin' | 'Normal' | 'Luxurious';
export type FeatheringStyle = 'None' | 'Light' | 'Heavy';
export type HorsePattern = 'solid' | 'dark-points' | 'pinto' | 'leopard' | 'blanket' | 'dapple' | 'roan' | 'brindle' | 'primitive-stripes' | 'textured';
export type FaceMarking = 'none' | 'star' | 'stripe' | 'blaze';
export type LegMarking = 'left-front-sock' | 'right-front-sock' | 'left-hind-sock' | 'right-hind-sock' | 'left-front-stocking' | 'right-front-stocking' | 'left-hind-stocking' | 'right-hind-stocking';

export interface HorseAppearance {
  readonly size: 'miniature' | 'small' | 'normal' | 'large' | 'giant';
  readonly bodyColor: string;
  readonly maneColor: string;
  readonly maneSecondaryColor?: string;
  readonly tailColor: string;
  readonly tailSecondaryColor?: string;
  readonly featheringColor: string;
  readonly finish: 'normal' | 'glossy' | 'metallic';
  readonly pattern: HorsePattern;
  readonly patternVariant: string;
  readonly patternColor: string;
  readonly faceMarking: FaceMarking;
  readonly legMarkings: readonly LegMarking[];
  readonly markingsColor: string;
}

export interface HorseCatalogEntry {
  readonly number: number;
  readonly name: string;
  readonly body: HorseBody;
  readonly mane: HairStyle;
  readonly tail: TailStyle;
  readonly feathering: FeatheringStyle;
  readonly recipe: string;
  readonly stats: Readonly<{ speed: number; acceleration: number; turning: number; stamina: number }>;
  readonly appearance: HorseAppearance;
}

const splitCsvLine = (line: string): string[] => {
  const fields: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"' && quoted && line[i + 1] === '"') { field += '"'; i++; }
    else if (char === '"') quoted = !quoted;
    else if (char === ',' && !quoted) { fields.push(field); field = ''; }
    else field += char;
  }
  if (quoted) throw new Error('Unclosed quote in horse catalog CSV');
  fields.push(field);
  return fields;
};

const expectedHeaders = ['number', 'name', 'body', 'mane', 'tail', 'feathering', 'color_recipe', 'speed', 'acceleration', 'turning', 'stamina', 'size', 'body_color', 'mane_color', 'mane_secondary_color', 'tail_color', 'tail_secondary_color', 'feathering_color', 'finish', 'pattern', 'pattern_variant', 'pattern_color', 'face_marking', 'leg_markings', 'markings_color'] as const;
const lines = sourceCsv.trim().split(/\r?\n/);
const headers = splitCsvLine(lines[0]);
const rows = lines.slice(1).map(line => {
  const values = splitCsvLine(line);
  if (values.length !== expectedHeaders.length) throw new Error('Incorrect field count in horse catalog CSV');
  return Object.fromEntries(headers.map((key, index) => [key, values[index] ?? ''])) as Record<typeof expectedHeaders[number], string>;
});

const bodies = ['Standard', 'Lean', 'Elegant', 'Heavy', 'Pony'] as const;
const manes = ['Upright', 'Short', 'Normal', 'Long', 'Extravagant'] as const;
const tails = ['Thin', 'Normal', 'Luxurious'] as const;
const feathers = ['None', 'Light', 'Heavy'] as const;
const sizes = ['miniature', 'small', 'normal', 'large', 'giant'] as const;
const finishes = ['normal', 'glossy', 'metallic'] as const;
const patterns = ['solid', 'dark-points', 'pinto', 'leopard', 'blanket', 'dapple', 'roan', 'brindle', 'primitive-stripes', 'textured'] as const;
const faces = ['none', 'star', 'stripe', 'blaze'] as const;
const legOptions = ['left-front-sock', 'right-front-sock', 'left-hind-sock', 'right-hind-sock', 'left-front-stocking', 'right-front-stocking', 'left-hind-stocking', 'right-hind-stocking'] as const;
const isHexColor = (value: string): boolean => /^#[\da-f]{6}$/i.test(value);

function parseAppearance(row: Record<typeof expectedHeaders[number], string>, number: number): HorseAppearance {
  const legMarkings = row.leg_markings ? row.leg_markings.split(';') : [];
  if (!sizes.includes(row.size as HorseAppearance['size']) || !finishes.includes(row.finish as HorseAppearance['finish']) || !patterns.includes(row.pattern as HorsePattern) || !faces.includes(row.face_marking as FaceMarking)) throw new Error(`Horse ${number} has an invalid appearance category`);
  for (const key of ['body_color', 'mane_color', 'tail_color', 'feathering_color', 'pattern_color', 'markings_color'] as const) if (!isHexColor(row[key])) throw new Error(`Horse ${number} has invalid ${key}: ${row[key]}`);
  for (const key of ['mane_secondary_color', 'tail_secondary_color'] as const) if (row[key] && !isHexColor(row[key])) throw new Error(`Horse ${number} has invalid ${key}: ${row[key]}`);
  const markedLegs = new Set(legMarkings.map(marking => marking.replace(/-(?:sock|stocking)$/, '')));
  if (legMarkings.some(marking => !legOptions.includes(marking as LegMarking)) || markedLegs.size !== legMarkings.length) throw new Error(`Horse ${number} has an invalid leg marking`);
  if (!row.pattern_variant.trim()) throw new Error(`Horse ${number} needs a pattern variant`);
  return {
    size: row.size as HorseAppearance['size'],
    bodyColor: row.body_color,
    maneColor: row.mane_color,
    ...(row.mane_secondary_color ? { maneSecondaryColor: row.mane_secondary_color } : {}),
    tailColor: row.tail_color,
    ...(row.tail_secondary_color ? { tailSecondaryColor: row.tail_secondary_color } : {}),
    featheringColor: row.feathering_color,
    finish: row.finish as HorseAppearance['finish'],
    pattern: row.pattern as HorsePattern,
    patternVariant: row.pattern_variant,
    patternColor: row.pattern_color,
    faceMarking: row.face_marking as FaceMarking,
    legMarkings: legMarkings as LegMarking[],
    markingsColor: row.markings_color,
  };
}

function parseCatalog(): readonly HorseCatalogEntry[] {
  if (headers.join('|') !== expectedHeaders.join('|')) throw new Error('Horse catalog CSV columns are missing, reordered, or unexpected');
  if (rows.length !== 100) throw new Error(`Horse catalog expected 100 horses, got ${rows.length}`);
  if (new Set(rows.map(row => row.name.trim().toLowerCase())).size !== rows.length) throw new Error('Horse catalog names must be unique');
  return rows.map((row, index) => {
    const number = Number(row.number);
    const stats = { speed: Number(row.speed), acceleration: Number(row.acceleration), turning: Number(row.turning), stamina: Number(row.stamina) };
    if (number !== index + 1) throw new Error(`Horse catalog numbers must be exactly 1..100; got ${row.number} at row ${index + 1}`);
    if (!row.name.trim() || !row.color_recipe.trim()) throw new Error(`Horse ${number} needs a name and color recipe`);
    if (!bodies.includes(row.body as HorseBody) || !manes.includes(row.mane as HairStyle) || !tails.includes(row.tail as TailStyle) || !feathers.includes(row.feathering as FeatheringStyle)) throw new Error(`Horse ${number} has an invalid body or hair category`);
    for (const [key, value] of Object.entries(stats)) if (!row[key as keyof typeof stats].trim() || !Number.isInteger(value) || value < 0 || value > 100) throw new Error(`Horse ${number} has invalid ${key}: ${value}`);
    return { number, name: row.name, body: row.body as HorseBody, mane: row.mane as HairStyle, tail: row.tail as TailStyle, feathering: row.feathering as FeatheringStyle, recipe: row.color_recipe, stats, appearance: parseAppearance(row, number) };
  });
}

export const horseCatalog = parseCatalog();
export function catalogHorse(number: number): HorseCatalogEntry | undefined { return horseCatalog[number - 1]?.number === number ? horseCatalog[number - 1] : undefined; }
