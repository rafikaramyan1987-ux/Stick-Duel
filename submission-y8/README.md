# Stick Duel — Y8 submission

## Version 1.0.2 (build 003)

**Patch notes** (ready to paste)
```
Interstitial ad on Start, then at most once every 180 seconds on Start/Restart/Next clicks.
```

Answer to the Y8 review of build 002 (1.0.1): *"No interstitial ads were detected in the game. Please check that ads
are displayed only after the player clicks Start, Restart, or similar buttons."* In 1.0.1 the game blocked every
interstitial during the first 180 s after it started, so a short review session never saw one.

- The first interstitial (`showAd({ type: 'start', name: 'start-game' })`) now plays on the player's first Start click
  (Play / 2 Players / Endless) once the Y8 SDK is ready.
- After that, an interstitial (`type: 'start'` on Start, `type: 'next'` on Retry / Next / Map / Menu / Rematch) plays
  only on such a click, and only when at least 180 s have passed since the last ad of any kind (interstitial or
  rewarded). Never during a duel, never after every level, never without a click. A break that showed no ad (not ready,
  no fill) does not count, so the next click tries again.
- The game pauses and mutes in `beforeAd` and resumes in `afterAd`; `adBreakDone` settles each request.
- Rewarded buttons are unchanged from 1.0.1 ("▶ AD" badge + "Watch ad", reward only after the ad completed); a
  rewarded ad restarts the 180 s.
- Media: unchanged (approved with 1.0.1), still `stick-duel-y8-media-v1.0.1.zip`.

## Version 1.0.1 (build 002)

**Patch notes** (ready to paste)
```
Rewarded ad buttons clearly marked; ads at most every 180 seconds.
```

Answer to the Y8 review of build 001 (1.0.0): *"Please indicate that the bonus buttons are only available by watching
rewarded ads."*

- Every button that plays a rewarded ad now carries an ad badge (**▶ AD**) and says so in the player's language, under
  the reward: **Double coins** (Victory), **Revive & keep fighting** (boss defeat) and **Try <weapon> for this duel**
  (level intro). These are the game's only rewarded offers.

  | | English | French |
  |---|---|---|
  | Badge | ▶ AD | ▶ AD |
  | Second line | Watch ad | Regarder une pub |
  | No ad available (button disabled) | Ad unavailable | Pub indisponible |

  When no ad can be played (ad blocker / SDK not loaded) the button is shown disabled with "Ad unavailable". After a
  try that did not complete (no fill, ad closed early) it says "Ad unavailable", disabled, for 2.5 s, then can be tried
  again. The reward is given only after the rewarded ad completed (`adViewed`).
- Interstitials at most once every 180 s: the game keeps the time of the last ad that interrupted play (interstitial
  or rewarded) and skips any interstitial (first Play, Next / Retry / Map / Menu / Rematch) when less than 180 s have
  passed since it, and during the first 180 s after the game starts (removed in 1.0.2: the first interstitial now plays
  on the first Start click). Rewarded ads are never blocked (the player asked for them) but reset the 180 s.
- Nothing else changed: same gameplay, levels, saves and SDK setup; the other portals' builds are unaffected.

- **App ID:** `6af4b1f4ca1c6869a74e0a2f` · **Game ID:** `292551` (already in the build)
- **Hosting:** direct upload of the zip. Stick Duel is a single-player game (plus 2 players on one device), so per
  docs.y8.com/studio/iframe-game-hosting it is uploaded to Y8, not iframe-hosted.

## Which file goes in which Y8 slot

| Y8 tab → slot | File (in this folder) | Spec (checked by `scripts/y8/check.mjs`) |
|---|---|---|
| **Builds** → upload build | `stick-duel-y8-v1.0.2.zip` (the game zip) | `index.html` at the zip root (a single file, everything inlined), relative paths only, ~190 KB |
| **Media** (all of the below in one zip) | `stick-duel-y8-media-v1.0.1.zip` (the media zip) | the 8 screenshots + the 30 s gameplay video, flat |
| **Media** → Standard Screenshot (4:3) | `media/screenshot-760x570-1.jpg` … `media/screenshot-760x570-4.jpg` | 760x570 JPG, < 2 MB |
| **Media** → Widescreen Screenshot (16:9) | `media/screenshot-1280x720-1.jpg` … `media/screenshot-1280x720-4.jpg` | 1280x720 JPG, < 5 MB |
| **Media** → Landscape Promo | `media/promo-landscape-1920x1080.jpg` | 1920x1080 JPG, < 5 MB |
| **Media** → Portrait Promo | `media/promo-portrait-1080x1920.jpg` | 1080x1920 JPG, < 5 MB |
| **Media** → Game Card Promo | `media/promo-card-760x570.jpg` | 760x570 JPG, < 2 MB |
| **Media** → Gameplay video (16:9) | `media/gameplay-1280x720.mp4` | H.264 MP4 1280x720, 30 s, no sound, < 50 MB |

Screenshots (the same four moments at both sizes, all active gameplay: no menus, title or result screens):
1. Castle Ramparts boss (Sir Ironclad): dragging back to aim, the dotted aim line and the power arc
2. Windy Peaks: an arrow in flight across the valley
3. Sunscorch Desert boss (The Sand King): the headshot knockout in the slow-motion kill cam
4. Frostbite Lake: a bomb blast on the Snow Yeti's ice block

Promos: the game's cover scene (castle boss, the hero's arrow about to land; the same scene as `submission/covers/`)
with the game logo, rendered at 1920x1080, 1080x1920 and 760x570.

Video: one continuous take of real play, 30 s, recorded by Playwright itself (`recordVideo`, 1280x720) at the real
game speed in the ad-free web build: the Castle Ramparts boss duel against Sir Ironclad, from the Fight click on. The
player drags back and releases (the game's own aim helper), the knight answers with cannonballs, arrows and bonus
crates fly. No cuts, no menus, no result screen, no ads, no sound; the recording is only re-encoded to H.264 MP4
(the frames before the duel, page load and title, are left out; the 30 s are one uninterrupted stretch).

## Basic info (ready to paste)

**Game name**
```
Stick Duel
```

**Short description / tagline**
```
Drag back, release, bonk! Turn-based physics duels with floppy stick figures.
```

**Description** (1059 characters)
```
Drag back, release, bonk! Stick Duel is a turn-based physics duel with floppy stick-figure ragdolls. Fire arrows, throw axes, spears, bombs and boomerangs or cast a magic staff at your rival: every hit makes the ragdoll flop and stagger, headshots knock hats off, and the final blow plays in a slow-motion kill cam. Read the wind, pop floating balloons and crates for coins and power-ups (fire arrows, triple shots, shields, hearts), or knock a weakened rival right off the platform.

Adventure: 6 worlds with 10 levels each - Whispering Forest, Castle Ramparts, Windy Peaks, Sunscorch Desert, Frostbite Lake and Magma Mountain - each with its own obstacles, enemies and a boss with a special weapon. Earn up to 3 stars per level, open the daily chest, complete daily missions and spend your coins on weapons, 15 hats and 12 colours.

Also: Endless mode (how many waves can you beat?) and 2-player duels on the same device. A short guided tutorial gets new players started. No blood, just sparks, stars and comic word bubbles. Progress is saved automatically.
```

**Instructions** (445 characters)
```
Mouse / touch: drag back anywhere and release to shoot - the dotted line shows your aim, the arc around your fighter shows the power. Tap a weapon in the bottom corner to switch. Tap during the slow-motion kill cam to skip it.
Keyboard: Up / Down to aim, Left / Right for power, Space or Enter to fire, 1-6 to pick a weapon, P or Esc to pause.
Goal: knock out your rival before they knock you out. Fewer shots and less damage taken = more stars.
```

**Category:** Action (alternatives: Shooting, Skill). **Tags**
```
stickman, archery, bow, physics, ragdoll, turn based, duel, 2 player, boss, shooting, casual, html5
```

**Supported platforms:** Desktop and mobile browsers (Windows, macOS, Linux, Android, iOS): mouse, keyboard and
touch. **Orientation:** landscape and portrait (the game fills any frame). **Suggested size:** 1280x720 (16:9; any
size works).

**Languages:** English (default) and French (Settings → language; also follows the browser language).

**Multiplayer:** No online play; 2 players on the same device. **Login:** not required, guests play everything.
**In-app purchases:** none.

## Ads in this build (Y8 SDK)

- The SDK loads only from Y8's CDN (`<script src="https://cdn.y8.com/minimal-sdk/2-0/y8.min.js" async>` in
  `<head>`) and is never bundled. It is initialized exactly as the portal snippet: a `y8sdk.ready` listener (once)
  calls `y8.sdk()`, then `init({ appId, autoLogin: true }, { gameId, preloadAdBreaks: 'on', sound: 'on', onReady })`,
  then `onAuth`, and `window.y8.emitReadyEvent()` covers an SDK that loaded first. Guests always play. No ad call
  before init.
- Interstitials: `showAd({ type: 'start' })` on a Play / 2 Players / Endless click, and `showAd({ type: 'next' })` on
  Next / Retry / Map / Menu / Rematch of a result screen. Never automatic, never during a duel. The first one on the
  player's first Start click once the SDK is ready, then at most one every 180 s (`src/platform/adpacer.ts`): none
  until 180 s after the last ad (any type) started. A skipped break, or one that shows no ad, continues at once.
- The game pauses and mutes in `beforeAd`, and resumes and restores the player's sound / music settings in `afterAd`.
  `adBreakDone` settles each request; `.catch()` and a timeout also settle it, exactly once, so the game never gets
  stuck.
- Rewarded (`type: 'reward'`): only from the optional buttons marked "▶ AD" + "Watch ad" ("Try <a locked weapon> for
  this duel", "Double coins", "Revive & keep fighting"). `beforeReward` calls `showAdFn()`, the reward is granted only
  in `adViewed`; `adDismissed` or no ad means no reward and the button says "Ad unavailable" (disabled), and the game
  goes on. Nothing essential is behind an ad.
- The game also pauses and mutes when the tab is hidden (`visibilitychange`) or the window loses focus (`blur`),
  and resumes when the player comes back.
- No other ad network, no external links, no "More games". Saves stay in localStorage (`stick-duel.save.v1`). With an
  ad blocker the game is fully playable and the rewarded buttons are shown disabled with "Ad unavailable".

## Rebuild

```sh
npm ci
npm run submission:y8        # vite --mode y8 → dist-y8/ → stick-duel-y8-v<version>.zip (the game zip) + checks
npm run test:e2e:y8          # Playwright test of dist-y8 with a stubbed Y8 SDK (180 s window, ad labels en + fr, …)
npm run build && npm run media:y8   # screenshots, promos and the recordVideo take (needs ImageMagick + ffmpeg)
npm run media-zip:y8         # stick-duel-y8-media-v<version>.zip (screenshots + video) + checks
npm run check:y8             # game zip + media folder checks
```
