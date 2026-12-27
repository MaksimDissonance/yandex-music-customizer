import test from 'node:test';
import assert from 'node:assert/strict';
import { Customizer } from '../../src/plugin/app.js';
import { SETTINGS_KEY } from '../../src/plugin/settings.js';
import {
  LAUNCHER_ATTR,
  LAUNCHER_CSS,
  LAUNCHER_STYLE_ID,
  createSidebarLauncher,
  findLauncherAnchor,
} from '../../src/plugin/launcher.js';
import { createTestEnv, pressKey, shadowOf } from '../helpers/env.js';
import { SHADOW_CSS } from '../../src/plugin/ui-styles.js';

function navLink(text, { href = '/search', active = false } = {}) {
  return `<li class="_root_s3d3j_6"><a class="_root_nm0wu_2 _item_s3d3j_83 _item_direction_vertical_s3d3j_114" role="link" href="${href}"><div class="_iconContainer_s3d3j_144"><svg></svg></div><div class="_textContainer_s3d3j_153"><span>${text}</span></div></a></li>`;
}

function pinItem(title, href = '/playlists?playlistUuid=1') {
  return `<div class="HorizontalCardContainer_root__YoAAP Pin_root__UyplT PinItem_root__WSoCn" role="listitem" data-test-id="PIN_ITEM"><a class="Pin_link__nz6I7" href="${href}"><div class="Pin_meta__MzX_7"><span data-test-id="PIN_TITLE">${title}</span><span data-test-id="PIN_SUBTITLE">Плейлист</span></div></a></div>`;
}

function sidebarHtml({ pins = [], withCollection = true, withNavIcons = true } = {}) {
  const nav = withNavIcons
    ? navLink('Поиск') + navLink('Моя волна', { href: '/' }) + (withCollection ? navLink('Коллекция', { href: '/collection' }) : '')
    : (withCollection ? `<li class="plain-nav"><a href="/collection">Коллекция</a></li>` : '');
  const list = pins.length ? `<div role="list" class="PinsList_content__9RG7s">${pins.join('')}</div>` : '';
  return `<aside class="Navbar_root__chF4R">${withNavIcons ? `<ul>${nav}</ul>` : `<ul>${nav}</ul>`}${list}</aside>`;
}

test('findLauncherAnchor puts the launcher after «Коллекция» in the main nav list (above Классика)', () => {
  const env = createTestEnv({ html: sidebarHtml({ pins: [pinItem('Другое'), pinItem('Классика', '/playlists?playlistUuid=42')] }) });
  const anchor = findLauncherAnchor(env.doc);
  assert.ok(anchor);
  assert.equal(anchor.container.tagName, 'UL', 'same list as Поиск / Моя волна / Коллекция');
  assert.equal(anchor.before, null, 'appended right after the last nav item (Коллекция)');
  const launcher = createSidebarLauncher({ doc: env.doc });
  assert.equal(launcher.element.tagName, 'LI');
  assert.equal(launcher.element.parentElement, anchor.container);
  assert.match(launcher.element.previousElementSibling.textContent, /Коллекция/);
  assert.equal(findLauncherAnchor(env.doc).before, null, 'our own launcher is never taken as the anchor');
  assert.equal(findLauncherAnchor(env.doc).container, anchor.container);
  const classicPin = [...env.doc.querySelectorAll('[data-test-id="PIN_ITEM"]')].find((p) => /Классика/.test(p.textContent));
  assert.ok(launcher.element.compareDocumentPosition(classicPin) & env.win.Node.DOCUMENT_POSITION_FOLLOWING, 'launcher comes before Классика in the sidebar');
  launcher.destroy();
});

test('findLauncherAnchor keeps the real next sibling when our launcher sits after «Коллекция»', () => {
  const env = createTestEnv({ html: sidebarHtml({ pins: [pinItem('Классика')] }) });
  const collectionLi = [...env.doc.querySelectorAll('aside li')].find((li) => /Коллекция/.test(li.textContent));
  const extra = env.doc.createElement('li');
  extra.textContent = 'Дополнительный пункт';
  collectionLi.after(extra);
  const launcher = createSidebarLauncher({ doc: env.doc });
  assert.equal(launcher.element.nextElementSibling, extra);
  const again = findLauncherAnchor(env.doc);
  assert.equal(again.before, extra, 'anchor is the next real nav item, not the launcher itself');
  launcher.destroy();
  assert.equal(env.doc.querySelector(`[${LAUNCHER_ATTR}]`), null);
});

test('findLauncherAnchor falls back to the pinned list (above Классика / first pin), then null', () => {
  const pinsOnly = `<aside class="Navbar_root__chF4R"><div role="list" class="PinsList_content__9RG7s">${pinItem('Рок')}${pinItem('Классика')}${pinItem('Джаз')}</div></aside>`;
  const env = createTestEnv({ html: pinsOnly });
  const anchor = findLauncherAnchor(env.doc);
  assert.equal(anchor.container.getAttribute('role'), 'list');
  assert.match(anchor.before.textContent, /Классика/);
  const launcher = createSidebarLauncher({ doc: env.doc });
  assert.equal(launcher.element.nextElementSibling, anchor.before);
  assert.equal(launcher.element.parentElement, anchor.container);
  launcher.destroy();

  const noClassic = createTestEnv({ html: `<aside class="Navbar_root__chF4R"><div role="list" class="PinsList_content__9RG7s">${pinItem('Рок')}${pinItem('Джаз')}</div></aside>` });
  const firstPin = findLauncherAnchor(noClassic.doc);
  assert.match(firstPin.before.textContent, /Рок/, 'no Классика: launcher opens the pinned section');

  const noSidebar = createTestEnv({ html: '<div id="app"></div>' });
  assert.equal(findLauncherAnchor(noSidebar.doc), null);
});

test('init mounts a nav-style "Dissonance" button after «Коллекция» with the same size as nav items and it toggles the panel', async () => {
  const env = createTestEnv({ html: sidebarHtml({ pins: [pinItem('Классика', '/playlists?playlistUuid=42')] }) });
  const app = new Customizer({ ...env.deps, readTrack: () => null, fetchImpl: null, trackPollMs: 0 });
  await app.init();

  const launcher = env.doc.querySelector(`[${LAUNCHER_ATTR}]`);
  assert.ok(launcher, 'launcher is mounted in the sidebar');
  const collectionLi = [...env.doc.querySelectorAll('aside li')].find((li) => /Коллекция/.test(li.textContent));
  assert.equal(launcher.tagName, 'LI');
  assert.equal(launcher.parentElement, collectionLi.parentElement, 'inside the main nav list, no extra margins/gaps');
  assert.equal(launcher.previousElementSibling, collectionLi, 'right after Коллекция, in the same 4 px flex-gap flow');
  const classicPin = env.doc.querySelector('[data-test-id="PIN_ITEM"]');
  assert.ok(launcher.compareDocumentPosition(classicPin) & env.win.Node.DOCUMENT_POSITION_FOLLOWING, 'sits above Классика in the sidebar');
  assert.equal(launcher.getAttribute('role'), 'listitem');
  assert.ok(launcher.classList.contains('is-nav'), 'main-nav placement class');
  assert.match(LAUNCHER_CSS, /height:48px/, 'same height as the app nav items');
  assert.match(LAUNCHER_CSS, /padding:12px 24px 12px 12px/, 'same padding/box as the app nav items');
  assert.match(LAUNCHER_CSS, /\[data-ymc-launcher\]\.is-nav\{margin-top:12px;margin-bottom:-8px;\}/, 'centered between «Коллекция» and «Классика» (16 px above and 16 px below)');

  const button = launcher.querySelector('.ymc-launcher-btn');
  assert.ok(button);
  assert.equal(button.tagName, 'BUTTON');
  assert.equal(button.type, 'button');
  assert.match(button.className, /_item_s3d3j_83/, 'borrows the app nav-item classes for the native look');
  assert.match(button.getAttribute('aria-label'), /Dissonance Customizer/);
  assert.equal(button.querySelector('.ymc-launcher-title').textContent.trim(), 'Dissonance');
  assert.equal(button.querySelector('.ymc-launcher-sub'), null, 'single-line label like Поиск / Моя волна');
  assert.ok(button.querySelector('.ymc-launcher-icon svg'), 'D mark icon');
  assert.equal(launcher.style.getPropertyValue('--ymc-launcher-accent'), app.getViewState().uiAccent);
  assert.ok(env.doc.getElementById(LAUNCHER_STYLE_ID).textContent.includes('[data-ymc-launcher]'));

  button.click();
  assert.equal(app.getViewState().panelOpen, true, 'click opens the panel');
  button.click();
  assert.equal(app.getViewState().panelOpen, false, 'second click closes the panel');

  app.destroy();
  assert.equal(env.doc.querySelector(`[${LAUNCHER_ATTR}]`), null);
  assert.equal(env.doc.getElementById(LAUNCHER_STYLE_ID), null);
});

test('launcher uses fallback styling when the app nav item is not available', async () => {
  const env = createTestEnv({ html: sidebarHtml({ pins: [pinItem('Классика')], withNavIcons: false, withCollection: false }) });
  const app = new Customizer({ ...env.deps, readTrack: () => null, fetchImpl: null, trackPollMs: 0 });
  await app.init();
  const launcher = env.doc.querySelector(`[${LAUNCHER_ATTR}]`);
  assert.ok(launcher);
  assert.ok(launcher.classList.contains('is-fallback'));
  assert.ok(LAUNCHER_CSS.includes('.is-fallback'));
  app.destroy();
});

test('sidebar launcher is re-inserted after «Коллекция» when the app re-renders the sidebar', async () => {
  const env = createTestEnv({ html: sidebarHtml({ pins: [pinItem('Классика')] }) });
  const app = new Customizer({ ...env.deps, readTrack: () => null, fetchImpl: null, trackPollMs: 0 });
  await app.init();
  const launcher = env.doc.querySelector(`[${LAUNCHER_ATTR}]`);
  const collectionLi = [...env.doc.querySelectorAll('aside li')].find((li) => /Коллекция/.test(li.textContent));
  assert.equal(launcher.previousElementSibling, collectionLi);

  // The app re-renders the nav list: our node disappears and a new nav item is appended.
  launcher.remove();
  const navList = collectionLi.parentElement;
  const extra = env.doc.createElement('li');
  extra.innerHTML = '<a class="_root_nm0wu_2 _item_s3d3j_83">Что-то ещё</a>';
  navList.append(extra);
  await new Promise((resolve) => setTimeout(resolve, 260));

  const again = env.doc.querySelector(`[${LAUNCHER_ATTR}]`);
  assert.ok(again, 'launcher returns after re-render');
  assert.equal(again.parentElement, navList);
  assert.equal(again.previousElementSibling, collectionLi, 'still right after Коллекция');
  assert.equal(again.nextElementSibling, extra, 'before following nav items');
  assert.equal(again.querySelector('.ymc-launcher-btn').tagName, 'BUTTON');
  app.destroy();
});

test('sidebar launcher can be removed independently and the observer cleans up', () => {
  const env = createTestEnv({ html: sidebarHtml({ pins: [pinItem('Классика')] }) });
  let toggles = 0;
  const launcher = createSidebarLauncher({ doc: env.doc, onToggle: () => { toggles += 1; }, debounceMs: 20 });
  assert.ok(launcher.element);
  launcher.element.querySelector('.ymc-launcher-btn').click();
  assert.equal(toggles, 1);
  launcher.destroy();
  assert.equal(env.doc.querySelector(`[${LAUNCHER_ATTR}]`), null);
});

test('floating D tab is nudged away only when its centered position would cover the launcher content', async () => {
  assert.ok(SHADOW_CSS.includes('top: var(--u-trigger-top, 50%)'), 'trigger top is driven by the CSS variable');
  const env = createTestEnv({ html: sidebarHtml({ pins: [pinItem('Классика')] }) });
  Object.defineProperty(env.win, 'innerHeight', { value: 800, configurable: true });
  const app = new Customizer({ ...env.deps, readTrack: () => null, fetchImpl: null, trackPollMs: 0 });
  await app.init();
  const host = env.doc.querySelector('ymc-customizer');
  const launcher = env.doc.querySelector(`[${LAUNCHER_ATTR}]`);

  // Default window 800px: centered tab is 373..427, launcher content is 428..452 -> no overlap,
  // the tab stays at the default 50% and the launcher keeps 16 px free above and below.
  launcher.getBoundingClientRect = () => ({ top: 416, bottom: 464, left: 20, right: 212, width: 192, height: 48 });
  app._syncTriggerPosition();
  assert.equal(host.style.getPropertyValue('--u-trigger-top'), '');

  // Window 900px: centered tab (423..477) would cover the icon/text -> moves above the row.
  Object.defineProperty(env.win, 'innerHeight', { value: 900, configurable: true });
  app._syncTriggerPosition();
  assert.equal(host.style.getPropertyValue('--u-trigger-top'), '381px', 'tab moves up with an 8px gap above the launcher');

  // Not enough room above: the tab moves below the launcher instead.
  launcher.getBoundingClientRect = () => ({ top: 40, bottom: 88, left: 20, right: 212, width: 192, height: 48 });
  Object.defineProperty(env.win, 'innerHeight', { value: 110, configurable: true });
  app._syncTriggerPosition();
  assert.equal(host.style.getPropertyValue('--u-trigger-top'), '123px');

  app.destroy();
  assert.equal(host.style.getPropertyValue('--u-trigger-top'), '');
});

test('launcher is not re-inserted on every DOM mutation (no hover flicker loop)', async () => {
  const env = createTestEnv({ html: sidebarHtml({ pins: [pinItem('Классика')] }) });
  const launcher = createSidebarLauncher({ doc: env.doc, debounceMs: 20 });
  const navList = env.doc.querySelector('aside ul');
  assert.equal(findLauncherAnchor(env.doc).before, null);
  let inserts = 0;
  const originalInsert = navList.insertBefore.bind(navList);
  navList.insertBefore = (...args) => { inserts += 1; return originalInsert(...args); };

  // The observer runs ensure() after any body mutation; when the launcher is already in place
  // it must not be moved/re-inserted again (that would reset :hover and make the button blink).
  const dummy = env.doc.createElement('div');
  env.doc.body.appendChild(dummy);
  await new Promise((resolve) => setTimeout(resolve, 110));
  launcher.ensure();
  launcher.ensure();
  assert.equal(inserts, 0, 'no DOM moves when the launcher is already in position');
  assert.equal(env.doc.querySelector(`[${LAUNCHER_ATTR}]`), launcher.element);
  assert.equal(launcher.element.nextElementSibling, null);
  launcher.destroy();
});

test('View tab has a toggle to hide the floating D icon; the icon stays hidden after closing the panel', async () => {
  const env = createTestEnv();
  const app = new Customizer({ ...env.deps, readTrack: () => null, fetchImpl: null, trackPollMs: 0 });
  await app.init();
  const { storage, win } = env;
  assert.ok(shadowOf(app).querySelector('[data-trigger]'), 'trigger is shown by default');

  pressKey(win, 'KeyY', { ctrlKey: true, shiftKey: true });
  const root = shadowOf(app);
  root.querySelector('[data-action="tab"][data-tab="view"]').click();
  const toggle = shadowOf(app).querySelector('input[data-ui="showTrigger"]');
  assert.ok(toggle, 'showTrigger toggle is rendered in the View tab');
  assert.equal(toggle.checked, true);

  toggle.checked = false;
  toggle.dispatchEvent(new win.Event('change', { bubbles: true }));
  assert.equal(app.getViewState().showTrigger, false);
  assert.equal(JSON.parse(storage.getItem(SETTINGS_KEY)).ui.showTrigger, false);

  pressKey(win, 'Escape', { key: 'Escape' });
  assert.equal(app.getViewState().panelOpen, false);
  assert.equal(shadowOf(app).querySelector('[data-trigger]'), null, 'no floating D icon after hiding it');
  assert.match(shadowOf(app).querySelector('[data-panel]').getAttribute('aria-hidden'), /true/);

  // The panel can still be opened by hotkey, and the toggle restores the icon.
  pressKey(win, 'KeyY', { ctrlKey: true, shiftKey: true });
  assert.equal(app.getViewState().panelOpen, true);
  shadowOf(app).querySelector('[data-action="tab"][data-tab="view"]').click();
  const toggle2 = shadowOf(app).querySelector('input[data-ui="showTrigger"]');
  assert.equal(toggle2.checked, false, 'toggle reflects the saved setting');
  toggle2.checked = true;
  toggle2.dispatchEvent(new win.Event('change', { bubbles: true }));
  pressKey(win, 'Escape', { key: 'Escape' });
  assert.ok(shadowOf(app).querySelector('[data-trigger]'), 'turning it back on restores the icon');

  // Saved value survives a restart.
  app.setShowTrigger(false);
  const app2 = new Customizer({ ...env.deps, readTrack: () => null, fetchImpl: null, trackPollMs: 0 });
  await app2.init();
  assert.equal(app2.getViewState().showTrigger, false);
  assert.equal(shadowOf(app2).querySelector('[data-trigger]'), null);
  app.destroy();
  app2.destroy();
});
