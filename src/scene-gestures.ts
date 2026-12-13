export type SceneGestureMode = "tree" | "linked" | "particles" | "particle-pages" | "album" | "blocked";
type TreeAction = "next-theme" | "toggle-particles" | "link-trees";
export type SceneGesture = "previous-photo" | "next-photo" | "previous-group" | "next-group" | "scatter-particles" | TreeAction;

interface Point { x: number; y: number }
interface TimedPoint extends Point { time: number }
interface ScenePose { palm: Point; palmSpan: number; openPalm: boolean; victory: boolean; horns: boolean; three: boolean }

const sweepWindowMs = 310;
const maxFrameGapMs = 105;

export class SceneGestures {
  private mode: SceneGestureMode = "blocked";
  private settleUntil = 0;
  private hold?: TimedPoint & { action: TreeAction };
  private releaseSince?: number;
  private latched?: TreeAction;
  private swipe: TimedPoint[] = [];
  private swipeLockedUntil = 0;
  private swipeArmed = false;
  private previousPalm?: TimedPoint;
  private stillSince?: number;
  private palmHold?: TimedPoint & { latest: number };
  private palmTriggered = false;

  interrupt(time: number) {
    this.mode = "blocked";
    this.settleUntil = time + 180;
    this.hold = this.releaseSince = undefined;
    this.palmHold = undefined;
    this.clearSwipe();
  }

  update(pose: ScenePose, time: number, mode: SceneGestureMode): SceneGesture | undefined {
    if (mode === "blocked") { this.interrupt(time); return; }
    if (mode !== this.mode) {
      this.mode = mode;
      this.settleUntil = Math.max(this.settleUntil, time + 140);
      this.hold = undefined;
      this.palmHold = undefined;
      this.clearSwipe();
    }
    const action = pose.three ? (mode === "tree" && !pose.victory && !pose.horns ? "link-trees" : undefined)
      : pose.victory && !pose.horns ? "next-theme"
      : pose.horns && !pose.victory && mode !== "linked" ? "toggle-particles" : undefined;
    // An uncertain shape or a tracking dropout is not a deliberate release.
    if (this.latched && (pose.openPalm || (action && action !== this.latched))) {
      this.releaseSince ??= time;
      if (time - this.releaseSince >= 160) this.latched = undefined;
    } else {
      this.releaseSince = undefined;
    }
    if (time < this.settleUntil) return;

    const particles = mode === "particles" || mode === "particle-pages";
    if (!pose.openPalm) this.palmTriggered = false;
    if (particles && pose.openPalm && !action) {
      this.hold = undefined;
      if (this.holdOpenPalm(pose.palm, time)) {
        this.clearSwipe();
        return "scatter-particles";
      }
      if (mode === "particles") return;
    } else if (mode === "tree" || mode === "linked" || particles) {
      this.palmHold = undefined;
      this.clearSwipe();
      if (!action || action === this.latched) { this.hold = undefined; return; }
      const anchor = this.hold;
      if (!anchor || anchor.action !== action || Math.hypot(pose.palm.x - anchor.x, pose.palm.y - anchor.y) > .065) {
        this.hold = { ...pose.palm, time, action };
        return;
      }
      if (time - anchor.time < (action === "next-theme" ? 340 : 460)) return;
      this.latched = action;
      this.hold = undefined;
      return action;
    }

    if (!pose.openPalm) { this.clearSwipe(); return; }
    const palm = { ...pose.palm, time };
    const previous = this.previousPalm;
    this.previousPalm = palm;
    const gap = time - (previous?.time ?? time);
    if (!previous || gap > maxFrameGapMs) {
      this.swipe = [palm];
      this.swipeArmed = false;
      this.stillSince = time;
      return;
    }

    if (!this.swipeArmed) {
      const speed = Math.hypot(palm.x - previous.x, palm.y - previous.y) * 1000 / Math.max(gap, 1);
      if (speed > .24) this.stillSince = undefined;
      else this.stillSince ??= time;
      if (time >= this.swipeLockedUntil && time - (this.stillSince ?? time) >= 150) {
        this.swipeArmed = true;
        this.swipe = [palm];
      }
      return;
    }

    this.swipe = this.swipe.filter((point) => time - point.time <= sweepWindowMs);
    this.swipe.push(palm);
    const minDistance = Math.max(.16, Math.min(.23, pose.palmSpan * 1.28));
    const direction = this.detectSwipe(palm, minDistance);
    if (!direction) return;
    this.swipeLockedUntil = time + 420;
    this.palmHold = undefined;
    this.clearSwipe();
    if (mode === "particle-pages") return direction < 0 ? "next-group" : "previous-group";
    return direction < 0 ? "next-photo" : "previous-photo";
  }

  private holdOpenPalm(point: Point, time: number) {
    if (this.palmTriggered) return false;
    const hold = this.palmHold;
    if (!hold || time - hold.latest > maxFrameGapMs || Math.hypot(point.x - hold.x, point.y - hold.y) > .048) {
      this.palmHold = { ...point, time, latest: time };
      return false;
    }
    hold.latest = time;
    if (time - hold.time < 760) return false;
    this.palmTriggered = true;
    return true;
  }

  private clearSwipe() {
    this.swipe = [];
    this.swipeArmed = false;
    this.previousPalm = this.stillSince = undefined;
  }

  private detectSwipe(end: TimedPoint, minDistance: number) {
    let xTravel = 0;
    let yTravel = 0;
    let leftSteps = 0;
    let rightSteps = 0;
    for (let i = this.swipe.length - 2; i >= 0; i--) {
      const start = this.swipe[i];
      const next = this.swipe[i + 1];
      const step = next.x - start.x;
      xTravel += Math.abs(step);
      yTravel += Math.abs(next.y - start.y);
      if (step < -.018) leftSteps++;
      if (step > .018) rightSteps++;
      const elapsed = end.time - start.time;
      if (elapsed < 95 || this.swipe.length - i < 4) continue;
      const dx = end.x - start.x;
      const horizontal = Math.abs(dx);
      const steps = dx < 0 ? leftSteps : rightSteps;
      if (horizontal >= minDistance && horizontal >= elapsed * .00073 &&
          horizontal >= xTravel * .80 && yTravel <= horizontal * .48 && steps >= 2) {
        return Math.sign(dx);
      }
    }
    return 0;
  }
}
