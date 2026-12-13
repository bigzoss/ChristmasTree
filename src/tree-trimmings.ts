import * as T from "three";
import type { Theme } from "./themes";

const tau = Math.PI * 2;
const polar = (angle: number, radius: number, y: number) =>
  new T.Vector3(Math.sin(angle) * radius, y, Math.cos(angle) * radius);

function lights(points: T.Vector3[], glow: T.Texture, color: string, size: number, opacity: number) {
  return new T.Points(new T.BufferGeometry().setFromPoints(points), new T.PointsMaterial({
    color, size, opacity, map: glow, blending: T.AdditiveBlending, transparent: true,
    toneMapped: false, depthWrite: false,
  }));
}

function beads(points: T.Vector3[], geometry: T.BufferGeometry, material: T.Material, palette: string[]) {
  const mesh = new T.InstancedMesh(geometry, material, points.length);
  const transform = new T.Matrix4();
  const color = new T.Color();
  points.forEach((point, i) => {
    transform.makeRotationY(Math.atan2(point.x, point.z)).setPosition(point);
    mesh.setMatrixAt(i, transform);
    mesh.setColorAt(i, color.set(palette[i % palette.length]));
  });
  return mesh;
}

// Align the printed snowflake with its folded triangle, including when the album opens.
export function snowflake(ridge: T.Vector3, corner: T.Vector3, tip: T.Vector3, gold: boolean) {
  const base = ridge.clone().lerp(corner, .5);
  const center = base.clone().lerp(tip, .34);
  const across = corner.clone().sub(ridge);
  const size = across.length() * .204;
  across.normalize();
  const normal = across.clone().cross(tip.clone().sub(base)).normalize();
  const up = normal.clone().cross(across);
  center.addScaledVector(normal, .009);
  const strokes: T.Vector3[] = [];
  for (let i = 0; i < 6; i++) {
    const a = i * tau / 6;
    const point = (r: number, angle = a) => center.clone()
      .addScaledVector(across, size * r * Math.sin(angle)).addScaledVector(up, size * r * Math.cos(angle));
    strokes.push(center, point(1), point(.56), point(.85, a - .32), point(.56), point(.85, a + .32),
      point(.35), point(.35, a + tau / 6));
  }
  return new T.LineSegments(new T.BufferGeometry().setFromPoints(strokes),
    new T.LineBasicMaterial({ color: gold ? "#ffeb9f" : "#a64332", transparent: true, opacity: .87, toneMapped: false }));
}

function paperStar() {
  const shape = new T.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? .05 : .113;
    const a = i * Math.PI / 5;
    if (i === 0) shape.moveTo(0, r);
    else shape.lineTo(Math.sin(a) * r, Math.cos(a) * r);
  }
  shape.closePath();
  return new T.ExtrudeGeometry(shape, { depth: .02, bevelThickness: .006, bevelSize: .005, bevelSegments: 1 });
}

// The wire, bulbs and pendants all use the same curve in the tier's local space.
export function trimTier(tier: T.Group, theme: Theme, index: number, y: number, radius: number, glow: T.Texture) {
  const glass = theme.id === "prism";
  const paper = theme.id === "paper";
  const lobes = index < 3 ? 8 : 4;
  const count = lobes * (index < 2 ? 10 : 8);
  const scale = Math.min(1, radius * .9);
  const path: T.Vector3[] = [];
  const bulbs: T.Vector3[] = [];
  const charms: T.Vector3[] = [];
  const pins: T.Vector3[] = [];
  for (let i = 0; i < count; i++) {
    const a = tau * i / count;
    const dip = .5 - .5 * Math.cos(lobes * a);
    const h = glass || paper ? (.32 - .19 * dip) * scale : .20 + .08 * Math.sin(a * 2 + index * 1.3);
    const reach = glass ? radius * (1 - h * .48) + .04
      : paper ? radius * (1 - h * .34) + .14 : radius * (1 - h * .40) + .25 * scale;
    const point = polar(a + (paper ? Math.PI / 8 * (index % 2) : index * .115), reach, y + h);
    path.push(point);
    if (i % 2 === 0) bulbs.push(point);
    if (i % (count / lobes) === count / lobes / 2) {
      const hook = point.clone();
      hook.y -= .13 * scale;
      pins.push(point, hook);
      charms.push(hook);
    }
  }
  const tint = glass ? "#91faff" : paper ? "#ffbd58" : "#c6a4ff";
  const wire = new T.TubeGeometry(new T.CatmullRomCurve3(path, true), 128, .011, 5, true);
  const thread = new T.MeshBasicMaterial({ color: tint, toneMapped: false });
  tier.add(new T.Mesh(wire, thread), new T.LineSegments(new T.BufferGeometry().setFromPoints(pins), thread));
  const gem = glass ? new T.OctahedronGeometry(.084).scale(1, 1.93, 1)
    : paper ? paperStar() : new T.SphereGeometry(.112, 16, 12);
  gem.scale(scale, scale, scale);
  const finish = new T.MeshStandardMaterial({
    metalness: glass ? .46 : paper ? .32 : .89, roughness: paper ? .39 : .14,
    emissive: glass ? "#0e6da0" : paper ? "#a34c04" : "#362574",
  });
  const gems = glass ? ["#a8fbff", "#668aff"] : paper ? ["#ffbd37", "#fff58e"] : ["#caacff", "#7587ff", "#f4c5ff"];
  tier.add(beads(charms, gem, finish, gems),
    beads(bulbs, new T.SphereGeometry(.026 * scale, 7, 5), new T.MeshBasicMaterial({ toneMapped: false }), ["#ffffff", tint]),
    lights(bulbs, glow, tint, .45 * scale, .79), lights(charms, glow, tint, .73 * scale, .44));
}

// An amber light tree behind the film. Seed each turn so changing photos never moves the lights.
export function filmLights(tier: T.Group, index: number, glow: T.Texture) {
  let seed = 841 + index * 17;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const stars: T.Vector3[] = [];
  const fireflies: T.Vector3[] = [];
  const ornaments: T.Vector3[] = [];
  const pointAt = (t: number, angle: number, distance: number) =>
    polar(angle, (.04 + 1.76 * (1 - t)) * distance, -2.39 + t * 5.03);
  for (let i = 0; i < 1800 - 300 * index; i++) {
    const t = (index + random()) / 5;
    const point = pointAt(t, random() * tau, .36 + .66 * Math.sqrt(random()));
    stars.push(point);
    if (i % 22 === 0) fireflies.push(point);
    if (i % 141 === 0) ornaments.push(pointAt(t, i * 2.4, .98));
  }
  const helix = Array.from({ length: 161 }, (_, i) => {
    const t = (index + i / 160) / 5;
    return pointAt(t, -t * tau * 11, 1);
  });
  tier.add(lights(stars, glow, "#ff962f", .106, .86),
    lights(fireflies, glow, "#ffc459", .46, .87),
    lights(helix, glow, "#ffd25e", .15, .96),
    beads(fireflies, new T.SphereGeometry(.024, 6, 4), new T.MeshBasicMaterial({ toneMapped: false }), ["#ffca45", "#fff3bf"]),
    beads(ornaments, new T.SphereGeometry(.105 - .01 * index, 16, 12),
      new T.MeshStandardMaterial({ metalness: .57, roughness: .19 }), ["#ffbd3c", "#d30914", "#f8600f"]));
}
