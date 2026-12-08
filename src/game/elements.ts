import { BESPOKE_ELEMENTS, generateUniqueLore } from './lore.ts';

export type RarityName =
  | 'Starter'
  | 'Common'
  | 'Decent'
  | 'Uncommon'
  | 'Rare'
  | 'Epic'
  | 'Legendary'
  | 'Mythical'
  | 'Divine'
  | 'Prismatic'
  | 'Celestial'
  | 'Astral'
  | 'Transcendent'
  | 'Godlike'
  | '???';

export type AuraStyle =
  | 'orbit'
  | 'ripple'
  | 'prism'
  | 'lattice'
  | 'vortex'
  | 'halo'
  | 'crown'
  | 'nebula'
  | 'seraph'
  | 'prismatic'
  | 'eclipse'
  | 'astralWeb'
  | 'fractal'
  | 'supernova'
  | 'singularity';

export interface RarityConfig {
  index: number;
  name: RarityName;
  count: number;
  minOdds: number;
  maxOdds: number;
  minCps: number;
  maxCps: number;
  baseHue: number;
  hueSpan: number;
  saturation: number;
  lightness: number;
  accentHex: string;
  secondaryHex: string;
  aura: AuraStyle;
  cutscene: boolean;
  description: string;
}

export interface ElementDef {
  id: number;
  name: string;
  symbol: string;
  rarity: RarityName;
  rarityIndex: number;
  odds: number; // "1 in X"
  cps: number; // Ciphers per second when equipped
  primary: string;
  secondary: string;
  glow: string;
  hue: number;
  aura: AuraStyle;
  rings: number;
  particles: number;
  spinSpeed: number;
  lore: string;
}

// 15 Rarities — tapering element counts from Starter (220) down to ??? (8) = 1,250 unique elements!
export const RARITIES: RarityConfig[] = [
  {
    index: 0,
    name: 'Starter',
    count: 220,
    minOdds: 2,
    maxOdds: 6,
    minCps: 0.35,
    maxCps: 1.1,
    baseHue: 36,
    hueSpan: 22,
    saturation: 24,
    lightness: 74,
    accentHex: '#cfc3ae',
    secondaryHex: '#94866e',
    aura: 'orbit',
    cutscene: false,
    description: 'First sparks of dust, chalk, and quiet matter etched on the outer margin.',
  },
  {
    index: 1,
    name: 'Common',
    count: 190,
    minOdds: 8,
    maxOdds: 26,
    minCps: 1.4,
    maxCps: 4.2,
    baseHue: 175,
    hueSpan: 28,
    saturation: 38,
    lightness: 68,
    accentHex: '#8ad4cc',
    secondaryHex: '#4f9993',
    aura: 'ripple',
    cutscene: false,
    description: 'Steady currents woven through everyday stone, tide, cedar, and air.',
  },
  {
    index: 2,
    name: 'Decent',
    count: 155,
    minOdds: 32,
    maxOdds: 98,
    minCps: 5.2,
    maxCps: 15,
    baseHue: 146,
    hueSpan: 26,
    saturation: 52,
    lightness: 64,
    accentHex: '#76db9e',
    secondaryHex: '#359c65',
    aura: 'prism',
    cutscene: false,
    description: 'Tempered essences bearing faint crystalline harmony.',
  },
  {
    index: 3,
    name: 'Uncommon',
    count: 130,
    minOdds: 115,
    maxOdds: 480,
    minCps: 19,
    maxCps: 62,
    baseHue: 196,
    hueSpan: 26,
    saturation: 72,
    lightness: 66,
    accentHex: '#62c7f5',
    secondaryHex: '#257eb8',
    aura: 'lattice',
    cutscene: false,
    description: 'Refracted fragments that hum when aligned with starlight.',
  },
  {
    index: 4,
    name: 'Rare',
    count: 110,
    minOdds: 540,
    maxOdds: 2700,
    minCps: 84,
    maxCps: 295,
    baseHue: 222,
    hueSpan: 26,
    saturation: 82,
    lightness: 70,
    accentHex: '#7da2ff',
    secondaryHex: '#3d5fe0',
    aura: 'vortex',
    cutscene: false,
    description: 'Deep lapis anomalies condensed in silent upper atmospheres.',
  },
  {
    index: 5,
    name: 'Epic',
    count: 90,
    minOdds: 3200,
    maxOdds: 19000,
    minCps: 390,
    maxCps: 1650,
    baseHue: 266,
    hueSpan: 28,
    saturation: 84,
    lightness: 72,
    accentHex: '#bc90ff',
    secondaryHex: '#7645e0',
    aura: 'halo',
    cutscene: false,
    description: 'Resonant amethyst relics vibrating across unseen octaves.',
  },
  {
    index: 6,
    name: 'Legendary',
    count: 75,
    minOdds: 24000,
    maxOdds: 195000,
    minCps: 2250,
    maxCps: 11500,
    baseHue: 38,
    hueSpan: 20,
    saturation: 92,
    lightness: 66,
    accentHex: '#f6c453',
    secondaryHex: '#c97a16',
    aura: 'crown',
    cutscene: false,
    description: 'Gilded solar artifacts remembered in ancient observatories.',
  },
  {
    index: 7,
    name: 'Mythical',
    count: 62,
    minOdds: 240000,
    maxOdds: 2300000,
    minCps: 16500,
    maxCps: 98000,
    baseHue: 338,
    hueSpan: 24,
    saturation: 90,
    lightness: 70,
    accentHex: '#fc7aa9',
    secondaryHex: '#be185d',
    aura: 'nebula',
    cutscene: true,
    description: 'Fabled rose-fire weaves born where twin nebulae collide.',
  },
  {
    index: 8,
    name: 'Divine',
    count: 52,
    minOdds: 2800000,
    maxOdds: 28000000,
    minCps: 145000,
    maxCps: 880000,
    baseHue: 46,
    hueSpan: 16,
    saturation: 96,
    lightness: 79,
    accentHex: '#fde68a',
    secondaryHex: '#d97706',
    aura: 'seraph',
    cutscene: true,
    description: 'Radiant sanctuary shards casting weightless gilded aureoles.',
  },
  {
    index: 9,
    name: 'Prismatic',
    count: 44,
    minOdds: 34000000,
    maxOdds: 220000000,
    minCps: 1200000,
    maxCps: 6800000,
    baseHue: 298,
    hueSpan: 165,
    saturation: 98,
    lightness: 76,
    accentHex: '#f5b0ff',
    secondaryHex: '#5eead4',
    aura: 'prismatic',
    cutscene: true,
    description: 'Living refractions that divide pure white dawn into impossible spectra.',
  },
  {
    index: 10,
    name: 'Celestial',
    count: 38,
    minOdds: 280000000,
    maxOdds: 1800000000,
    minCps: 9500000,
    maxCps: 56000000,
    baseHue: 174,
    hueSpan: 28,
    saturation: 92,
    lightness: 73,
    accentHex: '#5eead4',
    secondaryHex: '#0ea5e9',
    aura: 'eclipse',
    cutscene: true,
    description: 'Harmonic spheres drawn directly from the outer ecliptic.',
  },
  {
    index: 11,
    name: 'Astral',
    count: 32,
    minOdds: 2400000000,
    maxOdds: 22000000000,
    minCps: 78000000,
    maxCps: 490000000,
    baseHue: 242,
    hueSpan: 32,
    saturation: 94,
    lightness: 78,
    accentHex: '#a5b4fc',
    secondaryHex: '#38bdf8',
    aura: 'astralWeb',
    cutscene: true,
    description: 'Constellation engines threading light between distant eras.',
  },
  {
    index: 12,
    name: 'Transcendent',
    count: 26,
    minOdds: 32000000000,
    maxOdds: 360000000000,
    minCps: 650000000,
    maxCps: 4600000000,
    baseHue: 288,
    hueSpan: 44,
    saturation: 94,
    lightness: 78,
    accentHex: '#f0abfc',
    secondaryHex: '#67e8f9',
    aura: 'fractal',
    cutscene: true,
    description: 'Higher-dimensional symmetries folding space around their core.',
  },
  {
    index: 13,
    name: 'Godlike',
    count: 18,
    minOdds: 520000000000,
    maxOdds: 8500000000000,
    minCps: 7200000000,
    maxCps: 64000000000,
    baseHue: 18,
    hueSpan: 32,
    saturation: 98,
    lightness: 70,
    accentHex: '#ff9f76',
    secondaryHex: '#fde047',
    aura: 'supernova',
    cutscene: true,
    description: 'Sovereign authorities whose presence rewrites physical law.',
  },
  {
    index: 14,
    name: '???',
    count: 8,
    minOdds: 50_000_000_000_000,
    maxOdds: 10_000_000_000_000_000,
    minCps: 450_000_000_000,
    maxCps: 12_000_000_000_000,
    baseHue: 45,
    hueSpan: 170,
    saturation: 100,
    lightness: 88,
    accentHex: '#fef3c7',
    secondaryHex: '#38bdf8',
    aura: 'singularity',
    cutscene: true,
    description: 'Eight forbidden tears outside the margin of the ancient scroll.',
  },
];

export const BASE_EQUIP_SLOTS = 3;

export function getMaxSlots(slotsUpgradeLevel: number): number {
  return BASE_EQUIP_SLOTS + Math.max(0, Math.floor(slotsUpgradeLevel || 0));
}

// Deterministic PRNG (Mulberry32) so server, client, and Flask stay 100% aligned
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PREFIXES: Record<RarityName, string[]> = {
  Starter: [
    'Pale', 'Quiet', 'Faint', 'Dusty', 'Soft', 'Dim', 'Raw', 'Still', 'Damp', 'Mild',
    'Ash', 'Mist', 'Drift', 'Dew', 'Clay', 'Silt', 'Flint', 'Chalk', 'Reed', 'Peat',
    'Loam', 'Husk', 'Worn', 'Faded', 'Warm', 'Parch',
  ],
  Common: [
    'Brisk', 'Clear', 'River', 'Breeze', 'Tidal', 'Frost', 'Slate', 'Moss', 'Cedar', 'Cinder',
    'Shore', 'Cloud', 'Rain', 'Steam', 'Pine', 'Shale', 'Foam', 'Creek', 'Glaze', 'Gale',
    'Birch', 'Alder', 'Marsh',
  ],
  Decent: [
    'Jade', 'Verdant', 'Fern', 'Polished', 'Tempered', 'Woven', 'Lichen', 'Glass', 'Amber', 'Glint',
    'Meadow', 'Beryl', 'Clover', 'Quartz', 'Thorn', 'Grove', 'Vine', 'Sage', 'Loom', 'Sprig',
  ],
  Uncommon: [
    'Cerulean', 'Current', 'Zephyr', 'Lagoon', 'Vapor', 'Cobalt', 'Rime', 'Mirage', 'Fjord', 'Crest',
    'Ripple', 'Cascade', 'Squall', 'Monsoon', 'Sleet', 'Brine', 'Atoll', 'Pelagic', 'Aero', 'Mistral',
  ],
  Rare: [
    'Sapphire', 'Nocturne', 'Indigo', 'Abyssal', 'Moonlit', 'Storm', 'Tempest', 'Glacier', 'Vesper', 'Lapis',
    'Trench', 'Twilight', 'Sonar', 'Rift', 'Pulse', 'Nimbus', 'Vault', 'Zenith', 'Azure', 'Kyanite',
  ],
  Epic: [
    'Amethyst', 'Velvet', 'Violet', 'Arcane', 'Onyx', 'Phantom', 'Runic', 'Orchid', 'Dusk', 'Mirrored',
    'Wraith', 'Shadow', 'Ether', 'Luminous', 'Enigma', 'Mystic', 'Covenant', 'Obsidian', 'Veiled', 'Sable',
  ],
  Legendary: [
    'Solar', 'Gilded', 'Aurelian', 'Crown', 'Sovereign', 'Phoenix', 'Helios', 'Radiant', 'Imperial', 'Sunforged',
    'Citrine', 'Ember', 'Golden', 'Dawn', 'Solstice', 'Pyre', 'Ochre', 'Monarch', 'Relic', 'Triumph',
  ],
  Mythical: [
    'Crimson', 'Sakura', 'Nebula', 'Rosethorn', 'Seraphic', 'Fabled', 'Lotus', 'Carmine', 'Garnet', 'Chalice',
    'Miracle', 'Valkyrie', 'Elysian', 'Bloom', 'Crystalline', 'Velour', 'Opaline', 'Scarlet', 'Reverie', 'Mythic',
  ],
  Divine: [
    'Hallowed', 'Sanctum', 'Aureole', 'Blessed', 'Empyrean', 'Haloed', 'Sacred', 'Grace', 'Choir', 'Hymnal',
    'Alabaster', 'Serene', 'Anointed', 'Censer', 'Chapel', 'Votive', 'Lustrous', 'Cherubic', 'Oracular', 'Mercy',
  ],
  Prismatic: [
    'Chromatic', 'Iridescent', 'Spectral', 'Opal', 'Refracted', 'Bifrost', 'Nacreous', 'Tourmaline', 'Aureola', 'Dispersion',
    'Polychrome', 'Dichroic', 'Kaleidic', 'Sunbow', 'Prismal', 'Glinting',
  ],
  Celestial: [
    'Ecliptic', 'Aurora', 'Equinox', 'Lunar', 'Perihelion', 'Comet', 'Corona', 'Syzygy', 'Solaria', 'Galilean',
    'Boreal', 'Austral', 'Halcyon', 'Tethys', 'Aetherial', 'Selene',
  ],
  Astral: [
    'Sidereal', 'Starweave', 'Stargaze', 'Quasar', 'Pulsar', 'Lyra', 'Vega', 'Orion', 'Cassiopeia', 'Draconis',
    'Cygnus', 'Andromeda', 'Hyperion', 'Altair', 'Polaris', 'Cepheid',
  ],
  Transcendent: [
    'Tesseract', 'Euclid', 'Harmonic', 'Mobius', 'Apeiron', 'Meta', 'Liminal', 'Ephemeral', 'Infinite', 'Sublime',
  ],
  Godlike: [
    'Genesis', 'Omnis', 'Apex', 'Primordial', 'Hypernova', 'Cataclysm', 'Aegis', 'Pantheon', 'Omega', 'Eternal',
  ],
  '???': [
    'Null', 'Unwritten', 'Zero', 'Singularity', 'Eventide', 'Hollow', 'Beyond', 'Unnamed',
  ],
};

const CORES: Record<RarityName, string[]> = {
  Starter: ['Mote', 'Grain', 'Drop', 'Spark', 'Wisp', 'Pebble', 'Shard', 'Speck', 'Haze', 'Thread', 'Crumble', 'Sliver'],
  Common: ['Stone', 'Breeze', 'Stream', 'Ember', 'Leaf', 'Salt', 'Dew', 'Frost', 'Sand', 'Wave', 'Twig'],
  Decent: ['Crystal', 'Facet', 'Sprout', 'Petal', 'Lens', 'Charm', 'Chime', 'Gleam', 'Seal', 'Bloom'],
  Uncommon: ['Current', 'Feather', 'Tide', 'Vortex', 'Mirror', 'Prism', 'Spire', 'Pearl', 'Gale', 'Sigil'],
  Rare: ['Tempest', 'Relic', 'Talisman', 'Core', 'Echo', 'Crest', 'Compass', 'Beacon', 'Vial', 'Surge'],
  Epic: ['Codex', 'Lantern', 'Phantasm', 'Pendulum', 'Scepter', 'Veil', 'Chalice', 'Resonance', 'Glyph', 'Loom'],
  Legendary: ['Diadem', 'Sunstone', 'Aegis', 'Phoenix', 'Crown', 'Obelisk', 'Flare', 'Astrolabe', 'Banner', 'Regalia'],
  Mythical: ['Blossom', 'Nebula', 'Tear', 'Elegy', 'Heart', 'Mirage', 'Reverie', 'Sonata', 'Fable', 'Sanctuary'],
  Divine: ['Aureole', 'Covenant', 'Hymn', 'Feather', 'Halo', 'Incense', 'Mandala', 'Revelation', 'Seraph', 'Litany'],
  Prismatic: ['Spectrum', 'Facet', 'Loom', 'Diadem', 'Shard', 'Cathedral', 'Halo', 'Tear', 'Lens', 'Veil'],
  Celestial: ['Eclipse', 'Equinox', 'Orrery', 'Corona', 'Tide', 'Solstice', 'Comet', 'Horizon', 'Sphere', 'Meridian'],
  Astral: ['Constellation', 'Quasar', 'Nexus', 'Pulsar', 'Chronicle', 'Spiral', 'Starlight', 'Compass', 'Atlas', 'Rift'],
  Transcendent: ['Manifold', 'Continuum', 'Symmetry', 'Harmonic', 'Paradox', 'Horizon'],
  Godlike: ['Genesis', 'Supernova', 'Dominion', 'Apotheosis', 'Firmament', 'Throne'],
  '???': ['Singularity', 'Paradox', 'Silence', 'Origin'],
};

function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function makeSymbol(name: string, id: number): string {
  const words = name.replace(/[^A-Za-z\s]/g, '').trim().split(/\s+/);
  if (words.length >= 2) {
    return (words[0][0] + words[1][0]).toUpperCase();
  }
  if (words[0] && words[0].length >= 2) {
    return (words[0][0] + words[0][1]).toUpperCase();
  }
  return `E${id % 10}`;
}

function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(100, s)) / 100;
  const lig = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * lig - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lig - c / 2;
  let r = 0, g = 0, b = 0;
  if (hue < 60) { r = c; g = x; }
  else if (hue < 120) { r = x; g = c; }
  else if (hue < 180) { g = c; b = x; }
  else if (hue < 240) { g = x; b = c; }
  else if (hue < 300) { r = x; b = c; }
  else { r = c; b = x; }
  const toHex = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function roundNiceOdds(val: number): number {
  if (val < 20) return Math.round(val);
  if (val < 100) return Math.round(val / 2) * 2;
  const mag = Math.pow(10, Math.floor(Math.log10(val)) - 1);
  return Math.round(val / mag) * mag;
}

function romanize(num: number): string {
  const map: Array<[number, string]> = [
    [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
  ];
  let n = num;
  let out = '';
  for (const [v, s] of map) {
    while (n >= v) { out += s; n -= v; }
  }
  return out || 'I';
}

function buildCatalog(): ElementDef[] {
  const rng = mulberry32(420771337);
  const catalog: ElementDef[] = [];
  const usedNames = new Set<string>();
  let id = 1;

  for (const cfg of RARITIES) {
    const prefixes = PREFIXES[cfg.name];
    const cores = CORES[cfg.name];
    const sigs = BESPOKE_ELEMENTS[cfg.name] || [];

    const pairs: Array<[string, string]> = [];
    for (let p = 0; p < prefixes.length; p++) {
      for (let c = 0; c < cores.length; c++) {
        pairs.push([capitalize(prefixes[p]), cores[c]]);
      }
    }
    for (let i = pairs.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [pairs[i], pairs[j]] = [pairs[j], pairs[i]];
    }

    let pairIdx = 0;
    for (let i = 0; i < cfg.count; i++) {
      const t = cfg.count === 1 ? 1 : i / (cfg.count - 1);
      const oddsRaw = cfg.minOdds * Math.pow(cfg.maxOdds / cfg.minOdds, t);
      const odds = i === cfg.count - 1 && cfg.name === '???'
        ? 10_000_000_000_000_000
        : Math.max(2, roundNiceOdds(oddsRaw));

      const cpsRaw = cfg.minCps * Math.pow(cfg.maxCps / cfg.minCps, t);
      const cps = cpsRaw < 10 ? Math.round(cpsRaw * 100) / 100 : Math.round(cpsRaw);

      let name = '';
      let lore = '';

      // Place bespoke hand-authored elements at the rarest end (or entire tier for Transcendent/Godlike/???)
      const sigSlot = i - (cfg.count - sigs.length);
      if (sigSlot >= 0 && sigSlot < sigs.length && !usedNames.has(sigs[sigSlot].name)) {
        name = sigs[sigSlot].name;
        lore = sigs[sigSlot].lore;
      } else {
        while (pairIdx < pairs.length) {
          const [pref, core] = pairs[pairIdx++];
          const candidate = pref === core ? `${pref} Essence` : `${pref} ${core}`;
          if (!usedNames.has(candidate)) {
            name = candidate;
            break;
          }
        }
        if (!name) {
          name = `${cfg.name} Relic ${romanize((i % 20) + 1)}`;
        }
        lore = generateUniqueLore(id, name, cfg.index);
      }

      usedNames.add(name);

      const hue = cfg.name === 'Prismatic'
        ? ((i * 360) / Math.max(1, cfg.count) + rng() * 18) % 360
        : (cfg.baseHue + (rng() - 0.5) * cfg.hueSpan * 2 + t * 14 + 360) % 360;
      const secHue = cfg.name === 'Prismatic'
        ? (hue + 115) % 360
        : (hue + 28 + rng() * 34) % 360;
      const primary = hslToHex(hue, cfg.saturation, cfg.lightness);
      const secondary = hslToHex(secHue, Math.min(100, cfg.saturation + 6), Math.max(48, cfg.lightness - 12));
      const glow = hslToHex(hue, 100, Math.min(94, cfg.lightness + 14));

      catalog.push({
        id,
        name,
        symbol: makeSymbol(name, id),
        rarity: cfg.name,
        rarityIndex: cfg.index,
        odds,
        cps,
        primary,
        secondary,
        glow,
        hue,
        aura: cfg.aura,
        rings: 1 + Math.floor(cfg.index / 3) + (i % 2),
        particles: 16 + cfg.index * 7 + (i % 9),
        spinSpeed: 0.4 + (rng() * 0.65) + cfg.index * 0.04,
        lore,
      });
      id++;
    }
  }

  return catalog;
}

export const ELEMENTS: ElementDef[] = buildCatalog();
export const ELEMENT_BY_ID: Map<number, ElementDef> = new Map(ELEMENTS.map((e) => [e.id, e]));
export const RARITY_MAP: Record<RarityName, RarityConfig> = Object.fromEntries(
  RARITIES.map((r) => [r.name, r])
) as Record<RarityName, RarityConfig>;

// Precompute rarer-to-commoner checks with strict diminishing luck on extreme tiers
export function rollElement(luckMultiplier = 1): ElementDef {
  const effLuck = Math.max(1, luckMultiplier);
  for (let r = RARITIES.length - 1; r >= 1; r--) {
    const cfg = RARITIES[r];
    let luckBoost: number;
    if (cfg.name === '???') {
      // ??? resists luck heavily — borderline impossible without astronomical luck
      luckBoost = Math.pow(effLuck, 0.34);
    } else if (r >= 11) {
      luckBoost = Math.pow(effLuck, 0.64);
    } else if (r >= 8) {
      luckBoost = Math.pow(effLuck, 0.78);
    } else {
      luckBoost = Math.pow(effLuck, 0.9);
    }
    const tierBaseProb = Math.min(0.28, (1 / cfg.minOdds) * 1.12);
    const p = Math.min(r >= 12 ? 0.1 : 0.38, tierBaseProb * luckBoost);
    if (Math.random() < p) {
      return pickInRarity(cfg.name, effLuck);
    }
  }
  return pickInRarity('Starter', effLuck);
}

const ELEMENTS_BY_RARITY: Record<RarityName, ElementDef[]> = Object.fromEntries(
  RARITIES.map((r) => [r.name, ELEMENTS.filter((e) => e.rarity === r.name)])
) as Record<RarityName, ElementDef[]>;

export const PUBLIC_RARITIES: RarityConfig[] = RARITIES.filter((r) => r.name !== '???');
export const PUBLIC_ELEMENTS: ElementDef[] = ELEMENTS.filter((e) => e.rarity !== '???');

export function getElementsByRarity(rarity: RarityName): ElementDef[] {
  return ELEMENTS_BY_RARITY[rarity] || [];
}

function pickInRarity(rarity: RarityName, luck: number): ElementDef {
  const list = ELEMENTS_BY_RARITY[rarity];
  const bias = Math.max(0.55, 1.75 - Math.log10(Math.max(1, luck)) * 0.1);
  const u = Math.pow(Math.random(), bias);
  const idx = Math.min(list.length - 1, Math.floor((1 - u) * list.length));
  return list[idx];
}

export type UpgradeKey = 'luck' | 'speed' | 'ciphers' | 'slots' | 'multi';

export interface UpgradeDef {
  key: UpgradeKey;
  name: string;
  description: string;
  baseCost: number;
  costGrowth: number;
  maxLevel: number;
  formatEffect: (level: number) => string;
}

export const UPGRADES: UpgradeDef[] = [
  {
    key: 'luck',
    name: 'Fortune Lens',
    description: 'Bends probability toward rarer celestial tiers on every roll.',
    baseCost: 20,
    costGrowth: 2.4,
    maxLevel: 80,
    formatEffect: (lv) => `${formatCompact(getLuckMultiplier(lv))}x Luck`,
  },
  {
    key: 'ciphers',
    name: 'Aether Conduit',
    description: 'Amplifies passive Cipher generation from all equipped and stored elements.',
    baseCost: 25,
    costGrowth: 2.45,
    maxLevel: 80,
    formatEffect: (lv) => `${formatCompact(getCipherMultiplier(lv))}x Ciphers`,
  },
  {
    key: 'speed',
    name: 'Chrono Coil',
    description: 'Shortens recovery delay between deliberate spins on the scroll.',
    baseCost: 40,
    costGrowth: 2.6,
    maxLevel: 25,
    formatEffect: (lv) => `${getRollCooldownMs(lv)}ms`,
  },
  {
    key: 'slots',
    name: 'Resonance Seals',
    description: 'Inscribe additional active elements simultaneously for full Cipher yield.',
    baseCost: 220,
    costGrowth: 6.5,
    maxLevel: 5,
    formatEffect: (lv) => `${getMaxSlots(lv)} Active Seals`,
  },
  {
    key: 'multi',
    name: 'Burst Prism',
    description: 'Unfurl multiple elements at once in a single celestial pull.',
    baseCost: 380,
    costGrowth: 7.2,
    maxLevel: 4,
    formatEffect: (lv) => `${getMultiRollCount(lv)}x per Roll`,
  },
];

export function getUpgradeCost(key: UpgradeKey, currentLevel: number): number {
  const def = UPGRADES.find((u) => u.key === key)!;
  return Math.floor(def.baseCost * Math.pow(def.costGrowth, currentLevel));
}

export function getLuckMultiplier(level: number): number {
  if (level <= 0) return 1;
  return Number(Math.pow(1.22, level).toPrecision(3));
}

export interface LuckBoosterDef {
  id: string;
  name: string;
  multiplier: number;
  cost: number;
  tagline: string;
}

export const LUCK_BOOSTERS: LuckBoosterDef[] = [
  { id: 'clover', name: 'Clover', multiplier: 2, cost: 85, tagline: 'Pressed four-leaf charm waxed onto today’s folio.' },
  { id: 'luck_pistol', name: 'Luck Pistol', multiplier: 3, cost: 340, tagline: 'Flintlock of bent probability aimed at brighter stars.' },
  { id: 'luck_engine', name: 'Luck Engine', multiplier: 5, cost: 1_500, tagline: 'Twin brass flywheels spinning odds in your favor.' },
  { id: 'luck_booster', name: 'Luck Booster', multiplier: 7, cost: 6_500, tagline: 'Pressurized aether injector for rarer threads.' },
  { id: 'fortune_turbine', name: 'Fortune Turbine', multiplier: 12, cost: 32_000, tagline: 'Compresses starlight into denser anomaly streams.' },
  { id: 'probability_rifle', name: 'Probability Rifle', multiplier: 20, cost: 165_000, tagline: 'Long-range sighting along unlikely horizons.' },
  { id: 'starlight_catalyst', name: 'Starlight Catalyst', multiplier: 35, cost: 920_000, tagline: 'Ignites dormant celestial resonance on the vellum.' },
  { id: 'astral_reactor', name: 'Astral Reactor', multiplier: 60, cost: 6_200_000, tagline: 'Sustained orbital fusion of pure chance.' },
  { id: 'chrono_dice', name: 'Chrono Dice', multiplier: 110, cost: 45_000_000, tagline: 'Casts each instant twice and keeps the brighter ink.' },
  { id: 'quantum_beacon', name: 'Quantum Beacon', multiplier: 220, cost: 380_000_000, tagline: 'Summons waveforms across collapsed timelines.' },
  { id: 'celestial_overdrive', name: 'Celestial Overdrive', multiplier: 500, cost: 4_200_000_000, tagline: 'Redlines the ecliptic loom beyond safe tolerances.' },
  { id: 'omniscience_core', name: 'Omniscience Core', multiplier: 1250, cost: 55_000_000_000, tagline: 'Glimpses forbidden outcomes written outside the index.' },
];

export const BOOSTER_BY_ID: Record<string, LuckBoosterDef> = Object.fromEntries(
  LUCK_BOOSTERS.map((b) => [b.id, b])
);

export function getBoosterMultiplier(boosterId: string | null | undefined): number {
  if (!boosterId) return 1;
  return BOOSTER_BY_ID[boosterId]?.multiplier || 1;
}

export function getTodayUtcKey(nowMs = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

// Smooth daily roll cost scaling (1.10x per roll today, resets midnight UTC):
// 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 3, 3, 3, 4... capped at 1e16
const MAX_ROLL_COST = 1e16;
export const ROLL_COST_GROWTH = 1.1;

export function getSingleRollCost(rollsToday: number): number {
  const n = Math.max(0, Math.floor(rollsToday));
  if (n === 0) return 1;
  const raw = Math.pow(ROLL_COST_GROWTH, Math.min(n, 420));
  if (!Number.isFinite(raw) || raw >= MAX_ROLL_COST) return MAX_ROLL_COST;
  return Math.max(1, Math.round(raw));
}

export function getBurstRollCost(rollsToday: number, count: number): number {
  let total = 0;
  for (let i = 0; i < count; i++) {
    total += getSingleRollCost(rollsToday + i);
    if (total >= MAX_ROLL_COST * 10) return MAX_ROLL_COST * 10;
  }
  return total;
}

export function getSellValue(el: ElementDef): number {
  return Math.max(3, Math.round(el.cps * 45 + Math.pow(el.odds, 0.48) * 3));
}

export const FRENZY_LUCK_MULTIPLIER = 3;

export function getFrenzyInfo(nowMs = Date.now(), forcedUntilMs = 0): {
  active: boolean;
  secondsRemaining: number;
  secondsUntilNext: number;
  multiplier: number;
} {
  if (forcedUntilMs > nowMs) {
    return {
      active: true,
      secondsRemaining: Math.ceil((forcedUntilMs - nowMs) / 1000),
      secondsUntilNext: 0,
      multiplier: FRENZY_LUCK_MULTIPLIER,
    };
  }
  const d = new Date(nowMs);
  const secInHour = d.getUTCMinutes() * 60 + d.getUTCSeconds();
  if (secInHour < 300) {
    return {
      active: true,
      secondsRemaining: 300 - secInHour,
      secondsUntilNext: 0,
      multiplier: FRENZY_LUCK_MULTIPLIER,
    };
  }
  return {
    active: false,
    secondsRemaining: 0,
    secondsUntilNext: 3600 - secInHour,
    multiplier: 1,
  };
}

export function formatMmSs(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function getCipherMultiplier(level: number): number {
  if (level <= 0) return 1;
  return Number(Math.pow(1.85, level).toPrecision(3));
}

export function getRollCooldownMs(level: number): number {
  return Math.max(120, Math.round(920 * Math.pow(0.91, level)));
}

export function getMultiRollCount(level: number): number {
  const counts = [1, 2, 3, 5, 10];
  return counts[Math.min(counts.length - 1, Math.max(0, level))];
}

export function computeUserCps(
  equippedIds: number[],
  inventory: Record<string, number>,
  cipherUpgradeLevel: number
): number {
  // Always grant a gentle baseline Sanctum pulse so players never sit stuck at 0/s
  let base = 2.0;
  const equippedSet = new Set(equippedIds);
  for (const id of equippedIds) {
    if ((inventory[String(id)] || 0) <= 0) continue;
    const el = ELEMENT_BY_ID.get(id);
    if (el) base += el.cps * 3;
  }
  // Passive 25% vault yield from unique owned elements not currently equipped
  for (const [idStr, count] of Object.entries(inventory)) {
    if (count > 0) {
      const id = Number(idStr);
      if (!equippedSet.has(id)) {
        const el = ELEMENT_BY_ID.get(id);
        if (el) base += el.cps * 0.75;
      }
    }
  }
  return base * getCipherMultiplier(cipherUpgradeLevel);
}

const SUFFIXES = [
  { v: 1e18, s: 'Qi' },
  { v: 1e15, s: 'Qa' },
  { v: 1e12, s: 'T' },
  { v: 1e9, s: 'B' },
  { v: 1e6, s: 'M' },
  { v: 1e3, s: 'K' },
];

export function formatCompact(n: number): string {
  if (!Number.isFinite(n)) return '∞';
  const abs = Math.abs(n);
  for (const { v, s } of SUFFIXES) {
    if (abs >= v) {
      const d = n / v;
      return `${d >= 100 ? d.toFixed(0) : d >= 10 ? d.toFixed(1) : d.toFixed(2).replace(/\.00$/, '')}${s}`;
    }
  }
  if (abs < 10 && abs !== Math.floor(abs)) {
    return n.toFixed(2).replace(/0$/, '').replace(/\.$/, '');
  }
  return Math.floor(n).toLocaleString('en-US');
}

export function formatOdds(odds: number): string {
  if (odds >= 1e9) return `1 in ${formatCompact(odds)}`;
  return `1 in ${Math.round(odds).toLocaleString('en-US')}`;
}

export function formatExactOdds(odds: number): string {
  return `1 in ${Math.round(odds).toLocaleString('en-US')}`;
}
