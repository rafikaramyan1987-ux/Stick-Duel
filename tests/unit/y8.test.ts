import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AD_PACE_MS, AdPacer } from '../../src/platform/adpacer';
import { AD_MAX_MS, AD_START_TIMEOUT_MS, Y8_APP_ID, Y8_GAME_ID, Y8Platform, type Y8ShowAdOptions } from '../../src/platform/y8';

type Handler = () => void;
type Behave = (o: Y8ShowAdOptions) => Promise<unknown> | unknown;

/**
 * minimal window / document with event listeners, a `y8` global and a recordable showAd. The 180 s ad pacer runs on
 * `clock.t` (ms since game start): by default the game has been running 180 s, so the first interstitial is allowed;
 * `fresh: true` starts right at game start.
 */
function env(behave: Behave = () => new Promise(() => {}), opts: { sdk?: boolean; loadedEarly?: boolean; fresh?: boolean } = {}) {
  const on: Record<string, { fn: Handler; once?: boolean }[]> = {};
  const target = () => ({
    addEventListener: (t: string, fn: Handler, o?: { once?: boolean }) => (on[t] ??= []).push({ fn, once: o?.once }),
  });
  const fire = (t: string) => {
    const hs = on[t] ?? [];
    on[t] = hs.filter((h) => !h.once);
    hs.forEach((h) => h.fn());
  };
  const calls: string[] = [];
  const sdk = {
    init: vi.fn((_app: unknown, ad: { onReady: () => void }) => {
      calls.push('init');
      ad.onReady();
    }),
    onAuth: vi.fn(),
    showAd: vi.fn((o: Y8ShowAdOptions) => {
      calls.push(`showAd:${o.type}`);
      return behave(o);
    }),
  };
  const win = {
    ...target(),
    y8: opts.sdk === false ? undefined : { sdk: () => sdk, emitReadyEvent: () => opts.loadedEarly && fire('y8sdk.ready') },
  };
  const doc = { ...target(), hidden: false };
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', doc);
  const log: string[] = [];
  const clock = { t: 0 };
  const y8 = new Y8Platform({ onAdPause: (p) => log.push(p ? 'pause' : 'resume') }, undefined, undefined, new AdPacer(() => clock.t));
  if (!opts.fresh) clock.t = AD_PACE_MS;
  return { y8, sdk, calls, log, fire, doc, clock };
}

async function ready(e: ReturnType<typeof env>) {
  const p = e.y8.init(1000);
  e.fire('y8sdk.ready');
  await p;
}

/** a break that plays the documented callbacks: beforeAd → (reward: adViewed / adDismissed) → afterAd → adBreakDone */
const plays =
  (result: 'viewed' | 'dismissed' = 'viewed'): Behave =>
  (o) =>
    new Promise<void>((res) => {
      const play = () => {
        o.beforeAd?.();
        setTimeout(() => {
          if (o.type === 'reward') (result === 'viewed' ? o.adViewed : o.adDismissed)?.();
          o.afterAd?.();
          o.adBreakDone?.({ breakStatus: result });
          res();
        }, 1000);
      };
      if (o.type === 'reward') o.beforeReward?.(play);
      else play();
    });

async function settled<T>(pr: Promise<T>): Promise<{ done: boolean; value?: T }> {
  let out: { done: boolean; value?: T } = { done: false };
  void pr.then((value) => (out = { done: true, value }));
  await vi.advanceTimersByTimeAsync(0);
  return out;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'info').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Y8 SDK init', () => {
  it('portal snippet: y8sdk.ready → y8.sdk(), init({ appId, autoLogin }, { gameId, preloadAdBreaks, sound, onReady }), onAuth', async () => {
    const e = env();
    await ready(e);
    expect(Y8_APP_ID).toBe('6af4b1f4ca1c6869a74e0a2f');
    expect(Y8_GAME_ID).toBe('292551');
    expect(e.sdk.init).toHaveBeenCalledTimes(1);
    const [app, ad] = e.sdk.init.mock.calls[0]!;
    expect(app).toEqual({ appId: Y8_APP_ID, autoLogin: true });
    expect(ad).toMatchObject({ gameId: Y8_GAME_ID, preloadAdBreaks: 'on', sound: 'on' });
    expect(typeof (ad as { onReady: unknown }).onReady).toBe('function');
    expect(e.sdk.onAuth).toHaveBeenCalledTimes(1);
    expect(e.y8.initialized && e.y8.ready).toBe(true);
    expect(e.y8.adsUnavailable()).toBeNull();
    e.fire('y8sdk.ready'); // listener was { once: true }
    expect(e.sdk.init).toHaveBeenCalledTimes(1);
  });

  it('SDK loaded before the listener: emitReadyEvent() makes it announce itself', async () => {
    const e = env(undefined, { loadedEarly: true });
    await e.y8.init(1000);
    expect(e.calls).toEqual(['init']);
  });

  it('ad blocker (no SDK): init gives up after the wait, no ad call, rewarded hidden, game continues', async () => {
    const e = env(undefined, { sdk: false });
    const p = e.y8.init(1000);
    await vi.advanceTimersByTimeAsync(1000);
    await p;
    expect(e.y8.adsUnavailable()).toBe('disabled');
    await e.y8.preroll();
    await e.y8.midgame();
    await expect(e.y8.rewarded()).resolves.toBe(false);
    expect(e.calls).toEqual([]);
    expect(e.y8.storage()).toBeNull();
  });

  it('no ad call before init', async () => {
    const e = env();
    const p = e.y8.init(1000);
    await e.y8.preroll();
    await e.y8.midgame();
    expect(e.calls).toEqual([]);
    e.fire('y8sdk.ready');
    await p;
    expect(e.calls).toEqual(['init']);
  });
});

describe('Y8 interstitials', () => {
  it("'start' once on the first Play, then 'next' at most every 180 s; paused in beforeAd, resumed in afterAd", async () => {
    const e = env(plays());
    await ready(e);
    const a = e.y8.preroll();
    expect(e.log).toEqual(['pause']);
    await vi.advanceTimersByTimeAsync(1000);
    await a;
    expect(e.log).toEqual(['pause', 'resume']);
    await e.y8.preroll(); // second Play: nothing
    for (let i = 0; i < 3; i++) {
      e.clock.t += AD_PACE_MS;
      const n = e.y8.midgame();
      await vi.advanceTimersByTimeAsync(1000);
      await n;
    }
    expect(e.calls).toEqual(['init', 'showAd:start', 'showAd:next', 'showAd:next', 'showAd:next']);
    const opts = e.sdk.showAd.mock.calls[1]![0];
    expect(opts.beforeReward).toBeUndefined();
  });

  it('no ad (adBreakDone only): continues at once, never paused', async () => {
    const e = env((o) => o.adBreakDone?.({ breakStatus: 'frequencyCapped' }));
    await ready(e);
    expect((await settled(e.y8.midgame())).done).toBe(true);
    expect(e.log).toEqual([]);
  });

  it('a rejected showAd() settles, the game resumes', async () => {
    const e = env((o) => {
      o.beforeAd?.();
      return Promise.reject(new Error('no fill'));
    });
    await ready(e);
    expect((await settled(e.y8.midgame())).done).toBe(true);
    expect(e.log).toEqual(['pause', 'resume']);
  });

  it('nothing happens at all: settles after 8 s; a started break that never ends after AD_MAX_MS', async () => {
    const e = env();
    await ready(e);
    const a = e.y8.midgame();
    await vi.advanceTimersByTimeAsync(AD_START_TIMEOUT_MS - 1);
    expect((await settled(a)).done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect((await settled(a)).done).toBe(true);

    const e2 = env((o) => {
      o.beforeAd?.();
      return new Promise(() => {});
    });
    await ready(e2);
    const b = e2.y8.midgame();
    await vi.advanceTimersByTimeAsync(AD_START_TIMEOUT_MS);
    expect((await settled(b)).done).toBe(false);
    await vi.advanceTimersByTimeAsync(AD_MAX_MS);
    expect((await settled(b)).done).toBe(true);
    expect(e2.log).toEqual(['pause', 'resume']);
  });

  it('settles exactly once: adBreakDone + rejection + timeouts', async () => {
    const e = env((o) => {
      o.beforeAd?.();
      o.afterAd?.();
      o.adBreakDone?.({ breakStatus: 'viewed' });
      o.adBreakDone?.({ breakStatus: 'viewed' });
      return Promise.reject(new Error('late'));
    });
    await ready(e);
    await e.y8.midgame();
    await vi.advanceTimersByTimeAsync(AD_MAX_MS);
    expect(e.log).toEqual(['pause', 'resume']);
  });

  it('never during gameplay', async () => {
    const e = env(plays());
    await ready(e);
    e.y8.gameplayStart();
    await e.y8.midgame();
    expect(e.calls).toEqual(['init']);
  });
});

describe('Y8 ad scheduler: at most one interstitial every 180 s', () => {
  /** one interstitial break (a result screen's button), played to its end */
  async function brk(e: ReturnType<typeof env>, kind: 'midgame' | 'preroll' = 'midgame') {
    const p = e.y8[kind]();
    await vi.advanceTimersByTimeAsync(1000);
    await p;
  }
  const shown = (e: ReturnType<typeof env>) => e.calls.filter((c) => c !== 'init');

  it('AdPacer: blocked for 180 s from game start and from the last ad, allowed at 180 s', () => {
    let t = 1_000_000;
    const p = new AdPacer(() => t);
    expect(p.canShowInterstitial()).toBe(false);
    expect(p.msUntilNext()).toBe(AD_PACE_MS);
    t += AD_PACE_MS - 1;
    expect(p.canShowInterstitial()).toBe(false);
    expect(p.msUntilNext()).toBe(1);
    t += 1;
    expect(p.canShowInterstitial()).toBe(true);
    expect(p.msUntilNext()).toBe(0);
    p.markAdShown();
    expect(p.canShowInterstitial()).toBe(false);
    t += 179_999;
    expect(p.canShowInterstitial()).toBe(false);
    t += 1;
    expect(p.canShowInterstitial()).toBe(true);
  });

  it('first 180 s after game start: no start ad on Play and no next ad at level end / retry / menu', async () => {
    const e = env(plays(), { fresh: true });
    await ready(e);
    e.clock.t = 5_000;
    await brk(e, 'preroll'); // first Play
    for (const t of [40_000, 80_000, 120_000, 179_999]) {
      e.clock.t = t;
      await brk(e); // a level ends: Next / Retry / Menu
    }
    expect(shown(e)).toEqual([]);
    expect(e.log).toEqual([]);
    e.clock.t = AD_PACE_MS;
    await brk(e);
    expect(shown(e)).toEqual(['showAd:next']);
  });

  it('never an interstitial after every level: levels of 30–60 s get one ad per 180 s at most', async () => {
    const e = env(plays());
    await ready(e);
    const times: number[] = [];
    const before = () => shown(e).length;
    for (let level = 0; level < 20; level++) {
      e.clock.t += 30_000 + (level % 4) * 10_000; // a level lasts 30–60 s
      const n = before();
      await brk(e);
      if (before() > n) times.push(e.clock.t);
    }
    expect(times.length).toBeGreaterThan(1);
    expect(times.length).toBeLessThan(20 / 2);
    for (let i = 1; i < times.length; i++) expect(times[i]! - times[i - 1]!).toBeGreaterThanOrEqual(AD_PACE_MS);
  });

  it('the timestamp is set when an ad starts: a break with no ad does not reset it', async () => {
    let fill = false;
    const e = env((o) => (fill ? plays()(o) : o.adBreakDone?.({ breakStatus: 'noAdPreloaded' })));
    await ready(e);
    await brk(e); // allowed, no fill
    e.clock.t += 1000;
    fill = true;
    await brk(e); // still allowed: nothing was shown
    expect(shown(e)).toEqual(['showAd:next', 'showAd:next']);
    e.clock.t += AD_PACE_MS - 1;
    await brk(e);
    expect(shown(e)).toHaveLength(2);
  });

  it('a rewarded ad counts as an ad (it interrupts play) but is never itself blocked', async () => {
    const e = env(plays('viewed'), { fresh: true });
    await ready(e);
    e.clock.t = 10_000; // inside the first 180 s: rewarded still works (the player asked for it)
    const r = e.y8.rewarded();
    await vi.advanceTimersByTimeAsync(1000);
    await expect(r).resolves.toBe(true);
    e.clock.t = 10_000 + AD_PACE_MS - 1;
    await brk(e);
    expect(shown(e)).toEqual(['showAd:reward']);
    e.clock.t = 10_000 + AD_PACE_MS;
    await brk(e);
    expect(shown(e)).toEqual(['showAd:reward', 'showAd:next']);
    e.clock.t += 60_000;
    const r2 = e.y8.rewarded(); // a second rewarded right after an interstitial: allowed
    await vi.advanceTimersByTimeAsync(1000);
    await expect(r2).resolves.toBe(true);
    expect(shown(e)).toEqual(['showAd:reward', 'showAd:next', 'showAd:reward']);
  });

  it('the start ad is only tried on the first Play (a Play after the window does not bring it back)', async () => {
    const e = env(plays(), { fresh: true });
    await ready(e);
    e.clock.t = 1_000;
    await brk(e, 'preroll');
    e.clock.t = 400_000;
    await brk(e, 'preroll');
    expect(shown(e)).toEqual([]);
  });

  it('default clock: the platform made at boot counts the 180 s from that moment (Date.now)', async () => {
    vi.setSystemTime(new Date('2026-11-30T12:00:00Z'));
    const e = env(plays());
    const y8 = new Y8Platform({ onAdPause: () => {} });
    expect(y8.pacer.canShowInterstitial()).toBe(false);
    vi.setSystemTime(new Date('2026-11-30T12:02:59.999Z'));
    expect(y8.pacer.canShowInterstitial()).toBe(false);
    vi.setSystemTime(new Date('2026-11-30T12:03:00Z'));
    expect(y8.pacer.canShowInterstitial()).toBe(true);
    expect(e.calls).toEqual([]);
  });
});

describe('Y8 rewarded', () => {
  it('beforeReward calls showAdFn; reward only after adViewed', async () => {
    const e = env(plays('viewed'));
    await ready(e);
    const r = e.y8.rewarded();
    await vi.advanceTimersByTimeAsync(1000);
    await expect(r).resolves.toBe(true);
    expect(e.calls).toEqual(['init', 'showAd:reward']);
    expect(e.log).toEqual(['pause', 'resume']);
  });

  it('adDismissed: no reward', async () => {
    const e = env(plays('dismissed'));
    await ready(e);
    const r = e.y8.rewarded();
    await vi.advanceTimersByTimeAsync(1000);
    await expect(r).resolves.toBe(false);
  });

  it('no ad (beforeReward never called): no reward, at once', async () => {
    const e = env((o) => o.adBreakDone?.({ breakStatus: 'noAdPreloaded' }));
    await ready(e);
    expect(await settled(e.y8.rewarded())).toEqual({ done: true, value: false });
  });
});

describe('Y8 focus / visibility', () => {
  it('pauses + mutes when hidden or blurred, resumes when both are back; nested with an ad', async () => {
    const e = env(plays());
    await ready(e);
    e.doc.hidden = true;
    e.fire('visibilitychange');
    e.fire('blur');
    expect(e.log).toEqual(['pause']);
    e.doc.hidden = false;
    e.fire('visibilitychange');
    expect(e.log).toEqual(['pause']);
    e.fire('focus');
    expect(e.log).toEqual(['pause', 'resume']);
    // during an ad the game stays paused until the ad and the blur are both over
    const a = e.y8.midgame();
    e.fire('blur');
    await vi.advanceTimersByTimeAsync(1000);
    await a;
    expect(e.log).toEqual(['pause', 'resume', 'pause']);
    e.fire('focus');
    expect(e.log).toEqual(['pause', 'resume', 'pause', 'resume']);
  });
});
