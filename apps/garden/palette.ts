import { hash } from './art';
import { Rng } from '../../src/core/rng';
import type { PlannerLayout } from './world';

/** Small decorative shape drawn on uncultivated hexes to signal the terrain theme. */
export type WildFeature = 'tuft' | 'reed' | 'rock' | 'shrub' | 'cactus';
export type Theme = 'meadow' | 'wetland' | 'hills' | 'woodland' | 'rocky' | 'sandy';

export interface Palette {
  /** Uncultivated ground, alternated with wildShade for natural variation. */
  wild: string;
  wildShade: string;
  /** Small accent tones used by terrain features and the occasional wild bloom. */
  wildAccents: readonly string[];
  /** Cultivated hex fill, kept close to soilShade/soilLight so neighbouring beds blend. */
  soil: string;
  soilShade: string;
  soilLight: string;
  /** Plant stems and leaves. */
  foliage: string;
  foliageLight: string;
  /** Flower/bush bloom colours, indexed by a plant's colour field. */
  flowers: readonly string[];
  /** Tree fruit accent. */
  fruit: string;
  feature: WildFeature;
}

export const THEMES: readonly Theme[] = ['meadow', 'wetland', 'hills', 'woodland', 'rocky', 'sandy'];

/** Choose a stable, varied terrain per region, reducing identical terrain across touching regions. */
export function assignRegionTerrains(layout: PlannerLayout, seed: string | number,
  preserved?: Readonly<Record<string, Theme>>): Record<string, Theme> {
  const regions = [...new Set(layout.cells.flatMap(cell => 'region' in cell && cell.region ? [cell.region] : []))].sort();
  const result: Record<string, Theme> = Object.fromEntries(regions.flatMap(region => {
    const theme = preserved?.[region];
    return theme && THEMES.includes(theme) ? [[region, theme]] : [];
  }));
  if (Object.keys(result).length === regions.length) return result;

  const regionAt = new Map(layout.cells.flatMap(cell => 'region' in cell && cell.region ? [[`${cell.q},${cell.r}`, cell.region] as const] : []));
  const offsets = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]] as const;
  const adjacent = new Map(regions.map(region => [region, new Set<string>()]));
  for (const cell of layout.cells) {
    if (!('region' in cell) || !cell.region) continue;
    for (const [dq, dr] of offsets) {
      const neighbor = regionAt.get(`${cell.q + dq},${cell.r + dr}`);
      if (neighbor && neighbor !== cell.region) adjacent.get(cell.region)?.add(neighbor);
    }
  }
  // Order high-degree regions first. Seeded tie breaks make fresh maps feel varied and repeatable.
  const rng = new Rng(hash(String(seed)));
  const tie = new Map(regions.map(region => [region, rng.next()]));
  const ordered = [...regions].sort((a, b) => adjacent.get(b)!.size - adjacent.get(a)!.size || tie.get(a)! - tie.get(b)!);
  for (const region of ordered) {
    if (result[region]) continue;
    const counts = new Map(THEMES.map(theme => [theme, 0]));
    for (const neighbor of adjacent.get(region)!) {
      const theme = result[neighbor];
      if (theme) counts.set(theme, counts.get(theme)! + 1);
    }
    const fewest = Math.min(...counts.values());
    result[region] = rng.pick(THEMES.filter(theme => counts.get(theme) === fewest));
  }
  return result;
}

// Each theme sits in its own hue family (green / gold / teal / deep forest / blue-grey / orange-tan)
// so wild AND cultivated (soil) colours stay tellable apart at a glance, not just shades of the same green.
const PALETTES: Readonly<Record<Theme, Palette>> = {
  meadow: {
    wild: '#7cbd4a', wildShade: '#5e9a36', wildAccents: ['#f0d35a', '#d7e86a', '#f2a8c2'],
    soil: '#8a5a34', soilShade: '#6b4326', soilLight: '#ad7a4a',
    foliage: '#4f9a4f', foliageLight: '#7cc45f',
    flowers: ['#e2667a', '#f2bb55', '#cf93e0', '#f6e18f', '#f0966a', '#efb0d0', '#cde06a', '#9fd0d8'],
    fruit: '#d6534a', feature: 'tuft',
  },
  wetland: {
    wild: '#3f8f82', wildShade: '#2e6a60', wildAccents: ['#bfe3c0', '#6fb8c2', '#dce98f'],
    soil: '#4a5244', soilShade: '#333a2e', soilLight: '#6b7760',
    foliage: '#2f7a6a', foliageLight: '#5aa894',
    flowers: ['#e0d26a', '#8fd0c9', '#c2e07c', '#f0a85d', '#9ccbe0', '#d7e8a0', '#e38fae', '#f4e6a0'],
    fruit: '#caa23a', feature: 'reed',
  },
  hills: {
    wild: '#d1a93e', wildShade: '#ab8529', wildAccents: ['#f0c86a', '#8a9f4a', '#f5e3a0'],
    soil: '#b9822f', soilShade: '#8f631f', soilLight: '#d6a855',
    foliage: '#8a9a4a', foliageLight: '#b1c073',
    flowers: ['#e0994f', '#f0d46a', '#cf7a8c', '#d7e07a', '#eab06a', '#9fc7a0', '#f2b9d0', '#e4e0a0'],
    fruit: '#c76a3f', feature: 'tuft',
  },
  woodland: {
    wild: '#3f6b42', wildShade: '#2c4f30', wildAccents: ['#8c6a44', '#6a8a4a', '#c9b35a'],
    soil: '#3a2c1f', soilShade: '#271d14', soilLight: '#5a4530',
    foliage: '#2f5c38', foliageLight: '#52824f',
    flowers: ['#c8637a', '#e8a65a', '#9f8fd0', '#d9cf6a', '#e78f70', '#a9d08f', '#e4b4cf', '#8fc0c6'],
    fruit: '#a63a3a', feature: 'shrub',
  },
  rocky: {
    wild: '#8d94a3', wildShade: '#6d7382', wildAccents: ['#c3c8d1', '#a79b8a', '#7fa38f'],
    soil: '#7f8690', soilShade: '#60656d', soilLight: '#a3a9b2',
    foliage: '#6e8560', foliageLight: '#97a97e',
    flowers: ['#d08a6a', '#e2c96a', '#b48fc9', '#cfd68f', '#e0a0a8', '#9fc2b0', '#e8d0a0', '#a8b9d0'],
    fruit: '#b5603f', feature: 'rock',
  },
  sandy: {
    wild: '#e0b86a', wildShade: '#bd9548', wildAccents: ['#f2d89a', '#d68a56', '#9fae6a'],
    soil: '#c9915a', soilShade: '#a06f3c', soilLight: '#e0bb86',
    foliage: '#8a9a5a', foliageLight: '#b0c07c',
    flowers: ['#e07a5a', '#f0cf6a', '#cf8fc0', '#e8e0a0', '#f0a97a', '#9fc08f', '#e4a0b0', '#cfe0a0'],
    fruit: '#d6703f', feature: 'cactus',
  },
};

/** The house, trailheads and plaza grounds stay a neutral tended look, independent of regional theme. */
export const YARD_PALETTE: Palette = {
  wild: '#b8bd83', wildShade: '#9ba46a', wildAccents: ['#d8cf9c', '#a3bb7a', '#e0cf9a'],
  soil: '#bdb27a', soilShade: '#a0956a', soilLight: '#d8cf9c',
  foliage: '#7a9a5a', foliageLight: '#a3bb7a',
  flowers: ['#e2667a', '#f2bb55', '#cf93e0', '#f6e18f', '#f0966a', '#efb0d0', '#cde06a', '#9fd0d8'],
  fruit: '#d6534a', feature: 'tuft',
};

/** Curated for the approved 30-region JBQ Garden: adjacent topics use different terrain. */
const THEME_OVERRIDES: Readonly<Record<string, Theme>> = {
  the_bible_and_its_authority: 'woodland',
  books_of_the_old_testament: 'rocky',
  gospels_acts_and_the_letters: 'wetland',
  beginnings: 'rocky',
  abraham_and_isaac: 'sandy',
  jacob_and_joseph: 'hills',
  exodus: 'wetland',
  the_ten_commandments_and_israel_s_worship: 'rocky',
  wilderness_to_the_promised_land: 'sandy',
  the_judges_saul_and_david: 'wetland',
  solomon_and_the_divided_kingdom: 'hills',
  exile_return_and_the_prophets: 'rocky',
  the_promised_messiah_and_jesus_early_life: 'meadow',
  john_the_baptist_and_the_disciples: 'wetland',
  jesus_parables_and_teachings: 'meadow',
  jesus_miracles_healing_and_trust: 'meadow',
  the_last_supper_cross_and_resurrection: 'sandy',
  who_god_is_and_who_jesus_is: 'woodland',
  sin_and_repentance: 'rocky',
  grace_and_salvation: 'meadow',
  following_jesus_and_loving_others: 'woodland',
  prayer_praise_and_worship: 'hills',
  faith_and_wisdom: 'hills',
  temptation_and_the_armor_of_god: 'sandy',
  pentecost_and_the_spirit_s_work: 'wetland',
  the_early_church_in_acts: 'rocky',
  paul_s_mission_and_the_church_s_witness: 'woodland',
  baptism_communion_and_giving: 'meadow',
  jesus_return_and_the_last_things: 'hills',
  death_resurrection_and_eternity: 'rocky',
};

/** Same region always resolves to the same theme (hashed), unless pinned in THEME_OVERRIDES. */
export function themeForRegion(region: string | undefined): Theme {
  if (region && THEME_OVERRIDES[region]) return THEME_OVERRIDES[region];
  return THEMES[hash(region ?? '') % THEMES.length];
}

export function paletteForTheme(theme: Theme): Palette {
  return PALETTES[theme];
}

export function paletteForRegion(region: string | undefined): Palette {
  return paletteForTheme(themeForRegion(region));
}
