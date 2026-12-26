import { contrastText, isLightColor, mixHex, normalizeHex, rgba } from './theme.js';

const LIGHT_DEFAULTS = {
  successBg: '#ecfdf3',
  successInk: '#067647',
  danger: '#b42318',
  dangerBg: '#fef3f2',
  warningBg: '#fff6e5',
  warningInk: '#9a5b00',
};

const DARK_DEFAULTS = {
  successBg: '#102a1e',
  successInk: '#6ee7b7',
  danger: '#fca5a5',
  dangerBg: '#331a1b',
  warningBg: '#332713',
  warningInk: '#fcd34d',
};

function makePalette(def) {
  const base = def.isDark ? DARK_DEFAULTS : LIGHT_DEFAULTS;
  const palette = { ...base, ...def };
  palette.preview = {
    background: palette.bg,
    panel: palette.surface,
    accent: palette.accent,
    text: palette.ink,
  };
  return palette;
}

// Five palettes are copied from the "Соберёмся" themes (globals.css), so the customizer
// can switch between the same looks as the offline-meetings app. "dark" is a Sob-style
// dark companion; "auto" mirrors the Yandex Music theme the user picked.
const CLEAN_BLUE = makePalette({
  id: 'clean-blue',
  name: 'Чистый синий',
  isDark: false,
  bg: '#f7f8fa',
  bgImage: 'none',
  surface: '#ffffff',
  surface2: '#f1f3f6',
  ink: '#101114',
  muted: '#667085',
  border: '#e4e7ec',
  accent: '#2563eb',
  accentHover: '#1d4ed8',
  accentInk: '#ffffff',
  accentSoft: '#eaf1ff',
  accentSoftInk: '#1d4ed8',
  accentGradient: 'linear-gradient(135deg, #2563eb, #60a5fa)',
  heroBg: 'linear-gradient(135deg, #edf4ff 0%, #ffffff 55%, #f0f7ff 100%)',
  shadowCard: '0 18px 46px rgba(16, 17, 20, 0.10)',
  shadowSoft: '0 4px 16px rgba(16, 17, 20, 0.05)',
  shadowPanel: '0 28px 70px rgba(16, 17, 20, 0.26), 0 4px 16px rgba(16, 17, 20, 0.08)',
  switchOff: '#d0d5dd',
  dropBorder: '#cbd5e1',
});

const TINDER_RED = makePalette({
  id: 'tinder-red',
  name: 'Tinder Red',
  isDark: false,
  bg: '#fafafa',
  bgImage: 'none',
  surface: '#ffffff',
  surface2: '#f4f4f5',
  ink: '#0f0f10',
  muted: '#71717a',
  border: '#e8e8ea',
  accent: '#e0243a',
  accentHover: '#c41b2f',
  accentInk: '#ffffff',
  accentSoft: '#ffe9ec',
  accentSoftInk: '#be123c',
  accentGradient: 'linear-gradient(135deg, #ff3b5c, #ff6036)',
  heroBg: 'linear-gradient(135deg, #ffe9ec 0%, #ffffff 55%, #fff2eb 100%)',
  dangerBg: '#fef1f0',
  warningBg: '#fff4e5',
  shadowCard: '0 18px 46px rgba(224, 36, 58, 0.14)',
  shadowSoft: '0 4px 16px rgba(15, 15, 16, 0.05)',
  shadowPanel: '0 28px 70px rgba(224, 36, 58, 0.26), 0 4px 16px rgba(15, 15, 16, 0.06)',
  switchOff: '#d4d4d8',
  dropBorder: '#d1d1d6',
});

const TWINBY_SOFT = makePalette({
  id: 'twinby-soft',
  name: 'Twinby Soft',
  isDark: false,
  bg: '#f6f5fd',
  bgImage: 'radial-gradient(900px 520px at 6% -8%, #e6e1ff 0%, transparent 62%), radial-gradient(800px 520px at 100% 0%, #dcf3ff 0%, transparent 58%)',
  surface: '#ffffff',
  surface2: '#f1effb',
  ink: '#15132b',
  muted: '#6b6885',
  border: '#e7e3f5',
  accent: '#5b4be0',
  accentHover: '#4a3bcb',
  accentInk: '#ffffff',
  accentSoft: '#eeeafe',
  accentSoftInk: '#4a3bcb',
  accentGradient: 'linear-gradient(135deg, #6c5ce7, #8b7cff 55%, #56c7f5)',
  heroBg: 'linear-gradient(135deg, #e9e4ff 0%, #f7f5ff 45%, #e3f5ff 100%)',
  successBg: '#eafaf1',
  dangerBg: '#fef1f0',
  shadowCard: '0 20px 50px rgba(91, 75, 224, 0.16)',
  shadowSoft: '0 6px 20px rgba(91, 75, 224, 0.08)',
  shadowPanel: '0 28px 70px rgba(91, 75, 224, 0.24), 0 6px 20px rgba(91, 75, 224, 0.10)',
  switchOff: '#cfc9ee',
  dropBorder: '#c9c3ea',
});

const BLUE_SOFT = makePalette({
  id: 'blue-soft',
  name: 'Синий + Soft',
  isDark: false,
  bg: '#f4f6ff',
  bgImage: 'radial-gradient(900px 540px at 0% 0%, #e2ebff 0%, transparent 62%), radial-gradient(800px 500px at 100% 4%, #ece5ff 0%, transparent 56%)',
  surface: '#ffffff',
  surface2: '#eef2ff',
  ink: '#0f1222',
  muted: '#646b85',
  border: '#e1e7f7',
  accent: '#2563eb',
  accentHover: '#1d4ed8',
  accentInk: '#ffffff',
  accentSoft: '#e7eeff',
  accentSoftInk: '#1d4ed8',
  accentGradient: 'linear-gradient(135deg, #2563eb, #7c6cff 60%, #56b8f5)',
  heroBg: 'linear-gradient(135deg, #e4edff 0%, #f8f9ff 50%, #ede8ff 100%)',
  successBg: '#eafaf1',
  dangerBg: '#fef1f0',
  shadowCard: '0 20px 50px rgba(37, 99, 235, 0.14)',
  shadowSoft: '0 6px 20px rgba(37, 99, 235, 0.07)',
  shadowPanel: '0 28px 70px rgba(37, 99, 235, 0.22), 0 6px 20px rgba(37, 99, 235, 0.09)',
  switchOff: '#c9d4f2',
  dropBorder: '#bcc9ee',
});

const RED_BOLD = makePalette({
  id: 'red-bold',
  name: 'Red + Soft',
  isDark: false,
  bg: '#fff8f4',
  bgImage: 'radial-gradient(900px 540px at 0% 0%, #ffe6df 0%, transparent 62%), radial-gradient(800px 500px at 100% 0%, #ffefd9 0%, transparent 56%)',
  surface: '#ffffff',
  surface2: '#fff1eb',
  ink: '#1b1110',
  muted: '#7a6460',
  border: '#f3e2dc',
  accent: '#d7263d',
  accentHover: '#b91c31',
  accentInk: '#ffffff',
  accentSoft: '#ffe8e6',
  accentSoftInk: '#be123c',
  accentGradient: 'linear-gradient(135deg, #ff3b5c, #ff7a3d)',
  heroBg: 'linear-gradient(135deg, #ffe3df 0%, #fff8f4 50%, #ffefd9 100%)',
  successBg: '#eafaf1',
  dangerBg: '#fef1f0',
  shadowCard: '0 20px 50px rgba(215, 38, 61, 0.15)',
  shadowSoft: '0 6px 20px rgba(215, 38, 61, 0.08)',
  shadowPanel: '0 28px 70px rgba(215, 38, 61, 0.24), 0 6px 20px rgba(215, 38, 61, 0.10)',
  switchOff: '#ecd3cc',
  dropBorder: '#e5c5bd',
});

const DARK = makePalette({
  id: 'dark',
  name: 'Тёмная',
  isDark: true,
  bg: '#0f1117',
  bgImage: 'radial-gradient(720px 420px at 100% -10%, rgba(91, 140, 255, 0.22) 0%, transparent 62%), radial-gradient(620px 380px at 0% 0%, rgba(124, 108, 255, 0.12) 0%, transparent 60%)',
  surface: '#171a23',
  surface2: '#212634',
  ink: '#f4f6fb',
  muted: '#98a2b3',
  border: '#2b3140',
  accent: '#5b8cff',
  accentHover: '#6f9aff',
  accentInk: '#ffffff',
  accentSoft: '#1b2948',
  accentSoftInk: '#a9c3ff',
  accentGradient: 'linear-gradient(135deg, #3b6ef6, #7c9cff)',
  heroBg: 'linear-gradient(135deg, #182441 0%, #171a23 55%, #131824 100%)',
  shadowCard: '0 18px 46px rgba(0, 0, 0, 0.42)',
  shadowSoft: '0 4px 16px rgba(0, 0, 0, 0.28)',
  shadowPanel: '0 28px 70px rgba(0, 0, 0, 0.56), 0 4px 16px rgba(0, 0, 0, 0.35)',
  switchOff: '#3a4358',
  dropBorder: '#414c66',
});

const ORIGINAL_DARK = makePalette({
  id: 'original-dark',
  name: 'Как в Музыке',
  isDark: true,
  bg: '#0b0b0d',
  bgImage: 'none',
  surface: '#151518',
  surface2: '#1f1f24',
  ink: '#f4f4f5',
  muted: '#9c9ca8',
  border: '#2b2b33',
  accent: '#ffdd2d',
  accentHover: '#f0cf1d',
  accentInk: '#111111',
  accentSoft: '#2c2815',
  accentSoftInk: '#ffe36b',
  accentGradient: 'linear-gradient(135deg, #ffdd2d, #ffef8a)',
  heroBg: 'linear-gradient(135deg, #2a2410 0%, #151518 55%, #17171a 100%)',
  shadowCard: '0 18px 46px rgba(0, 0, 0, 0.42)',
  shadowSoft: '0 4px 16px rgba(0, 0, 0, 0.28)',
  shadowPanel: '0 28px 70px rgba(0, 0, 0, 0.56), 0 4px 16px rgba(0, 0, 0, 0.35)',
  switchOff: '#3a3a44',
  dropBorder: '#454550',
});

const ORIGINAL_LIGHT = makePalette({
  id: 'original-light',
  name: 'Как в Музыке',
  isDark: false,
  bg: '#f5f5f5',
  bgImage: 'none',
  surface: '#ffffff',
  surface2: '#ececef',
  ink: '#1a1a1a',
  muted: '#6b6b73',
  border: '#e2e2e6',
  accent: '#ffdd2d',
  accentHover: '#f0cf1d',
  accentInk: '#111111',
  accentSoft: '#fff7cc',
  accentSoftInk: '#7a5b00',
  accentGradient: 'linear-gradient(135deg, #ffdd2d, #fff09a)',
  heroBg: 'linear-gradient(135deg, #fff8d9 0%, #ffffff 55%, #fffdf2 100%)',
  shadowCard: '0 18px 46px rgba(16, 17, 20, 0.10)',
  shadowSoft: '0 4px 16px rgba(16, 17, 20, 0.05)',
  shadowPanel: '0 28px 70px rgba(16, 17, 20, 0.26), 0 4px 16px rgba(16, 17, 20, 0.08)',
  switchOff: '#d0d0d6',
  dropBorder: '#c9c9d1',
});

const CONCRETE_THEMES = [CLEAN_BLUE, TINDER_RED, TWINBY_SOFT, BLUE_SOFT, RED_BOLD, DARK];
const BY_ID = new Map(CONCRETE_THEMES.map((theme) => [theme.id, theme]));

export const UI_THEMES = [
  ...CONCRETE_THEMES.map((theme) => ({
    id: theme.id,
    name: theme.name,
    preview: { ...theme.preview },
  })),
  { id: 'auto', name: 'Как в Музыке', preview: { ...ORIGINAL_DARK.preview } },
];
export const UI_THEME_IDS = UI_THEMES.map((theme) => theme.id);

export const UI_DESIGNS = [
  { id: 'cards', name: 'Карточки', hint: 'Фирменный стиль «Соберёмся»: белые карточки с мягкими тенями.' },
  { id: 'glass', name: 'Стекло', hint: 'Полупрозрачная панель с размытием фона Яндекс Музыки.' },
  { id: 'minimal', name: 'Минимал', hint: 'Плоские блоки без теней и свечения — только границы и акцент.' },
];
export const UI_DESIGN_IDS = UI_DESIGNS.map((design) => design.id);

export const UI_SHAPES = [
  { id: 'soft', name: 'Мягкая' },
  { id: 'round', name: 'Круглая' },
  { id: 'sharp', name: 'Строгая' },
];
export const UI_SHAPE_IDS = UI_SHAPES.map((shape) => shape.id);

export const UI_DENSITIES = [
  { id: 'comfort', name: 'Комфорт' },
  { id: 'compact', name: 'Компакт' },
];
export const UI_DENSITY_IDS = UI_DENSITIES.map((density) => density.id);

const SHAPE_TOKENS = {
  soft: { panel: '28px', card: '24px', tile: '20px', control: '16px', small: '14px' },
  round: { panel: '34px', card: '30px', tile: '26px', control: '22px', small: '18px' },
  sharp: { panel: '18px', card: '14px', tile: '12px', control: '10px', small: '8px' },
};

const DENSITY_TOKENS = {
  comfort: { px: '18px', py: '16px', pyBottom: '22px', sectionGap: '20px', headY: '15px', tabsTop: '14px', footY: '12px', footBottom: '14px' },
  compact: { px: '14px', py: '12px', pyBottom: '16px', sectionGap: '14px', headY: '11px', tabsTop: '10px', footY: '10px', footBottom: '11px' },
};

function buildAutoPalette(appColors, prefersLight) {
  if (!appColors) return prefersLight ? ORIGINAL_LIGHT : ORIGINAL_DARK;

  const bg = appColors.background;
  const surface = appColors.panel;
  const ink = appColors.text;
  const accent = appColors.accent;
  const dark = !isLightColor(bg);

  const surface2 = mixHex(surface, ink, dark ? 0.08 : 0.06);
  const muted = mixHex(ink, bg, 0.42);
  const border = mixHex(surface, ink, dark ? 0.16 : 0.14);
  const accentInk = contrastText(accent);
  const accentHover = mixHex(accent, accentInk, 0.14);
  const accentSoft = mixHex(accent, surface, dark ? 0.78 : 0.86);
  const accentSoftInk = dark
    ? (isLightColor(accent) ? accent : mixHex(accent, '#ffffff', 0.35))
    : (isLightColor(accent) ? mixHex(accent, '#000000', 0.55) : mixHex(accent, '#000000', 0.12));
  const accentGradient = `linear-gradient(135deg, ${accent}, ${mixHex(accent, accentInk, 0.3)})`;
  const heroBg = dark
    ? `linear-gradient(135deg, ${mixHex(bg, accent, 0.18)} 0%, ${surface} 55%, ${mixHex(bg, accent, 0.08)} 100%)`
    : `linear-gradient(135deg, ${mixHex(surface, accent, 0.14)} 0%, ${surface} 55%, ${mixHex(surface, accent, 0.07)} 100%)`;
  const tint = (alpha) => rgba(accent, alpha);
  const shadowCard = dark ? '0 18px 46px rgba(0, 0, 0, 0.42)' : `0 18px 46px ${tint(0.16)}`;
  const shadowSoft = dark ? '0 4px 16px rgba(0, 0, 0, 0.28)' : `0 4px 16px ${tint(0.06)}`;
  const shadowPanel = dark
    ? '0 28px 70px rgba(0, 0, 0, 0.56), 0 4px 16px rgba(0, 0, 0, 0.35)'
    : `0 28px 70px ${tint(0.24)}, 0 4px 16px ${tint(0.08)}`;

  return makePalette({
    ...(dark ? DARK_DEFAULTS : LIGHT_DEFAULTS),
    id: 'auto',
    name: 'Как в Музыке',
    isDark: dark,
    bg,
    bgImage: `radial-gradient(720px 420px at 100% -10%, ${tint(dark ? 0.18 : 0.10)} 0%, transparent 62%)`,
    surface,
    surface2,
    ink,
    muted,
    border,
    accent,
    accentHover,
    accentInk,
    accentSoft,
    accentSoftInk,
    accentGradient,
    heroBg,
    shadowCard,
    shadowSoft,
    shadowPanel,
    switchOff: mixHex(surface2, muted, 0.35),
    dropBorder: mixHex(border, muted, 0.35),
  });
}

export function resolveUiTheme(id, appColors = null, prefersLight = false) {
  if (id === 'auto') return buildAutoPalette(appColors, prefersLight);
  return BY_ID.get(id) ?? CLEAN_BLUE;
}

function applyCustomAccent(palette, rawAccent) {
  const accent = normalizeHex(rawAccent);
  if (!accent) return palette;
  const accentInk = contrastText(accent);
  const accentHover = mixHex(accent, accentInk, 0.14);
  const accentSoft = mixHex(accent, palette.surface, palette.isDark ? 0.78 : 0.86);
  const accentSoftInk = palette.isDark
    ? (isLightColor(accent) ? accent : mixHex(accent, '#ffffff', 0.35))
    : (isLightColor(accent) ? mixHex(accent, '#000000', 0.55) : mixHex(accent, '#000000', 0.12));
  const accentGradient = `linear-gradient(135deg, ${accent}, ${mixHex(accent, accentInk, 0.3)})`;
  const heroBg = palette.isDark
    ? `linear-gradient(135deg, ${mixHex(palette.bg, accent, 0.20)} 0%, ${palette.surface} 55%, ${mixHex(palette.bg, accent, 0.10)} 100%)`
    : `linear-gradient(135deg, ${mixHex(palette.surface, accent, 0.14)} 0%, ${palette.surface} 55%, ${mixHex(palette.surface, accent, 0.08)} 100%)`;
  const next = {
    ...palette,
    accent,
    accentHover,
    accentInk,
    accentSoft,
    accentSoftInk,
    accentGradient,
    heroBg,
  };
  next.preview = {
    background: next.bg,
    panel: next.surface,
    accent: next.accent,
    text: next.ink,
  };
  return next;
}

export function uiThemePreview(themeId = 'clean-blue', appColors = null, prefersLight = false) {
  const palette = resolveUiTheme(themeId, appColors, prefersLight);
  return {
    background: palette.bg,
    panel: palette.surface,
    accent: palette.accent,
    text: palette.ink,
  };
}

/**
 * Resolves all CSS variables for the customizer's own look. The Yandex Music theme
 * (appColors) is only used by ui.theme === 'auto'; the panel theme is independent otherwise.
 */
export function buildUiAppearance(ui = {}, appColors = null, prefersLight = false) {
  const themeId = UI_THEME_IDS.includes(ui.theme) ? ui.theme : 'clean-blue';
  const palette = applyCustomAccent(resolveUiTheme(themeId, appColors, prefersLight), ui.accent);
  const design = UI_DESIGN_IDS.includes(ui.design) ? ui.design : 'cards';
  const shape = UI_SHAPE_IDS.includes(ui.shape) ? ui.shape : 'soft';
  const density = UI_DENSITY_IDS.includes(ui.density) ? ui.density : 'comfort';
  const dark = palette.isDark;

  const shapeTokens = SHAPE_TOKENS[shape];
  const densityTokens = DENSITY_TOKENS[density];

  const vars = {
    '--u-bg': palette.bg,
    '--u-bg-image': palette.bgImage,
    '--u-surface': palette.surface,
    '--u-surface-2': palette.surface2,
    '--u-ink': palette.ink,
    '--u-muted': palette.muted,
    '--u-border': palette.border,
    '--u-accent': palette.accent,
    '--u-accent-hover': palette.accentHover,
    '--u-accent-ink': palette.accentInk,
    '--u-accent-soft': palette.accentSoft,
    '--u-accent-soft-ink': palette.accentSoftInk,
    '--u-accent-gradient': palette.accentGradient,
    '--u-hero-bg': palette.heroBg,
    '--u-success-bg': palette.successBg,
    '--u-success-ink': palette.successInk,
    '--u-danger': palette.danger,
    '--u-danger-bg': palette.dangerBg,
    '--u-warning-bg': palette.warningBg,
    '--u-warning-ink': palette.warningInk,
    '--u-shadow-card': palette.shadowCard,
    '--u-shadow-soft': palette.shadowSoft,
    '--u-shadow-panel': palette.shadowPanel,
    '--u-switch-off': palette.switchOff,
    '--u-drop-border': palette.dropBorder,
    '--u-brand-inverse': dark ? '#101114' : '#ffffff',
    '--u-glow-opacity': '0.13',
    '--u-backdrop': 'none',
    '--u-accent-shadow': `0 8px 22px ${rgba(palette.accent, dark ? 0.32 : 0.28)}`,
    '--u-accent-shadow-lg': `0 10px 26px ${rgba(palette.accent, dark ? 0.36 : 0.30)}`,
    '--u-accent-shadow-lg-hover': `0 14px 34px ${rgba(palette.accent, dark ? 0.44 : 0.38)}`,
    '--u-ring': `0 0 0 3px ${rgba(palette.accent, dark ? 0.24 : 0.14)}`,
    '--u-ring-strong': `0 0 0 4px ${rgba(palette.accent, dark ? 0.26 : 0.14)}`,
    '--u-radius-panel': shapeTokens.panel,
    '--u-radius-card': shapeTokens.card,
    '--u-radius-tile': shapeTokens.tile,
    '--u-radius-control': shapeTokens.control,
    '--u-radius-small': shapeTokens.small,
    '--u-px': densityTokens.px,
    '--u-py': densityTokens.py,
    '--u-py-bottom': densityTokens.pyBottom,
    '--u-section-gap': densityTokens.sectionGap,
    '--u-head-y': densityTokens.headY,
    '--u-tabs-top': densityTokens.tabsTop,
    '--u-foot-y': densityTokens.footY,
    '--u-foot-bottom': densityTokens.footBottom,
  };

  if (design === 'glass') {
    const bgAlpha = dark ? 0.72 : 0.78;
    const surfaceAlpha = dark ? 0.66 : 0.74;
    const surface2Alpha = dark ? 0.52 : 0.62;
    vars['--u-bg'] = rgba(palette.bg, bgAlpha);
    vars['--u-surface'] = rgba(palette.surface, surfaceAlpha);
    vars['--u-surface-2'] = rgba(palette.surface2, surface2Alpha);
    vars['--u-backdrop'] = 'blur(26px) saturate(160%)';
    vars['--u-glow-opacity'] = '0.18';
    vars['--u-hero-bg'] = `linear-gradient(135deg, ${rgba(palette.accent, dark ? 0.22 : 0.16)} 0%, ${rgba(palette.surface, dark ? 0.52 : 0.58)} 55%, ${rgba(palette.accent, dark ? 0.12 : 0.09)} 100%)`;
    vars['--u-shadow-card'] = dark ? '0 22px 54px rgba(0, 0, 0, 0.5)' : '0 22px 54px rgba(16, 17, 20, 0.18)';
    vars['--u-shadow-soft'] = dark ? '0 6px 20px rgba(0, 0, 0, 0.3)' : '0 6px 20px rgba(16, 17, 20, 0.08)';
    vars['--u-accent-shadow'] = `0 10px 26px ${rgba(palette.accent, dark ? 0.42 : 0.36)}`;
    vars['--u-accent-shadow-lg'] = `0 14px 34px ${rgba(palette.accent, dark ? 0.48 : 0.42)}`;
    vars['--u-accent-shadow-lg-hover'] = `0 18px 42px ${rgba(palette.accent, dark ? 0.56 : 0.5)}`;
  } else if (design === 'minimal') {
    vars['--u-glow-opacity'] = '0';
    vars['--u-backdrop'] = 'none';
    vars['--u-hero-bg'] = palette.surface;
    vars['--u-shadow-card'] = 'none';
    vars['--u-shadow-soft'] = 'none';
    vars['--u-accent-shadow'] = 'none';
    vars['--u-accent-shadow-lg'] = 'none';
    vars['--u-accent-shadow-lg-hover'] = 'none';
    vars['--u-shadow-panel'] = dark
      ? '0 18px 50px rgba(0, 0, 0, 0.5)'
      : '0 18px 50px rgba(16, 17, 20, 0.18)';
  }

  return {
    palette,
    vars,
    preview: { ...palette.preview },
    autoPreview: uiThemePreview('auto', appColors, prefersLight),
  };
}
