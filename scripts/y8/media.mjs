// Y8 media (docs.y8.com/studio/media), all into submission-y8/media/, from the real game (the web build, dist/: no ads):
//  - screenshot-760x570-{1..4}.jpg (Standard Screenshot) and screenshot-1280x720-{1..4}.jpg (Widescreen Screenshot):
//    four active-gameplay moments (no menus, no title, no result screens), each rendered natively at both sizes
//  - promo-landscape-1920x1080.jpg, promo-portrait-1080x1920.jpg, promo-card-760x570.jpg: the game's cover scene with
//    the logo (App.coverShot, as scripts/covers.mjs) rendered at those sizes
//  - gameplay-1280x720.mp4: 30 s, ONE continuous take recorded by Playwright (recordVideo, 1280x720) at the real game
//    speed: the Castle Ramparts boss duel from the Fight click on (the player's shots by the game's own "drag back and
//    release" helper demoShot, the boss by the game's AI); no cuts, no menus, no result screen, no ads, no sound.
//    MP4 H.264 (the recording re-encoded as is), < 50 MB.
// Screenshots run on Playwright's fake clock, paused and stepped 1/30 s per frame (CSS animations stepped with it).
// Usage: npm run build && node scripts/y8/media.mjs [--only shots,promos,video] [--shot 3]
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, statSync } from 'node:fs';
import { preview } from 'vite';
import { chromium } from '@playwright/test';

const args = process.argv.slice(2);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : ['shots', 'promos', 'video'];
const pick = args.includes('--shot') ? +args[args.indexOf('--shot') + 1] : 0;
const OUT = 'submission-y8/media';
const MB = 1024 * 1024;
const PORT = 4189;
const BASE = `http://localhost:${PORT}/`;
mkdirSync(OUT, { recursive: true });

const jpg = (png, out, limit, extra = []) => {
  execFileSync('convert', [png, ...extra, '-strip', '-sampling-factor', '4:2:0', '-quality', '90', '-interlace', 'JPEG', out]);
  const s = statSync(out).size;
  if (s >= limit) throw new Error(`${out}: ${s} bytes, limit ${limit}`);
  console.info(`${out} (${(s / 1024).toFixed(0)} KB)`);
};

/** a returning player with every world open and every weapon (no first-visit tutorial, no tip boxes); sound off */
function returning() {
  const stars = {};
  for (let w = 1; w <= 6; w++) for (let l = 1; l <= 10; l++) stars[`${w}-${l}`] = 3;
  localStorage.setItem(
    'stick-duel.save.v1',
    JSON.stringify({
      version: 1,
      coins: 1240,
      stars,
      tutorial: true,
      tips: ['none', 'head', 'wind', 'weapons', 'bonus'],
      lastWorld: 6,
      weapons: ['bow', 'axe', 'spear', 'bomb', 'boomerang', 'staff'],
      settings: { sound: false, music: false, lang: 'en' },
    }),
  );
}

/** opens the game on the fake clock, ready on the title screen */
async function open(browser, w, h) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, locale: 'en-US' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.install({ time: 0 });
  await page.addInitScript(returning);
  await page.goto(BASE);
  for (let i = 0; i < 40 && !(await page.locator('#play').count()); i++) await page.clock.runFor(250);
  await page.waitForSelector('#play');
  // freeze the clock: from here on only step() / runFor() move game time (an installed clock otherwise keeps
  // flowing in real time, so slow screenshots would speed the game up)
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 100);
  return { ctx, page, errors };
}

/** one game frame of 1/30 s, CSS animations stepped with it */
async function step(page, ms = 1000 / 30) {
  await page.clock.runFor(ms);
  await page.evaluate((ms) => {
    for (const a of document.getAnimations()) {
      if (a.playState !== 'paused') a.pause();
      a.currentTime = (Number(a.currentTime) || 0) + ms;
    }
  }, ms);
}

/**
 * Starts level `l` of world `w` (intro card → Fight, as a player would) and a player in the page: on each of the
 * player's turns it waits `think` ms, then the game's demoShot pulls back over ~0.7 s and releases (head shots if
 * `head`, the given weapon order). Events are logged with their game time.
 */
async function startDuel(page, w, l, { head = true, weapons = [], think = 650 } = {}) {
  await page.evaluate(
    ([w, l, head, weapons, think]) => {
      const app = window.__stickDuel;
      app.intro(w, l);
      document.querySelector('#fight').click();
      const t0 = performance.now();
      window.__ev = [];
      app.duel.on((e) => {
        if (['fire', 'hit', 'killcam', 'over', 'bonus', 'blast'].includes(e.type))
          window.__ev.push({ t: (performance.now() - t0) / 1000, type: e.type, side: e.side, zone: e.zone, ko: e.ko, winner: e.winner });
      });
      let busy = false;
      let n = 0;
      window.__driver = setInterval(() => {
        const d = app.duel;
        if (!d || busy || !d.humanAiming || window.__hold) return;
        busy = true;
        const weapon = weapons[n++];
        setTimeout(() => app.demoShot(head, weapon).finally(() => (busy = false)), think);
      }, 50);
    },
    [w, l, head, weapons, think],
  );
}

/** runs the game until `until()` holds in the page (or `maxS` game seconds) */
async function runUntil(page, until, maxS = 40) {
  for (let t = 0; t < maxS * 20; t++) {
    if (await page.evaluate((u) => (0, eval)(`(${u})`)(), String(until))) return true;
    await step(page, 50);
  }
  return false;
}

const SHOTS = [
  {
    name: 'Castle boss: dragging back to aim, dotted aim line and power arc',
    async run(page) {
      await startDuel(page, 2, 10);
      await page.evaluate(() => (window.__hold = true));
      await runUntil(page, () => window.__stickDuel.duel.humanAiming);
      for (let i = 0; i < 70; i++) await step(page);
      await page.evaluate(() => {
        const d = window.__stickDuel.duel;
        const s = d.autoShot(true);
        d.setAim(s.angle, s.power * 0.93);
      });
      for (let i = 0; i < 4; i++) await step(page);
    },
  },
  {
    name: 'Mountains: an arrow in flight across the valley',
    async run(page) {
      await startDuel(page, 3, 6, { head: false });
      await runUntil(page, () => window.__ev.some((e) => e.type === 'fire' && e.side === 0));
      for (let i = 0; i < 14; i++) await step(page);
    },
  },
  {
    name: 'Desert boss: the headshot knockout in the kill cam',
    async run(page) {
      await startDuel(page, 4, 10);
      await runUntil(page, () => window.__ev.some((e) => e.type === 'killcam' && e.side === undefined) && window.__stickDuel.duel.killCam?.phase === 'impact', 60);
      for (let i = 0; i < 3; i++) await step(page);
    },
  },
  {
    name: 'Snow: a bomb blast on the enemy cliff',
    async run(page) {
      await startDuel(page, 5, 6, { head: false, weapons: ['bomb', 'bomb', 'bomb'] });
      await runUntil(page, () => window.__ev.some((e) => e.type === 'blast'), 60);
      for (let i = 0; i < 3; i++) await step(page);
    },
  },
];

const TAKE = { world: 2, level: 10, seconds: 30, attempts: 8 };

const server = await preview({ preview: { port: PORT, strictPort: true }, logLevel: 'error' });
const browser = await chromium.launch(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {});
try {
  if (only.includes('shots')) {
    for (const [w, h, limit] of [
      [1280, 720, 5 * MB],
      [760, 570, 2 * MB],
    ]) {
      for (const [i, s] of SHOTS.entries()) {
        if (pick && pick !== i + 1) continue;
        const { ctx, page, errors } = await open(browser, w, h);
        await s.run(page);
        const png = `${OUT}/.tmp.png`;
        await page.screenshot({ path: png });
        await ctx.close();
        if (errors.length) throw new Error(`page errors: ${errors.join(' | ')}`);
        jpg(png, `${OUT}/screenshot-${w}x${h}-${i + 1}.jpg`, limit);
        rmSync(png);
        console.info(`  ${s.name}`);
      }
    }
  }

  if (only.includes('promos')) {
    for (const [css, framing, file, limit] of [
      [[960, 540], 'landscape', 'promo-landscape-1920x1080.jpg', 5 * MB],
      [[540, 960], 'portrait', 'promo-portrait-1080x1920.jpg', 5 * MB],
      [[380, 285], 'landscape', 'promo-card-760x570.jpg', 2 * MB],
    ]) {
      const ctx = await browser.newContext({ viewport: { width: css[0], height: css[1] }, deviceScaleFactor: 2 });
      const page = await ctx.newPage();
      await page.goto(BASE);
      await page.waitForSelector('#play');
      await page.evaluate((t) => window.__stickDuel.coverShot(2, 10, t), framing);
      await page.waitForTimeout(300);
      const png = `${OUT}/.tmp.png`;
      await page.screenshot({ path: png });
      await ctx.close();
      jpg(png, `${OUT}/${file}`, limit);
      rmSync(png);
    }
  }

  if (only.includes('video')) {
    // One continuous take recorded by Playwright itself (recordVideo, 1280x720), the game on the real clock at its real
    // speed, in the ad-free web build. The recording starts when the page opens, so the take is the stretch that begins
    // the moment the duel starts (Fight) and runs for 30 s: the frames before it (page load, title) are left out,
    // nothing inside it is cut. A take in which the duel ends (result screen) before the 30 s are over is dropped.
    const dir = `${OUT}/.rec`;
    const wide = `${OUT}/gameplay-1280x720.mp4`;
    let ok = false;
    for (let attempt = 1; attempt <= TAKE.attempts && !ok; attempt++) {
      rmSync(dir, { recursive: true, force: true });
      mkdirSync(dir, { recursive: true });
      const ctx = await browser.newContext({
        viewport: { width: 1280, height: 720 },
        deviceScaleFactor: 1,
        locale: 'en-US',
        recordVideo: { dir, size: { width: 1280, height: 720 } },
      });
      const page = await ctx.newPage();
      const recStart = Date.now();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.addInitScript(returning);
      await page.goto(BASE);
      await page.waitForSelector('#play');
      await page.waitForTimeout(500);
      await startDuel(page, TAKE.world, TAKE.level, { head: false, think: 900 });
      const fightAt = (Date.now() - recStart) / 1000;
      await page.waitForTimeout((TAKE.seconds + 1.5) * 1000);
      const ev = await page.evaluate(() => window.__ev);
      const result = await page.locator('.card.result').count();
      const video = page.video();
      await ctx.close();
      const webm = await video.path();
      if (errors.length) throw new Error(`page errors: ${errors.join(' | ')}`);
      const over = ev.find((e) => e.type === 'over');
      const shots = ev.filter((e) => e.type === 'fire');
      console.info(`take ${attempt}: fight at ${fightAt.toFixed(2)} s; ${ev.map((e) => `${e.t.toFixed(1)}s ${e.type}${e.side !== undefined ? `:${e.side}` : ''}${e.zone ? `:${e.zone}` : ''}${e.ko ? ':KO' : ''}`).join(', ')}`);
      // the duel must still be on after the 30 s (no result screen in the take) with both fighters shooting
      ok = !over && !result && shots.filter((e) => e.side === 0).length >= 3 && shots.filter((e) => e.side === 1).length >= 2;
      if (!ok) continue;
      // the take: from the Fight click (+ a small margin for the frame to land), 30 s, re-encoded to H.264 as is
      execFileSync('ffmpeg', [
        '-y', '-loglevel', 'error', '-ss', (fightAt + 0.2).toFixed(2), '-i', webm, '-t', String(TAKE.seconds),
        '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', '25',
        '-movflags', '+faststart', '-an', wide,
      ]);
      // the first frame of the take, to look at
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wide, '-frames:v', '1', `${OUT}/.first-frame.png`]);
    }
    rmSync(dir, { recursive: true, force: true });
    if (!ok) throw new Error(`no take with ${TAKE.seconds} s of uninterrupted duel`);
    const s = statSync(wide).size;
    if (s >= 50 * MB) throw new Error(`${wide}: ${s} bytes (limit 50 MB)`);
    console.info(`${wide} (${(s / MB).toFixed(1)} MB, ${TAKE.seconds} s)`);
  }
} finally {
  await browser.close();
  await server.close();
}
