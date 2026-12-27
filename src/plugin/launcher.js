// Sidebar launcher: an app-style menu item in the Yandex Music sidebar (right under the
// pinned "Классика" playlist by default) that opens the Customizer panel. The visual style is
// borrowed from the app's own navigation items at mount time, so it follows app updates and
// light/dark themes without hard-coding the hashed CSS-module classes.

export const LAUNCHER_ATTR = 'data-ymc-launcher';
export const LAUNCHER_STYLE_ID = 'ymc-launcher';
export const LAUNCHER_LABEL = 'Dissonance';
export const LAUNCHER_SUB = 'Customizer';

export const LAUNCHER_CSS = `
[data-ymc-launcher]{margin:0;padding:0;list-style:none;}
[data-ymc-launcher] .ymc-launcher-btn{width:100%;margin:0;border:0;cursor:pointer;font-family:inherit;text-align:left;-webkit-appearance:none;appearance:none;padding-top:6px;padding-bottom:6px;height:48px;}
[data-ymc-launcher] .ymc-launcher-icon{display:flex;align-items:center;justify-content:center;flex:none;width:24px;height:24px;}
[data-ymc-launcher] .ymc-launcher-icon svg{display:block;width:24px;height:24px;}
[data-ymc-launcher] .ymc-launcher-text{display:flex;flex-direction:column;justify-content:center;line-height:1.05;min-width:0;}
[data-ymc-launcher] .ymc-launcher-title{font-size:14px;font-weight:500;line-height:18px;color:inherit;}
[data-ymc-launcher] .ymc-launcher-sub{font-size:11px;font-weight:500;line-height:13px;opacity:.72;color:inherit;}
[data-ymc-launcher].is-fallback .ymc-launcher-btn{display:flex;align-items:center;border-radius:24px;background:transparent;color:rgba(255,255,255,.55);transition:background-color .2s,color .2s;padding-left:12px;padding-right:24px;}
[data-ymc-launcher].is-fallback .ymc-launcher-btn:hover{color:#ffffff;background:rgba(255,255,255,.08);}
[data-ymc-launcher].is-fallback .ymc-launcher-btn:active{background:rgba(255,255,255,.12);}
[data-ymc-launcher].is-fallback .ymc-launcher-text{margin-left:12px;}
body.ym-light-theme [data-ymc-launcher].is-fallback .ymc-launcher-btn{color:rgba(0,0,0,.55);}
body.ym-light-theme [data-ymc-launcher].is-fallback .ymc-launcher-btn:hover{color:#000000;background:rgba(0,0,0,.06);}
`;

function normalizeText(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
}

function isClassicPin(pin) {
  const title = pin.querySelector?.('[data-test-id="PIN_TITLE"]');
  if (title) return normalizeText(title.textContent) === 'классика';
  return normalizeText(pin.textContent).startsWith('классика');
}

/**
 * Finds where the launcher should be inserted: right after the "Классика" pinned playlist,
 * otherwise after the last pinned playlist, otherwise after the "Коллекция" menu item.
 * Returns `{ container, after }` or null when the app sidebar is not rendered yet.
 */
export function findLauncherAnchor(doc = globalThis.document) {
  const sidebar = doc?.querySelector?.('aside[class*="Navbar_root"]');
  if (!sidebar) return null;

  const pins = [...sidebar.querySelectorAll('[data-test-id="PIN_ITEM"]')];
  const classic = pins.find(isClassicPin) ?? null;
  const pinAnchor = classic ?? pins[pins.length - 1] ?? null;
  if (pinAnchor?.parentElement) {
    return { container: pinAnchor.parentElement, after: pinAnchor };
  }

  const navItems = [...sidebar.querySelectorAll('a, button')];
  const collection = navItems.find((el) => normalizeText(el.textContent) === 'коллекция');
  const navAnchor = collection?.closest?.('li') ?? null;
  if (navAnchor?.parentElement) {
    return { container: navAnchor.parentElement, after: navAnchor };
  }
  return null;
}

function findNavDonor(sidebar) {
  if (!sidebar) return null;
  const links = [...sidebar.querySelectorAll('a[class]')];
  return links.find((link) => /_item_/.test(link.className)
    && link.querySelector('[class*="iconContainer"]')
    && link.querySelector('[class*="textContainer"]')) ?? null;
}

/** Builds the theme-aware D mark (monochrome glyph like the app nav icons + accent dot). */
export function launcherIconHtml() {
  return '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">'
    + '<path fill="currentColor" d="M5 3.2h5.6c4.5 0 7.6 3.4 7.6 8.8s-3.1 8.8-7.6 8.8H5V3.2Zm3.6 3v11.6h1.9c2.5 0 4.1-2.1 4.1-5.8s-1.6-5.8-4.1-5.8H8.6Z"/>'
    + '<circle cx="20.2" cy="5.2" r="2.1" fill="var(--ymc-launcher-accent,#2563eb)"/>'
    + '</svg>';
}

export function buildLauncherElement(doc, { onToggle = null, accent = null } = {}) {
  const wrap = doc.createElement('div');
  wrap.className = 'ymc-launcher';
  wrap.setAttribute('role', 'listitem');
  wrap.setAttribute(LAUNCHER_ATTR, '');
  if (accent) wrap.style.setProperty('--ymc-launcher-accent', accent);

  const sidebar = doc.querySelector('aside[class*="Navbar_root"]');
  const donor = findNavDonor(sidebar);
  const iconDonor = donor?.querySelector('[class*="iconContainer"]');
  const textDonor = donor?.querySelector('[class*="textContainer"]');
  if (!donor) wrap.classList.add('is-fallback');

  const button = doc.createElement('button');
  button.type = 'button';
  button.className = `${donor ? `${donor.className} ` : ''}ymc-launcher-btn`;
  button.setAttribute('aria-label', 'Dissonance Customizer — открыть настройки');
  button.title = 'Dissonance Customizer · Ctrl+Shift+Y';

  const iconBox = doc.createElement('div');
  iconBox.className = `${iconDonor ? `${iconDonor.className} ` : ''}ymc-launcher-icon`;
  iconBox.innerHTML = launcherIconHtml();

  const textBox = doc.createElement('div');
  textBox.className = `${textDonor ? `${textDonor.className} ` : ''}ymc-launcher-text`;
  const title = doc.createElement('span');
  title.className = 'ymc-launcher-title';
  title.textContent = LAUNCHER_LABEL;
  const sub = doc.createElement('span');
  sub.className = 'ymc-launcher-sub';
  sub.textContent = LAUNCHER_SUB;
  textBox.append(title, sub);

  button.append(iconBox, textBox);
  button.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    onToggle?.();
  });
  wrap.append(button);
  return wrap;
}

/**
 * Keeps one launcher in the app sidebar. React re-renders the sidebar on navigation and pin
 * changes, so a MutationObserver re-inserts the same element whenever it is moved or removed.
 */
export function createSidebarLauncher({
  doc = globalThis.document,
  onToggle = null,
  getAccent = null,
  debounceMs = 120,
} = {}) {
  let element = null;
  let observer = null;
  let timer = null;
  let destroyed = false;

  const isInPlace = (target) => Boolean(element
    && element.parentElement === target.container
    && element.previousElementSibling === target.after);

  function readAccent() {
    try { return getAccent ? getAccent() : null; } catch { return null; }
  }

  function ensure() {
    if (destroyed || !doc?.body) return null;
    const target = findLauncherAnchor(doc);
    const existing = doc.querySelector(`[${LAUNCHER_ATTR}]`);
    if (!target) {
      existing?.remove();
      return null;
    }
    if (!element) {
      element = buildLauncherElement(doc, { onToggle, accent: readAccent() });
    }
    if (!isInPlace(target)) {
      target.container.insertBefore(element, target.after.nextSibling);
    }
    if (existing && existing !== element) existing.remove();
    return element;
  }

  function schedule() {
    if (destroyed || timer) return;
    timer = setTimeout(() => {
      timer = null;
      ensure();
    }, debounceMs);
    timer?.unref?.();
  }

  ensure();
  try {
    const MutationObserverCtor = doc?.defaultView?.MutationObserver ?? globalThis.MutationObserver;
    if (typeof MutationObserverCtor === 'function' && doc?.body) {
      observer = new MutationObserverCtor(() => {
        if (!destroyed) schedule();
      });
      observer.observe(doc.body, { childList: true, subtree: true });
    }
  } catch {
    observer = null;
  }

  return {
    ensure,
    get element() { return element; },
    destroy() {
      destroyed = true;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      try { observer?.disconnect(); } catch { /* ignore */ }
      observer = null;
      element?.remove();
      element = null;
    },
  };
}
