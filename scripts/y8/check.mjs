// Static checks of a Y8 zip (scripts/y8/zip.mjs) and the media in submission-y8/media (docs.y8.com/studio/media).
// Fails if
//  - index.html is not at the zip root, or a path in the zip is absolute / leaves the zip,
//  - index.html references a file by a non-relative path, or the bundle names another URL than Y8's CDN SDK,
//  - y8.min.js is not loaded from https://cdn.y8.com/minimal-sdk/2-0/y8.min.js with `async` in <head>, or the App ID /
//    Game ID / `y8sdk.ready` / emitReadyEvent / the ad callbacks are missing,
//  - another portal / ad network (crazygames, gamedistribution, gamepix, playgama, gamemonetize, googlesyndication,
//    adBreak), an <iframe>, an <a href> or window.open is in the bundle,
//  - build 1.0.1 (Y8 review): the rewarded buttons' "▶ AD" badge and "Watch ad" / "Ad unavailable" labels (en + fr) or
//    the 180 s interstitial pacer are missing,
//  - a media file is missing, not the exact size, over its size limit (2 MB for 760x570, 5 MB for the rest, 50 MB for
//    the video) or the video is not MP4 H.264 1280x720, 29.5–30.5 s.
// --media-zip <zip>: checks only the media zip (scripts/y8/media-zip.mjs): exactly the 8 screenshots and the video, flat.
// Usage: node scripts/y8/check.mjs [zip] [--no-media]  |  node scripts/y8/check.mjs --media-zip <media zip>
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const args = process.argv.slice(2);
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const mediaZip = args.includes('--media-zip') ? resolve(args[args.indexOf('--media-zip') + 1]) : null;
const zip = resolve(args[0] && !args[0].startsWith('--') ? args[0] : `submission-y8/stick-duel-y8-v${version}.zip`);
const MB = 1024 * 1024;
const SHOTS = [
  ...[1, 2, 3, 4].map((i) => [`screenshot-760x570-${i}.jpg`, 760, 570, 2 * MB]),
  ...[1, 2, 3, 4].map((i) => [`screenshot-1280x720-${i}.jpg`, 1280, 720, 5 * MB]),
];
const VIDEO = 'gameplay-1280x720.mp4';
const SDK = 'https://cdn.y8.com/minimal-sdk/2-0/y8.min.js';
const BANNED = ['crazygames', 'gamedistribution', 'gdsdk', 'gamepix', 'playgama', 'gamemonetize', 'googlesyndication', 'adbreak(', '<iframe', '<a href', 'window.open'];
const NAMESPACE = /^https?:\/\/www\.w3\.org\//;
const errors = [];
const check = (bad, badMsg, okMsg) => {
  if (bad) {
    errors.push(badMsg);
    console.info(`  ✗ ${badMsg}`);
  } else console.info(`  ✓ ${okMsg}`);
};

function checkGameZip() {
  console.info(`zip: ${zip} (${(statSync(zip).size / 1024).toFixed(0)} KB)`);
  const entries = execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8' }).split('\n').filter(Boolean);
  check(!entries.includes('index.html'), 'index.html is not at the zip root', 'index.html at the zip root');
  const unsafe = entries.filter((e) => e.startsWith('/') || e.split('/').includes('..') || e.includes('\\'));
  check(unsafe.length, `unsafe paths in the zip: ${unsafe.join(', ')}`, `${entries.length} files, all relative`);

  const dir = mkdtempSync(join(tmpdir(), 'y8zip-'));
  execFileSync('unzip', ['-q', zip, '-d', dir]);
  const files = [];
  const walk = (d) => readdirSync(d, { withFileTypes: true }).forEach((e) => (e.isDirectory() ? walk(join(d, e.name)) : files.push(join(d, e.name))));
  walk(dir);
  const text = files.filter((f) => /\.(html|js|css|json)$/.test(f)).map((f) => [f.slice(dir.length + 1), readFileSync(f, 'utf8')]);
  const all = text.map(([, s]) => s).join('\n');

  if (existsSync(join(dir, 'index.html'))) {
    const html = readFileSync(join(dir, 'index.html'), 'utf8');
    const refs = [...html.matchAll(/\s(?:src|href)="([^"]*)"/g)].map((m) => m[1]).filter((r) => r !== SDK);
    const bad = refs.filter((r) => !r.startsWith('./') && !r.startsWith('data:') && !r.startsWith('#'));
    check(bad.length, `index.html references non-relative paths: ${bad.join(', ')}`, `index.html: ${refs.length} game references, all relative (./)`);
    const head = html.slice(0, html.indexOf('</head>'));
    check(!head.includes(`<script src="${SDK}" async></script>`), `no <script src="${SDK}" async> in <head>`, 'y8.min.js from the Y8 CDN, async, in <head>');
  }
  const hits = [];
  for (const [f, s] of text) for (const b of BANNED) if (s.toLowerCase().includes(b)) hits.push(`${f}: "${b}"`);
  check(hits.length, `banned strings: ${hits.join('; ')}`, `no ${BANNED.join(' / ')} in the bundle`);
  const urls = [...new Set(all.match(/https?:\/\/[A-Za-z0-9.\-_/]+/g) ?? [])].filter((u) => !NAMESPACE.test(u));
  const other = urls.filter((u) => u !== SDK);
  check(other.length, `external URLs other than the Y8 SDK: ${other.join(', ')}`, `the only external URL is ${SDK}`);
  check(files.some((f) => /y8(\.min)?\.js$/i.test(f)), 'a copy of the Y8 SDK is bundled', 'no bundled copy of the Y8 SDK');
  for (const [needle, what] of [
    ['6af4b1f4ca1c6869a74e0a2f', 'App ID'],
    ['292551', 'Game ID'],
    ['y8sdk.ready', '"y8sdk.ready" listener'],
    ['emitReadyEvent', 'emitReadyEvent()'],
    ['beforeAd', 'beforeAd'],
    ['afterAd', 'afterAd'],
    ['adBreakDone', 'adBreakDone'],
    ['beforeReward', 'beforeReward'],
    ['adViewed', 'adViewed'],
    ['visibilitychange', 'visibilitychange pause'],
    // 1.0.1: rewarded buttons say they play an ad, in every language; at most one interstitial every 180 s
    ['adbadge', 'rewarded "▶ AD" badge'],
    ['▶ AD', '"▶ AD" text'],
    ['Watch ad', '"Watch ad" (en)'],
    ['Regarder une pub', '"Regarder une pub" (fr)'],
    ['Ad unavailable', '"Ad unavailable" (en)'],
    ['Pub indisponible', '"Pub indisponible" (fr)'],
    ['canShowInterstitial', '180 s interstitial pacer'],
    ['markAdShown', 'last-ad timestamp'],
  ]) check(!all.includes(needle), `${what} missing`, `${what} in the bundle`);
}

/** exact size / format / limit of the screenshots and the video in folder `M` */
function checkMedia(M, extra = []) {
  for (const [f, w, h, limit] of [...SHOTS, ...extra]) {
    const p = `${M}/${f}`;
    if (!existsSync(p)) {
      check(true, `${f} missing`, '');
      continue;
    }
    const [iw, ih, fmt] = execFileSync('identify', ['-format', '%w %h %m', p], { encoding: 'utf8' }).trim().split(' ');
    const size = statSync(p).size;
    check(+iw !== w || +ih !== h || fmt !== 'JPEG' || size >= limit, `${f}: ${iw}x${ih} ${fmt}, ${size} bytes (want ${w}x${h} JPEG < ${limit / MB} MB)`, `${f}: ${w}x${h} JPEG, ${(size / 1024).toFixed(0)} KB`);
  }
  const p = `${M}/${VIDEO}`;
  if (!existsSync(p)) return check(true, `${VIDEO} missing`, '');
  const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_streams', '-show_format', p], { encoding: 'utf8' }));
  const v = probe.streams.find((s) => s.codec_type === 'video');
  const audio = probe.streams.some((s) => s.codec_type === 'audio');
  const dur = +probe.format.duration;
  const size = statSync(p).size;
  const ok = v && v.codec_name === 'h264' && v.width === 1280 && v.height === 720 && dur >= 29.5 && dur <= 30.5 && size < 50 * MB && /mp4/.test(probe.format.format_name) && !audio;
  check(!ok, `${VIDEO}: ${v?.codec_name} ${v?.width}x${v?.height}, ${dur}s, ${size} bytes (want H.264 MP4 1280x720, 30 s, no audio, < 50 MB)`, `${VIDEO}: H.264 MP4 1280x720, ${dur.toFixed(1)} s, ${(size / MB).toFixed(1)} MB`);
}

if (mediaZip) {
  console.info(`media zip: ${mediaZip} (${(statSync(mediaZip).size / MB).toFixed(1)} MB)`);
  const want = [...SHOTS.map(([f]) => f), VIDEO].sort();
  const got = execFileSync('unzip', ['-Z1', mediaZip], { encoding: 'utf8' }).split('\n').filter(Boolean).sort();
  check(JSON.stringify(got) !== JSON.stringify(want), `media zip holds ${got.join(', ')} (want ${want.join(', ')})`, `${want.length} files, flat: 8 screenshots + the video`);
  const mdir = mkdtempSync(join(tmpdir(), 'y8media-'));
  execFileSync('unzip', ['-q', mediaZip, '-d', mdir]);
  checkMedia(mdir);
} else {
  checkGameZip();
  if (!args.includes('--no-media')) {
    checkMedia('submission-y8/media', [
      ['promo-landscape-1920x1080.jpg', 1920, 1080, 5 * MB],
      ['promo-portrait-1080x1920.jpg', 1080, 1920, 5 * MB],
      ['promo-card-760x570.jpg', 760, 570, 2 * MB],
    ]);
  }
}

if (errors.length) {
  console.info(`\nFAILED: ${errors.length} problem(s)`);
  process.exit(1);
}
console.info('\nOK');
