import { t } from '../i18n';
import { clear, h } from './dom';

/**
 * Y8 build only (App.adButton calls it behind `import.meta.env.VITE_PLATFORM === 'y8'`, so the other builds drop it).
 *
 * Y8 reviewers' rule (build 1.0.1): every button that plays a rewarded ad says so: a "▶ AD" badge, the reward, and a
 * "Watch ad" line in the player's language. When no ad can be played (no SDK / ad blocker) the button is disabled and
 * says "Ad unavailable"; after a try that brought no completed ad (no fill, closed early) it says "Ad unavailable",
 * disabled, for 2.5 s, then can be tried again. The reward is given only once the rewarded ad has completed.
 */
export interface Y8AdButtonOptions {
  /** the reward, e.g. "Double coins" */
  label: string;
  onReward: () => void;
  /** no ad can be played at all (Platform.adsUnavailable() !== null) */
  unavailable: boolean;
  /** plays the rewarded ad; true only after it completed */
  rewarded: () => Promise<boolean>;
  /** how long "Ad unavailable" stays after a failed try */
  failMs: number;
  /** the game's button factory (classes, id, click sound) */
  button: (onclick: () => void) => HTMLButtonElement;
}

export function y8AdButton(o: Y8AdButtonOptions): HTMLButtonElement {
  injectStyle();
  const badge = () => h('span.adbadge', { 'aria-hidden': 'true' }, '▶ AD');
  const offer = () => [badge(), h('span.adtext', {}, h('span.adlabel', {}, o.label), h('span.adwatch', {}, t('ad.watch')))];
  const unavailable = () => [badge(), h('span.adtext', {}, h('span.adlabel', {}, t('ad.unavailable')))];
  const set = (parts: HTMLElement[], aria: string) => {
    clear(b);
    b.append(...parts);
    b.setAttribute('aria-label', aria);
  };
  const showOffer = () => set(offer(), `${o.label} (${t('ad.watch')})`);
  const b = o.button(() => {
    if (b.disabled) return;
    b.disabled = true;
    b.classList.add('waiting');
    b.setAttribute('aria-busy', 'true');
    void o.rewarded().then((ok) => {
      b.classList.remove('waiting');
      b.removeAttribute('aria-busy');
      if (ok) {
        o.onReward();
        return;
      }
      set(unavailable(), t('ad.unavailable'));
      b.classList.add('failed');
      window.setTimeout(() => {
        showOffer();
        b.classList.remove('failed');
        b.disabled = false;
      }, o.failMs);
    });
  });
  if (o.unavailable) {
    set(unavailable(), t('ad.unavailable'));
    b.disabled = true;
    b.classList.add('unavailable');
  } else showOffer();
  return b;
}

const CSS = `
.btn.ad.y8ad{display:inline-flex;align-items:center;justify-content:center;gap:9px;max-width:100%;text-align:left}
.btn.ad.y8ad::first-letter{color:inherit}
.adbadge{flex:none;display:inline-block;background:var(--ink);color:#fff;font-size:12px;line-height:1;letter-spacing:.04em;padding:4px 6px 3px;border-radius:6px;white-space:nowrap}
.adtext{display:flex;flex-direction:column;align-items:flex-start;min-width:0;line-height:1.12}
.adwatch{font-size:.72em;opacity:.85}
.btn.ad.y8ad.unavailable,.btn.ad.y8ad.failed{background:linear-gradient(#f2eee6,#d8d3e0);font-size:15px}
.btn.ad.y8ad.unavailable .adbadge,.btn.ad.y8ad.failed .adbadge{background:#8a8598}
`;

function injectStyle(): void {
  if (document.getElementById('y8ad-style')) return;
  document.head.append(h('style#y8ad-style', {}, CSS));
}
