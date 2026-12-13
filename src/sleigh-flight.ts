import * as T from "three";

type XY = readonly [number, number];

const deer: XY[][] = [
  [[-.58,.06],[-.45,.18],[-.17,.19],[.13,.13],[.24,.29],[.30,.53],[.46,.58],[.60,.49],[.54,.41],[.42,.42],[.37,.25],[.28,.03],[.08,-.08],[-.22,-.10],[-.49,-.06],[-.58,.06]],
  [[-.54,.10],[-.67,.22],[-.72,.20],[-.59,.04]],
  [[.39,.54],[.29,.66],[.23,.77],[.24,.90]],
  [[.29,.68],[.17,.72],[.15,.82]],
  [[.43,.56],[.47,.70],[.44,.83],[.49,.96]],
  [[.47,.73],[.59,.78],[.64,.88]],
  [[.26,.55],[.16,.58],[.13,.51],[.28,.48]],
  [[.23,.02],[.45,-.08],[.66,-.01],[.74,.07]],
  [[.11,-.06],[.29,-.19],[.52,-.20],[.63,-.14]],
  [[-.41,-.05],[-.32,-.22],[-.49,-.30],[-.63,-.29]],
  [[-.51,-.04],[-.63,-.17],[-.77,-.20],[-.84,-.17]],
  [[.20,.19],[.37,.15]],
  [[.47,.50],[.475,.50]],
];

const sled: XY[][] = [
  [[-2.18,.06],[-2.17,-.13],[-1.96,-.29],[-1.44,-.32],[-.95,-.26],[-.65,-.09],[-.57,.11],[-.62,.18],[-.75,.11],[-.81,-.03],[-1.04,-.09],[-1.48,-.08],[-1.72,.10],[-1.98,.14],[-2.18,.06]],
  [[-2.31,-.32],[-2.30,-.45],[-2.13,-.51],[-1.58,-.52],[-.94,-.48],[-.55,-.34],[-.39,-.18],[-.41,-.10],[-.53,-.12]],
  [[-2.21,-.41],[-2.10,-.44],[-1.49,-.45],[-.95,-.40],[-.60,-.30],[-.45,-.18]],
  [[-1.95,-.26],[-1.87,-.42]], [[-1.02,-.24],[-1.10,-.41]],
  [[-2.12,.12],[-2.21,.33],[-2.13,.51],[-1.93,.55],[-1.78,.47],[-1.68,.25],[-1.58,.13]],
  [[-1.60,.11],[-1.57,.40],[-1.47,.51],[-1.34,.50],[-1.24,.33],[-1.17,.19],[-.91,.22]],
  [[-1.46,.50],[-1.53,.65],[-1.47,.76],[-1.33,.75],[-1.25,.65],[-1.28,.54],[-1.41,.48]],
  [[-1.53,.66],[-1.60,.76],[-1.52,.87],[-1.38,.83],[-1.26,.71]],
  [[-1.00,.22],[-.42,.19],[.15,.25],[.67,.37],[1.27,.48],[2.12,.68]],
  [[-1.03,.18],[-.42,.09],[.15,.13],[.67,.29],[1.29,.39],[2.14,.60]],
];

const route = new T.CatmullRomCurve3([
  new T.Vector3(-.53,-.09,0), new T.Vector3(-.24,.15,0), new T.Vector3(.33,.40,0),
  new T.Vector3(.41,.29,0), new T.Vector3(.18,-.27,0), new T.Vector3(0,-.57,0),
]);
const landing = 3.34;
const flightStart = .66;

function sleighParticles() {
  const positions: number[] = [];
  const seeds: number[] = [];
  let seed = 13881;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const outline = (paths: XY[][], x: number, y: number, scale: number) => {
    for (const path of paths) {
      const curve = new T.CatmullRomCurve3(path.map(([px,py]) => new T.Vector3(px * scale + x, py * scale + y, 0)), false, "centripetal");
      const count = Math.max(3, Math.ceil(curve.getLength() * 130));
      for (const point of curve.getSpacedPoints(count)) {
        const dust = random();
        const jitter = dust < .69 ? .018 : .16;
        positions.push(point.x + (random() - .5) * jitter, point.y + (random() - .5) * jitter, (random() - .5) * .13);
        seeds.push(random(), random(), dust);
      }
    }
  };
  outline(sled, 0, 0, 1);
  outline(deer, .52, .15, .78);
  outline(deer, 1.71, .43, .84);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("spark", new T.Float32BufferAttribute(seeds, 3));
  return geometry;
}

const pointFragment = `
  varying float glow;
  varying float colorMix;
  void main() {
    vec2 p = (gl_PointCoord - .5) * 2.;
    float r = dot(p, p);
    if (r > 1.) discard;
    float light = exp(-r * 13.) + .27 * exp(-r * 3.8);
    vec3 color = mix(vec3(.30,.30,.9),vec3(1.,.91,1.),colorMix);
    gl_FragColor = vec4(color, min(1., light * glow));
    #include <colorspace_fragment>
  }
`;

export function makeSleighFlight(glowTexture: T.Texture) {
  const group = new T.Group();
  const shapeUniforms = { time: { value: 0 }, alpha: { value: 0 }, formed: { value: 0 }, pixels: { value: 1 } };
  const sleigh = new T.Points(sleighParticles(), new T.ShaderMaterial({
    uniforms: shapeUniforms, fragmentShader: pointFragment, transparent: true, depthWrite: false,
    blending: T.AdditiveBlending, toneMapped: false,
    vertexShader: `
      attribute vec3 spark;
      uniform float time, alpha, formed, pixels;
      varying float glow, colorMix;
      void main() {
        float phase = spark.y * 6.28318 + time * (2. + spark.x * 2.);
        float twinkle = .55 + .45 * pow(.5 + .5 * sin(phase), 5.);
        vec3 cloud = vec3(sin(phase + spark.x * 22.), cos(spark.x * 44.), sin(spark.y * 35.)) * (1.7 + spark.z);
        vec3 p = mix(cloud, position, formed);
        p.y += smoothstep(-.3, 1.3, p.x) * .014 * sin(p.x * 8. + time * 15.);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
        gl_PointSize = pixels * (2.25 + 5.0 * pow(spark.x, 12.));
        colorMix = .36 + .64 * spark.x;
        glow = alpha * twinkle * (spark.z < .69 ? 1.25 : .61);
      }
    `,
  }));
  const trailCount = 760;
  const trailGeometry = new T.BufferGeometry();
  const trailPositions = new T.BufferAttribute(new Float32Array(trailCount * 3), 3).setUsage(T.DynamicDrawUsage);
  const trailLights = new T.BufferAttribute(new Float32Array(trailCount * 2), 2).setUsage(T.DynamicDrawUsage);
  trailGeometry.setAttribute("position", trailPositions);
  trailGeometry.setAttribute("light", trailLights);
  const trailUniforms = { pixels: { value: 1 } };
  const trail = new T.Points(trailGeometry, new T.ShaderMaterial({
    uniforms: trailUniforms, fragmentShader: pointFragment, transparent: true, depthWrite: false,
    blending: T.AdditiveBlending, toneMapped: false,
    vertexShader: `
      attribute vec2 light;
      uniform float pixels;
      varying float glow, colorMix;
      void main() {
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        gl_PointSize = pixels * light.y;
        glow = light.x;
        colorMix = .72;
      }
    `,
  }));
  const flash = new T.Sprite(new T.SpriteMaterial({
    map: glowTexture, color: "#aaa4ff", transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false,
  }));
  sleigh.frustumCulled = trail.frustumCulled = false;
  sleigh.renderOrder = 5;
  group.add(trail, sleigh, flash);
  const point = new T.Vector3();
  const tangent = new T.Vector3();
  const steering = new T.Vector2();
  const target = new T.Vector2();
  const smooth = T.MathUtils.smoothstep;
  return {
    group,
    reset() { steering.set(0, 0); target.set(0, 0); },
    steer(palm?: { x: number; y: number }) {
      target.set(palm ? T.MathUtils.clamp((palm.x - .5) * 1.8, -.62, .62) : 0,
        palm ? T.MathUtils.clamp((.5 - palm.y) * 1.9, -.48, .48) : 0);
    },
    update(elapsed: number, clock: number, dt: number, fade: number, camera: T.PerspectiveCamera, heightPx: number) {
      group.visible = fade > .001 && elapsed < 4.48;
      if (!group.visible) return;
      const depth = camera.position.length();
      const halfHeight = depth * Math.tan(T.MathUtils.degToRad(camera.fov * .5));
      const halfWidth = halfHeight * camera.aspect;
      group.quaternion.copy(camera.quaternion);
      group.position.set(0, 0, -depth).applyQuaternion(camera.quaternion).add(camera.position);
      const pixels = heightPx / 520;
      shapeUniforms.time.value = clock;
      shapeUniforms.pixels.value = pixels;
      trailUniforms.pixels.value = pixels;
      shapeUniforms.formed.value = smooth(elapsed, .02, .96);
      shapeUniforms.alpha.value = fade * smooth(elapsed, 0, .46) * (1 - smooth(elapsed, 2.92, landing));
      sleigh.visible = shapeUniforms.alpha.value > .001;
      const steerWeight = smooth(elapsed, .56, 1.12) * (1 - smooth(elapsed, 2.57, 3.26));
      steering.x = T.MathUtils.damp(steering.x, target.x, 6.8, dt);
      steering.y = T.MathUtils.damp(steering.y, target.y, 6.8, dt);
      const progress = T.MathUtils.clamp((elapsed - flightStart) / (landing - flightStart), 0, 1);
      route.getPoint(progress, point);
      route.getTangent(progress, tangent);
      const scale = Math.min(.97, halfWidth * .30);
      sleigh.position.set(point.x * halfWidth + steering.x * steerWeight, point.y * halfHeight + steering.y * steerWeight, .02);
      sleigh.rotation.z = T.MathUtils.clamp(Math.atan2(tangent.y * halfHeight, tangent.x * halfWidth), -.58, .36);
      sleigh.scale.setScalar(scale);
      flash.position.set(0, -.57 * halfHeight, .14);
      const impact = Math.exp(-((elapsed - landing) ** 2) * 15);
      flash.material.opacity = fade * impact;
      flash.scale.setScalar(1.3 + 2.4 * smooth(elapsed, landing - .05, landing + .46));
      const trailFade = fade * smooth(elapsed, .65, 1.15) * (1 - smooth(elapsed, landing + .22, 4.46));
      trail.visible = trailFade > .001;
      if (!trail.visible) return;
      for (let i = 0; i < trailCount; i++) {
        const u = Math.floor(i / 5) / (trailCount / 5 - 1);
        const lane = i % 5 - 2;
        route.getPoint(Math.max(0, progress - u * .48), point);
        const jitter = Math.sin(i * 7.37) * u * .085;
        trailPositions.setXYZ(i, point.x * halfWidth - .50 * scale + steering.x * steerWeight * (1 - u),
          point.y * halfHeight - .32 * scale + lane * (.033 + u * .066) + jitter + steering.y * steerWeight * (1 - u), -.03);
        const spark = i % 29 === 0 ? 3.5 : 0;
        trailLights.setXY(i, trailFade * (1 - u) ** 1.2 * (lane === 0 ? 1.20 : .54), 3.15 + spark);
      }
      trailPositions.needsUpdate = trailLights.needsUpdate = true;
    },
  };
}
