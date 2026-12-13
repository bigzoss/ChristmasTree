import * as T from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { DisplayPhoto } from "./photos";
import { makeAtmosphere, makeFoldSeam, makeLightTrail } from "./scene-effects";
import { makeParticleField, makeTreeParticles, type TreeParticleTrack } from "./scene-particles";
import { makeTreeDissolve } from "./scene-tree-form";
import { makeMemoryOrbs } from "./memory-orbs";
import { photoParticles } from "./photo-particles";
import { makeStarfall } from "./starfall";
import { decorateFir, makeGiftStand } from "./aurora-tree";
import { trimTier, filmLights, snowflake } from "./tree-trimmings";
import { makeLightBand, makeLinkedTrees } from "./linked-trees";
import { type Theme, themes } from "./themes";

const tau = Math.PI * 2;
const layers = [
  { y: -2.39, height: 1.50, radius: 2.12 },
  { y: -1.32, height: 1.42, radius: 1.72 },
  { y: -.31, height: 1.34, radius: 1.31 },
  { y: .61, height: 1.22, radius: .93 },
  { y: 1.41, height: 1.21, radius: .56 },
];
const hoverPoint = new T.Vector2();
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
type TexMap = Map<string, T.Texture>;

function geometry(points: T.Vector3[], uvs: number[] = [0, 0, 1, 0, 1, 1, 0, 1]) {
  const geom = new T.BufferGeometry();
  geom.setAttribute("position", new T.Float32BufferAttribute(points.flatMap((point) => point.toArray()), 3));
  geom.setAttribute("uv", new T.Float32BufferAttribute(uvs, 2));
  geom.setIndex([0, 1, 2, 0, 2, 3]);
  geom.computeVertexNormals();
  return geom;
}

function edge(points: T.Vector3[], material: T.LineBasicMaterial) {
  return new T.Line(new T.BufferGeometry().setFromPoints(points), material);
}

function surface(points: T.Vector3[], material: T.Material) {
  return new T.Mesh(geometry(points), material);
}

function glowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const context = canvas.getContext("2d")!;
  const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, "#fff");
  gradient.addColorStop(.12, "#ffffffe6");
  gradient.addColorStop(.35, "#ffffff48");
  gradient.addColorStop(1, "#ffffff00");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(canvas);
}

function glimmer(texture: T.Texture, color: T.ColorRepresentation, size: number, strength = .8) {
  const item = new T.Sprite(new T.SpriteMaterial({ map: texture, color, opacity: strength, depthWrite: false, blending: T.AdditiveBlending }));
  item.scale.setScalar(size);
  return item;
}

function beveledOutline(width: number, height: number, cut: number) {
  const x = width / 2;
  const y = height / 2;
  const shape = new T.Shape();
  shape.moveTo(-x + cut, -y);
  shape.lineTo(x - cut, -y);
  shape.lineTo(x, -y + cut);
  shape.lineTo(x, y - cut);
  shape.lineTo(x - cut, y);
  shape.lineTo(-x + cut, y);
  shape.lineTo(-x, y - cut);
  shape.lineTo(-x, -y + cut);
  shape.closePath();
  return shape;
}

function photoFace(group: T.Group, corners: T.Vector3[], texture: T.Texture | undefined, theme: Theme, opacity: number) {
  if (!texture) return;
  const overlay = surface(corners, new T.MeshBasicMaterial({
    map: texture, side: T.DoubleSide, transparent: opacity < 1, opacity, depthWrite: opacity === 1, color: theme.id === "prism" ? "#bedcff" : "#ffffff",
  }));
  group.add(overlay);
}

function rimMaterial(theme: Theme, intensity = .6) {
  return new T.LineBasicMaterial({ color: theme.accent, transparent: true, opacity: intensity, toneMapped: false });
}

interface Panel {
  object: T.Group;
  position: T.Vector3;
  angle: number;
  seam?: [T.Vector3, T.Vector3, T.Vector3];
}

function facetTree(tier: T.Group, theme: Theme, index: number, textures: T.Texture[], accents: string[], glows: T.Texture, tracks: TreeParticleTrack[]) {
  const { y, height, radius } = layers[index];
  const sides = theme.id === "chrome" ? 9 : 8;
  const apothem = radius * Math.cos(Math.PI / sides);
  const half = radius * Math.sin(Math.PI / sides) * (theme.id === "prism" ? .99 : 1);
  const panels: Panel[] = [];
  for (let side = 0; side < sides; side++) {
    const angle = side / sides * tau + (theme.id === "paper" ? Math.PI / sides * (index % 2) : .115 * index);
    const wedge = new T.Group();
    wedge.rotation.y = angle;
    wedge.position.set(Math.sin(angle) * apothem, y, Math.cos(angle) * apothem);
    tier.add(wedge);
    const panel: Panel = { object: wedge, position: wedge.position.clone(), angle };
    panels.push(panel);
    const topScale = index === 4 ? .11 : .24;
    const inset = apothem * (1 - topScale);
    const corners = [
      new T.Vector3(-half, 0, 0), new T.Vector3(half, 0, 0),
      new T.Vector3(half * topScale, height, -inset), new T.Vector3(-half * topScale, height, -inset),
    ];
    const traceParticles = (path: T.Vector3[], surfaces: T.BufferGeometry[]) => {
      const glowOffset = new T.Vector3(0, .016, .045);
      tracks.push({ anchor: wedge, tier, layer: index, surfaces, path: path.map((point) => point.clone().add(glowOffset)) });
    };
    if (theme.id === "paper") {
      const ridge = new T.Vector3(0, .14, half * .41);
      const tip = new T.Vector3(0, height, -apothem);
      const face = new T.MeshStandardMaterial({
        color: ["#d69f79", "#b9344a", "#e6b78a", "#ac2d4b", "#f2be8d"][index],
        roughness: .94, side: T.DoubleSide, envMapIntensity: .18, vertexColors: true,
      });
      const shadowFace = face.clone();
      shadowFace.color.lerp(new T.Color("#681635"), .62);
      const folds = [surface([corners[0], ridge, tip, tip], face), surface([ridge, corners[1], tip, tip], shadowFace)];
      const shading = new T.Float32BufferAttribute([.86, .71, .63, .94, .85, .76, .055, .019, .029, .055, .019, .029], 3);
      folds.forEach((fold) => fold.geometry.setAttribute("color", shading));
      wedge.add(...folds);
      if (index < 4) wedge.add(snowflake(ridge, corners[1], tip, index % 2 === 1));
      // Turn back the hem, creating a second layer of alternating pleats.
      const hem = [corners[0], ridge, corners[1]];
      const pleats = [];
      for (let n = 0; n < 8; n++) {
        const base = n < 4 ? 0 : 1;
        const at = (f: number) => hem[base].clone().lerp(hem[base + 1], (n % 4 + f) / 4);
        const end = (f: number) => at(f).add(new T.Vector3(0, (n + f) % 2 ? -.08 : -.14, (n + f) % 2 ? -.01 : -.10));
        pleats.push(geometry([end(0), end(1), at(1), at(0)]));
      }
      const lining = new T.MeshStandardMaterial({ color: index % 2 ? "#ffc586" : "#c4384a", side: T.DoubleSide, roughness: .86 });
      wedge.add(new T.Mesh(mergeGeometries(pleats), lining));
      pleats.forEach((piece) => piece.dispose());
      wedge.add(edge([...hem, tip, corners[0]], rimMaterial(theme, .66)));
      traceParticles([tip, corners[0], ridge, corners[1], tip], folds.map(({ geometry }) => geometry));
      const crease = rimMaterial(theme, .34);
      wedge.add(edge([ridge, tip], crease));
      const from = corners[0].clone().lerp(ridge, .14).lerp(tip, .12).add(new T.Vector3(0, 0, .008));
      const to = corners[0].clone().lerp(ridge, .16).lerp(tip, .88).add(new T.Vector3(0, 0, .008));
      wedge.add(edge([from, to], crease));
      if (side % 2) {
        const light = glimmer(glows, "#ffb676", .24, .65);
        light.position.copy(ridge);
        light.position.z += .025;
        wedge.add(light);
      }
      const tex = textures[(index + side) % textures.length];
      if (tex && side % 2 === 0 && index < 4) {
        const paperPoint = (u: number, v: number) => corners[0].clone().lerp(ridge, u).lerp(tip, v).add(new T.Vector3(0, 0, .014));
        const print = [paperPoint(.14, .23), paperPoint(.90, .23), paperPoint(.90, .54), paperPoint(.14, .54)];
        const matte = [paperPoint(.06, .18), paperPoint(.98, .18), paperPoint(.98, .57), paperPoint(.06, .57)];
        wedge.add(surface(matte, new T.MeshBasicMaterial({ color: "#fff1da", side: T.DoubleSide })));
        print.forEach((p) => { p.z += .01; });
        photoFace(wedge, print, tex, theme, .86);
      }
      continue;
    }
    if (theme.id === "chrome") {
      // A rolled silver skirt. Adjacent sectors meet along the same helical curve.
      const sheet = (u: number, v: number, lift = 0) => {
        const a = (u + .82 * v) * Math.PI / sides;
        const wave = Math.cos(Math.PI * u);
        const reach = radius * (1 - v * (index === 4 ? .95 : .81))
          + (.14 * wave + .07 * Math.cos(2 * Math.PI * u + v * 4)) * (1 - v)
          + .14 * Math.min(1, radius * .67) * Math.sin(v * Math.PI * 2) + lift;
        return new T.Vector3(Math.sin(a) * reach, v * height + (.08 - .12 * wave) * (1 - v),
          Math.cos(a) * reach - apothem);
      };
      const petal = new T.PlaneGeometry(1, 1, 22, 16);
      const position = petal.attributes.position;
      for (let point = 0; point < position.count; point++) {
        const v = position.getY(point) + .5;
        const u = position.getX(point) * 2;
        const p = sheet(u, v);
        position.setXYZ(point, p.x, p.y, p.z);
      }
      petal.computeVertexNormals();
      const metallic = new T.MeshPhysicalMaterial({
        color: index % 2 === 0 ? "#8c99dc" : "#7d61b6", metalness: .96, roughness: .16, envMapIntensity: .66,
        clearcoat: .68, iridescence: .64, iridescenceIOR: 1.46, iridescenceThicknessRange: [120, 430], side: T.DoubleSide,
      });
      wedge.add(new T.Mesh(petal, metallic));
      const left = Array.from({ length: 17 }, (_, n) => sheet(-1, n / 16));
      const hem = Array.from({ length: 23 }, (_, n) => sheet(1 - n / 11, 0, .01));
      wedge.add(edge(hem, rimMaterial(theme, .93)));
      traceParticles([...hem, ...left], [petal]);
      const map = textures[(side + index) % textures.length];
      if (map && (side + index) % 3 === 0 && index < 4) {
        const frame = (s: number, t: number) => sheet((s - .5) * .84, .26 + .32 * t, .022);
        const chip = new T.PlaneGeometry(1, 1, 10, 6);
        const uv = chip.attributes.uv;
        for (let j = 0; j < uv.count; j++) {
          const p = frame(uv.getX(j), uv.getY(j));
          chip.attributes.position.setXYZ(j, p.x, p.y, p.z);
        }
        wedge.add(new T.Mesh(chip, new T.MeshBasicMaterial({ map, side: T.DoubleSide, transparent: true, opacity: .84 })));
        const steps = Array.from({ length: 10 }, (_, i) => i / 10);
        const rim = [...steps.map(t => frame(t, 0)), ...steps.map(t => frame(1, t)),
          ...steps.map(t => frame(1 - t, 1)), ...steps.map(t => frame(0, 1 - t)), frame(0, 0)];
        wedge.add(edge(rim, rimMaterial(theme, .85)));
      }
      continue;
    }
    const face = new T.MeshPhysicalMaterial({
      color: side % 2 === 0 ? "#156ebc" : "#244999", emissive: "#103468", emissiveIntensity: .48,
      metalness: .44, roughness: .20, clearcoat: 1, clearcoatRoughness: .11,
      iridescence: .33, iridescenceIOR: 1.46, iridescenceThicknessRange: [125, 420], side: T.DoubleSide,
    });
    const pane = surface(corners, face);
    wedge.add(pane);
    traceParticles([corners[3], corners[0], corners[1], corners[2]], [pane.geometry]);
    const center = new T.Vector3(0, height * .48, -inset * .48);
    const cutOffset = new T.Vector3(0, .016, .079);
    panel.seam = [
      corners[0].clone().lerp(center, .10).add(cutOffset),
      corners[1].clone().lerp(center, .10).add(cutOffset),
      corners[2].clone().lerp(center, .10).add(cutOffset),
    ];
    const back = corners.map((point) => point.clone().add(new T.Vector3(0, -.027, -.077)));
    const bevel = new T.MeshStandardMaterial({ color: side % 3 === 0 ? "#6f90b7" : "#395a81", metalness: .64, roughness: .23, side: T.DoubleSide });
    const edges = corners.map((corner, i) => {
      const next = (i + 1) % corners.length;
      return geometry([corner, corners[next], back[next], back[i]]);
    });
    wedge.add(new T.Mesh(mergeGeometries(edges), bevel));
    edges.forEach((geometry) => geometry.dispose());
    const insetAt = (v: number, extent: number) => {
      const x = half * T.MathUtils.lerp(1, topScale, v) * extent;
      return new T.Vector3(x, height * v, -inset * v + .073);
    };
    const inner = [insetAt(.20, -.65), insetAt(.20, .65), insetAt(.54, .76), insetAt(.54, -.76)];
    const facets = corners.map((p, n) => {
      const next = (n + 1) % 4;
      const facet = geometry([p, corners[next], inner[next], inner[n]]);
      const cut = facet.toNonIndexed();
      facet.dispose();
      const light = new T.Color(["#65eaff", "#4cc1f4", "#788cff", "#36b3db"][n]);
      const dark = new T.Color(["#2061a2", "#5240a8", "#122861", "#243389"][n]);
      const mid = light.clone().lerp(dark, .63);
      cut.setAttribute("color", new T.Float32BufferAttribute(
        [light, dark, mid, mid, light, dark].flatMap((c) => c.toArray()), 3));
      return cut;
    });
    wedge.add(new T.Mesh(mergeGeometries(facets), new T.MeshBasicMaterial({
      vertexColors: true, side: T.DoubleSide, toneMapped: false,
    })));
    facets.forEach((piece) => piece.dispose());
    const photoIndex = index * (sides - 1) + side;
    photoFace(wedge, inner, textures[photoIndex % textures.length], theme, .84);
    wedge.add(edge([...inner, inner[0]], rimMaterial(theme, .91)));
    const bright = rimMaterial(theme, side % 3 === 0 ? .66 : .44);
    const photoAccent = accents[photoIndex % accents.length];
    if (photoAccent) bright.color.lerp(new T.Color(photoAccent), .13);
    wedge.add(edge([...corners, corners[0]], bright));
    wedge.add(edge([back[0], back[1], corners[1]], new T.LineBasicMaterial({
      color: side % 2 === 0 ? theme.secondary : theme.accent, transparent: true, opacity: .43, toneMapped: false,
    })));
    const top = corners[2].clone().lerp(corners[3], .55).add(new T.Vector3(0, .006, .031));
    wedge.add(edge([corners[0].clone().lerp(corners[1], .13), top], rimMaterial(theme, .25)));
    const shine = glimmer(glows, theme.accent, .21, .44);
    shine.position.copy(corners[side % 2]);
    shine.position.y += .013;
    shine.position.z += .028;
    wedge.add(shine);
  }
  return panels;
}

function filmTree(tier: T.Group, theme: Theme, index: number, textures: T.Texture[]) {
  const angleAt = (t: number) => t * tau * 4.9 + 2.7;
  const center = (t: number, offset = 0) => {
    const angle = angleAt(t);
    const radius = 2.01 * (1 - t) + .17;
    return new T.Vector3(Math.sin(angle) * radius, -2.18 + t * 4.70 + offset, Math.cos(angle) * radius);
  };
  const low = index / layers.length;
  const high = (index + 1) / layers.length;
  const halfHeight = .295 - index * .027;
  const count = 100;
  const strip = new T.MeshPhysicalMaterial({
    color: "#3e1809", roughness: .29, metalness: .66, side: T.DoubleSide, emissive: "#321202", emissiveIntensity: .32, clearcoat: .44,
  });
  const warm = rimMaterial(theme, .8);
  const stripPoints: T.Vector3[] = [];
  for (let i = 0; i < count; i++) {
    const t0 = T.MathUtils.lerp(low, high, i / count);
    const t1 = T.MathUtils.lerp(low, high, (i + 1) / count);
    stripPoints.push(center(t0, -halfHeight), center(t1, -halfHeight), center(t1, halfHeight), center(t0, halfHeight));
  }
  const stripGeometry = new T.BufferGeometry();
  const indices = Array.from({ length: count }, (_, i) => [i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3]).flat();
  stripGeometry.setAttribute("position", new T.Float32BufferAttribute(stripPoints.flatMap((point) => point.toArray()), 3));
  stripGeometry.setIndex(indices);
  stripGeometry.computeVertexNormals();
  tier.add(new T.Mesh(stripGeometry, strip));
  const rims: T.Vector3[][] = [];
  for (const sign of [-1, 1]) {
    const rim = Array.from({ length: count + 1 }, (_, k) => center(T.MathUtils.lerp(low, high, k / count), sign * halfHeight));
    tier.add(edge(rim, warm));
    rims.push(rim);
  }
  const sprocket = new T.InstancedMesh(new T.PlaneGeometry(.065 - index * .007, .042), new T.MeshBasicMaterial({ color: "#ffd394", side: T.DoubleSide }), 72);
  const dummy = new T.Object3D();
  for (let i = 0; i < 36; i++) {
    const t = T.MathUtils.lerp(low, high, (i + .5) / 36);
    const angle = angleAt(t);
    for (const sign of [-1, 1]) {
      dummy.position.copy(center(t, sign * (halfHeight - .041))).add(new T.Vector3(Math.sin(angle) * .014, 0, Math.cos(angle) * .014));
      dummy.rotation.y = angle;
      dummy.updateMatrix();
      sprocket.setMatrixAt(i * 2 + (sign > 0 ? 1 : 0), dummy.matrix);
    }
  }
  tier.add(sprocket);
  const pictureCount = [16, 14, 12, 9, 6][index];
  for (let i = 0; i < pictureCount; i++) {
    const t0 = T.MathUtils.lerp(low, high, (i + .10) / pictureCount);
    const t1 = T.MathUtils.lerp(low, high, (i + .90) / pictureCount);
    const ribbonPoint = (t: number, offset: number) => {
      const point = center(t, offset);
      return point.add(new T.Vector3(point.x, 0, point.z).normalize().multiplyScalar(.025));
    };
    const inset = halfHeight - .079;
    const texture = textures[(i + index * 2) % textures.length];
    if (!texture) continue;
    const points: number[] = [];
    const uv: number[] = [];
    const faces: number[] = [];
    for (let j = 0; j <= 6; j++) {
      const progress = j / 6;
      const t = T.MathUtils.lerp(t0, t1, progress);
      points.push(...ribbonPoint(t, -inset).toArray(), ...ribbonPoint(t, inset).toArray());
      uv.push(progress, 0, progress, 1);
      if (j < 6) faces.push(2 * j, 2 * j + 2, 2 * j + 3, 2 * j, 2 * j + 3, 2 * j + 1);
    }
    const picture = new T.BufferGeometry();
    picture.setAttribute("position", new T.Float32BufferAttribute(points, 3));
    picture.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    picture.setIndex(faces);
    tier.add(new T.Mesh(picture, new T.MeshBasicMaterial({
      map: texture, side: T.DoubleSide, color: "#ffdfae", toneMapped: false,
    })));
  }
  const path = [...rims[0], ...rims[1].reverse()].map((point) => {
    const extra = new T.Vector3(point.x, 0, point.z).normalize().multiplyScalar(.056);
    return point.clone().add(extra);
  });
  return { path, surfaces: [stripGeometry] };
}

function release(root: T.Object3D) {
  const geometries = new Set<T.BufferGeometry>();
  const materials = new Set<T.Material>();
  root.traverse((object) => {
    if (object instanceof T.InstancedMesh) object.dispose();
    if (object instanceof T.Mesh || object instanceof T.Line || object instanceof T.Points) {
      geometries.add(object.geometry);
    }
    if (object instanceof T.Mesh || object instanceof T.Line || object instanceof T.Sprite || object instanceof T.Points) {
      for (const material of [object.material].flat()) materials.add(material);
    }
  });
  geometries.forEach((item) => item.dispose());
  materials.forEach((item) => item.dispose());
}

interface Tree {
  root: T.Group;
  photos: T.Mesh[];
  tiers: T.Group[];
  panels: Panel[][];
  pickers: T.Mesh[];
  star: T.Group;
  jewel: T.Mesh;
  filament?: T.Points;
  particles: ReturnType<typeof makeTreeParticles>;
  dissolve: ReturnType<typeof makeTreeDissolve>;
  highlights: T.Sprite[];
}

function makeCrown(theme: Theme, glow: T.Texture) {
  const star = new T.Group();
  star.position.y = 2.91;
  const light = theme.id === "prism" ? "#ffd39b" : theme.accent;
  star.add(glimmer(glow, theme.secondary, 1.55, .36), glimmer(glow, light, .94, .70));
  const shape = new T.Shape();
  const points = theme.id === "prism" ? 8 : theme.id === "chrome" ? 4 : 5;
  for (let i = 0; i < points * 2; i++) {
    const angle = Math.PI / 2 + i * Math.PI / points;
    const radius = points === 5 ? (i % 2 ? .155 : .36) : i % 2 ? .102 : i % 4 === 0 ? .38 : .23;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const cut = new T.ExtrudeGeometry(shape, { depth: .069, bevelEnabled: true, bevelSize: .019, bevelThickness: .021, bevelSegments: 2 });
  cut.translate(0, 0, -.033);
  const jewel = new T.Mesh(cut, new T.MeshPhysicalMaterial({
    color: theme.id === "prism" ? "#fff1db" : "#eaf6ff", emissive: light, emissiveIntensity: 1.02, metalness: .38, roughness: .21, clearcoat: 1,
  }));
  star.add(jewel);
  const halo = new T.LineLoop(
    new T.BufferGeometry().setFromPoints(Array.from({ length: 66 }, (_, i) => new T.Vector3(Math.cos(i * tau / 66) * .47, Math.sin(i * tau / 66) * .47, -.027))),
    rimMaterial(theme, .38),
  );
  halo.scale.set(1.16, .83, 1);
  halo.rotation.set(.22, -.29, -.53);
  if (theme.id === "aurora") {
    star.add(glimmer(glow, "#ffd04e", 1.7, .9));
    jewel.material.color.set("#ffca44");
    jewel.material.emissive.set("#ffbd2d");
    jewel.material.emissiveIntensity = 2;
  } else {
    star.add(halo);
    const tint = theme.id === "prism" ? "#a8faff" : theme.id === "chrome" ? "#c89fff" : "#ffac28";
    jewel.material.color.set(tint);
    jewel.material.emissive.set(tint);
    star.add(glimmer(glow, tint, 1.86, .61));
  }
  const path = shape.getPoints().map(({ x, y }) => new T.Vector3(x, y, .067));
  return { star, jewel, path };
}

function makeFilament(theme: Theme, glow: T.Texture) {
  const points = [];
  const colors = [];
  const cold = new T.Color(theme.accent);
  const warm = new T.Color(theme.secondary);
  for (let i = 0; i < 185; i++) {
    const height = i / 184;
    const angle = height * tau * 3.06 + .16 * Math.sin(i * .16);
    const radius = 2.27 * Math.pow(1 - height, .95) + .06;
    const twinkle = .56 + .44 * Math.sin(i * 2.36) ** 2;
    const tint = cold.clone().lerp(warm, Math.sin(i * .17) ** 2 * .43).multiplyScalar(twinkle);
    points.push(Math.cos(angle) * radius, -2.37 + 5.16 * height, Math.sin(angle) * radius);
    colors.push(tint.r, tint.g, tint.b);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  const material = new T.PointsMaterial({
    size: .054, map: glow, vertexColors: true, opacity: .91, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false,
  });
  return new T.Points(geometry, material);
}

function createTree(theme: Theme, textures: T.Texture[], accents: string[], glow: T.Texture): Tree {
  const root = new T.Group();
  const photos: T.Mesh[] = [];
  const tiers: T.Group[] = [];
  const panels: Panel[][] = [];
  const pickers: T.Mesh[] = [];
  const highlights: T.Sprite[] = [];
  const tracks: TreeParticleTrack[] = [];
  layers.forEach(({ y, height, radius }, index) => {
    const tier = new T.Group();
    if (theme.id === "aurora") {
      tracks.push(decorateFir(tier, index, textures, photos, glow));
      panels.push([]);
    } else if (theme.id === "film") {
      const track = filmTree(tier, theme, index, textures);
      filmLights(tier, index, glow);
      tracks.push({ anchor: tier, tier, layer: index, ...track });
      panels.push([]);
    } else {
      panels.push(facetTree(tier, theme, index, textures, accents, glow, tracks));
      trimTier(tier, theme, index, y, radius, glow);
    }
    const picker = new T.Mesh(new T.CylinderGeometry(radius * .34, radius, .92, 16), new T.MeshBasicMaterial({ visible: false }));
    picker.position.y = y + .47;
    picker.userData.index = index;
    tier.add(picker);
    const glint = glimmer(glow, theme.accent, radius * 1.25, 0);
    glint.position.set(radius * .42, y + height * .21, radius * .77);
    tier.add(glint);
    highlights.push(glint);
    tiers.push(tier);
    pickers.push(picker);
    root.add(tier);
  });
  if (theme.id !== "film") {
    const trunk = new T.Mesh(new T.CylinderGeometry(.065, .14, 2.15, 12), new T.MeshStandardMaterial({ color: theme.glass, metalness: .64, roughness: .39 }));
    trunk.position.y = -1.62;
    root.add(trunk);
  }
  const filament = theme.id === "prism" || theme.id === "chrome" ? makeFilament(theme, glow) : undefined;
  if (filament) root.add(filament);
  const { path, ...crown } = makeCrown(theme, glow);
  root.add(crown.star);
  tracks.push({ anchor: crown.jewel, tier: crown.star, layer: -1, path, surfaces: [crown.jewel.geometry] });
  const dissolve = makeTreeDissolve(root);
  const particles = makeTreeParticles(theme, tracks);
  root.add(particles.group);
  return { root, tiers, panels, pickers, photos, ...crown, filament, highlights, particles, dissolve };
}

function createFloor(theme: Theme, glow: T.Texture, compact = false) {
  if (theme.id === "aurora") return makeGiftStand();
  const prism = theme.id === "prism";
  const floor = new T.Group();
  floor.position.y = -2.58;
  const base = new T.Mesh(new T.LatheGeometry([
    [0, -.23], [2.40, -.23], [2.51, -.18], [2.51, -.104], [2.42, -.065], [2.41, .005], [2.33, .031], [0, .031],
  ].map(([radius, height]) => new T.Vector2(radius, height)), 96),
  new T.MeshPhysicalMaterial(prism
    ? { color: "#090f1b", metalness: .61, roughness: .64, clearcoat: .06, clearcoatRoughness: .60, envMapIntensity: .14 }
    : { color: "#111726", metalness: .77, roughness: .33, clearcoat: .72 }));
  const lining = new T.Mesh(new T.TorusGeometry(2.46, prism ? .012 : .016, 8, 112),
    new T.MeshBasicMaterial({ color: theme.accent, transparent: true, opacity: prism ? .44 : .61, toneMapped: false }));
  lining.rotation.x = Math.PI / 2;
  lining.position.y = -.098;
  floor.add(base, lining);
  const warm = theme.id === "film" || theme.id === "paper";
  base.material.color.set(warm ? "#40191b" : prism ? "#072856" : "#332265");
  base.material.envMapIntensity = .09;
  base.material.clearcoat = .13;
  const trim = new T.MeshStandardMaterial({
    color: warm ? "#ffb749" : theme.accent, metalness: .74, roughness: .23,
    emissive: theme.floor, emissiveIntensity: .31,
  });
  for (const radius of [2.26, 2.42]) {
    const band = new T.Mesh(new T.TorusGeometry(radius, .013, 6, 112), trim);
    band.rotation.x = Math.PI / 2;
    band.position.y = .038;
    floor.add(band);
  }
  const studs = new T.InstancedMesh(new T.SphereGeometry(.032, 8, 6), new T.MeshBasicMaterial({
    color: theme.accent, toneMapped: false,
  }), 64);
  for (let i = 0; i < studs.count; i++) {
    const a = i * tau / studs.count;
    studs.setMatrixAt(i, new T.Matrix4().makeTranslation(2.35 * Math.sin(a), .05, 2.35 * Math.cos(a)));
  }
  floor.add(studs);
  if (theme.id === "film") {
    const reel = new T.Mesh(new T.CircleGeometry(2.24, 96), new T.MeshBasicMaterial({ color: "#341b17" }));
    reel.rotation.x = -Math.PI / 2;
    reel.position.y = .04;
    const slots = new T.InstancedMesh(new T.CircleGeometry(.39, 32), new T.MeshBasicMaterial({ color: "#10090c" }), 9);
    const rims = new T.InstancedMesh(new T.TorusGeometry(.39, .014, 5, 36), trim, slots.count);
    for (let i = 0; i < slots.count; i++) {
      const a = i * tau / slots.count;
      const placement = new T.Matrix4().makeRotationX(-Math.PI / 2).setPosition(1.61 * Math.sin(a), .05, 1.61 * Math.cos(a));
      slots.setMatrixAt(i, placement);
      rims.setMatrixAt(i, placement);
    }
    floor.add(reel, slots, rims);
  }
  const pool = new T.Mesh(new T.PlaneGeometry(16, 14), new T.MeshBasicMaterial({
    map: glow, color: theme.floor, opacity: prism ? .25 : .36, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
  }));
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = -.26;
  floor.add(pool);
  if (compact) return floor;
  for (const [index, radius] of [2.61, 2.79, 3.27, 4.22, 5.57].entries()) {
    const color = new T.LineBasicMaterial({ color: theme.floor, transparent: true, opacity: (radius < 3 ? .46 : .19) * (prism ? .73 : 1) });
    for (let sector = 0; sector < 4; sector++) {
      const start = sector * tau / 4 + index * .28;
      const ring = Array.from({ length: 34 }, (_, n) => {
        const angle = start + n / 33 * (tau / 4 - .10 - index * .038);
        return new T.Vector3(Math.cos(angle) * radius, -.239, Math.sin(angle) * radius);
      });
      floor.add(edge(ring, color));
    }
  }
  const radial = new T.LineBasicMaterial({ color: theme.floor, transparent: true, opacity: .28 });
  for (let i = 0; i < 20; i++) {
    const a = i * tau / 20;
    floor.add(edge([new T.Vector3(2.81 * Math.cos(a), -.236, 2.81 * Math.sin(a)), new T.Vector3(2.95 * Math.cos(a), -.236, 2.95 * Math.sin(a))], radial));
  }
  return floor;
}

function makeGallery(glow: T.Texture) {
  return Array.from({ length: 5 }, () => {
    const group = new T.Group();
    const outside = beveledOutline(2.23, 1.58, .092);
    const shell = new T.ExtrudeGeometry(outside, { depth: .075, bevelEnabled: true, bevelThickness: .012, bevelSize: .013, bevelSegments: 2 });
    shell.translate(0, 0, -.044);
    const frame = new T.Mesh(shell, new T.MeshPhysicalMaterial({ color: "#52758f", metalness: .71, roughness: .29, clearcoat: .9 }));
    const photo = new T.Mesh(new T.PlaneGeometry(2.03, 1.36), new T.MeshBasicMaterial({ color: "#203149", side: T.DoubleSide, toneMapped: false }));
    photo.position.z = .046;
    const border = edge(outside.getPoints().map(({ x, y }) => new T.Vector3(x, y, .046)),
      new T.LineBasicMaterial({ color: "#dceeff", toneMapped: false, transparent: true, opacity: .74 }));
    const highlights = new T.LineSegments(new T.BufferGeometry().setFromPoints([
      new T.Vector3(-1.10, .36, .052), new T.Vector3(-1.10, .63, .052),
      new T.Vector3(-.98, .78, .052), new T.Vector3(-.70, .78, .052),
      new T.Vector3(1.10, -.37, .052), new T.Vector3(1.10, -.63, .052),
      new T.Vector3(.70, -.78, .052), new T.Vector3(.97, -.78, .052),
    ]), new T.LineBasicMaterial({ color: "#fff1d8", transparent: true, opacity: .73, toneMapped: false }));
    const spark = glimmer(glow, "#f2faff", .29, .53);
    spark.position.set(-1.04, .73, .05);
    const dust = photoParticles("card");
    photo.material.transparent = true;
    // At zero opacity the plane only writes depth, keeping distant tree lights
    // out of the photo while preserving the full rectangular hit area.
    photo.renderOrder = -2;
    group.add(frame, photo, border, highlights, spark, dust.points);
    group.visible = false;
    return { group, frame, photo, border, highlights, spark, dust };
  });
}

export class TreeScene {
  private renderer: T.WebGLRenderer;
  private scene = new T.Scene();
  private camera = new T.PerspectiveCamera(37, 1, .1, 90);
  private raycaster = new T.Raycaster();
  private glow = glowTexture();
  private band = makeLightBand(this.glow);
  private linked?: ReturnType<typeof makeLinkedTrees>;
  private lightHeight = .5;
  private lightTarget?: number;
  private lightStrength = 0;
  private starfall = makeStarfall(this.glow);
  private atmosphere = makeAtmosphere();
  private trail = makeLightTrail();
  private seam = makeFoldSeam(this.glow);
  private particles = makeParticleField(this.trail.curve);
  private gallery = makeGallery(this.glow);
  private orbs = makeMemoryOrbs(this.glow);
  private nucleus = glimmer(this.glow, "#ffcf88", 1.8);
  private birth = reducedMotion.matches ? 1 : 0;
  private birthStart?: number;
  private tree!: Tree;
  private floor!: T.Group;
  private theme: Theme = themes[0];
  private textures: TexMap = new Map();
  private photos: DisplayPhoto[] = [];
  private orbit = .37;
  private orbitTarget = .37;
  private amount = 0;
  private target = 0;
  private morph = 0;
  private morphTarget = 0;
  private particlePhase = 0;
  private selectedTier = 2;
  private holdingTier = false;
  private litPanel?: Panel;
  private overTier = -1;
  private overCard = -1;
  private focus = 0;
  private opened = false;
  private travel = 0;
  private timeSinceStart = 0;
  private lastFrame = 0;
  private compact = false;
  private photoVersion = 0;
  private key = new T.DirectionalLight("#add8ff", 3.05);
  private fill = new T.DirectionalLight("#ffb77b", 1.45);
  private rim = new T.DirectionalLight("#a592ff", 2.45);
  private look = new T.Vector3();
  private seamA = new T.Vector3();
  private seamCorner = new T.Vector3();
  private seamB = new T.Vector3();
  private trailStart = new T.Vector3();
  private trailEnd = new T.Vector3();
  private cardPosition = new T.Vector3();

  constructor(private host: HTMLElement) {
    this.renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    const pmrem = new T.PMREMGenerator(this.renderer);
    const studio = new RoomEnvironment();
    this.scene.environment = pmrem.fromScene(studio, .04).texture;
    this.scene.environmentIntensity = .94;
    studio.dispose();
    pmrem.dispose();
    this.key.position.set(5, 6, 2);
    this.fill.position.set(-5, 2, 4);
    this.rim.position.set(1, 4, -7);
    this.scene.add(new T.AmbientLight("#a7bad3", .66), this.key, this.fill, this.rim,
      this.atmosphere.mesh, this.trail.mesh, this.seam.group, this.particles.ambient, this.particles.stream);
    this.scene.add(this.orbs.root, this.nucleus, this.starfall.group, this.band.group);
    this.gallery.forEach(({ group }) => this.scene.add(group));
    this.host.appendChild(this.renderer.domElement);
    this.renderer.domElement.setAttribute("aria-hidden", "true");
    this.setTheme(themes[0]);
    new ResizeObserver(this.resize).observe(host);
    this.resize();
    this.renderer.setAnimationLoop(this.render);
  }

  private resize = () => {
    const { width, height } = this.host.getBoundingClientRect();
    if (width === 0 || height === 0) return;
    this.compact = width < 540;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.compact ? 1.5 : 1.75));
    this.renderer.setSize(width, height, false);
    this.particles.resize(this.renderer.getPixelRatio(), this.compact);
    this.tree.particles.resize(this.renderer.getPixelRatio(), this.compact, this.camera.aspect);
  };

  setTheme(theme: Theme) {
    if (this.tree) {
      this.scene.remove(this.tree.root, this.floor);
      release(this.tree.root);
      release(this.floor);
    }
    this.theme = theme;
    this.litPanel = undefined;
    this.tree = createTree(theme, [...this.textures.values()], this.photos.map((photo) => photo.accent), this.glow);
    this.tree.particles.resize(this.renderer.getPixelRatio(), this.compact, this.camera.aspect);
    this.floor = createFloor(theme, this.glow);
    this.scene.add(this.tree.root, this.floor);
    this.key.color.set(theme.accent);
    this.rim.color.set(theme.secondary);
    this.atmosphere.setTheme(theme);
    this.starfall.setVillage(theme.id === "aurora");
    this.trail.setTheme(theme);
    this.particles.setTheme(theme);
    this.updateGallery();
  }

  async setPhotos(photos: DisplayPhoto[]) {
    this.photos = photos;
    const version = ++this.photoVersion;
    const maps = await Promise.all(photos.map(async (photo, index) => {
      const image = new Image();
      image.src = photo.thumbUrl;
      try {
        await image.decode();
      } catch {
        return null;
      }
      const canvas = document.createElement("canvas");
      canvas.width = 512;
      canvas.height = 336;
      const context = canvas.getContext("2d")!;
      context.fillStyle = "#0e1728";
      context.fillRect(0, 0, canvas.width, canvas.height);
      const scale = Math.min(canvas.width / image.naturalWidth, canvas.height / image.naturalHeight);
      const width = image.naturalWidth * scale;
      const height = image.naturalHeight * scale;
      context.drawImage(image, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
      const texture = new T.CanvasTexture(canvas);
      texture.userData.albumIndex = index;
      const side = Math.min(width, height);
      texture.userData.squareCrop = new T.Vector2(side / canvas.width, side / canvas.height);
      texture.colorSpace = T.SRGBColorSpace;
      texture.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
      return [photo.id, texture] as const;
    }));
    const valid = maps.filter((entry): entry is [string, T.CanvasTexture] => entry !== null);
    if (version !== this.photoVersion) {
      valid.forEach(([, texture]) => texture.dispose());
      return;
    }
    const previous = this.textures;
    this.textures = new Map(valid);
    if (this.linked) this.setLinked(true);
    this.setTheme(this.theme);
    previous.forEach((texture) => texture.dispose());
  }

  makeThumbnails() {
    const preview = new T.Scene();
    preview.environment = this.scene.environment;
    preview.add(new T.AmbientLight("#cae1ff", 1.15));
    const light = new T.DirectionalLight("#dbedff", 3.6);
    light.position.set(5, 4, 6);
    preview.add(light);
    const camera = new T.PerspectiveCamera(33, 1.18, .1, 40);
    camera.position.set(3.5, 1.7, 10.65);
    camera.lookAt(0, .32, 0);
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(260, 220, false);
    const urls = themes.map((theme) => {
      preview.background = new T.Color(theme.glow);
      light.color.set(theme.accent);
      const tree = createTree(theme, [...this.textures.values()], this.photos.map((photo) => photo.accent), this.glow);
      tree.star.quaternion.copy(camera.quaternion);
      tree.particles.update(0, 0, -1, -1, true);
      preview.add(tree.root);
      this.renderer.render(preview, camera);
      const url = this.renderer.domElement.toDataURL("image/webp", .85);
      preview.remove(tree.root);
      release(tree.root);
      return url;
    });
    this.resize();
    return urls;
  }

  private updateGallery() {
    const slots = Math.min(this.photos.length, this.gallery.length);
    this.gallery.forEach(({ frame, photo, border, highlights, spark, dust }, slot) => {
      const secondary = this.theme.id === "prism" && slot > 0;
      const index = slot < slots ? (this.focus + slot) % this.photos.length : -1;
      const item = this.photos[index];
      const map = this.textures.get(item?.id ?? "");
      dust.bind(map, this.theme.accent);
      const orbIndex = Math.floor(this.focus / 4) * 4 + slot;
      this.orbs.bind(slot, orbIndex, this.textures.get(this.photos[orbIndex]?.id ?? ""), this.theme);
      photo.material.map = map ?? null;
      photo.material.color.set(map ? "#ffffff" : "#203149");
      if (secondary && map) photo.material.color.multiplyScalar(.72 - Math.min(slot, 4) * .055);
      photo.material.needsUpdate = true;
      frame.material.color.set(this.theme.glass).lerp(new T.Color(this.theme.metal), .37);
      frame.material.metalness = this.theme.id === "paper" ? .18 : .72;
      frame.material.roughness = this.theme.id === "paper" ? .67 : .29;
      (border.material as T.LineBasicMaterial).color.set(this.theme.accent).lerp(new T.Color(item?.accent ?? this.theme.secondary), .35);
      (border.material as T.LineBasicMaterial).opacity = secondary ? .43 : .74;
      highlights.material.color.set(this.theme.accent);
      highlights.material.opacity = secondary ? .39 : .73;
      spark.material.color.set(this.theme.accent);
      spark.material.opacity = slot === 0 ? .58 : secondary ? .14 : .24;
      photo.userData.index = index;
    });
  }

  hover(clientX: number, clientY: number) {
    const orb = this.pickOrb(clientX, clientY);
    this.overCard = this.pickCard(clientX, clientY);
    this.host.classList.toggle("is-card", this.overCard >= 0);
    this.orbs.highlight(orb);
    this.host.classList.toggle("is-orb", orb >= 0);
    this.overTier = this.opened || orb >= 0 ? -1 : this.pickLayer(clientX, clientY);
    this.host.classList.toggle("is-targeted", this.overTier >= 0);
    return this.overTier;
  }

  private cast(clientX: number, clientY: number) {
    const rect = this.host.getBoundingClientRect();
    hoverPoint.set((clientX - rect.left) / rect.width * 2 - 1, 1 - (clientY - rect.top) / rect.height * 2);
    this.raycaster.setFromCamera(hoverPoint, this.camera);
  }

  pickLayer(clientX: number, clientY: number) {
    if (this.morphTarget && this.particleState !== "tree") return -1;
    this.cast(clientX, clientY);
    return this.raycaster.intersectObjects(this.tree.pickers, false)[0]?.object.userData.index ?? -1;
  }

  pickOrb(clientX: number, clientY: number): number {
    if (this.opened || this.holdingTier || this.amount > .01 || this.birth < .87) return -1;
    this.cast(clientX, clientY);
    if (this.theme.id === "aurora" && !this.morphTarget) {
      const hit = this.raycaster.intersectObjects(this.tree.photos, false)[0];
      return hit?.object.userData.index ?? -1;
    }
    return this.orbs.root.visible ? this.orbs.pick(this.raycaster) : -1;
  }

  replayBirth() {
    if (this.opened || this.holdingTier || reducedMotion.matches) return;
    this.clearHover();
    this.birthStart = undefined;
    this.birth = 0;
  }

  finishBirth() { this.birth = 1; }

  pickCard(clientX: number, clientY: number): number {
    if (!this.opened) return -1;
    this.cast(clientX, clientY);
    const cards = this.gallery.filter(({ group, photo }) => group.visible && photo.userData.index >= 0).map(({ photo }) => photo);
    const hit = this.raycaster.intersectObjects(cards, false)[0];
    return hit?.object.userData.index ?? -1;
  }

  pull(tier: number, amount: number) {
    this.finishBirth();
    if (tier !== this.selectedTier) this.litPanel = undefined;
    this.selectedTier = tier;
    this.holdingTier = true;
    this.target = T.MathUtils.clamp(amount, 0, 1);
  }

  open(tier: number, focus: number) {
    this.finishBirth();
    if (tier !== this.selectedTier) this.litPanel = undefined;
    this.selectedTier = tier;
    this.holdingTier = false;
    this.opened = true;
    this.travel = 0;
    this.setFocus(focus, false);
    this.target = 1;
  }

  close() {
    this.clearHover();
    this.opened = false;
    this.holdingTier = false;
    this.target = 0;
  }

  setFocus(index: number, animate = true) {
    this.clearHover();
    if (animate && this.opened && index !== this.focus && !reducedMotion.matches) this.travel = .66;
    this.focus = Math.max(0, index);
    this.updateGallery();
  }

  rotate(delta: number) { this.finishBirth(); this.orbitTarget += delta; }
  setLinked(enabled: boolean) {
    this.finishBirth();
    this.clearHover();
    this.lightTarget = undefined;
    this.lightStrength = 0;
    if (this.linked) release(this.linked.scene);
    const textures = [...this.textures.values()];
    const accents = this.photos.map(photo => photo.accent);
    this.linked = enabled ? makeLinkedTrees(this.scene.environment, this.glow, theme => {
      const tree = createTree(theme, textures, accents, this.glow);
      tree.particles.group.visible = false;
      return { root: tree.root, star: tree.star, floor: createFloor(theme, this.glow, true) };
    }) : undefined;
  }

  steerTrees(motion?: { turn: number; height: number }) {
    this.lightTarget = motion?.height;
    if (motion?.turn) this.rotate(motion.turn);
  }
  setParticleForm(enabled: boolean) {
    this.finishBirth();
    this.morphTarget = Number(enabled);
    if (enabled) {
      this.clearHover();
      this.starfall.launch();
    }
  }

  get particleState() {
    if (!this.morphTarget) return "solid";
    if (this.starfall.isDispersed) return "scattered";
    if (this.starfall.isFlying) return "flight";
    return this.starfall.photoVisibility < 1 ? "growing" : "tree";
  }

  replaySleigh() {
    if (this.opened || this.holdingTier || !this.morphTarget) return;
    this.clearHover();
    this.starfall.launch();
  }

  scatterParticles() {
    if (!this.opened && !this.holdingTier && this.morphTarget && this.starfall.scatter()) this.clearHover();
  }

  gatherParticles() {
    if (!this.opened && !this.holdingTier && this.morphTarget) this.starfall.gather();
  }

  steerSleigh(palm?: { x: number; y: number }) {
    this.starfall.steer(this.particleState === "flight" ? palm : undefined);
  }
  previewParticle(index: number) { this.orbs.preview(index); }
  clearHover() {
    this.orbs.preview(-1);
    this.overCard = -1;
    this.overTier = -1;
    this.orbs.highlight(-1);
    this.host.classList.remove("is-targeted", "is-orb", "is-card");
  }

  private lightSelectedSeam(opening: number, clock: number) {
    if (this.theme.id !== "prism" || (!this.holdingTier && opening < .012)) {
      this.seam.group.visible = false;
      this.litPanel = undefined;
      return false;
    }
    if (!this.litPanel) {
      const viewAngle = Math.atan2(this.camera.position.x - this.tree.root.position.x, this.camera.position.z);
      const panels = this.tree.panels[this.selectedTier];
      this.litPanel = panels.reduce((best, panel) =>
        Math.cos(panel.angle - viewAngle) > Math.cos(best.angle - viewAngle) ? panel : best);
    }
    const { object, seam } = this.litPanel;
    if (!seam) return false;
    object.updateWorldMatrix(true, false);
    this.seamA.copy(seam[0]).applyMatrix4(object.matrixWorld);
    this.seamCorner.copy(seam[1]).applyMatrix4(object.matrixWorld);
    this.seamB.copy(seam[2]).applyMatrix4(object.matrixWorld);
    const strength = (.84 + T.MathUtils.smoothstep(opening, 0, .34) * .16) *
      (1 - T.MathUtils.smoothstep(opening, .59, .99));
    this.seam.update(this.seamA, this.seamCorner, this.seamB, this.camera, clock, opening, strength);
    return true;
  }

  private render = (time: number) => {
    if (!this.lastFrame) this.lastFrame = time;
    const frameSeconds = (time - this.lastFrame) / 1000;
    const dt = Math.min(.05, frameSeconds);
    const effectDt = Math.min(.24, frameSeconds);
    this.lastFrame = time;
    this.timeSinceStart += dt;
    const still = reducedMotion.matches;
    if (still) this.finishBirth();
    if (this.birth < 1) {
      this.birthStart ??= time;
      this.birth = Math.min(1, (time - this.birthStart) / 3500);
    }
    this.amount = still ? this.target : T.MathUtils.damp(this.amount, this.target, 7.6, dt);
    const direction = this.morphTarget ? 1 : -1;
    this.particlePhase = still ? this.morphTarget : T.MathUtils.clamp(this.particlePhase + direction * effectDt / 1.48, 0, 1);
    this.morph = T.MathUtils.smoothstep(this.particlePhase, 0, .35);
    this.travel = T.MathUtils.damp(this.travel, 0, 6.4, dt);
    this.orbit = still ? this.orbitTarget : T.MathUtils.damp(this.orbit, this.orbitTarget, 11, dt);
    const p = this.amount;
    const clock = still ? 0 : this.timeSinceStart;
    const stageWidth = this.camera.aspect;
    const lit = this.lightTarget !== undefined && !this.morphTarget && !this.opened && !this.holdingTier && this.birth === 1;
    const strength = lit ? 1 : 0;
    this.lightStrength = still ? strength : T.MathUtils.damp(this.lightStrength, strength, 12, dt);
    if (this.lightTarget !== undefined) {
      this.lightHeight = still ? this.lightTarget : T.MathUtils.damp(this.lightHeight, this.lightTarget, 14, dt);
    }
    if (this.linked) {
      this.linked.update(stageWidth, this.theme, this.orbit, this.lightHeight, this.lightStrength, clock);
      this.renderer.render(this.linked.scene, this.linked.camera);
      return;
    }
    this.band.update(this.theme, this.lightHeight, this.lightStrength, clock);
    const village = this.theme.id === "aurora";
    const winterView = village ? (1 - this.morph) * (1 - p) : 0;
    const baseRadius = T.MathUtils.lerp(stageWidth < .9 ? 14.55 - stageWidth * 1.15 : 11.34,
      Math.max(11.46, 8.10 / stageWidth), winterView);
    const angle = T.MathUtils.lerp(this.orbit, .20, p * .65) + (still ? 0 : Math.sin(this.timeSinceStart * .24) * .065 * (1 - p));
    const enter = T.MathUtils.smoothstep(p, .35, 1);
    const distance = baseRadius - enter * (stageWidth < .9 ? .12 : 1.16);
    this.camera.position.set(Math.sin(angle) * distance + enter * .17, 2.00 - 1.09 * enter - winterView * 1.24, Math.cos(angle) * distance);
    this.look.set(T.MathUtils.lerp(0, .54, enter), (this.compact ? .10 : -.035) - .035 * p, enter * .96);
    this.camera.lookAt(this.look);
    this.tree.root.position.x = -p * (this.compact ? 1.02 : 2.04);
    this.tree.root.scale.setScalar(1 - p * .15);
    this.floor.position.x = this.tree.root.position.x;
    const magic = this.morph * T.MathUtils.smoothstep(this.birth, .72, 1) * (1 - T.MathUtils.smoothstep(p, .02, .72));
    this.floor.visible = magic < .998;
    this.floor.scale.setScalar((1 - p * .17) * (1 - magic));
    this.starfall.update(clock, effectDt, magic, still, this.camera, this.renderer.domElement.height);
    this.tree.star.quaternion.copy(this.camera.quaternion);
    this.tree.jewel.rotation.set(.24 + .16 * p, Math.sin(clock * .44) * .49 + p * .52, Math.sin(clock * .38) * .08 - p * .16);
    if (this.tree.filament) {
      this.tree.filament.rotation.y = clock * .28 + p * .76;
      this.tree.filament.scale.set(1 + p * .10, 1, 1 + p * .10);
    }
    this.atmosphere.update(clock, p, magic);
    this.atmosphere.mesh.visible = !village || magic > .001;
    const prism = this.theme.id === "prism";
    this.tree.tiers.forEach((tier, index) => {
      const active = index === this.selectedTier;
      const spread = this.theme.id === "film" ? .80 : this.theme.id === "paper" ? .61 : 1.07;
      tier.position.set(active ? p * spread : 0, active ? p * .21 : 0, active ? p * .53 : 0);
      tier.rotation.y = active ? p * (this.theme.id === "chrome" ? -.76 : .31) : 0;
      tier.rotation.z = active ? p * (this.theme.id === "paper" ? -.31 : -.11) : 0;
      tier.scale.setScalar(this.theme.id === "chrome" && active ? 1 + .12 * p : 1);
      this.tree.highlights[index].material.opacity = index === this.overTier ? (prism ? .23 : .52) : active ? p * (prism ? .20 : .54) : 0;
      this.tree.panels[index].forEach(({ object, position, angle }, slot) => {
        const fold = active ? T.MathUtils.smoothstep(p, .035 + slot * .022, .83) : 0;
        const swing = this.theme.id === "paper" ? .74 : this.theme.id === "chrome" ? 1.12 : .54;
        const lift = fold * (.11 + .15 * Math.sin(angle));
        object.position.copy(position);
        object.position.x += Math.sin(angle) * fold * .22;
        object.position.z += Math.cos(angle) * fold * .22;
        object.position.y += lift;
        object.rotation.set(fold * .34, angle + fold * swing * Math.sin(angle + .23), fold * .31 * Math.cos(angle));
      });
    });
    const form = T.MathUtils.lerp(1, this.morph, T.MathUtils.smoothstep(this.birth, .76, 1));
    this.nucleus.visible = this.birth < .93;
    if (this.nucleus.visible) {
      const rise = T.MathUtils.smoothstep(this.birth, .28, .73);
      const flare = Math.exp(-((this.birth - .74) ** 2) * 330);
      this.nucleus.position.y = 2.91 * rise;
      this.nucleus.scale.setScalar(1.95 - 1.15 * rise + 1.65 * flare);
      this.nucleus.material.opacity = (.84 - .53 * rise + .68 * flare) * (1 - T.MathUtils.smoothstep(this.birth, .76, .93));
    }
    this.tree.dissolve(form);
    this.tree.particles.group.visible = magic < .998;
    if (this.tree.particles.group.visible) {
      this.tree.particles.update(clock, p, this.selectedTier, this.holdingTier && prism ? -1 : this.overTier, still, form * (1 - magic), this.birth);
    }
    const heightPx = this.renderer.domElement.height;
    const orbBirth = this.birth * T.MathUtils.lerp(1, this.starfall.photoVisibility, this.morph);
    this.orbs.root.visible = orbBirth > .69 && (!village || this.morph > .5);
    this.orbs.update(this.camera, clock, orbBirth, p, still, this.morph, heightPx);
    const useSeam = this.lightSelectedSeam(p, clock);
    let lastCard: T.Group | undefined;
    const grid = T.MathUtils.smoothstep(this.morph, .04, .95);
    const cardCount = Math.min(this.photos.length, 4);
    const portrait = stageWidth < 1.08;
    const cardWidth = Math.min(.41, stageWidth * (portrait ? .39 : .258));
    const cardDepth = 6.6;
    const halfHeight = cardDepth * Math.tan(T.MathUtils.degToRad(this.camera.fov * .5));
    this.gallery.forEach(({ group, dust, photo, frame, border, highlights, spark }, slot) => {
      const step = T.MathUtils.smoothstep(p, slot * .084 + .025, .89 + slot * .021);
      const visible = step > .018 && slot < this.photos.length && (slot < 4 || grid < 1);
      group.visible = visible;
      if (!visible) return;
      const focused = this.overCard === photo.userData.index;
      const fade = 1 - T.MathUtils.smoothstep(this.morph, .08, .76);
      photo.material.opacity = fade;
      frame.visible = border.visible = highlights.visible = spark.visible = fade > .25;
      dust.update(this.morph, clock, Number(focused), heightPx);
      lastCard = group;
      const y = layers[this.selectedTier].y + .55;
      let x = .91 + slot * .93;
      let z = 2.45 - slot * .91;
      let toY = .15 + slot * .17;
      let twist = -.08 - slot * .12;
      let roll = -.08 + slot * .043;
      let scale = 1 - slot * .046;
      if (prism) {
        if (slot === 0) { x += .04; toY -= .045; z += .13; twist = -.035; roll = -.022; scale = this.compact ? 1.035 : 1.12; }
        else { x += .085 * slot; z -= .09 * slot; scale = .88 - slot * .035; }
      }
      if (this.theme.id === "film") { x = 1.05 + Math.sin(slot * .53) * 1.7; z -= slot * .16; toY = -.67 + slot * .55; roll = -.10 - slot * .045; }
      if (this.theme.id === "paper") { x = .80 + slot * .78; z -= slot * .25; toY = -.50 + slot * .26; twist = -.55 + slot * .12; roll = -.24 + slot * .12; }
      if (this.theme.id === "chrome") { x = .82 + slot * .80; toY = .57 - slot * .30; twist = -.25 - slot * .14; roll = Math.sin(slot * 1.2) * .29; }
      if (this.compact) { x *= .72; z -= slot * .15; }
      group.position.set(T.MathUtils.lerp(-.37, x + this.travel * .73, step), T.MathUtils.lerp(y, toY + this.travel * .22, step), T.MathUtils.lerp(.9, z - this.travel * .86, step));
      group.rotation.set((1 - step) * -.32, twist + (1 - step) * 1.25, roll - (1 - step) * .46);
      group.scale.setScalar((.18 + step * .82) * scale);
      if (grid && slot >= 4) group.scale.multiplyScalar(1 - grid);
      else if (grid) {
        // Lay out the particle previews in camera space, so each has a clear hit area.
        const center = portrait ? 0 : Math.min(.55, stageWidth * .36);
        const column = slot === cardCount - 1 && cardCount % 2 ? 0 : slot % 2 ? 1 : -1;
        const row = cardCount <= 2 ? 0 : slot < 2 ? 1 : -1;
        const cx = center + column * cardWidth * 1.16;
        const cy = row * (cardWidth * .78 + .05) - (portrait ? .10 : 0);
        this.cardPosition.set(cx * halfHeight, cy * halfHeight, -cardDepth)
          .applyQuaternion(this.camera.quaternion).add(this.camera.position);
        group.position.lerp(this.cardPosition, grid * step);
        group.quaternion.slerp(this.camera.quaternion, grid * step);
        group.scale.setScalar(T.MathUtils.lerp(group.scale.x, cardWidth * halfHeight * (focused ? 1.07 : 1), grid * step));
      }
    });
    if (p > .06 && lastCard && grid < 1) {
      const layer = layers[this.selectedTier];
      if (useSeam) this.trailStart.copy(this.seamCorner);
      else this.tree.tiers[this.selectedTier].localToWorld(this.trailStart.set(layer.radius * .62, layer.y + .36, layer.radius * .68));
      this.trailEnd.copy(lastCard.position);
      this.trailEnd.x += .64;
      this.trailEnd.y -= 1.01 * lastCard.scale.x;
      this.trailEnd.z += .09;
      const arc = this.theme.id === "paper" ? .80 : this.theme.id === "chrome" ? 1.36 : 1.08;
      this.trail.update(this.trailStart, this.trailEnd, this.camera, p, clock, arc);
    } else {
      this.trail.mesh.visible = false;
    }
    this.particles.update(this.timeSinceStart, p, this.trail.mesh.visible, still);
    this.renderer.render(this.scene, this.camera);
  };

  tierForAlbum() { return this.selectedTier; }

  canvasBounds() { return this.host.getBoundingClientRect(); }

}
