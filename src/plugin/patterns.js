import { normalizeHex, rgba } from './theme.js';

export const MAX_PATTERN_SIZE = 96;
export const MIN_PATTERN_SIZE = 8;
export const MAX_GRAIN = 0.5;
export const DEFAULT_PATTERN_SIZE = 28;
export const DEFAULT_PATTERN_OPACITY = 0.22;
export const PATTERN_PRESETS = [
  { id: 'none', name: 'Без узора' },
  { id: 'dots', name: 'Точки' },
  { id: 'grid', name: 'Сетка' },
  { id: 'plus', name: 'Плюсы' },
  { id: 'stripes', name: 'Диагональ' },
  { id: 'checker', name: 'Шахматы' },
  { id: 'waves', name: 'Волны' },
  { id: 'rings', name: 'Круги' },
  { id: 'contour', name: 'Контуры' },
  { id: 'stars', name: 'Звёзды' },
];
export const PATTERN_IDS = PATTERN_PRESETS.map((item) => item.id);

// Curated "mesh / aurora"-style gradients. Each preset stacks 3–4 radial light sources over
// an opaque dark base, so it reads well on Yandex Music's dark UI and stays calm under text.
export const GRADIENT_PRESETS = [
  {
    id: 'aurora',
    name: 'Аврора',
    base: '#070b16',
    layers: [
      'radial-gradient(60% 85% at 12% 18%, rgba(45,212,191,0.55) 0%, rgba(45,212,191,0) 60%)',
      'radial-gradient(55% 75% at 88% 12%, rgba(139,92,246,0.55) 0%, rgba(139,92,246,0) 62%)',
      'radial-gradient(75% 85% at 70% 92%, rgba(236,72,153,0.42) 0%, rgba(236,72,153,0) 65%)',
      'linear-gradient(135deg, #0b1020 0%, #111827 100%)',
    ],
  },
  {
    id: 'sunset',
    name: 'Закат',
    base: '#1b0b2e',
    layers: [
      'radial-gradient(70% 90% at 15% 100%, rgba(251,146,60,0.6) 0%, rgba(251,146,60,0) 62%)',
      'radial-gradient(60% 80% at 85% 15%, rgba(244,63,94,0.52) 0%, rgba(244,63,94,0) 62%)',
      'radial-gradient(80% 80% at 60% 60%, rgba(124,58,237,0.4) 0%, rgba(124,58,237,0) 70%)',
      'linear-gradient(160deg, #1b0b2e 0%, #3b0d3f 48%, #1a0b2e 100%)',
    ],
  },
  {
    id: 'ocean',
    name: 'Океан',
    base: '#031b34',
    layers: [
      'radial-gradient(70% 80% at 20% 20%, rgba(56,189,248,0.5) 0%, rgba(56,189,248,0) 60%)',
      'radial-gradient(60% 70% at 85% 80%, rgba(45,212,191,0.42) 0%, rgba(45,212,191,0) 65%)',
      'radial-gradient(50% 60% at 55% 10%, rgba(99,102,241,0.3) 0%, rgba(99,102,241,0) 65%)',
      'linear-gradient(140deg, #031b34 0%, #0b2a4a 50%, #051b32 100%)',
    ],
  },
  {
    id: 'neon',
    name: 'Неон',
    base: '#07070f',
    layers: [
      'radial-gradient(55% 75% at 10% 10%, rgba(34,211,238,0.45) 0%, rgba(34,211,238,0) 60%)',
      'radial-gradient(55% 70% at 92% 22%, rgba(217,70,239,0.5) 0%, rgba(217,70,239,0) 62%)',
      'radial-gradient(70% 80% at 50% 100%, rgba(99,102,241,0.45) 0%, rgba(99,102,241,0) 65%)',
      'linear-gradient(160deg, #07070f 0%, #140a24 100%)',
    ],
  },
  {
    id: 'forest',
    name: 'Лес',
    base: '#04140f',
    layers: [
      'radial-gradient(60% 80% at 18% 80%, rgba(16,185,129,0.5) 0%, rgba(16,185,129,0) 62%)',
      'radial-gradient(55% 70% at 85% 15%, rgba(132,204,22,0.35) 0%, rgba(132,204,22,0) 60%)',
      'radial-gradient(60% 70% at 60% 45%, rgba(6,182,212,0.28) 0%, rgba(6,182,212,0) 65%)',
      'linear-gradient(150deg, #04140f 0%, #0a231c 55%, #06150f 100%)',
    ],
  },
  {
    id: 'amethyst',
    name: 'Аметист',
    base: '#120a24',
    layers: [
      'radial-gradient(65% 85% at 80% 10%, rgba(168,85,247,0.55) 0%, rgba(168,85,247,0) 62%)',
      'radial-gradient(55% 70% at 12% 85%, rgba(244,114,182,0.4) 0%, rgba(244,114,182,0) 60%)',
      'radial-gradient(60% 70% at 50% 50%, rgba(79,70,229,0.35) 0%, rgba(79,70,229,0) 65%)',
      'linear-gradient(140deg, #120a24 0%, #25124a 55%, #120a24 100%)',
    ],
  },
  {
    id: 'sakura',
    name: 'Сакура',
    base: '#1a0f22',
    layers: [
      'radial-gradient(60% 80% at 15% 15%, rgba(244,114,182,0.52) 0%, rgba(244,114,182,0) 62%)',
      'radial-gradient(60% 80% at 85% 20%, rgba(251,191,36,0.34) 0%, rgba(251,191,36,0) 60%)',
      'radial-gradient(75% 85% at 55% 95%, rgba(129,140,248,0.45) 0%, rgba(129,140,248,0) 65%)',
      'linear-gradient(160deg, #1a0f22 0%, #251433 100%)',
    ],
  },
  {
    id: 'graphite',
    name: 'Графит',
    base: '#0b0d10',
    layers: [
      'radial-gradient(60% 80% at 20% 15%, rgba(148,163,184,0.32) 0%, rgba(148,163,184,0) 60%)',
      'radial-gradient(55% 70% at 90% 85%, rgba(71,85,105,0.45) 0%, rgba(71,85,105,0) 65%)',
      'radial-gradient(50% 60% at 50% 50%, rgba(51,65,85,0.35) 0%, rgba(51,65,85,0) 65%)',
      'linear-gradient(150deg, #0b0d10 0%, #1a1d23 60%, #0b0d10 100%)',
    ],
  },
];

for (const preset of GRADIENT_PRESETS) {
  preset.css = preset.layers.join(', ');
  Object.freeze(preset.layers);
}

export function findGradient(id) {
  return GRADIENT_PRESETS.find((preset) => preset.id === id) ?? null;
}

export function gradientCss(id) {
  return findGradient(id)?.css ?? null;
}

export function gradientLayers(id) {
  return findGradient(id)?.layers ?? null;
}

export function gradientBase(id) {
  return findGradient(id)?.base ?? null;
}

function svgUrl(svg) {
  return `url("data:image/svg+xml,${encodeURIComponent(svg.replace(/\s+/g, ' ').trim())}")`;
}

function safeRgbaHex(hex, alpha) {
  const value = normalizeHex(hex) ?? '#ffffff';
  try {
    return rgba(value, alpha);
  } catch {
    return `rgba(255,255,255,${alpha})`;
  }
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function grainLayer(grain) {
  const alpha = clamp(Number.isFinite(grain) ? grain : 0, 0, MAX_GRAIN);
  if (alpha <= 0) return null;
  // Seamless 180px tile: fractal noise, desaturated, low opacity. Rasterised once and cached.
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/><feColorMatrix type='saturate' values='0'/></filter><rect width='100%' height='100%' filter='url(#n)' opacity='${Number(alpha.toFixed(3))}'/></svg>`;
  return { image: svgUrl(svg), size: '180px 180px', repeat: 'repeat', position: '0 0' };
}

/**
 * Builds CSS gradient layers for a pattern. Returns an array of background layers
 * (top -> bottom within the pattern) or an empty array for "none".
 */
export function patternLayers(patternId, { color = '#ffffff', size = DEFAULT_PATTERN_SIZE, opacity = DEFAULT_PATTERN_OPACITY } = {}) {
  if (!PATTERN_IDS.includes(patternId) || patternId === 'none') return [];
  const s = Math.round(clamp(Number.isFinite(size) ? size : DEFAULT_PATTERN_SIZE, MIN_PATTERN_SIZE, MAX_PATTERN_SIZE));
  const alpha = clamp(Number.isFinite(opacity) ? opacity : DEFAULT_PATTERN_OPACITY, 0, 1);
  if (alpha <= 0) return [];
  const hex = normalizeHex(color) ?? '#ffffff';
  const col = safeRgbaHex(hex, alpha);
  const tile = `${s}px ${s}px`;

  switch (patternId) {
    case 'dots': {
      const r = Math.max(1, Math.round(s * 0.075));
      return [{ image: `radial-gradient(circle, ${col} ${r}px, transparent ${(r + 0.4).toFixed(1)}px)`, size: tile, repeat: 'repeat', position: '0 0' }];
    }
    case 'grid':
      return [
        { image: `linear-gradient(to right, ${col} 1px, transparent 1px)`, size: tile, repeat: 'repeat', position: '0 0' },
        { image: `linear-gradient(to bottom, ${col} 1px, transparent 1px)`, size: tile, repeat: 'repeat', position: '0 0' },
      ];
    case 'plus': {
      const a = (s * 0.26).toFixed(1);
      const b = (s * 0.74).toFixed(1);
      const half = (s / 2).toFixed(1);
      const width = Math.max(1.4, s * 0.055).toFixed(2);
      const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${s}' height='${s}' viewBox='0 0 ${s} ${s}'><path d='M${half} ${a}V${b}M${a} ${half}H${b}' fill='none' stroke='${hex}' stroke-opacity='${alpha}' stroke-width='${width}' stroke-linecap='round'/></svg>`;
      return [{ image: svgUrl(svg), size: tile, repeat: 'repeat', position: '0 0' }];
    }
    case 'stripes': {
      const stripe = Math.max(1.5, Math.round(s * 0.12));
      const period = Math.round(s * 0.55);
      return [{ image: `repeating-linear-gradient(135deg, ${col} 0 ${stripe}px, transparent ${stripe}px ${period}px)`, size: '100% 100%', repeat: 'repeat', position: '0 0' }];
    }
    case 'checker':
      return [{ image: `conic-gradient(${col} 25%, transparent 0 50%, ${col} 0 75%, transparent 0)`, size: tile, repeat: 'repeat', position: '0 0' }];
    case 'waves': {
      const h = Math.round(s * 0.8);
      const w = Math.round(s * 3.2);
      const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='120' height='40' viewBox='0 0 120 40'><path d='M0 20 Q 30 2 60 20 T 120 20' fill='none' stroke='${hex}' stroke-opacity='${alpha}' stroke-width='1.5'/><path d='M0 34 Q 30 16 60 34 T 120 34' fill='none' stroke='${hex}' stroke-opacity='${(alpha * 0.5).toFixed(3)}' stroke-width='1'/></svg>`;
      return [{ image: svgUrl(svg), size: `${w}px ${h}px`, repeat: 'repeat', position: '0 0' }];
    }
    case 'rings': {
      const period = Math.max(6, Math.round(s * 0.55));
      return [{ image: `repeating-radial-gradient(circle at 50% 50%, ${col} 0 1.3px, transparent 1.8px ${period}px)`, size: '100% 100%', repeat: 'no-repeat', position: 'center' }];
    }
    case 'contour': {
      const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180' viewBox='0 0 180 180' fill='none' stroke='${hex}' stroke-opacity='${alpha}' stroke-width='1.3'><path d='M-10 60 C 30 20, 70 90, 110 55 S 170 30, 195 60'/><path d='M-10 85 C 25 48, 65 112, 112 80 S 168 58, 195 85'/><path d='M-10 112 C 22 76, 62 136, 112 106 S 165 88, 195 112'/><path d='M-10 140 C 20 104, 60 160, 112 132 S 162 118, 195 140'/><path d='M-10 28 C 35 -4, 75 58, 112 26 S 170 2, 195 28'/></svg>`;
      return [{ image: svgUrl(svg), size: `${Math.round(s * 5)}px ${Math.round(s * 5)}px`, repeat: 'repeat', position: '0 0' }];
    }
    case 'stars': {
      const dots = [
        [12, 14, 1.1], [46, 28, 1.5], [92, 10, 1], [128, 40, 1.3], [158, 16, 0.9],
        [28, 68, 0.9], [72, 58, 1.2], [112, 76, 1], [148, 66, 1.4], [10, 118, 1.2],
        [54, 106, 0.9], [96, 124, 1.3], [136, 112, 1], [166, 140, 1.1], [38, 154, 1.2],
        [84, 160, 0.8], [122, 150, 1.1], [20, 26, 0.7], [102, 44, 0.8], [150, 92, 0.8],
      ];
      const circles = dots.map(([cx, cy, r]) => `<circle cx='${cx}' cy='${cy}' r='${r}'/>`).join('');
      const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180' viewBox='0 0 180 180' fill='${hex}' fill-opacity='${alpha}'>${circles}</svg>`;
      return [{ image: svgUrl(svg), size: `${Math.round(s * 5)}px ${Math.round(s * 5)}px`, repeat: 'repeat', position: '0 0' }];
    }
    default:
      return [];
  }
}

/**
 * Shared layer builder for every customizable background (app backdrop, fullscreen player,
 * individual surfaces). Layer order (top to bottom):
 *   tint overlay -> pattern layers -> grain -> base (gradient / image).
 * Flat colour mode (no gradient, no image) is emitted as background-color.
 *
 * Returns CSS declaration strings joined into one object, ready to inject after
 * `background-*` overrides. `animated` is true only for a pure gradient (no pattern/grain).
 */
export function decorDeclarations({
  gradient = null,
  pattern = 'none',
  patternColor = '#ffffff',
  patternSize = DEFAULT_PATTERN_SIZE,
  patternOpacity = DEFAULT_PATTERN_OPACITY,
  grain = 0,
  color = '#000000',
  strength = 0,
  imageUrl = null,
  fit = 'cover',
  animatedGradient = false,
} = {}) {
  const gradientStack = gradient ? gradientLayers(gradient) : null;
  const imageValue = imageUrl ? `url("${String(imageUrl).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/[\r\n]/g, '')}")` : null;
  // A mesh gradient is several comma-separated gradient layers. Every layer needs its own entry
  // in the background-size/repeat/position lists, otherwise CSS would reuse the pattern's tile
  // size for the mesh gradients and turn them into repeating squares.
  const hasBase = Boolean(gradientStack?.length) || Boolean(imageValue);
  const fitMap = { cover: 'cover', contain: 'contain', stretch: '100% 100%' };
  const baseFit = fitMap[fit] ?? 'cover';
  const tintAlpha = clamp(Number.isFinite(strength) ? strength : 0, 0, 1);
  const tintHex = normalizeHex(color) ?? '#000000';
  const tint = safeRgbaHex(tintHex, tintAlpha);

  const patternStack = patternLayers(pattern, { color: patternColor, size: patternSize, opacity: patternOpacity });
  const grainStack = grainLayer(grain);
  // The gradient can drift even when a pattern or grain is on top: only the gradient layers
  // move, the pattern/grain stay still (per-layer background-position keyframes below).
  const animated = Boolean(animatedGradient && gradientStack?.length);

  const layers = [];
  const sizes = [];
  const repeats = [];
  const positions = [];
  const endPositions = [];
  const pushLayer = (image, size, repeat, position, endPosition = position) => {
    layers.push(image);
    sizes.push(size);
    repeats.push(repeat);
    positions.push(position);
    endPositions.push(endPosition);
  };

  if (hasBase && tintAlpha > 0) {
    pushLayer(`linear-gradient(${tint},${tint})`, '100% 100%', 'no-repeat', 'center');
  }
  for (const layer of patternStack) {
    pushLayer(layer.image, layer.size, layer.repeat, layer.position);
  }
  if (grainStack) {
    pushLayer(grainStack.image, grainStack.size, grainStack.repeat, grainStack.position);
  }
  if (gradientStack?.length) {
    for (const layer of gradientStack) {
      pushLayer(
        layer,
        animated ? '200% 200%' : '100% 100%',
        'no-repeat',
        animated ? '0% 50%' : 'center',
        animated ? '100% 50%' : 'center',
      );
    }
  } else if (imageValue) {
    pushLayer(imageValue, baseFit, 'no-repeat', 'center');
  }

  let decl = '';
  const onlyFill = !hasBase && patternStack.length === 0 && !grainStack;
  if (onlyFill) {
    // Flat fill (or a transparent "hole" when strength is 0).
    decl = tintAlpha > 0
      ? `background-image:none!important;background-color:${tint}!important;background-size:auto!important;background-repeat:no-repeat!important;background-position:center!important;`
      : 'background-image:none!important;background-color:transparent!important;background-size:auto!important;background-repeat:no-repeat!important;background-position:center!important;';
  } else if (layers.length === 0) {
    decl = 'background-image:none!important;background-color:transparent!important;background-size:auto!important;background-repeat:no-repeat!important;background-position:center!important;';
  } else {
    // Without a base layer the tint becomes the background colour under the pattern/grain.
    const hasOverlayOnly = !hasBase && tintAlpha > 0;
    const backgroundColor = hasOverlayOnly ? tint : 'transparent';
    // Animation keyframes cannot carry !important, so an animated background-position must
    // stay a normal declaration; otherwise the element's own !important value would freeze it.
    decl += `background-image:${layers.join(',')}!important;background-color:${backgroundColor}!important;`
      + `background-size:${sizes.join(',')}!important;background-repeat:${repeats.join(',')}!important;`
      + `background-position:${positions.join(',')}${animated ? ';' : '!important;'}`;
  }
  if (!animated) return { decl, animated: false, animationName: null, from: null, to: null };
  const from = positions.join(',');
  const to = endPositions.join(',');
  // Deterministic per-layout keyframes name: layers with static positions (pattern, grain,
  // tint) stay put, gradient layers drift from 0% 50% to 100% 50%.
  let hash = 5381;
  const signature = `${from}>${to}`;
  for (let i = 0; i < signature.length; i += 1) hash = ((hash * 33) ^ signature.charCodeAt(i)) >>> 0;
  const animationName = `ymc-grad-${hash.toString(36)}`;
  return { decl, animated: true, animationName, from, to };
}

export function decorKeyframesCss({ animationName, from, to }) {
  if (!animationName || !from || !to) return '';
  return `@keyframes ${animationName}{0%{background-position:${from}}100%{background-position:${to}}}`;
}

/** Small inline preview style for a pattern tile in the customizer panel. */
export function patternPreviewStyle(patternId) {
  const layers = patternLayers(patternId === 'none' ? 'dots' : patternId, { color: '#ffffff', size: 18, opacity: 0.55 });
  if (!layers.length) return '';
  return `background-color:#0f172a;background-image:${layers.map((l) => l.image).join(',')};`
    + `background-size:${layers.map((l) => l.size).join(',')};background-repeat:${layers.map((l) => l.repeat).join(',')};`
    + `background-position:${layers.map((l) => l.position).join(',')};`;
}
