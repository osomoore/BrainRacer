import { hash } from './art';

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

const PALETTES: Readonly<Record<Theme, Palette>> = {
  meadow: {
    wild: '#8fb55f', wildShade: '#6f9b49', wildAccents: ['#e9d27a', '#c9e07a', '#f1a8c0'],
    soil: '#9c7a4e', soilShade: '#7c5f3b', soilLight: '#c7a06a',
    foliage: '#4f8a52', foliageLight: '#7cb45f',
    flowers: ['#e2667a', '#f2bb55', '#cf93e0', '#f6e18f', '#f0966a', '#efb0d0', '#cde06a', '#9fd0d8'],
    fruit: '#d6534a', feature: 'tuft',
  },
  wetland: {
    wild: '#5f8f78', wildShade: '#486f5c', wildAccents: ['#cfe3b0', '#8fb9bd', '#dce98f'],
    soil: '#5c5440', soilShade: '#453f30', soilLight: '#7d7254',
    foliage: '#3f7a66', foliageLight: '#6aa98c',
    flowers: ['#e0d26a', '#8fd0c9', '#c2e07c', '#f0a85d', '#9ccbe0', '#d7e8a0', '#e38fae', '#f4e6a0'],
    fruit: '#caa23a', feature: 'reed',
  },
  hills: {
    wild: '#b8ab63', wildShade: '#978c4d', wildAccents: ['#e8c86a', '#9fbb6a', '#f0e3a0'],
    soil: '#a9824f', soilShade: '#8a6940', soilLight: '#cda871',
    foliage: '#7a8f4c', foliageLight: '#a2b76a',
    flowers: ['#e0994f', '#f0d46a', '#cf7a8c', '#d7e07a', '#eab06a', '#9fc7a0', '#f2b9d0', '#e4e0a0'],
    fruit: '#c76a3f', feature: 'tuft',
  },
  woodland: {
    wild: '#5e7a4a', wildShade: '#44583a', wildAccents: ['#8c6a44', '#9fae5f', '#d0c17a'],
    soil: '#4a3b2c', soilShade: '#352a20', soilLight: '#6b5640',
    foliage: '#355c3e', foliageLight: '#5c8a58',
    flowers: ['#c8637a', '#e8a65a', '#9f8fd0', '#d9cf6a', '#e78f70', '#a9d08f', '#e4b4cf', '#8fc0c6'],
    fruit: '#a63a3a', feature: 'shrub',
  },
  rocky: {
    wild: '#9aa08f', wildShade: '#7c8272', wildAccents: ['#b7b2a1', '#8c9e7a', '#cfc6ad'],
    soil: '#857d6e', soilShade: '#675f52', soilLight: '#a69d8a',
    foliage: '#6e8560', foliageLight: '#97a97e',
    flowers: ['#d08a6a', '#e2c96a', '#b48fc9', '#cfd68f', '#e0a0a8', '#9fc2b0', '#e8d0a0', '#a8b9d0'],
    fruit: '#b5603f', feature: 'rock',
  },
  sandy: {
    wild: '#d6c485', wildShade: '#b5a468', wildAccents: ['#e9dca0', '#c7b26a', '#9fae6a'],
    soil: '#c9a86a', soilShade: '#a9874f', soilLight: '#e0c48a',
    foliage: '#7c935a', foliageLight: '#a3b878',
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

/** Pin a region to a theme by name here; anything absent falls back to the deterministic hash. */
const THEME_OVERRIDES: Readonly<Record<string, Theme>> = {};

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
