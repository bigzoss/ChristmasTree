import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Each point keeps its own seed when the tree bursts and when it gathers again.
function starfield() {
  let state = 278119;
  const rand = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
  const data: number[] = [];
  const seeds: number[] = [];
  for (let i = 0; i < 20000; i++) {
    // Interleave layers so the mobile draw range still has a complete spiral.
    const kind = i % 10;
    const band = Math.floor(i / 10);
    const u = ((band * .61803398875) % 1);
    data.push(kind, u, rand());
    seeds.push(rand(), rand(), rand(), rand());
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(data, 3));
  g.setAttribute("seed", new T.Float32BufferAttribute(seeds, 4));
  return g;
}

const vertex = `
  attribute vec4 seed;
  uniform float time, spread, fade, density, widthScale, pixels;
  varying vec3 tint;
  varying float shine, flare;
  const float tau = 6.2831853;
  void main(){
    float kind = position.x, u = position.y, k = position.z;
    float phase = tau * seed.z + time * (.5 + seed.y);
    float pulse = pow(.5 + .5 * cos(phase * 2.3), 4.);
    float h = 1. - sqrt(1. - u);
    float theta = tau * seed.x + .12 * time;
    float r = (1. - h) * (1.56 + .41 * seed.y);
    float y = -2.12 + 4.65 * h;
    vec3 pt = vec3(cos(theta)*r, y, sin(theta)*r);
    float size;
    flare = 0.;
    if(kind < 7.) {
      // A rotating ellipsoid of snow with a bright, less dispersed inner core.
      float t = smoothstep(seed.w * .17, .66 + .34 * k, spread);
      float a = theta + t * (1.2 + seed.y) + time * (.05 + k * .12);
      float lat = 2. * fract(seed.z + seed.x * 13.12) - 1.;
      float radius = pow(seed.y, .65) * sqrt(max(0., 1. - lat * lat));
      float drift = 1. + .1 * sin(phase + k * 10.);
      vec3 snow = vec3(5.12 * widthScale * radius * cos(a), lat * 3.03 + .20, 2.82 * radius * sin(a));
      snow.y += .16 * sin(time + theta * 3.);
      pt = mix(pt, snow * drift, t);
      pt.xz *= 1. + .18 * sin(t * 3.14159);
      vec3 leaf = mix(vec3(.008,.15,.095), vec3(.05,.85,.43), seed.w);
      vec3 frost = mix(vec3(.18,.49,1.),vec3(.94,.98,1.),smoothstep(.05,.8,k));
      frost = mix(frost,vec3(1.,.51,.36),smoothstep(.86,.99,seed.w));
      tint = mix(leaf,frost,t);
      flare = step(.974,k);
      size = 2.75 + 5.2 * pow(seed.w,3.) + 2.5 * pulse + flare * 10.;
      shine = (.29 + .40 * k + pulse * .48) * mix(.69,1.,t);
    } else if (kind < 9.) {
      // Preserve the lit wire as the branches fly out of the cone.
      float turn = h * tau * 6.45 + time * .25 + (kind - 7.) * .24;
      float jitter = kind == 7. ? .018 : .22;
      r = (2.03 - 1.94*h) * (1. - spread * .16) + (seed.x - .5) * jitter;
      pt = vec3(cos(turn)*r, -2.08 + 4.71*h + (seed.y - .5)*jitter, sin(turn)*r);
      tint = mix(vec3(.52,.79,1.),vec3(1.,.83,.58),k);
      size = kind == 7. ? 4.6 : 2.8 + 5. * seed.w;
      flare = step(.97,seed.x);
      size += flare * 9.;
      shine = (kind == 7. ? .78 : .29) * (.65 + pulse * .65) + .48 * flare;
    } else {
      // Low, warm sparks define the tree's footprint without a solid plinth.
      float ring = pow(u,.68) * 2.42;
      pt = vec3(cos(theta)*ring, -2.42 + .15 * seed.w + .21 * pulse, sin(theta)*ring);
      tint = mix(vec3(1.,.49,.21),vec3(1.,.88,.65),seed.y);
      size = 3. + 6. * seed.w;
      shine = (.28 + .58 * pulse) * (1. - .62 * u);
    }
    vec4 view = modelViewMatrix * vec4(pt,1.);
    float depth = clamp(11. / max(1., -view.z),.65,1.6);
    gl_Position = projectionMatrix * view;
    gl_PointSize = clamp(size * pixels * depth, 1.2, 40.);
    shine *= fade * density * (.25 + .75 * smoothstep(.61,1.14,depth));
  }
`;

const fragment = `
  varying vec3 tint;
  varying float shine, flare;
  void main(){
    vec2 p = abs(gl_PointCoord * 2. - 1.);
    float d = length(p);
    if (d > 1.) discard;
    float glow = exp(-d*d*5.) * .36;
    float bead = 1. - smoothstep(.12,.41,d);
    float rays = exp(-min(p.x,p.y)*25.) * (1.-d) * flare;
    gl_FragColor = vec4(tint, min(1., shine*(glow + bead + rays)));
    #include <colorspace_fragment>
  }
`;

function parcels() {
  // Use a single instanced mesh for the boxes, ribbon bands and bows.
  const parts: T.BufferGeometry[] = [];
  function part(g: T.BufferGeometry, ribbon = true) {
    const mesh = g.index ? g.toNonIndexed() : g;
    const color = new Float32Array(mesh.attributes.position.count * 3);
    for (let i = 0; i < color.length; i += 3) color.set(ribbon ? [1,.79,.41] : [1,1,1],i);
    mesh.setAttribute("color",new T.BufferAttribute(color,3));
    parts.push(mesh);
  }
  part(new T.BoxGeometry(1,.85,.94), false);
  part(new T.BoxGeometry(1.08,.18,1.02).translate(0,.36,0),false);
  part(new T.BoxGeometry(.15,.90,1.04));
  part(new T.BoxGeometry(1.10,.91,.14));
  for (const sign of [-1,1]) {
    part(new T.TorusGeometry(.15,.036,5,12).scale(1.22,.57,1).rotateZ(sign*.52).translate(sign*.145,.55,0));
  }
  const geometry = mergeGeometries(parts);
  const gift = new T.InstancedMesh(geometry, new T.MeshStandardMaterial({
    vertexColors:true, metalness:.22, roughness:.42,
  }), 15);
  // Tint the wrapping while leaving the satin ribbon independent of box color.
  gift.material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace("#include <color_vertex>", `
      vColor = color.b < .5 ? color : instanceColor;
    `);
  };
  const palette = ["#e11a34","#087f8d","#c31326","#036b63","#c2233b"];
  for (let i=0;i<gift.count;i++) gift.setColorAt(i,new T.Color(palette[i%palette.length]));
  gift.frustumCulled = false;
  return gift;
}

export function makeStarfall(glow: T.Texture) {
  const group = new T.Group();
  const uniforms = {
    time:{value:0}, spread:{value:0}, fade:{value:0}, density:{value:1}, widthScale:{value:1}, pixels:{value:1},
  };
  const snow = new T.Points(starfield(),new T.ShaderMaterial({
    uniforms, vertexShader:vertex, fragmentShader:fragment, transparent:true, depthWrite:false,
    blending:T.AdditiveBlending, toneMapped:false,
  }));
  snow.frustumCulled = false;
  snow.renderOrder = 2;
  const shape = new T.Shape();
  for (let i=0;i<10;i++) {
    const angle = Math.PI/2 + i*Math.PI/5, r = i%2 ? .125 : .287;
    const x = r*Math.cos(angle), y = r*Math.sin(angle);
    if (!i) shape.moveTo(x,y); else shape.lineTo(x,y);
  }
  shape.closePath();
  const star = new T.Mesh(new T.ExtrudeGeometry(shape,{depth:.055, bevelThickness:.014, bevelSize:.018, bevelSegments:2}),
    new T.MeshBasicMaterial({color:"#fff1c2", toneMapped:false}));
  star.position.y = 2.81;
  const halo = new T.Sprite(new T.SpriteMaterial({map:glow, color:"#ff9f53", transparent:true, depthWrite:false, blending:T.AdditiveBlending}));
  halo.position.copy(star.position);
  const pool = new T.Mesh(new T.PlaneGeometry(7.9,6.4), new T.MeshBasicMaterial({
    map:glow, color:"#ffb578", transparent:true, depthWrite:false, blending:T.AdditiveBlending, toneMapped:false,
  }));
  pool.rotation.x = -Math.PI/2;
  pool.position.y = -2.36;
  const trunk = new T.Mesh(new T.CylinderGeometry(.036,.056,.97,10),new T.MeshBasicMaterial({color:"#3b2523"}));
  trunk.position.y = -1.91;
  const gifts = parcels();
  const baubles = new T.InstancedMesh(new T.SphereGeometry(1,18,12),
    new T.MeshStandardMaterial({metalness:.54, roughness:.18, envMapIntensity:1.55}), 19);
  baubles.frustumCulled = false;
  for (let i=0; i<baubles.count; i++) {
    baubles.setColorAt(i,new T.Color(["#ffd04b","#ef242f","#ffc84a","#39bcca"][i%4]));
  }
  const dummy = new T.Object3D();
  group.add(snow,star,halo,pool,trunk,gifts,baubles);
  return {
    group,
    update(time:number, fade:number, spread:number, camera:T.PerspectiveCamera, heightPx:number) {
      group.visible = fade > .001;
      if (!group.visible) return;
      const compact = camera.aspect < .95;
      const width = Math.min(1, camera.aspect * (compact ? .84 : .71));
      uniforms.time.value = time;
      uniforms.fade.value = fade;
      uniforms.spread.value = spread;
      uniforms.widthScale.value = width;
      uniforms.density.value = compact ? 1.32 : 1;
      uniforms.pixels.value = heightPx / 580 * (compact ? 1.14 : 1);
      snow.geometry.setDrawRange(0,compact ? 12500 : 20000);
      star.quaternion.copy(camera.quaternion);
      star.scale.setScalar(fade);
      halo.scale.setScalar((1.85 + .14*Math.sin(time*2.8))*fade);
      halo.material.opacity = fade;
      pool.material.opacity = fade * .91;
      trunk.scale.setScalar(fade);
      for(let i=0;i<gifts.count;i++) {
        const u = (i * .2837) % 1;
        const theta = i * 2.4 + .105 * time;
        const lift = T.MathUtils.smoothstep(spread, .14 * u, .74 + .26 * u);
        const a = theta + lift * (1.2 + u + .11 * time + .63*Math.sin(5.7*i));
        const r = 1.65 + i%3 * .31 + lift * (.65 + 1.64 * ((i*.417)%1));
        const size = (.23 + .17 * ((i*.35)%1)) * fade * (1 - .30 * lift);
        dummy.position.set(Math.cos(a)*r*T.MathUtils.lerp(1,width,lift),
          -2.34 + size*.5 + lift * (.22 + 4.91*u + .17*Math.cos(theta+time)), Math.sin(a)*r*.72);
        dummy.rotation.set(lift*(.3*Math.sin(a)+.15), a + i, lift * .56 * Math.cos(a + time*.27));
        dummy.scale.setScalar(size);
        dummy.updateMatrix();
        gifts.setMatrixAt(i,dummy.matrix);
      }
      gifts.instanceMatrix.needsUpdate = true;
      for (let i=0; i<baubles.count; i++) {
        const u = (i*.71639) % 1;
        const angle = i*2.4 + time*.13 + spread*(1.1 + Math.cos(i) + .09*time);
        const r = T.MathUtils.lerp(1.97 - 1.78*u, 1.8 + 2.48*((i*.337)%1), spread);
        dummy.position.set(Math.cos(angle)*r*T.MathUtils.lerp(1,width,spread),
          -1.95 + 4.28*u + .16*Math.sin(time*.84 + i), Math.sin(angle)*r*.8);
        dummy.scale.setScalar((.073+.062*((i*.437)%1))*fade);
        dummy.updateMatrix();
        baubles.setMatrixAt(i,dummy.matrix);
      }
      baubles.instanceMatrix.needsUpdate = true;
    },
  };
}
