export const PLAYER_MARKUP_SELECTOR = 'input[aria-label="Управление таймкодом"], [class*="FullscreenPlayerDesktop_root"]';

export function hasPlayerMarkup(doc) {
  return Boolean(doc?.querySelector?.(PLAYER_MARKUP_SELECTOR));
}

export function normalizeLyricsText(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/\b(?:feat\b\.?|ft\.)/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function lyricsCacheKey(track) {
  return `${normalizeLyricsText(track?.artist)}|${normalizeLyricsText(track?.title)}`;
}

function fractionToMs(fraction) {
  if (!fraction) return 0;
  return Number(fraction.padEnd(3, '0'));
}

export function parseLrc(text) {
  const lines = [];
  let offsetMs = 0;
  for (const raw of String(text ?? '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const match = /^((?:\[[^\]]+\])+)\s*(.*)$/.exec(line);
    if (!match) continue;
    const tags = match[1]
      .match(/\[[^\]]+\]/g)
      .map((tag) => tag.slice(1, -1).trim());
    const times = [];
    for (const tag of tags) {
      const offset = /^offset:\s*([+-]?\d+)$/i.exec(tag);
      if (offset) {
        offsetMs = Number(offset[1]);
        continue;
      }
      const time = /^(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?$/.exec(tag);
      if (!time) continue;
      times.push(Number(time[1]) * 60000 + Number(time[2]) * 1000 + fractionToMs(time[3]));
    }
    if (!times.length) continue;
    const lineText = match[2].replace(/<[^>]+>/g, '').trim();
    if (!lineText) continue;
    for (const timeMs of times) lines.push({ timeMs, text: lineText });
  }
  const adjusted = lines.map((line) => ({
    timeMs: Math.max(0, line.timeMs - offsetMs),
    text: line.text,
  }));
  adjusted.sort((a, b) => a.timeMs - b.timeMs);
  return { synced: adjusted.length > 0, offsetMs, lines: adjusted };
}

export function parsePlainLyrics(text) {
  return String(text ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

export function estimateTimings(lines, durationSec) {
  const list = Array.isArray(lines) ? lines : [];
  if (!(durationSec > 0)) return list.map((text) => ({ timeMs: null, text }));
  const durationMs = Math.round(durationSec * 1000);
  const start = Math.min(8000, Math.round(durationMs * 0.08));
  const end = durationMs - Math.min(6000, Math.round(durationMs * 0.06));
  const span = Math.max(0, end - start);
  const weights = list.map((text) => Math.max(12, String(text).length));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let acc = 0;
  return list.map((text, i) => {
    const timeMs = Math.round(start + span * acc / total);
    acc += weights[i];
    return { timeMs, text };
  });
}

function toTokens(normalized) {
  return new Set(normalized ? normalized.split(' ').filter(Boolean) : []);
}

function tokenScore(a, b) {
  if (!a.size || !b.size) return 0;
  let common = 0;
  for (const token of a) {
    if (b.has(token)) common += 1;
  }
  return common / (a.size + b.size - common);
}

function nameScore(trackName, candidateName) {
  if (trackName && trackName === candidateName) return 1;
  if (!trackName || !candidateName) return 0;
  if (trackName.includes(candidateName) || candidateName.includes(trackName)) return 0.8;
  return tokenScore(toTokens(trackName), toTokens(candidateName));
}

function artistScore(trackArtist, candidateArtist) {
  if (!trackArtist || !candidateArtist) return 0;
  if (trackArtist === candidateArtist) return 1;
  return tokenScore(toTokens(trackArtist), toTokens(candidateArtist));
}

function durationScore(trackDuration, candidateDuration) {
  if (!Number.isFinite(trackDuration) || !Number.isFinite(candidateDuration)) return 0.5;
  const diff = Math.abs(candidateDuration - trackDuration);
  if (diff <= 1.5) return 1;
  if (diff <= 3) return 0.7;
  if (diff <= 6) return 0.35;
  return 0;
}

export function rankCandidates(candidates, track, durationSec) {
  const list = Array.isArray(candidates) ? candidates : [];
  const trackName = normalizeLyricsText(track?.title);
  const trackArtist = normalizeLyricsText(track?.artist);
  const scored = [];
  for (const candidate of list) {
    if (!candidate || typeof candidate !== 'object') continue;
    const name = nameScore(trackName, normalizeLyricsText(candidate.trackName));
    if (name < 0.5) continue;
    const artist = artistScore(trackArtist, normalizeLyricsText(candidate.artistName));
    const duration = durationScore(durationSec, candidate.duration);
    scored.push({ candidate, score: 60 * name + 25 * artist + 15 * duration });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.map((entry) => entry.candidate);
}

export function pickLineIndex(lines, timeMs) {
  if (!Array.isArray(lines)) return -1;
  let best = -1;
  let bestTime = -Infinity;
  for (let i = 0; i < lines.length; i += 1) {
    const lineTime = lines[i]?.timeMs;
    if (typeof lineTime !== 'number' || !Number.isFinite(lineTime)) continue;
    if (lineTime <= timeMs && lineTime >= bestTime) {
      best = i;
      bestTime = lineTime;
    }
  }
  return best;
}

export function estimatePlaybackMs({ timeMs, at, playing }, now) {
  return timeMs + (playing ? Math.min(1000, Math.max(0, now - at)) : 0);
}
