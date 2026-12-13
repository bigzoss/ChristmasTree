import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const turn = Math.PI * 2;
const lowerEdge = -2.01;
const tierHeight = .94;
const radiusAt = (y: number) => .065 + 1.85 * Math.max(0, 1 - (y - lowerEdge) / 4.7);

function polar(angle: number, radius: number, y: number) {
  return new T.Vector3(Math.sin(angle) * radius, y, Math.cos(angle) * radius);
}

function seededRandom(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

// A whorl has an inner shadow, branching sprays and pale needles at the tips.
function firSprays(bottom: number, random: () => number) {
  const positions: number[] = [];
  const colors: number[] = [];
  const shadow = new T.Color("#5f1133");
  const rose = new T.Color("#e9668e");
  const frost = new T.Color("#fff2ed");
  const base = new T.Color();
  const tip = new T.Color();
  const start = new T.Vector3();
  const end = new T.Vector3();
  const side = new T.Vector3();
  const axis = new T.Vector3();
  const across = new T.Vector3();
  const origin = new T.Vector3();
  const twig = new T.Vector3();
  const up = new T.Vector3(0, 1, 0);
  for (let row = 0; row < 6; row++) {
    const y = bottom + row * tierHeight / 6;
    const radius = radiusAt(y);
    const branches = Math.ceil(32 * radius) + 6;
    const scale = Math.min(1, .36 + radius * .95);
    for (let i = 0; i < branches; i++) {
      const angle = turn * (i + random() * .47) / branches + row * 1.73;
      const reach = radius + (.12 * random() - .065) * scale;
      const lift = (.13 * random() - .066) * scale;
      const light = .12 + .33 * random() + .17 * Math.cos(angle - .6) + .28 * (y + 2) / 4.7;
      const shade = .60 + .40 * Math.cos(row * Math.PI / 3) ** 2;
      axis.set(Math.sin(angle), 0, Math.cos(angle));
      across.set(Math.cos(angle), 0, -Math.sin(angle));
      // Five short fronds fan out around each bough.
      for (let j = -2; j <= 2; j++) {
        origin.copy(axis).multiplyScalar(reach - (.38 + Math.abs(j) * .055) * scale);
        origin.y = y + lift + scale * .135;
        twig.copy(axis).multiplyScalar(.36 - .045 * Math.abs(j));
        twig.addScaledVector(across, j * .102).addScaledVector(up, -.16 + random() * .105).multiplyScalar(scale);
        for (let n = 0; n < 13; n++) {
          const t = n / 13;
          const spin = n * 2.4 + i;
          start.copy(origin).addScaledVector(twig, t);
          start.y += (t * t - t) * .12 * scale;
          const length = (.085 + .08 * random()) * scale;
          end.copy(start).addScaledVector(twig, .27).addScaledVector(across, Math.cos(spin) * length);
          end.y += (.28 + Math.sin(spin)) * length;
          side.copy(across).multiplyScalar(Math.sin(spin)).addScaledVector(up, -Math.cos(spin)).multiplyScalar(.027 * scale);
          positions.push(start.x - side.x, start.y - side.y, start.z - side.z,
            start.x + side.x, start.y + side.y, start.z + side.z, end.x, end.y, end.z);
          base.copy(shadow).lerp(rose, light * (.34 + .65 * t)).multiplyScalar(shade);
          tip.copy(rose).lerp(frost, Math.min(1, .12 + random() * .48 + .39 * t + .16 * Math.sin(spin)))
            .multiplyScalar(shade * (.52 + light));
          colors.push(base.r, base.g, base.b, base.r, base.g, base.b, tip.r, tip.g, tip.b);
        }
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  return new T.Mesh(geometry, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, toneMapped: false }));
}

function goldMaterial() {
  return new T.MeshStandardMaterial({
    color: "#ffc151", emissive: "#743803", metalness: .72, roughness: .24, envMapIntensity: 1.35,
  });
}

function photoFrame(map: T.Texture, gold: T.Material) {
  const frame = new T.Group();
  const outside = new T.Mesh(new T.BoxGeometry(.418, .532, .04), gold);
  const mat = new T.Mesh(new T.PlaneGeometry(.379, .491), new T.MeshBasicMaterial({ color: "#fff0cc" }));
  mat.position.z = .026;
  const image = new T.PlaneGeometry(.342, .45);
  const crop = map.userData.squareCrop;
  const uv = image.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, .5 + (uv.getX(i) - .5) * crop.x * .76, .5 + (uv.getY(i) - .5) * crop.y);
  }
  const print = new T.Mesh(image, new T.MeshBasicMaterial({ map, toneMapped: false }));
  print.position.z = .028;
  print.userData.index = map.userData.albumIndex;
  const hook = new T.Mesh(new T.TorusGeometry(.039, .012, 5, 12), gold);
  hook.position.y = .293;
  frame.add(outside, mat, print, hook);
  return { frame, print };
}

export function decorateFir(tier: T.Group, layer: number, textures: T.Texture[], photos: T.Mesh[], glow: T.Texture) {
  const bottom = lowerEdge + layer * tierHeight;
  const random = seededRandom(289 + layer * 83);
  const gold = goldMaterial();
  const crimson = new T.MeshStandardMaterial({ color: "#d40832", metalness: .38, roughness: .22 });
  const core = new T.CylinderGeometry(Math.max(.01, radiusAt(bottom + tierHeight) * .79),
    radiusAt(bottom) * .82, tierHeight + .08, 24).translate(0, bottom + tierHeight / 2, 0);
  tier.add(new T.Mesh(core, new T.MeshBasicMaterial({ color: "#942443" })), firSprays(bottom, random));

  // Split both garlands on tier boundaries so they unfold with the branches.
  const path = Array.from({ length: 81 }, (_, i) => {
    const y = bottom + tierHeight * i / 80;
    return polar(i / 80 * turn + .93, radiusAt(y) + .105, y);
  });
  const bulbs: T.Vector3[] = [];
  for (const [band, material] of [gold, crimson].entries()) {
    const strand = path.map(point => point.clone().applyAxisAngle(new T.Vector3(0, 1, 0), band * Math.PI));
    const curve = new T.CatmullRomCurve3(strand);
    const ribbon = new T.Mesh(new T.TubeGeometry(curve, 88, band ? .03 : .024, 6, false), material);
    tier.add(ribbon);
    const count = Math.ceil(curve.getLength() * 6.3);
    for (let i = 0; i < count; i++) {
      const bulb = curve.getPointAt(i / count);
      bulb.y += .048;
      bulbs.push(bulb);
    }
  }
  const lights = new T.Points(new T.BufferGeometry().setFromPoints(bulbs), new T.PointsMaterial({
    color: "#fff6ba", size: .137, map: glow, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false,
  }));
  tier.add(lights);
  const ballCount = 26 - 5 * layer;
  const balls = new T.InstancedMesh(new T.SphereGeometry(1, 16, 12), new T.MeshStandardMaterial({
    metalness: .54, roughness: .16, envMapIntensity: 1.4,
  }), ballCount);
  const caps = new T.InstancedMesh(new T.CylinderGeometry(.032, .038, .048, 9), gold, ballCount);
  const transform = new T.Matrix4();
  const frameCount = [9, 7, 5, 3, 0][layer];
  const firstPhoto = photos.length;
  const offset = [.57, .02, -.12, .47, 0][layer];
  for (let i = 0; i < ballCount; i++) {
    const angle = offset + (i + .51) * turn / ballCount;
    const y = bottom + (.12 + .75 * random()) * tierHeight;
    const radius = (.079 + .055 * random()) * (1 - layer * .065);
    const position = polar(angle, radiusAt(y) + .055, y);
    balls.setMatrixAt(i, transform.makeScale(radius, radius, radius).setPosition(position));
    balls.setColorAt(i, new T.Color(["#cd0321", "#ffae26", "#e4002b", "#ffdaa2"][i % 4]));
    position.y += radius;
    caps.setMatrixAt(i, transform.makeTranslation(position));
  }
  tier.add(balls, caps);
  for (let i = 0; i < frameCount && textures.length; i++) {
    const angle = offset + i * turn / frameCount;
    const y = bottom + .45 + .10 * Math.sin(i * 3.721 + layer);
    const slot = (i + (layer >= 2 ? 2 : 0)) % frameCount;
    const index = (firstPhoto + slot) % textures.length;
    const { frame, print } = photoFrame(textures[index], gold);
    frame.position.copy(polar(angle, radiusAt(y) + .183, y));
    frame.rotation.set(-.18, angle, .066 * Math.cos(i + layer), "YXZ");
    frame.scale.setScalar(1 - layer * .043);
    tier.add(frame);
    photos.push(print);
  }
  return { anchor: tier, tier, layer, path, surfaces: [core] };
}

export function makeGiftStand() {
  const group = new T.Group();
  group.position.y = -2.58;
  const gold = goldMaterial();
  const base = new T.Mesh(new T.CylinderGeometry(2.28, 2.35, .16, 96),
    new T.MeshStandardMaterial({ color: "#321526", metalness: .54, roughness: .35 }));
  base.position.y = -.08;
  const rim = new T.Mesh(new T.TorusGeometry(2.285, .04, 8, 96), gold);
  rim.rotation.x = Math.PI / 2;
  const shadow = new T.Mesh(new T.PlaneGeometry(6.5, 6.5), new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `
      varying vec2 local;
      void main() {
        local = uv * 2. - 1.;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 local;
      void main() {
        float shade = 1. - smoothstep(.6, 1., length(local));
        gl_FragColor = vec4(.037, .053, .14, .82 * shade);
      }`,
  }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -.18;
  group.add(base, rim, shadow);
  const boxes: T.BufferGeometry[] = [];
  const ribbons: T.BufferGeometry[] = [];
  const random = seededRandom(2601);
  const palette = ["#920521", "#dfa846", "#103938", "#be0e2c", "#e78990", "#701532", "#e27727"];
  for (let i = 0; i < 17; i++) {
    const angle = turn * i / 17;
    const size = .43 + random() * .23;
    const height = .32 + random() * .38;
    const rotation = angle + (random() - .5) * .58;
    const position = polar(angle, 1.78 + random() * .18, height * .5);
    const color = new T.Color(palette[i % palette.length]);
    for (const box of [new T.BoxGeometry(size, height, size), new T.BoxGeometry(size + .035, .10, size + .035).translate(0, height / 2, 0)]) {
      const tint = new Float32Array(box.attributes.position.count * 3);
      for (let k = 0; k < box.attributes.position.count; k++) {
        const side = box.attributes.normal.getX(k);
        const shading = (box.attributes.position.getY(k) < 0 ? .46 : .92) * (1 + side * .37);
        color.clone().multiplyScalar(shading).toArray(tint, k * 3);
      }
      box.setAttribute("color", new T.BufferAttribute(tint, 3));
      boxes.push(box.rotateY(rotation).translate(position.x, position.y, position.z));
    }
    const trim: T.BufferGeometry[] = [new T.BoxGeometry(size + .044, height + .06, .087), new T.BoxGeometry(.087, height + .06, size + .044)];
    for (const sign of [-1, 1]) {
      trim.push(new T.TorusGeometry(.079, .015, 6, 16).scale(1.3, .65, 1).rotateZ(sign * .55)
        .translate(sign * .094, height / 2 + .102, 0));
    }
    for (const piece of trim) ribbons.push(piece.rotateY(rotation).translate(position.x, position.y + .028, position.z));
  }
  group.add(new T.Mesh(mergeGeometries(boxes), new T.MeshStandardMaterial({ vertexColors: true, roughness: .52 })),
    new T.Mesh(mergeGeometries(ribbons), gold));
  return group;
}
