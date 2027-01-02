import { lyricsCacheKey, pickLineIndex, estimatePlaybackMs, hasPlayerMarkup } from './lyrics.js';

export const LYRICS_STYLE_ID = 'ymc-lyrics-style';

export const LYRICS_CSS = `
.ymc-lyrics-panel{position:absolute; top:0; left:0; width:50%; height:100%; transform: translate(calc(50dvw - var(--fullscreen-player-additional-content-indent-px, 44px)), 0); display:flex; flex-direction:column; box-sizing:border-box; color:#e6e6e6; pointer-events:none; z-index:5; font-family:"YSMusic Headline", "YS Text", sans-serif;}
.ymc-lyrics-open [class*="FullscreenPlayerDesktopContent_fullscreenContent"]{transition: transform .35s ease; transform: translate(calc(25dvw - var(--fullscreen-player-content-size-px, 482px) / 2), calc(50dvh - var(--fullscreen-player-height-px, 510px) / 2)) !important;}
.ymc-lyrics-scroll{position:relative; flex:1; overflow:hidden; -webkit-mask-image:linear-gradient(180deg,#000 calc(100% - 96px),transparent 100%); mask-image:linear-gradient(180deg,#000 calc(100% - 96px),transparent 100%);}
.ymc-lyrics-list{position:absolute; left:0; right:0; top:0; display:flex; flex-direction:column; align-items:stretch; gap:32px; text-align:center; will-change:transform; transition:transform .45s ease;}
.ymc-lyrics-line{display:flex; align-items:center; justify-content:center; flex:none; padding:0 64px; box-sizing:border-box; font-family:"YSMusic Headline", "YS Text", sans-serif; font-size:35px; font-weight:700; line-height:44px; letter-spacing:-0.08px; color:#e6e6e6; opacity:.1; transform:scale(1); transform-origin:center center; transition:transform .45s ease, opacity .45s ease; will-change:transform, opacity;}
.ymc-lyrics-line.is-next{opacity:.3}
.ymc-lyrics-line.is-active{opacity:1; transform:scale(1.2);}
.ymc-lyrics-line.is-past{opacity:0}
.ymc-lyrics-status{position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:16px; text-align:center; font-family:"YS Text", sans-serif; font-size:20px; font-weight:600; color:rgba(255,255,255,.8);}
.ymc-lyrics-status[hidden]{display:none;}
.ymc-lyrics-retry{pointer-events:auto; padding:10px 22px; border:0; border-radius:999px; background:rgba(255,255,255,.16); color:#fff; font:inherit; font-size:14px; font-weight:700; cursor:pointer;}
.ymc-lyrics-retry:hover{background:rgba(255,255,255,.26);}
.ymc-lyrics-toggle{grid-area: 3 / 2; align-self: flex-end; justify-self: center; margin: 0 0 16px; display: flex; align-items: center; justify-content: center;}
.ymc-lyrics-toggle[aria-pressed="true"]{color:#ffdb4d}
.ymc-lyrics-toggle svg{display:block; width:24px; height:24px;}
.ymc-playerbar-lyrics svg{display:block; width:24px; height:24px;}
[data-ymc-playerbar-lyrics] + [data-test-id="PLAYERBAR_DESKTOP_SYNC_LYRICS_BUTTON"]{display:none!important;}
.ymc-lyrics-footer{position:absolute; left:0; right:0; bottom:22px; display:flex; justify-content:center; gap:12px; font-family:"YS Text", sans-serif; font-size:12px; color:rgba(255,255,255,.45); pointer-events:none;}
.ymc-lyrics-note:empty{display:none;}
.ymc-lyrics-source{position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap;}
.ymc-lyrics-panel[hidden]{display:none}
.ymc-lyrics-panel.is-hidden{display:none;}
`;

const PLAYER_ROOT_SELECTOR = '[class*="FullscreenPlayerDesktop_root"]';
const CONTROLS_SELECTOR = '[class*="FullscreenPlayerDesktopControls_root"]';
const CONTENT_ROOT_SELECTOR = '[class*="FullscreenPlayerDesktopContent_root"]';
const NATIVE_BUTTON_SELECTOR = '[class*="syncLyricsButton"]';
const PLAYERBAR_NATIVE_TEXT_SELECTOR = '[data-test-id="PLAYERBAR_DESKTOP_SYNC_LYRICS_BUTTON"]';
const PLAYERBAR_QUEUE_SELECTOR = '[data-test-id="PLAYERBAR_DESKTOP_PLAY_QUEUE_BUTTON"]';
const FULLSCREEN_OPEN_SELECTOR = '[data-test-id="FULLSCREEN_PLAYER_BUTTON"], [class*="FullscreenPlayerDesktopButton_button"]';
const QUEUE_SELECTOR = '[class*="PlayQueue_root"]';
const TIME_INPUT_SELECTOR = 'input[aria-label="Управление таймкодом"]';
const LIKES_SELECTOR = 'button[aria-label="Нравится"]';
const MENU_SELECTOR = 'button[aria-label="Контекстное меню"]';
const PAUSE_SELECTOR = 'button[aria-label="Пауза"]';

const TOGGLE_SVG = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">'
  + '<path stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M4 6h16M4 11h16M4 16h10"/>'
  + '</svg>';

const STATUS_TEXT = {
  idle: 'Загружаем текст…',
  loading: 'Загружаем текст…',
  notFound: 'Текст не найден',
  error: 'Не удалось загрузить текст',
  instrumental: 'Инструментальная композиция',
};

function sourceLabel(source) {
  if (source === 'lrclib') return 'LRCLIB';
  if (source === 'lyrics.ovh') return 'lyrics.ovh';
  return '';
}

function isLineState(status) {
  return status === 'synced' || status === 'approximate';
}

export function createLyricsUi({
  doc = globalThis.document,
  win = doc?.defaultView ?? globalThis,
  service = null,
  getTrack = () => null,
  now = () => (win?.performance?.now ? win.performance.now() : Date.now()),
  tickMs = 120,
  debounceMs = 120,
} = {}) {
  let destroyed = false;
  let open = false;
  let button = null;
  let playerBarButton = null;
  let panel = null;
  let listEl = null;
  let scrollEl = null;
  let statusEl = null;
  let noteEl = null;
  let sourceEl = null;
  let lineEls = [];
  let renderedSig = null;

  let track = null;
  let trackKey = null;
  let requested = false;
  let requestDurationSec = null;
  let loadToken = 0;
  let loadAbort = null;
  let result = null;
  let viewStatus = 'idle';
  let lines = [];

  let anchor = null;
  let lastValueMs = null;
  let activeApplied = null;
  let lastActiveIndex = -1;

  let observer = null;
  let debounceTimer = null;
  let tickTimer = null;
  let openRoot = null;

  const nowFn = typeof now === 'function' ? now : () => Date.now();

  function ensureStyle() {
    if (!doc) return;
    if (doc.getElementById(LYRICS_STYLE_ID)) return;
    const host = doc.head ?? doc.documentElement;
    if (!host) return;
    const style = doc.createElement('style');
    style.id = LYRICS_STYLE_ID;
    style.textContent = LYRICS_CSS;
    host.appendChild(style);
  }

  function findPlayerRoot() {
    return doc?.querySelector?.(PLAYER_ROOT_SELECTOR) ?? null;
  }

  function readDurationSec() {
    const input = doc?.querySelector?.(TIME_INPUT_SELECTOR) ?? null;
    if (!input) return null;
    const max = parseFloat(input.getAttribute('max') ?? '');
    return Number.isFinite(max) && max > 0 ? max : null;
  }

  function isPlaying(root) {
    return Boolean(root?.querySelector?.(PAUSE_SELECTOR));
  }

  function setPressedState() {
    const value = open ? 'true' : 'false';
    if (button) button.setAttribute('aria-pressed', value);
    if (playerBarButton) playerBarButton.setAttribute('aria-pressed', value);
  }

  function buildButton() {
    const el = doc.createElement('button');
    el.type = 'button';
    el.className = 'ymc-lyrics-toggle';
    el.setAttribute('data-ymc-lyrics', '');
    el.setAttribute('data-ymc-lyrics-toggle', '');
    el.setAttribute('aria-label', 'Текст песни');
    el.title = 'Текст песни';
    el.setAttribute('aria-pressed', open ? 'true' : 'false');
    el.innerHTML = TOGGLE_SVG;
    el.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      toggle();
    });
    return el;
  }

  function donationClassesFrom(donor, exclude = []) {
    const excluded = new Set(exclude);
    return String(donor?.className ?? '')
      .split(/\s+/)
      .filter(Boolean)
      .filter((name) => name !== 'undefined' && !name.startsWith('ymc-') && !excluded.has(name));
  }

  function applyDonorClasses(el, controls) {
    const donor = controls?.querySelector?.(LIKES_SELECTOR) ?? controls?.querySelector?.(MENU_SELECTOR) ?? null;
    if (!donor) return;
    const donorClasses = donationClassesFrom(donor, ['likeButton'])
      .filter((name) => !/likeButton/.test(name));
    const next = [...new Set([...donorClasses, 'ymc-lyrics-toggle'])].join(' ');
    if (el.className !== next) el.className = next;
  }

  function buildPlayerBarButton() {
    const el = doc.createElement('button');
    el.type = 'button';
    el.className = 'ymc-playerbar-lyrics';
    el.setAttribute('data-ymc-lyrics', '');
    el.setAttribute('data-ymc-playerbar-lyrics', '');
    el.setAttribute('aria-label', 'Текст песни');
    el.title = 'Текст песни';
    el.setAttribute('aria-pressed', open ? 'true' : 'false');
    el.innerHTML = TOGGLE_SVG;
    el.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (destroyed) return;
      open = true;
      setPressedState();
      if (findPlayerRoot()) {
        refresh();
        return;
      }
      const fullscreenButton = doc.querySelector(FULLSCREEN_OPEN_SELECTOR);
      try {
        fullscreenButton?.click?.();
      } catch { /* ignore */ }
      refresh();
    });
    return el;
  }

  function nativePlayerBarLyricsUnavailable(nativeBtn) {
    return Boolean(
      nativeBtn.disabled
      || nativeBtn.hasAttribute('disabled')
      || nativeBtn.getAttribute('data-disabled') === 'true'
      || nativeBtn.getAttribute('aria-hidden') === 'true',
    );
  }

  function syncPlayerBarButton(nativeFullscreen) {
    const nativeBtn = doc.querySelector(PLAYERBAR_NATIVE_TEXT_SELECTOR);
    if (destroyed || !nativeBtn || nativeFullscreen || !nativePlayerBarLyricsUnavailable(nativeBtn)) {
      if (playerBarButton) playerBarButton.remove();
      return;
    }
    const parent = nativeBtn.parentElement;
    if (!parent) {
      if (playerBarButton) playerBarButton.remove();
      return;
    }
    if (!playerBarButton) playerBarButton = buildPlayerBarButton();
    const queueBtn = doc.querySelector(PLAYERBAR_QUEUE_SELECTOR);
    const donor = queueBtn ?? nativeBtn;
    const donorClasses = donationClassesFrom(donor);
    const next = [...new Set([...donorClasses, 'ymc-playerbar-lyrics'])].join(' ');
    if (playerBarButton.className !== next) playerBarButton.className = next;
    playerBarButton.setAttribute('aria-pressed', open ? 'true' : 'false');
    try {
      if (playerBarButton.parentElement !== parent || playerBarButton.nextElementSibling !== nativeBtn) {
        parent.insertBefore(playerBarButton, nativeBtn);
      }
    } catch { /* React can replace the player bar mid-update; a later refresh retries. */ }
  }

  function buildPanel() {
    panel = doc.createElement('div');
    panel.className = 'ymc-lyrics-panel';
    panel.setAttribute('data-ymc-lyrics', '');
    panel.setAttribute('data-ymc-lyrics-panel', '');
    panel.setAttribute('role', 'region');
    panel.setAttribute('aria-label', 'Текст песни');

    scrollEl = doc.createElement('div');
    scrollEl.className = 'ymc-lyrics-scroll';
    scrollEl.setAttribute('data-ymc-lyrics-scroll', '');
    listEl = doc.createElement('div');
    listEl.className = 'ymc-lyrics-list';
    listEl.setAttribute('data-ymc-lyrics-list', '');
    statusEl = doc.createElement('div');
    statusEl.className = 'ymc-lyrics-status';
    statusEl.setAttribute('data-ymc-lyrics-status', '');
    scrollEl.append(listEl, statusEl);

    const footer = doc.createElement('div');
    footer.className = 'ymc-lyrics-footer';
    footer.setAttribute('data-ymc-lyrics-footer', '');
    noteEl = doc.createElement('div');
    noteEl.className = 'ymc-lyrics-note';
    noteEl.setAttribute('data-ymc-lyrics-note', '');
    sourceEl = doc.createElement('div');
    sourceEl.className = 'ymc-lyrics-source';
    sourceEl.setAttribute('data-ymc-lyrics-source', '');
    footer.append(noteEl, sourceEl);

    panel.append(scrollEl, footer);
    renderedSig = null;
    lineEls = [];
  }

  function renderPanel() {
    if (!panel) return;
    const statusText = STATUS_TEXT[viewStatus] ?? STATUS_TEXT.idle;
    const showLines = isLineState(viewStatus);
    const lineTexts = showLines ? lines.map((line) => String(line?.text ?? '')) : null;
    const source = showLines ? sourceLabel(result?.source) : '';
    const note = showLines && result?.approximate ? 'Таймкоды приблизительные' : '';
    const retryNeeded = viewStatus === 'notFound' || viewStatus === 'error';
    const sig = JSON.stringify([viewStatus, source, note, statusText, retryNeeded, lineTexts]);
    if (sig === renderedSig) return;
    renderedSig = sig;

    lineEls = [];
    listEl.textContent = '';
    statusEl.textContent = '';
    if (showLines) {
      statusEl.hidden = true;
      for (const line of lines) {
        const el = doc.createElement('div');
        el.className = 'ymc-lyrics-line';
        el.setAttribute('data-ymc-lyrics-line', '');
        el.textContent = String(line?.text ?? '');
        listEl.appendChild(el);
        lineEls.push(el);
      }
    } else {
      statusEl.hidden = false;
      const message = doc.createElement('div');
      message.className = 'ymc-lyrics-message';
      message.setAttribute('data-ymc-lyrics-message', '');
      message.textContent = statusText;
      statusEl.appendChild(message);
      if (retryNeeded) {
        const retryButton = doc.createElement('button');
        retryButton.type = 'button';
        retryButton.className = 'ymc-lyrics-retry';
        retryButton.setAttribute('data-ymc-lyrics', '');
        retryButton.setAttribute('data-ymc-lyrics-retry', '');
        retryButton.textContent = 'Повторить';
        retryButton.addEventListener('click', (event) => {
          event.preventDefault();
          event.stopPropagation();
          retry();
        });
        statusEl.appendChild(retryButton);
      }
    }

    noteEl.textContent = note;
    sourceEl.textContent = source;
    listEl.style.transform = '';
    activeApplied = null;
    lastActiveIndex = -1;
  }

  function applyResult(rawResult) {
    const status = rawResult && typeof rawResult.status === 'string' ? rawResult.status : 'error';
    result = {
      ...(rawResult && typeof rawResult === 'object' ? rawResult : {}),
      status,
      source: rawResult?.source ?? null,
      approximate: Boolean(rawResult?.approximate ?? (status === 'approximate')),
      lines: Array.isArray(rawResult?.lines) ? rawResult.lines : [],
    };
    viewStatus = status;
    lines = result.lines;
    activeApplied = null;
    lastActiveIndex = -1;
    renderPanel();
    if (open && panel && panel.isConnected) tick();
  }

  function abortLoad() {
    const controller = loadAbort;
    loadAbort = null;
    if (!controller) return false;
    try {
      controller.abort();
    } catch { /* ignore */ }
    return true;
  }

  function startLoad({ force = false, durationSec } = {}) {
    if (destroyed || !track || !service || typeof service.load !== 'function') return;
    abortLoad();
    const resolvedDuration = durationSec !== undefined ? durationSec : readDurationSec();
    requestDurationSec = resolvedDuration;
    requested = true;
    const token = (loadToken += 1);
    viewStatus = 'loading';
    result = null;
    lines = [];
    activeApplied = null;
    lastActiveIndex = -1;
    renderPanel();

    let controller = null;
    if (typeof AbortController === 'function') {
      controller = new AbortController();
      loadAbort = controller;
    }
    const signal = controller?.signal ?? null;
    const opts = force
      ? { durationSec: resolvedDuration, force: true, signal }
      : { durationSec: resolvedDuration, signal };
    let promise;
    try {
      promise = service.load(track, opts);
    } catch (error) {
      promise = Promise.reject(error);
    }
    const settle = () => {
      if (controller && loadAbort === controller) loadAbort = null;
    };
    Promise.resolve(promise).then(
      (loaded) => {
        settle();
        if (destroyed || token !== loadToken) return;
        if (signal?.aborted) return;
        applyResult(loaded);
      },
      () => {
        settle();
        if (destroyed || token !== loadToken) return;
        if (signal?.aborted) return;
        applyResult({ status: 'error', source: null, approximate: false, lines: [] });
      },
    );
  }

  function retry() {
    if (destroyed || !track) return;
    startLoad({ force: true });
  }

  function toggle() {
    if (destroyed) return;
    open = !open;
    setPressedState();
    refresh();
    if (open && panel && panel.isConnected && lines.length) tick();
  }

  function ensureButton(root) {
    const controls = root.querySelector(CONTROLS_SELECTOR);
    if (!controls) {
      button?.remove();
      return;
    }
    if (!button) button = buildButton();
    applyDonorClasses(button, controls);
    button.setAttribute('aria-pressed', open ? 'true' : 'false');
    const likeButton = controls.querySelector(LIKES_SELECTOR);
    let anchor = null;
    if (likeButton) {
      let cursor = likeButton;
      while (cursor?.parentElement && cursor.parentElement !== controls) {
        cursor = cursor.parentElement;
      }
      if (cursor?.parentElement === controls) anchor = cursor;
    }
    const inPlace = button.parentElement === controls
      && (anchor ? button.nextElementSibling === anchor : controls.lastElementChild === button);
    if (inPlace) return;
    try {
      if (anchor) controls.insertBefore(button, anchor);
      else controls.appendChild(button);
    } catch {
      // React can detach/replace controls mid-update; a later observer refresh retries.
    }
  }

  function setOpenRootClass(root, active) {
    if (openRoot && openRoot !== root) {
      openRoot.classList.remove('ymc-lyrics-open');
      openRoot = null;
    }
    if (!root) return;
    if (active) {
      if (!root.classList.contains('ymc-lyrics-open')) root.classList.add('ymc-lyrics-open');
      openRoot = root;
    } else {
      if (root.classList.contains('ymc-lyrics-open')) root.classList.remove('ymc-lyrics-open');
      if (openRoot === root) openRoot = null;
    }
  }

  function ensurePanel(root) {
    if (!panel) buildPanel();
    const contentRoot = root.querySelector(CONTENT_ROOT_SELECTOR);
    const host = contentRoot ?? root;
    if (panel.parentElement !== host) {
      try {
        host.appendChild(panel);
        activeApplied = null;
      } catch {
        // Retry on the next refresh if the player node was replaced mid-update.
      }
    }
    const hide = Boolean(root.querySelector(QUEUE_SELECTOR));
    if (panel.hidden !== hide) panel.hidden = hide;
    if (panel.classList.contains('is-hidden') !== hide) panel.classList.toggle('is-hidden', hide);
    renderPanel();
    setOpenRootClass(root, panel.parentElement === host && !hide);
  }

  function stopTickTimer() {
    if (tickTimer != null) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
  }

  function updateTickTimer(root) {
    const shouldRun = Boolean(
      !destroyed
      && open
      && root
      && panel
      && panel.isConnected
      && !panel.hidden
      && root.contains(panel)
      && !root.querySelector(NATIVE_BUTTON_SELECTOR),
    );
    if (!shouldRun) {
      stopTickTimer();
      return;
    }
    if (tickTimer == null) {
      tickTimer = setInterval(() => {
        tick();
      }, tickMs);
      tickTimer?.unref?.();
    }
  }

  function refresh() {
    if (destroyed) return;
    ensureStyle();
    const root = findPlayerRoot();
    const native = Boolean(root?.querySelector?.(NATIVE_BUTTON_SELECTOR));
    syncPlayerBarButton(native);
    if (native) {
      if (abortLoad()) {
        loadToken += 1;
        requested = false;
      }
    } else if (track && !requested && hasPlayerMarkup(doc)) {
      startLoad();
    }
    if (!root) {
      button?.remove();
      panel?.remove();
      stopTickTimer();
      setOpenRootClass(null, false);
      return;
    }
    if (native) {
      button?.remove();
      panel?.remove();
      stopTickTimer();
      setOpenRootClass(root, false);
      return;
    }
    ensureButton(root);
    if (open) {
      ensurePanel(root);
    } else {
      panel?.remove();
      setOpenRootClass(root, false);
    }
    updateTickTimer(root);
  }

  function applyActiveLine(idx) {
    if (!panel || !listEl || !panel.isConnected) {
      lastActiveIndex = idx;
      return;
    }
    lastActiveIndex = idx;
    if (idx !== activeApplied) {
      activeApplied = idx;
      for (let i = 0; i < lineEls.length; i += 1) {
        lineEls[i].classList.toggle('is-active', i === idx);
        lineEls[i].classList.toggle('is-next', i === idx + 1);
        lineEls[i].classList.toggle('is-past', idx >= 0 && i < idx);
      }
    }
    const targetIndex = Math.max(0, idx);
    const targetEl = lineEls[targetIndex] ?? null;
    if (!targetEl) {
      listEl.style.transform = 'translate3d(0, 0px, 0)';
      return;
    }
    let offset = 0;
    if (scrollEl) {
      // Native SyncLyrics places the active line at 40vh (scroller inset-top).
      offset = scrollEl.clientHeight * 0.4 - targetEl.offsetTop;
      if (!Number.isFinite(offset)) offset = 0;
    }
    listEl.style.transform = `translate3d(0, ${offset}px, 0)`;
  }

  function tick() {
    if (destroyed) return;
    const root = findPlayerRoot();
    if (!root) return;
    const native = Boolean(root.querySelector(NATIVE_BUTTON_SELECTOR));
    if (!native && track && !requested && hasPlayerMarkup(doc)) startLoad();
    const input = doc.querySelector(TIME_INPUT_SELECTOR);
    const playing = isPlaying(root);
    const nowMs = nowFn();
    if (input) {
      const valueSec = parseFloat(input.value);
      if (Number.isFinite(valueSec)) {
        const valueMs = valueSec * 1000;
        if (!anchor || lastValueMs !== valueMs) {
          anchor = { timeMs: valueMs, at: nowMs, playing };
          lastValueMs = valueMs;
        } else if (anchor.playing !== playing) {
          if (anchor.playing && !playing) {
            anchor = {
              timeMs: estimatePlaybackMs(anchor, nowMs),
              at: nowMs,
              playing: false,
            };
          } else {
            anchor = { timeMs: anchor.timeMs, at: nowMs, playing: true };
          }
        }
      }
    }

    const maxDuration = readDurationSec();
    if (track && requested && maxDuration != null && maxDuration !== requestDurationSec) {
      startLoad({ durationSec: maxDuration });
    }

    if (!anchor || !lines.length) {
      applyActiveLine(-1);
      return;
    }
    const estMs = estimatePlaybackMs(anchor, nowMs);
    const idx = pickLineIndex(lines, estMs);
    applyActiveLine(idx);
  }

  function scheduleRefresh() {
    if (destroyed || debounceTimer != null) return;
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      refresh();
    }, debounceMs);
    debounceTimer?.unref?.();
  }

  function onTrackChange(nextTrack) {
    if (destroyed) return;
    const next = nextTrack ?? (typeof getTrack === 'function' ? getTrack() : null);
    if (!next) return;
    const nextKey = lyricsCacheKey(next);
    if (nextKey === trackKey) {
      if (track && !requested && hasPlayerMarkup(doc)) refresh();
      return;
    }
    track = next;
    trackKey = nextKey;
    loadToken += 1;
    abortLoad();
    requested = false;
    requestDurationSec = null;
    result = null;
    viewStatus = 'idle';
    lines = [];
    anchor = null;
    lastValueMs = null;
    activeApplied = null;
    lastActiveIndex = -1;
    renderPanel();
    refresh();
  }

  function getState() {
    const root = findPlayerRoot();
    const native = Boolean(root?.querySelector?.(NATIVE_BUTTON_SELECTOR));
    const panelInDom = Boolean(panel && panel.isConnected);
    const paused = anchor ? !anchor.playing : (root ? !isPlaying(root) : true);
    return {
      open,
      paused,
      visible: Boolean(open && panelInDom && !panel.hidden && root && !native),
      status: viewStatus,
      source: result?.source ?? null,
      approximate: Boolean(result?.approximate),
      activeIndex: lastActiveIndex,
      lineCount: lines.length,
      button: Boolean(button && button.isConnected),
      playerBarButton: Boolean(playerBarButton && playerBarButton.isConnected),
      panel: panelInDom,
    };
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    loadToken += 1;
    abortLoad();
    if (debounceTimer != null) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    stopTickTimer();
    setOpenRootClass(null, false);
    try {
      doc?.querySelectorAll?.('.ymc-lyrics-open').forEach((el) => el.classList.remove('ymc-lyrics-open'));
    } catch { /* ignore */ }
    try { observer?.disconnect(); } catch { /* ignore */ }
    observer = null;
    button?.remove();
    playerBarButton?.remove();
    panel?.remove();
    button = null;
    playerBarButton = null;
    panel = null;
    listEl = null;
    scrollEl = null;
    statusEl = null;
    noteEl = null;
    sourceEl = null;
    lineEls = [];
    doc?.getElementById?.(LYRICS_STYLE_ID)?.remove();
  }

  ensureStyle();
  refresh();
  try {
    const MutationObserverCtor = win?.MutationObserver ?? globalThis.MutationObserver;
    if (typeof MutationObserverCtor === 'function' && doc?.body) {
      observer = new MutationObserverCtor(() => {
        if (!destroyed) scheduleRefresh();
      });
      observer.observe(doc.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['disabled', 'aria-hidden', 'data-disabled'],
      });
    }
  } catch {
    observer = null;
  }
  const initialTrack = typeof getTrack === 'function' ? getTrack() : null;
  if (initialTrack && !destroyed) onTrackChange(initialTrack);

  return {
    onTrackChange,
    retry,
    toggle,
    tick,
    refresh,
    getState,
    destroy,
  };
}
