import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeLyricsText, lyricsCacheKey, parseLrc, parsePlainLyrics, estimateTimings,
  rankCandidates, pickLineIndex, estimatePlaybackMs,
} from '../../src/plugin/lyrics.js';

test('parseLrc parses timestamps, fractions, multiple stamps, metadata and offset', () => {
  const lrc = '[ar:Artist]\n[offset:500]\n[00:10.00]Первая строка\n[00:12.5]Вторая\n[00:20.00][01:05.25]Припев <00:21.00>слово\n\n[00:30.00]\n';
  const parsed = parseLrc(lrc);
  assert.equal(parsed.synced, true);
  assert.equal(parsed.offsetMs, 500);
  assert.deepEqual(parsed.lines, [
    { timeMs: 9500, text: 'Первая строка' },
    { timeMs: 12000, text: 'Вторая' },
    { timeMs: 19500, text: 'Припев слово' },
    { timeMs: 64750, text: 'Припев слово' },
  ]);
});

test('parseLrc returns synced false for text without timestamps', () => {
  assert.deepEqual(parseLrc('просто текст\nбез таймкодов'), { synced: false, offsetMs: 0, lines: [] });
  const positiveOffset = parseLrc('[offset:200]\n[00:00.10]рано');
  assert.equal(positiveOffset.lines[0].timeMs, 0);
});

test('parsePlainLyrics splits lines and drops blanks', () => {
  assert.deepEqual(parsePlainLyrics(' a \r\n\r\n b \n  c  '), ['a', 'b', 'c']);
});

test('estimateTimings spaces lines inside the track', () => {
  const timed = estimateTimings(['a'.repeat(20), 'b'.repeat(40)], 200);
  assert.deepEqual(timed, [
    { timeMs: 8000, text: 'a'.repeat(20) },
    { timeMs: 70000, text: 'b'.repeat(40) },
  ]);
  assert.deepEqual(estimateTimings(['a', 'b'], null), [{ timeMs: null, text: 'a' }, { timeMs: null, text: 'b' }]);
});

test('lyricsCacheKey normalizes artist and title and ignores parentheticals', () => {
  const a = lyricsCacheKey({ artist: 'SODA LUV', title: 'ЯЛРС (prod. by YG Woods, 8keey)' });
  const b = lyricsCacheKey({ artist: 'soda luv', title: 'Ялрс' });
  assert.equal(a, 'soda luv|ялрс');
  assert.equal(a, b);
  assert.equal(normalizeLyricsText('Ёжик, feat. Кто-то [Remix]!'), 'ежик кто то');
});

test('rankCandidates prefers same title, matching artist and duration', () => {
  const track = { artist: 'SODA LUV', title: 'ЯЛРС' };
  const good = { trackName: 'ЯЛРС', artistName: 'SODA LUV', duration: 130 };
  const wrongDur = { trackName: 'ЯЛРС', artistName: 'SODA LUV', duration: 170 };
  const other = { trackName: 'Другая песня', artistName: 'SODA LUV', duration: 130 };
  const ranked = rankCandidates([wrongDur, other, good], track, 130);
  assert.equal(ranked.length, 2);
  assert.equal(ranked[0], good);
  assert.equal(ranked[1], wrongDur);
});

test('pickLineIndex returns last started line and -1 before the first', () => {
  const lines = [{ timeMs: 5000, text: 'a' }, { timeMs: 10500, text: 'b' }, { timeMs: null, text: 'c' }];
  assert.equal(pickLineIndex(lines, 4999), -1);
  assert.equal(pickLineIndex(lines, 5000), 0);
  assert.equal(pickLineIndex(lines, 10500), 1);
  assert.equal(pickLineIndex(lines, 999999), 1);
  assert.equal(pickLineIndex([], 1000), -1);
});

test('estimatePlaybackMs interpolates between ticks, caps at a second and pauses', () => {
  assert.equal(estimatePlaybackMs({ timeMs: 10000, at: 1000, playing: true }, 1500), 10500);
  assert.equal(estimatePlaybackMs({ timeMs: 10000, at: 1000, playing: true }, 5000), 11000);
  assert.equal(estimatePlaybackMs({ timeMs: 10000, at: 1000, playing: false }, 5000), 10000);
  assert.equal(estimatePlaybackMs({ timeMs: 10000, at: 1000, playing: true }, 500), 10000);
});
