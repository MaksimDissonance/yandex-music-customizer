export const PRESETS = [
  {
    id: 'graphite',
    name: 'Графит',
    colors: { accent: '#f5c518', background: '#0b0c0e', panel: '#16181c', text: '#f2f3f5' },
  },
  {
    id: 'midnight',
    name: 'Полночь',
    colors: { accent: '#7aa2ff', background: '#0a0f1f', panel: '#131c33', text: '#e8eeff' },
  },
  {
    id: 'emerald',
    name: 'Изумруд',
    colors: { accent: '#3ddc97', background: '#07130f', panel: '#0f211b', text: '#e6f5ef' },
  },
  {
    id: 'wine',
    name: 'Вино',
    colors: { accent: '#ff6b7a', background: '#170a0d', panel: '#271116', text: '#fbeaec' },
  },
  {
    id: 'neon',
    name: 'Неон',
    colors: { accent: '#c77dff', background: '#0d0716', panel: '#1a1028', text: '#f4eaff' },
  },
  {
    id: 'light',
    name: 'Светлая',
    colors: { accent: '#5b4bdb', background: '#f4f4f8', panel: '#ffffff', text: '#17171f' },
  },
];

export const DEFAULT_CUSTOM_COLORS = { ...PRESETS[0].colors };

export function normalizeHex(value) {
  if (typeof value !== 'string') return null;
  let v = value.trim();
  if (!v.startsWith('#')) v = `#${v}`;
  if (/^#[0-9a-f]{3}$/i.test(v)) {
    return `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`.toLowerCase();
  }
  if (/^#[0-9a-f]{6}$/i.test(v)) return v.toLowerCase();
  return null;
}

export function hexToRgb(hex) {
  const normalized = normalizeHex(hex);
  if (!normalized) throw new Error(`Invalid hex color: ${hex}`);
  return {
    r: parseInt(normalized.slice(1, 3), 16),
    g: parseInt(normalized.slice(3, 5), 16),
    b: parseInt(normalized.slice(5, 7), 16),
  };
}

export function rgbToHex({ r, g, b }) {
  const part = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${part(r)}${part(g)}${part(b)}`;
}

export function mixHex(a, b, t) {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  return rgbToHex({
    r: ca.r + (cb.r - ca.r) * t,
    g: ca.g + (cb.g - ca.g) * t,
    b: ca.b + (cb.b - ca.b) * t,
  });
}

export function rgba(hex, alpha) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r},${g},${b},${Number(alpha.toFixed(3))})`;
}

export function luminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

export function isLightColor(hex) {
  return luminance(hex) > 0.6;
}

export function contrastText(hex) {
  return isLightColor(hex) ? '#000000' : '#ffffff';
}

export function findPreset(id) {
  return PRESETS.find((p) => p.id === id) ?? null;
}

export function resolveThemeColors(theme) {
  if (!theme || theme.mode === 'original') return null;
  if (theme.mode === 'preset') {
    const preset = findPreset(theme.presetId);
    return preset ? { ...preset.colors } : null;
  }
  if (theme.mode === 'custom') {
    const src = theme.custom ?? {};
    return {
      accent: normalizeHex(src.accent) ?? DEFAULT_CUSTOM_COLORS.accent,
      background: normalizeHex(src.background) ?? DEFAULT_CUSTOM_COLORS.background,
      panel: normalizeHex(src.panel) ?? DEFAULT_CUSTOM_COLORS.panel,
      text: normalizeHex(src.text) ?? DEFAULT_CUSTOM_COLORS.text,
    };
  }
  return null;
}

/**
 * Builds the CSS that overrides Yandex Music design tokens for a custom palette.
 * All declarations use !important because the app declares the same tokens in media queries.
 */
// Yandex Music declares its tokens on body.ym-dark-theme / body.ym-light-theme as well
// as on :root, so every override must target those classes too.
export const THEME_TOKEN_SCOPE = ':root, .ym-dark-theme, .ym-light-theme, html body.ym-dark-theme, html body.ym-light-theme';

export function themeCss(colors) {
  if (!colors) return '';
  const { accent, background, panel, text } = colors;
  const ink = contrastText(accent);
  const hover = mixHex(accent, ink, 0.14);
  const pressed = mixHex(accent, ink, 0.28);
  const light = isLightColor(background);
  const onOutline = text;

  const vars = {
    // Backgrounds
    '--ym-background-color-primary-enabled-basic': background,
    '--ym-background-color-primary-enabled-content': panel,
    '--ym-background-color-primary-enabled-popover': panel,
    '--ym-background-color-primary-enabled-player': panel,
    '--ym-background-color-primary-enabled-header': rgba(panel, 0.55),
    '--ym-background-color-primary-enabled-menu': rgba(panel, 0.86),
    '--ym-background-color-primary-enabled-overlay': 'rgba(0,0,0,0.55)',
    '--ym-background-color-primary-enabled-vibe': `linear-gradient(180deg,${background},${panel})`,
    '--ym-background-color-secondary-enabled-blur': mixHex(panel, text, 0.18),

    // Logo
    '--ym-logo-color-primary-enabled': text,
    '--ym-logo-color-primary-variant': accent,
    '--ym-logo-color-primary-player': accent,
    '--ym-logo-color-primary-text': accent,
    '--ym-logo-color-primary-back': 'transparent',

    // Primary controls
    '--ym-controls-color-primary-default-disabled': rgba(text, 0.22),
    '--ym-controls-color-primary-default-enabled': accent,
    '--ym-controls-color-primary-default-hovered': hover,
    '--ym-controls-color-primary-default-pressed': pressed,
    '--ym-controls-color-primary-default-focused_stroke': rgba(accent, 0.5),
    '--ym-controls-color-primary-on_default-disabled': rgba(text, 0.42),
    '--ym-controls-color-primary-on_default-enabled': ink,
    '--ym-controls-color-primary-outline-disabled': rgba(text, 0.1),
    '--ym-controls-color-primary-outline-enabled': mixHex(panel, text, 0.08),
    '--ym-controls-color-primary-outline-hovered': mixHex(panel, text, 0.16),
    '--ym-controls-color-primary-outline-hovered_stroke': hover,
    '--ym-controls-color-primary-outline-selected_stroke': accent,
    '--ym-controls-color-primary-outline-pressed': mixHex(panel, text, 0.28),
    '--ym-controls-color-primary-outline-focused_stroke': rgba(accent, 0.5),
    '--ym-controls-color-primary-on_outline-disabled': rgba(text, 0.3),
    '--ym-controls-color-primary-on_outline-enabled': onOutline,
    '--ym-controls-color-primary-text-disabled': rgba(text, 0.32),
    '--ym-controls-color-primary-text-enabled': rgba(text, 0.55),
    '--ym-controls-color-primary-text-enabled_variant': text,
    '--ym-controls-color-primary-text-hovered': accent,
    '--ym-controls-color-primary-text-hovered_variant': text,
    '--ym-controls-color-primary-text-vibe': `linear-gradient(180deg,${rgba(text, 0.92)} 8.63%,${rgba(text, 0.72)} 77.58%)`,
    '--ym-controls-color-primary-text-vibe_icon': rgba(text, 0.72),

    // Secondary controls
    '--ym-controls-color-secondary-default-disabled': rgba(text, 0.04),
    '--ym-controls-color-secondary-default-enabled': rgba(text, 0.08),
    '--ym-controls-color-secondary-default-hovered': rgba(text, 0.14),
    '--ym-controls-color-secondary-default-pressed': rgba(text, 0.22),
    '--ym-controls-color-secondary-default-focused': 'rgba(0,0,0,0.5)',
    '--ym-controls-color-secondary-default-focused_stroke': rgba(text, 0.45),
    '--ym-controls-color-secondary-on_default-disabled': rgba(text, 0.32),
    '--ym-controls-color-secondary-on_default-enabled': text,
    '--ym-controls-color-secondary-on_default-enabled_variant': rgba(text, 0.55),
    '--ym-controls-color-secondary-on_default-hovered': text,
    '--ym-controls-color-secondary-outline-disabled_stroke': rgba(text, 0.1),
    '--ym-controls-color-secondary-outline-enabled_stroke': rgba(text, 0.22),
    '--ym-controls-color-secondary-outline-focused_stroke': rgba(text, 0.22),
    '--ym-controls-color-secondary-outline-hovered_stroke': rgba(text, 0.4),
    '--ym-controls-color-secondary-outline-pressed': mixHex(panel, text, 0.16),
    '--ym-controls-color-secondary-outline-selected': mixHex(panel, accent, 0.22),
    '--ym-controls-color-secondary-outline-selected_stroke': text,
    '--ym-controls-color-secondary-on_outline-disabled': rgba(text, 0.3),
    '--ym-controls-color-secondary-on_outline-enabled': text,
    '--ym-controls-color-secondary-on_outline-enabled_variant': rgba(text, 0.55),
    '--ym-controls-color-secondary-text-disabled': rgba(text, 0.28),
    '--ym-controls-color-secondary-text-enabled': rgba(text, 0.55),
    '--ym-controls-color-secondary-text-enabled_variant': text,
    '--ym-controls-color-secondary-text-hovered': text,
    '--ym-controls-color-secondary-text-selected': text,
    '--ym-controls-color-secondary-card-disabled': rgba(text, 0.3),
    '--ym-controls-color-secondary-card-enabled': mixHex(panel, text, 0.06),
    '--ym-controls-color-secondary-card-hovered': mixHex(panel, text, 0.14),

    // Accent controls
    '--ym-controls-color-accent-default-enabled': accent,
    '--ym-controls-color-accent-default-hovered': hover,
    '--ym-controls-color-accent-default-pressed': pressed,
    '--ym-controls-color-accent-default-focused_stroke': rgba(accent, 0.28),
    '--ym-controls-color-accent-on_default-enabled': text,

    // Surfaces, sliders, misc
    '--ym-outline-color-primary-disabled': rgba(text, 0.06),
    '--ym-surface-color-primary-enabled-list': rgba(text, 0.07),
    '--ym-surface-color-primary-enabled-entity': rgba(mixHex(background, panel, 0.5), 0.78),
    '--ym-slider-color-primary-disabled': rgba(text, 0.08),
    '--ym-slider-color-primary-progress': rgba(text, 0.2),
    '--ym-slider-color-primary-enabled': text,
  };

  const declarations = Object.entries(vars)
    .map(([name, value]) => `${name}:${value}!important;`)
    .join('');
  // In a light palette the text tokens are dark, while the player bar takes its background
  // from the inline --player-average-color-background (the track cover color, usually dark).
  // Pin that variable to the light panel with !important (beats the inline normal declaration)
  // so controls stay readable. Dark palettes keep the cover-derived player color.
  const playerPin = light ? `*{--player-average-color-background:${panel}!important;}` : '';
  return `${THEME_TOKEN_SCOPE}{${declarations}color-scheme:${light ? 'light' : 'dark'};}html{background-color:${background}!important;}${playerPin}`;
}
