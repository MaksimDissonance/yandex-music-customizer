import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestEnv } from '../helpers/env.js';
import { createLyricsUi, LYRICS_CSS, LYRICS_STYLE_ID } from '../../src/plugin/lyrics-ui.js';
import { lyricsCacheKey } from '../../src/plugin/lyrics.js';

const TRACK_A = { key: 'a', artist: 'SODA LUV', title: 'ЯЛРС' };
const TRACK_B = { key: 'b', artist: 'Другой', title: 'Трек' };

function playerHtml({
  native = false,
  playing = false,
  queue = false,
  time = '10',
  max = '200',
  content = true,
} = {}) {
  const controls = `<div class="FullscreenPlayerDesktopControls_root__b">
        <button aria-label="Очередь воспроизведения" class="_root_size_l_1 _root_size_l_2mlxb_83"></button>
        <div class="SonataFullscreenControlsDesktop_root__c">
          <button aria-label="${playing ? 'Пауза' : 'Воспроизведение'}"></button>
        </div>
        <div class="FullscreenPlayerDesktopControls_menuWrapper__d">
          <button aria-label="Контекстное меню" class="_root_size_l_1 _root_size_l_2mlxb_83"></button>
        </div>
        ${native ? '<button aria-label="Включить текстомузыку" class="FullscreenPlayerDesktopControls_syncLyricsButton__x"></button>' : ''}
        <div class="FullscreenPlayerDesktopControls_bottomRightButtonsWrapper__x">
          <button aria-label="Нравится" class="_root_size_l_1 _root_secondary_default_2mlxb_330 _root_radius_xxxl_2mlxb_38 _root_size_l_2mlxb_83 likeButton_root__x"></button>
        </div>
      </div>`;
  return `<div class="FullscreenPlayerDesktop_root___x">
    ${content ? `<div class="FullscreenPlayerDesktopContent_root__a">${controls}</div>` : controls}
    ${queue ? '<div class="PlayQueue_root__x"></div>' : ''}
    <input type="range" aria-label="Управление таймкодом" value="${time}" max="${max}">
  </div>`;
}

function playerBarHtml({ lyricsDisabled = true } = {}) {
  return `<section data-test-id="PLAYERBAR_DESKTOP" class="PlayerBar_root__x">
    <div class="PlayerBarDesktopWithBackgroundProgressBar_player__ASKKs">
      <div class="PlayerBarDesktopWithBackgroundProgressBar_meta__FhKTC">
        <button type="button" data-test-id="PLAYERBAR_DESKTOP_SYNC_LYRICS_BUTTON" aria-label="Включить текстомузыку Может нарушить доступность" ${lyricsDisabled ? 'disabled="" aria-hidden="true" data-disabled="true"' : 'aria-hidden="false"'} class="_root_2mlxb_13 ${lyricsDisabled ? '_root_secondary_text_2mlxb_398' : '_root_secondary_text_2mlxb_398 _root_secondary_withHover_text_2mlxb_517'}"><span class="_contentContainer_2mlxb_2"><svg class="_icon_2mlxb_1038"><use xlink:href="/icons/sprite.svg#syncLyrics_xs"></use></svg></span></button>
        <button type="button" data-test-id="PLAYERBAR_DESKTOP_PLAY_QUEUE_BUTTON" aria-label="Очередь воспроизведения" class="_root_2mlxb_13 _root_secondary_text_2mlxb_398 _root_secondary_withHover_text_2mlxb_517 _root_size_xxxs_2mlxb_53"></button>
        <button type="button" data-test-id="SOUND_QUALITY_BUTTON" aria-label="Настройки звука" class="_root_2mlxb_13"></button>
      </div>
      <button type="button" data-test-id="FULLSCREEN_PLAYER_BUTTON" aria-label="Плеер на весь экран" class="FullscreenPlayerDesktopButton_button__7NEl6"></button>
    </div>
  </section>`;
}

const SYNCED = {
  status: 'synced',
  source: 'lrclib',
  approximate: false,
  durationSec: 200,
  lines: [
    { timeMs: 5000, text: 'Первая строка' },
    { timeMs: 10500, text: 'Вторая строка' },
    { timeMs: 16000, text: 'Третья строка' },
  ],
};

function fakeService(impl) {
  const calls = [];
  return {
    calls,
    async load(track, opts = {}) {
      calls.push({ track, opts });
      return impl(track, opts, calls.length);
    },
  };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function createUi(env, service, options = {}) {
  return createLyricsUi({
    doc: env.doc,
    win: env.win,
    service,
    getTrack: () => null,
    now: () => 0,
    ...options,
  });
}

test('replaces the disabled player-bar text icon and opens fullscreen lyrics on click', async (t) => {
  const env = createTestEnv({ html: playerBarHtml({ lyricsDisabled: true }) });
  const service = fakeService(() => SYNCED);
  const ui = createUi(env, service, { debounceMs: 5 });
  t.after(() => ui.destroy());

  const fullscreenButton = env.doc.querySelector('[data-test-id="FULLSCREEN_PLAYER_BUTTON"]');
  fullscreenButton.addEventListener('click', () => {
    env.doc.body.insertAdjacentHTML('beforeend', playerHtml());
  });

  ui.onTrackChange(TRACK_A);
  await flush();

  const nativeBtn = env.doc.querySelector('[data-test-id="PLAYERBAR_DESKTOP_SYNC_LYRICS_BUTTON"]');
  const ourBtn = env.doc.querySelector('[data-ymc-playerbar-lyrics]');
  assert.ok(ourBtn, 'custom player-bar button replaces the pale native icon');
  assert.equal(ourBtn.parentElement, nativeBtn.parentElement);
  assert.equal(ourBtn.nextElementSibling, nativeBtn, 'sits right before the native button and hides it via CSS sibling rule');
  assert.equal(ourBtn.tagName, 'BUTTON');
  assert.equal(ourBtn.type, 'button');
  assert.equal(ourBtn.getAttribute('data-ymc-lyrics'), '');
  assert.equal(ourBtn.getAttribute('aria-label'), 'Текст песни');
  assert.equal(ourBtn.title, 'Текст песни');
  assert.ok(ourBtn.querySelector('svg path'), 'uses the same lines icon as the fullscreen toggle');
  assert.ok(ourBtn.classList.contains('ymc-playerbar-lyrics'));
  assert.ok(ourBtn.classList.contains('_root_secondary_withHover_text_2mlxb_517'), 'takes enabled sibling button classes');
  assert.equal(nativeBtn.hasAttribute('disabled'), true, 'native button itself is left untouched');
  assert.equal(nativeBtn.getAttribute('aria-hidden'), 'true');
  assert.match(LYRICS_CSS, /\[data-ymc-playerbar-lyrics\] \+ \[data-test-id="PLAYERBAR_DESKTOP_SYNC_LYRICS_BUTTON"\]\{display:none!important;\}/);
  assert.equal(service.calls.length, 0, 'player bar alone does not trigger a fetch');

  ourBtn.click();
  await flush();
  assert.ok(env.doc.querySelector('[class*="FullscreenPlayerDesktop_root"]'), 'click opens the fullscreen player');
  assert.ok(env.doc.querySelector('[data-ymc-lyrics-toggle]'), 'fullscreen toggle is mounted for the track');
  assert.ok(env.doc.querySelector('[data-ymc-lyrics-panel]'), 'lyrics panel opens automatically');
  assert.equal(env.doc.querySelector('[class*="FullscreenPlayerDesktop_root"]').classList.contains('ymc-lyrics-open'), true);
  assert.equal(ourBtn.getAttribute('aria-pressed'), 'true');
  assert.equal(service.calls.length, 1, 'lyrics load once the fullscreen markup appears');

  ui.destroy();
  assert.equal(env.doc.querySelector('[data-ymc-playerbar-lyrics]'), null, 'destroy removes the player-bar button');
});

test('keeps the native player-bar lyrics button when native text is available', async (t) => {
  const env = createTestEnv({ html: playerBarHtml({ lyricsDisabled: false }) });
  const ui = createUi(env, fakeService(() => SYNCED));
  t.after(() => ui.destroy());
  const nativeBtn = env.doc.querySelector('[data-test-id="PLAYERBAR_DESKTOP_SYNC_LYRICS_BUTTON"]');
  const originalClass = nativeBtn.className;

  ui.onTrackChange(TRACK_A);
  await flush();
  assert.equal(env.doc.querySelector('[data-ymc-playerbar-lyrics]'), null, 'native available button is kept as is');
  assert.equal(nativeBtn.className, originalClass);
  assert.equal(nativeBtn.hasAttribute('disabled'), false);
  assert.equal(nativeBtn.getAttribute('aria-hidden'), 'false');
});

test('swaps the player-bar icon via MutationObserver as native text becomes available', async (t) => {
  const env = createTestEnv({ html: playerBarHtml({ lyricsDisabled: true }) });
  const ui = createUi(env, fakeService(() => SYNCED), { debounceMs: 5 });
  t.after(() => ui.destroy());

  ui.onTrackChange(TRACK_A);
  await flush();
  const nativeBtn = env.doc.querySelector('[data-test-id="PLAYERBAR_DESKTOP_SYNC_LYRICS_BUTTON"]');
  assert.ok(env.doc.querySelector('[data-ymc-playerbar-lyrics]'));

  nativeBtn.disabled = false;
  nativeBtn.removeAttribute('data-disabled');
  nativeBtn.setAttribute('aria-hidden', 'false');
  nativeBtn.classList.add('_root_secondary_withHover_text_2mlxb_517');
  await wait(80);
  assert.equal(env.doc.querySelector('[data-ymc-playerbar-lyrics]'), null, 'custom icon hides when native text works');
  assert.equal(nativeBtn.className.includes('_root_secondary_withHover_text_2mlxb_517'), true);

  nativeBtn.disabled = true;
  nativeBtn.setAttribute('data-disabled', 'true');
  nativeBtn.setAttribute('aria-hidden', 'true');
  await wait(80);
  assert.ok(env.doc.querySelector('[data-ymc-playerbar-lyrics]'), 'custom icon returns when native text is unavailable again');
});

test('shows toggle only without native sync lyrics and toggles panel', async (t) => {
  const env = createTestEnv({ html: playerHtml() });
  const service = fakeService(() => SYNCED);
  const ui = createUi(env, service);
  t.after(() => ui.destroy());

  assert.ok(env.doc.getElementById(LYRICS_STYLE_ID), 'styles are injected');
  ui.onTrackChange(TRACK_A);
  await flush();

  const controls = env.doc.querySelector('[class*="FullscreenPlayerDesktopControls_root"]');
  const likes = controls.querySelector('button[aria-label="Нравится"]');
  const likesWrapper = controls.querySelector('[class*="FullscreenPlayerDesktopControls_bottomRightButtonsWrapper"]');
  const button = env.doc.querySelector('[data-ymc-lyrics-toggle]');
  assert.ok(button, 'toggle is mounted');
  assert.equal(button.parentElement, controls);
  assert.equal(button.nextElementSibling, likesWrapper, 'placed right before the like-button wrapper');
  assert.equal(likes.parentElement, likesWrapper, 'real DOM nests «Нравится» inside the wrapper');
  assert.ok(button.classList.contains('ymc-lyrics-toggle'));
  assert.ok(button.classList.contains('_root_size_l_1'), 'like donor classes are copied');
  assert.ok(button.classList.contains('_root_secondary_default_2mlxb_330'));
  assert.ok(button.classList.contains('_root_radius_xxxl_2mlxb_38'));
  assert.ok(button.classList.contains('_root_size_l_2mlxb_83'));
  assert.ok(
    ![...button.classList].some((name) => /likeButton/.test(name)),
    'likeButton token is excluded from donor classes',
  );
  assert.equal(button.tagName, 'BUTTON');
  assert.equal(button.type, 'button');
  assert.equal(button.getAttribute('aria-label'), 'Текст песни');
  assert.equal(button.title, 'Текст песни');
  assert.equal(button.getAttribute('aria-pressed'), 'false');
  assert.ok(button.querySelector('svg'), 'text-lines icon');
  assert.equal(env.doc.querySelector('[data-ymc-lyrics-panel]'), null, 'panel is closed by default');

  button.click();
  const panel = env.doc.querySelector('[data-ymc-lyrics-panel]');
  assert.ok(panel, 'click opens the panel');
  assert.equal(
    panel.parentElement,
    env.doc.querySelector('[class*="FullscreenPlayerDesktopContent_root"]'),
    'panel is appended into the content root to inherit player CSS vars',
  );
  assert.equal(panel.getAttribute('role'), 'region');
  assert.equal(panel.getAttribute('aria-label'), 'Текст песни');
  assert.equal(button.getAttribute('aria-pressed'), 'true');
  const lines = [...panel.querySelectorAll('.ymc-lyrics-line')];
  assert.deepEqual(lines.map((line) => line.textContent), SYNCED.lines.map((line) => line.text));
  assert.equal(panel.querySelector('.ymc-lyrics-note').textContent, '', 'no note for synced lyrics');
  assert.equal(panel.querySelector('.ymc-lyrics-source').textContent, 'LRCLIB');

  button.click();
  assert.equal(env.doc.querySelector('[data-ymc-lyrics-panel]'), null, 'second click closes the panel');
  assert.equal(button.getAttribute('aria-pressed'), 'false');

  const nativeEnv = createTestEnv({ html: playerHtml({ native: true }) });
  const nativeUi = createUi(nativeEnv, fakeService(() => SYNCED));
  t.after(() => nativeUi.destroy());
  nativeUi.onTrackChange(TRACK_A);
  await flush();
  assert.equal(nativeEnv.doc.querySelector('[data-ymc-lyrics-toggle]'), null, 'no toggle with native sync lyrics');
  assert.equal(nativeEnv.doc.querySelector('[data-ymc-lyrics-panel]'), null);
  assert.equal(nativeUi.getState().button, false);
});

test('mounts toggle in the native grid cell when like button is nested in its wrapper', async (t) => {
  const env = createTestEnv({ html: playerHtml() });
  const service = fakeService(() => SYNCED);
  const ui = createUi(env, service);
  t.after(() => ui.destroy());

  assert.doesNotThrow(() => ui.onTrackChange(TRACK_A), 'nested like button must not break insertion');
  await flush();

  const controls = env.doc.querySelector('[class*="FullscreenPlayerDesktopControls_root"]');
  const wrapper = controls.querySelector('[class*="FullscreenPlayerDesktopControls_bottomRightButtonsWrapper"]');
  const button = env.doc.querySelector('[data-ymc-lyrics-toggle]');
  assert.ok(button, 'toggle is mounted as a direct grid child of controls');
  assert.equal(button.parentElement, controls);
  assert.equal(button.nextElementSibling, wrapper);

  assert.match(LYRICS_CSS, /\.ymc-lyrics-toggle\{[^}]*grid-area: 3 \/ 2/);
  assert.match(LYRICS_CSS, /\.ymc-lyrics-toggle\{[^}]*align-self: flex-end/);
  assert.match(LYRICS_CSS, /\.ymc-lyrics-toggle\{[^}]*justify-self: center/);
  assert.match(LYRICS_CSS, /\.ymc-lyrics-toggle\{[^}]*margin: 0 0 16px/);
});

test('survives insertion failures and appends when like button is missing', async (t) => {
  const env = createTestEnv({ html: playerHtml() });
  const service = fakeService(() => SYNCED);
  const ui = createUi(env, service);
  t.after(() => ui.destroy());

  ui.onTrackChange(TRACK_A);
  await flush();
  const controls = env.doc.querySelector('[class*="FullscreenPlayerDesktopControls_root"]');
  const wrapper = controls.querySelector('[class*="FullscreenPlayerDesktopControls_bottomRightButtonsWrapper"]');
  const button = env.doc.querySelector('[data-ymc-lyrics-toggle]');
  button.remove();

  const origInsert = controls.insertBefore.bind(controls);
  controls.insertBefore = () => {
    throw new Error('Failed to execute insertBefore: target detached by re-render');
  };
  assert.doesNotThrow(() => ui.refresh(), 'refresh must not throw on a failed insertion');
  assert.equal(env.doc.querySelector('[data-ymc-lyrics-toggle]'), null);

  controls.insertBefore = origInsert;
  ui.refresh();
  assert.equal(env.doc.querySelector('[data-ymc-lyrics-toggle]'), button);
  assert.equal(button.nextElementSibling, wrapper);

  button.remove();
  wrapper.remove();
  ui.refresh();
  assert.equal(env.doc.querySelector('[data-ymc-lyrics-toggle]'), button);
  assert.equal(button.parentElement, controls);
  assert.equal(controls.lastElementChild, button, 'without like button the toggle is appended');
});

test('appends panel into content root and falls back to fullscreen root without it', async (t) => {
  const env = createTestEnv({ html: playerHtml() });
  const ui = createUi(env, fakeService(() => SYNCED));
  t.after(() => ui.destroy());

  ui.onTrackChange(TRACK_A);
  await flush();
  env.doc.querySelector('[data-ymc-lyrics-toggle]').click();
  const content = env.doc.querySelector('[class*="FullscreenPlayerDesktopContent_root"]');
  const panel = env.doc.querySelector('[data-ymc-lyrics-panel]');
  assert.equal(panel.parentElement, content);
  assert.notEqual(panel.parentElement, env.doc.querySelector('[class*="FullscreenPlayerDesktop_root"]'));

  const fallbackEnv = createTestEnv({ html: playerHtml({ content: false }) });
  const fallbackUi = createUi(fallbackEnv, fakeService(() => SYNCED));
  t.after(() => fallbackUi.destroy());
  fallbackUi.onTrackChange(TRACK_A);
  await flush();
  fallbackEnv.doc.querySelector('[data-ymc-lyrics-toggle]').click();
  const fallbackRoot = fallbackEnv.doc.querySelector('[class*="FullscreenPlayerDesktop_root"]');
  const fallbackPanel = fallbackEnv.doc.querySelector('[data-ymc-lyrics-panel]');
  assert.equal(fallbackPanel.parentElement, fallbackRoot, 'falls back to fullscreen root');
});

test('toggles ymc-lyrics-open on fullscreen root with panel visibility', async (t) => {
  const env = createTestEnv({ html: playerHtml() });
  const ui = createUi(env, fakeService(() => SYNCED));
  const root = env.doc.querySelector('[class*="FullscreenPlayerDesktop_root"]');
  const controls = env.doc.querySelector('[class*="FullscreenPlayerDesktopControls_root"]');

  assert.equal(root.classList.contains('ymc-lyrics-open'), false);
  ui.onTrackChange(TRACK_A);
  await flush();
  assert.equal(root.classList.contains('ymc-lyrics-open'), false, 'closed panel does not move the content');

  env.doc.querySelector('[data-ymc-lyrics-toggle]').click();
  assert.equal(root.classList.contains('ymc-lyrics-open'), true, 'open visible panel moves the content');
  assert.equal(ui.getState().visible, true);

  env.doc.querySelector('[data-ymc-lyrics-toggle]').click();
  assert.equal(root.classList.contains('ymc-lyrics-open'), false, 'closed panel removes the class');
  assert.equal(ui.getState().visible, false);

  env.doc.querySelector('[data-ymc-lyrics-toggle]').click();
  assert.equal(root.classList.contains('ymc-lyrics-open'), true);

  const native = env.doc.createElement('button');
  native.className = 'FullscreenPlayerDesktopControls_syncLyricsButton__x';
  controls.appendChild(native);
  ui.refresh();
  assert.equal(root.classList.contains('ymc-lyrics-open'), false, 'native sync lyrics removes the class');
  assert.equal(ui.getState().visible, false);
  assert.equal(env.doc.querySelector('[data-ymc-lyrics-panel]'), null);
  native.remove();

  ui.refresh();
  assert.equal(root.classList.contains('ymc-lyrics-open'), true, 'panel returns when native button disappears');

  const queue = env.doc.createElement('div');
  queue.className = 'PlayQueue_root__x';
  root.appendChild(queue);
  ui.refresh();
  assert.equal(env.doc.querySelector('[data-ymc-lyrics-panel]').hidden, true);
  assert.equal(root.classList.contains('ymc-lyrics-open'), false, 'queue hide removes the class');
  assert.equal(ui.getState().visible, false);
  queue.remove();
  ui.refresh();
  assert.equal(root.classList.contains('ymc-lyrics-open'), true, 'queue close restores the class');

  ui.destroy();
  assert.equal(root.classList.contains('ymc-lyrics-open'), false, 'destroy removes the class');

  const absentEnv = createTestEnv({ html: playerHtml() });
  const absentUi = createUi(absentEnv, fakeService(() => SYNCED));
  t.after(() => absentUi.destroy());
  const absentRoot = absentEnv.doc.querySelector('[class*="FullscreenPlayerDesktop_root"]');
  absentUi.onTrackChange(TRACK_A);
  await flush();
  absentEnv.doc.querySelector('[data-ymc-lyrics-toggle]').click();
  assert.equal(absentRoot.classList.contains('ymc-lyrics-open'), true);
  absentRoot.remove();
  absentUi.refresh();
  assert.equal(absentRoot.classList.contains('ymc-lyrics-open'), false, 'missing fullscreen removes the class');
  assert.equal(absentUi.getState().visible, false);
});

test('starts and stops sync interval with panel visibility', async () => {
  const env = createTestEnv({ html: playerHtml() });
  const originalSetInterval = globalThis.setInterval;
  const originalClearInterval = globalThis.clearInterval;
  const started = [];
  const cleared = [];
  let seq = 0;
  globalThis.setInterval = (fn, ms) => {
    seq += 1;
    const timer = { id: seq, fn, ms, unref() {} };
    started.push(timer);
    return timer;
  };
  globalThis.clearInterval = (timer) => {
    cleared.push(timer);
  };
  let ui = null;
  try {
    ui = createUi(env, fakeService(() => SYNCED), { tickMs: 50 });
    assert.equal(started.length, 0, 'closed panel starts no interval');

    ui.onTrackChange(TRACK_A);
    await flush();
    assert.equal(started.length, 0, 'loaded track with closed panel starts no interval');

    const root = env.doc.querySelector('[class*="FullscreenPlayerDesktop_root"]');
    const content = env.doc.querySelector('[class*="FullscreenPlayerDesktopContent_root"]');
    const controls = env.doc.querySelector('[class*="FullscreenPlayerDesktopControls_root"]');
    const toggle = () => env.doc.querySelector('[data-ymc-lyrics-toggle]').click();

    toggle();
    const panel = env.doc.querySelector('[data-ymc-lyrics-panel]');
    assert.equal(panel.parentElement, content, 'panel is mounted in the Content root');
    assert.equal(started.length, 1, 'interval starts with panel open in Content-root host');
    assert.equal(started[0].ms, 50);
    const first = started[0];

    toggle();
    assert.ok(cleared.includes(first), 'closing the panel clears the interval');
    assert.equal(started.length, 1);

    toggle();
    assert.equal(started.length, 2, 'reopening starts a fresh interval');
    const second = started[1];

    const queue = env.doc.createElement('div');
    queue.className = 'PlayQueue_root__x';
    root.appendChild(queue);
    ui.refresh();
    assert.equal(panel.hidden, true);
    assert.ok(cleared.includes(second), 'PlayQueue hiding the panel stops the interval');

    queue.remove();
    ui.refresh();
    assert.equal(panel.hidden, false);
    assert.equal(started.length, 3, 'closing the queue restarts the interval');
    const third = started[2];

    const native = env.doc.createElement('button');
    native.className = 'FullscreenPlayerDesktopControls_syncLyricsButton__x';
    controls.appendChild(native);
    ui.refresh();
    assert.ok(cleared.includes(third), 'native sync lyrics stops the interval');
    assert.equal(env.doc.querySelector('[data-ymc-lyrics-panel]'), null);

    native.remove();
    ui.refresh();
    assert.equal(started.length, 4, 'interval restarts when native button disappears');
    const fourth = started[3];

    root.remove();
    ui.refresh();
    assert.ok(cleared.includes(fourth), 'missing fullscreen root stops the interval');
    assert.equal(env.doc.querySelector('[data-ymc-lyrics-panel]'), null);

    env.doc.body.appendChild(root);
    ui.refresh();
    assert.equal(started.length, 5, 'interval restarts when the fullscreen player returns');
    const fifth = started[4];

    ui.destroy();
    ui = null;
    assert.ok(cleared.includes(fifth), 'destroy clears the running interval');
    assert.equal(started.length, 5, 'destroy starts no new interval');
  } finally {
    ui?.destroy();
    globalThis.setInterval = originalSetInterval;
    globalThis.clearInterval = originalClearInterval;
  }
});

test('matches native open-panel layout CSS', () => {
  assert.ok(LYRICS_CSS.includes(
    '.ymc-lyrics-open [class*="FullscreenPlayerDesktopContent_fullscreenContent"]',
  ));
  assert.ok(LYRICS_CSS.includes(
    'transform: translate(calc(25dvw - var(--fullscreen-player-content-size-px, 482px) / 2), calc(50dvh - var(--fullscreen-player-height-px, 510px) / 2)) !important;',
  ));
  assert.match(LYRICS_CSS, /transition:\s*transform \.35s ease/);
  assert.ok(LYRICS_CSS.includes(
    'transform: translate(calc(50dvw - var(--fullscreen-player-additional-content-indent-px, 44px)), 0);',
  ));
  // Native Swiper animates lyrics even when Windows has "reduced motion" enabled; do not
  // disable transitions via prefers-reduced-motion, otherwise lines jump abruptly.
  assert.ok(!LYRICS_CSS.includes('prefers-reduced-motion'));
});

test('lyrics typography and animation match native SyncLyrics', () => {
  assert.ok(LYRICS_CSS.includes('font-family:"YSMusic Headline", "YS Text", sans-serif;'), 'native headline font');
  assert.match(LYRICS_CSS, /\.ymc-lyrics-line\{[^}]*font-size:35px/);
  assert.match(LYRICS_CSS, /\.ymc-lyrics-line\{[^}]*font-weight:700/);
  assert.match(LYRICS_CSS, /\.ymc-lyrics-line\{[^}]*line-height:44px/);
  assert.match(LYRICS_CSS, /\.ymc-lyrics-line\{[^}]*letter-spacing:-0\.08px/);
  assert.match(LYRICS_CSS, /\.ymc-lyrics-line\{[^}]*color:#e6e6e6/);
  assert.match(LYRICS_CSS, /\.ymc-lyrics-line\{[^}]*padding:0 64px/);
  assert.match(LYRICS_CSS, /\.ymc-lyrics-line\{[^}]*transition:transform \.45s ease, opacity \.45s ease/);
  assert.match(LYRICS_CSS, /\.ymc-lyrics-line\.is-active\{opacity:1; transform:scale\(1\.2\);\}/);
  assert.match(LYRICS_CSS, /\.ymc-lyrics-line\.is-next\{opacity:\.3\}/);
  assert.match(LYRICS_CSS, /\.ymc-lyrics-line\{[^}]*opacity:\.1/);
  assert.match(LYRICS_CSS, /\.ymc-lyrics-line\.is-past\{opacity:0\}/);
  assert.match(LYRICS_CSS, /\.ymc-lyrics-list\{[^}]*gap:32px/);
  assert.match(LYRICS_CSS, /\.ymc-lyrics-list\{[^}]*transition:transform \.45s ease/);
});

test('renders loading, approximate note and source', async (t) => {
  const env = createTestEnv({ html: playerHtml() });
  let resolveLoad;
  const service = fakeService(() => new Promise((resolve) => { resolveLoad = resolve; }));
  const ui = createUi(env, service);
  t.after(() => ui.destroy());

  ui.onTrackChange(TRACK_A);
  const button = env.doc.querySelector('[data-ymc-lyrics-toggle]');
  button.click();
  const panel = env.doc.querySelector('[data-ymc-lyrics-panel]');
  assert.ok(panel);
  assert.match(panel.textContent, /Загружаем текст…/);
  assert.equal(ui.getState().status, 'loading');

  resolveLoad({ ...SYNCED, status: 'approximate', approximate: true, source: 'lyrics.ovh' });
  await flush();

  const updated = env.doc.querySelector('[data-ymc-lyrics-panel]');
  assert.equal(updated.querySelector('.ymc-lyrics-note').textContent, 'Таймкоды приблизительные');
  assert.equal(updated.querySelector('.ymc-lyrics-source').textContent, 'lyrics.ovh');
  const lines = [...updated.querySelectorAll('.ymc-lyrics-line')];
  assert.deepEqual(lines.map((line) => line.textContent), SYNCED.lines.map((line) => line.text));
  assert.equal(ui.getState().approximate, true);
  assert.equal(ui.getState().source, 'lyrics.ovh');
});

test('highlights lines by time with interpolation, pause and seek', async (t) => {
  const env = createTestEnv({ html: playerHtml({ playing: true, time: '10', max: '200' }) });
  const service = fakeService(() => SYNCED);
  let clock = 0;
  const ui = createUi(env, service, { now: () => clock });
  t.after(() => ui.destroy());

  ui.onTrackChange(TRACK_A);
  await flush();
  env.doc.querySelector('[data-ymc-lyrics-toggle]').click();
  const panel = env.doc.querySelector('[data-ymc-lyrics-panel]');
  const activeText = () => panel.querySelector('.ymc-lyrics-line.is-active')?.textContent ?? null;
  const pastTexts = () => [...panel.querySelectorAll('.ymc-lyrics-line.is-past')].map((line) => line.textContent);

  ui.tick();
  assert.equal(activeText(), 'Первая строка');
  assert.deepEqual(pastTexts(), []);
  assert.equal(ui.getState().activeIndex, 0);
  assert.equal(panel.querySelector('.ymc-lyrics-list').style.transform, 'translate3d(0, 0px, 0)');

  clock += 600;
  ui.tick();
  assert.equal(activeText(), 'Вторая строка');
  assert.deepEqual(pastTexts(), ['Первая строка']);

  const pauseButton = env.doc.querySelector('button[aria-label="Пауза"]');
  pauseButton.setAttribute('aria-label', 'Воспроизведение');
  clock += 800;
  ui.tick();
  assert.equal(activeText(), 'Вторая строка', 'pause freezes the interpolated time at 11 s');
  assert.equal(ui.getState().activeIndex, 1);
  assert.equal(ui.getState().paused, true);

  const input = env.doc.querySelector('input[aria-label="Управление таймкодом"]');
  input.value = '16';
  ui.tick();
  assert.equal(activeText(), 'Третья строка');
  assert.deepEqual(pastTexts(), ['Первая строка', 'Вторая строка']);

  const state = ui.getState();
  assert.equal(state.open, true);
  assert.equal(state.visible, true);
  assert.equal(state.status, 'synced');
  assert.equal(state.lineCount, 3);
  assert.equal(state.button, true);
  assert.equal(state.panel, true);
});

test('centers the active line using scroll and line geometry', async (t) => {
  const env = createTestEnv({ html: playerHtml({ time: '11', max: '200' }) });
  const service = fakeService(() => SYNCED);
  const ui = createUi(env, service);
  t.after(() => ui.destroy());

  ui.onTrackChange(TRACK_A);
  await flush();
  env.doc.querySelector('[data-ymc-lyrics-toggle]').click();
  const panel = env.doc.querySelector('[data-ymc-lyrics-panel]');
  const scroll = panel.querySelector('.ymc-lyrics-scroll');
  const list = panel.querySelector('.ymc-lyrics-list');
  const lines = [...panel.querySelectorAll('.ymc-lyrics-line')];
  Object.defineProperty(scroll, 'clientHeight', { value: 300, configurable: true });
  lines.forEach((line, index) => {
    Object.defineProperty(line, 'offsetTop', { value: 10 + index * 60, configurable: true });
    Object.defineProperty(line, 'offsetHeight', { value: 40, configurable: true });
  });

  ui.tick();
  assert.equal(panel.querySelector('.ymc-lyrics-line.is-active').textContent, 'Вторая строка');
  // 300 * 0.4 - 70 = 50 (native SyncLyrics inset-top 40vh)
  assert.equal(list.style.transform, 'translate3d(0, 50px, 0)');
});

test('shows not found with retry that forces a fresh request', async (t) => {
  const env = createTestEnv({ html: playerHtml() });
  const service = fakeService((_track, _opts, call) => (call === 1
    ? { status: 'notFound', lines: [], approximate: false, source: null }
    : SYNCED));
  const ui = createUi(env, service);
  t.after(() => ui.destroy());

  ui.onTrackChange(TRACK_A);
  await flush();
  env.doc.querySelector('[data-ymc-lyrics-toggle]').click();
  let panel = env.doc.querySelector('[data-ymc-lyrics-panel]');
  assert.match(panel.textContent, /Текст не найден/);
  const retry = panel.querySelector('[data-ymc-lyrics-retry]');
  assert.ok(retry, 'retry button is shown');
  assert.equal(retry.textContent, 'Повторить');

  retry.click();
  await flush();
  assert.equal(service.calls.length, 2);
  assert.equal(service.calls[1].opts.force, true);
  assert.equal(service.calls[1].opts.durationSec, 200);
  panel = env.doc.querySelector('[data-ymc-lyrics-panel]');
  const lines = [...panel.querySelectorAll('.ymc-lyrics-line')];
  assert.deepEqual(lines.map((line) => line.textContent), SYNCED.lines.map((line) => line.text));
  assert.equal(panel.querySelector('[data-ymc-lyrics-retry]'), null);
});

test('shows error with retry and instrumental without retry', async (t) => {
  const errorEnv = createTestEnv({ html: playerHtml() });
  const errorUi = createUi(errorEnv, fakeService(() => ({
    status: 'error', source: null, approximate: false, lines: [],
  })));
  t.after(() => errorUi.destroy());
  errorUi.onTrackChange(TRACK_A);
  await flush();
  errorEnv.doc.querySelector('[data-ymc-lyrics-toggle]').click();
  const errorPanel = errorEnv.doc.querySelector('[data-ymc-lyrics-panel]');
  assert.match(errorPanel.textContent, /Не удалось загрузить текст/);
  assert.ok(errorPanel.querySelector('[data-ymc-lyrics-retry]'));

  const instrumentalEnv = createTestEnv({ html: playerHtml() });
  const instrumentalUi = createUi(instrumentalEnv, fakeService(() => ({
    status: 'instrumental', source: 'lrclib', approximate: false, lines: [],
  })));
  t.after(() => instrumentalUi.destroy());
  instrumentalUi.onTrackChange(TRACK_A);
  await flush();
  instrumentalEnv.doc.querySelector('[data-ymc-lyrics-toggle]').click();
  const instrumentalPanel = instrumentalEnv.doc.querySelector('[data-ymc-lyrics-panel]');
  assert.match(instrumentalPanel.textContent, /Инструментальная композиция/);
  assert.equal(instrumentalPanel.querySelector('[data-ymc-lyrics-retry]'), null);
});

test('hides panel while queue is open and restores it', async (t) => {
  const env = createTestEnv({ html: playerHtml() });
  const service = fakeService(() => SYNCED);
  const ui = createUi(env, service);
  t.after(() => ui.destroy());

  ui.onTrackChange(TRACK_A);
  await flush();
  env.doc.querySelector('[data-ymc-lyrics-toggle]').click();
  const root = env.doc.querySelector('[class*="FullscreenPlayerDesktop_root"]');
  const panel = env.doc.querySelector('[data-ymc-lyrics-panel]');
  assert.equal(panel.hidden, false);

  const queue = env.doc.createElement('div');
  queue.className = 'PlayQueue_root__x';
  root.appendChild(queue);
  ui.refresh();
  assert.equal(panel.hidden, true);
  assert.equal(panel.classList.contains('is-hidden'), true);

  queue.remove();
  ui.refresh();
  assert.equal(env.doc.querySelector('[data-ymc-lyrics-panel]'), panel);
  assert.equal(panel.hidden, false);
  assert.equal(panel.classList.contains('is-hidden'), false);
});

test('restores toggle and panel after re-render without insertion loop', async (t) => {
  const env = createTestEnv({ html: playerHtml() });
  const service = fakeService(() => SYNCED);
  const ui = createUi(env, service);
  t.after(() => ui.destroy());

  ui.onTrackChange(TRACK_A);
  await flush();
  env.doc.querySelector('[data-ymc-lyrics-toggle]').click();
  const controls = env.doc.querySelector('[class*="FullscreenPlayerDesktopControls_root"]');
  const content = env.doc.querySelector('[class*="FullscreenPlayerDesktopContent_root"]');
  const likesWrapper = controls.querySelector('[class*="FullscreenPlayerDesktopControls_bottomRightButtonsWrapper"]');
  const button = env.doc.querySelector('[data-ymc-lyrics-toggle]');
  const panel = env.doc.querySelector('[data-ymc-lyrics-panel]');

  button.remove();
  panel.remove();
  assert.equal(env.doc.querySelector('[data-ymc-lyrics-toggle]'), null);
  assert.equal(env.doc.querySelector('[data-ymc-lyrics-panel]'), null);

  ui.refresh();
  assert.equal(env.doc.querySelector('[data-ymc-lyrics-toggle]'), button);
  assert.equal(button.parentElement, controls);
  assert.equal(button.nextElementSibling, likesWrapper);
  assert.equal(env.doc.querySelector('[data-ymc-lyrics-panel]'), panel);
  assert.equal(panel.parentElement, content);

  let inserts = 0;
  const origInsert = controls.insertBefore.bind(controls);
  const origAppend = controls.appendChild.bind(controls);
  controls.insertBefore = (...args) => { inserts += 1; return origInsert(...args); };
  controls.appendChild = (...args) => { inserts += 1; return origAppend(...args); };
  const origContentAppend = content.appendChild.bind(content);
  content.appendChild = (...args) => { inserts += 1; return origContentAppend(...args); };
  ui.refresh();
  ui.refresh();
  assert.equal(inserts, 0, 'stable refresh never re-inserts button or panel');
});

test('remembers open state across track changes and ignores stale responses', async (t) => {
  const env = createTestEnv({ html: playerHtml() });
  let resolveA;
  let resolveB;
  const service = fakeService((track) => new Promise((resolve) => {
    if (track.key === 'a') resolveA = resolve;
    else resolveB = resolve;
  }));
  const ui = createUi(env, service);
  t.after(() => ui.destroy());

  ui.onTrackChange(TRACK_A);
  env.doc.querySelector('[data-ymc-lyrics-toggle]').click();
  assert.ok(env.doc.querySelector('[data-ymc-lyrics-panel]'), 'panel opens while loading');

  ui.onTrackChange(TRACK_B);
  const panel = env.doc.querySelector('[data-ymc-lyrics-panel]');
  assert.ok(panel, 'panel stays open across track change');
  assert.equal(service.calls.length, 2);
  assert.notEqual(lyricsCacheKey(TRACK_A), lyricsCacheKey(TRACK_B));
  assert.equal(service.calls[1].track, TRACK_B);
  assert.equal(service.calls[1].opts.durationSec, 200);

  const resultB = { ...SYNCED, lines: [{ timeMs: 5000, text: 'Строка B' }] };
  const resultA = { ...SYNCED, lines: [{ timeMs: 5000, text: 'Строка A' }] };
  resolveB(resultB);
  await flush();
  assert.deepEqual(
    [...env.doc.querySelectorAll('.ymc-lyrics-line')].map((line) => line.textContent),
    ['Строка B'],
  );

  resolveA(resultA);
  await flush();
  assert.deepEqual(
    [...env.doc.querySelectorAll('.ymc-lyrics-line')].map((line) => line.textContent),
    ['Строка B'],
    'late response for the previous track is ignored',
  );
  assert.equal(ui.getState().open, true);
});

test('reloads when timecode max changes, once per change', async (t) => {
  const env = createTestEnv({ html: playerHtml({ max: '200' }) });
  const service = fakeService(() => SYNCED);
  const ui = createUi(env, service);
  t.after(() => ui.destroy());

  ui.onTrackChange(TRACK_A);
  await flush();
  assert.equal(service.calls.length, 1);
  assert.equal(service.calls[0].opts.durationSec, 200);

  const input = env.doc.querySelector('input[aria-label="Управление таймкодом"]');
  input.setAttribute('max', '220');
  ui.tick();
  await flush();
  assert.equal(service.calls.length, 2);
  assert.equal(service.calls[1].opts.durationSec, 220);
  assert.equal(service.calls[1].opts.force, undefined);

  ui.tick();
  await flush();
  assert.equal(service.calls.length, 2, 'max change is handled only once');
});

test('loads stored track when player markup appears later', async (t) => {
  const env = createTestEnv({ html: '<div id="app"><button aria-label="Плеер">ok</button></div>' });
  const service = fakeService(() => SYNCED);
  const ui = createUi(env, service);
  t.after(() => ui.destroy());

  ui.onTrackChange(TRACK_A);
  await flush();
  assert.equal(service.calls.length, 0, 'no network/load without player markup');

  env.doc.body.insertAdjacentHTML('beforeend', playerHtml());
  ui.refresh();
  assert.equal(service.calls.length, 1);
  assert.equal(service.calls[0].opts.durationSec, 200);
  await flush();
  assert.ok(env.doc.querySelector('[data-ymc-lyrics-toggle]'), 'toggle appears with the player');
});

test('picks up current track on creation', async (t) => {
  const env = createTestEnv({ html: playerHtml() });
  const service = fakeService(() => SYNCED);
  const ui = createUi(env, service, { getTrack: () => TRACK_A });
  t.after(() => ui.destroy());

  assert.equal(service.calls.length, 1);
  assert.equal(service.calls[0].track, TRACK_A);
  await flush();
  assert.ok(env.doc.querySelector('[data-ymc-lyrics-toggle]'));
});

test('does nothing without player markup and cleans up on destroy', async (t) => {
  const env = createTestEnv({ html: '<div id="app"><button aria-label="Плеер">ok</button></div>' });
  const service = fakeService(() => SYNCED);
  const ui = createUi(env, service);

  ui.onTrackChange(TRACK_A);
  await flush();
  assert.equal(service.calls.length, 0);
  assert.ok(env.doc.getElementById(LYRICS_STYLE_ID));

  ui.destroy();
  assert.equal(env.doc.getElementById(LYRICS_STYLE_ID), null);
  assert.equal(env.doc.querySelector('[data-ymc-lyrics-toggle]'), null);
  assert.equal(env.doc.querySelector('[data-ymc-lyrics-panel]'), null);

  ui.onTrackChange(TRACK_B);
  ui.refresh();
  await flush();
  assert.equal(env.doc.getElementById(LYRICS_STYLE_ID), null);
  assert.equal(env.doc.querySelector('[data-ymc-lyrics-toggle]'), null);
  assert.equal(env.doc.querySelector('[data-ymc-lyrics-panel]'), null);
  assert.equal(service.calls.length, 0);

  ui.destroy();
});

test('passes AbortSignal to service.load, aborts previous on track change and destroy without error', async (t) => {
  const env = createTestEnv({ html: playerHtml() });
  const service = fakeService((track, opts) => new Promise((_resolve, reject) => {
    opts.signal?.addEventListener('abort', () => {
      const error = new Error('aborted');
      error.name = 'AbortError';
      reject(error);
    });
  }));
  const ui = createUi(env, service);
  t.after(() => ui.destroy());

  ui.onTrackChange(TRACK_A);
  assert.equal(service.calls.length, 1);
  const signalA = service.calls[0].opts.signal;
  assert.ok(signalA, 'load receives an AbortSignal');
  assert.equal(typeof signalA.aborted, 'boolean');
  assert.equal(signalA.aborted, false);

  ui.onTrackChange(TRACK_B);
  assert.equal(service.calls.length, 2);
  assert.equal(signalA.aborted, true, 'switching tracks aborts the previous request');
  const signalB = service.calls[1].opts.signal;
  assert.ok(signalB);
  assert.notEqual(signalB, signalA);
  assert.equal(signalB.aborted, false);
  await flush();
  assert.equal(ui.getState().status, 'loading', 'abort rejection does not show error state');

  ui.destroy();
  assert.equal(signalB.aborted, true, 'destroy aborts an in-flight request');
});

test('skips loading while native sync lyrics button is present and loads when it disappears', async (t) => {
  const env = createTestEnv({ html: playerHtml({ native: true }) });
  const service = fakeService(() => SYNCED);
  const ui = createUi(env, service);
  t.after(() => ui.destroy());

  ui.onTrackChange(TRACK_A);
  await flush();
  assert.equal(service.calls.length, 0, 'no load with native sync lyrics');
  assert.equal(env.doc.querySelector('[data-ymc-lyrics-toggle]'), null);

  env.doc.querySelector('[class*="syncLyricsButton"]').remove();
  ui.refresh();
  assert.equal(service.calls.length, 1, 'load starts once native button disappears');
  await flush();
  assert.ok(env.doc.querySelector('[data-ymc-lyrics-toggle]'));
});

test('aborts an in-flight load when native sync lyrics appears', async (t) => {
  const env = createTestEnv({ html: playerHtml() });
  const service = fakeService(() => new Promise(() => {}));
  const ui = createUi(env, service);
  t.after(() => ui.destroy());

  ui.onTrackChange(TRACK_A);
  const signalA = service.calls[0].opts.signal;
  const controls = env.doc.querySelector('[class*="FullscreenPlayerDesktopControls_root"]');
  const native = env.doc.createElement('button');
  native.className = 'FullscreenPlayerDesktopControls_syncLyricsButton__x';
  controls.appendChild(native);
  ui.refresh();
  assert.equal(signalA.aborted, true, 'native button aborts in-flight load');
  assert.equal(service.calls.length, 1);

  native.remove();
  ui.refresh();
  assert.equal(service.calls.length, 2, 'load restarts after native button disappears');
});

test('maps service.load rejection to error state with retry', async (t) => {
  const env = createTestEnv({ html: playerHtml() });
  const service = fakeService(() => Promise.reject(new Error('boom')));
  const ui = createUi(env, service);
  t.after(() => ui.destroy());

  ui.onTrackChange(TRACK_A);
  await flush();
  env.doc.querySelector('[data-ymc-lyrics-toggle]').click();
  const panel = env.doc.querySelector('[data-ymc-lyrics-panel]');
  assert.equal(ui.getState().status, 'error');
  assert.match(panel.textContent, /Не удалось загрузить текст/);
  assert.ok(panel.querySelector('[data-ymc-lyrics-retry]'));
});

test('resumes paused playback without jumping back on paused to playing transition', async (t) => {
  const env = createTestEnv({ html: playerHtml({ playing: true, time: '10', max: '200' }) });
  let clock = 0;
  const ui = createUi(env, fakeService(() => SYNCED), { now: () => clock });
  t.after(() => ui.destroy());

  ui.onTrackChange(TRACK_A);
  await flush();
  env.doc.querySelector('[data-ymc-lyrics-toggle]').click();
  const pauseButton = env.doc.querySelector('button[aria-label="Пауза"]');

  clock = 0;
  ui.tick();
  assert.equal(ui.getState().activeIndex, 0);
  pauseButton.setAttribute('aria-label', 'Воспроизведение');
  clock = 500;
  ui.tick();
  assert.equal(ui.getState().activeIndex, 1, 'paused frozen at 10.5 s');
  assert.equal(ui.getState().paused, true);

  clock = 1300;
  ui.tick();
  assert.equal(ui.getState().activeIndex, 1);

  pauseButton.setAttribute('aria-label', 'Пауза');
  clock = 1300;
  ui.tick();
  assert.equal(ui.getState().paused, false);
  assert.equal(ui.getState().activeIndex, 1, 'resume continues from frozen position, no jump to 10 s');

  clock = 1900;
  ui.tick();
  assert.equal(ui.getState().activeIndex, 1, 'interpolates forward from resumed anchor');
});

test('restores toggle and panel via MutationObserver without manual refresh', async (t) => {
  const env = createTestEnv({ html: playerHtml() });
  const service = fakeService(() => SYNCED);
  const ui = createUi(env, service, { debounceMs: 5 });
  t.after(() => ui.destroy());

  ui.onTrackChange(TRACK_A);
  await flush();
  env.doc.querySelector('[data-ymc-lyrics-toggle]').click();
  const button = env.doc.querySelector('[data-ymc-lyrics-toggle]');
  const panel = env.doc.querySelector('[data-ymc-lyrics-panel]');
  const controls = env.doc.querySelector('[class*="FullscreenPlayerDesktopControls_root"]');
  const content = env.doc.querySelector('[class*="FullscreenPlayerDesktopContent_root"]');

  button.remove();
  panel.remove();
  assert.equal(env.doc.querySelector('[data-ymc-lyrics-toggle]'), null);
  assert.equal(env.doc.querySelector('[data-ymc-lyrics-panel]'), null);

  await wait(80);
  assert.equal(env.doc.querySelector('[data-ymc-lyrics-toggle]'), button, 'observer restores toggle');
  assert.equal(env.doc.querySelector('[data-ymc-lyrics-panel]'), panel, 'observer restores panel');
  assert.equal(button.parentElement, controls);
  assert.equal(panel.parentElement, content);
});
