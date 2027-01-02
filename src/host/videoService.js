import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import crypto from 'node:crypto';
import { spawn as spawnChild } from 'node:child_process';

export const VIDEO_OUTPUT_FOLDER = 'videos';
export const MAX_UPLOAD_BYTES = 1024 * 1024 * 1024;
const VIDEO_EXTS = new Set(['.mp4', '.webm', '.mkv', '.mov', '.m4v', '.avi', '.flv', '.ts', '.3gp', '.ogv']);
const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'www.youtu.be',
]);

export function isYouTubeUrl(raw) {
  try {
    const url = new URL(String(raw ?? '').trim());
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
    return YOUTUBE_HOSTS.has(url.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function sanitizeVideoName(raw, fallback = 'video') {
  let name = String(raw ?? '')
    .replace(/\.(mp4|webm|mkv|mov|m4v|avi|flv|ts|3gp|ogv)$/i, '')
    .replace(/[<>:"/\\|?*\u0000-\u001f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/g, '');
  if (!name) name = fallback;
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(name)) name = `${name}-video`;
  if (name.length > 100) name = name.slice(0, 100).trim();
  return name;
}

export function parseMediaProbe(stderr) {
  const out = { durationSec: null, width: null, height: null, fps: null };
  const dur = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(String(stderr ?? ''));
  if (dur) out.durationSec = Number(dur[1]) * 3600 + Number(dur[2]) * 60 + Number(dur[3]);
  const videoLine = String(stderr ?? '').split(/\r?\n/).find((line) => /\bVideo:/.test(line)) ?? '';
  const dim = /(\d{2,5})x(\d{2,5})/.exec(videoLine);
  if (dim) {
    out.width = Number(dim[1]);
    out.height = Number(dim[2]);
  }
  const fps = /(\d+(?:\.\d+)?)\s*fps\b/.exec(videoLine);
  if (fps) out.fps = Number(fps[1]);
  return out;
}

export function chooseTargetFps(sourceFps) {
  if (!Number.isFinite(sourceFps) || sourceFps <= 0) return 30;
  if (sourceFps > 30.5) return 30;
  return Math.max(15, Math.round(sourceFps));
}

export function buildTranscodeVideoFilter(fps) {
  return `fps=${fps},scale=w='min(iw,1920)':h='min(ih,1080)':force_original_aspect_ratio=decrease:force_divisible_by=2:flags=lanczos`;
}

export function parseYtDlpPercent(line) {
  const match = /(\d+(?:\.\d+)?)%/.exec(String(line ?? ''));
  if (!match) return null;
  return Math.max(0, Math.min(100, Number(match[1])));
}

export function parseFfmpegProgressLine(line) {
  const match = /^(?:out_time_us|out_time_ms)=(\d+)/.exec(String(line ?? '').trim());
  if (!match) return null;
  return Number(match[1]);
}

export function friendlyYouTubeError(raw) {
  const text = String(raw ?? '');
  if (/Sign in to confirm your age|Войдите в свой аккаунт|возраст/i.test(text)) {
    return 'YouTube требует вход или подтверждение возраста. Скачай видео вручную и загрузи файл.';
  }
  if (/Sign in to confirm you.?re not a bot|not a bot|cookies/i.test(text)) {
    return 'YouTube запросил проверку «вы не робот». Попробуй позже или загрузи видеофайл.';
  }
  if (/Private video|Video unavailable|not available|доступн/i.test(text)) {
    return 'Видео недоступно на YouTube (удалено, приватное или с ограничениями).';
  }
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  return lines[lines.length - 1] || 'Не удалось скачать видео с YouTube.';
}

function safeExtension(name, contentType) {
  const fromName = path.extname(String(name ?? '')).toLowerCase();
  if (VIDEO_EXTS.has(fromName)) return fromName;
  const type = String(contentType ?? '').toLowerCase();
  if (type.includes('webm')) return '.webm';
  if (type.includes('matroska') || type.includes('mkv')) return '.mkv';
  if (type.includes('quicktime')) return '.mov';
  if (type.includes('mp4')) return '.mp4';
  return '.mp4';
}

function safeDownloadFilename(job) {
  const base = sanitizeVideoName(job.title || path.parse(job.sourceName || 'video').name || 'video');
  return `${base}.mp4`;
}

function splitLines(handler) {
  let buffer = '';
  return (chunk) => {
    buffer += String(chunk);
    let idx;
    while ((idx = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, idx).replace(/\r$/, '');
      buffer = buffer.slice(idx + 1);
      handler(line);
    }
    if (buffer.length > 8192) {
      handler(buffer);
      buffer = '';
    }
  };
}

function defaultOpenExplorer(filePath) {
  try {
    const child = spawnChild('explorer.exe', [`/select,${filePath}`], { detached: true, stdio: 'ignore', windowsHide: true });
    child.unref?.();
    return true;
  } catch {
    return false;
  }
}

export function createVideoService({
  rootDir,
  outputFolder = VIDEO_OUTPUT_FOLDER,
  toolsDir,
  tmpRoot = path.join(os.tmpdir(), 'ymc-video-jobs'),
  log = () => {},
  spawnImpl = spawnChild,
  fetchImpl = globalThis.fetch,
  openExplorer = defaultOpenExplorer,
  maxUploadBytes = MAX_UPLOAD_BYTES,
} = {}) {
  if (!rootDir) throw new Error('rootDir is required');
  const outputDir = path.join(rootDir, outputFolder);
  const toolDir = toolsDir ?? path.join(rootDir, 'tools');
  const ffmpegPath = path.join(toolDir, 'ffmpeg.exe');
  const ytdlpPath = path.join(toolDir, 'yt-dlp.exe');
  const token = crypto.randomBytes(16).toString('hex');

  const jobs = new Map();
  let server = null;
  let port = null;
  let closed = false;
  let startPromise = null;
  let activeJob = null;
  let activeChild = null;

  function updateJob(job, patch) {
    Object.assign(job, patch, { updatedAt: Date.now() });
  }

  function publicJob(job) {
    return {
      id: job.id,
      kind: job.kind,
      state: job.state,
      progress: Number.isFinite(job.progress) ? job.progress : null,
      message: job.message || '',
      error: job.error || '',
      title: job.title || '',
      outputName: job.outputName || '',
      outputFile: job.outputFile || '',
      folder: outputFolder,
      folderPath: outputDir,
      sizeBytes: Number.isFinite(job.sizeBytes) ? job.sizeBytes : null,
    };
  }

  function runProcess(exe, args, { onStdout, onStderr } = {}) {
    return new Promise((resolve, reject) => {
      let child;
      try {
        child = spawnImpl(exe, args, { cwd: rootDir, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      } catch (error) {
        reject(error);
        return;
      }
      activeChild = child;
      let stdout = '';
      let stderr = '';
      child.stdout?.on('data', (chunk) => {
        const text = chunk.toString('utf8');
        stdout += text;
        if (stdout.length > 200000) stdout = stdout.slice(-100000);
        onStdout?.(text);
      });
      child.stderr?.on('data', (chunk) => {
        const text = chunk.toString('utf8');
        stderr += text;
        if (stderr.length > 100000) stderr = stderr.slice(-50000);
        onStderr?.(text);
      });
      child.on('error', (error) => {
        if (activeChild === child) activeChild = null;
        reject(error);
      });
      child.on('close', (code, signal) => {
        if (activeChild === child) activeChild = null;
        if (closed) {
          reject(new Error('Сервис подготовки видео остановлен.'));
          return;
        }
        resolve({ code, signal, stdout, stderr });
      });
    });
  }

  function requireTool(filePath, label) {
    if (!fs.existsSync(filePath)) {
      throw new Error(`Не найден ${label} (${filePath}). Положи ${label} в папку tools проекта.`);
    }
  }

  async function probeMedia(filePath) {
    const result = await runProcess(ffmpegPath, ['-hide_banner', '-i', filePath]);
    return parseMediaProbe(result.stderr);
  }

  async function downloadYouTube(job, url, jobDir) {
    requireTool(ytdlpPath, 'yt-dlp.exe');
    requireTool(ffmpegPath, 'ffmpeg.exe');
    updateJob(job, { state: 'downloading', progress: null, message: 'Скачиваю с YouTube…' });
    const onLine = splitLines((line) => {
      const pct = parseYtDlpPercent(line);
      if (pct != null) {
        updateJob(job, { progress: Math.round(pct), message: `Скачиваю с YouTube… ${Math.round(pct)}%` });
      }
    });
    const args = [
      '--no-playlist',
      '--no-warnings',
      '--no-mtime',
      '--newline',
      '--ffmpeg-location', toolDir,
      '--format', 'bv*[height<=1080][ext=mp4]+ba[ext=m4a]/bv*[height<=1080]+ba/b[height<=1080]/b',
      '--merge-output-format', 'mp4',
      '--write-info-json',
      '-o', path.join(jobDir, 'source.%(ext)s'),
      url,
    ];
    const result = await runProcess(ytdlpPath, args, { onStdout: onLine, onStderr: onLine });
    if (result.code !== 0) {
      throw new Error(friendlyYouTubeError(`${result.stderr}\n${result.stdout}`));
    }
    const files = await fsp.readdir(jobDir);
    const infoFile = files.find((name) => name.endsWith('.info.json'));
    if (infoFile) {
      try {
        const info = JSON.parse(await fsp.readFile(path.join(jobDir, infoFile), 'utf8'));
        if (info?.title) job.title = String(info.title);
      } catch { /* title is optional */ }
    }
    let mediaName = null;
    let mediaSize = -1;
    for (const name of files) {
      if (!name.startsWith('source.')) continue;
      if (/\.(info\.json|part|ytdl|json|temp|tmp)$/i.test(name)) continue;
      const ext = path.extname(name).toLowerCase();
      if (!VIDEO_EXTS.has(ext)) continue;
      try {
        const stat = await fsp.stat(path.join(jobDir, name));
        if (stat.isFile() && stat.size > mediaSize) {
          mediaSize = stat.size;
          mediaName = name;
        }
      } catch { /* ignore */ }
    }
    if (!mediaName) throw new Error('После скачивания не найден видеофайл.');
    return path.join(jobDir, mediaName);
  }

  async function transcode(job, inputPath, tempOutputPath, info) {
    requireTool(ffmpegPath, 'ffmpeg.exe');
    const fps = chooseTargetFps(info.fps);
    updateJob(job, { state: 'transcoding', progress: 0, message: 'Перекодирую видео…' });
    const onOut = splitLines((line) => {
      const us = parseFfmpegProgressLine(line);
      if (us == null || !Number.isFinite(info.durationSec) || info.durationSec <= 0) return;
      const pct = Math.min(99, Math.max(0, Math.round((us / 1_000_000 / info.durationSec) * 100)));
      updateJob(job, { progress: pct, message: `Перекодирую видео… ${pct}%` });
    });
    const args = [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-i', inputPath,
      '-map', '0:v:0',
      '-map', '0:a:0?',
      '-vf', buildTranscodeVideoFilter(fps),
      '-r', String(fps),
      '-c:v', 'libx264',
      '-preset', 'medium',
      '-crf', '20',
      '-profile:v', 'high',
      '-level', '4.0',
      '-pix_fmt', 'yuv420p',
      '-g', String(fps),
      '-keyint_min', String(fps),
      '-sc_threshold', '0',
      '-bf', '2',
      '-c:a', 'aac',
      '-b:a', '192k',
      '-ar', '48000',
      '-ac', '2',
      '-movflags', '+faststart',
      '-progress', 'pipe:1',
      '-nostats',
      tempOutputPath,
    ];
    const result = await runProcess(ffmpegPath, args, { onStdout: onOut });
    if (result.code !== 0) {
      const tail = result.stderr.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).slice(-3).join(' ');
      throw new Error(tail || 'Не удалось перекодировать видео.');
    }
    const stat = await fsp.stat(tempOutputPath);
    if (!stat.isFile() || stat.size <= 0) throw new Error('Перекодирование создало пустой файл.');
    return stat.size;
  }

  async function copyToOutput(job, tempOutputPath) {
    await fsp.mkdir(outputDir, { recursive: true });
    const baseName = sanitizeVideoName(
      job.kind === 'url' ? (job.title || 'youtube-video') : path.parse(job.sourceName || 'video').name,
      job.kind === 'url' ? 'youtube-video' : 'video',
    );
    let candidate = path.join(outputDir, `${baseName}.mp4`);
    for (let index = 2; fs.existsSync(candidate); index += 1) {
      candidate = path.join(outputDir, `${baseName}-${index}.mp4`);
    }
    await fsp.copyFile(tempOutputPath, candidate);
    return candidate;
  }

  async function runJob(job, { inputPath = null, url = null } = {}) {
    const jobDir = path.join(tmpRoot, job.id);
    try {
      await fsp.mkdir(jobDir, { recursive: true });
      let sourcePath = inputPath;
      if (url) {
        sourcePath = await downloadYouTube(job, url, jobDir);
      } else {
        updateJob(job, { state: 'transcoding', progress: null, message: 'Готовлю видео…' });
      }
      if (!sourcePath || !fs.existsSync(sourcePath)) throw new Error('Исходный видеофайл не найден.');
      const info = await probeMedia(sourcePath);
      const tempOutput = path.join(jobDir, 'output.mp4');
      await transcode(job, sourcePath, tempOutput, info);
      const finalPath = await copyToOutput(job, tempOutput);
      const stat = await fsp.stat(finalPath);
      updateJob(job, {
        state: 'done',
        progress: 100,
        message: 'Готово',
        outputFile: finalPath,
        outputName: path.basename(finalPath),
        sizeBytes: stat.size,
      });
      log(`Видео подготовлено: ${finalPath}`);
    } catch (error) {
      const message = error?.message || 'Не удалось подготовить видео.';
      updateJob(job, { state: 'error', progress: null, error: message, message });
      log(`Ошибка подготовки видео: ${message}`);
    } finally {
      if (activeJob === job) activeJob = null;
      fsp.rm(jobDir, { recursive: true, force: true }).catch(() => {});
    }
  }

  function startBackgroundJob(job, payload) {
    activeJob = job;
    void runJob(job, payload);
  }

  function newJob(kind, extra = {}, id = null) {
    id = id ?? crypto.randomUUID();
    const job = {
      id,
      kind,
      state: 'queued',
      progress: null,
      message: '',
      error: '',
      title: '',
      sourceName: '',
      outputName: '',
      outputFile: '',
      sizeBytes: null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      ...extra,
    };
    jobs.set(id, job);
    if (jobs.size > 40) {
      const oldest = [...jobs.values()].sort((a, b) => a.createdAt - b.createdAt)[0];
      if (oldest && oldest !== activeJob && oldest !== job) jobs.delete(oldest.id);
    }
    return job;
  }

  function sendJson(res, status, payload) {
    const body = Buffer.from(JSON.stringify(payload), 'utf8');
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': body.length,
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
    });
    res.end(body);
  }

  function sendEmpty(res, status) {
    res.writeHead(status, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'content-type',
      'Access-Control-Allow-Private-Network': 'true',
      'Access-Control-Max-Age': '86400',
      'Content-Length': '0',
    });
    res.end();
  }

  async function readJsonBody(req, limit = 64 * 1024) {
    let size = 0;
    const chunks = [];
    for await (const chunk of req) {
      size += chunk.length;
      if (size > limit) throw Object.assign(new Error('Слишком большой запрос.'), { status: 413 });
      chunks.push(chunk);
    }
    if (!chunks.length) return {};
    try {
      return JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
      throw Object.assign(new Error('Некорректный JSON.'), { status: 400 });
    }
  }

  async function handleRequest(req, res) {
    if (req.method === 'OPTIONS') {
      sendEmpty(res, 204);
      return;
    }
    const url = new URL(req.url, 'http://127.0.0.1');
    if (url.searchParams.get('token') !== token) {
      sendJson(res, 403, { error: 'Нет доступа к сервису подготовки видео.' });
      return;
    }
    if (req.method === 'GET' && url.pathname === '/health') {
      sendJson(res, 200, {
        ok: true,
        outputFolder,
        ffmpeg: fs.existsSync(ffmpegPath),
        ytdlp: fs.existsSync(ytdlpPath),
      });
      return;
    }
    if (req.method === 'POST' && url.pathname === '/jobs/url') {
      let body;
      try {
        body = await readJsonBody(req);
      } catch (error) {
        sendJson(res, error.status || 400, { error: error.message });
        return;
      }
      const sourceUrl = String(body?.url ?? '').trim();
      if (!isYouTubeUrl(sourceUrl)) {
        sendJson(res, 400, { error: 'Поддерживаются только ссылки на YouTube (youtube.com, youtu.be).' });
        return;
      }
      if (activeJob) {
        sendJson(res, 409, { error: 'Уже идёт обработка другого видео — дождись окончания.' });
        return;
      }
      const job = newJob('url', { url: sourceUrl, state: 'downloading', message: 'Скачиваю с YouTube…' });
      startBackgroundJob(job, { url: sourceUrl });
      sendJson(res, 202, { id: job.id, state: job.state });
      return;
    }
    if (req.method === 'POST' && url.pathname === '/jobs/file') {
      if (activeJob) {
        req.resume();
        sendJson(res, 409, { error: 'Уже идёт обработка другого видео — дождись окончания.' });
        return;
      }
      const contentLength = Number(req.headers['content-length'] ?? NaN);
      if (Number.isFinite(contentLength) && contentLength > maxUploadBytes) {
        req.resume();
        sendJson(res, 413, { error: 'Файл больше 1 ГБ — выбери видео поменьше.' });
        return;
      }
      const originalName = url.searchParams.get('name') || 'video.mp4';
      const jobId = crypto.randomUUID();
      const jobDir = path.join(tmpRoot, jobId);
      await fsp.mkdir(jobDir, { recursive: true });
      const inputPath = path.join(jobDir, `input${safeExtension(originalName, req.headers['content-type'])}`);
      let received = 0;
      let uploadError = null;
      const writeStream = fs.createWriteStream(inputPath);
      try {
        for await (const chunk of req) {
          received += chunk.length;
          if (received > maxUploadBytes) {
            uploadError = Object.assign(new Error('Файл больше 1 ГБ — выбери видео поменьше.'), { status: 413 });
            req.destroy();
            break;
          }
          if (!writeStream.write(chunk)) {
            await new Promise((resolve, reject) => {
              writeStream.once('drain', resolve);
              writeStream.once('error', reject);
            });
          }
        }
        if (uploadError) throw uploadError;
        if (received <= 0) throw Object.assign(new Error('Файл пустой или не передан.'), { status: 400 });
        await new Promise((resolve, reject) => {
          writeStream.once('error', reject);
          writeStream.end(resolve);
        });
      } catch (error) {
        try { writeStream.destroy(); } catch { /* ignore */ }
        fsp.rm(jobDir, { recursive: true, force: true }).catch(() => {});
        if (!res.headersSent) sendJson(res, error.status || 400, { error: error.message || 'Не удалось загрузить файл.' });
        return;
      }
      const job = newJob('file', {
        sourceName: originalName,
        state: 'transcoding',
        progress: null,
        message: 'Готовлю видео…',
      }, jobId);
      startBackgroundJob(job, { inputPath });
      sendJson(res, 202, { id: job.id, state: job.state });
      return;
    }
    const jobMatch = /^\/jobs\/([^/]+)(?:\/(output|reveal))?$/.exec(url.pathname);
    if (jobMatch) {
      const job = jobs.get(jobMatch[1]);
      if (!job) {
        sendJson(res, 404, { error: 'Задача не найдена.' });
        return;
      }
      if (req.method === 'POST' && jobMatch[2] === 'reveal') {
        if (job.state !== 'done' || !job.outputFile || !fs.existsSync(job.outputFile)) {
          sendJson(res, 409, { error: 'Готовый файл ещё не создан.' });
          return;
        }
        const opened = Boolean(openExplorer(job.outputFile));
        sendJson(res, opened ? 200 : 500, opened ? { ok: true } : { error: 'Не удалось открыть папку.' });
        return;
      }
      if (req.method === 'GET' && jobMatch[2] === 'output') {
        if (job.state !== 'done' || !job.outputFile || !fs.existsSync(job.outputFile)) {
          sendJson(res, 409, { error: 'Готовый файл ещё не создан.' });
          return;
        }
        const stat = await fsp.stat(job.outputFile);
        res.writeHead(200, {
          'Content-Type': 'video/mp4',
          'Content-Length': stat.size,
          'Cache-Control': 'no-store',
          'Access-Control-Allow-Origin': '*',
        });
        fs.createReadStream(job.outputFile).pipe(res);
        return;
      }
      if (req.method === 'GET' && !jobMatch[2]) {
        sendJson(res, 200, publicJob(job));
        return;
      }
    }
    sendJson(res, 404, { error: 'Не найдено.' });
  }

  async function start() {
    if (startPromise) return startPromise;
    startPromise = (async () => {
      await fsp.mkdir(outputDir, { recursive: true });
      server = http.createServer((req, res) => {
        handleRequest(req, res).catch((error) => {
          log(`Ошибка HTTP-сервиса видео: ${error?.message || error}`);
          if (!res.headersSent) sendJson(res, 500, { error: 'Внутренняя ошибка сервиса видео.' });
          else {
            try { res.end(); } catch { /* ignore */ }
          }
        });
      });
      await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', () => {
          server.off('error', reject);
          resolve();
        });
      });
      const address = server.address();
      port = typeof address === 'object' && address ? address.port : null;
      if (!port) throw new Error('Не удалось определить порт сервиса видео.');
      return getInfo();
    })();
    return startPromise;
  }

  function getInfo() {
    return { port, token, outputFolder };
  }

  async function close() {
    closed = true;
    try { activeChild?.kill?.(); } catch { /* ignore */ }
    activeChild = null;
    if (server) {
      try { server.closeAllConnections?.(); } catch { /* ignore */ }
      await new Promise((resolve) => {
        try { server.close(() => resolve()); } catch { resolve(); }
        setTimeout(resolve, 500);
      });
      server = null;
    }
  }

  return { start, close, getInfo, publicJob };
}
