/**
 * Y8 rule: at most one interstitial every 180 s.
 *
 * - One timestamp: the last ad that interrupted play (an interstitial or a rewarded ad that actually started).
 * - It starts at game start, so no interstitial is shown during the first 180 s of a session.
 * - An interstitial (level end, retry, menu, first Play…) is skipped while less than 180 s have passed since that
 *   timestamp; the game then simply continues. So there is never an interstitial after every level.
 *
 * Only the Y8 adapter (src/platform/y8.ts) uses it; the other portals keep their own pacing.
 */
export const AD_PACE_MS = 180_000;

export class AdPacer {
  private lastAdAt: number;

  constructor(
    private readonly now: () => number = () => Date.now(),
    private readonly interval = AD_PACE_MS,
  ) {
    // counts from game start: no interstitial during the first 180 s
    this.lastAdAt = now();
  }

  /** an interstitial may be requested now */
  canShowInterstitial(): boolean {
    return this.now() - this.lastAdAt >= this.interval;
  }

  /** an ad (any type) has just started: the next interstitial waits 180 s from here */
  markAdShown(): void {
    this.lastAdAt = this.now();
  }

  /** ms until an interstitial is allowed again (0 = allowed now) */
  msUntilNext(): number {
    return Math.max(0, this.interval - (this.now() - this.lastAdAt));
  }
}
