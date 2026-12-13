import * as T from "three";
import { themes, type Theme } from "./themes";

// A narrow band of light follows the hand from the lowest boughs to the star.
export function makeLightBand(glow: T.Texture) {
  const group = new T.Group();
  const points = Array.from({ length: 128 }, (_, i) => {
    const a = i * Math.PI / 64;
    return new T.Vector3(Math.cos(a), .085 * Math.sin(2 * a), Math.sin(a));
  });
  const path = new T.BufferGeometry().setFromPoints(points);
  const thread = new T.LineLoop(path, new T.LineBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }));
  const sparks = new T.Points(path, new T.PointsMaterial({
    map: glow, size: .62, transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false,
  }));
  group.add(thread, sparks);
  group.visible = false;
  return {
    group,
    update(theme: Theme, height: number, strength: number, clock: number, scale = 1) {
      group.visible = strength > .01;
      if (!group.visible) return;
      const radius = 2.55 - height * 2.17;
      group.position.y = -2.25 + height * 5.1;
      group.scale.set(radius, 1, radius);
      group.rotation.y = clock * 1.4;
      thread.material.color.set(theme.accent);
      sparks.material.color.set(theme.accent);
      thread.material.opacity = strength;
      sparks.material.size = .31 + .31 * scale;
      sparks.material.opacity = strength * .65 * scale;
    },
  };
}

interface Model {
  root: T.Group;
  star: T.Group;
  floor: T.Group;
}

export function makeLinkedTrees(environment: T.Texture | null, glow: T.Texture, build: (theme: Theme) => Model) {
  const scene = new T.Scene();
  scene.environment = environment;
  const camera = new T.PerspectiveCamera(25, 1, .1, 60);
  // The visible plane at z=0 is ten units tall, regardless of the viewport.
  camera.position.z = 5 / Math.tan(T.MathUtils.degToRad(camera.fov * .5));
  const key = new T.DirectionalLight("#e1f5ff", 2.9);
  key.position.set(4, 6, 3);
  const rim = new T.DirectionalLight("#ffc38c", 1.65);
  rim.position.set(-4, 2, 3);
  scene.add(key, rim, new T.AmbientLight("#b0bfe9", .74));
  let seed = 813;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const sky = new T.Points(new T.BufferGeometry().setFromPoints(Array.from({ length: 820 }, () =>
    new T.Vector3((random() - .5) * 42, (random() - .5) * 16, -2 - random() * 5))),
    new T.PointsMaterial({ map: glow, transparent: true, depthWrite: false, size: .35, opacity: .68 }));
  scene.add(sky);
  const chain = new T.BufferGeometry();
  const bulbs = new T.BufferAttribute(new Float32Array(4 * 32 * 3), 3);
  chain.setAttribute("position", bulbs);
  const garland = new T.Points(chain, new T.PointsMaterial({
    color: "#ffe4ae", map: glow, transparent: true, size: .49, depthWrite: false, blending: T.AdditiveBlending,
  }));
  garland.frustumCulled = false;
  scene.add(garland);
  const tops = themes.map(() => new T.Vector3());
  const trees = themes.map(theme => {
    const group = new T.Group();
    const tree = build(theme);
    const band = makeLightBand(glow);
    const halo = new T.Sprite(new T.SpriteMaterial({
      map: glow, color: theme.accent, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    }));
    halo.scale.set(8, 1.6, 1);
    halo.position.y = -2.68;
    group.add(tree.root, tree.floor, halo, band.group);
    group.rotation.x = .14;
    scene.add(group);
    return { tree, theme, group, halo, band };
  });

  function update(aspect: number, selected: Theme, orbit: number, height: number, strength: number, clock: number) {
    if (camera.aspect !== aspect) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    }
    const focus = themes.indexOf(selected);
    const portrait = aspect < 1.36;
    const width = Math.min(10 * aspect, portrait ? 10.6 : 21);
    sky.position.y = .71 * Math.sin(clock * .24);
    sky.position.x = .4 * Math.cos(clock * .32);
    trees.forEach(({ tree, theme, group, halo, band }, i) => {
      const slot = (i - focus + themes.length + 2) % themes.length - 2;
      const step = Math.abs(slot);
      if (portrait) {
        const back = step === 2;
        group.position.set(Math.sign(slot) * width * (back ? .209 : .344), back ? 2.12 : step ? -2.04 : -1.43, 0);
        group.scale.setScalar(Math.min([.78, .51, .58][step], width * [.078, .050, .058][step]));
      } else {
        group.position.set(slot * width * .201, .16 - step * .37, 0);
        group.scale.setScalar(width * [.047, .033, .029][step]);
      }
      tree.root.rotation.y = -orbit;
      tree.star.quaternion.copy(group.quaternion).multiply(tree.root.quaternion).invert();
      tree.star.getWorldPosition(tops[slot + 2]);
      halo.material.opacity = (step ? .42 : .71) + .25 * strength;
      band.update(theme, height, strength, clock, group.scale.x);
    });
    // On narrow screens connect the two rows separately so no wire crosses the lead tree.
    const spans = portrait ? [[0, 4], [1, 2], [2, 3]] : [[0, 1], [1, 2], [2, 3], [3, 4]];
    chain.setDrawRange(0, spans.length * 32);
    spans.forEach(([start, end], k) => {
      const from = tops[start], to = tops[end];
      for (let i = 0; i < 32; i++) {
        const t = i / 32;
        const x = T.MathUtils.lerp(from.x, to.x, t);
        const y = T.MathUtils.lerp(from.y, to.y, t) - Math.abs(to.x - from.x) * .22 * Math.sin(Math.PI * t);
        bulbs.setXYZ(k * 32 + i, x, y, T.MathUtils.lerp(from.z, to.z, t) - .06);
      }
    });
    bulbs.needsUpdate = true;
    garland.material.opacity = .48 + strength * .48;
  }
  return { scene, camera, update };
}
