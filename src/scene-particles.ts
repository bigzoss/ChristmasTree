import * as T from "three";
import { sampleTreeSurfaces } from "./scene-tree-form";
import type { Theme } from "./themes";

const ambientCount = 448;
const trailCount = 160;

function particleRandom() {
  let state = 73291;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function particleGeometry(count: number) {
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 4);
  const random = particleRandom();
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (random() - .5) * 13;
    positions[i * 3 + 1] = random() * 7.8;
    positions[i * 3 + 2] = (random() - .56) * 10;
    for (let channel = 0; channel < 4; channel++) seeds[i * 4 + channel] = random();
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.BufferAttribute(positions, 3));
  geometry.setAttribute("spark", new T.BufferAttribute(seeds, 4));
  return geometry;
}

const particleFragment = `
  uniform vec3 primary;
  uniform vec3 secondary;
  uniform float style;
  varying float light;
  varying float tint;
  varying float angle;
  varying float detail;
  varying float amber;

  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float radius = length(p);
    if (radius >= 1.0 || light <= 0.001) discard;
    float halo = exp(-radius * radius * 5.8) * (1.0 - smoothstep(0.55, 1.0, radius));
    float core = 1.0 - smoothstep(0.0, 0.52, radius);
    float s = sin(angle);
    float c = cos(angle);
    p = mat2(c, -s, s, c) * p;

    if (style < 0.5 && detail > 0.42) {
      float diamond = abs(p.x) + abs(p.y) * 0.77;
      core = 1.0 - smoothstep(0.20, 0.60, diamond);
    } else if (style < 1.5 && style >= 0.5 && detail > 0.48) {
      core = 1.0 - smoothstep(0.12, 0.66, length(p * vec2(2.0, 0.86)));
    } else if (style < 2.5 && style >= 1.5 && detail > 0.62) {
      float ray = abs(sin(atan(p.y, p.x) * 3.0));
      float arms = (1.0 - smoothstep(0.08, 0.26, ray)) * (1.0 - smoothstep(0.50, 0.85, radius));
      core = max(core * 0.66, arms);
    } else if (style >= 2.5 && detail > 0.43) {
      float cross = exp(-min(abs(p.x), abs(p.y)) * 22.0);
      core = max(core * 0.66, cross * (1.0 - smoothstep(0.25, 0.84, radius)));
    }

    vec3 color = mix(primary, secondary, tint);
    color = mix(color, vec3(1.0, 0.58, 0.28), amber);
    color = mix(color, vec3(1.0), core * 0.25);
    float alpha = min(1.0, light * (halo * 0.32 + core * 0.86));
    gl_FragColor = vec4(color, alpha);
    #include <colorspace_fragment>
  }
`;

const ambientVertex = `
  attribute vec4 spark;
  uniform float clock;
  uniform float density;
  uniform float sizeScale;
  uniform float style;
  varying float light;
  varying float tint;
  varying float angle;
  varying float detail;
  varying float amber;

  void main() {
    vec3 point = position;
    float warm = step(0.5, style) * (1.0 - step(1.5, style));
    float up = mix(-1.0, 1.0, warm);
    float fall = (0.24 + spark.y * 0.50) * mix(0.65, 1.0, mod(style, 2.0));
    point.y = mod(position.y + clock * up * fall + 7.8, 7.8) - 3.0;
    point.x += sin(clock * (0.29 + spark.z * 0.48) + spark.x * 6.283) * (0.18 + spark.w * 0.27);
    point.z += cos(clock * (0.19 + spark.x * 0.35) + spark.w * 6.283) * 0.38;
    vec4 view = modelViewMatrix * vec4(point, 1.0);
    gl_Position = projectionMatrix * view;
    float twinkle = 0.72 + 0.28 * sin(clock * (0.76 + spark.y) + spark.x * 6.283);
    float edges = smoothstep(-2.94, -2.13, point.y) * (1.0 - smoothstep(3.83, 4.74, point.y));
    float scale = min(1.65, 11.5 / max(1.0, -view.z));
    float big = step(0.88, spark.z);
    gl_PointSize = sizeScale * clamp((2.6 + spark.w * 3.5 + big * 4.0) * scale, 1.0, 15.0);
    light = (0.25 + spark.y * 0.48 + big * 0.10) * twinkle * edges * density;
    if (style == 4.) {
      gl_PointSize *= 1.38;
      light *= 1.55;
    }
    tint = spark.x * mix(0.58, 0.33, step(1.5, style) * (1.0 - step(2.5, style)));
    angle = spark.w * 6.283 + clock * (spark.z - 0.5) * 0.44;
    detail = spark.z;
    amber = 0.0;
  }
`;

const trailVertex = `
  attribute vec4 spark;
  uniform float clock;
  uniform float opening;
  uniform float burstAge;
  uniform float sizeScale;
  uniform float style;
  uniform vec3 start;
  uniform vec3 bendA;
  uniform vec3 bendB;
  uniform vec3 finish;
  varying float light;
  varying float tint;
  varying float angle;
  varying float detail;
  varying float amber;

  void main() {
    float burst = step(0.44, spark.z);
    float age = (burstAge - spark.x * 0.14) / (0.52 + spark.y * 0.58);
    float ageFade = smoothstep(0.0, 0.09, age) * (1.0 - smoothstep(0.56, 1.0, age));
    float flow = fract(spark.x + clock * (0.24 + spark.y * 0.19));
    float u = mix(flow, smoothstep(0.0, 1.0, age), burst);
    float v = 1.0 - u;
    vec3 point = v*v*v * start + 3.0*v*v*u * bendA + 3.0*v*u*u * bendB + u*u*u * finish;
    float phase = spark.w * 6.283 + clock * (1.2 + spark.y);
    float scatter = mix(0.08 + spark.z * 0.21, (0.24 + spark.y * 0.65) * sin(3.1416 * clamp(age, 0.0, 1.0)), burst);
    point.x += cos(phase) * scatter * 0.52;
    point.y += sin(phase) * scatter;
    point.z += cos(phase) * scatter * 0.74;
    vec4 view = modelViewMatrix * vec4(point, 1.0);
    gl_Position = projectionMatrix * view;
    gl_PointSize = sizeScale * clamp((3.2 + spark.w * 4.7 + burst * 2.3) * (11.0 / max(1.0, -view.z)), 1.0, 17.0);
    float fade = smoothstep(0.035, 0.12, u) * (1.0 - smoothstep(0.86, 1.0, u));
    light = (0.43 + spark.y * 0.50) * fade * mix(1.0, ageFade, burst) * smoothstep(0.04, 0.57, opening);
    tint = spark.w * 0.72 + u * 0.20;
    angle = phase;
    detail = spark.y;
    amber = (1.0 - step(0.5, style)) * (1.0 - smoothstep(0.03, 0.42, u)) * burst;
  }
`;

function createParticlePoints(geometry: T.BufferGeometry, vertexShader: string, uniforms: Record<string, T.IUniform>) {
  const points = new T.Points(geometry, new T.ShaderMaterial({
    uniforms, vertexShader, fragmentShader: particleFragment, transparent: true,
    blending: T.AdditiveBlending, depthWrite: false, toneMapped: false,
  }));
  points.frustumCulled = false;
  return points;
}

export function makeParticleField(path: T.CubicBezierCurve3) {
  const shared = {
    primary: { value: new T.Color() },
    secondary: { value: new T.Color() },
    style: { value: 0 },
    clock: { value: 0 },
    sizeScale: { value: 1 },
  };
  const ambientUniforms = { ...shared, density: { value: 1 } };
  const trailUniforms = {
    ...shared,
    opening: { value: 0 },
    burstAge: { value: 10 },
    start: { value: path.v0 },
    bendA: { value: path.v1 },
    bendB: { value: path.v2 },
    finish: { value: path.v3 },
  };
  const ambient = createParticlePoints(particleGeometry(ambientCount), ambientVertex, ambientUniforms);
  const stream = createParticlePoints(particleGeometry(trailCount), trailVertex, trailUniforms);
  stream.visible = false;
  ambient.renderOrder = -1;
  stream.renderOrder = 2;
  let compact = false;
  let burstStart: number | undefined;

  return {
    ambient,
    stream,
    setTheme(theme: Theme) {
      shared.primary.value.set(theme.accent);
      shared.secondary.value.set(theme.secondary);
      shared.style.value = ["prism", "film", "paper", "chrome", "aurora"].indexOf(theme.id);
    },
    resize(pixelRatio: number, small: boolean) {
      shared.sizeScale.value = pixelRatio;
      compact = small;
      stream.geometry.setDrawRange(0, compact ? 82 : trailCount);
    },
    update(time: number, opening: number, showingPath: boolean, still: boolean) {
      shared.clock.value = still ? 0 : time;
      ambientUniforms.density.value = still ? .77 : 1;
      ambient.geometry.setDrawRange(0, still ? (compact ? 82 : 128) : (compact ? 232 : ambientCount));
      if (opening < .09 || still) burstStart = undefined;
      else if (opening > .27 && burstStart === undefined) burstStart = time;
      trailUniforms.burstAge.value = burstStart === undefined ? 10 : time - burstStart;
      trailUniforms.opening.value = opening;
      stream.visible = showingPath && !still;
    },
  };
}

export interface TreeParticleTrack {
  anchor: T.Object3D;
  tier: T.Group;
  layer: number;
  path: T.Vector3[];
  surfaces: T.BufferGeometry[];
}

function treeParticleGeometry(tracks: TreeParticleTrack[], passes: number) {
  const starts: number[] = [];
  const ends: number[] = [];
  const anchors: number[] = [];
  const seeds: number[] = [];
  const random = particleRandom();
  const segments = tracks.map(({ path }) => {
    let length = 0;
    return path.slice(1).map((end, index) => {
      const start = path[index];
      length += start.distanceTo(end);
      return { start, end, length };
    });
  });
  // Interleave the layers so a smaller draw range still covers the full tree.
  for (let pass = 0; pass < passes; pass++) {
    tracks.forEach((track, index) => {
      const path = segments[index];
      const target = random() * path[path.length - 1].length;
      const segment = path.find(({ length }) => target <= length)!;
      starts.push(...segment.start.toArray());
      ends.push(...segment.end.toArray());
      anchors.push(index, track.layer);
      seeds.push(random(), random(), random(), random());
    });
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(starts, 3));
  geometry.setAttribute("destination", new T.Float32BufferAttribute(ends, 3));
  geometry.setAttribute("attachment", new T.Float32BufferAttribute(anchors, 2));
  geometry.setAttribute("spark", new T.Float32BufferAttribute(seeds, 4));
  return geometry;
}

export function makeTreeParticles(theme: Theme, tracks: TreeParticleTrack[]) {
  const passes = theme.id === "film" ? 100 : 24;
  const cloudCount = 7800;
  const placements = tracks.map(() => new T.Matrix4());
  const uniforms = {
    primary: { value: new T.Color(theme.accent) },
    secondary: { value: new T.Color(theme.secondary) },
    style: { value: ["prism", "film", "paper", "chrome", "aurora"].indexOf(theme.id) },
    placements: { value: placements },
    clock: { value: 0 },
    selected: { value: -1 },
    energy: { value: 0 },
    opening: { value: 0 },
    morph: { value: 0 },
    birth: { value: 1 },
    galaxyScale: { value: 1 },
    sizeScale: { value: 1 },
  };
  const geometry = treeParticleGeometry(tracks, passes);
  const points = createParticlePoints(geometry, `
    attribute vec3 destination;
    attribute vec2 attachment;
    attribute vec4 spark;
    uniform mat4 placements[${tracks.length}];
    uniform float clock;
    uniform float selected;
    uniform float energy;
    uniform float opening;
    uniform float morph;
    uniform float style;
    uniform float sizeScale;
    varying float light;
    varying float tint;
    varying float angle;
    varying float detail;
    varying float amber;

    void main() {
      float layer = attachment.y;
      float emphasis = (1.0 - step(0.5, abs(selected - layer))) * energy;
      float speed = 0.19 + spark.y * 0.17 + emphasis * 0.17;
      float flow = fract(spark.x + clock * speed);
      float direction = step(0.32, spark.z);
      vec3 local = mix(position, destination, mix(1.0 - flow, flow, direction));
      vec3 point = (placements[int(attachment.x)] * vec4(local, 1.0)).xyz;

      float phase = spark.w * 6.283 + clock * (0.63 + spark.y * 0.67);
      float flare = emphasis * opening * (0.025 + spark.w * 0.16);
      point += vec3(cos(phase), sin(phase), sin(phase + 1.2)) * flare;
      vec4 view = modelViewMatrix * vec4(point, 1.0);
      gl_Position = projectionMatrix * view;
      float sweep = pow(0.50 + 0.50 * sin(clock * 2.7 - layer * 1.20 + flow * 1.9), 2.2);
      float head = step(0.83, spark.z);
      float size = 4.2 + spark.w * 4.3 + head * 5.0 + emphasis * 2.3;
      gl_PointSize = sizeScale * clamp(size * (11.0 / max(1.0, -view.z)), 1.0, 17.0);
      float taper = smoothstep(0.0, 0.13, flow) * (1.0 - smoothstep(0.83, 1.0, flow));
      light = (0.36 + sweep * 0.42 + head * 0.19 + emphasis * 0.42) * taper * mix(1.0, 0.50, morph);
      tint = spark.y * 0.58 + sweep * 0.28;
      angle = phase;
      detail = spark.z;
      amber = (1.0 - step(0.5, style)) * (1.0 - step(-0.5, layer)) * 0.86;
    }
  `, uniforms);
  points.renderOrder = 1;
  const group = new T.Group();
  // Space the lights more closely in height at the wide foot of the cone.
  const garland = createParticlePoints(particleGeometry(864), `
    attribute vec4 spark;
    uniform float clock, sizeScale, morph, opening, style;
    varying float light, tint, angle, detail, amber;

    void main() {
      float i = float(gl_VertexID);
      float u = i / 863.0;
      float h = 1.0 - pow(1.0 - u, 0.62);
      float turn = h * 21.8 + 0.62 - clock * 0.13;
      float bead = 1.0 - step(0.5, mod(i, 24.0));
      float dust = step(0.5, mod(i, 3.0));
      float r = 2.23 * (1.0 - h) + 0.11 + dust * (spark.x - 0.5) * 0.15;
      vec3 point = vec3(cos(turn) * r, -2.32 + h * 5.01 + dust * (spark.z - 0.5) * 0.12, sin(turn) * r);
      vec4 view = modelViewMatrix * vec4(point, 1.0);
      gl_Position = projectionMatrix * view;
      float front = smoothstep(-0.35, 0.48, dot(normalize(mat3(modelViewMatrix) * vec3(cos(turn),0.,sin(turn))), vec3(0.,0.,1.)));
      float pulse = pow(0.5 + 0.5 * cos(12.566 * u - clock * 2.1), 5.0);
      float fade = smoothstep(0.24 + h * 0.30, 0.84 + h * 0.14, morph) * (1.0 - smoothstep(0.01, 0.48, opening));
      gl_PointSize = sizeScale * (4.2 + 2.1 * spark.y + bead * (11.0 + pulse * 6.0)) * 11.0 / max(1.0, -view.z);
      light = fade * (0.09 + 0.91 * front) * (0.56 + pulse * 0.37 + bead * 0.95 - dust * 0.23);
      tint = 0.10 + 0.38 * spark.z;
      angle = 0.0;
      detail = bead;
      amber = style < 0.5 ? 1.0 : style < 1.5 ? 0.15 : style < 2.5 ? 0.46 : 0.0;
    }
  `, uniforms);
  garland.renderOrder = 3;
  group.add(points, garland);
  let cloud: T.Points | undefined;
  let compact = false;
  let lastOpening = -1;
  let lastTier = -2;

  function makeCloud() {
    const surface = sampleTreeSurfaces(tracks, cloudCount, particleRandom(), theme.id === "prism" ? .38 : 0);
    const cloud = createParticlePoints(surface, `
      attribute vec2 attachment;
      attribute vec4 spark;
      attribute float rimParticle;
      uniform float birth;
      uniform float galaxyScale;
      uniform mat4 placements[${tracks.length}];
      uniform float clock;
      uniform float sizeScale;
      uniform float selected;
      uniform float energy;
      uniform float morph;
      uniform float style;
      varying float light;
      varying float tint;
      varying float angle;
      varying float detail;
      varying float amber;

      void main() {
        vec3 body = (placements[int(attachment.x)] * vec4(position, 1.0)).xyz;
        float height = clamp((body.y + 2.35) / 5.5, 0.0, 1.0);
        float change = smoothstep(0.025 + height * 0.24, 0.52 + height * 0.29, morph);
        float spread = sin(change * 3.14159);
        float crown = 1.0 - step(-0.5, attachment.y);
        float phase = spark.x * 6.283 + clock * (0.50 + spark.z * 0.68);
        float radial = length(body.xz);
        float angleAround = atan(body.z, body.x + 0.00001) + spread * (0.12 + spark.y * 0.41);
        vec3 point = body;
        float spray = spread * (0.14 + spark.z * 0.92) * mix(1.0, 0.30, crown);
        float shimmer = (0.016 + spark.y * 0.046) * mix(1.0, 0.52, crown);
        point.xz = vec2(cos(angleAround), sin(angleAround)) * (radial + spray);
        point += vec3(cos(phase), sin(phase * 1.27), sin(phase)) * shimmer * change;
        point.y += spread * (spark.w - 0.43) * 0.48;
        // Three spiral arms collapse onto the actual sampled panels, bottom first.
        float flying = 0.0;
        if (birth < .76) {
          float delay = .04 + height * .27 + spark.z * .10;
          flying = 1.0 - smoothstep(delay, delay + .35, birth);
          float radius = (.035 + 5.05 * pow(spark.x, .86)) * galaxyScale;
          float arm = floor(spark.y * 3.0) * 2.0944;
          float a = arm + radius * .93 + birth * 5.1 + (spark.w - .5) * .64;
          vec3 galaxy = vec3(cos(a) * radius, (spark.z - .5) * (.22 + radius * .15), sin(a) * radius);
          galaxy.y += .38 * galaxy.z;
          galaxy.z *= .57;
          galaxy.xy = mat2(.96,.28,-.28,.96) * galaxy.xy;
          galaxy = transpose(mat3(modelViewMatrix)) * galaxy;
          point = mix(point, galaxy, flying);
          float twist = 1.8 * sin(flying * 3.14159);
          point.xz = mat2(cos(twist),sin(twist),-sin(twist),cos(twist)) * point.xz;
        }
        vec4 view = modelViewMatrix * vec4(point, 1.0);
        gl_Position = projectionMatrix * view;
        float sparkle = pow(0.50 + 0.50 * sin(phase * 2.27 - height * 9.0), 2.0);
        float emphasis = (1.0 - step(0.5, abs(selected - attachment.y))) * energy * (1.0 - crown);
        float highlight = step(0.95, spark.w);
        float size = 2.6 + spark.z * 3.15 + sparkle * 1.25 + 1.5 * crown + highlight * 2.0 + rimParticle * 0.28;
        gl_PointSize = sizeScale * clamp(size * 10.6 / max(1.0, -view.z), 1.1, 14.0);
        float contrast = mix(1.0, 0.76 + rimParticle * 0.42, (1.0 - step(0.5, style)) * (1.0 - crown));
        float depth = smoothstep(-0.65, 0.65, (mat3(modelViewMatrix) * body).z);
        float face = mix(0.54 + depth * 0.55, 1.0, crown);
        light = change * contrast * face * (0.28 + sparkle * 0.45 + emphasis * 0.21 + crown * 0.22 + highlight * 0.25);
        light = mix(light, .19 + .53 * sparkle + .20 * highlight, flying);
        tint = clamp(spark.y * 0.70 + sparkle * 0.18 - crown * 0.29, 0.0, 1.0);
        angle = phase;
        detail = spark.w;
        amber = crown * (1.0 - step(0.5, style)) * 0.91;
        amber = mix(amber, 1.0 - smoothstep(.0,.28,spark.x), flying);
      }
    `, uniforms);
    cloud.renderOrder = 2;
    group.add(cloud);
    return cloud;
  }

  function updatePlacement(index: number) {
    const { anchor, tier } = tracks[index];
    if (anchor === tier) placements[index].copy(tier.matrix);
    else {
      anchor.updateMatrix();
      placements[index].multiplyMatrices(tier.matrix, anchor.matrix);
    }
  }

  return {
    group,
    resize(pixelRatio: number, small: boolean, aspect: number) {
      uniforms.sizeScale.value = pixelRatio;
      uniforms.galaxyScale.value = Math.min(1, aspect * (aspect < .9 ? .83 : .69));
      compact = small;
    },
    update(time: number, opening: number, selectedTier: number, hoveredTier: number, still: boolean, morph = 0, birth = 1) {
      if (opening !== lastOpening || selectedTier !== lastTier) {
        const tiers = new Set<T.Group>();
        tracks.forEach(({ tier }, index) => {
          if (!tiers.has(tier)) { tier.updateMatrix(); tiers.add(tier); }
          updatePlacement(index);
        });
        lastOpening = opening;
        lastTier = selectedTier;
      } else {
        // The crown billboards toward the moving camera even while the tiers are at rest.
        const crownIndex = tracks.length - 1;
        tracks[crownIndex].tier.updateMatrix();
        updatePlacement(crownIndex);
      }
      const drawPasses = still ? Math.ceil(passes * .29) : compact ? Math.ceil(passes * .57) : passes;
      geometry.setDrawRange(0, tracks.length * drawPasses);
      uniforms.clock.value = time;
      uniforms.opening.value = opening;
      uniforms.morph.value = morph;
      uniforms.birth.value = birth;
      points.visible = birth >= .75;
      garland.visible = birth >= .75 && morph > .24 && opening < .48;
      uniforms.selected.value = opening > .015 ? selectedTier : hoveredTier;
      uniforms.energy.value = opening > .015 ? .45 + opening * .55 : hoveredTier >= 0 ? .68 : 0;
      if (morph > .015) cloud ??= makeCloud();
      if (cloud) {
        cloud.visible = morph > .015;
        cloud.geometry.setDrawRange(0, still ? (compact ? 2200 : 3450) : compact ? 4200 : cloudCount);
      }
    },
  };
}
