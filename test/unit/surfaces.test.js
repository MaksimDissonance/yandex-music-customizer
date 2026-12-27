import test from 'node:test';
import assert from 'node:assert/strict';
import { Customizer } from '../../src/plugin/app.js';
import { normalizeSettings } from '../../src/plugin/settings.js';
import {
  MAX_SURFACES,
  MAX_MOVE_ENTRIES,
  SURFACE_PRESETS,
  findSurfacePreset,
  moveCss,
  movePreviewCss,
  resolveSurfaceTarget,
  startSurfacePicker,
  surfaceAssetKey,
  surfaceBlurAssetKey,
  surfacesCss,
} from '../../src/plugin/surfaces.js';
import {
  deleteAssetBlob,
  deleteBackgroundBlob,
  loadAssetBlob,
} from '../../src/plugin/background.js';
import { createTestEnv, makeFile, pressKey, shadowOf } from '../helpers/env.js';

const HTML = '<main class="Content_main__abc" style="background-color: rgb(20, 20, 20)"><span id="inner">Текст</span><button id="play" aria-label="Плеер" style="background-color: rgb(1, 2, 3)">Play</button><span id="badge" aria-label="Бейдж">new</span></main><aside class="Navbar_root__xyz" style="background-color: rgb(5, 5, 5)"><a href="/">Меню</a></aside>';

const waitFor = async (cond, timeout = 1500) => {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > timeout) throw new Error('waitFor timeout');
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};

async function cleanSurfaceAssets(ids) {
  await deleteBackgroundBlob();
  for (const id of ids) {
    await deleteAssetBlob(surfaceAssetKey(id));
    await deleteAssetBlob(surfaceBlurAssetKey(id));
  }
}

function makeApp(env, extra = {}) {
  return new Customizer({
    ...env.deps,
    readTrack: () => null,
    trackPollMs: 0,
    ...extra,
  });
}

function surface(overrides = {}) {
  return {
    id: 's1',
    name: 'Основная область',
    selector: 'main[class*="Content_main"]',
    fit: 'cover',
    color: '#000000',
    strength: 0.35,
    blur: 0,
    radius: 0,
    enabled: true,
    meta: null,
    updatedAt: 1,
    ...overrides,
  };
}

test('presets cover the main background layers and resolve by id', () => {
  assert.ok(SURFACE_PRESETS.length >= 6);
  for (const id of ['content', 'sidebar', 'player', 'header', 'fullscreen', 'sheet']) {
    const preset = findSurfacePreset(id);
    assert.ok(preset, `preset ${id} exists`);
    assert.ok(preset.name && preset.selector.includes('class*='));
  }
  assert.equal(findSurfacePreset('nope'), null);
});

test('settings normalize surfaces: dedupe, clamp, validate colour and meta, cap at 60', () => {
  const goodMeta = { name: 'wall.png', type: 'image/png', size: 100, width: 64, height: 32 };
  const raw = [
    { id: ' a ', name: '  Мой фон  ', selector: ' main[class*="Content_main"] ', fit: 'contain', color: '#ABC', strength: 5, blur: 99, radius: 999, meta: goodMeta },
    { id: 'b', name: 'dup', selector: 'main[class*="Content_main"]', fit: 'cover' },
    { id: 'bad', name: 'bad', selector: 'main{display:none}' },
    { id: '', name: '', selector: 'aside[class*="Navbar_root"]', fit: 'weird', color: 'oops', strength: -2, blur: -5, radius: -1, enabled: false, meta: { name: 'x', type: 'image/svg+xml', size: 10, width: 10, height: 10 } },
  ];
  for (let i = 0; i < 80; i += 1) raw.push({ id: `extra-${i}`, name: `f${i}`, selector: `div[data-i="${i}"]` });
  const surfaces = normalizeSettings({ background: { surfaces: raw } }).background.surfaces;
  assert.equal(surfaces.length, MAX_SURFACES);
  assert.equal(surfaces[0].id, 'a');
  assert.equal(surfaces[0].name, 'Мой фон');
  assert.equal(surfaces[0].selector, 'main[class*="Content_main"]');
  assert.equal(surfaces[0].fit, 'contain');
  assert.equal(surfaces[0].color, '#aabbcc');
  assert.equal(surfaces[0].strength, 1);
  assert.equal(surfaces[0].blur, 30);
  assert.equal(surfaces[0].radius, 64);
  assert.deepEqual(surfaces[0].meta, goodMeta);
  assert.equal(surfaces.filter((s) => s.selector === 'main[class*="Content_main"]').length, 1);
  assert.ok(surfaces.every((s) => s.selector !== 'main{display:none}'));
  const second = surfaces.find((s) => s.selector === 'aside[class*="Navbar_root"]');
  assert.ok(second);
  assert.equal(second.name, 'Фон');
  assert.equal(second.fit, 'cover');
  assert.equal(second.color, '#000000');
  assert.equal(second.strength, 0);
  assert.equal(second.blur, 0);
  assert.equal(second.radius, 0);
  assert.equal(second.enabled, false);
  assert.equal(second.meta, null);
  assert.ok(second.id.length > 0);
  assert.equal(normalizeSettings({ background: { surfaces: 'bad' } }).background.surfaces.length, 0);
});

test('settings normalize moved elements: validate selector, clamp offsets and cap at 100', () => {
  const raw = [
    { id: 'm1', label: '  Кнопка  ', selector: ' button#play ', dx: 10.6, dy: -4.2, enabled: true, createdAt: 5 },
    { id: 'm2', label: 'dup', selector: 'button#play', dx: 1, dy: 1 },
    { id: 'bad', label: 'bad', selector: 'button{display:none}' },
    { id: 'far', label: '', selector: 'aside', dx: 99999, dy: -99999 },
  ];
  for (let i = 0; i < 120; i += 1) raw.push({ id: `mm${i}`, label: `e${i}`, selector: `span[data-i="${i}"]`, dx: i, dy: -i });
  const entries = normalizeSettings({ move: { entries: raw } }).move.entries;
  assert.equal(entries.length, MAX_MOVE_ENTRIES);
  assert.equal(entries[0].label, 'Кнопка');
  assert.equal(entries[0].dx, 11);
  assert.equal(entries[0].dy, -4);
  assert.equal(entries[0].createdAt, 5);
  assert.equal(entries.filter((e) => e.selector === 'button#play').length, 1);
  const far = entries.find((e) => e.selector === 'aside');
  assert.deepEqual({ dx: far.dx, dy: far.dy, label: far.label }, { dx: 3000, dy: -3000, label: 'Элемент' });
  assert.ok(!entries.some((e) => e.selector.includes('{')));
  assert.equal(normalizeSettings({ move: { entries: 'x' } }).move.entries.length, 0);
});

test('surfacesCss renders tinted images, solid fills, transparent holes and radius', () => {
  const runtime = new Map([['s1', { url: 'blob:orig', blurredUrl: null, blurredFor: null }]]);
  const image = surface({ fit: 'contain', color: '#112233', strength: 0.5, radius: 12 });
  const css = surfacesCss([image], runtime);
  assert.ok(css.includes(':root:root:root main[class*="Content_main"]{'), 'regular pages paint the main card');
  assert.ok(css.includes(':root:root:root [class*="Content_root_newVibe"]::before{content:"";position:absolute;left:0;right:0;top:calc(-1 * var(--ymc-vibe-top, 20px));bottom:0;z-index:0;pointer-events:none;background-image:linear-gradient('), 'Vibe home paints a wrapper pseudo-element extended up to the window top');
  assert.ok(css.includes(':root:root:root:has(main[class*="Content_main_newVibe"]) [class*="DefaultLayout_rootNewVibe"]{background-image:none!important;}'), 'the Vibe layout orange gradient is removed');
  assert.ok(css.includes(':root:root:root:has(main[class*="Content_main_newVibe"]) [class*="Content_main_newVibe"]'));
  assert.ok(css.includes(':root:root:root [class*="VibeWidgetAnimation_root"]{display:none!important;}'), 'the Vibe canvas must not cover the custom background');
  assert.ok(css.includes('background-image:linear-gradient(rgba(17,34,51,0.5),rgba(17,34,51,0.5)),url("blob:orig")!important;'));
  assert.ok(css.includes('background-size:100% 100%,contain!important;'));
  assert.ok(css.includes('border-radius:12px!important;'));

  const fullscreen = surfacesCss([surface({ selector: '[class*="FullscreenPlayerDesktop_root"]', color: '#112233', strength: 0 })], new Map());
  assert.ok(fullscreen.includes('[class*="FullscreenPlayerDesktop_root"] [class*="SyncLyrics_content"]::after{display:none!important;}'), 'a custom fullscreen player background disables the lyrics bottom fade');
  assert.ok(fullscreen.includes('mask-image:linear-gradient(180deg,#000 calc(100% - 80px),transparent 100%)!important;'), 'the lyrics content fades out via a mask instead of a grey band');
  assert.ok(fullscreen.includes('[class*="FullscreenPlayerDesktop_root"] [class*="PlayQueue_root"]::before,:root:root:root [class*="FullscreenPlayerDesktop_root"] [class*="PlayQueue_root"]::after{display:none!important;}'), 'the play queue fade bands are hidden over a custom fullscreen background');
  assert.ok(fullscreen.includes('mask-image:linear-gradient(180deg,transparent 72px,#000 144px,#000 calc(100% - 143px),transparent calc(100% - 71px))!important;'), 'queue content fades out via a mask instead');
  assert.ok(!css.includes('SyncLyrics_content'), 'other surfaces keep the app lyrics fade untouched');
  assert.ok(!css.includes('PlayQueue_root'), 'other surfaces keep the app queue fades untouched');

  const fill = surfacesCss([surface({ color: '#112233', strength: 0.4 })], new Map());
  assert.ok(fill.includes('background-image:none!important;background-color:rgba(17,34,51,0.4)!important;'));
  assert.ok(!fill.includes('blob:orig'));

  const hole = surfacesCss([surface({ strength: 0 })], new Map());
  assert.ok(hole.includes('background-color:transparent!important;'));

  // Blur variant is used only when it was built for the current blur value.
  const blurred = new Map([['s1', { url: 'blob:orig', blurredUrl: 'blob:blur', blurredFor: 10 }]]);
  assert.ok(surfacesCss([surface({ blur: 10 })], blurred).includes('url("blob:blur")'));
  assert.ok(surfacesCss([surface({ blur: 8 })], blurred).includes('url("blob:orig")'));

  assert.equal(surfacesCss([surface({ enabled: false })], runtime), '');
  assert.equal(surfacesCss([surface({ selector: 'main{' })], runtime), '');
  assert.ok(
    surfacesCss([surface({ color: '#112233', strength: 0 })], new Map()).includes('background-image:none!important;background-color:transparent!important;'),
  );
  assert.equal(surfacesCss('bad', runtime), '');
});

test('moveCss and movePreviewCss emit translate rules that keep the app transforms intact', () => {
  const css = moveCss([
    { selector: 'button#play', dx: 12.4, dy: -8.6, enabled: true },
    { selector: 'span#badge', dx: 0, dy: 0, enabled: true },
    { selector: 'aside', dx: 5, dy: 5, enabled: false },
    { selector: 'div{', dx: 5, dy: 5, enabled: true },
  ]);
  assert.equal(css, ':root:root:root button#play{translate:12px -9px!important;}');
  assert.ok(!css.includes('transform'));
  assert.equal(movePreviewCss('button#play', 3, -2), ':root:root:root button#play{translate:3px -2px!important;}');
  assert.equal(movePreviewCss('button#play', 0, 0), ':root:root:root button#play{translate:0px 0px!important;}');
  assert.equal(movePreviewCss('a{', 1, 1), '');
});

test('resolveSurfaceTarget climbs from text to the nearest painted container and ignores own UI', () => {
  const env = createTestEnv({ html: HTML });
  const { doc, win } = env;
  const inner = doc.getElementById('inner');
  const main = doc.querySelector('main');
  assert.equal(resolveSurfaceTarget(inner, doc, () => false, win), main);
  assert.equal(resolveSurfaceTarget(main.querySelector('#play'), doc, () => false, win), doc.getElementById('play'), 'painted control picks itself');
  assert.equal(resolveSurfaceTarget(doc.body, doc, () => false, win), null);
  const own = doc.createElement('div');
  doc.body.appendChild(own);
  assert.equal(resolveSurfaceTarget(own, doc, (el) => el === own, win), null);
  // A transparent container without a painted ancestor falls back to itself when it has a size (fake rect).
  const plain = doc.createElement('div');
  plain.getBoundingClientRect = () => ({ width: 200, height: 100 });
  doc.body.appendChild(plain);
  const span = doc.createElement('span');
  plain.appendChild(span);
  assert.equal(resolveSurfaceTarget(span, doc, () => false, win), plain);
});

test('startSurfacePicker resolves hover and click targets and cancels on Escape', () => {
  const env = createTestEnv({ html: HTML });
  const { doc, win } = env;
  const inner = doc.getElementById('inner');
  const main = doc.querySelector('main');
  const events = [];
  const stop = startSurfacePicker({
    doc,
    win,
    ignore: () => false,
    onHover: (el) => events.push(['hover', el?.tagName ?? null]),
    onPick: (el) => events.push(['pick', el?.tagName ?? null]),
    onCancel: () => events.push(['cancel']),
  });
  inner.dispatchEvent(new win.MouseEvent('pointermove', { bubbles: true }));
  inner.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  stop();
  assert.deepEqual(events, [['hover', 'MAIN'], ['pick', 'MAIN']]);

  const events2 = [];
  const stop2 = startSurfacePicker({ doc, win, ignore: () => false, onHover: () => {}, onPick: () => events2.push('pick'), onCancel: () => events2.push('cancel') });
  win.document.body.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  stop2();
  assert.deepEqual(events2, ['cancel']);
});

test('controller adds preset surfaces, customizes them, stores images and blur, persists and removes', async () => {
  const storage = createTestEnv().storage;
  const env = createTestEnv({ storage, html: HTML });
  const app = makeApp(env);
  await app.init();

  const created = app.addSurfacePreset('content');
  assert.ok(created);
  assert.equal(created.selector, 'main[class*="Content_main"]');
  assert.equal(app.getViewState().editingSurfaceId, created.id);
  assert.equal(app.addSurfacePreset('content').id, created.id, 'existing preset just opens the editor');
  assert.equal(app.getViewState().background.surfaces.length, 1);

  // A fresh surface immediately shows the animated Aurora mesh gradient, so the change is obvious.
  let css = env.doc.getElementById('ymc-surfaces')?.textContent ?? '';
  assert.ok(css.includes('background-image:radial-gradient(60% 85% at 12% 18%, rgba(45,212,191,0.55) 0%, rgba(45,212,191,0) 60%)'));
  assert.ok(css.includes('linear-gradient(135deg, #0b1020 0%, #111827 100%)!important;'));
  assert.match(css, /animation:ymc-grad-[a-z0-9]+ 20s ease-in-out infinite alternate!important;/);
  assert.equal(app.getViewState().background.surfaces[0].gradient, 'aurora');
  assert.equal(app.getViewState().background.surfaces[0].animatedGradient, true);

  // Flat colour + tint over the gradient, fit and radius are applied too.
  app.setSurfaceOption(created.id, { name: '  Моя область  ', color: '#112233', strength: 0.6, fit: 'contain', radius: 16 });
  const after = app.getViewState().background.surfaces[0];
  assert.equal(after.name, 'Моя область');
  assert.equal(after.color, '#112233');
  assert.equal(after.strength, 0.6);
  assert.equal(after.fit, 'contain');
  assert.equal(after.radius, 16);
  css = env.doc.getElementById('ymc-surfaces').textContent;
  assert.ok(css.includes('background-image:linear-gradient(rgba(17,34,51,0.6),rgba(17,34,51,0.6)),radial-gradient('));
  assert.ok(css.includes('border-radius:16px!important;'));

  // Image upload replaces the gradient base and keeps the colour as a tint.
  const result = await app.setSurfaceFile(created.id, makeFile(env.win, [1, 2, 3, 4], 'area.png'));
  assert.deepEqual(result, { ok: true });
  assert.equal(app.getViewState().background.surfaces[0].gradient, null);
  const meta = app.getViewState().background.surfaces[0].meta;
  assert.equal(meta.name, 'area.png');
  assert.equal(meta.width, 64);
  assert.equal(meta.height, 32);
  assert.equal((await loadAssetBlob(surfaceAssetKey(created.id))).size, 4);
  const view = app.getViewState();
  assert.equal(view.editingSurface.hasImage, true);
  const originalUrl = view.surfaceViews[0].thumbUrl;
  assert.ok(originalUrl.startsWith('blob:test-'));
  css = env.doc.getElementById('ymc-surfaces').textContent;
  assert.ok(css.includes(`linear-gradient(rgba(17,34,51,0.6),rgba(17,34,51,0.6)),url("${originalUrl}")!important;`));
  assert.ok(css.includes('background-size:100% 100%,contain!important;'));

  // Blur is baked through the canvas factory and stored separately.
  app.setSurfaceOption(created.id, { blur: 8 });
  await waitFor(() => (env.doc.getElementById('ymc-surfaces')?.textContent ?? '').includes('url("blob:test-3")'));
  assert.equal(env.blurCalls.length, 1);
  assert.equal(env.blurCalls[0].blurPx, 8);
  const blurredBlob = await loadAssetBlob(surfaceBlurAssetKey(created.id));
  assert.ok(blurredBlob);
  assert.equal(blurredBlob.type, 'image/webp');
  css = env.doc.getElementById('ymc-surfaces').textContent;
  assert.ok(css.includes('url("blob:test-3")'));
  assert.ok(!css.includes(`url("${originalUrl}")`));

  // Turning blur off returns to the original URL and revokes the blurred one.
  app.setSurfaceOption(created.id, { blur: 0 });
  css = env.doc.getElementById('ymc-surfaces').textContent;
  assert.ok(css.includes(`url("${originalUrl}")`));
  assert.ok(env.revoked.includes('blob:test-3'));

  // Disabling hides the surface rule; enabling restores it.
  app.setSurfaceOption(created.id, { enabled: false });
  assert.equal(env.doc.getElementById('ymc-surfaces'), null);
  app.setSurfaceOption(created.id, { enabled: true });
  assert.ok(env.doc.getElementById('ymc-surfaces').textContent.includes(originalUrl));

  // A brand-new instance restores the surface image and its settings.
  app.setSurfaceOption(created.id, { blur: 8 });
  await waitFor(() => env.blurCalls.length === 2);
  await new Promise((resolve) => setTimeout(resolve, 60));
  app.destroy();
  const env2 = createTestEnv({ storage, html: HTML });
  const app2 = makeApp(env2);
  await app2.init();
  await waitFor(() => Boolean(env2.doc.getElementById('ymc-surfaces')?.textContent.includes('linear-gradient')));
  const view2 = app2.getViewState();
  assert.equal(view2.background.surfaces.length, 1);
  assert.equal(view2.background.surfaces[0].name, 'Моя область');
  assert.equal(view2.surfaceViews[0].hasImage, true);
  const css2 = env2.doc.getElementById('ymc-surfaces').textContent;
  assert.ok(css2.includes('border-radius:16px!important;'));
  assert.ok(css2.includes('url("blob:'));
  const restoredMeta = view2.background.surfaces[0].meta;
  assert.equal(restoredMeta.name, 'area.png');

  // Reset settings keeps the picture visible and restores the default gradient/colour/effects.
  app2.setSurfaceOption(created.id, { blur: 0 });
  app2.setSurfaceOption(created.id, { fit: 'stretch', radius: 40, color: '#ff0000', strength: 0.9, gradient: 'sunset', pattern: 'dots', grain: 0.2 });
  app2.resetSurface(created.id);
  const reset = app2.getViewState().background.surfaces[0];
  assert.deepEqual(
    {
      fit: reset.fit, radius: reset.radius, color: reset.color, strength: reset.strength, blur: reset.blur, name: reset.name,
      gradient: reset.gradient, pattern: reset.pattern, grain: reset.grain,
    },
    {
      fit: 'cover', radius: 0, color: '#2563eb', strength: 0, blur: 0, name: 'Моя область',
      gradient: null, pattern: 'none', grain: 0,
    },
    'a surface with an uploaded picture keeps showing the picture (no gradient)',
  );
  assert.ok(reset.meta, 'reset keeps the uploaded picture');

  // Removing the image leaves a transparent hole (the app background shows through).
  await app2.removeSurfaceImage(created.id);
  assert.equal(app2.getViewState().background.surfaces[0].meta, null);
  assert.equal(await loadAssetBlob(surfaceAssetKey(created.id)), null);
  const holeCss = env2.doc.getElementById('ymc-surfaces').textContent;
  assert.ok(holeCss.includes('background-image:none!important;background-color:transparent!important;'));

  // Without a picture, resetting brings back the default Aurora gradient.
  await app2.setSurfaceFile(created.id, makeFile(env2.win, [5, 6], 'again.png'));
  assert.equal(app2.getViewState().background.surfaces[0].gradient, null);
  await app2.removeSurfaceImage(created.id);
  app2.resetSurface(created.id);
  const gradientSurface = app2.getViewState().background.surfaces[0];
  assert.equal(gradientSurface.gradient, 'aurora');
  assert.equal(gradientSurface.strength, 0);
  assert.ok(env2.doc.getElementById('ymc-surfaces').textContent.includes('radial-gradient(60% 85% at 12% 18%'));
  await app2.removeSurface(created.id);
  assert.equal(app2.getViewState().background.surfaces.length, 0);
  assert.equal(app2.getViewState().editingSurfaceId, null);
  assert.equal(env2.doc.getElementById('ymc-surfaces'), null);
  assert.equal(await loadAssetBlob(surfaceAssetKey(created.id)), null);
  assert.equal(await loadAssetBlob(surfaceBlurAssetKey(created.id)), null);
  app2.destroy();
});

test('surface picker adds a surface for any clicked background and reuses an existing one', async () => {
  const env = createTestEnv({ html: HTML });
  const app = makeApp(env);
  await app.init();
  app.openPanel('background');

  app.startSurfacePick();
  let state = app.getViewState();
  assert.equal(state.picking, true);
  assert.equal(state.panelOpen, false);
  assert.ok(state.pickHint.includes('фону'));

  const inner = env.doc.getElementById('inner');
  inner.dispatchEvent(new env.win.MouseEvent('pointermove', { bubbles: true }));
  inner.dispatchEvent(new env.win.MouseEvent('click', { bubbles: true, cancelable: true }));
  state = app.getViewState();
  assert.equal(state.picking, false);
  assert.equal(state.panelOpen, true);
  assert.equal(state.activeTab, 'background');
  assert.equal(state.background.surfaces.length, 1);
  assert.equal(state.background.surfaces[0].selector, 'body > main:nth-of-type(1)');
  assert.equal(state.background.surfaces[0].name, 'Основная область');
  assert.ok(state.editingSurfaceId);
  const css = env.doc.getElementById('ymc-surfaces').textContent;
  assert.ok(css.includes(':root:root:root body > main:nth-of-type(1){background-image:radial-gradient(60% 85% at 12% 18%'));
  assert.ok(css.includes('background-color:transparent!important;'));

  // Picking the same background again only reopens its editor.
  app.closeSurfaceEditor();
  app.startSurfacePick();
  inner.dispatchEvent(new env.win.MouseEvent('click', { bubbles: true, cancelable: true }));
  state = app.getViewState();
  assert.equal(state.background.surfaces.length, 1);
  assert.equal(state.editingSurfaceId, state.background.surfaces[0].id);

  // Escape while picking a background returns to the background tab without adding anything.
  app.closeSurfaceEditor();
  app.startSurfacePick();
  env.doc.body.dispatchEvent(new env.win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  state = app.getViewState();
  assert.equal(state.picking, false);
  assert.equal(state.panelOpen, true);
  assert.equal(state.activeTab, 'background');
  assert.equal(state.background.surfaces.length, 1);
  app.destroy();
});

test('Background tab shows preset chips, surface editor and uploads / edits / deletes a surface through the UI', async () => {
  const env = createTestEnv({ html: HTML });
  const app = makeApp(env);
  await app.init();
  pressKey(env.win, 'KeyY', { ctrlKey: true, shiftKey: true });
  const root = shadowOf(app);
  root.querySelector('[data-action="tab"][data-tab="background"]').click();

  assert.ok(root.querySelectorAll('[data-action="surface-preset"]').length >= 6);
  assert.ok(root.querySelector('[data-action="surface-pick"]'));
  assert.equal(root.querySelector('[data-surface-entry]'), null, 'no custom surfaces yet');
  assert.equal(root.querySelector('[data-surface-editor]'), null);

  // Add the player-bar preset: the tab switches to a dedicated editor screen at the top.
  root.querySelector('[data-action="surface-preset"][data-preset="player"]').click();
  let editor = root.querySelector('[data-surface-editor]');
  assert.ok(editor, 'editor screen replaces the overview');
  assert.equal(root.querySelector('[data-surface-entry]'), null, 'overview list is hidden while editing');
  const surfaceId = editor.dataset.surfaceId;
  assert.ok(surfaceId);
  assert.equal(editor.querySelector('input[data-surface-name]').value, 'Полоса плеера');
  assert.equal(root.querySelector('[data-content]').scrollTop, 0, 'editor is shown from the top');

  // Upload an image through the editor's file input.
  const input = editor.querySelector('[data-surface-file-input]');
  assert.ok(input);
  Object.defineProperty(input, 'files', { value: [makeFile(env.win, [9, 8, 7], 'bar.png')], configurable: true });
  input.dispatchEvent(new env.win.Event('change', { bubbles: true }));
  await waitFor(() => Boolean(app.getViewState().editingSurface?.hasImage));
  await waitFor(() => Boolean(root.querySelector('[data-surface-preview]')));
  assert.equal(root.querySelector('[data-surface-preview]').getAttribute('src'), app.getViewState().editingSurface.imageUrl);

  // Strength, colour, fit and radius controls drive the surface options.
  const strength = root.querySelector('input[data-surface-range="strength"]');
  strength.value = '0.7';
  strength.dispatchEvent(new env.win.Event('input', { bubbles: true }));
  assert.equal(app.getViewState().background.surfaces[0].strength, 0.7);
  assert.equal(root.querySelector('[data-surface-value="strength"]').textContent, '70%');

  // A quick colour swatch applies immediately and updates the colour picker.
  root.querySelector('[data-action="surface-swatch"][data-color="#16a34a"]').click();
  assert.equal(app.getViewState().background.surfaces[0].color, '#16a34a');
  assert.equal(root.querySelector('input[data-surface-color]').value, '#16a34a');

  const hex = root.querySelector('input[data-surface-color-hex]');
  hex.value = '#336699';
  hex.dispatchEvent(new env.win.Event('change', { bubbles: true }));
  assert.equal(app.getViewState().background.surfaces[0].color, '#336699');
  assert.equal(root.querySelector('input[data-surface-color]').value, '#336699');

  root.querySelector('[data-action="surface-fit"][data-fit="contain"]').click();
  assert.equal(app.getViewState().background.surfaces[0].fit, 'contain');

  const radius = root.querySelector('input[data-surface-range="radius"]');
  radius.value = '18';
  radius.dispatchEvent(new env.win.Event('input', { bubbles: true }));
  assert.equal(app.getViewState().background.surfaces[0].radius, 18);

  const name = root.querySelector('input[data-surface-name]');
  name.value = 'Плеер';
  name.dispatchEvent(new env.win.Event('change', { bubbles: true }));
  assert.equal(app.getViewState().background.surfaces[0].name, 'Плеер');
  let css = env.doc.getElementById('ymc-surfaces').textContent;
  assert.ok(css.includes('section[class*="PlayerBarDesktopWithBackgroundProgressBar_root"]'));
  assert.ok(css.includes('background-size:100% 100%,contain!important;'));
  assert.ok(css.includes('border-radius:18px!important;'));
  assert.ok(css.includes('rgba(51,102,153,0.7)'));

  // Toggle the surface off and on from the editor.
  const enabled = root.querySelector('input[data-surface-enabled]');
  assert.ok(enabled.checked);
  enabled.checked = false;
  enabled.dispatchEvent(new env.win.Event('change', { bubbles: true }));
  assert.equal(app.getViewState().background.surfaces[0].enabled, false);
  assert.equal(env.doc.getElementById('ymc-surfaces'), null);
  root.querySelector('input[data-surface-enabled]').checked = true;
  root.querySelector('input[data-surface-enabled]').dispatchEvent(new env.win.Event('change', { bubbles: true }));
  assert.equal(app.getViewState().background.surfaces[0].enabled, true);
  assert.ok(env.doc.getElementById('ymc-surfaces'));

  // Back to the overview: the saved surface card is shown with a thumbnail and opens the editor again.
  root.querySelector('[data-action="surface-editor-close"]').click();
  assert.equal(root.querySelector('[data-surface-editor]'), null);
  const entry = root.querySelector('[data-surface-entry]');
  assert.ok(entry);
  assert.ok(entry.querySelector('[data-surface-label]').textContent.includes('Плеер'));
  assert.ok(entry.querySelector('.surface-thumb').getAttribute('src').startsWith('blob:'));
  entry.click();
  editor = root.querySelector('[data-surface-editor]');
  assert.ok(editor);
  // Delete the surface from the editor: overview is empty again.
  editor.querySelector('[data-action="surface-delete"]').click();
  await waitFor(() => root.querySelector('[data-surface-editor]') === null);
  assert.equal(root.querySelectorAll('[data-surface-entry]').length, 0);
  assert.ok(root.querySelector('[data-surfaces-section]'));
  assert.equal(app.getViewState().background.surfaces.length, 0);
  assert.equal(env.doc.getElementById('ymc-surfaces'), null);
  assert.equal(await loadAssetBlob(surfaceAssetKey(surfaceId)), null);
  app.destroy();
});

test('surface UI pick button starts the background picker', async () => {
  const env = createTestEnv({ html: HTML });
  const app = makeApp(env);
  await app.init();
  pressKey(env.win, 'KeyY', { ctrlKey: true, shiftKey: true });
  const root = shadowOf(app);
  root.querySelector('[data-action="tab"][data-tab="background"]').click();
  root.querySelector('[data-action="surface-pick"]').click();
  assert.equal(app.getViewState().picking, true);
  const hint = shadowOf(app).querySelector('[data-pick-hint]');
  assert.ok(hint.textContent.includes('Кликни по любой панели или фону'));
  app.cancelPicking();
  assert.equal(app.getViewState().picking, false);
  assert.equal(app.getViewState().activeTab, 'background');
  app.destroy();
});

test('moving an element: pick, arrows, nudge, preview, commit, persistence and reset/delete', async () => {
  const MOVE_HTML = '<div id="app"><button id="play" aria-label="Плеер">Play</button><span id="badge" aria-label="Бейдж">new</span></div>';
  const storage = createTestEnv().storage;
  const env = createTestEnv({ storage, html: MOVE_HTML });
  const app = makeApp(env);
  await app.init();
  pressKey(env.win, 'KeyY', { ctrlKey: true, shiftKey: true });
  let root = shadowOf(app);
  root.querySelector('[data-action="tab"][data-tab="buttons"]').click();
  assert.equal(root.querySelector('[data-tab="buttons"]').textContent.includes('Элементы'), true);
  assert.ok(root.querySelector('[data-action="pick-start"]'), 'hide mode is active by default');
  assert.equal(root.querySelector('[data-action="move-pick"]'), null);

  // Switch to "Двигать" and start picking from the tab button.
  root.querySelector('[data-action="elements-mode"][data-mode="move"]').click();
  assert.equal(app.getViewState().elementsMode, 'move');
  root = shadowOf(app);
  root.querySelector('[data-action="move-pick"]').click();
  assert.equal(app.getViewState().picking, true);
  assert.equal(app.getViewState().panelOpen, false);
  root = shadowOf(app);
  assert.ok(root.querySelector('[data-pick-hint]').textContent.includes('Кликни по элементу'));
  assert.equal(root.querySelector('[data-move-bar]'), null);

  // Click the play button: move session starts with a live preview and toolbar.
  env.doc.getElementById('play').dispatchEvent(new env.win.MouseEvent('click', { bubbles: true, cancelable: true }));
  let state = app.getViewState();
  assert.equal(state.moving.phase, 'drag');
  assert.equal(state.moving.label, 'Плеер');
  assert.equal(state.moving.selector, '#play');
  root = shadowOf(app);
  assert.ok(root.querySelector('[data-move-bar]'));
  assert.ok(root.querySelector('[data-move-readout]').textContent.includes('0, 0'));
  assert.ok(env.doc.getElementById('ymc-move-preview').textContent.includes(':root:root:root #play{translate:0px 0px!important;}'));

  // Arrow keys nudge by 1 px, Shift + arrows by 10 px, and the toolbar readout updates.
  pressKey(env.win, 'ArrowRight');
  pressKey(env.win, 'ArrowRight');
  pressKey(env.win, 'ArrowDown', { shiftKey: true });
  state = app.getViewState();
  assert.deepEqual([state.moving.dx, state.moving.dy], [2, 10]);
  assert.equal(root.querySelector('[data-move-readout]').textContent, '2, 10');
  assert.ok(env.doc.getElementById('ymc-move-preview').textContent.includes('translate:2px 10px!important;'));

  // Enter commits: persistent rule, saved settings, toolbar and preview removed, panel reopened.
  root.querySelector('[data-action="move-commit"]').dispatchEvent(new env.win.MouseEvent('click', { bubbles: true }));
  state = app.getViewState();
  assert.equal(state.moving, null);
  assert.equal(state.picking, false);
  assert.equal(state.panelOpen, true);
  assert.equal(state.activeTab, 'buttons');
  assert.equal(state.moveEntries.length, 1);
  assert.deepEqual({ label: state.moveEntries[0].label, selector: state.moveEntries[0].selector, dx: state.moveEntries[0].dx, dy: state.moveEntries[0].dy }, { label: 'Плеер', selector: '#play', dx: 2, dy: 10 });
  assert.equal(env.doc.getElementById('ymc-move-preview'), null);
  assert.ok(env.doc.getElementById('ymc-move').textContent.includes(':root:root:root #play{translate:2px 10px!important;}'));
  root = shadowOf(app);
  assert.equal(root.querySelector('[data-move-bar]'), null);
  assert.ok(root.querySelector('[data-move-entry] [data-move-coords]').textContent.includes('2, 10'));
  const moveId = state.moveEntries[0].id;

  // A new instance restores the moved element from storage.
  app.destroy();
  const env2 = createTestEnv({ storage, html: MOVE_HTML });
  const app2 = makeApp(env2);
  await app2.init();
  const restored = env2.doc.getElementById('ymc-move');
  assert.ok(restored);
  assert.ok(restored.textContent.includes(':root:root:root #play{translate:2px 10px!important;}'));

  // Drag with the mouse from the saved offset; the click after a drag is suppressed.
  app2.openPanel('buttons');
  assert.equal(app2.startMovePick(moveId), true);
  let clickSeen = 0;
  const onClick = () => { clickSeen += 1; };
  env2.doc.getElementById('play').addEventListener('click', onClick);
  const play = env2.doc.getElementById('play');
  play.dispatchEvent(new env2.win.MouseEvent('pointerdown', { bubbles: true, cancelable: true, clientX: 100, clientY: 100 }));
  play.dispatchEvent(new env2.win.MouseEvent('pointermove', { bubbles: true, cancelable: true, clientX: 120, clientY: 90 }));
  play.dispatchEvent(new env2.win.MouseEvent('pointerup', { bubbles: true, cancelable: true, clientX: 120, clientY: 90 }));
  // pointerup was dispatched on the element; the click that normally follows is suppressed.
  play.dispatchEvent(new env2.win.MouseEvent('click', { bubbles: true, cancelable: true }));
  let moving = app2.getViewState().moving;
  assert.deepEqual([moving.dx, moving.dy], [22, 0]);
  assert.equal(clickSeen, 0, 'click after dragging the element must not reach the app');
  assert.ok(env2.doc.getElementById('ymc-move-preview').textContent.includes('translate:22px 0px!important;'));

  // Escape cancels: saved entry stays at the committed position and no preview rule remains.
  pressKey(env2.win, 'Escape');
  assert.equal(app2.getViewState().moving, null);
  assert.equal(app2.getViewState().picking, false);
  assert.equal(app2.getViewState().panelOpen, true);
  assert.equal(env2.doc.getElementById('ymc-move-preview'), null);
  assert.equal(app2.getViewState().moveEntries[0].dx, 2);
  assert.equal(app2.getViewState().moveEntries[0].dy, 10);
  assert.ok(env2.doc.getElementById('ymc-move').textContent.includes('translate:2px 10px!important;'));
  root = shadowOf(app2);

  // Toolbar Reset button during a session zeroes the preview; cancelling keeps the saved value.
  app2.startMovePick(moveId);
  root = shadowOf(app2);
  root.querySelector('[data-action="move-zero"]').dispatchEvent(new env2.win.MouseEvent('click', { bubbles: true }));
  moving = app2.getViewState().moving;
  assert.deepEqual([moving.dx, moving.dy], [0, 0]);
  root.querySelector('[data-action="move-cancel"]').dispatchEvent(new env2.win.MouseEvent('click', { bubbles: true }));
  assert.equal(app2.getViewState().moveEntries[0].dx, 2);

  // List controls: reset then delete.
  root = shadowOf(app2);
  root.querySelector('[data-action="move-reset"]').click();
  assert.deepEqual([app2.getViewState().moveEntries[0].dx, app2.getViewState().moveEntries[0].dy], [0, 0]);
  assert.equal(env2.doc.getElementById('ymc-move'), null);
  root.querySelector('[data-action="move-delete"]').click();
  assert.equal(app2.getViewState().moveEntries.length, 0);
  assert.equal(root.querySelectorAll('[data-move-entry]').length, 0);
  app2.destroy();
});

test('moving: Escape during picking, missing element error, and pick of a second element', async () => {
  const env = createTestEnv({ html: `<!doctype html><html><body><div id="app"><button id="play" aria-label="Плеер">Play</button><span id="badge" aria-label="Бейдж">new</span></div></body></html>` });
  const app = makeApp(env);
  await app.init();
  app.openPanel('buttons');

  // Escape during picking returns to the panel without changes.
  app.startMovePick();
  assert.equal(app.getViewState().picking, true);
  assert.ok(shadowOf(app).querySelector('[data-pick-hint]').textContent.includes('Кликни по элементу'));
  env.doc.getElementById('play').dispatchEvent(new env.win.MouseEvent('pointermove', { bubbles: true }));
  pressKey(env.win, 'Escape');
  let state = app.getViewState();
  assert.equal(state.picking, false);
  assert.equal(state.panelOpen, true);
  assert.equal(state.activeTab, 'buttons');
  assert.equal(state.moveEntries.length, 0);

  // Pick the badge and move it left; Enter commits.
  app.startMovePick();
  env.doc.getElementById('badge').dispatchEvent(new env.win.MouseEvent('click', { bubbles: true, cancelable: true }));
  pressKey(env.win, 'ArrowLeft');
  pressKey(env.win, 'ArrowUp');
  pressKey(env.win, 'Enter');
  state = app.getViewState();
  assert.equal(state.moveEntries.length, 1);
  assert.equal(state.moveEntries[0].selector, '#badge');
  assert.deepEqual([state.moveEntries[0].dx, state.moveEntries[0].dy], [-1, -1]);
  assert.ok(env.doc.getElementById('ymc-move').textContent.includes('#badge{translate:-1px -1px!important;}'));

  // Editing a saved entry whose element is absent on this screen reports an error.
  env.doc.getElementById('badge').remove();
  const ok = app.startMovePick(state.moveEntries[0].id);
  assert.equal(ok, false);
  assert.equal(app.getViewState().moving, null);
  assert.ok(shadowOf(app).querySelector('[data-notice]').textContent.includes('не найден'));
  app.destroy();
});

test('resetAll removes custom surfaces, their stored images and all moved elements', async () => {
  const storage = createTestEnv().storage;
  const env = createTestEnv({ storage, html: HTML });
  const app = makeApp(env);
  await app.init();
  const created = app.addSurfacePreset('content');
  await app.setSurfaceFile(created.id, makeFile(env.win, [1, 2, 3], 'area.png'));
  app.setSurfaceOption(created.id, { blur: 6 });
  await waitFor(() => Boolean(env.doc.getElementById('ymc-surfaces')?.textContent.includes('url("blob:')));
  await new Promise((resolve) => setTimeout(resolve, 30));
  app.startMovePick();
  env.doc.getElementById('play').dispatchEvent(new env.win.MouseEvent('click', { bubbles: true, cancelable: true }));
  pressKey(env.win, 'ArrowRight');
  pressKey(env.win, 'Enter');
  assert.equal(app.getViewState().moveEntries.length, 1);
  assert.ok(env.doc.getElementById('ymc-move'));
  assert.ok(env.doc.getElementById('ymc-surfaces'));

  // Start another session so resetAll also has to clean up an in-progress move.
  app.startMovePick();
  env.doc.getElementById('play').dispatchEvent(new env.win.MouseEvent('click', { bubbles: true, cancelable: true }));
  assert.ok(env.doc.getElementById('ymc-move-preview'));

  await app.resetAll();
  const state = app.getViewState();
  assert.equal(state.background.surfaces.length, 0);
  assert.equal(state.moveEntries.length, 0);
  assert.equal(state.editingSurfaceId, null);
  assert.equal(state.moving, null);
  assert.equal(state.picking, false);
  assert.equal(env.doc.getElementById('ymc-surfaces'), null);
  assert.equal(env.doc.getElementById('ymc-move'), null);
  assert.equal(env.doc.getElementById('ymc-move-preview'), null);
  assert.equal(await loadAssetBlob(surfaceAssetKey(created.id)), null);
  assert.equal(await loadAssetBlob(surfaceBlurAssetKey(created.id)), null);
  await cleanSurfaceAssets([created.id]);
  app.destroy();
});
