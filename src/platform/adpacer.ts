/**
 * Y8 interstitial rule (build 1.0.2, after Y8's review of 1.0.1: "no interstitial ads were detected").
 *
 * - The FIRST interstitial is allowed on the player's first Start / Play click (once the Y8 SDK is ready): there is no
 *   waiting window at game start.
 * - After that, an interstitial (on a Start, Restart / Retry, Next level or Back-to-menu click) is allowed only when at
 *   least 180 s have passed since the last ad of any kind that actually started (interstitial or rewarded).
 * - Rewarded ads are never blocked (the player asked for one), but one restarts the 180 s.
 * - A break that showed no ad (no fill, SDK not ready, skipped) does not count: the next click may try again.
 *
 * The callers only ever ask from a player's click outside gameplay (App.prerollThen / App.breakThen, and the Y8
 * adapter refuses interstitials during a duel), so there is never an ad without a click, during play, or after every
 * level. Only the Y8 adapter (src/platform/y8.ts) uses it; the other portals keep their own pacing.
 */
export const AD_PACE_MS = 180_000;

export class AdPacer {
  /** when the last ad started; null = no ad yet this session */
  private lastAdAt: number | null = null;

  constructor(
    private readonly now: () => number = () => Date.now(),
    private readonly interval = AD_PACE_MS,
  ) {}

  /** an interstitial may be requested now (always for the first one) */
  canShowInterstitial(): boolean {
    return this.lastAdAt === null || this.now() - this.lastAdAt >= this.interval;
  }

  /** an ad (any type) has just started: the next interstitial waits 180 s from here */
  markAdShown(): void {
    this.lastAdAt = this.now();
  }

  /** ms until an interstitial is allowed again (0 = allowed now) */
  msUntilNext(): number {
    if (this.lastAdAt === null) return 0;
    return Math.max(0, this.interval - (this.now() - this.lastAdAt));
  }
}
