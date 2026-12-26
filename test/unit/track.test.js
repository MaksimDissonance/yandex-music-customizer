import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { readCurrentTrack } from '../../src/plugin/track.js';

function makeDoc(html = '') {
  return new JSDOM(`<!doctype html><html><body>${html}</body></html>`, { url: 'https://music-application.test/' }).window.document;
}

function mediaWin(metadata) {
  return { navigator: { mediaSession: metadata === undefined ? undefined : { metadata } } };
}

test('readCurrentTrack reads Media Session metadata and upgrades the largest artwork to 1000x1000', () => {
  const doc = makeDoc();
  const metadata = {
    title: 'её влюблённые глаза',
    artist: 'pyrokinesis',
    album: 'mea maxima culpa',
    artwork: [
      { src: 'https://avatars.yandex.net/get-music-content/1/c09bbdaf.a.35210577-3/40x40', sizes: '40x40' },
      { src: 'https://avatars.yandex.net/get-music-content/1/c09bbdaf.a.35210577-3/300x300', sizes: '300x300' },
      { src: 'https://avatars.yandex.net/get-music-content/1/c09bbdaf.a.35210577-3/400x400', sizes: '400x400' },
      { src: 'https://avatars.yandex.net/get-music-content/1/c09bbdaf.a.35210577-3/200x200', sizes: '200x200' },
    ],
  };
  const track = readCurrentTrack(doc, mediaWin(metadata));
  assert.equal(track.title, 'её влюблённые глаза');
  assert.equal(track.artist, 'pyrokinesis');
  assert.equal(track.album, 'mea maxima culpa');
  assert.match(track.key, /^ms\|/);
  assert.ok(track.key.includes('pyrokinesis'));
  assert.equal(track.coverFallbackUrl, metadata.artwork[2].src);
  assert.equal(track.coverUrl, 'https://avatars.yandex.net/get-music-content/1/c09bbdaf.a.35210577-3/1000x1000');

  const same = readCurrentTrack(doc, mediaWin(metadata));
  assert.equal(same.key, track.key, 'key is stable for the same track');

  const other = readCurrentTrack(doc, mediaWin({ ...metadata, title: 'Следующая песня' }));
  assert.notEqual(other.key, track.key, 'a different track gets a different key');

  const remaster = readCurrentTrack(doc, mediaWin({
    ...metadata,
    artwork: [{ src: 'https://avatars.yandex.net/get-music-content/1/other.a.35210577-3/400x400', sizes: '400x400' }],
  }));
  assert.notEqual(remaster.key, track.key, 'a different cover of the same title/artist is a different key');
});

test('readCurrentTrack falls back to the Player Bar DOM when Media Session metadata is absent', () => {
  const doc = makeDoc(`
    <section class="PlayerBarDesktopWithBackgroundProgressBar_root__bpmwN">
      <a class="Meta_albumLink__gASh6" href="/album/track?albumId=35210577&amp;trackId=135680433">её влюбленные глаза</a>
      <a class="Meta_link__IFDBA" href="/artist?artistId=5313769">pyrokinesis</a>
      <img class="PlayerBarDesktopWithBackgroundProgressBar_cover__MKmEt" src="https://avatars.yandex.net/get-music-content/15042045/c09bbdaf.a.35210577-3/100x100">
    </section>`);
  const track = readCurrentTrack(doc, mediaWin(undefined));
  assert.equal(track.key, 'id:135680433');
  assert.equal(track.title, 'её влюбленные глаза');
  assert.equal(track.artist, 'pyrokinesis');
  assert.equal(track.coverUrl, 'https://avatars.yandex.net/get-music-content/15042045/c09bbdaf.a.35210577-3/1000x1000');
  assert.equal(track.coverFallbackUrl, 'https://avatars.yandex.net/get-music-content/15042045/c09bbdaf.a.35210577-3/100x100');
});

test('readCurrentTrack uses the Vibe Player Bar cover when metadata has no artwork', () => {
  const doc = makeDoc(`
    <section class="VibePlayerBar_root__G3MOe">
      <a class="AlbumCover_link__5qqFN" href="/album?albumId=35210577" aria-label="Альбом mea maxima culpa">
        <img class="AlbumCover_cover__bif8b" src="https://avatars.yandex.net/get-music-content/15042045/c09bbdaf.a.35210577-3/400x400">
      </a>
      <div class="VibePlayerbarTimecodeContent_trackName__xElzm">её влюбленные глаза</div>
    </section>`);
  // Meta title comes from Media Session but artwork is empty; the cover is taken from the Vibe bar.
  const track = readCurrentTrack(doc, mediaWin({
    title: 'её влюбленные глаза',
    artist: 'pyrokinesis',
    album: 'mea maxima culpa',
    artwork: [],
  }));
  assert.equal(track.title, 'её влюбленные глаза');
  assert.equal(track.artist, 'pyrokinesis');
  assert.equal(track.coverFallbackUrl, 'https://avatars.yandex.net/get-music-content/15042045/c09bbdaf.a.35210577-3/400x400');
  assert.equal(track.coverUrl, 'https://avatars.yandex.net/get-music-content/15042045/c09bbdaf.a.35210577-3/1000x1000');
});

test('readCurrentTrack returns null when there is no track information', () => {
  const doc = makeDoc('<div>nothing playing</div>');
  assert.equal(readCurrentTrack(doc, mediaWin(undefined)), null);
  assert.equal(readCurrentTrack(doc, mediaWin({ title: '', artist: '', artwork: [] })), null);
});
