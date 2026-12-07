/**
 * One alert queue for the HUD's toasts (gameplay-loop.md §3.7 U6): one toast on screen at a
 * time; a repeat of the showing or a waiting alert merges into it ("… ×3") instead of
 * stacking; problems go ahead of good news; only a few wait, the oldest news dropped first.
 * Pure: the HUD owns the element and the timers.
 */

export type Tone = "good" | "error" | "info";

export interface Alert {
  readonly text: string;
  readonly tone: Tone;
  count: number;
}

/** How many alerts may wait behind the one on screen. */
export const MAX_WAITING = 3;

/** What `push` did: start showing it, merge it into the one on screen, or leave it waiting. */
export type PushResult = "show" | "merged" | "waiting";

export class AlertQueue {
  private showing: Alert | null = null;
  private readonly waiting: Alert[] = [];

  /** The alert on screen, if any. */
  get current(): Alert | null {
    return this.showing;
  }

  /** How many alerts wait behind the one on screen. */
  get backlog(): number {
    return this.waiting.length;
  }

  push(text: string, tone: Tone): PushResult {
    const same = (a: Alert): boolean => a.text === text && a.tone === tone;
    if (this.showing && same(this.showing)) {
      this.showing.count++;
      return "merged";
    }
    const queued = this.waiting.find(same);
    if (queued) {
      queued.count++;
      return "waiting";
    }
    const alert: Alert = { text, tone, count: 1 };
    if (!this.showing) {
      this.showing = alert;
      return "show";
    }
    // a problem goes ahead of every waiting piece of good news, behind earlier problems
    const at = tone === "error" ? this.waiting.findIndex((a) => a.tone !== "error") : -1;
    this.waiting.splice(at < 0 ? this.waiting.length : at, 0, alert);
    while (this.waiting.length > MAX_WAITING) {
      const news = this.waiting.findIndex((a) => a.tone !== "error");
      this.waiting.splice(news < 0 ? 0 : news, 1);
    }
    return "waiting";
  }

  /** The alert on screen has gone; the next one (if any) takes its place. */
  done(): Alert | null {
    this.showing = this.waiting.shift() ?? null;
    return this.showing;
  }
}

/** The toast's words: "×N" once the same alert came N times. */
export function alertText(a: Alert): string {
  return a.count > 1 ? `${a.text} ×${a.count}` : a.text;
}

/**
 * One banner at a time (§3.7 U6): of the banners that want to show, ordered most urgent
 * first, the index of the one that does; -1 when none. The rest wait their turn.
 */
export function bannerToShow(wants: readonly boolean[]): number {
  return wants.indexOf(true);
}
