import { SceneGestures, type SceneGesture, type SceneGestureMode } from "./scene-gestures";

interface Landmark { x: number; y: number; z: number }
interface Point { x: number; y: number }
type Phase = "neutral" | "pinch" | "fist";

export interface HandSample extends Point {
  pinch: boolean;
  fist: boolean;
  openPalm?: Point;
  treeMotion?: { turn: number; height: number };
  action?: SceneGesture;
  motion?: { raw: Point; filtered: Point };
}

export interface HandPose {
  aim: Point;
  palm: Point;
  gap: number;
  fist: boolean;
  openPalm: boolean;
  victory: boolean;
  horns: boolean;
  three: boolean;
  palmSpan: number;
}

const enterPinch = .27;
const exitPinch = .40;
export const trackingTimeoutMs = 195;

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const subtract = (a: Point, b: Point) => ({ x: a.x - b.x, y: a.y - b.y });
const add = (a: Point, b: Point) => ({ x: a.x + b.x, y: a.y + b.y });
const midpoint = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

export function measureHand(points: Landmark[], world: Landmark[] | undefined, aspect: number): HandPose | undefined {
  if (points.length !== 21 || ![0, 5, 9, 17].every((id) => {
    const { x, y } = points[id];
    return x > -.06 && x < 1.06 && y > -.06 && y < 1.06;
  })) return;
  const screen = points.map((point) => ({ x: point.x * aspect, y: point.y }));
  const size = Math.max(distance(screen[0], screen[9]), distance(screen[5], screen[17]));
  if (size < .045) return;

  const shape = world?.length === 21 ? world : points.map((point) => ({ ...point, x: point.x * aspect, z: point.z * aspect }));
  const gap3 = (a: number, b: number) => Math.hypot(shape[a].x - shape[b].x, shape[a].y - shape[b].y, shape[a].z - shape[b].z);
  const palm3 = Math.max(gap3(0, 9), gap3(5, 17), .001);
  const planarGap = distance(screen[4], screen[8]) / size;
  // A little depth helps reject fingertips that overlap only in the camera projection.
  const gap = Math.max(planarGap, .74 * planarGap + .26 * gap3(4, 8) / palm3);
  const fingers = [5, 9, 13, 17].map((base) => {
    const joint = base + 1;
    const tip = base + 3;
    const length = gap3(base, joint) + gap3(joint, joint + 1) + gap3(joint + 1, tip);
    return {
      folded: gap3(base, tip) < palm3 * .59 && gap3(0, tip) < gap3(0, joint) + palm3 * .06,
      extended: gap3(base, tip) >= length * .87 && gap3(0, tip) > gap3(0, joint) + palm3 * .17,
    };
  });
  const aim = midpoint(points[4], points[8]);
  const palm = midpoint(points[0], midpoint(points[9], midpoint(points[5], points[17])));
  const [index, middle, ring, pinky] = fingers;
  const spread = distance(screen[8], screen[12]) / size;
  return {
    aim: { x: 1 - aim.x, y: aim.y },
    palm: { x: 1 - palm.x, y: palm.y },
    gap,
    fist: fingers.every((finger) => finger.folded),
    openPalm: gap >= .48 && fingers.every((finger) => finger.extended),
    victory: gap > exitPinch && index.extended && middle.extended && ring.folded && pinky.folded && spread >= .28,
    horns: gap > exitPinch && index.extended && middle.folded && ring.folded && pinky.extended,
    three: gap > exitPinch && index.extended && middle.extended && ring.extended && pinky.folded,
    palmSpan: size / aspect,
  };
}

class CursorFilter {
  private point?: Point;
  private raw?: Point;
  private speed = 0;
  private time = 0;

  update(raw: Point, time: number, dragging: boolean) {
    const previous = this.point ?? raw;
    const rawMotion = subtract(raw, this.raw ?? raw);
    const dt = Math.min(.125, Math.max(.012, (time - this.time) / 1000));
    const speed = Math.hypot(rawMotion.x, rawMotion.y) / dt;
    this.speed += (speed - this.speed) * Math.min(1, dt * 11);
    const cutoff = (dragging ? 1.9 : 2.7) + Math.min(7.8, this.speed * 13);
    const gain = 1 - Math.exp(-dt * Math.PI * 2 * cutoff);
    const next = { x: previous.x + (raw.x - previous.x) * gain, y: previous.y + (raw.y - previous.y) * gain };
    this.raw = raw;
    this.point = next;
    this.time = time;
    return { point: next, motion: { raw: rawMotion, filtered: subtract(next, previous) } };
  }

  reset(point?: Point, time = 0) {
    this.point = this.raw = point;
    this.speed = 0;
    this.time = time;
  }
}

export class HandTracking {
  private phase: Phase = "neutral";
  private pending: { phase: Phase; since: number } | undefined;
  private lastSeen = -Infinity;
  private neutralSince: number | undefined;
  private armed = false;
  private live = false;
  private aim = new CursorFilter();
  private drag = new CursorFilter();
  private aimAtPinch?: Point;
  private dragOffset?: Point;
  private cursor?: Point;
  private sceneGestures = new SceneGestures();
  private steering?: Point & { mode: SceneGestureMode; since: number };

  private steer(palm: Point | undefined, time: number, mode: SceneGestureMode) {
    const anchor = this.steering;
    if (!palm || (mode !== "tree" && mode !== "linked")) {
      this.steering = undefined;
      return;
    }
    // Start each stroke in place. Reject tracker jumps and small resting tremors.
    if (!anchor || mode !== anchor.mode || distance(anchor, palm) > .19) {
      this.steering = { ...palm, mode, since: time };
      return;
    }
    if (time - anchor.since < 120) {
      anchor.x = palm.x;
      anchor.y = palm.y;
      return;
    }
    const dx = palm.x - anchor.x;
    const step = Math.sign(dx) * Math.max(0, Math.abs(dx) - .012);
    anchor.x += step;
    anchor.y += (palm.y - anchor.y) * .48;
    return { turn: -step * 6.5, height: Math.max(0, Math.min(1, (.82 - anchor.y) / .56)) };
  }

  update(pose: HandPose, time: number, mode: SceneGestureMode = "blocked"): HandSample {
    if (time - this.lastSeen >= trackingTimeoutMs) this.reset();
    this.live = true;
    const dt = time - this.lastSeen;
    this.lastSeen = time;
    // Missing samples or a long inference frame cannot complete a gesture.
    if (dt > 115) {
      this.steering = undefined;
      this.pending = undefined;
      this.aimAtPinch = undefined;
      this.neutralSince = undefined;
      this.sceneGestures.interrupt(time);
    }
    const aim = this.aim.update(pose.aim, time, false).point;
    if (!this.armed) {
      if (pose.gap > exitPinch && !pose.fist) {
        this.neutralSince ??= time;
        this.armed = time - this.neutralSince >= 65;
      } else {
        this.neutralSince = undefined;
      }
    }

    let motion: HandSample["motion"];
    if (this.phase === "neutral" && this.armed) {
      if (pose.fist) {
        this.aimAtPinch = undefined;
        if (this.confirm("fist", time, 120)) this.phase = "fist";
      } else if (pose.gap < enterPinch) {
        this.aimAtPinch ??= this.cursor ?? aim;
        if (this.confirm("pinch", time, 72)) {
          this.phase = "pinch";
          this.cursor = this.aimAtPinch;
          this.dragOffset = subtract(this.cursor, pose.palm);
          this.drag.reset(this.cursor, time);
        }
      } else {
        this.aimAtPinch = undefined;
        this.pending = undefined;
      }
    } else if (this.phase === "pinch") {
      if (pose.fist) {
        if (this.confirm("fist", time, 120)) this.phase = "fist";
      } else if (pose.gap > exitPinch) {
        if (this.confirm("neutral", time, 88)) this.phase = "neutral";
      } else {
        this.pending = undefined;
        const adjusted = this.drag.update(add(pose.palm, this.dragOffset!), time, true);
        this.cursor = adjusted.point;
        motion = adjusted.motion;
      }
    } else if (this.phase === "fist") {
      if (pose.fist) this.pending = undefined;
      else if (pose.gap > exitPinch && this.confirm("neutral", time, 100)) this.phase = "neutral";
      else if (pose.gap <= exitPinch) this.pending = undefined;
    }

    if (this.phase === "neutral") this.cursor = this.aimAtPinch && this.pending?.phase === "pinch" ? this.aimAtPinch : aim;
    const canAct = this.armed && this.phase === "neutral" && !this.pending && !pose.fist && pose.gap > exitPinch;
    const action = this.sceneGestures.update(pose, time, canAct ? mode : "blocked");
    const openPalm = canAct && pose.openPalm ? pose.palm : undefined;
    const treeMotion = this.steer(openPalm, time, mode);
    return { ...(this.cursor ?? aim), pinch: this.phase === "pinch", fist: this.phase === "fist", openPalm, motion, action, treeMotion };
  }

  missing(time: number) {
    this.steering = undefined;
    this.sceneGestures.interrupt(time);
    this.pending = undefined;
    this.neutralSince = undefined;
    if (this.phase === "neutral") this.aimAtPinch = undefined;
    if (!this.live || time - this.lastSeen < trackingTimeoutMs) return false;
    this.reset();
    return true;
  }

  reset() {
    this.steering = undefined;
    this.phase = "neutral";
    this.pending = undefined;
    this.neutralSince = undefined;
    this.aimAtPinch = undefined;
    this.dragOffset = undefined;
    this.cursor = undefined;
    this.live = this.armed = false;
    this.lastSeen = -Infinity;
    this.aim.reset();
    this.drag.reset();
  }

  private confirm(phase: Phase, time: number, duration: number) {
    if (this.pending?.phase !== phase) this.pending = { phase, since: time };
    if (time - this.pending.since < duration) return false;
    this.pending = undefined;
    this.aimAtPinch = phase === "pinch" ? this.aimAtPinch : undefined;
    return true;
  }
}
