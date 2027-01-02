import { JSDOM } from 'jsdom';
import 'fake-indexeddb/auto';

export class MemoryStorage {
  constructor(initial = {}) {
    this.map = new Map(Object.entries(initial));
  }
  getItem(key) {
    return this.map.has(key) ? this.map.get(key) : null;
  }
  setItem(key, value) {
    this.map.set(key, String(value));
  }
  removeItem(key) {
    this.map.delete(key);
  }
}

export function createTestEnv({
  html = '<div id="app"><button aria-label="Плеер">ok</button></div>',
  storage = new MemoryStorage(),
  fakeImageDimensions = { width: 64, height: 32 },
  decodeFails = false,
} = {}) {
  const dom = new JSDOM(`<!doctype html><html><head></head><body>${html}</body></html>`, {
    url: 'https://music-application.test/',
    pretendToBeVisual: true,
  });
  const win = dom.window;
  const doc = win.document;
  // jsdom does not implement media playback; stub the methods so background <video> management
  // does not spam "Not implemented" errors into test output.
  const mediaProto = win.HTMLMediaElement?.prototype;
  if (mediaProto) {
    mediaProto.load = function load() {};
    mediaProto.play = function play() { return Promise.resolve(); };
    mediaProto.pause = function pause() {};
  }
  const urls = new Map();
  let urlSeq = 0;
  const revoked = [];
  const createObjectURL = (blob) => {
    const url = `blob:test-${++urlSeq}`;
    urls.set(url, blob);
    return url;
  };
  const revokeObjectURL = (url) => {
    revoked.push(url);
    urls.delete(url);
  };
  class FakeImage {
    set src(value) {
      this._src = value;
      this.naturalWidth = fakeImageDimensions.width;
      this.naturalHeight = fakeImageDimensions.height;
      queueMicrotask(() => {
        if (decodeFails) this.onerror?.();
        else this.onload?.();
      });
    }
    get src() {
      return this._src;
    }
  }
  const blurCalls = [];
  const blurFactory = async (blob, blurPx) => {
    blurCalls.push({ blob, blurPx });
    return new Blob(['blurred'], { type: 'image/webp' });
  };
  const deps = {
    doc,
    win,
    storage,
    idb: globalThis.indexedDB,
    ImageCtor: FakeImage,
    createObjectURL,
    revokeObjectURL,
    blurFactory,
  };
  return { dom, win, doc, storage, deps, urls, revoked, blurCalls, blurFactory };
}

export function pressKey(win, code, init = {}) {
  const event = new win.KeyboardEvent('keydown', {
    code,
    key: init.key ?? '',
    bubbles: true,
    cancelable: true,
    ...init,
  });
  (init.target ?? win.document.body).dispatchEvent(event);
  return event;
}

export function shadowOf(app) {
  return app.ui.getShadowRoot();
}

export function makeFile(_win, bytes, name = 'wall.png', type = 'image/png') {
  // Node's File is a full Blob implementation (arrayBuffer); jsdom's File lacks it.
  let parts;
  if (typeof bytes === 'string' || bytes instanceof Uint8Array || bytes instanceof ArrayBuffer) parts = [bytes];
  else if (Array.isArray(bytes) && bytes.every((n) => typeof n === 'number')) parts = [new Uint8Array(bytes)];
  else if (Array.isArray(bytes)) parts = bytes;
  else parts = [bytes];
  return new File(parts, name, { type });
}
