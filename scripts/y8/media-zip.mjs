// Y8 media zip (separate from the game zip): the active-gameplay screenshots (760x570 and 1280x720) and the 30 s
// gameplay video (1280x720, H.264 MP4) from submission-y8/media/ (made by scripts/y8/media.mjs), flat at the zip root.
// Then runs the media checks (scripts/y8/check.mjs --media-zip).
// Usage: node scripts/y8/media-zip.mjs [out.zip]   (default submission-y8/stick-duel-y8-media-v<package.json version>.zip)
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

export const MEDIA_FILES = [
  ...[1, 2, 3, 4].map((i) => `screenshot-760x570-${i}.jpg`),
  ...[1, 2, 3, 4].map((i) => `screenshot-1280x720-${i}.jpg`),
  'gameplay-1280x720.mp4',
];

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const out = resolve(process.argv[2] ?? `submission-y8/stick-duel-y8-media-v${version}.zip`);
const dir = resolve('submission-y8/media');
for (const f of MEDIA_FILES) if (!existsSync(`${dir}/${f}`)) throw new Error(`${dir}/${f} missing: run \`npm run build && npm run media:y8\``);
rmSync(out, { force: true });
// -0: JPG and MP4 are already compressed; -X: no extra attributes
execFileSync('zip', ['-0', '-X', '-q', out, ...MEDIA_FILES], { cwd: dir, stdio: 'inherit' });
console.info(`${out} (${(statSync(out).size / 1024 / 1024).toFixed(1)} MB)`);
execFileSync('node', ['scripts/y8/check.mjs', '--media-zip', out], { stdio: 'inherit' });
