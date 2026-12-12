import * as T from "three";
import type { Theme } from "./themes";
import { photoParticles } from "./photo-particles";

// Coordinates are fractions of the half-height of the camera frustum.
const places = [
  [-.54, .38, .142], [.65, .17, .158], [-.77, -.24, .126], [.80, -.46, .132],
];

function ornament(glow: T.Texture) {
  const group = new T.Group();
  const uniforms = {
    picture: { value: null as T.Texture | null },
    crop: { value: new T.Vector2() },
    ice: { value: new T.Color() },
    focus: { value: 0 },
    fade: { value: 1 },
  };
  const lens = new T.Mesh(new T.SphereGeometry(1, 48, 32), new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: `
      varying vec3 surface;
      void main() {
        surface = normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform sampler2D picture;
      uniform vec2 crop;
      uniform vec3 ice;
      uniform float focus;
      uniform float fade;
      varying vec3 surface;
      void main() {
        vec3 n = normalize(surface);
        vec2 p = n.xy;
        float rim = pow(1.0 - max(n.z, 0.0), 2.1);
        vec2 uv = .5 + .5 * p * crop * (.82 + .18 * dot(p,p));
        vec3 photo = texture2D(picture, uv).rgb;
        vec3 col = photo * (.92 + .29 * focus) + ice * .024;
        col = mix(col, ice, .55 * rim);
        // Curved window reflection, inner caustic and a small specular glint.
        float windowLight = max(0., dot(n, normalize(vec3(-.43,.62,.66))));
        float bounce = max(0., dot(n, normalize(vec3(.37,-.83,.36))));
        float crescent = exp(-85. * abs(length(p + vec2(.08,-.09)) - .73));
        col += vec3(.83,.94,1.) * (pow(windowLight, 32.) * .38 + pow(windowLight, 320.) * 1.3);
        col += ice * (pow(bounce, 35.) * .62 + crescent * pow(windowLight, 4.) * .78);
        col += vec3(1.,.86,.62) * (smoothstep(.94,1.,length(p)) * .52 + .12 * focus);
        gl_FragColor = vec4(col, (.96 - rim * .10) * fade);
        #include <colorspace_fragment>
      }`,
  }));
  lens.renderOrder = 5;
  const metal = new T.MeshStandardMaterial({ color: "#ffd69c", metalness: .78, roughness: .27 });
  const cap = new T.Mesh(new T.CylinderGeometry(.15, .21, .14, 14), metal);
  cap.position.y = 1.02;
  const loop = new T.Mesh(new T.TorusGeometry(.11, .024, 8, 24), metal);
  loop.position.y = 1.17;
  const halo = new T.Sprite(new T.SpriteMaterial({
    map: glow, blending: T.AdditiveBlending, depthWrite: false, transparent: true,
  }));
  halo.scale.setScalar(4.6);
  halo.position.z = -.16;
  const dust = photoParticles("orb");
  const print = new T.Mesh(new T.PlaneGeometry(2.22, 2.22), new T.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, toneMapped: false,
    uniforms: { picture: uniforms.picture, crop: uniforms.crop, progress: { value: 0 }, opacity: { value: 0 } },
    vertexShader: `
      varying vec2 vUv;
      void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `
      uniform sampler2D picture;
      uniform vec2 crop;
      uniform float progress, opacity;
      varying vec2 vUv;
      void main(){
        vec2 p = (vUv-.5)*2.;
        float d = max(abs(p.x),abs(p.y));
        vec3 color = mix(vec3(.028,.032,.047),vec3(.23,.18,.12),.5+.5*p.y);
        if(d>.972 || (d>.884 && d<.902)) color = vec3(1.,.85,.60);
        if(d<.884){
          vec2 photoUv = .5 + .5*p/.884 * crop;
          color = texture2D(picture, photoUv).rgb * (1.22 - .22*progress);
        }
        gl_FragColor=vec4(color,opacity * (d<.884 ? .61 + .39*progress : 1.));
        #include <colorspace_fragment>
      }`,
  }));
  print.renderOrder = 5;
  print.visible = false;
  const hardware = new T.Group();
  hardware.add(cap, loop);
  group.add(lens, hardware, halo, dust.points, print);
  group.visible = false;
  return { group, lens, uniforms, halo, hardware, dust, print };
}

export function makeMemoryOrbs(glow: T.Texture) {
  const root = new T.Group();
  const orbs = places.map(() => ornament(glow));
  const targets: T.Mesh[] = orbs.map(({ lens }) => lens);
  orbs.forEach(({ group }) => root.add(group));
  let hovered = -1;
  let selected = -1;
  return {
    root,
    bind(slot: number, index: number, map: T.Texture | undefined, theme: Theme) {
      const orb = orbs[slot];
      if (!orb) return;
      orb.lens.userData.index = map ? index : -1;
      orb.print.userData.index = orb.lens.userData.index;
      orb.uniforms.picture.value = map ?? null;
      orb.dust.bind(map, theme.accent);
      if (!map) { orb.group.visible = false; return; }
      orb.uniforms.crop.value.copy(map.userData.squareCrop);
      orb.uniforms.ice.value.set(theme.accent);
      orb.halo.material.color.set(theme.accent);
    },
    pick(ray: T.Raycaster) {
      const hit = ray.intersectObjects(targets, false).find(({ object }) => object.parent?.visible);
      return hit?.object.userData.index ?? -1;
    },
    highlight(index: number) { hovered = index; },
    preview(index: number) { selected = index; },
    update(camera: T.PerspectiveCamera, time: number, birth: number, opening: number, still: boolean, morph = 0, heightPx = 1) {
      const distance = 8.2;
      const half = distance * Math.tan(T.MathUtils.degToRad(camera.fov * .5));
      root.quaternion.copy(camera.quaternion);
      root.position.set(0, 0, -distance).applyQuaternion(camera.quaternion).add(camera.position);
      root.scale.setScalar(half);
      const narrow = camera.aspect < 1.14;
      orbs.forEach(({ group, lens, uniforms, halo, hardware, dust, print }, i) => {
        targets[i] = morph > .5 ? print : lens;
        const shader = print.material.uniforms;
        const goal = selected >= 0 && selected === lens.userData.index && morph > .5 ? 1 : 0;
        const zoom = shader.progress.value = still ? goal : T.MathUtils.lerp(shader.progress.value, goal, .19);
        const arrival = T.MathUtils.smoothstep(birth, .69 + i * .046, .85 + i * .046);
        const scale = arrival * (1 - T.MathUtils.smoothstep(opening, 0, .32));
        group.visible = scale > .04 && !!uniforms.picture.value;
        if (!group.visible) return;
        const [x, y, size] = places[i];
        const radius = (narrow ? Math.min(.113, camera.aspect * .16) : size) * (1 - .28*morph);
        const phase = time * .71 + i * 2.41;
        const limit = camera.aspect - radius * 1.26 - .044;
        const offset = Math.sign(x) * Math.min(Math.abs(x), limit);
        const target = hovered === lens.userData.index ? 1 : 0;
        uniforms.focus.value = still ? target : T.MathUtils.lerp(uniforms.focus.value, target, .18);
        const focus = uniforms.focus.value;
        uniforms.fade.value = 1 - T.MathUtils.smoothstep(morph, .08, .76);
        // Raycasting still uses the whole lens even when only the points render.
        lens.visible = uniforms.fade.value > .001;
        hardware.visible = lens.visible;
        hardware.scale.setScalar(uniforms.fade.value);
        print.visible = morph > .005;
        print.renderOrder = zoom > .02 ? 12 : 5;
        shader.opacity.value = morph;
        dust.update(morph * (1 - zoom), time, focus, heightPx);
        group.scale.setScalar(radius * scale * (1 + (.16 + (narrow ? 0 : .12 * morph)) * focus));
        group.position.set(offset * (.5 + scale * .5) + .017 * Math.cos(phase),
          (narrow && i === 3 ? -.30 : y) + .029 * Math.sin(phase) + .51 * (1 - scale), .08 * Math.sin(phase));
        group.position.x *= 1 + morph * (narrow ? 0 : .055);
        group.position.y += morph * .025 * Math.sin(phase);
        group.position.x = T.MathUtils.lerp(group.position.x, narrow ? 0 : .09, zoom);
        group.position.y = T.MathUtils.lerp(group.position.y, 0, zoom);
        group.position.z += zoom * .5;
        group.scale.setScalar(T.MathUtils.lerp(group.scale.x, Math.min(.38, camera.aspect * .52), zoom));
        group.rotation.z = .072 * Math.sin(phase * .7) * (1 - zoom);
        halo.material.opacity = .43 + .24 * morph + .29 * focus;
      });
    },
  };
}
