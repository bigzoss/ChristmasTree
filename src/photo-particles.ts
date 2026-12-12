import * as T from "three";

// All instances of a shape share the same sample coordinates. The GPU reads
// the current thumbnail at each point, including after a reorder or page turn.
function buildSamples(square: boolean) {
  const positions: number[] = [];
  const uv: number[] = [];
  const seeds: number[] = [];
  let seed = 42;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function add(x: number, y: number, kind: number) {
    positions.push(x * (square ? 1 : 1.015), y * (square ? 1 : .68), .06);
    uv.push(.5 + x * .5, .5 + y * .5);
    seeds.push(random(), random(), kind);
  }
  if (square) {
    for (let i = 0; i < 1764; i++) {
      add((i % 42 + .34 + .32 * random()) / 21 - 1, (Math.floor(i / 42) + .34 + .32 * random()) / 21 - 1, 0);
    }
  } else {
    for (let y = 0; y < 68; y++) for (let x = 0; x < 102; x++) {
      add((x + .35 + random() * .3) / 51 - 1, (y + .35 + random() * .3) / 34 - 1, 0);
    }
  }
  const count = square ? 300 : 510;
  for (let i = 0; i < count; i++) {
    const a = i / count * Math.PI * 2;
    const x = Math.cos(a), y = Math.sin(a);
    const rim = 1 / Math.max(Math.abs(x), Math.abs(y));
    const dust = i % 3 === 0;
    const r = rim * (dust ? 1.04 + random() ** 2 * .30 : 1.025 + random() * .035);
    add(x * r, y * r, dust ? 2 : 1);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geometry.setAttribute("seed", new T.Float32BufferAttribute(seeds, 3));
  return geometry;
}

const samples = { orb: buildSamples(true), card: buildSamples(false) };

export function photoParticles(shape: keyof typeof samples) {
  const uniforms = {
    picture: { value: null as T.Texture | null }, crop: { value: new T.Vector2(1, 1) },
    accent: { value: new T.Color() }, clock: { value: 0 }, amount: { value: 0 },
    focus: { value: 0 }, heightPx: { value: 1 },
    spacing: { value: shape === "orb" ? .043 : .020 },
  };
  const points = new T.Points(samples[shape], new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: `
      uniform sampler2D picture;
      uniform vec2 crop;
      uniform vec3 accent;
      uniform float clock, amount, focus, heightPx, spacing;
      attribute vec3 seed;
      varying vec3 hue;
      varying float alpha;
      void main() {
        float edge = step(.5, seed.z);
        float dust = step(1.5, seed.z);
        float phase = seed.x * 6.283 + clock * (.55 + seed.y);
        float wave = .5 + .5 * sin(phase * 2. + position.y * 3.);
        float t = smoothstep(.18 * seed.y, .69 + .3 * seed.x, amount);
        float burst = sin(3.14159 * t);
        vec3 p = position;
        vec3 drift = vec3(cos(phase), sin(phase), sin(phase * 1.3));
        p += drift * (.016 * spacing * 12. + dust * .06 + burst * (.08 + seed.y * .38)) * (1. - .8 * focus);
        p.xy *= 1. + burst * .18;
        vec4 view = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * view;
        float pixels = .5 * heightPx * projectionMatrix[1][1] * length(modelViewMatrix[0].xyz) / max(.1, -view.z);
        float size = (1.21 + .23 * wave + .20 * focus) * (1. - edge * .24 + .6 * step(.94,seed.y));
        gl_PointSize = clamp(pixels * spacing * size, 1.2, 16.);
        vec3 rgb = texture2D(picture, .5 + (uv - .5) * crop).rgb;
        float sparkle = pow(wave, 5.);
        vec3 glint = mix(accent, vec3(1., .68, .32), step(.77, seed.y));
        hue = mix(rgb * (1.88 + .58 * sparkle + .42 * focus) + accent * .012, glint * (1. + focus), edge);
        alpha = t * mix(1., (.46 + .54 * sparkle + focus * .38) * (1. - .48 * dust), edge);
      }`,
    fragmentShader: `
      varying vec3 hue;
      varying float alpha;
      void main() {
        float r = length(gl_PointCoord * 2. - 1.);
        if (r > 1.) discard;
        gl_FragColor = vec4(hue, alpha * (1. - smoothstep(.48, 1., r)));
        #include <colorspace_fragment>
      }`,
  }));
  points.visible = false;
  points.renderOrder = 6;
  return {
    points,
    bind(map: T.Texture | undefined, accent: string) {
      uniforms.picture.value = map ?? null;
      uniforms.accent.value.set(accent);
      if (shape === "orb" && map) uniforms.crop.value.copy(map.userData.squareCrop);
    },
    update(amount: number, clock: number, focus: number, heightPx: number) {
      points.visible = amount > .005 && !!uniforms.picture.value;
      uniforms.amount.value = amount;
      uniforms.clock.value = clock;
      uniforms.focus.value = focus;
      uniforms.heightPx.value = heightPx;
    },
  };
}
