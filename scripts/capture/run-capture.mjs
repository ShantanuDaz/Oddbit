import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import * as helpers from './helpers.mjs';

const ROOT = process.cwd();
const PLANETS_DIR = path.join(ROOT, 'scripts', 'capture', 'planets');
const CAPTURES_DIR = path.join(ROOT, 'captures');

function parseArgs(argv) {
  const opts = {
    list: false,
    headed: false,
    headless: true,
    width: 1280,
    height: 720,
    url: 'http://localhost:3000',
    positional: [],
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--list') opts.list = true;
    else if (arg === '--headed') { opts.headed = true; opts.headless = false; }
    else if (arg === '--headless') { opts.headless = true; opts.headed = false; }
    else if (arg === '--width') opts.width = Number(argv[++i]) || 1280;
    else if (arg === '--height') opts.height = Number(argv[++i]) || 720;
    else if (arg === '--url') opts.url = argv[++i] || opts.url;
    else if (!arg.startsWith('--')) opts.positional.push(arg);
  }
  return opts;
}

function timestamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

async function isUrlAlive(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(1500) });
    return res.ok || res.status < 500;
  } catch {
    return false;
  }
}

async function waitForServer(url, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await isUrlAlive(url)) return true;
    await helpers.wait(400);
  }
  return false;
}

function hasFfmpeg() {
  const res = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' });
  return res.status === 0;
}

function transcodeToMp4(webmPath, mp4Path) {
  const res = spawnSync(
    'ffmpeg',
    [
      '-y', '-loglevel', 'error',
      '-i', webmPath,
      '-c:v', 'libx264',
      '-pix_fmt', 'yuv420p',
      '-movflags', '+faststart',
      mp4Path,
    ],
    { stdio: 'pipe' }
  );
  return res.status === 0;
}

async function listScenarios() {
  if (!fs.existsSync(PLANETS_DIR)) {
    console.log('No planet scenario files found in scripts/capture/planets/.');
    return;
  }
  const files = fs.readdirSync(PLANETS_DIR).filter((f) => f.endsWith('.mjs')).sort();
  console.log('\nOddbit Capture Scenarios:\n');
  for (const file of files) {
    const slug = path.basename(file, '.mjs');
    const mod = await import(pathToFileURL(path.join(PLANETS_DIR, file)).href);
    const planetId = mod.planetId ?? 'unknown';
    const def = mod.defaultScenario ?? 'tour';
    console.log(`  ${slug} (${planetId}) [default: ${def}]`);
    const scenarios = mod.scenarios ?? {};
    for (const [name, entry] of Object.entries(scenarios)) {
      const desc = typeof entry === 'object' && entry.description ? entry.description : '';
      console.log(`    - ${name.padEnd(12)} ${desc}`);
    }
    console.log('');
  }
}

async function launchBrowser(opts) {
  const baseArgs = ['--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=angle'];
  const args = opts.headless ? [...baseArgs, '--headless=new'] : baseArgs;
  try {
    return await chromium.launch({ channel: 'chrome', headless: opts.headless, args });
  } catch (err) {
    console.warn(`[capture] Chrome channel unavailable (${err.message}); falling back to default chromium.`);
    return await chromium.launch({ headless: opts.headless, args });
  }
}

async function resolveScenarioModule(target) {
  if (!target) {
    throw new Error('Missing <planet> argument. Run "npm run capture -- --list" to see options.');
  }
  const isPath = target.endsWith('.mjs') || target.includes('/') || target.includes('\\');
  const filePath = isPath
    ? path.resolve(ROOT, target)
    : path.join(PLANETS_DIR, `${target}.mjs`);
  if (!fs.existsSync(filePath)) {
    throw new Error(`Scenario file not found: ${filePath}`);
  }
  const mod = await import(pathToFileURL(filePath).href);
  const planetSlug = path.basename(filePath, '.mjs');
  return { mod, planetSlug, filePath };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.list) {
    await listScenarios();
    return;
  }

  const [target, requestedScenario] = opts.positional;
  const { mod, planetSlug } = await resolveScenarioModule(target);
  const scenarioName = requestedScenario || mod.defaultScenario || 'tour';
  const scenarioEntry = mod.scenarios?.[scenarioName];
  if (!scenarioEntry) {
    const available = Object.keys(mod.scenarios ?? {}).join(', ');
    throw new Error(`Scenario "${scenarioName}" not found in ${planetSlug}. Available: ${available}`);
  }
  const runFn = typeof scenarioEntry === 'function' ? scenarioEntry : scenarioEntry.run;
  const planetId = mod.planetId;

  let serverProc = null;
  let browser = null;
  const tmpDir = path.join(CAPTURES_DIR, '.tmp', `${planetSlug}-${scenarioName}-${Date.now()}`);
  const outDir = path.join(CAPTURES_DIR, planetSlug);
  fs.mkdirSync(tmpDir, { recursive: true });
  fs.mkdirSync(outDir, { recursive: true });

  const startMs = Date.now();
  try {
    if (!(await isUrlAlive(opts.url))) {
      console.log(`[capture] Dev server not detected at ${opts.url}. Starting "npm run dev"...`);
      serverProc = spawn('npm', ['run', 'dev'], {
        cwd: ROOT,
        stdio: 'ignore',
        detached: false,
      });
      const ready = await waitForServer(opts.url, 35000);
      if (!ready) {
        throw new Error(`Dev server did not respond at ${opts.url} within 35s.`);
      }
      console.log(`[capture] Dev server is ready at ${opts.url}.`);
    }

    browser = await launchBrowser(opts);
    const context = await browser.newContext({
      viewport: { width: opts.width, height: opts.height },
      recordVideo: {
        dir: tmpDir,
        size: { width: opts.width, height: opts.height },
      },
    });
    const page = await context.newPage();
    page.on('pageerror', (err) => console.warn('[capture:pageerror]', err.message));

    console.log(`[capture] Opening ${opts.url} (${opts.width}x${opts.height}, ${opts.headless ? 'headless' : 'headed'})...`);
    await page.goto(opts.url, { waitUntil: 'domcontentloaded' });
    await helpers.waitForReady(page);

    const activePlanet = await page.evaluate(() => window.__ODDBIT_DEV__?.getState().planetId);
    if (planetId && activePlanet !== planetId) {
      const ok = await page.evaluate((id) => window.__ODDBIT_DEV__?.loadPlanet(id) ?? false, planetId);
      if (!ok) throw new Error(`Failed to load planet "${planetId}" via DevBridge.`);
      await helpers.waitForReady(page);
      await helpers.wait(300);
    }

    console.log(`[capture] Running scenario "${planetSlug}:${scenarioName}"...`);
    await runFn(page, helpers);
    await helpers.wait(500);

    const video = page.video();
    await context.close();
    const rawVideoPath = video ? await video.path() : null;
    if (!rawVideoPath || !fs.existsSync(rawVideoPath)) {
      throw new Error('Playwright did not produce a recorded video file.');
    }

    const baseName = `${scenarioName}-${timestamp()}`;
    const webmOut = path.join(outDir, `${baseName}.webm`);
    fs.renameSync(rawVideoPath, webmOut);

    let finalPath = webmOut;
    let formatNote = 'kept .webm (ffmpeg not found)';
    if (hasFfmpeg()) {
      const mp4Out = path.join(outDir, `${baseName}.mp4`);
      if (transcodeToMp4(webmOut, mp4Out) && fs.existsSync(mp4Out)) {
        fs.unlinkSync(webmOut);
        finalPath = mp4Out;
        formatNote = 'transcoded to .mp4 via ffmpeg';
      } else {
        formatNote = 'kept .webm (ffmpeg transcode failed)';
      }
    }

    const stats = fs.statSync(finalPath);
    const sizeMb = (stats.size / (1024 * 1024)).toFixed(2);
    const durationSec = ((Date.now() - startMs) / 1000).toFixed(1);
    console.log(`\n[capture] Saved: ${finalPath}`);
    console.log(`[capture] Size:  ${sizeMb} MB | Duration: ${durationSec}s | Format: ${formatNote}`);
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (serverProc) serverProc.kill('SIGTERM');
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('[capture] Error:', err.message);
  process.exit(1);
});
