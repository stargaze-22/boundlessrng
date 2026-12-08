export type ThemeId = 'ethereal' | 'astronomical' | 'ancient' | 'eclipse' | 'sanctum';

export interface ThemeConfig {
  id: ThemeId;
  label: string;
  swatch: string;
  bgInner: string;
  bgMid: string;
  bgOuter: string;
  aurora1: string;
  aurora2: string;
  aurora3: string;
  starTints: string[];
  lineRgb: string;
  cursorLineRgb: string;
  cursorHalo: string;
  rippleRgb: string;
  astrolabePrimary: string;
  astrolabeSecondary: string;
  accentHex: string;
}

export const THEMES: Record<ThemeId, ThemeConfig> = {
  ethereal: {
    id: 'ethereal',
    label: 'Ethereal',
    swatch: '#c7d8ff',
    bgInner: '#131936',
    bgMid: '#080b1c',
    bgOuter: '#03040c',
    aurora1: 'rgba(147, 197, 253, 0.14)',
    aurora2: 'rgba(196, 181, 253, 0.12)',
    aurora3: 'rgba(240, 171, 252, 0.08)',
    starTints: ['238,244,255', '199,216,255', '221,214,254', '186,230,253', '253,244,255'],
    lineRgb: '196, 214, 255',
    cursorLineRgb: '224, 238, 255',
    cursorHalo: 'rgba(191, 219, 254, 0.16)',
    rippleRgb: '216, 232, 255',
    astrolabePrimary: '#c7d8ff',
    astrolabeSecondary: '#e9d5ff',
    accentHex: '#dbeafe',
  },
  astronomical: {
    id: 'astronomical',
    label: 'Astronomical',
    swatch: '#67e8f9',
    bgInner: '#0a1c30',
    bgMid: '#040d1a',
    bgOuter: '#02050b',
    aurora1: 'rgba(56, 189, 248, 0.13)',
    aurora2: 'rgba(45, 212, 191, 0.10)',
    aurora3: 'rgba(251, 191, 36, 0.06)',
    starTints: ['224,242,254', '103,232,249', '186,230,253', '253,230,138', '165,243,252'],
    lineRgb: '125, 211, 252',
    cursorLineRgb: '165, 243, 252',
    cursorHalo: 'rgba(103, 232, 249, 0.16)',
    rippleRgb: '125, 211, 252',
    astrolabePrimary: '#67e8f9',
    astrolabeSecondary: '#fde68a',
    accentHex: '#7dd3fc',
  },
  ancient: {
    id: 'ancient',
    label: 'Ancient',
    swatch: '#dfc07c',
    bgInner: '#231a0f',
    bgMid: '#140f09',
    bgOuter: '#090704',
    aurora1: 'rgba(223, 182, 102, 0.11)',
    aurora2: 'rgba(186, 138, 68, 0.085)',
    aurora3: 'rgba(247, 226, 173, 0.06)',
    starTints: ['247,226,173', '223,192,124', '255,244,218', '214,180,120', '244,215,158'],
    lineRgb: '223, 192, 124',
    cursorLineRgb: '250, 232, 188',
    cursorHalo: 'rgba(235, 198, 128, 0.15)',
    rippleRgb: '247, 226, 173',
    astrolabePrimary: '#dfc07c',
    astrolabeSecondary: '#f7e2ad',
    accentHex: '#dfc07c',
  },
  eclipse: {
    id: 'eclipse',
    label: 'Eclipse',
    swatch: '#fda4af',
    bgInner: '#260d18',
    bgMid: '#11060c',
    bgOuter: '#060205',
    aurora1: 'rgba(244, 63, 94, 0.13)',
    aurora2: 'rgba(192, 132, 252, 0.10)',
    aurora3: 'rgba(251, 146, 60, 0.07)',
    starTints: ['255,228,230', '253,164,175', '254,215,170', '245,208,254', '255,241,242'],
    lineRgb: '253, 164, 175',
    cursorLineRgb: '254, 215, 170',
    cursorHalo: 'rgba(251, 113, 133, 0.15)',
    rippleRgb: '253, 164, 175',
    astrolabePrimary: '#fda4af',
    astrolabeSecondary: '#fed7aa',
    accentHex: '#fda4af',
  },
  sanctum: {
    id: 'sanctum',
    label: 'Sanctum',
    swatch: '#6ee7b7',
    bgInner: '#0a221d',
    bgMid: '#051210',
    bgOuter: '#020807',
    aurora1: 'rgba(52, 211, 153, 0.13)',
    aurora2: 'rgba(94, 234, 212, 0.095)',
    aurora3: 'rgba(253, 230, 138, 0.06)',
    starTints: ['209,250,229', '110,231,183', '153,246,228', '254,243,199', '236,253,245'],
    lineRgb: '110, 231, 183',
    cursorLineRgb: '209, 250, 229',
    cursorHalo: 'rgba(110, 231, 183, 0.15)',
    rippleRgb: '167, 243, 208',
    astrolabePrimary: '#6ee7b7',
    astrolabeSecondary: '#fef3c7',
    accentHex: '#6ee7b7',
  },
};

export const THEME_LIST: ThemeConfig[] = [
  THEMES.ethereal,
  THEMES.astronomical,
  THEMES.ancient,
  THEMES.eclipse,
  THEMES.sanctum,
];

export function isValidTheme(val: unknown): val is ThemeId {
  return typeof val === 'string' && val in THEMES;
}

const GLITCH_CHARS = ['̸', '̷', '̶', '̴', '̵', '̨', '̧', '̡', '̢', '̛'];
const SWAP_GLYPHS = 'ØΔΞΨ◊¥§01#?';

export function corruptName(input: string, seed = 7): string {
  let out = '';
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === ' ') {
      out += ' ';
      continue;
    }
    const h = (i * 31 + seed * 17 + ch.charCodeAt(0)) % 100;
    if (h < 22) {
      out += SWAP_GLYPHS[(h + i) % SWAP_GLYPHS.length];
    } else {
      out += ch;
    }
    if (h % 3 === 0) {
      out += GLITCH_CHARS[(h + i) % GLITCH_CHARS.length];
    }
    if (h % 7 === 0) {
      out += GLITCH_CHARS[(h * 3 + i) % GLITCH_CHARS.length];
    }
  }
  return out;
}
