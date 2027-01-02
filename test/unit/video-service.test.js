import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import {
  buildTranscodeVideoFilter,
  chooseTargetFps,
  createVideoService,
  friendlyYouTubeError,
  isYouTubeUrl,
  parseFfmpegProgressLine,
  parseMediaProbe,
  parseYtDlpPercent,
  sanitizeVideoName,
} from '../../src/host/videoService.js';

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function fakeSpawnFactory() {
  return () => {
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.kill = () => {};
    return child;
  };
}

function makeFakeSpawn(log = {}) {
  return (exe, args, options) => {
    const child = fakeSpawnFactory()(exe, args, options);
    const exeName = path.basename(String(exe));
    process.nextTick(() => {
      try {
        if (exeName === 'yt-dlp.exe') {
          const outIndex = args.indexOf('-o');
          const template = outIndex >= 0 ? args[outIndex + 1] : path.join(os.tmpdir(), 'source.%(ext)s');
          const sourcePath = template.replace('%(ext)s', 'mp4');
          fs.writeFileSync(sourcePath, 'fake-downloaded-video');
          fs.writeFileSync(sourcePath.replace(/source\.mp4$/, 'source.info.json'), JSON.stringify({ title: 'YouTube Clip' }));
          child.stdout.write('[download]  50.0% of 10.00MiB at 1.00MiB/s\n');
          child.stdout.write('[download] 100% of 10.00MiB\n');
        } else if (args.includes('-vf')) {
          const outPath = args[args.length - 1];
          child.stdout.write('out_time_us=2000000\nprogress=continue\n');
          child.stdout.write('out_time_us=8000000\nprogress=end\n');
          fs.writeFileSync(outPath, log.outputContent ?? 'fake-transcoded-video');
        } else if (args.includes('-i')) {
          child.stderr.write('Duration: 00:00:08.00, start: 0.000000, bitrate: 1 kb/s\n');
          child.stderr.write('Stream #0:0: Video: h264 (High), yuv420p(progressive), 1280x720, 25 fps, 25 tbr, 1k tbn\n');
        }
      } catch (error) {
        child.stderr.write(String(error));
        child.stdout.end();
        child.stderr.end();
        setImmediate(() => child.emit('close', 1, null));
        return;
      }
      child.stdout.end();
      child.stderr.end();
      setImmediate(() => child.emit('close', exeName === 'ffmpeg.exe' && !args.includes('-vf') ? 1 : 0, null));
    });
    return child;
  };
}

test('video service helpers validate URLs, file names, probe data and progress', () => {
  assert.equal(isYouTubeUrl('https://youtu.be/SFYikVRVV1Q?si=x'), true);
  assert.equal(isYouTubeUrl('https://www.youtube.com/watch?v=x'), true);
  assert.equal(isYouTubeUrl('https://music.youtube.com/watch?v=x'), true);
  assert.equal(isYouTubeUrl('http://youtube.com/shorts/abc'), true);
  assert.equal(isYouTubeUrl('https://vimeo.com/123'), false);
  assert.equal(isYouTubeUrl('https://youtube.com.evil.example/watch?v=x'), false);
  assert.equal(isYouTubeUrl('javascript:alert(1)'), false);
  assert.equal(isYouTubeUrl('not a url'), false);

  assert.equal(sanitizeVideoName('My: clip?<1>.mp4'), 'My clip 1');
  assert.equal(sanitizeVideoName('CON.mp4'), 'CON-video');
  assert.equal(sanitizeVideoName('', 'fallback'), 'fallback');
  assert.ok(sanitizeVideoName('a'.repeat(200)).length <= 100);

  const probe = parseMediaProbe([
    'Input #0, mov,mp4, from x',
    '  Duration: 00:02:09.40, start: 0.000000, bitrate: 4814 kb/s',
    '  Stream #0:0: Video: h264 (High), yuv420p(progressive), 1536x1152 [SAR 1:1 DAR 4:3], 25 fps, 25 tbr',
  ].join('\n'));
  assert.equal(probe.durationSec, 129.4);
  assert.equal(probe.width, 1536);
  assert.equal(probe.height, 1152);
  assert.equal(probe.fps, 25);
  assert.equal(chooseTargetFps(25), 25);
  assert.equal(chooseTargetFps(29.97), 30);
  assert.equal(chooseTargetFps(60), 30);
  assert.equal(chooseTargetFps(NaN), 30);
  const filter = buildTranscodeVideoFilter(25);
  assert.match(filter, /^fps=25,scale=w='min\(iw,1920\)':h='min\(ih,1080\)':force_original_aspect_ratio=decrease:force_divisible_by=2:flags=lanczos$/);

  assert.equal(parseYtDlpPercent('[download]  42.5% of 10MiB'), 42.5);
  assert.equal(parseYtDlpPercent('[download] 100% of 10MiB'), 100);
  assert.equal(parseYtDlpPercent('no progress'), null);
  assert.equal(parseFfmpegProgressLine('out_time_us=1500000'), 1500000);
  assert.equal(parseFfmpegProgressLine('out_time_ms=2500000'), 2500000);
  assert.equal(parseFfmpegProgressLine('progress=continue'), null);

  assert.match(friendlyYouTubeError('ERROR: Sign in to confirm your age'), /возраст/);
  assert.match(friendlyYouTubeError('Private video'), /недоступно/);
  assert.match(friendlyYouTubeError('last line here'), /last line here/);
});

test('video service uploads, transcodes into project/videos, serves and reveals the result', async () => {
  const rootDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'ymc-video-service-'));
  const toolsDir = path.join(rootDir, 'tools');
  await fsp.mkdir(toolsDir, { recursive: true });
  fs.writeFileSync(path.join(toolsDir, 'ffmpeg.exe'), 'fake');
  fs.writeFileSync(path.join(toolsDir, 'yt-dlp.exe'), 'fake');
  let revealed = null;
  const service = createVideoService({
    rootDir,
    toolsDir,
    spawnImpl: makeFakeSpawn(),
    openExplorer: (filePath) => { revealed = filePath; return true; },
    log: () => {},
  });
  try {
    const info = await service.start();
    assert.ok(info.port > 0);
    assert.equal(info.outputFolder, 'videos');
    assert.ok(info.token);
    const base = `http://127.0.0.1:${info.port}`;
    const tokenQuery = `token=${encodeURIComponent(info.token)}`;

    const health = await fetch(`${base}/health?${tokenQuery}`);
    assert.equal(health.status, 200);
    const healthJson = await health.json();
    assert.equal(healthJson.ok, true);
    assert.equal(healthJson.ffmpeg, true);
    assert.equal(healthJson.ytdlp, true);

    const forbidden = await fetch(`${base}/health?token=wrong`);
    assert.equal(forbidden.status, 403);

    const badUrl = await fetch(`${base}/jobs/url?${tokenQuery}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'https://vimeo.com/123' }),
    });
    assert.equal(badUrl.status, 400);
    assert.match((await badUrl.json()).error, /YouTube/);

    const upload = await fetch(`${base}/jobs/file?${tokenQuery}&name=${encodeURIComponent('clip.mp4')}`, {
      method: 'POST',
      headers: { 'Content-Type': 'video/mp4' },
      body: Buffer.from('fake input bytes'),
    });
    assert.equal(upload.status, 202);
    const uploadJson = await upload.json();
    assert.ok(uploadJson.id);
    let job = null;
    for (let i = 0; i < 100; i += 1) {
      await delay(20);
      job = await (await fetch(`${base}/jobs/${uploadJson.id}?${tokenQuery}`)).json();
      if (job.state === 'done' || job.state === 'error') break;
    }
    assert.equal(job.state, 'done', job.error);
    assert.equal(job.folder, 'videos');
    assert.equal(job.outputName, 'clip.mp4');
    assert.equal(job.progress, 100);
    assert.equal(job.sizeBytes, Buffer.byteLength('fake-transcoded-video'));
    const outputPath = path.join(rootDir, 'videos', 'clip.mp4');
    assert.equal(fs.readFileSync(outputPath, 'utf8'), 'fake-transcoded-video');

    const output = await fetch(`${base}/jobs/${uploadJson.id}/output?${tokenQuery}`);
    assert.equal(output.status, 200);
    assert.equal(output.headers.get('content-type'), 'video/mp4');
    assert.equal(await output.text(), 'fake-transcoded-video');

    const reveal = await fetch(`${base}/jobs/${uploadJson.id}/reveal?${tokenQuery}`, { method: 'POST' });
    assert.equal(reveal.status, 200);
    assert.equal(revealed, outputPath);

    // YouTube URL job uses yt-dlp title for the output name.
    const urlStart = await fetch(`${base}/jobs/url?${tokenQuery}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'https://youtu.be/SFYikVRVV1Q' }),
    });
    assert.equal(urlStart.status, 202);
    const urlJson = await urlStart.json();
    let urlJob = null;
    for (let i = 0; i < 150; i += 1) {
      await delay(20);
      urlJob = await (await fetch(`${base}/jobs/${urlJson.id}?${tokenQuery}`)).json();
      if (urlJob.state === 'done' || urlJob.state === 'error') break;
    }
    assert.equal(urlJob.state, 'done', urlJob.error);
    assert.equal(urlJob.outputName, 'YouTube Clip.mp4');
    assert.ok(fs.existsSync(path.join(rootDir, 'videos', 'YouTube Clip.mp4')));

    // Second clip with the same name gets a numeric suffix instead of overwriting.
    const upload2 = await fetch(`${base}/jobs/file?${tokenQuery}&name=clip.mp4`, {
      method: 'POST',
      headers: { 'Content-Type': 'video/mp4' },
      body: Buffer.from('another clip'),
    });
    assert.equal(upload2.status, 202);
    const upload2Json = await upload2.json();
    let job2 = null;
    for (let i = 0; i < 100; i += 1) {
      await delay(20);
      job2 = await (await fetch(`${base}/jobs/${upload2Json.id}?${tokenQuery}`)).json();
      if (job2.state === 'done' || job2.state === 'error') break;
    }
    assert.equal(job2.state, 'done', job2.error);
    assert.equal(job2.outputName, 'clip-2.mp4');
  } finally {
    await service.close();
    await fsp.rm(rootDir, { recursive: true, force: true });
  }
});
