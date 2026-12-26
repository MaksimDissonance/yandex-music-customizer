import test from 'node:test';
import assert from 'node:assert/strict';
import { Customizer } from '../../src/plugin/app.js';
import { createTestEnv, pressKey as key, shadowOf as shadow } from '../helpers/env.js';

test('init mounts the shadow UI with trigger and closed panel', async () => {
  const env = createTestEnv();
  const app = new Customizer(env.deps);
  const orig = app.openPanel.bind(app);
  let openCalls = 0;
  app.openPanel = (...args) => { openCalls += 1; return orig(...args); };
  await app.init();

  const host = env.doc.querySelector('ymc-customizer');
  assert.ok(host, 'host element exists');
  assert.ok(host.shadowRoot, 'open shadow root');
  assert.equal(openCalls, 0, 'init must not rerender through openPanel');
  assert.ok(shadow(app).querySelector('[data-trigger]'));
  assert.ok(shadow(app).querySelector('[data-panel]'));
  assert.equal(app.getViewState().panelOpen, false);
  assert.equal(app.getViewState().theme.mode, 'original');
  assert.equal(env.doc.getElementById('ymc-theme'), null);
});

test('trigger and panel header use the Dissonance D mark instead of a sparkle icon', async () => {
  const env = createTestEnv();
  const app = new Customizer(env.deps);
  await app.init();
  const root = shadow(app);

  const trigger = root.querySelector('[data-trigger]');
  assert.ok(trigger);
  assert.equal(trigger.querySelector('.trigger-letter').textContent.trim(), 'D');
  assert.equal(trigger.querySelector('svg'), null, 'the trigger is a letter mark, not the old sparkle icon');

  assert.equal(root.querySelector('.brand-mark').textContent.trim(), 'D');
  assert.equal(root.querySelector('.brand-mark svg'), null);
  assert.match(root.querySelector('.brand-title').textContent, /Dissonance/);
  assert.ok(root.querySelector('.brand-dot'), 'brand keeps the accent dot like Соберёмся.');
});

test('Ctrl+Shift+Y toggles the panel, Escape and close button close it', async () => {
  const env = createTestEnv();
  const app = new Customizer(env.deps);
  await app.init();

  const ev1 = key(env.win, 'KeyY', { ctrlKey: true, shiftKey: true });
  assert.equal(ev1.defaultPrevented, true);
  assert.equal(app.getViewState().panelOpen, true);
  assert.ok(shadow(app).querySelector('.drawer.is-open'));

  key(env.win, 'KeyY', { ctrlKey: true, shiftKey: true });
  assert.equal(app.getViewState().panelOpen, false);

  key(env.win, 'KeyY', { ctrlKey: true, shiftKey: true });
  key(env.win, 'Escape', { key: 'Escape' });
  assert.equal(app.getViewState().panelOpen, false);

  key(env.win, 'KeyY', { ctrlKey: true, shiftKey: true });
  shadow(app).querySelector('[data-action="close"]').click();
  assert.equal(app.getViewState().panelOpen, false);
});

test('preset card applies theme CSS and theme-original removes it', async () => {
  const env = createTestEnv();
  const app = new Customizer(env.deps);
  await app.init();
  key(env.win, 'KeyY', { ctrlKey: true, shiftKey: true });

  shadow(app).querySelector('[data-action="preset"][data-preset="midnight"]').click();
  assert.equal(app.getViewState().theme.mode, 'preset');
  assert.equal(app.getViewState().theme.presetId, 'midnight');
  const style = env.doc.getElementById('ymc-theme');
  assert.ok(style.textContent.includes('#0a0f1f'));
  assert.ok(style.textContent.includes('--ym-controls-color-primary-default-enabled:#7aa2ff!important'));

  shadow(app).querySelector('[data-action="theme-original"]').click();
  assert.equal(app.getViewState().theme.mode, 'original');
  assert.equal(env.doc.getElementById('ymc-theme'), null);
});

test('color inputs switch to custom mode, validate hex and revert invalid input', async () => {
  const env = createTestEnv();
  const app = new Customizer(env.deps);
  await app.init();
  key(env.win, 'KeyY', { ctrlKey: true, shiftKey: true });

  const colorInput = shadow(app).querySelector('input[data-color="accent"]');
  colorInput.value = '#00ff88';
  colorInput.dispatchEvent(new env.win.Event('input', { bubbles: true }));
  assert.equal(app.getViewState().theme.mode, 'custom');
  assert.equal(app.getViewState().colors.accent, '#00ff88');
  assert.ok(env.doc.getElementById('ymc-theme').textContent.includes('#00ff88'));
  assert.equal(shadow(app).querySelector('input[data-hex="accent"]').value, '#00ff88');

  const hexInput = shadow(app).querySelector('input[data-hex="accent"]');
  hexInput.value = '#12zzzz';
  hexInput.dispatchEvent(new env.win.Event('change', { bubbles: true }));
  assert.equal(app.getViewState().colors.accent, '#00ff88');
  assert.equal(shadow(app).querySelector('input[data-hex="accent"]').value, '#00ff88');
  assert.ok(env.doc.getElementById('ymc-theme').textContent.includes('#00ff88'));

  const hexInput2 = shadow(app).querySelector('input[data-hex="accent"]');
  hexInput2.value = '#123456';
  hexInput2.dispatchEvent(new env.win.Event('change', { bubbles: true }));
  assert.equal(app.getViewState().colors.accent, '#123456');
  assert.ok(env.doc.getElementById('ymc-theme').textContent.includes('#123456'));
  assert.equal(shadow(app).querySelector('input[data-color="accent"]').value, '#123456');
});

test('pointer and keyboard events inside the panel do not reach app-level document/window listeners', async () => {
  const env = createTestEnv();
  const app = new Customizer(env.deps);
  await app.init();
  key(env.win, 'KeyY', { ctrlKey: true, shiftKey: true });
  const root = shadow(app);
  const seen = [];
  const types = ['click', 'dblclick', 'contextmenu', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'wheel', 'keydown', 'keyup', 'keypress', 'input', 'change'];
  for (const type of types) {
    env.doc.addEventListener(type, (event) => seen.push(`doc:${type}:${event.target?.tagName}`), false);
    env.win.addEventListener(type, (event) => seen.push(`win:${type}:${event.target?.tagName}`), false);
  }
  const mouse = (type) => new env.win.MouseEvent(type, { bubbles: true, composed: true, cancelable: true });
  const keyboard = (type, init) => new env.win.KeyboardEvent(type, { bubbles: true, composed: true, cancelable: true, ...init });

  root.querySelector('[data-action="preset"][data-preset="graphite"]').dispatchEvent(mouse('pointerdown'));
  root.querySelector('[data-action="preset"][data-preset="graphite"]').dispatchEvent(mouse('mousedown'));
  root.querySelector('[data-action="preset"][data-preset="graphite"]').dispatchEvent(mouse('click'));

  const color = root.querySelector('input[data-color="accent"]');
  color.dispatchEvent(mouse('pointerdown'));
  color.dispatchEvent(mouse('mousedown'));
  color.dispatchEvent(mouse('dblclick'));
  color.dispatchEvent(mouse('contextmenu'));
  color.dispatchEvent(mouse('wheel'));

  const hex = root.querySelector('input[data-hex="accent"]');
  hex.dispatchEvent(keyboard('keydown', { key: ' ', code: 'Space' }));
  hex.dispatchEvent(keyboard('keyup', { key: ' ', code: 'Space' }));
  hex.dispatchEvent(keyboard('keypress', { key: '1', code: 'Digit1' }));
  hex.value = '#112233';
  hex.dispatchEvent(new env.win.Event('input', { bubbles: true, composed: true }));
  hex.dispatchEvent(new env.win.Event('change', { bubbles: true, composed: true }));
  hex.dispatchEvent(mouse('click'));

  assert.equal(app.getViewState().theme.mode, 'custom', 'panel handlers still work');
  assert.deepEqual(seen, [], 'no panel event may bubble out to document or window');
});

test('view tab changes the customizer theme, design, shape, density and accent independently and persists', async () => {
  const env = createTestEnv();
  const app = new Customizer(env.deps);
  await app.init();
  key(env.win, 'KeyY', { ctrlKey: true, shiftKey: true });
  const root = shadow(app);
  const host = env.doc.querySelector('ymc-customizer');

  root.querySelector('[data-action="tab"][data-tab="view"]').click();
  assert.equal(app.getViewState().activeTab, 'view');
  assert.equal(root.querySelectorAll('[data-action="ui-theme"]').length, 7);
  assert.ok(root.querySelector('[data-action="ui-theme"][data-ui-theme="auto"]'));

  root.querySelector('[data-action="ui-theme"][data-ui-theme="tinder-red"]').click();
  assert.equal(app.getViewState().ui.theme, 'tinder-red');
  assert.equal(host.style.getPropertyValue('--u-accent'), '#e0243a');
  assert.equal(host.style.getPropertyValue('--u-bg'), '#fafafa');
  assert.equal(app.getViewState().theme.mode, 'original', 'panel appearance must not change the Yandex Music theme');

  root.querySelector('[data-action="ui-design"][data-ui-design="glass"]').click();
  assert.equal(app.getViewState().ui.design, 'glass');
  assert.match(host.style.getPropertyValue('--u-backdrop'), /blur/);
  assert.ok(host.style.getPropertyValue('--u-surface').startsWith('rgba('));

  root.querySelector('[data-action="ui-design"][data-ui-design="minimal"]').click();
  assert.equal(app.getViewState().ui.design, 'minimal');
  assert.equal(host.style.getPropertyValue('--u-shadow-card'), 'none');
  assert.equal(host.style.getPropertyValue('--u-glow-opacity'), '0');

  root.querySelector('[data-action="ui-shape"][data-ui-shape="sharp"]').click();
  assert.equal(app.getViewState().ui.shape, 'sharp');
  assert.equal(host.style.getPropertyValue('--u-radius-card'), '14px');

  root.querySelector('[data-action="ui-density"][data-ui-density="compact"]').click();
  assert.equal(app.getViewState().ui.density, 'compact');
  assert.equal(host.style.getPropertyValue('--u-px'), '14px');

  const accent = root.querySelector('input[data-ui-accent]');
  accent.value = '#00ff88';
  accent.dispatchEvent(new env.win.Event('input', { bubbles: true }));
  assert.equal(app.getViewState().ui.accent, '#00ff88');
  assert.equal(host.style.getPropertyValue('--u-accent'), '#00ff88');
  assert.equal(root.querySelector('input[data-ui-accent-hex]').value, '#00ff88');

  const hex = root.querySelector('input[data-ui-accent-hex]');
  hex.value = '#zzzzzz';
  hex.dispatchEvent(new env.win.Event('change', { bubbles: true }));
  assert.equal(app.getViewState().ui.accent, '#00ff88');
  assert.equal(root.querySelector('input[data-ui-accent-hex]').value, '#00ff88');

  // Persistence and independence from the Yandex Music theme on a fresh instance.
  const app2 = new Customizer(env.deps);
  await app2.init();
  assert.deepEqual(app2.getViewState().ui, {
    showTrigger: true,
    theme: 'tinder-red',
    design: 'minimal',
    shape: 'sharp',
    density: 'compact',
    accent: '#00ff88',
  });
  assert.equal(app2.getViewState().theme.mode, 'original');
  const host2 = env.doc.querySelector('ymc-customizer');
  assert.equal(host2.style.getPropertyValue('--u-accent'), '#00ff88');
  assert.equal(host2.style.getPropertyValue('--u-radius-card'), '14px');
  assert.equal(host2.style.getPropertyValue('--u-px'), '14px');

  // Reset only the accent -> returns to the palette accent.
  app2.openPanel('view');
  shadow(app2).querySelector('[data-action="ui-accent-reset"]').click();
  assert.equal(app2.getViewState().ui.accent, null);
  assert.equal(host2.style.getPropertyValue('--u-accent'), '#e0243a');
  assert.equal(shadow(app2).querySelector('[data-action="ui-accent-reset"]'), null);

  // Reset all -> clean-blue/cards/soft/comfort and no accent override.
  await app2.resetAll();
  assert.deepEqual(app2.getViewState().ui, {
    showTrigger: true,
    theme: 'clean-blue',
    design: 'cards',
    shape: 'soft',
    density: 'comfort',
    accent: null,
  });
  assert.equal(host2.style.getPropertyValue('--u-accent'), '#2563eb');
  assert.equal(host2.style.getPropertyValue('--u-radius-card'), '24px');
  assert.equal(host2.style.getPropertyValue('--u-px'), '18px');
  assert.equal(host2.style.getPropertyValue('--u-bg'), '#f7f8fa');
  assert.equal(host2.style.getPropertyValue('--u-backdrop'), 'none');
});

test('auto panel theme follows the selected Yandex Music theme and updates live', async () => {
  const env = createTestEnv();
  const app = new Customizer(env.deps);
  await app.init();
  const host = env.doc.querySelector('ymc-customizer');
  assert.equal(app.setUiOption('theme', 'auto'), true);
  app.selectPreset('wine');
  assert.equal(host.style.getPropertyValue('--u-bg'), '#170a0d');
  assert.equal(host.style.getPropertyValue('--u-surface'), '#271116');
  assert.equal(host.style.getPropertyValue('--u-accent'), '#ff6b7a');
  assert.equal(host.style.getPropertyValue('--u-ink'), '#fbeaec');

  app.setCustomColor('accent', '#00ff88');
  assert.equal(host.style.getPropertyValue('--u-accent'), '#00ff88', 'live app accent change is mirrored without re-render');
  assert.equal(host.style.getPropertyValue('--u-bg'), '#170a0d');

  app.selectOriginalTheme();
  assert.equal(host.style.getPropertyValue('--u-bg'), '#0b0b0d');
  assert.equal(host.style.getPropertyValue('--u-accent'), '#ffdd2d');
  assert.equal(host.style.getPropertyValue('--u-ink'), '#f4f4f5');
  assert.equal(app.setUiOption('theme', 'neon'), false);
});

test('theme persists in storage and is restored on the next init', async () => {
  const env = createTestEnv();
  const app = new Customizer(env.deps);
  await app.init();
  app.selectPreset('emerald');
  app.setCustomColor('text', '#fefefe');
  assert.ok(env.doc.getElementById('ymc-theme').textContent.includes('#fefefe'));

  const app2 = new Customizer(env.deps);
  await app2.init();
  assert.equal(app2.getViewState().theme.mode, 'custom');
  assert.equal(app2.getViewState().colors.text, '#fefefe');
  assert.equal(app2.getViewState().colors.accent, '#3ddc97');
  assert.ok(env.doc.getElementById('ymc-theme').textContent.includes('#3ddc97'));
  assert.equal(env.doc.querySelectorAll('ymc-customizer').length, 1, 'second host replaces the old one');
});
