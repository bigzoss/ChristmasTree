import * as T from "three";
import { makeSleighFlight } from "./sleigh-flight";

const duration = 5.55;
const pointCount = 24000;

function starfield() {
  let seed = 278119;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const points = new Float32Array(pointCount * 3);
  const sparks = new Float32Array(pointCount * 4);
  for (let i = 0; i < pointCount; i++) {
    points.set([i % 20, ((i / 20 | 0) * .61803398875) % 1, random()], i * 3);
    sparks.set([random(), random(), random(), random()], i * 4);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.BufferAttribute(points, 3));
  geometry.setAttribute("spark", new T.BufferAttribute(sparks, 4));
  return geometry;
}

const vertex = `
  attribute vec4 spark;
  uniform float time, growth, scatter, fade, widthScale, pixels;
  uniform bool village;
  varying vec3 tint;
  varying float alpha, rays;
  const float tau = 6.2831853;
  void main() {
    float kind = position.x, u = position.y, k = position.z;
    float phase = tau * spark.w + time * (.7 + spark.y * 1.25);
    float twinkle = pow(.5 + .5 * sin(phase * 2.6), 5.);
    float h = kind < 11. ? 1. - pow(1. - u, .68) : u;
    float reach = pow(1. - h, .93);
    float radius = .055 + reach * 2.32;
    float angle = tau * spark.x + time * .15;
    float size = 1.65 + 2.6 * pow(spark.w, 4.);
    float light = .25 + .52 * spark.z;
    rays = 0.;
    if (kind < 11.) {
      radius *= .24 + .75 * sqrt(spark.y);
      light *= .37;
    } else if (kind < 18.) {
      // Two interleaved strands, with the wider halo following the bright wire.
      float ribbon = floor((kind - 11.) / 4.);
      angle = tau * (h * 7.2 + ribbon * .47) + time * .52;
      float jitter = kind == 11. || kind == 15. ? .035 : .23;
      radius += (spark.x - .5) * jitter;
      h += (spark.y - .5) * jitter * .19;
      float stream = pow(.5 + .5 * cos(angle * .56 - time * 2.5), 5.);
      light *= ribbon < .5 ? 1.65 : .66;
      light += stream * .51;
      size += stream * 1.9;
      rays = step(.985, k);
    } else {
      radius = sqrt(spark.y) * 2.60;
      h *= .048;
      light *= .40;
    }
    float seen = 1. - smoothstep(growth, growth + .18, h);
    float arrival = smoothstep(h - .15, h + .015, growth);
    angle -= (1. - arrival) * 2.18;
    vec3 tree = vec3(radius * cos(angle), -2.20 + 4.75 * h * (.74 + arrival * .26), radius * sin(angle));
    float latitude = 2. * spark.y - 1.;
    float cloudRadius = pow(k,.43) * sqrt(max(0., 1. - latitude * latitude));
    float rotation = tau * spark.x + time * (.08 + .10 * spark.z);
    vec3 cloud = vec3(4.68 * widthScale * cloudRadius * cos(rotation),
      2.62 * latitude + .11 * sin(phase), 2.58 * cloudRadius * sin(rotation));
    vec3 point = mix(tree, cloud, scatter * scatter * (3. - 2. * scatter));
    vec4 view = modelViewMatrix * vec4(point, 1.);
    gl_Position = projectionMatrix * view;
    float depth = clamp(11. / max(1., -view.z), .67, 1.38);
    gl_PointSize = clamp((size + rays * 10. * (.24 + twinkle)) * pixels * depth, 1., 28.);
    float brightness = smoothstep(.24,.98,spark.z + .20 * twinkle);
    tint = mix(vec3(.28,.24,.76), vec3(.94,.91,1.), brightness);
    if (village) {
      tint = kind >= 11. && kind < 15. ? vec3(1., .61, .18)
        : mix(vec3(.83,.04,.18), vec3(1.,.60,.73), brightness);
    }
    alpha = fade * mix(seen * light * (.48 + .67 * twinkle), .16 + .24 * spark.z, scatter);
  }
`;

const fragment = `
  varying vec3 tint;
  varying float alpha, rays;
  void main() {
    vec2 p = abs(gl_PointCoord * 2. - 1.);
    float radius = dot(p, p);
    if (radius > 1.) discard;
    float core = exp(-radius * (rays > .5 ? 25. : 8.));
    float halo = .25 * exp(-radius * 3.8);
    float cross = rays * .65 * exp(-min(p.x,p.y)*29.) * (1. - sqrt(radius));
    gl_FragColor = vec4(tint, min(1., alpha * (core + halo + cross)));
    #include <colorspace_fragment>
  }
`;

function greeting() {
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 160;
  const context = canvas.getContext("2d")!;
  context.font = 'italic 78px "Georgia", serif';
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.shadowColor = "#8277ff";
  context.shadowBlur = 20;
  context.fillStyle = "#f9efff";
  context.fillText("Merry Christmas", 384, 85);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  const sprite = new T.Sprite(new T.SpriteMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }));
  sprite.scale.set(2.68, .56, 1);
  sprite.position.set(0, -3.02, .67);
  return sprite;
}

function spiral() {
  const path = new T.CatmullRomCurve3(Array.from({ length: 300 }, (_, index) => {
    const height = index / 299;
    const angle = height * Math.PI * 14.4;
    const radius = .055 + 2.32 * (1 - height) ** .93;
    return new T.Vector3(radius * Math.cos(angle), -2.2 + 4.75 * height, radius * Math.sin(angle));
  }));
  const uniforms = { time: { value: 0 }, growth: { value: 0 }, fade: { value: 0 }, village: { value: false } };
  const mesh = new T.Mesh(new T.TubeGeometry(path, 630, .017, 5, false), new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false,
    vertexShader: `
      varying float along, height, face;
      void main() {
        vec3 direction = normalize(normalMatrix * normal);
        face = abs(direction.z);
        along = uv.x;
        height = (position.y + 2.2) / 4.75;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      varying float along, height, face;
      uniform float time, growth, fade;
      uniform bool village;
      void main() {
        float visible = 1. - smoothstep(growth - .045, growth, height);
        float pulse = pow(.5 + .5 * cos(along * 51. - time * 3.), 6.);
        float grains = .60 + .40 * sin(along * 2621. + .7 * sin(along * 197.));
        float light = fade * visible * (.37 + .42 * pulse) * (.48 + .52 * face) * grains;
        vec3 ribbon = village ? vec3(1.,.47,.12) : vec3(.48,.43,1.);
        gl_FragColor = vec4(mix(ribbon, vec3(1.,.94,1.), pulse), light);
        #include <colorspace_fragment>
      }
    `,
  }));
  return { mesh, uniforms };
}

export function makeStarfall(glow: T.Texture) {
  const group = new T.Group();
  const uniforms = {
    village: { value: false },
    time: { value: 0 }, growth: { value: 0 }, scatter: { value: 0 },
    fade: { value: 0 }, widthScale: { value: 1 }, pixels: { value: 1 },
  };
  const stars = new T.Points(starfield(), new T.ShaderMaterial({
    uniforms, vertexShader: vertex, fragmentShader: fragment, transparent: true,
    depthWrite: false, blending: T.AdditiveBlending, toneMapped: false,
  }));
  stars.frustumCulled = false;
  const star = new T.Sprite(new T.SpriteMaterial({
    map: glow, color: "#c8b4ff", transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false,
  }));
  star.position.y = 2.57;
  const mist = new T.Sprite(new T.SpriteMaterial({
    map: glow, color: "#555cff", transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false,
  }));
  mist.position.set(0, -.58, -.85);
  mist.scale.set(8.6, 7.4, 1);
  const text = greeting();
  const filament = spiral();
  const flight = makeSleighFlight(glow);
  group.add(mist, stars, filament.mesh, star, text, flight.group);

  let elapsed = duration;
  let dispersed = false;
  let scatter = 0;
  let ready = 1;
  const smooth = T.MathUtils.smoothstep;
  const launch = () => {
    elapsed = 0;
    dispersed = false;
    ready = 0;
    flight.reset();
  };

  return {
    group,
    launch,
    setVillage(enabled: boolean) {
      uniforms.village.value = filament.uniforms.village.value = enabled;
      star.material.color.set(enabled ? "#ffd475" : "#c8b4ff");
      mist.material.color.set(enabled ? "#c44778" : "#555cff");
    },
    scatter() {
      if (dispersed || elapsed < duration) return false;
      dispersed = true;
      ready = 0;
      return true;
    },
    gather() {
      if (!dispersed) return false;
      launch();
      return true;
    },
    steer: flight.steer,
    get photoVisibility() { return ready; },
    get isDispersed() { return dispersed; },
    get isFlying() { return elapsed < 3.34 && !dispersed; },
    update(clock: number, dt: number, reveal: number, still: boolean, camera: T.PerspectiveCamera, heightPx: number) {
      const visible = reveal > .001;
      group.visible = visible;
      if (!visible) return;
      elapsed = still ? duration : Math.min(duration, elapsed + dt);
      const cloud = dispersed ? 1 : 0;
      scatter = still ? cloud : T.MathUtils.damp(scatter, cloud, dispersed ? 3.7 : 4.9, dt);
      const grow = smooth(elapsed, 3.22, 5.15);
      ready = dispersed ? 0 : smooth(elapsed, 5.04, duration);
      const compact = camera.aspect < 1;
      const treeReveal = smooth(elapsed, 3.22, 3.60);
      uniforms.time.value = clock;
      uniforms.growth.value = grow * 1.13 - .13;
      uniforms.scatter.value = scatter;
      uniforms.fade.value = reveal * Math.max(treeReveal, scatter);
      uniforms.widthScale.value = Math.min(1, camera.aspect * 1.04);
      uniforms.pixels.value = Math.max(.56, heightPx / 580) * (compact ? 1.14 : 1);
      stars.geometry.setDrawRange(0, compact ? 16400 : pointCount);
      filament.uniforms.time.value = clock;
      filament.uniforms.growth.value = grow * 1.045;
      filament.uniforms.fade.value = reveal * treeReveal * (1 - scatter) ** 2;
      filament.mesh.visible = filament.uniforms.fade.value > .001;
      filament.mesh.rotation.y = -clock * .52;
      star.material.opacity = reveal * smooth(grow, .88, 1) * (1 - scatter);
      star.scale.setScalar(.88 + .085 * Math.sin(clock * 2.5));
      text.material.opacity = reveal * smooth(elapsed, 4.65, 5.42) * (1 - scatter);
      mist.material.opacity = reveal * (.34 + .18 * scatter);
      flight.update(elapsed, clock, dt, reveal, camera, heightPx);
    },
  };
}
