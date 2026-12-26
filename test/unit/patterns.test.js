import test from 'node:test';
import assert from 'node:assert/strict';
import { Customizer } from '../../src/plugin/app.js';
import {
  GRADIENT_PRESETS,
  PATTERN_PRESETS,
  patternLayers,
  patternPreviewStyle,
  decorDeclarations,
  findGradient,
  gradientCss,
} from '../../src/plugin/patterns.js';
import { surfacesCss } from '../../src/plugin/surfaces.js';
import { backgroundCss } from '../../src/plugin/background.js';
import { createTestEnv, makeFile, pressKey, shadowOf } from '../helpers/env.js';

const META = { name: 'wall.png', type: 'image/png', size: 1234, width: 1920, height: 1080 };
const HTML = '<main class="Content_main__abc" style="background-color: rgb(20, 20, 20)"><span id="inner">Текст</span></main><aside class="Navbar_root__x" style="background-color: rgb(5, 5, 5)"></aside>';

function bg(overrides = {}) {
  return {
    showInPlayer: true,
    showInApp: false,
    fit: 'cover',
    dim: 0.35,
    blur: 0,
    meta: META,
    gradient: null,
    pattern: 'none',
    patternColor: '#ffffff',
    patternSize: 28,
    patternOpacity: 0.22,
    grain: 0,
    animatedGradient: false,
    ...overrides,
  };
}

function surface(overrides = {}) {
  return {
    id: 's1',
    name: 'Основная область',
    selector: 'main[class*="Content_main"]',
    fit: 'cover',
    gradient: null,
    color: '#000000',
    strength: 0.35,
    blur: 0,
    radius: 0,
    pattern: 'none',
    patternColor: '#ffffff',
    patternSize: 28,
    patternOpacity: 0.22,
    grain: 0,
    animatedGradient: false,
    enabled: true,
    meta: null,
    updatedAt: 1,
    ...overrides,
  };
}

test('gradient and pattern presets are curated, unique and complete', () => {
  assert.ok(GRADIENT_PRESETS.length >= 8);
  assert.equal(new Set(GRADIENT_PRESETS.map((item) => item.id)).size, GRADIENT_PRESETS.length);
  for (const preset of GRADIENT_PRESETS) {
    assert.ok(preset.name && preset.base && preset.css);
    assert.ok((preset.css.match(/radial-gradient\(/g) ?? []).length >= 3, `${preset.id} is a multi-point mesh`);
    assert.ok(preset.css.includes('linear-gradient(') || preset.css.includes('radial-gradient('));
    assert.equal(gradientCss(preset.id), preset.css);
    assert.equal(findGradient(preset.id), preset);
  }
  assert.equal(findGradient('nope'), null);
  assert.equal(gradientCss('nope'), null);

  assert.ok(PATTERN_PRESETS.length >= 9);
  assert.equal(PATTERN_PRESETS[0].id, 'none');
  assert.equal(new Set(PATTERN_PRESETS.map((item) => item.id)).size, PATTERN_PRESETS.length);
  for (const preset of PATTERN_PRESETS) assert.ok(preset.name);
});

test('patternLayers builds CSS/SVG tiles for every pattern and clamps options', () => {
  assert.deepEqual(patternLayers('none'), []);
  assert.deepEqual(patternLayers('unknown'), []);
  for (const preset of PATTERN_PRESETS) {
    if (preset.id === 'none') continue;
    const layers = patternLayers(preset.id, { color: '#ffffff', size: 28, opacity: 0.3 });
    assert.ok(layers.length >= 1, `${preset.id} renders layers`);
    for (const layer of layers) {
      assert.ok(layer.image && layer.size && layer.repeat && layer.position, `${preset.id} layer shape`);
      assert.ok(layer.image.startsWith('radial-gradient') || layer.image.startsWith('linear-gradient')
        || layer.image.startsWith('repeating-linear-gradient') || layer.image.startsWith('conic-gradient')
        || layer.image.startsWith('repeating-radial-gradient') || layer.image.startsWith('url("data:image/svg+xml,'));
    }
    assert.ok(patternPreviewStyle(preset.id).includes('background-image:'));
  }
  const dots = patternLayers('dots', { color: '#ff0000', opacity: 0.5, size: 20 });
  assert.ok(dots[0].image.includes('rgba(255,0,0,0.5)'));
  assert.equal(dots[0].size, '20px 20px');
  assert.equal(dots[0].repeat, 'repeat');
  assert.equal(patternLayers('dots', { size: 2 })[0].size, '8px 8px', 'size clamps to the minimum');
  assert.equal(patternLayers('dots', { size: 500 })[0].size, '96px 96px', 'size clamps to the maximum');
  assert.deepEqual(patternLayers('dots', { opacity: 0 }), []);
  assert.equal(patternLayers('grid').length, 2, 'grid = two crossing 1px gradients');
  assert.equal(patternLayers('grid')[0].size, '28px 28px');
  assert.ok(patternLayers('plus')[0].image.includes('data:image/svg+xml'));
  assert.ok(decodeURIComponent(patternLayers('waves')[0].image).includes('<svg'));
});

test('decorDeclarations composes tint, pattern, grain and base layers in the right order', () => {
  const fill = decorDeclarations({ color: '#112233', strength: 0.4 });
  assert.ok(fill.decl.includes('background-image:none!important;background-color:rgba(17,34,51,0.4)!important;'));
  assert.equal(fill.animated, false);
  const hole = decorDeclarations({ color: '#112233', strength: 0 });
  assert.ok(hole.decl.includes('background-color:transparent!important;'));

  const image = decorDeclarations({ color: '#112233', strength: 0.5, imageUrl: 'blob:orig', fit: 'contain' });
  assert.ok(image.decl.includes('background-image:linear-gradient(rgba(17,34,51,0.5),rgba(17,34,51,0.5)),url("blob:orig")!important;'));
  assert.ok(image.decl.includes('background-size:100% 100%,contain!important;'));
  assert.ok(image.decl.includes('background-repeat:no-repeat,no-repeat!important;'));
  assert.equal(image.animated, false);

  const gradient = decorDeclarations({ gradient: 'aurora', animatedGradient: true });
  assert.ok(gradient.decl.includes('background-image:radial-gradient(60% 85% at 12% 18%, rgba(45,212,191,0.55) 0%, rgba(45,212,191,0) 60%),'));
  assert.ok(!gradient.decl.includes('linear-gradient(rgba(0,0,0'), 'no tint when strength is 0');
  assert.ok(gradient.decl.includes('background-size:200% 200%,200% 200%,200% 200%,200% 200%!important;'));
  assert.ok(gradient.decl.includes('background-repeat:no-repeat,no-repeat,no-repeat,no-repeat!important;background-position:0% 50%,0% 50%,0% 50%,0% 50%!important;'));
  assert.equal(gradient.animated, true);

  const tinted = decorDeclarations({ gradient: 'aurora', color: '#000000', strength: 0.35 });
  assert.ok(tinted.decl.includes('background-image:linear-gradient(rgba(0,0,0,0.35),rgba(0,0,0,0.35)),radial-gradient('));
  assert.equal(tinted.animated, false);

  const layered = decorDeclarations({
    gradient: 'aurora',
    pattern: 'dots',
    patternColor: '#ffcc00',
    patternOpacity: 0.3,
    patternSize: 24,
    grain: 0.12,
    animatedGradient: true,
  });
  assert.ok(layered.decl.startsWith('background-image:radial-gradient(circle, rgba(255,204,0,0.3) 2px, transparent 2.4px),url("data:image/svg+xml,'));
  const grainIndex = layered.decl.indexOf('feTurbulence');
  const gradientIndex = layered.decl.indexOf('radial-gradient(60% 85% at 12% 18%');
  assert.ok(grainIndex > 0 && gradientIndex > grainIndex, 'pattern -> grain -> gradient');
  assert.ok(layered.decl.includes("opacity%3D'0.12'"));
  assert.ok(layered.decl.includes('background-size:24px 24px,180px 180px,100% 100%,100% 100%,100% 100%,100% 100%!important;'));
  assert.ok(layered.decl.includes('background-repeat:repeat,repeat,no-repeat,no-repeat,no-repeat,no-repeat!important;'));
  assert.equal(layered.animated, false, 'animation only applies to a pure gradient without pattern/grain');

  const patternOnFill = decorDeclarations({ color: '#112233', strength: 0.4, pattern: 'grid', patternOpacity: 0.2 });
  assert.ok(patternOnFill.decl.includes('background-image:linear-gradient(to right, rgba(255,255,255,0.2) 1px, transparent 1px),linear-gradient(to bottom,'));
  assert.ok(patternOnFill.decl.includes('background-color:rgba(17,34,51,0.4)!important;'));
});

test('backgroundCss supports a mesh gradient app background with pattern, grain and animation', () => {
  const plainGradient = backgroundCss({
    background: bg({ meta: null, gradient: 'aurora', showInApp: true, showInPlayer: false, dim: 0.3 }),
    imageUrl: null,
  });
  assert.ok(plainGradient);
  assert.ok(plainGradient.includes('ymc-backdrop{display:block;position:fixed;inset:0;z-index:-1;pointer-events:none;background-image:linear-gradient(rgba(0,0,0,0.3),rgba(0,0,0,0.3)),radial-gradient('));
  assert.ok(plainGradient.includes('--ym-background-color-primary-enabled-content:rgba(18,18,18,0.4)!important;'));
  assert.ok(plainGradient.includes('html.ymc-app-bg [class*="CommonLayout_root"]{background-color:transparent!important;background-image:none!important;}'));
  assert.ok(plainGradient.includes('[class*="FullscreenPlayerDesktop_root"]{background-image:linear-gradient(rgba(0,0,0,0.3),rgba(0,0,0,0.3)),radial-gradient('));
  assert.ok(!plainGradient.includes('--ymc-bg-image'));
  assert.ok(!plainGradient.includes('animation:ymc-bg-drift'));

  const decorated = backgroundCss({
    background: bg({
      meta: null,
      gradient: 'neon',
      pattern: 'grid',
      patternColor: '#ffffff',
      patternSize: 32,
      patternOpacity: 0.15,
      grain: 0.08,
      dim: 0,
      showInApp: true,
      showInPlayer: true,
      animatedGradient: true,
    }),
    imageUrl: null,
  });
  assert.ok(decorated.includes('linear-gradient(to right, rgba(255,255,255,0.15) 1px, transparent 1px)'));
  assert.ok(decorated.includes('feTurbulence'));
  assert.ok(decorated.includes('background-size:32px 32px,32px 32px,180px 180px,100% 100%,100% 100%,100% 100%,100% 100%!important;'));
  assert.ok(decorated.includes('background-repeat:repeat,repeat,repeat,no-repeat,no-repeat,no-repeat,no-repeat!important;'));
  assert.ok(decorated.includes('radial-gradient(55% 75% at 10% 10%, rgba(34,211,238,0.45)'));
  assert.ok(!decorated.includes('animation:ymc-bg-drift'), 'pattern/grain disables the live gradient drift');

  const animated = backgroundCss({
    background: bg({ meta: null, gradient: 'ocean', showInApp: true, showInPlayer: false, animatedGradient: true }),
    imageUrl: null,
  });
  assert.ok(animated.includes('animation:ymc-bg-drift 24s ease-in-out infinite alternate!important;'));
  // Default dim adds a static tint layer on top of the moving gradient mesh.
  assert.ok(animated.includes('background-size:100% 100%,200% 200%,200% 200%,200% 200%,200% 200%!important;background-repeat:no-repeat,no-repeat,no-repeat,no-repeat,no-repeat!important;background-position:center,0% 50%,0% 50%,0% 50%,0% 50%!important;'));
  assert.ok(animated.includes('@keyframes ymc-bg-drift{0%{background-position:0% 50%}100%{background-position:100% 50%}}'));
  assert.ok(animated.includes('@media (prefers-reduced-motion: reduce){ymc-backdrop,[class*="FullscreenPlayerDesktop_root"]{animation:none!important;}}'));

  const playerOnly = backgroundCss({
    background: bg({ meta: null, gradient: 'sunset', showInApp: false, showInPlayer: true }),
    imageUrl: null,
  });
  assert.ok(playerOnly.includes('ymc-backdrop{display:none;}'));
  assert.ok(playerOnly.includes('[class*="FullscreenPlayerDesktop_root"]{background-image:linear-gradient(rgba(0,0,0,0.35),rgba(0,0,0,0.35)),radial-gradient('));
  assert.ok(!playerOnly.includes('html.ymc-app-bg'));

  assert.equal(backgroundCss({ background: bg({ meta: null, gradient: null, showInApp: true }), imageUrl: null }), null);
});

test('surfacesCss renders gradient + pattern + grain surfaces and scopes gradient animation', () => {
  const decorated = surfacesCss([
    surface({
      gradient: 'sunset',
      strength: 0,
      pattern: 'dots',
      patternColor: '#ffcc00',
      patternSize: 24,
      patternOpacity: 0.3,
      grain: 0.1,
      animatedGradient: true,
    }),
  ], new Map());
  const css = decorated;
  assert.ok(css.includes('radial-gradient(circle, rgba(255,204,0,0.3) 2px, transparent 2.4px)'));
  assert.ok(css.includes('feTurbulence'));
  assert.ok(css.includes('rgba(251,146,60,0.6)'), 'sunset gradient colours are present');
  assert.ok(css.includes('background-size:24px 24px,180px 180px,100% 100%,100% 100%,100% 100%,100% 100%!important;'));
  assert.ok(css.includes('background-repeat:repeat,repeat,no-repeat,no-repeat,no-repeat,no-repeat!important;'));
  assert.ok(!css.includes('animation:ymc-bg-drift'), 'pattern/grain keeps the gradient static');

  const animated = surfacesCss([
    surface({ gradient: 'aurora', strength: 0, animatedGradient: true }),
  ], new Map());
  assert.ok(animated.includes('background-size:200% 200%,200% 200%,200% 200%,200% 200%!important;'));
  assert.ok(animated.includes('animation:ymc-bg-drift 24s ease-in-out infinite alternate!important;'));
  assert.ok(animated.includes('@keyframes ymc-bg-drift{0%{background-position:0% 50%}100%{background-position:100% 50%}}'));
  assert.ok(animated.includes('@media (prefers-reduced-motion: reduce){:root:root:root main[class*="Content_main"]{animation:none!important;}}'));

  const image = surfacesCss([surface({ color: '#112233', strength: 0.5, fit: 'contain', radius: 12 })], new Map([['s1', { url: 'blob:orig' }]]));
  assert.ok(image.includes('background-size:100% 100%,contain!important;'));
  assert.ok(image.includes('border-radius:12px!important;'));
});

test('Background tab: app gradient picker, pattern, grain, live toggle and reset to no gradient', async () => {
  const env = createTestEnv({ html: HTML });
  const app = new Customizer({ ...env.deps, readTrack: () => null, fetchImpl: null, trackPollMs: 0 });
  await app.init();
  pressKey(env.win, 'KeyY', { ctrlKey: true, shiftKey: true });
  const root = shadowOf(app);
  root.querySelector('[data-action="tab"][data-tab="background"]').click();

  assert.equal(root.querySelectorAll('[data-action="bg-gradient"]').length, GRADIENT_PRESETS.length + 1);
  assert.equal(root.querySelector('[data-action="bg-pattern"]'), null, 'pattern picker appears only after a gradient is chosen');

  // Pick the Ocean gradient: fullscreen player gets it immediately (showInPlayer default is on).
  root.querySelector('[data-action="bg-gradient"][data-gradient="ocean"]').click();
  let state = app.getViewState();
  assert.equal(state.background.gradient, 'ocean');
  let css = env.doc.getElementById('ymc-bg')?.textContent ?? '';
  assert.ok(css.includes('radial-gradient(70% 80% at 20% 20%, rgba(56,189,248,0.5)'));
  assert.ok(root.querySelector('[data-action="bg-gradient"][data-gradient="ocean"]').classList.contains('is-active'));

  // Pattern picker appears; choose dots, recolour, resize, adjust brightness and grain.
  assert.equal(root.querySelectorAll('[data-action="bg-pattern"]').length, PATTERN_PRESETS.length);
  root.querySelector('[data-action="bg-pattern"][data-pattern="dots"]').click();
  assert.equal(app.getViewState().background.pattern, 'dots');
  assert.ok(env.doc.getElementById('ymc-bg').textContent.includes('radial-gradient(circle, rgba(255,255,255,0.22) 2px, transparent 2.4px)'));

  root.querySelector('[data-action="bg-pattern-color"][data-color="#16a34a"]').click();
  assert.equal(app.getViewState().background.patternColor, '#16a34a');
  assert.ok(env.doc.getElementById('ymc-bg').textContent.includes('rgba(22,163,74,0.22)'));

  const size = root.querySelector('input[data-bg-range="patternSize"]');
  size.value = '40';
  size.dispatchEvent(new env.win.Event('input', { bubbles: true }));
  assert.equal(app.getViewState().background.patternSize, 40);
  assert.equal(root.querySelector('[data-bg-value="patternSize"]').textContent, '40 px');

  const opacity = root.querySelector('input[data-bg-range="patternOpacity"]');
  opacity.value = '0.4';
  opacity.dispatchEvent(new env.win.Event('input', { bubbles: true }));
  assert.equal(app.getViewState().background.patternOpacity, 0.4);
  assert.equal(root.querySelector('[data-bg-value="patternOpacity"]').textContent, '40%');

  const grain = root.querySelector('input[data-bg-range="grain"]');
  grain.value = '0.12';
  grain.dispatchEvent(new env.win.Event('input', { bubbles: true }));
  assert.equal(app.getViewState().background.grain, 0.12);
  assert.equal(root.querySelector('[data-bg-value="grain"]').textContent, '12%');
  css = env.doc.getElementById('ymc-bg').textContent;
  assert.ok(css.includes('rgba(22,163,74,0.4) 3px, transparent 3.4px'));
  assert.ok(css.includes('feTurbulence'));
  assert.ok(css.includes('background-size:100% 100%,40px 40px,180px 180px,100% 100%,100% 100%,100% 100%,100% 100%!important;'));

  // Live gradient toggle is saved (and applies when pattern/grain are cleared).
  const live = root.querySelector('input[data-bg-toggle="animatedGradient"]');
  assert.ok(live);
  live.checked = true;
  live.dispatchEvent(new env.win.Event('change', { bubbles: true }));
  assert.equal(app.getViewState().background.animatedGradient, true);
  assert.ok(!env.doc.getElementById('ymc-bg').textContent.includes('animation:ymc-bg-drift'));

  // App-wide mode: the gradient backdrop is shown with the pattern/grain stack.
  const appWide = root.querySelector('input[data-bg="showInApp"]');
  appWide.checked = true;
  appWide.dispatchEvent(new env.win.Event('change', { bubbles: true }));
  assert.equal(app.getViewState().background.showInApp, true);
  assert.ok(env.doc.documentElement.classList.contains('ymc-app-bg'));
  css = env.doc.getElementById('ymc-bg').textContent;
  assert.ok(css.includes('ymc-backdrop{display:block;position:fixed;inset:0;z-index:-1;pointer-events:none;background-image:'));
  assert.ok(css.includes('feTurbulence'));

  // "Без градиента" returns to the regular cover/image mode; with no image available the rule disappears.
  root.querySelector('[data-action="bg-gradient"][data-gradient=""]').click();
  state = app.getViewState();
  assert.equal(state.background.gradient, null);
  assert.equal(env.doc.getElementById('ymc-bg'), null);
  assert.equal(env.doc.documentElement.classList.contains('ymc-app-bg'), false);
  assert.equal(root.querySelector('[data-action="bg-pattern"]'), null);
  app.destroy();
});

test('Surface editor: gradient, pattern, grain, animated toggle and fallback to flat colour', async () => {
  const env = createTestEnv({ html: HTML });
  const app = new Customizer({ ...env.deps, readTrack: () => null, fetchImpl: null, trackPollMs: 0 });
  await app.init();
  app.openPanel('background');
  const surface = app.addSurfacePreset('content');
  const root = shadowOf(app);

  // Default is Aurora.
  let css = env.doc.getElementById('ymc-surfaces').textContent;
  assert.ok(css.includes('radial-gradient(60% 85% at 12% 18%'));
  assert.ok(root.querySelector('[data-action="surface-gradient"][data-gradient="aurora"]').classList.contains('is-active'));
  assert.equal(root.querySelectorAll('[data-action="surface-gradient"]').length, GRADIENT_PRESETS.length + 1);
  assert.equal(root.querySelectorAll('[data-action="surface-pattern"]').length, PATTERN_PRESETS.length);

  // Switch to Sunset: CSS updates at once.
  root.querySelector('[data-action="surface-gradient"][data-gradient="sunset"]').click();
  assert.equal(app.getViewState().background.surfaces[0].gradient, 'sunset');
  assert.ok(env.doc.getElementById('ymc-surfaces').textContent.includes('rgba(251,146,60,0.6)'));

  // Pattern + colour + size + opacity + grain + live toggle.
  root.querySelector('[data-action="surface-pattern"][data-pattern="waves"]').click();
  assert.equal(app.getViewState().background.surfaces[0].pattern, 'waves');
  root.querySelector('[data-action="surface-pattern-color"][data-color="#7c3aed"]').click();
  assert.equal(app.getViewState().background.surfaces[0].patternColor, '#7c3aed');
  css = env.doc.getElementById('ymc-surfaces').textContent;
  assert.ok(css.includes('url("data:image/svg+xml,'));
  assert.ok(css.includes("stroke%3D'%237c3aed'"), 'pattern colour is applied to the SVG tile');
  assert.ok(css.includes("stroke-opacity%3D'0.22'"), 'pattern opacity is applied to the SVG tile');

  const size = root.querySelector('input[data-surface-range="patternSize"]');
  size.value = '36';
  size.dispatchEvent(new env.win.Event('input', { bubbles: true }));
  assert.equal(app.getViewState().background.surfaces[0].patternSize, 36);
  assert.equal(root.querySelector('[data-surface-value="patternSize"]').textContent, '36 px');

  const pOpacity = root.querySelector('input[data-surface-range="patternOpacity"]');
  pOpacity.value = '0.5';
  pOpacity.dispatchEvent(new env.win.Event('input', { bubbles: true }));
  assert.equal(app.getViewState().background.surfaces[0].patternOpacity, 0.5);
  assert.equal(root.querySelector('[data-surface-value="patternOpacity"]').textContent, '50%');

  const grain = root.querySelector('input[data-surface-range="grain"]');
  grain.value = '0.15';
  grain.dispatchEvent(new env.win.Event('input', { bubbles: true }));
  assert.equal(app.getViewState().background.surfaces[0].grain, 0.15);
  assert.equal(root.querySelector('[data-surface-value="grain"]').textContent, '15%');
  css = env.doc.getElementById('ymc-surfaces').textContent;
  assert.ok(css.includes('feTurbulence'));
  assert.ok(css.includes('background-size:115px 29px,180px 180px,100% 100%,100% 100%,100% 100%,100% 100%!important;'));
  assert.ok(css.includes('background-repeat:repeat,repeat,no-repeat,no-repeat,no-repeat,no-repeat!important;'));

  const live = root.querySelector('input[data-surface-toggle="animatedGradient"]');
  live.checked = true;
  live.dispatchEvent(new env.win.Event('change', { bubbles: true }));
  assert.equal(app.getViewState().background.surfaces[0].animatedGradient, true);
  assert.ok(!env.doc.getElementById('ymc-surfaces').textContent.includes('animation:ymc-bg-drift'), 'waves + grain keep it still');

  // Pattern none while grain is still on → still static.
  root.querySelector('[data-action="surface-pattern"][data-pattern="none"]').click();
  css = env.doc.getElementById('ymc-surfaces').textContent;
  assert.ok(css.includes('rgba(251,146,60,0.6)'), 'Sunset gradient is still the base');
  assert.ok(!css.includes('animation:ymc-bg-drift'));
  // Clear the grain slider to zero → the pure gradient becomes animated.
  const grain2 = root.querySelector('input[data-surface-range="grain"]');
  grain2.value = '0';
  grain2.dispatchEvent(new env.win.Event('input', { bubbles: true }));
  css = env.doc.getElementById('ymc-surfaces').textContent;
  assert.ok(css.includes('animation:ymc-bg-drift 24s ease-in-out infinite alternate!important;'));
  assert.ok(css.includes('background-size:200% 200%,200% 200%,200% 200%,200% 200%!important;'));
  assert.ok(css.includes('@media (prefers-reduced-motion: reduce){:root:root:root main[class*="Content_main"]{animation:none!important;}}'));

  // "Без градиента" + flat colour swatch → solid tinted fill, no gradient.
  root.querySelector('[data-action="surface-gradient"][data-gradient=""]').click();
  let surfaceState = app.getViewState().background.surfaces[0];
  assert.equal(surfaceState.gradient, null);
  css = env.doc.getElementById('ymc-surfaces').textContent;
  assert.ok(css.includes('background-image:none!important;background-color:transparent!important;'), 'no gradient, no picture, strength 0 → transparent hole');
  assert.ok(!css.includes('animation:ymc-bg-drift'));

  root.querySelector('[data-action="surface-swatch"][data-color="#16a34a"]').click();
  surfaceState = app.getViewState().background.surfaces[0];
  assert.equal(surfaceState.gradient, null);
  assert.equal(surfaceState.color, '#16a34a');
  assert.equal(surfaceState.strength, 0.5, 'strength is raised so the flat colour is visible');
  assert.ok(env.doc.getElementById('ymc-surfaces').textContent.includes('background-image:none!important;background-color:rgba(22,163,74,0.5)!important;'));

  // Uploading an image clears the gradient so the image is what you see.
  root.querySelector('[data-action="surface-gradient"][data-gradient="neon"]').click();
  assert.equal(app.getViewState().background.surfaces[0].gradient, 'neon');
  const input = root.querySelector('[data-surface-file-input]');
  Object.defineProperty(input, 'files', { value: [makeFile(env.win, [1, 2], 'pic.png')], configurable: true });
  input.dispatchEvent(new env.win.Event('change', { bubbles: true }));
  await new Promise((resolve) => setTimeout(resolve, 20));
  await new Promise((resolve) => setTimeout(resolve, 20));
  surfaceState = app.getViewState().background.surfaces[0];
  assert.equal(surfaceState.gradient, null);
  assert.ok(surfaceState.meta);
  css = env.doc.getElementById('ymc-surfaces').textContent;
  assert.ok(css.includes('linear-gradient(rgba(22,163,74,0.5),rgba(22,163,74,0.5)),url("blob:'));
  app.destroy();
});
