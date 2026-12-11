export interface AppTheme {
  id: string;
  family: string;
  isDark: boolean;
  bg: string;
  bgGradient: string;
  bgPattern: string;
  surface: string;
  surfaceGlass: string;
  surfaceElevated: string;
  surfaceSoft: string;
  border: string;
  borderStrong: string;
  text: string;
  textMuted: string;
  accent: string;
  accentHover: string;
  accentFg: string;
  accentSoft: string;
  gold: string;
  goldSoft: string;
  shadow: string;
  shadowElevated: string;
  radiusCard: string;
  displayTracking: string;
}

interface PaletteSeed {
  family: string;
  isDark: boolean;
  bg: [number, number, number];
  surface: [number, number, number];
  accent: [number, number, number];
  gold: [number, number, number];
  glowA: [number, number, number];
  glowB: [number, number, number];
  patternMode: 'bokeh' | 'silk' | 'stars' | 'halo';
  radiusCard: string;
  displayTracking: string;
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function toHex(rgb: [number, number, number]): string {
  return (
    '#' +
    rgb
      .map((v) => clampByte(v).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function mixRgb(
  a: [number, number, number],
  b: [number, number, number],
  weightB: number
): [number, number, number] {
  const w = Math.max(0, Math.min(1, weightB));
  return [
    clampByte(a[0] * (1 - w) + b[0] * w),
    clampByte(a[1] * (1 - w) + b[1] * w),
    clampByte(a[2] * (1 - w) + b[2] * w),
  ];
}

function relativeLuminance(rgb: [number, number, number]): number {
  const linearize = (channel: number) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const [r, g, b] = rgb.map(linearize);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexToRgb(hexA));
  const lumB = relativeLuminance(hexToRgb(hexB));
  const brightest = Math.max(lumA, lumB);
  const darkest = Math.min(lumA, lumB);
  return (brightest + 0.05) / (darkest + 0.05);
}

function ensureTextContrast(
  candidateRgb: [number, number, number],
  bgHex: string,
  surfaceHex: string,
  isDark: boolean,
  minRatio: number
): string {
  let current = candidateRgb;
  const target: [number, number, number] = isDark ? [252, 247, 249] : [26, 14, 20];
  for (let i = 0; i <= 20; i++) {
    const hex = toHex(current);
    if (contrastRatio(hex, bgHex) >= minRatio && contrastRatio(hex, surfaceHex) >= minRatio) {
      return hex;
    }
    current = mixRgb(current, target, 0.14);
  }
  return toHex(target);
}

function buildPattern(
  mode: PaletteSeed['patternMode'],
  glowA: string,
  glowB: string,
  isDark: boolean
): string {
  const a1 = isDark ? 0.14 : 0.12;
  const a2 = isDark ? 0.1 : 0.09;
  const [r1, g1, b1] = hexToRgb(glowA);
  const [r2, g2, b2] = hexToRgb(glowB);

  if (mode === 'stars') {
    return `radial-gradient(circle at 18% 22%, rgba(${r1},${g1},${b1},${a1}) 0%, transparent 42%), radial-gradient(circle at 82% 16%, rgba(${r2},${g2},${b2},${a2}) 0%, transparent 38%), radial-gradient(circle at 52% 88%, rgba(${r1},${g1},${b1},${a2 * 0.9}) 0%, transparent 45%)`;
  }
  if (mode === 'silk') {
    return `radial-gradient(ellipse 75% 55% at 10% 0%, rgba(${r1},${g1},${b1},${a1}) 0%, transparent 65%), radial-gradient(ellipse 65% 50% at 92% 100%, rgba(${r2},${g2},${b2},${a2}) 0%, transparent 65%)`;
  }
  if (mode === 'halo') {
    return `radial-gradient(circle at 50% -10%, rgba(${r1},${g1},${b1},${a1 * 1.15}) 0%, transparent 55%), radial-gradient(circle at 88% 72%, rgba(${r2},${g2},${b2},${a2}) 0%, transparent 45%)`;
  }
  return `radial-gradient(circle at 12% 18%, rgba(${r1},${g1},${b1},${a1}) 0%, transparent 44%), radial-gradient(circle at 85% 28%, rgba(${r2},${g2},${b2},${a2}) 0%, transparent 40%), radial-gradient(circle at 30% 84%, rgba(${r2},${g2},${b2},${a2 * 0.85}) 0%, transparent 45%)`;
}

const FAMILY_SEEDS: PaletteSeed[] = [
  {
    family: 'Romantic Luxury',
    isDark: false,
    bg: [253, 249, 248],
    surface: [255, 255, 255],
    accent: [107, 29, 54],
    gold: [197, 155, 87],
    glowA: [228, 178, 193],
    glowB: [225, 195, 138],
    patternMode: 'silk',
    radiusCard: '24px',
    displayTracking: '-0.015em',
  },
  {
    family: 'Midnight Love',
    isDark: true,
    bg: [16, 11, 18],
    surface: [27, 19, 31],
    accent: [219, 76, 118],
    gold: [226, 186, 116],
    glowA: [168, 42, 86],
    glowB: [197, 145, 76],
    patternMode: 'stars',
    radiusCard: '24px',
    displayTracking: '-0.01em',
  },
  {
    family: 'Rose Gold',
    isDark: false,
    bg: [252, 245, 244],
    surface: [255, 252, 251],
    accent: [158, 56, 78],
    gold: [186, 132, 102],
    glowA: [238, 189, 184],
    glowB: [224, 178, 148],
    patternMode: 'halo',
    radiusCard: '26px',
    displayTracking: '-0.012em',
  },
  {
    family: 'Velvet Romance',
    isDark: true,
    bg: [24, 12, 20],
    surface: [38, 20, 32],
    accent: [224, 88, 124],
    gold: [232, 196, 134],
    glowA: [148, 34, 72],
    glowB: [194, 142, 86],
    patternMode: 'bokeh',
    radiusCard: '26px',
    displayTracking: '-0.01em',
  },
  {
    family: 'Ocean Dreams',
    isDark: false,
    bg: [244, 249, 252],
    surface: [255, 255, 255],
    accent: [28, 92, 132],
    gold: [184, 148, 86],
    glowA: [173, 214, 236],
    glowB: [220, 198, 152],
    patternMode: 'silk',
    radiusCard: '22px',
    displayTracking: '-0.015em',
  },
  {
    family: 'Golden Memories',
    isDark: false,
    bg: [252, 248, 240],
    surface: [255, 253, 249],
    accent: [122, 42, 48],
    gold: [178, 132, 52],
    glowA: [236, 206, 146],
    glowB: [226, 174, 174],
    patternMode: 'halo',
    radiusCard: '24px',
    displayTracking: '-0.01em',
  },
  {
    family: 'Crystal Hearts',
    isDark: false,
    bg: [249, 246, 252],
    surface: [255, 255, 255],
    accent: [146, 38, 92],
    gold: [176, 142, 110],
    glowA: [224, 190, 238],
    glowB: [240, 194, 212],
    patternMode: 'bokeh',
    radiusCard: '28px',
    displayTracking: '-0.015em',
  },
  {
    family: 'Elegant Burgundy',
    isDark: true,
    bg: [28, 11, 17],
    surface: [44, 19, 28],
    accent: [226, 82, 114],
    gold: [230, 190, 120],
    glowA: [134, 28, 56],
    glowB: [204, 160, 92],
    patternMode: 'silk',
    radiusCard: '24px',
    displayTracking: '-0.01em',
  },
  {
    family: 'Aurora Romance',
    isDark: true,
    bg: [13, 19, 28],
    surface: [22, 31, 44],
    accent: [214, 92, 138],
    gold: [124, 206, 186],
    glowA: [64, 162, 168],
    glowB: [168, 68, 128],
    patternMode: 'halo',
    radiusCard: '26px',
    displayTracking: '-0.012em',
  },
  {
    family: 'Celestial Love',
    isDark: true,
    bg: [12, 15, 30],
    surface: [21, 26, 48],
    accent: [224, 96, 142],
    gold: [234, 202, 132],
    glowA: [82, 96, 196],
    glowB: [208, 158, 96],
    patternMode: 'stars',
    radiusCard: '24px',
    displayTracking: '-0.01em',
  },
  {
    family: 'Minimal Luxury',
    isDark: false,
    bg: [248, 246, 244],
    surface: [255, 255, 255],
    accent: [92, 34, 48],
    gold: [168, 138, 92],
    glowA: [224, 214, 206],
    glowB: [230, 212, 184],
    patternMode: 'silk',
    radiusCard: '20px',
    displayTracking: '-0.02em',
  },
  {
    family: 'Royal Pink',
    isDark: false,
    bg: [254, 244, 248],
    surface: [255, 253, 254],
    accent: [158, 32, 78],
    gold: [194, 148, 86],
    glowA: [244, 182, 208],
    glowB: [234, 198, 152],
    patternMode: 'bokeh',
    radiusCard: '26px',
    displayTracking: '-0.012em',
  },
  {
    family: 'Moonlight',
    isDark: true,
    bg: [17, 20, 28],
    surface: [27, 32, 43],
    accent: [210, 102, 136],
    gold: [218, 192, 148],
    glowA: [112, 132, 184],
    glowB: [188, 136, 162],
    patternMode: 'stars',
    radiusCard: '24px',
    displayTracking: '-0.012em',
  },
  {
    family: 'Eternal Memories',
    isDark: false,
    bg: [250, 246, 240],
    surface: [255, 254, 251],
    accent: [116, 48, 56],
    gold: [172, 134, 72],
    glowA: [232, 212, 182],
    glowB: [226, 192, 188],
    patternMode: 'silk',
    radiusCard: '22px',
    displayTracking: '-0.015em',
  },
  {
    family: 'Diamond Romance',
    isDark: false,
    bg: [246, 248, 252],
    surface: [255, 255, 255],
    accent: [118, 36, 82],
    gold: [172, 146, 104],
    glowA: [198, 214, 240],
    glowB: [236, 196, 218],
    patternMode: 'halo',
    radiusCard: '24px',
    displayTracking: '-0.015em',
  },
  {
    family: 'Sunset Embrace',
    isDark: true,
    bg: [26, 14, 18],
    surface: [40, 22, 27],
    accent: [232, 104, 114],
    gold: [236, 184, 112],
    glowA: [198, 86, 74],
    glowB: [224, 152, 82],
    patternMode: 'halo',
    radiusCard: '26px',
    displayTracking: '-0.01em',
  },
];

// 22 carefully calibrated micro-shifts per family -> 16 * 22 = 352 distinct themes
const VARIATIONS_PER_FAMILY = 22;

function buildThemeCatalog(): AppTheme[] {
  const themes: AppTheme[] = [];
  const tintPalette: [number, number, number][] = [
    [214, 132, 156],
    [198, 154, 96],
    [164, 126, 188],
    [122, 166, 204],
    [224, 148, 132],
    [138, 182, 164],
    [194, 112, 144],
    [212, 174, 118],
    [152, 148, 208],
    [186, 124, 132],
    [118, 174, 192],
  ];

  FAMILY_SEEDS.forEach((seed, fIdx) => {
    for (let v = 0; v < VARIATIONS_PER_FAMILY; v++) {
      const tint = tintPalette[(fIdx * 3 + v) % tintPalette.length];
      const tintWeight = seed.isDark ? 0.04 + (v % 5) * 0.025 : 0.03 + (v % 5) * 0.02;
      const accentShift = (v % 7) * 0.045;
      const accentBias = tintPalette[(v + fIdx) % tintPalette.length];

      const bgRgb = mixRgb(seed.bg, tint, tintWeight);
      const surfaceBase = seed.isDark
        ? mixRgb(seed.surface, tint, tintWeight * 0.9)
        : mixRgb(seed.surface, bgRgb, 0.25);
      const elevatedRgb = seed.isDark
        ? mixRgb(surfaceBase, [255, 245, 250], 0.07)
        : mixRgb([255, 255, 255], surfaceBase, 0.25);
      const softRgb = seed.isDark
        ? mixRgb(surfaceBase, tint, 0.14)
        : mixRgb(bgRgb, tint, 0.2);

      let accentRgb = mixRgb(seed.accent, accentBias, accentShift);
      // Ensure accent has crisp contrast with either white or deep ink
      const bgHex = toHex(bgRgb);
      const surfaceHex = toHex(surfaceBase);

      // Keep accent vibrant & legible
      let accentHex = toHex(accentRgb);
      if (seed.isDark) {
        for (let step = 0; step < 8; step++) {
          if (contrastRatio(accentHex, surfaceHex) >= 3.2) break;
          accentRgb = mixRgb(accentRgb, [255, 210, 224], 0.16);
          accentHex = toHex(accentRgb);
        }
      } else {
        for (let step = 0; step < 8; step++) {
          if (contrastRatio('#FFFFFF', accentHex) >= 4.6) break;
          accentRgb = mixRgb(accentRgb, [42, 12, 24], 0.14);
          accentHex = toHex(accentRgb);
        }
      }

      const accentFg =
        contrastRatio('#FFFFFF', accentHex) >= contrastRatio('#1A0D13', accentHex)
          ? '#FFFFFF'
          : '#1A0D13';

      const accentHover = seed.isDark
        ? toHex(mixRgb(accentRgb, [255, 255, 255], 0.14))
        : toHex(mixRgb(accentRgb, [20, 6, 12], 0.18));

      const goldRgb = mixRgb(seed.gold, accentBias, (v % 4) * 0.05);
      const goldHex = toHex(goldRgb);

      const textPrimary = ensureTextContrast(
        seed.isDark ? [246, 238, 242] : [35, 21, 27],
        bgHex,
        surfaceHex,
        seed.isDark,
        7.5
      );
      const textMuted = ensureTextContrast(
        seed.isDark ? [196, 178, 188] : [102, 78, 88],
        bgHex,
        surfaceHex,
        seed.isDark,
        4.6
      );

      const glowAHex = toHex(mixRgb(seed.glowA, tint, (v % 6) * 0.08));
      const glowBHex = toHex(mixRgb(seed.glowB, accentBias, (v % 5) * 0.08));

      const angle = 125 + ((fIdx * 17 + v * 19) % 110);
      const gradEnd = toHex(mixRgb(bgRgb, seed.isDark ? [8, 6, 12] : tint, seed.isDark ? 0.35 : 0.16));

      const borderRgb = seed.isDark
        ? mixRgb(surfaceBase, [255, 220, 235], 0.14)
        : mixRgb(bgRgb, seed.accent, 0.14);
      const borderStrongRgb = seed.isDark
        ? mixRgb(surfaceBase, [255, 220, 235], 0.25)
        : mixRgb(bgRgb, seed.accent, 0.24);

      const [sr, sg, sb] = seed.isDark ? [4, 2, 8] : accentRgb;
      const shadow = seed.isDark
        ? `0 12px 32px -12px rgba(${sr},${sg},${sb},0.65)`
        : `0 10px 28px -14px rgba(${sr},${sg},${sb},0.16)`;
      const shadowElevated = seed.isDark
        ? `0 20px 48px -16px rgba(${sr},${sg},${sb},0.8)`
        : `0 18px 42px -18px rgba(${sr},${sg},${sb},0.22)`;

      const patternModes: PaletteSeed['patternMode'][] = ['bokeh', 'silk', 'stars', 'halo'];
      const chosenPattern = patternModes[(patternModes.indexOf(seed.patternMode) + (v % 2)) % patternModes.length];

      const [ar, ag, ab] = accentRgb;
      const [gr, gg, gb] = goldRgb;
      const [srfR, srfG, srfB] = surfaceBase;

      const slug = seed.family.toLowerCase().replace(/[^a-z0-9]+/g, '_');
      const id = `${slug}_${String(v + 1).padStart(2, '0')}`;

      themes.push({
        id,
        family: seed.family,
        isDark: seed.isDark,
        bg: bgHex,
        bgGradient: `linear-gradient(${angle}deg, ${bgHex} 0%, ${gradEnd} 100%)`,
        bgPattern: buildPattern(chosenPattern, glowAHex, glowBHex, seed.isDark),
        surface: surfaceHex,
        surfaceGlass: seed.isDark
          ? `rgba(${srfR}, ${srfG}, ${srfB}, 0.78)`
          : `rgba(${srfR}, ${srfG}, ${srfB}, 0.84)`,
        surfaceElevated: toHex(elevatedRgb),
        surfaceSoft: toHex(softRgb),
        border: toHex(borderRgb),
        borderStrong: toHex(borderStrongRgb),
        text: textPrimary,
        textMuted,
        accent: accentHex,
        accentHover,
        accentFg,
        accentSoft: seed.isDark
          ? `rgba(${ar}, ${ag}, ${ab}, 0.16)`
          : `rgba(${ar}, ${ag}, ${ab}, 0.09)`,
        gold: goldHex,
        goldSoft: seed.isDark
          ? `rgba(${gr}, ${gg}, ${gb}, 0.16)`
          : `rgba(${gr}, ${gg}, ${gb}, 0.12)`,
        shadow,
        shadowElevated,
        radiusCard: seed.radiusCard,
        displayTracking: seed.displayTracking,
      });
    }
  });

  return themes;
}

export const THEME_CATALOG: AppTheme[] = buildThemeCatalog();

export function getThemeById(themeId?: string | null): AppTheme {
  if (themeId) {
    const found = THEME_CATALOG.find((t) => t.id === themeId);
    if (found) return found;
  }
  return THEME_CATALOG[0];
}

export function pickNextSessionTheme(lastThemeId?: string | null): AppTheme {
  const pool = lastThemeId
    ? THEME_CATALOG.filter((t) => t.id !== lastThemeId)
    : THEME_CATALOG;
  const source = pool.length > 0 ? pool : THEME_CATALOG;

  let index = 0;
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    index = buf[0] % source.length;
  } else {
    index = Math.floor(Math.random() * source.length);
  }
  return source[index];
}

export function applyThemeToDocument(theme: AppTheme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.setProperty('--va-bg', theme.bg);
  root.style.setProperty('--va-bg-gradient', theme.bgGradient);
  root.style.setProperty('--va-bg-pattern', theme.bgPattern);
  root.style.setProperty('--va-surface', theme.surface);
  root.style.setProperty('--va-surface-glass', theme.surfaceGlass);
  root.style.setProperty('--va-surface-elevated', theme.surfaceElevated);
  root.style.setProperty('--va-surface-soft', theme.surfaceSoft);
  root.style.setProperty('--va-border', theme.border);
  root.style.setProperty('--va-border-strong', theme.borderStrong);
  root.style.setProperty('--va-text', theme.text);
  root.style.setProperty('--va-text-muted', theme.textMuted);
  root.style.setProperty('--va-accent', theme.accent);
  root.style.setProperty('--va-accent-hover', theme.accentHover);
  root.style.setProperty('--va-accent-fg', theme.accentFg);
  root.style.setProperty('--va-accent-soft', theme.accentSoft);
  root.style.setProperty('--va-gold', theme.gold);
  root.style.setProperty('--va-gold-soft', theme.goldSoft);
  root.style.setProperty('--va-shadow', theme.shadow);
  root.style.setProperty('--va-shadow-elevated', theme.shadowElevated);
  root.style.setProperty('--va-radius-card', theme.radiusCard);
  root.style.setProperty('--va-display-tracking', theme.displayTracking);
  root.dataset.vaMode = theme.isDark ? 'dark' : 'light';
}
