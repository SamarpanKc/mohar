// The only place UI values live. Every number and colour here comes from
// docs/design/spec.md (§1 colours, §2 type, §3 spacing/radius/elevation).
// Components import from here and never hard-code a hex, size or shadow.
import type { TextStyle, ViewStyle } from 'react-native';
import type { WithSpringConfig } from 'react-native-reanimated';

// §1 Colours ------------------------------------------------------------------

const light = {
  surface: '#EEF2F6',
  surfaceRaised: '#FFFFFF',
  surfaceSunken: '#E3E9EF',
  surfaceGlass: '#FFFFFFDB',
  line: '#DCE3EA',
  ink: '#0A1A2A',
  inkMuted: '#4B5C6D',
  inkSubtle: '#55677A',
  brand: '#0070B8',
  onBrand: '#FFFFFF',
  brandText: '#0068AB',
  brandSoft: '#E0EFFA',
  flow: '#007ECD',
  deep: '#003F67',
  mist: '#F9FDFF',
  spark: '#C6F432',
  tileInk: '#0A1A2A',
  hueSky: '#4AA3E2',
  hueCoral: '#FF7155',
  hueAmber: '#F7B53E',
  hueMint: '#2DBE93',
  moneyIn: '#0B7752',
  moneyInSoft: '#DCF4EA',
  /** Week dots: a good day, and a day over its share. Far apart in hue and lightness so they never read alike. */
  dotGood: '#10A06C',
  dotMissed: '#B3C0CC',
  attention: '#8A5300',
  attentionSoft: '#FDF1DA',
  danger: '#C2381C',
  dangerSoft: '#FCE8E3',
  scrimLight: '#FFFFFF2E',
  scrimInk: '#0A1A2A1A',
  overlay: '#0A1A2A66',
} as const;

export type ColorToken = keyof typeof light;
export type Palette = Record<ColorToken, string>;

const dark: Palette = {
  surface: '#05080C',
  surfaceRaised: '#0F161E',
  surfaceSunken: '#18212B',
  surfaceGlass: '#151E28E0',
  line: '#212C38',
  ink: '#EEF3F8',
  inkMuted: '#C4D1DF',
  inkSubtle: '#A0B0C0',
  brand: '#0975BE',
  onBrand: '#FFFFFF',
  brandText: '#5DB6F2',
  brandSoft: '#0C2538',
  flow: '#007ECD',
  deep: '#003F67',
  mist: '#F9FDFF',
  spark: '#C6F432',
  tileInk: '#0A1A2A',
  hueSky: '#4AA3E2',
  hueCoral: '#FF7155',
  hueAmber: '#F7B53E',
  hueMint: '#2DBE93',
  moneyIn: '#45D3A2',
  moneyInSoft: '#0C2B21',
  dotGood: '#45D3A2',
  dotMissed: '#A0B0C0',
  attention: '#F5B547',
  attentionSoft: '#33240B',
  danger: '#FF8466',
  dangerSoft: '#3A1810',
  scrimLight: '#FFFFFF2E',
  scrimInk: '#0A1A2A1A',
  overlay: '#000000B3',
};

export const colors: { light: Palette; dark: Palette } = { light, dark };

/** Hues used for people and categories. Text and icons on a hue are always tileInk. */
export type Hue = 'sky' | 'coral' | 'amber' | 'mint' | 'spark';
export const hueToken: Record<Hue, ColorToken> = {
  sky: 'hueSky',
  coral: 'hueCoral',
  amber: 'hueAmber',
  mint: 'hueMint',
  spark: 'spark',
};

// §3 Spacing, radius, elevation -----------------------------------------------

export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  smd: 14,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  xxxl: 40,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  avatarSquare: 14,
  field: 16,
  /** Empty-state icon tile (spec §5 Empty state). */
  tile: 20,
  lg: 22,
  xl: 28,
  full: 999,
} as const;

export type Shadows = { shadowSm: ViewStyle; shadowFloat: ViewStyle; shadowStack: ViewStyle };

export const shadows: { light: Shadows; dark: Shadows } = {
  light: {
    shadowSm: { boxShadow: '0px 1px 2px #0A1A2A0F, 0px 2px 6px #0A1A2A0D' },
    shadowFloat: { boxShadow: '0px 10px 30px -8px #0A1A2A33, 0px 2px 8px #0A1A2A14' },
    shadowStack: { boxShadow: '0px -10px 24px -14px #0A1A2A66' },
  },
  dark: {
    shadowSm: { boxShadow: '0px 1px 2px #00000080' },
    shadowFloat: { boxShadow: '0px 12px 32px -6px #000000CC' },
    shadowStack: { boxShadow: '0px -10px 24px -10px #000000CC' },
  },
};

// Fixed component dimensions that the spec states in §5. Kept here so
// components never carry magic numbers.
export const size = {
  touch: 48,
  hairline: 1,
  rowMinHeight: 68,
  avatar: 44,
  avatarPicker: 40,
  /** Smaller than the 48 touch target; the button around it keeps 48. */
  avatarTopBar: 40,
  /** The Mohar mark tile in onboarding headers. */
  logoTile: 36,
  /** Your avatar at the top of Profile (detail screens use 64–96). */
  avatarProfile: 96,
  iconButton: { sm: 36, md: 44, lg: 52 },
  button: { sm: 36, md: 48, lg: 56 },
  chip: 36,
  segment: 36,
  key: 54,
  nudgeTile: 42,
  emptyTile: 60,
  tabBar: 64,
  tabItem: 52,
  addButton: 64,
  topBar: 52,
  pill: 48,
  dot: 8,
  badgeCount: { minWidth: 18, height: 18, paddingH: 5 },
  bar: 8,
  caret: { width: 2, height: 46 },
  handle: { width: 38, height: 5 },
  fieldRow: 52,
  fieldLabel: 52,
  bottomFade: 140,
  feedBottomPadding: 152,
  buttonPadding: { sm: 14, md: 20, lg: 26 },
  /** Small gaps the spec gives inline in §5. */
  gap: { hair: 2, tight: 3, dot: 5, chip: 6 },
  row: { paddingV: 10, paddingH: 18, dividerInset: 76 },
  /** Compact plain rows on the timeline (no card wrapper; 40 avatar + 12 gap + 4 pad = 56 divider inset). */
  plainRow: { minHeight: 56, paddingV: 8, paddingH: 4, avatar: 40, dividerInset: 56 },
  emptyPaddingV: 36,
  emptyTextMaxWidth: 280,
  skeleton: { line1: 12, line2: 10, right: 64, header: 70 },
  /** Top bar sits this far below the status-bar inset. */
  topBarOffset: 6,
  tabBarInset: 22,
  tabBarPadding: 6,
  tabIcon: 22,
  addIcon: 26,
  summary: { gap: 6, paddingTop: 20, paddingBottom: 18, barMarginTop: 10, barMarginBottom: 6, rowMinHeight: 36 },
  dayHeader: { paddingTop: 14, paddingBottom: 4, paddingH: 4 },
  dayCardPaddingV: 4,
  monthPicker: { paddingLeft: 18, paddingRight: 14 },
  sheet: {
    /** Sheets never rise higher than this below the top inset. */
    topGap: 56,
    handleTop: 8,
    bodyPaddingTop: 10,
    bodyPaddingBottom: 24,
    footerPaddingTop: 12,
    footerPaddingBottom: 30,
  },
  search: 48,
  switch: { width: 52, height: 32, knobOn: 24, knobOff: 16, border: 2 },
  listTile: 36,
  tag: { height: 24, paddingH: 10 },
  detailAvatar: 64,
  hero: { tile: 64 },
  stat: { minHeight: 104 },
  accountStrip: { height: 84, overlap: 22 },
  chart: { height: 140 },
  /** First run, spec §6 First run (Screens 01–04). */
  onboarding: {
    logo: 44,
    logoSm: 36,
    logoIcon: 26,
    logoIconSm: 22,
    heroHeight: 470,
    heroLine: 9,
    heroDot: 14,
    heroDotRing: 3,
    heroCardAvatar: 32,
    heroCardPadding: 10,
    pulseIcon: 30,
    storyBorder: 1.5,
    privacyIcon: 16,
    stepCircle: 32,
    ring: 164,
    ringStroke: 10,
    importTile: 36,
    /** Entry stagger between blocks. */
    stagger: 90,
  },
} as const;

/** "#RRGGBB" or "#RRGGBBAA" at a new alpha (0–1). For fades of a token colour. */
export function withAlpha(hex: string, alpha: number): string {
  const rgb = hex.slice(0, 7);
  const a = Math.round(Math.min(1, Math.max(0, alpha)) * 255)
    .toString(16)
    .padStart(2, '0')
    .toUpperCase();
  return `${rgb}${a}`;
}

// §2 Type ---------------------------------------------------------------------

export const fonts = {
  interMedium: 'InterTight_500Medium',
  interSemiBold: 'InterTight_600SemiBold',
  manropeMedium: 'Manrope_500Medium',
  manropeSemiBold: 'Manrope_600SemiBold',
  manropeBold: 'Manrope_700Bold',
} as const;

function style(fontFamily: string, fontSize: number, lineHeight: number, letterSpacing = 0): TextStyle {
  return { fontFamily, fontSize, lineHeight, letterSpacing };
}

export const type = {
  /** The Welcome headline: big, tight, a few words a line. */
  display: style(fonts.interSemiBold, 42, 48, -1.7),
  amountXl: style(fonts.interSemiBold, 56, 60, -2.8),
  amountHero: style(fonts.interSemiBold, 44, 48, -2),
  amountCard: style(fonts.interSemiBold, 26, 30, -0.8),
  amountRow: style(fonts.interSemiBold, 16, 22, -0.3),
  amountSm: style(fonts.interSemiBold, 14, 18, -0.15),
  titleScreen: style(fonts.interSemiBold, 32, 36, -0.96),
  titleSheet: style(fonts.interSemiBold, 20, 26, -0.4),
  titleSection: style(fonts.interSemiBold, 18, 24, -0.27),
  keypadDigit: style(fonts.interMedium, 26, 30),
  bodyLg: style(fonts.manropeMedium, 16, 24),
  bodyRead: style(fonts.manropeMedium, 15, 22),
  body: style(fonts.manropeSemiBold, 15, 21),
  meta: style(fonts.manropeMedium, 13, 18),
  label: style(fonts.manropeBold, 14, 18),
  chip: style(fonts.manropeBold, 13, 16),
  caption: style(fonts.manropeBold, 12, 16, 0.12),
  eyebrow: { ...style(fonts.manropeBold, 12, 16, 0.72), textTransform: 'uppercase' },
  micro: style(fonts.manropeBold, 11, 14, 0.22),

  // Named variations the spec gives inline in §5 (same families, other sizes).
  /** Button lg label: label at 16. */
  labelLg: style(fonts.manropeBold, 16, 22),
  /** Month picker and nudge titles: Manrope Bold 15/20. */
  labelStrong: style(fonts.manropeBold, 15, 20),
  /** Day totals, summary meta row: Manrope SemiBold 13. */
  metaStrong: style(fonts.manropeSemiBold, 13, 18),
  /** Second line on a row's right side: Manrope SemiBold 12/16. */
  metaSm: style(fonts.manropeSemiBold, 12, 16),
  /** "Owes you" labels: caption at 11, uppercase. */
  captionCaps: { ...style(fonts.manropeBold, 11, 14, 0.33), textTransform: 'uppercase' },
} satisfies Record<string, TextStyle>;

export type TypeVariant = keyof typeof type;

/** Styles that render numbers in columns. */
export const tabularVariants: ReadonlySet<TypeVariant> = new Set<TypeVariant>([
  'amountXl',
  'amountHero',
  'amountCard',
  'amountRow',
  'amountSm',
  'metaStrong',
  'keypadDigit',
]);

// The one gradient (spec §1): brand -> deep, light at the top right.
export type Gradient = {
  colors: readonly [string, string];
  start: { x: number; y: number };
  end: { x: number; y: number };
};

export const gradients: { light: Gradient; dark: Gradient } = {
  light: { colors: [light.brand, light.deep], start: { x: 1, y: 0 }, end: { x: 0, y: 1 } },
  dark: { colors: [dark.brand, dark.deep], start: { x: 1, y: 0 }, end: { x: 0, y: 1 } },
};

/**
 * Account cards (Accounts tab): each account wears its own gradient, all built from the
 * brand blues and the four hues, the same in both themes. `strip` is the peek above the
 * front card (tileInk text, at least 6:1); `card` is the front card (mist text, at least
 * 5:1 where the text sits), light at the top right like the brand gradient.
 */
export type AccountPalette = 'ocean' | 'mint' | 'coral' | 'amber' | 'lagoon' | 'ember';
export type AccountGradient = {
  strip: readonly [string, string];
  card: readonly [string, string, string];
  /** A soft light in the card's top-right corner. */
  glow: string;
};

export const accountGradients: Record<AccountPalette, AccountGradient> = {
  ocean: { strip: ['#7CC2F2', light.hueSky], card: ['#1C8FDB', light.brand, light.deep], glow: '#7CC2F2' },
  mint: { strip: ['#6FDDB8', light.hueMint], card: ['#129A7A', '#0A6A5C', '#053A3A'], glow: '#6FDDB8' },
  coral: { strip: ['#FFA287', light.hueCoral], card: ['#E85A45', '#A8352F', '#4E1726'], glow: '#FFA287' },
  amber: { strip: ['#FFD47F', light.hueAmber], card: ['#C97812', '#93500F', '#40200C'], glow: '#FFD47F' },
  lagoon: { strip: ['#5FC0E6', light.hueMint], card: ['#0F97A6', '#086A86', light.deep], glow: '#5FC0E6' },
  ember: { strip: ['#F9C25A', light.hueCoral], card: ['#DE6A2B', '#A23A2C', '#4A1828'], glow: '#F9C25A' },
};

export const ACCOUNT_PALETTES: readonly AccountPalette[] = ['ocean', 'lagoon', 'mint', 'amber', 'coral', 'ember'];

export function isAccountPalette(name: string | undefined): name is AccountPalette {
  return name !== undefined && (ACCOUNT_PALETTES as readonly string[]).includes(name);
}

/** The order each kind takes palettes in: the first of a kind gets the first, the second the next. */
export const accountPaletteOrder: Record<'cash' | 'wallet' | 'bank' | 'card', readonly AccountPalette[]> = {
  cash: ['mint', 'lagoon', 'amber'],
  wallet: ['coral', 'ember', 'amber', 'mint'],
  bank: ['ocean', 'lagoon', 'mint', 'ember', 'amber', 'coral'],
  card: ['amber', 'ember', 'coral', 'ocean'],
};

/** Welcome's blue light behind the top of a screen: how far down it reaches, and how strong each blue is. */
export const topLight = {
  light: { height: 460, brand: 0.26, flow: 0.12, grain: 0.05 },
  dark: { height: 460, brand: 0.55, flow: 0.22, grain: 0.06 },
} as const;

/**
 * The tab bar's spring, shared by everything that moves. Always pair with a reduce-motion check.
 * `fluid` lands with a slight overshoot; `settle` is the same spring without it, for edges that
 * must not pass their stop (a sheet would show a gap underneath).
 */
export const springs = {
  fluid: { damping: 20, mass: 0.9, stiffness: 260 },
  settle: { damping: 31, mass: 0.9, stiffness: 260, overshootClamping: true },
} as const satisfies Record<string, WithSpringConfig>;

// Timed motion, for fades and presses (150–250 ms, respect reduce-motion).
export const motion = {
  press: 120,
  fast: 150,
  base: 200,
  slow: 250,
  highlight: 1200,
  caretBlink: 1000,
  pressScale: { button: 0.97, iconButton: 0.94, key: 0.96 },
  disabledOpacity: 0.45,
} as const;
