import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createServer } from "vite";

let vite;
let HandTracking;
let measureHand;

before(async () => {
  vite = await createServer({
    configFile: false,
    appType: "custom",
    optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, ws: false, watch: null },
  });
  ({ HandTracking, measureHand } = await vite.ssrLoadModule("/src/hand-tracking.ts"));
});

after(async () => { await vite?.close(); });

function simulation(mode = "album") {
  const tracker = new HandTracking();
  let time = 0;
  let palm = { x: .55, y: .5 };
  const events = [];
  const frame = (gesture = {}, point = palm) => {
    palm = point;
    time += 40;
    const sample = tracker.update({
      aim: palm, palm, palmSpan: .12, gap: .70, fist: false, openPalm: true, victory: false, horns: false, three: false, ...gesture,
    }, time, mode);
    if (sample.action) events.push(sample.action);
    return sample;
  };
  return {
    events, frame,
    hold(count, gesture = {}) { for (let i = 0; i < count; i++) frame(gesture); },
    move(x, y, steps, gesture = {}) {
      const start = palm;
      for (let i = 1; i <= steps; i++) {
        frame(gesture, { x: start.x + (x - start.x) * i / steps, y: start.y + (y - start.y) * i / steps });
      }
    },
    mode(next) { mode = next; },
    missing() { time += 40; tracker.missing(time); },
  };
}

test("open-palm sweeps change photos once and a quick return does not turn another page", () => {
  const run = simulation();
  run.hold(15);
  run.move(.30, .50, 5);
  run.move(.55, .50, 5);
  assert.deepEqual(run.events, ["next-photo"]);
  run.hold(15);
  run.move(.82, .51, 5);
  assert.deepEqual(run.events, ["next-photo", "previous-photo"]);
});

test("particle photo pages respond only to deliberate swipes and preserve tree gestures", () => {
  const run = simulation("particle-pages");
  run.hold(16);
  run.move(.25, .50, 18);
  run.hold(16);
  run.move(.53, .50, 5);
  run.move(.25, .50, 5);
  run.hold(16);
  run.move(.02, .50, 5);
  assert.deepEqual(run.events, ["previous-group", "next-group"]);
  run.hold(16, { openPalm: false, horns: true });
  run.hold(16, { openPalm: false, victory: true });
  assert.deepEqual(run.events.slice(2), ["toggle-particles", "next-theme"]);
});

test("a steady palm scatters particles once and remains available to steer after release", () => {
  const run = simulation("particle-pages");
  run.hold(12);
  run.move(.29, .50, 5);
  assert.deepEqual(run.events, ["next-group"]);

  run.hold(12);
  run.missing();
  run.hold(16);
  assert.deepEqual(run.events, ["next-group"]);
  run.hold(16);
  assert.deepEqual(run.events, ["next-group", "scatter-particles"]);

  run.mode("particles");
  run.hold(30);
  assert.deepEqual(run.events, ["next-group", "scatter-particles"]);
  const fist = { openPalm: false, fist: true, gap: .35 };
  run.hold(6, fist);
  const closed = run.frame(fist);
  assert.equal(closed.fist, true);
  assert.equal(closed.openPalm, undefined);
  run.hold(8);
  const steering = run.frame({}, { x: .61, y: .42 });
  assert.deepEqual(steering.openPalm, { x: .61, y: .42 });
});

test("slow, diagonal, unprepared, and non-open hand movements do not change photos", () => {
  const slow = simulation();
  slow.hold(15);
  slow.move(.23, .50, 18);
  assert.deepEqual(slow.events, []);

  const diagonal = simulation();
  diagonal.hold(15);
  diagonal.move(.24, .80, 5);
  assert.deepEqual(diagonal.events, []);

  const unprepared = simulation();
  unprepared.hold(15, { openPalm: false });
  unprepared.move(.25, .50, 5);
  assert.deepEqual(unprepared.events, []);

  const aiming = simulation();
  aiming.hold(15);
  aiming.move(.25, .50, 5, { openPalm: false });
  assert.deepEqual(aiming.events, []);
});

test("one tracking jump or an interrupted swipe cannot turn a page", () => {
  const jump = simulation();
  jump.hold(15);
  jump.frame({}, { x: .25, y: .50 });
  jump.hold(5);
  assert.deepEqual(jump.events, []);

  const interrupted = simulation();
  interrupted.hold(15);
  interrupted.move(.47, .50, 2);
  interrupted.missing();
  interrupted.move(.23, .50, 5);
  assert.deepEqual(interrupted.events, []);
});

test("victory must be steady and triggers once until the pose is released", () => {
  const run = simulation("tree");
  const victory = { victory: true, openPalm: false };
  run.hold(15);
  run.hold(4, victory);
  run.hold(2);
  assert.deepEqual(run.events, []);
  run.move(.85, .50, 12, victory);
  assert.deepEqual(run.events, []);
  run.hold(28, victory);
  assert.deepEqual(run.events, ["next-theme"]);
  run.missing();
  run.hold(25, victory);
  assert.deepEqual(run.events, ["next-theme"]);
  run.hold(8);
  run.hold(12, victory);
  assert.deepEqual(run.events, ["next-theme", "next-theme"]);
});

test("gestures respect the current scene and pinch and fist have priority", () => {
  const run = simulation("tree");
  const victory = { victory: true, openPalm: false };
  run.hold(15);
  run.move(.26, .50, 5);
  run.mode("album");
  run.hold(20, victory);
  run.hold(14);
  run.move(.55, .50, 5, { gap: .16 });
  assert.equal(run.frame({ gap: .16 }).pinch, true);
  run.hold(14, { gap: .16, victory: true });
  assert.deepEqual(run.events, []);
  run.hold(5, { fist: true });
  assert.equal(run.frame({ fist: true }).fist, true);
  run.mode("tree");
  run.hold(15, { fist: true, victory: true });
  assert.deepEqual(run.events, []);
  run.hold(15);
  run.mode("blocked");
  run.hold(20, victory);
  assert.deepEqual(run.events, []);
  run.mode("tree");
  run.hold(20, victory);
  assert.deepEqual(run.events, ["next-theme"]);
});

test("particle pose requires a steady hold and a real release before repeating", () => {
  const run = simulation("tree");
  const horns = { horns: true, openPalm: false };
  run.hold(15);
  run.hold(10, horns);
  run.hold(3);
  run.move(.84, .50, 16, horns);
  assert.deepEqual(run.events, []);
  run.hold(40, horns);
  run.missing();
  run.hold(25, horns);
  run.hold(2);
  run.hold(18, horns);
  assert.deepEqual(run.events, ["toggle-particles"]);
  run.hold(7);
  run.hold(14, horns);
  assert.deepEqual(run.events, ["toggle-particles", "toggle-particles"]);
});

test("uncertain fingers and prolonged tracking loss do not rearm a held particle pose", () => {
  const run = simulation("tree");
  const horns = { horns: true, openPalm: false };
  run.hold(15);
  run.hold(25, horns);
  run.hold(8, { openPalm: false });
  run.hold(25, horns);
  for (let i = 0; i < 8; i++) run.missing();
  run.hold(25, horns);
  assert.deepEqual(run.events, ["toggle-particles"]);
  run.hold(7);
  run.hold(18, horns);
  assert.deepEqual(run.events, ["toggle-particles", "toggle-particles"]);
});

test("a fist during a pinch cancels it without a particle or theme action", () => {
  const run = simulation("tree");
  run.hold(15);
  run.hold(4, { gap: .12, openPalm: false });
  assert.equal(run.frame({ gap: .12, openPalm: false }).pinch, true);
  run.hold(6, { fist: true, gap: .15, openPalm: false });
  const sample = run.frame({ fist: true, gap: .15, openPalm: false });
  assert.equal(sample.fist, true);
  assert.equal(sample.pinch, false);
  assert.deepEqual(run.events, []);
});

test("album, blocked input, pinch, fist and ambiguous poses cannot toggle particles", () => {
  const run = simulation();
  const horns = { horns: true, openPalm: false };
  run.hold(25, horns);
  run.mode("blocked");
  run.hold(25, horns);
  run.mode("tree");
  for (const conflict of [{ gap: .15 }, { fist: true }, { victory: true }]) {
    run.hold(15);
    run.hold(24, { ...horns, ...conflict });
  }
  assert.deepEqual(run.events, []);
});

test("three fingers link only a closed solid tree, once per deliberate hold", () => {
  const three = { three: true, openPalm: false };
  const run = simulation("tree");
  run.hold(12);
  run.hold(8, three);
  run.missing();
  run.hold(12, three);
  assert.deepEqual(run.events, []);
  run.hold(25, three);
  run.mode("linked");
  run.hold(25, three);
  assert.deepEqual(run.events, ["link-trees"]);
  run.hold(20, { openPalm: false, victory: true });
  assert.deepEqual(run.events, ["link-trees", "next-theme"]);
  for (const mode of ["linked", "particles", "particle-pages", "album", "blocked"]) {
    const disabled = simulation(mode);
    disabled.hold(30, three);
    assert.deepEqual(disabled.events, []);
  }
});

test("palm steers tree rotation and light height without jumping on reacquisition", () => {
  for (const mode of ["tree", "linked"]) {
    const run = simulation(mode);
    run.hold(10);
    const idle = run.frame({}, { x: .556, y: .5 }).treeMotion;
    assert.equal(Math.abs(idle.turn), 0);
    const right = run.frame({}, { x: .62, y: .4 }).treeMotion;
    assert.ok(right.turn < 0 && right.height > idle.height);
    const left = run.frame({}, { x: .55, y: .54 }).treeMotion;
    assert.ok(left.turn > 0 && left.height < right.height);
    assert.equal(run.frame({}, { x: .9, y: .6 }).treeMotion, undefined);
    run.hold(10);
    run.missing();
    assert.equal(run.frame({}, { x: .81, y: .5 }).treeMotion, undefined);
    run.hold(10);
    assert.equal(run.frame({ gap: .14 }).treeMotion, undefined);
    assert.deepEqual(run.events, []);
  }
});

test("steering never leaks into photo browsing, particles or blocked input", () => {
  const run = simulation("linked");
  run.hold(12);
  for (const mode of ["particles", "particle-pages", "album", "blocked"]) {
    run.mode(mode);
    run.hold(10);
    assert.equal(run.frame().treeMotion, undefined);
  }
});

function landmarks(kind) {
  const points = [[0, 0], [-.28, -.25], [-.49, -.36], [-.65, -.42], [-.80, -.49]];
  for (const [index, x] of [-.35, -.05, .24, .47].entries()) {
    const open = kind === "palm" || (kind === "three" && index < 3) || (kind === "victory" && index < 2) || (kind === "horns" && (index === 0 || index === 3));
    const base = -.80 + index * .06;
    const tilt = [-.36, .19, .19, .32][index];
    points.push([x, base], [x + tilt * .4, base - .38]);
    if (open) points.push([x + tilt * .7, base - .59], [x + tilt, base - .81]);
    else points.push([x + tilt * .45, base - .27], [x + tilt * .42, base - .09]);
  }
  return points.map(([x, y]) => ({ x: .50 + .10 * x, y: .66 + .10 * y, z: 0 }));
}

test("landmark geometry distinguishes an open palm, a victory pose, and a fist", () => {
  const palm = measureHand(landmarks("palm"), undefined, 1);
  assert.equal(palm.openPalm, true);
  assert.equal(palm.victory, false);
  const victory = measureHand(landmarks("victory"), undefined, 1);
  assert.equal(victory.openPalm, false);
  assert.equal(victory.victory, true);
  assert.equal(victory.fist, false);
  const fist = measureHand(landmarks("fist"), undefined, 1);
  assert.equal(fist.fist, true);
  assert.equal(fist.victory, false);
  for (const other of [palm, victory, fist]) assert.equal(other.horns, false);
  const horns = measureHand(landmarks("horns"), undefined, 1);
  assert.equal(horns.horns, true);
  assert.equal(horns.openPalm || horns.victory || horns.fist, false);
  const three = measureHand(landmarks("three"), undefined, 1);
  assert.equal(three.three, true);
  assert.equal(three.victory || three.horns || three.fist || three.openPalm, false);
  for (const other of [palm, victory, fist, horns]) assert.equal(other.three, false);
});
