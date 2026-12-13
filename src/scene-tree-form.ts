import * as T from "three";
import type { TreeParticleTrack } from "./scene-particles";

interface TriangleSample {
  a: T.Vector3;
  b: T.Vector3;
  c: T.Vector3;
  weight: number;
  track: number;
}

function collectTriangles(tracks: TreeParticleTrack[], crown: boolean) {
  const samples: TriangleSample[] = [];
  let area = 0;
  const ab = new T.Vector3();
  const ac = new T.Vector3();
  tracks.forEach(({ layer, surfaces }, track) => {
    if ((layer < 0) !== crown) return;
    for (const surface of surfaces) {
      const position = surface.getAttribute("position");
      const indices = surface.getIndex();
      const count = indices?.count ?? position.count;
      for (let index = 0; index + 2 < count; index += 3) {
        const a = new T.Vector3().fromBufferAttribute(position, indices?.getX(index) ?? index);
        const b = new T.Vector3().fromBufferAttribute(position, indices?.getX(index + 1) ?? index + 1);
        const c = new T.Vector3().fromBufferAttribute(position, indices?.getX(index + 2) ?? index + 2);
        const weight = ab.subVectors(b, a).cross(ac.subVectors(c, a)).length();
        if (weight <= 1e-7) continue;
        area += weight;
        samples.push({ a, b, c, track, weight: area });
      }
    }
  });
  return { samples, area };
}

function sampleAt<TSample extends { weight: number }>(samples: TSample[], value: number) {
  let low = 0;
  let high = samples.length - 1;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (samples[mid].weight < value) low = mid + 1;
    else high = mid;
  }
  return samples[low];
}

function collectEdges(tracks: TreeParticleTrack[]) {
  const samples: { a: T.Vector3; b: T.Vector3; weight: number; track: number }[] = [];
  let length = 0;
  tracks.forEach(({ path, layer }, track) => {
    if (layer < 0) return;
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1];
      const b = path[i];
      length += a.distanceTo(b);
      samples.push({ a, b, weight: length, track });
    }
  });
  return { samples, length };
}

export function sampleTreeSurfaces(tracks: TreeParticleTrack[], count: number, random: () => number, edgeShare = 0) {
  const body = collectTriangles(tracks, false);
  const crown = collectTriangles(tracks, true);
  const edges = edgeShare > 0 ? collectEdges(tracks) : undefined;
  const positions = new Float32Array(count * 3);
  const anchors = new Float32Array(count * 2);
  const seeds = new Float32Array(count * 4);
  const rim = new Float32Array(count);
  const point = new T.Vector3();

  for (let i = 0; i < count; i++) {
    const isCrown = i % 22 === 0 && crown.samples.length > 0;
    let track: number;
    if (!isCrown && edges && edges.length > 0 && random() < edgeShare) {
      const segment = sampleAt(edges.samples, random() * edges.length);
      track = segment.track;
      point.lerpVectors(segment.a, segment.b, random());
      point.x += (random() - .5) * .10;
      point.y += (random() - .5) * .068;
      point.z += (random() - .5) * .082;
      rim[i] = 1;
    } else {
      const surface = isCrown ? crown : body;
      const triangle = sampleAt(surface.samples, random() * surface.area);
      track = triangle.track;
      let u = random();
      let v = random();
      if (u + v > 1) { u = 1 - u; v = 1 - v; }
      point.copy(triangle.a).multiplyScalar(1 - u - v).addScaledVector(triangle.b, u).addScaledVector(triangle.c, v);
    }
    point.toArray(positions, i * 3);
    anchors[i * 2] = track;
    anchors[i * 2 + 1] = tracks[track].layer;
    for (let channel = 0; channel < 4; channel++) seeds[i * 4 + channel] = random();
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.BufferAttribute(positions, 3));
  geometry.setAttribute("attachment", new T.BufferAttribute(anchors, 2));
  geometry.setAttribute("spark", new T.BufferAttribute(seeds, 4));
  geometry.setAttribute("rimParticle", new T.BufferAttribute(rim, 1));
  return geometry;
}

export function makeTreeDissolve(root: T.Group) {
  const amount = { value: 0 };
  const solids: T.Object3D[] = [];
  const materials = new Set<T.Material>();
  root.traverse((object) => {
    if (!(object instanceof T.Mesh || object instanceof T.Line || object instanceof T.Sprite || object instanceof T.Points)) return;
    const visibleMaterials = [object.material].flat().filter((material) => material.visible);
    if (!visibleMaterials.length || !object.visible) return;
    solids.push(object);
    visibleMaterials.forEach((material) => materials.add(material));
  });
  materials.forEach((material) => {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.treeDissolve = amount;
      shader.vertexShader = `varying float dissolveHeight;\n${shader.vertexShader}`
        .replace("void main() {", `void main() {
          vec4 localPoint = vec4(position, 1.0);
          #ifdef USE_INSTANCING
            localPoint = instanceMatrix * localPoint;
          #endif
          dissolveHeight = (modelMatrix * localPoint).y;`);
      shader.fragmentShader = `uniform float treeDissolve;\nvarying float dissolveHeight;\n${shader.fragmentShader}`
        .replace("#include <alphatest_fragment>", `
          #include <alphatest_fragment>
          if (treeDissolve > 0.0) {
            float height = clamp((dissolveHeight + 2.35) / 5.5, 0.0, 1.0);
            float cutoff = treeDissolve * 1.40 - height * 0.34;
            float grain = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
            if (grain < cutoff) discard;
          }
        `);
    };
  });

  let shown = true;
  return (progress: number) => {
    amount.value = progress;
    const next = progress < .997;
    if (shown === next) return;
    shown = next;
    solids.forEach((object) => { object.visible = shown; });
  };
}
