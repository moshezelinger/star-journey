"use strict";
// Dust kicked up by the hero's feet: soft clouds on landing, on steps, and on the second jump.
// One draw call for every puff in the air: an instanced quad that faces the camera, with the motion,
// growth and fade computed in the shader from the puff's birth time (docs/performance-rules.md, 3.4).
// Each puff is a soft round blob with a ragged edge, drawn with normal blending (dust hides what is
// behind it, it does not glow), lit by the sun and the sky and faded by the haze. Off with ?fx=-dust.
const Dust = (() => {
  const CAP = 128;
  const COLORS = { grass: 0xb5a475, dirt: 0xc6a071, rock: 0xa39998, mud: 0x76605d, wood: 0xb89973, ash: 0x8f7270 };
  // how much a running step raises on each ground (a landing always raises some)
  const STEP = { dirt: 1, ash: 1, rock: 0.6, grass: 0.4, wood: 0.35, mud: 0.25 };
  let mesh = null, geo, A, serial = 0, time = 0, last = -9, sun = null, hemi = null;
  const ground = new THREE.Vector3(0, 1, 0), toSun = new THREE.Vector3();   // the up of the last puff
  const uniforms = { dustTime: { value: 0 }, dustLight: { value: new THREE.Color(1, 1, 1) } };

  const vertexShader = `
    uniform float dustTime;
    uniform vec3 dustLight;
    attribute vec3 origin, drift, rise, tint;
    attribute vec4 shape;          // birth, life, size, seed
    varying vec2 vUv;
    varying float vAlpha, vSeed;
    varying vec3 vColor;
    #include <fog_pars_vertex>
    void main() {
      float age = dustTime - shape.x, k = age / shape.y;
      if (k < 0.0 || k > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      // thrown outward fast, slowed by the air; drifts up and keeps swelling as it thins
      vec3 p = origin + drift * (1.0 - exp(-3.2 * age)) / 3.2 + rise * (1.0 - exp(-1.4 * age)) / 1.4;
      float grow = shape.z * (0.42 + 0.9 * (1.0 - (1.0 - k) * (1.0 - k)));
      float a = shape.w * 6.283 + age * (fract(shape.w * 7.3) - 0.5) * 1.4;
      vec2 c = vec2(cos(a), sin(a));
      vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
      mvPosition.xy += mat2(c.x, c.y, -c.y, c.x) * position.xy * grow;
      mvPosition.xyz += normalize(-mvPosition.xyz) * grow * 0.45;   // lean toward the eye: less cut by the ground
      gl_Position = projectionMatrix * mvPosition;
      vUv = position.xy * 2.0;
      vSeed = shape.w * 31.0;
      vAlpha = smoothstep(0.0, 0.07, k) * pow(1.0 - k, 1.5);
      vColor = tint * dustLight;
      #include <fog_vertex>
    }`;
  const fragmentShader = `
    uniform float dustTime;
    varying vec2 vUv;
    varying float vAlpha, vSeed;
    varying vec3 vColor;
    #include <fog_pars_fragment>
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    void main() {
      float r = length(vUv);
      if (r > 1.0) discard;
      vec2 q = vUv * 2.1 + vSeed;
      float n = noise(q) * 0.62 + noise(q * 2.3 + 4.1) * 0.38;      // lumpy cloud, not a disc
      float body = smoothstep(1.0, 0.18, r + (n - 0.5) * 0.7);
      float a = pow(body, 1.6) * vAlpha * 0.85;
      if (a < 0.004) discard;
      gl_FragColor = vec4(vColor * (0.86 + 0.28 * n + 0.12 * (1.0 - r)), a);
      #include <fog_fragment>
    }`;

  function init(scene, sunLight, hemiLight) {
    if (mesh || (typeof FX !== "undefined" && FX.dust === false)) return;
    sun = sunLight; hemi = hemiLight;
    geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0]), 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    A = {};
    for (const [name, size] of [["origin", 3], ["drift", 3], ["rise", 3], ["tint", 3], ["shape", 4]]) {
      const arr = new Float32Array(CAP * size);
      if (name === "shape") for (let i = 0; i < CAP; i++) { arr[i * 4] = -99; arr[i * 4 + 1] = 1; }
      A[name] = new THREE.InstancedBufferAttribute(arr, size).setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(name, A[name]);
    }
    geo.instanceCount = 0;
    const material = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
      vertexShader, fragmentShader, transparent: true, depthWrite: false, fog: true
    });
    Object.assign(material.uniforms, uniforms);
    mesh = new THREE.Mesh(geo, material);
    mesh.name = "Footstep dust";
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    mesh.visible = false;
    scene.add(mesh);
  }

  const n = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), v = new THREE.Vector3(), col = new THREE.Color();
  function basis(up) {
    n.copy(up).normalize();
    ground.copy(n);
    t1.set(Math.abs(n.y) < 0.9 ? 0 : 1, Math.abs(n.y) < 0.9 ? 1 : 0, 0).cross(n).normalize();
    t2.crossVectors(n, t1);
  }
  function emit(pos, dir, height, speed, riseSpeed, size, life, color) {
    const i = serial++ % CAP;
    A.origin.setXYZ(i, pos.x + n.x * height, pos.y + n.y * height, pos.z + n.z * height);
    A.drift.setXYZ(i, dir.x * speed, dir.y * speed, dir.z * speed);
    A.rise.setXYZ(i, n.x * riseSpeed, n.y * riseSpeed, n.z * riseSpeed);
    col.setHex(color).offsetHSL(0, (Math.random() - 0.5) * 0.05, (Math.random() - 0.4) * 0.08);
    A.tint.setXYZ(i, col.r, col.g, col.b);
    A.shape.setXYZW(i, time, life, size, Math.random());
    geo.instanceCount = Math.min(serial, CAP);
    for (const k in A) A[k].needsUpdate = true;
    last = Math.max(last, time + life);
    mesh.visible = true;
  }

  // a landing: a ring of clouds thrown out along the ground, more and wider for a harder fall
  function land(pos, up, surface, impact, mass) {
    if (!mesh || !FX.dust) return;
    basis(up);
    const color = COLORS[surface] || COLORS.rock, m = mass || 1;
    const k = Math.min(1, Math.max(0, (impact - 2.2) / 14));
    const count = Math.round(7 + 7 * k), turn = Math.random() * 6.283;
    for (let j = 0; j < count; j++) {
      const a = turn + j / count * 6.283 + (Math.random() - 0.5) * 0.5;
      v.copy(t1).multiplyScalar(Math.cos(a)).addScaledVector(t2, Math.sin(a));
      emit(pos, v, 0.18 * m, (1.6 + 2.4 * k) * (0.7 + Math.random() * 0.6) * m, 0.35 + Math.random() * 0.45,
        (0.55 + 0.35 * k) * (0.75 + Math.random() * 0.5) * m, 0.9 + 0.6 * k + Math.random() * 0.35, color);
    }
    for (let j = 0; j < 2; j++) {            // and a slower, taller cloud over the spot itself
      v.copy(t1).multiplyScalar(Math.random() - 0.5).addScaledVector(t2, Math.random() - 0.5);
      emit(pos, v, 0.25 * m, 0.5, 0.6 + 0.4 * k, (0.75 + 0.3 * k) * m, 1.1 + 0.5 * k, color);
    }
  }

  // one running step: a small puff kicked back from the foot that came down
  function step(pos, up, face, foot, surface, pace, mass) {
    if (!mesh || !FX.dust) return;
    const density = STEP[surface] ?? 0.5;
    if (Math.random() > density + 0.15) return;
    basis(up);
    const color = COLORS[surface] || COLORS.rock, m = mass || 1;
    t1.crossVectors(n, face).normalize();              // across the way the hero faces
    const at = v.copy(pos).addScaledVector(t1, foot * 0.23 * m);
    const p = new THREE.Vector3().copy(at);
    const count = density > 0.7 ? 3 : 2;
    for (let j = 0; j < count; j++) {
      const dir = new THREE.Vector3().copy(face).multiplyScalar(-(0.5 + Math.random() * 0.6))
        .addScaledVector(t1, (Math.random() - 0.5) * 1.2 + foot * 0.25).normalize();
      emit(p, dir, 0.1, (0.7 + 0.9 * pace) * (0.7 + Math.random() * 0.6), 0.25 + Math.random() * 0.3,
        (0.42 + 0.2 * pace) * (0.8 + Math.random() * 0.4) * m * (0.6 + 0.4 * density), 0.7 + Math.random() * 0.35, color);
    }
  }

  // A contact cloud: start exactly at the struck point, puffs spread along
  // the punch direction and dissipate without square particles or extra draws.
  function impact(pos, up, dir, strength = 1, color = 0xefeadf) {
    if (!mesh || !FX.dust) return;
    basis(up);
    const forward = new THREE.Vector3().copy(dir).addScaledVector(n, -dir.dot(n)).normalize();
    const side = new THREE.Vector3().crossVectors(n, forward);
    const count = strength > 1 ? 13 : 8;
    for (let i = 0; i < count; i++) {
      const a = i / count * 6.283;
      v.copy(forward).multiplyScalar(0.28 + Math.cos(a)).addScaledVector(side, Math.sin(a)).normalize();
      emit(pos, v, Math.random() * 0.14, (2.1 + Math.random() * 2.2) * strength,
        0.45 + Math.random() * 1.25, (0.57 + Math.random() * 0.57) * strength,
        0.55 + Math.random() * 0.32, color);
    }
  }

  // Loose dust in the air: a few soft clouds from a point, each its own way, slowly (a rock that lands,
  // a roof that creaks). n: how much of it (as many as the square sparks it replaces), speed: how fast
  function puff(pos, up, count, speed = 1.6, color = 0xa89a88) {
    if (!mesh || !FX.dust) return;
    basis(up);
    const m = Math.min(9, Math.max(2, Math.round(count * 0.45))), turn = Math.random() * 6.283;
    for (let i = 0; i < m; i++) {
      const a = turn + (i + Math.random() * 0.6) / m * 6.283;
      v.copy(t1).multiplyScalar(Math.cos(a)).addScaledVector(t2, Math.sin(a));
      emit(pos, v, Math.random() * 0.15, speed * (0.35 + Math.random() * 0.45), 0.2 + Math.random() * 0.45,
        0.42 + 0.05 * speed + Math.random() * 0.3, 0.8 + Math.random() * 0.5, color);
    }
  }

  // A sudden stop throws a wider cloud in the direction of travel.
  function stop(pos, up, face, surface) {
    if (!mesh || !FX.dust) return;
    basis(up);
    t1.crossVectors(n, face).normalize();
    const color = COLORS[surface] || COLORS.rock;
    for (let i = 0; i < 14; i++) {
      v.copy(face).addScaledVector(t1, (Math.random() - 0.5) * 1.5).normalize();
      emit(pos, v, 0.14, 1.6 + Math.random() * 2.2, 0.35 + Math.random() * 0.55,
        0.5 + Math.random() * 0.45, 0.8 + Math.random() * 0.55, color);
    }
  }

  // White dust expands from the airborne launch point and drifts down, away from the hero.
  // Shares the landing/footstep batch and the existing dust switch.
  function airJump(pos, up) {
    if (!mesh || !FX.dust) return;
    basis(up);
    const count = 9, turn = Math.random() * Math.PI * 2;
    for (let i = 0; i < count; i++) {
      const a = turn + (i + Math.random() * 0.35) / count * Math.PI * 2;
      v.copy(t1).multiplyScalar(Math.cos(a)).addScaledVector(t2, Math.sin(a));
      emit(pos, v, 0.18, 1.3 + Math.random() * 1.8, -0.8 - Math.random() * 0.65,
        0.85 + Math.random() * 0.45, 0.42 + Math.random() * 0.22, 0xffffff);
    }
  }

  function update(dt) {
    if (!mesh) return;
    uniforms.dustTime.value = time += dt;
    mesh.visible = time < last;
    if (!mesh.visible) return;
    // lit like the ground it came from: direct sun plus the sky
    const L = uniforms.dustLight.value;
    L.copy(hemi.color).multiplyScalar(hemi.intensity * 0.7).add(col.copy(hemi.groundColor).multiplyScalar(hemi.intensity * 0.2));
    const facing = Math.max(0, toSun.copy(sun.position).sub(sun.target.position).normalize().dot(ground));
    L.add(col.copy(sun.color).multiplyScalar(sun.intensity * 0.85 * (0.3 + 0.7 * Math.sqrt(facing))));   // a low sun lights it less
    const peak = Math.max(L.r, L.g, L.b);    // dust in the air catches light: a touch paler than the ground
    if (peak > 1.3) L.multiplyScalar(1.3 / peak);
  }
  function clear() {
    if (!mesh) return;
    serial = 0; geo.instanceCount = 0; last = -9; mesh.visible = false;
  }
  return { init, land, step, stop, airJump, impact, puff, update, clear, get visible() { return !!mesh?.visible; }, get count() { return geo ? geo.instanceCount : 0; } };
})();
