import * as T from "three";
import type { Theme } from "./themes";

export function makeFoldSeam(glow: T.Texture) {
  const group = new T.Group();
  const count = 30;
  const ribbonPositions = new T.BufferAttribute(new Float32Array(18), 3).setUsage(T.DynamicDrawUsage);
  const grainPositions = new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage);
  const ribbon = new T.BufferGeometry().setAttribute("position", ribbonPositions);
  ribbon.setAttribute("uv", new T.Float32BufferAttribute([0, 0, 0, 1, .5, 0, .5, 1, 1, 0, 1, 1], 2));
  ribbon.setIndex([0, 2, 1, 1, 2, 3, 2, 4, 3, 3, 4, 5]);
  const warmth = { value: 0 };
  const stroke = new T.Mesh(ribbon, new T.ShaderMaterial({
    uniforms: { warmth }, transparent: true, depthWrite: false, side: T.DoubleSide,
    toneMapped: false,
    vertexShader: `
      varying vec2 ribbonUv;
      void main() {
        ribbonUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float warmth;
      varying vec2 ribbonUv;
      void main() {
        float distanceFromCenter = abs(ribbonUv.y - 0.5);
        float core = exp(-distanceFromCenter * 25.0);
        float glow = exp(-distanceFromCenter * 6.8) * (1.0 - smoothstep(0.30, 0.50, distanceFromCenter));
        float edges = smoothstep(0.0, 0.09, ribbonUv.x) * (1.0 - smoothstep(0.88, 1.0, ribbonUv.x));
        vec3 gold = mix(vec3(0.95, 0.24, 0.032), vec3(1.0, 0.65, 0.28), core);
        gl_FragColor = vec4(gold, warmth * edges * (0.38 * glow + core));
        #include <colorspace_fragment>
      }
    `,
  }));
  const grains = new T.Points(
    new T.BufferGeometry().setAttribute("position", grainPositions),
    new T.PointsMaterial({
      color: "#ffc47a", map: glow, size: .086, transparent: true,
      blending: T.AdditiveBlending, depthWrite: false, toneMapped: false,
    }),
  );
  stroke.frustumCulled = grains.frustumCulled = false;
  stroke.renderOrder = grains.renderOrder = 3;
  group.visible = false;
  group.add(stroke, grains);
  const point = new T.Vector3();
  const view = new T.Vector3();
  const side = new T.Vector3();

  function writeRibbonPair(index: number, center: T.Vector3, start: T.Vector3, end: T.Vector3, camera: T.PerspectiveCamera) {
    side.subVectors(end, start).cross(view.subVectors(camera.position, center)).normalize().multiplyScalar(.058);
    ribbonPositions.setXYZ(index * 2, center.x - side.x, center.y - side.y, center.z - side.z);
    ribbonPositions.setXYZ(index * 2 + 1, center.x + side.x, center.y + side.y, center.z + side.z);
  }
  return {
    group,
    update(a: T.Vector3, joint: T.Vector3, b: T.Vector3, camera: T.PerspectiveCamera, time: number, opening: number, strength: number) {
      group.visible = strength > .015;
      if (!group.visible) return;
      writeRibbonPair(0, a, a, joint, camera);
      writeRibbonPair(1, joint, a, b, camera);
      writeRibbonPair(2, b, joint, b, camera);
      ribbonPositions.needsUpdate = true;
      const split = a.distanceTo(joint) / Math.max(.001, a.distanceTo(joint) + joint.distanceTo(b));
      for (let i = 0; i < count; i++) {
        const progress = (i * .618 + time * (.28 + opening * .54)) % 1;
        if (progress < split) point.lerpVectors(a, joint, progress / split);
        else point.lerpVectors(joint, b, (progress - split) / (1 - split));
        const flutter = opening * .13 * Math.sin(i * 2.81 + time * 4.3);
        grainPositions.setXYZ(i, point.x + flutter * .32, point.y + flutter, point.z + Math.abs(flutter) * .35);
      }
      grainPositions.needsUpdate = true;
      warmth.value = strength;
      grains.material.opacity = strength * .89;
    },
  };
}

export function makeAtmosphere() {
  const uniforms = {
    magic: { value: 0 },
    primary: { value: new T.Color() },
    secondary: { value: new T.Color() },
    time: { value: 0 },
    opening: { value: 0 },
    style: { value: 0 },
  };
  const material = new T.ShaderMaterial({
    uniforms, depthTest: true, depthWrite: false, transparent: true, toneMapped: false,
    vertexShader: `
      varying vec2 panel;
      void main() {
        panel = uv;
        gl_Position = vec4(position.xy, 0.99999, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 primary;
      uniform vec3 secondary;
      uniform float time;
      uniform float opening;
      uniform float magic;
      uniform float style;
      varying vec2 panel;

      float curtain(vec2 uv, float lift, float pace) {
        float wave = 0.71 + lift + 0.145 * sin(uv.x * 4.7 - 0.82 + time * pace);
        wave += 0.034 * sin(uv.x * 12.0 + time * 0.29);
        float d = uv.y - wave;
        float seam = exp(-abs(d) * 56.0);
        float veil = exp(-abs(d - 0.014) * 13.0) * smoothstep(-0.065, 0.022, d);
        float folds = 0.57 + 0.43 * sin(uv.x * 70.0 + 5.0 * sin(uv.x * 11.0 + time * 0.22));
        return seam * 0.44 + veil * (0.30 + folds * 0.39);
      }

      void main() {
        vec2 uv = panel;
        float edge = smoothstep(0.02, 0.25, uv.x) * (1.0 - smoothstep(0.74, 1.06, uv.x));
        float halo = exp(-8.7 * length((uv - vec2(0.53 + opening * 0.11, 0.45)) * vec2(1.25, 0.79)));
        float mainLight = 0.0;
        float sideLight = 0.0;
        if (style < 0.5) {
          mainLight = curtain(uv, 0.0, 0.16);
          sideLight = curtain(uv, 0.082, 0.24) * 0.55;
        } else if (style < 1.5) {
          float ray = uv.y - 0.37 - uv.x * 0.55;
          mainLight = exp(-abs(ray) * 11.0) * (0.37 + 0.10 * sin(uv.x * 24.0 - time));
          sideLight = exp(-abs(ray + 0.18) * 7.0) * 0.17;
        } else if (style < 2.5) {
          mainLight = exp(-5.2 * length((uv - vec2(0.50, 0.62)) * vec2(1.5, 1.0))) * 0.42;
          sideLight = exp(-13.0 * abs(uv.y - 0.28)) * 0.20;
        } else {
          mainLight = curtain(vec2(1.04 - uv.x, uv.y), -0.13, -0.28) * 0.73;
          sideLight = curtain(uv, -0.14, 0.32) * 0.65;
        }
        float alpha = (mainLight + sideLight) * edge * (0.32 + opening * 0.10) + halo * 0.11;
        vec3 color = mix(secondary * 0.49, primary * 0.68, mainLight / max(0.12, mainLight + sideLight));
        if (magic > .001) {
          vec2 q = vec2(uv.x * 1.85, uv.y);
          float a = curtain(q, -.02, .18) + .74 * curtain(vec2(1.3-q.x, q.y),-.04,-.21);
          vec3 night = vec3(.0009,.0024,.011) + vec3(.002,.034,.14)*exp(-12.*abs(uv.y-.39));
          night += vec3(.009,.31,1.) * a*a * .57;
          for(int i=0;i<2;i++){
            float x = uv.x * (8. + float(i)*3.) + float(i)*.73;
            float id = floor(x);
            float tip = fract(sin(id * 48.34 + 8.) * 331.91);
            float ridge = .28 + tip*.4;
            float slope = max((ridge-fract(x))/ridge, (fract(x)-ridge)/(1.-ridge));
            float peak = .305 - .04*float(i) + (.08 + tip*.10) * (1.-slope);
            peak += .007*sin(x*11.) + .003*cos(x*23.) + .002*sin(x*43.);
            if (uv.y < peak && uv.y > .22) {
              float snow = smoothstep(peak-.07,peak,uv.y)*(.12 + tip*.58);
              float face = fract(x) < ridge + .9*(peak-uv.y) ? 1. : .41;
              night = vec3(.011,.062,.21) * face * (.28 + snow*2.6) * (.98 - .56*float(i));
              night *= .37+.63*smoothstep(.22,.33,uv.y);
            }
          }
          if (uv.y <= .22) night = vec3(.006,.037,.14) * exp(-13.*(.22-uv.y)) * (.73+.19*cos(uv.y*170.+uv.x*7.));
          color = mix(color,night,magic);
          alpha = mix(alpha,1.,magic*smoothstep(0.,.19,uv.x));
        }
        gl_FragColor = vec4(color, alpha);
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -30;

  return {
    mesh,
    setTheme(theme: Theme) {
      uniforms.primary.value.set(theme.accent);
      uniforms.secondary.value.set(theme.secondary);
      uniforms.style.value = ["prism", "film", "paper", "chrome"].indexOf(theme.id);
    },
    update(time: number, opening: number, magic = 0) {
      uniforms.magic.value = magic;
      uniforms.time.value = time;
      uniforms.opening.value = opening;
    },
  };
}

export function makeLightTrail() {
  const sections = 52;
  const positions = new Float32Array((sections + 1) * 6);
  const coords = [];
  const triangles = [];
  for (let i = 0; i <= sections; i++) {
    coords.push(i / sections, 0, i / sections, 1);
    if (i < sections) triangles.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.BufferAttribute(positions, 3).setUsage(T.DynamicDrawUsage));
  geometry.setAttribute("uv", new T.Float32BufferAttribute(coords, 2));
  geometry.setIndex(triangles);
  const uniforms = {
    head: { value: new T.Color() },
    tail: { value: new T.Color() },
    clock: { value: 0 },
    intensity: { value: 0 },
  };
  const mesh = new T.Mesh(geometry, new T.ShaderMaterial({
    uniforms, depthWrite: false, transparent: true, blending: T.AdditiveBlending, side: T.DoubleSide, toneMapped: false,
    vertexShader: `
      varying vec2 pathUv;
      void main() {
        pathUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 head;
      uniform vec3 tail;
      uniform float clock;
      uniform float intensity;
      varying vec2 pathUv;
      void main() {
        float d = abs(pathUv.y - 0.5);
        float light = exp(-38.0 * d) + 0.26 * exp(-8.0 * d);
        float pulse = 0.74 + 0.26 * sin(pathUv.x * 25.0 - clock * 4.0);
        float taper = smoothstep(0.0, 0.10, pathUv.x) * (1.0 - smoothstep(0.84, 1.0, pathUv.x));
        gl_FragColor = vec4(mix(head, tail, pathUv.x), light * pulse * taper * intensity);
        #include <colorspace_fragment>
      }
    `,
  }));
  mesh.frustumCulled = false;
  mesh.visible = false;
  const curve = new T.CubicBezierCurve3(new T.Vector3(), new T.Vector3(), new T.Vector3(), new T.Vector3());
  const position = new T.Vector3();
  const next = new T.Vector3();
  const side = new T.Vector3();
  const eye = new T.Vector3();

  return {
    mesh,
    curve,
    setTheme(theme: Theme) {
      uniforms.head.value.set(theme.accent);
      uniforms.tail.value.set(theme.secondary);
    },
    update(start: T.Vector3, end: T.Vector3, camera: T.PerspectiveCamera, opening: number, time: number, arc: number) {
      curve.v0.copy(start);
      curve.v1.copy(start).lerp(end, .29);
      curve.v1.y = Math.min(start.y, end.y) - 1.49 * arc;
      curve.v1.z += .83;
      curve.v2.copy(start).lerp(end, .72);
      curve.v2.y = end.y - .73 * arc;
      curve.v2.z += .61;
      curve.v3.copy(end);
      for (let i = 0; i <= sections; i++) {
        const u = i / sections;
        curve.getPoint(u, position);
        curve.getPoint(u + .005, next);
        eye.subVectors(camera.position, position);
        side.subVectors(next, position).cross(eye).normalize().multiplyScalar(.13 + .026 * Math.sin(u * Math.PI));
        const offset = i * 6;
        positions[offset] = position.x - side.x;
        positions[offset + 1] = position.y - side.y;
        positions[offset + 2] = position.z - side.z;
        positions[offset + 3] = position.x + side.x;
        positions[offset + 4] = position.y + side.y;
        positions[offset + 5] = position.z + side.z;
      }
      geometry.attributes.position.needsUpdate = true;
      uniforms.clock.value = time;
      uniforms.intensity.value = T.MathUtils.smoothstep(opening, .05, .62) * .95;
      mesh.visible = true;
    },
  };
}
