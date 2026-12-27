// Sidebar launcher: an app-style menu item in the Yandex Music sidebar (right after
// "Коллекция" in the main menu list, above the pinned "Классика" playlist) that opens the
// Customizer panel. The visual style is borrowed from the app's own navigation items at mount
// time, so it follows app updates and light/dark themes without hard-coding the hashed
// CSS-module classes.

export const LAUNCHER_ATTR = 'data-ymc-launcher';
export const LAUNCHER_STYLE_ID = 'ymc-launcher';
export const LAUNCHER_LABEL = 'Dissonance';

export const LAUNCHER_CSS = `
[data-ymc-launcher]{margin:0;padding:0;list-style:none;}
[data-ymc-launcher].is-nav{margin-top:12px;margin-bottom:-8px;}
[class*="PinsList_content"]>[data-ymc-launcher]{margin-left:6px;margin-right:-6px;}
[data-ymc-launcher] .ymc-launcher-btn{box-sizing:border-box;width:100%;height:48px;margin:0;padding:12px 24px 12px 12px;border:0;cursor:pointer;font-family:inherit;text-align:left;-webkit-appearance:none;appearance:none;}
[data-ymc-launcher] .ymc-launcher-icon{display:flex;align-items:center;justify-content:center;flex:none;width:24px;height:24px;}
[data-ymc-launcher] .ymc-launcher-icon svg{display:block;width:24px;height:24px;}
[data-ymc-launcher] .ymc-launcher-text{display:flex;align-items:center;min-width:0;margin-left:12px;white-space:nowrap;overflow:hidden;}
[data-ymc-launcher] .ymc-launcher-title{font-size:14px;font-weight:500;line-height:20px;color:inherit;}
[data-ymc-launcher].is-fallback .ymc-launcher-btn{display:flex;align-items:center;border-radius:24px;background:transparent;color:rgba(255,255,255,.55);transition:background-color .2s,color .2s;}
[data-ymc-launcher].is-fallback .ymc-launcher-btn:hover{color:#ffffff;background:rgba(255,255,255,.08);}
[data-ymc-launcher].is-fallback .ymc-launcher-btn:active{background:rgba(255,255,255,.12);}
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

// Our own launcher can sit right after the anchor; never treat it as the insertion point
// (otherwise ensure() would keep re-inserting the element before itself on every mutation).
function nextSiblingSkippingLauncher(el) {
  let next = el?.nextElementSibling ?? null;
  while (next && next.hasAttribute?.(LAUNCHER_ATTR)) next = next.nextElementSibling;
  return next;
}

/**
 * Finds where the launcher should be inserted. Primary place is the main navigation list right
 * after the "Коллекция" item — there it inherits the same 4 px row gaps as «Поиск» / «Моя
 * волна» / «Концерты» and sits right above the pinned playlists block with «Классика».
 * Fallbacks: above «Классика» inside the pinned list, above the first pin, or the end of the
 * first nav list. Returns `{ container, before }` (`before === null` means append) or null.
 */
export function findLauncherAnchor(doc = globalThis.document) {
  const sidebar = doc?.querySelector?.('aside[class*="Navbar_root"]');
  if (!sidebar) return null;

  const navItems = [...sidebar.querySelectorAll('a, button')];
  const collection = navItems.find((el) => normalizeText(el.textContent) === 'коллекция');
  const collectionLi = collection?.closest?.('li') ?? null;
  const navList = collectionLi?.parentElement ?? null;
  if (navList && collectionLi) {
    return { container: navList, before: nextSiblingSkippingLauncher(collectionLi) };
  }

  const pins = [...sidebar.querySelectorAll('[data-test-id="PIN_ITEM"]')];
  const classic = pins.find(isClassicPin) ?? null;
  const pinBefore = classic ?? pins[0] ?? null;
  if (pinBefore?.parentElement) {
    return { container: pinBefore.parentElement, before: pinBefore };
  }

  const anyList = sidebar.querySelector('ol, ul');
  if (anyList) return { container: anyList, before: null };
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

export function buildLauncherElement(doc, { onToggle = null, accent = null, tag = 'div' } = {}) {
  const wrap = doc.createElement(tag);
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
  textBox.append(title);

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
  onLayout = null,
  debounceMs = 120,
} = {}) {
  let element = null;
  let observer = null;
  let timer = null;
  let destroyed = false;

  const isInPlace = (target) => Boolean(element
    && element.parentElement === target.container
    && element.nextElementSibling === target.before);

  function readAccent() {
    try { return getAccent ? getAccent() : null; } catch { return null; }
  }

  function ensure() {
    if (destroyed || !doc?.body) return null;
    const target = findLauncherAnchor(doc);
    const existing = doc.querySelector(`[${LAUNCHER_ATTR}]`);
    if (!target) {
      existing?.remove();
      onLayout?.();
      return null;
    }
    if (!element) {
      const tag = /^(UL|OL)$/.test(target.container.tagName) ? 'li' : 'div';
      element = buildLauncherElement(doc, { onToggle, accent: readAccent(), tag });
    }
    element.classList.toggle('is-nav', /^(UL|OL)$/.test(target.container.tagName));
    if (!isInPlace(target)) {
      target.container.insertBefore(element, target.before ?? null);
    }
    if (existing && existing !== element) existing.remove();
    onLayout?.();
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
