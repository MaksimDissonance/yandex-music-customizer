const PLAYER_IMAGE_SELECTOR = [
  '[class*="PlayerBar"] img[src*="avatars.yandex"]',
  '[class*="VibePlayerBar"] img[src*="avatars.yandex"]',
].join(', ');
const TRACK_LINK_SELECTOR = [
  '[class*="PlayerBar"] a[href*="trackId="]',
  '[class*="VibePlayerBar"] a[href*="trackId="]',
].join(', ');
const ARTIST_LINK_SELECTOR = [
  '[class*="PlayerBar"] a[href*="artistId="]',
  '[class*="VibePlayerBar"] a[href*="artistId="]',
].join(', ');

function collapse(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

function artworkWidth(art) {
  const fromSizes = /^(\d+)x(\d+)$/.exec(String(art?.sizes ?? '').trim());
  if (fromSizes) return Number(fromSizes[1]);
  const fromUrl = /\/(\d+)x(\d+)(?:$|\?)/.exec(String(art?.src ?? ''));
  if (fromUrl) return Number(fromUrl[1]);
  return 0;
}

function pickLargestArtwork(artwork) {
  if (!Array.isArray(artwork)) return null;
  let best = null;
  for (const art of artwork) {
    if (!art || typeof art.src !== 'string' || !art.src) continue;
    if (!best || artworkWidth(art) >= artworkWidth(best)) best = art;
  }
  return best;
}

function coverInfo(coverSrc) {
  if (!coverSrc) return { coverBase: null, coverFallbackUrl: null, coverUrl: null };
  let base = coverSrc;
  let coverUrl = coverSrc;
  if (/\/\d+x\d+$/.test(coverSrc)) {
    base = coverSrc.replace(/\/\d+x\d+$/, '');
    try {
      const host = new URL(base).hostname.toLowerCase();
      coverUrl = host.endsWith('avatars.yandex.net') ? `${base}/1000x1000` : coverSrc;
    } catch {
      coverUrl = coverSrc;
    }
  }
  return { coverBase: base, coverFallbackUrl: coverSrc, coverUrl };
}

function playerImageUrl(doc) {
  const img = doc?.querySelector?.(PLAYER_IMAGE_SELECTOR);
  if (!img) return null;
  return img.currentSrc || img.getAttribute?.('src') || img.src || null;
}

function trackKey({ artist, title, album, coverBase, trackId }) {
  if (trackId) return `id:${trackId}`;
  return [
    'ms',
    encodeURIComponent(artist),
    encodeURIComponent(title),
    encodeURIComponent(album),
    encodeURIComponent(coverBase || ''),
  ].join('|');
}

/**
 * Reads the currently playing track from Chromium Media Session metadata (available on
 * every route, including Vibe home) with a Player Bar DOM fallback. Returns a stable key
 * (artist/title/album/cover base), display names and a high-resolution cover URL.
 */
export function readCurrentTrack(doc, win = globalThis.window) {
  const metadata = win?.navigator?.mediaSession?.metadata ?? null;
  let title = collapse(metadata?.title);
  let artist = collapse(metadata?.artist);
  let album = collapse(metadata?.album);
  let trackId = null;

  const largestArtwork = pickLargestArtwork(metadata?.artwork);
  let coverSrc = largestArtwork?.src ?? null;

  if (!title) {
    const link = doc?.querySelector?.(TRACK_LINK_SELECTOR);
    if (link) {
      title = collapse(link.textContent) || collapse(link.getAttribute?.('aria-label')).replace(/^Трек\s+/, '');
      const href = link.getAttribute?.('href') || '';
      const match = /[?&]trackId=(\d+)/.exec(href);
      trackId = match?.[1] ?? null;
      if (!artist) artist = collapse(doc?.querySelector?.(ARTIST_LINK_SELECTOR)?.textContent);
    }
  }
  if (!title) return null;

  if (!coverSrc) coverSrc = playerImageUrl(doc);
  const cover = coverInfo(coverSrc);
  const key = trackKey({ artist, title, album, coverBase: cover.coverBase, trackId });

  return {
    key,
    title,
    artist,
    album,
    coverBase: cover.coverBase,
    coverUrl: cover.coverUrl,
    coverFallbackUrl: cover.coverFallbackUrl,
    trackId,
  };
}
