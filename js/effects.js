"use strict";

/* ============================================================
   Visual effects that make the world answer the hero (issue #34, second round).
   Each effect is one mesh with a fixed pool, so it costs one draw call at most,
   and nothing is allocated while playing. Where there are many pieces the motion
   is computed in the shader from a birth time (docs/performance-rules.md).

     ripples    rings that spread in the mud and water of star 3
     embers     sparks rising from the lava of star 4 (shader only, no CPU per frame)
     debris     chunks that fly, fall and bounce when a cage, a rock or a crate breaks
     streaks    lines of wind over star 1, as strong as the wind
     fireflies  little lights over the swamp of star 3 at night
     trail      a ribbon behind the hero while he dashes (star 4)
     impact     the hero's blows (issue #62): a star flash and a shock ring where a punch lands,
                an arc ahead of the fist on every swing, speed lines when a power punch lets go

   Each one has an FX switch: index.html?fx=-streaks,-embers ... (js/tuning.js).
   ============================================================ */
const GameFx = (() => {
  const V3 = THREE.Vector3;
  let scene = null, camera = null, renderer = null, time = 0;
  const on = (k) => !(typeof FX !== "undefined" && FX[k] === false);
  const uTime = { value: 0 }, uPx = { value: 400 }, uLight = { value: 1 }, uNight = { value: 0 };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const spawned = { ripples: 0, debris: 0, streaks: 0, flash: 0, ring: 0, swoosh: 0, lines: 0 };   // for tools/fx-check.js

  // world units to pixels for points: half the drawing height over tan(fov / 2)
  const _size = new THREE.Vector2();
  function pixelScale() {
    if (!renderer || !camera) return 400;
    const h = renderer.getDrawingBufferSize(_size).y;
    return h * 0.5 / Math.tan(camera.fov * Math.PI / 360);
  }

  const _c = new THREE.Color(), _t = new V3(), _s = new V3(), _v = new V3();

  // ---------- ripples: rings that spread on mud and water ----------
  const RING_VS = `
    attribute vec3 aRing;                 // birth, life, radius
    uniform float uTime;
    varying float vA; varying vec2 vUv;
    void main() {
      float age = uTime - aRing.x, k = age / aRing.y;
      vA = (k < 0.0 || k > 1.0) ? 0.0 : (1.0 - k) * smoothstep(0.0, 0.06, k);
      vec3 p = position * mix(0.12, 1.0, sqrt(clamp(k, 0.0, 1.0))) * aRing.z;
      gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
      vUv = uv;
    }`;
  const RING_FS = `
    uniform float uLight;
    varying float vA; varying vec2 vUv;
    void main() {
      if (vA < 0.01) discard;
      gl_FragColor = vec4(vec3(0.85, 0.9, 1.0) * uLight, vA * 0.42);
    }`;
  const rip = { n: 32, head: 0, mesh: null, last: -9 };
  function buildRipples() {
    const geo = new THREE.RingGeometry(0.86, 1, 36, 1); geo.rotateX(-Math.PI / 2);
    geo.setAttribute("aRing", new THREE.InstancedBufferAttribute(new Float32Array(rip.n * 3).fill(-99), 3).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.ShaderMaterial({ vertexShader: RING_VS, fragmentShader: RING_FS, uniforms: { uTime, uLight }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    rip.mesh = new THREE.InstancedMesh(geo, m, rip.n); rip.mesh.frustumCulled = false; rip.mesh.name = "fx ripples"; rip.mesh.visible = false;
    rip.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(rip.mesh);
  }
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _one = new V3(1, 1, 1), _y = new V3(0, 1, 0);
  // rings at pos: n of them, one after another, up to radius r
  function ripple(pos, up, r, n) {
    if (!rip.mesh || !on("ripples")) return 0;
    const A = rip.mesh.geometry.attributes.aRing;
    _q.setFromUnitVectors(_y, up);
    for (let i = 0; i < (n || 1); i++) {
      const j = rip.head; rip.head = (rip.head + 1) % rip.n;
      _m.compose(_t.copy(pos).addScaledVector(up, 0.14), _q, _one);
      rip.mesh.setMatrixAt(j, _m);
      A.setXYZ(j, time + i * 0.16, 0.9 + 0.35 * i, r * (1 - 0.22 * i));
    }
    rip.mesh.instanceMatrix.needsUpdate = A.needsUpdate = true;
    rip.mesh.visible = true; rip.last = time + 0.2 * (n || 1); spawned.ripples += n || 1;
    return n || 1;
  }

  // ---------- embers over the lava: everything in the shader ----------
  const EMBER_VS = `
    attribute vec3 aUp; attribute vec4 aE;          // phase, speed, height, size
    uniform float uTime, uPx;
    varying float vK;
    void main() {
      float k = fract(uTime * aE.y + aE.x);
      vec3 side = normalize(cross(aUp, vec3(0.31, 0.95, 0.0)));
      vec3 p = position + aUp * (k * aE.z) + side * sin(uTime * 1.7 + aE.x * 40.0) * 0.6 * k;
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = min(48.0, aE.w * (1.0 - 0.6 * k) * uPx / -mv.z);
      vK = k;
    }`;
  const EMBER_FS = `
    varying float vK;
    void main() {
      float d = length(gl_PointCoord - 0.5);
      float a = smoothstep(0.5, 0.0, d) * (1.0 - vK) * smoothstep(0.0, 0.1, vK);
      if (a < 0.02) discard;
      vec3 c = mix(vec3(1.0, 0.85, 0.35), vec3(0.9, 0.18, 0.02), vK);
      gl_FragColor = vec4(c * a, a);
    }`;
  const lava = { embers: null, planet: null };
  function buildLava(planet, L) {
    if (lava.planet === planet) return;
    lava.planet = planet;
    // they live in the star's detail group (drawn only near the star), in its own frame
    const parent = planet.detail || scene; parent.updateMatrixWorld(true);
    const W = (s, l, h) => parent.worldToLocal(L.debug.worldPos(s, l, h)), LA = L.layout, center = parent.worldToLocal(planet.center.clone());
    // embers: over the lake, the channel and the chasm, not on the bridges
    if (on("embers")) {
      const spots = [];
      const add = (s, l, h) => spots.push(W(s, l, h));
      for (let i = 0; i < 170; i++) {
        const s = rnd(LA.lake.s0 + 1, LA.lake.s1 - 1), l = i < 110 ? rnd(-15, 15) : rnd(-26, 26);   // most near the bridges
        if (LA.bridges.some(b => Math.abs(l - b.l) < LA.bridgeHalf + 0.6)) { i--; continue; }
        add(s, l, -0.6);
      }
      for (let i = 0; i < 22; i++) add(rnd(LA.channel.s0 + 1, LA.channel.s1 - 1), rnd(LA.channel.l0 + 0.4, LA.channel.l1 - 0.4), -0.6);
      for (let i = 0; i < 40; i++) add(rnd(LA.chasm.s0 + 0.6, LA.chasm.s1 - 0.6), rnd(-24, 24), -2.9);
      const n = spots.length, pos = new Float32Array(n * 3), upA = new Float32Array(n * 3), e = new Float32Array(n * 4);
      spots.forEach((p, i) => {
        pos.set([p.x, p.y, p.z], i * 3);
        _v.copy(p).sub(center).normalize(); upA.set([_v.x, _v.y, _v.z], i * 3);
        e.set([Math.random(), rnd(0.12, 0.3), rnd(3.5, 8), rnd(0.26, 0.46)], i * 4);
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("aUp", new THREE.BufferAttribute(upA, 3)); g.setAttribute("aE", new THREE.BufferAttribute(e, 4));
      lava.embers = new THREE.Points(g, new THREE.ShaderMaterial({ vertexShader: EMBER_VS, fragmentShader: EMBER_FS, uniforms: { uTime, uPx }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      lava.embers.frustumCulled = false; lava.embers.name = "fx embers"; parent.add(lava.embers);
    }
  }

  // ---------- debris: chunks with gravity, bounce and spin (CPU, a few dozen at most) ----------
  const deb = { n: 64, mesh: null, list: [], planet: null, level: null };
  function buildDebris() {
    const geo = new THREE.IcosahedronGeometry(0.2, 0);
    const m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, flatShading: true });
    deb.mesh = new THREE.InstancedMesh(geo, m, deb.n); deb.mesh.name = "fx debris";
    // the colour buffer made by hand: three r128 sizes it from .count when setColorAt first runs
    deb.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(deb.n * 3).fill(1), 3);
    deb.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); deb.mesh.frustumCulled = false; deb.mesh.count = 0; deb.mesh.visible = false;
    for (let i = 0; i < deb.n; i++) deb.list.push({ alive: false, p: new V3(), v: new V3(), axis: new V3(1, 0, 0), ang: 0, spin: 0, life: 0, max: 1, size: 1 });
    scene.add(deb.mesh);
  }
  let debHead = 0;
  // n chunks from pos, thrown outward at `speed`, in colour; size about 1 (a fist-sized stone)
  function debris(pos, color, n, speed, size) {
    if (!deb.mesh || !on("debris") || !deb.planet) return 0;
    const up = _v.copy(pos).sub(deb.planet.center).normalize().clone();
    for (let i = 0; i < n; i++) {
      const d = deb.list[debHead]; deb.mesh.setColorAt(debHead, _c.setHex(color).multiplyScalar(rnd(0.75, 1.15))); debHead = (debHead + 1) % deb.n;
      d.alive = true; d.p.copy(pos);
      _t.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize();
      d.v.copy(_t).multiplyScalar(rnd(0.5, 1) * (speed || 6)).addScaledVector(up, rnd(0.4, 1) * (speed || 6) * 0.8);
      d.axis.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize(); d.ang = rnd(0, 6); d.spin = rnd(-12, 12);
      d.life = 0; d.max = rnd(1.6, 2.6); d.size = (size || 1) * rnd(0.55, 1.35); d.rest = false;
    }
    deb.mesh.instanceColor.needsUpdate = true; deb.mesh.visible = true; deb.mesh.count = deb.n; spawned.debris += n;
    return n;
  }
  function updateDebris(dt) {
    if (!deb.mesh || !deb.mesh.visible) return;
    const planet = deb.planet, L = deb.level, g = planet ? planet.gravity : 24;
    let any = false;
    for (let i = 0; i < deb.n; i++) {
      const d = deb.list[i];
      if (!d.alive) { _m.makeScale(0, 0, 0); deb.mesh.setMatrixAt(i, _m); continue; }
      d.life += dt;
      if (d.life > d.max) { d.alive = false; _m.makeScale(0, 0, 0); deb.mesh.setMatrixAt(i, _m); continue; }
      any = true;
      const up = _s.copy(d.p).sub(planet.center).normalize();
      if (!d.rest) {
        d.v.addScaledVector(up, -g * dt);
        d.p.addScaledVector(d.v, dt);
        // the ground under it (the level's own terrain and solids)
        const h = d.p.distanceTo(planet.center);
        const q = L && L.query ? L.query(d.p, h - planet.radius + 0.5) : { radius: planet.radius };
        const floor = Number.isFinite(q.radius) ? q.radius + 0.12 * d.size : -Infinity;
        if (h < floor) {
          d.p.copy(planet.center).addScaledVector(up, floor);
          const vn = d.v.dot(up);
          d.v.addScaledVector(up, -vn * 1.38).multiplyScalar(0.62);          // bounce, losing most of it
          d.spin *= 0.6;
          if (Math.abs(vn) < 1.6) { d.rest = true; d.v.set(0, 0, 0); }
        }
        d.ang += d.spin * dt;
      }
      const shrink = Math.min(1, (d.max - d.life) / 0.45);
      _q.setFromAxisAngle(d.axis, d.ang);
      _m.compose(d.p, _q, _t.set(1, 1, 1).multiplyScalar(d.size * shrink));
      deb.mesh.setMatrixAt(i, _m);
    }
    deb.mesh.instanceMatrix.needsUpdate = true;
    if (!any) { deb.mesh.visible = false; deb.mesh.count = 0; }
  }

  // ---------- wind streaks: thin lines facing the camera, moving with the wind ----------
  const STREAK_VS = `
    attribute vec3 aC; attribute vec3 aD; attribute vec4 aS;      // centre, wind direction, (birth, life, speed, length)
    uniform float uTime;
    varying float vA; varying float vX;
    void main() {
      float age = uTime - aS.x, k = age / aS.y;
      vA = (k < 0.0 || k > 1.0) ? 0.0 : sin(3.14159 * k);
      vec3 c = aC + aD * age * aS.z;
      vec3 side = normalize(cross(aD, normalize(cameraPosition - c)));
      vec3 p = c + aD * position.x * aS.w + side * position.y * 0.075;
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      vX = position.x + 0.5;
    }`;
  const STREAK_FS = `
    uniform float uLight;
    varying float vA; varying float vX;
    void main() {
      float a = vA * smoothstep(0.0, 0.35, vX) * smoothstep(1.0, 0.6, vX) * 0.7;
      if (a < 0.01) discard;
      gl_FragColor = vec4(vec3(1.0) * uLight, a);
    }`;
  const str = { n: 40, head: 0, mesh: null, acc: 0, last: -9 };
  function buildStreaks() {
    const base = new THREE.PlaneGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index; g.setAttribute("position", base.attributes.position);
    g.setAttribute("aC", new THREE.InstancedBufferAttribute(new Float32Array(str.n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aD", new THREE.InstancedBufferAttribute(new Float32Array(str.n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aS", new THREE.InstancedBufferAttribute(new Float32Array(str.n * 4).fill(-99), 4).setUsage(THREE.DynamicDrawUsage));
    g.instanceCount = str.n;
    str.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: STREAK_VS, fragmentShader: STREAK_FS, uniforms: { uTime, uLight }, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    str.mesh.frustumCulled = false; str.mesh.name = "fx streaks"; str.mesh.visible = false;
    scene.add(str.mesh);
  }
  // called each frame with the wind's push on the hero (zero outside the windy stretch)
  function wind(pos, up, drift, dt) {
    if (theme !== "wind" || !str.mesh || !on("streaks")) return;
    const k = drift.length();
    if (k < 0.05) return;
    str.acc += dt * 14 * Math.min(1.6, k);
    const dir = _v.copy(drift).normalize();
    const g = str.mesh.geometry, C = g.attributes.aC, D = g.attributes.aD, Sx = g.attributes.aS;
    while (str.acc > 1) {
      str.acc -= 1;
      const j = str.head; str.head = (str.head + 1) % str.n;
      _t.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).addScaledVector(up, -_t.dot(up)).normalize().multiplyScalar(rnd(1.5, 11));
      _t.add(pos).addScaledVector(up, rnd(0.4, 4.5)).addScaledVector(dir, -rnd(3, 7));
      C.setXYZ(j, _t.x, _t.y, _t.z); D.setXYZ(j, dir.x, dir.y, dir.z);
      Sx.setXYZW(j, time, rnd(0.7, 1.2), rnd(9, 15) * Math.min(1.5, k), rnd(2, 4.2)); spawned.streaks++;
    }
    C.needsUpdate = D.needsUpdate = Sx.needsUpdate = true;
    str.mesh.visible = true; str.last = time;
  }

  // ---------- fireflies over the swamp at night ----------
  const FLY_VS = `
    attribute vec4 aF;                        // phase, speed, wander, size
    uniform float uTime, uPx, uNight;
    varying float vA;
    void main() {
      float t = uTime * aF.y + aF.x * 20.0;
      vec3 p = position + vec3(sin(t * 0.7) + sin(t * 1.3 + 1.0) * 0.4, sin(t * 0.9 + 2.0) * 0.5, cos(t * 0.6) + cos(t * 1.7) * 0.3) * aF.z;
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      float blink = smoothstep(-0.3, 1.0, sin(uTime * (1.2 + aF.y) + aF.x * 30.0));
      vA = blink * uNight;
      gl_PointSize = min(56.0, aF.w * uPx / -mv.z) * (0.6 + 0.4 * blink);
    }`;
  const FLY_FS = `
    varying float vA;
    void main() {
      float d = length(gl_PointCoord - 0.5);
      float a = (smoothstep(0.5, 0.0, d) * 0.75 + smoothstep(0.16, 0.0, d)) * vA;
      if (a < 0.02) discard;
      gl_FragColor = vec4(vec3(0.85, 1.0, 0.45) * a, a);
    }`;
  const fly = { pts: null, planet: null };
  function buildFireflies(planet, L) {
    if (fly.planet === planet || !on("fireflies")) return;
    fly.planet = planet;
    const parent = planet.detail || scene; parent.updateMatrixWorld(true);
    const W = (s, l, h) => parent.worldToLocal(L.debug.worldPos(s, l, h)), terrainH = L.debug.terrainH, n = 220, pos = new Float32Array(n * 3), f = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const s = rnd(-4, 182), l = i < 160 ? rnd(-12, 12) : rnd(-22, 22), p = W(s, l, Math.max(0, terrainH(s, l)) + rnd(0.5, 3));   // most along the trail
      pos.set([p.x, p.y, p.z], i * 3); f.set([Math.random(), rnd(0.5, 1.1), rnd(0.5, 1.3), rnd(0.5, 0.8)], i * 4);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("aF", new THREE.BufferAttribute(f, 4));
    fly.pts = new THREE.Points(g, new THREE.ShaderMaterial({ vertexShader: FLY_VS, fragmentShader: FLY_FS, uniforms: { uTime, uPx, uNight }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    fly.pts.frustumCulled = false; fly.pts.name = "fx fireflies"; fly.pts.visible = false;
    parent.add(fly.pts);
  }

  // ---------- the dash ribbon ----------
  const TRAIL_FS = `
    varying vec2 vUv;
    uniform float uFade;
    void main() {
      float a = vUv.x * (1.0 - pow(abs(vUv.y - 0.5) * 2.0, 2.0)) * uFade * 0.9;
      if (a < 0.01) discard;
      vec3 c = mix(vec3(1.0, 0.3, 0.04), vec3(1.0, 0.92, 0.55), vUv.x * vUv.x);
      gl_FragColor = vec4(c, a);
    }`;
  const trl = { n: 20, mesh: null, pts: [], fade: { value: 0 }, active: 0 };
  function buildTrail() {
    const n = trl.n, g = new THREE.BufferGeometry(), uv = [], idx = [];
    for (let i = 0; i < n; i++) { uv.push(i / (n - 1), 0, i / (n - 1), 1); if (i < n - 1) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    trl.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: TRAIL_FS, uniforms: { uFade: trl.fade }, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    trl.mesh.frustumCulled = false; trl.mesh.name = "fx trail"; trl.mesh.visible = false;
    for (let i = 0; i < n; i++) trl.pts.push(new V3());
    scene.add(trl.mesh);
  }
  // each frame: the hero's chest position, and whether a dash is running
  function trail(chest, dashing, dt) {
    if (!trl.mesh || !on("trail")) return;
    if (dashing) { if (trl.active <= 0) trl.pts.forEach(p => p.copy(chest)); trl.active = 0.35; }
    else trl.active -= dt;
    if (trl.active <= 0) { trl.mesh.visible = false; return; }
    const head = trl.pts.shift(); head.copy(chest); trl.pts.push(head);          // the oldest point becomes the newest
    if (!dashing) { const last = trl.pts[trl.n - 1]; for (const p of trl.pts) p.lerp(last, Math.min(1, dt * 10)); }
    const P = trl.mesh.geometry.attributes.position;
    for (let i = 0; i < trl.n; i++) {
      const p = trl.pts[i], q = trl.pts[Math.min(trl.n - 1, i + 1)], r = trl.pts[Math.max(0, i - 1)];
      _t.subVectors(q, r); if (_t.lengthSq() < 1e-8) _t.set(0, 0, 1);
      _s.subVectors(camera.position, p).normalize();
      _v.crossVectors(_t, _s).normalize().multiplyScalar(0.55 * (i / (trl.n - 1)) + 0.06);
      P.setXYZ(i * 2, p.x + _v.x, p.y + _v.y, p.z + _v.z); P.setXYZ(i * 2 + 1, p.x - _v.x, p.y - _v.y, p.z - _v.z);
    }
    P.needsUpdate = true;
    trl.fade.value = Math.min(1, trl.active / 0.25);
    trl.mesh.visible = true;
  }

  // ---------- impact: the hero's blows (issue #62) ----------
  // Fighting-game hit sparks: flat shapes that face the camera, drawn over everything for the moment
  // they live, so a blow always reads. Kinds: 0 a spiky flash, white in the middle; 1 a shock ring;
  // 2 an arc ahead of the fist, bulging along the blow (only seen from the side, it fades when the
  // blow runs into the screen); 3 speed lines rushing out. They run on their own clock, in real
  // time, so they keep playing while the game holds still for the hit-stop (index.html).
  const IMP_VS = `
    attribute vec4 aI;                  // birth, life, kind, size
    attribute vec4 aD;                  // the blow's direction in the world, seed
    attribute vec3 aC;                  // colour
    uniform float uHit;
    varying vec2 vP; varying float vK, vKind, vSeed, vSide; varying vec3 vC;
    void main() {
      float k = (uHit - aI.x) / aI.y;
      vK = k; vKind = aI.z; vSeed = aD.w; vC = aC; vP = position.xy;
      if (k < 0.0 || k > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      vec4 mv = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      vec3 vd = (viewMatrix * vec4(aD.xyz, 0.0)).xyz;
      vSide = length(vd.xy) / max(1e-4, length(vd));
      float ang = vSide > 0.05 ? atan(vd.y, vd.x) : aD.w * 6.2832;
      if (aI.z < 0.5 || aI.z > 2.5) ang = aD.w * 6.2832;
      float grow = aI.z < 0.5 ? mix(0.45, 1.0, sqrt(min(k * 5.0, 1.0))) : 1.0;     // the flash pops open
      vec2 q = position.xy * aI.w * grow;
      mv.xy += vec2(q.x * cos(ang) - q.y * sin(ang), q.x * sin(ang) + q.y * cos(ang));
      gl_Position = projectionMatrix * mv;
    }`;
  const IMP_FS = `
    varying vec2 vP; varying float vK, vKind, vSeed, vSide; varying vec3 vC;
    void main() {
      float r = length(vP), a = atan(vP.y, vP.x), k = vK, al = 0.0;
      vec3 col = vC;
      if (vKind < 0.5) {
        float sp = 0.62 * pow(abs(cos(a * 4.0 + vSeed * 6.0)), 6.0) + 0.38 * pow(abs(cos(a * 3.0 + vSeed * 9.0)), 12.0);
        float edge = 0.26 + 0.74 * sp;
        al = smoothstep(edge, edge - 0.1, r) * (1.0 - smoothstep(0.3, 1.0, k));
        col = mix(vC, vec3(1.0), smoothstep(0.5, 0.15, r / edge));
      } else if (vKind < 1.5) {
        float rad = mix(0.15, 0.95, 1.0 - pow(1.0 - k, 3.0)), w = mix(0.14, 0.025, k);
        al = smoothstep(w, 0.0, abs(r - rad)) * (1.0 - k);
        col = mix(vec3(1.0), vC, k);
      } else if (vKind < 2.5) {
        float body = smoothstep(0.98, 0.9, r) * smoothstep(0.62, 0.74, length(vP - vec2(-0.42, 0.0)));
        al = body * sqrt(max(0.0, 1.0 - abs(vP.y))) * smoothstep(0.15, 0.55, vSide) * (1.0 - k) * 0.85;
        col = mix(vC, vec3(1.0), 0.55);
      } else {
        float n = a / 6.2832 * 26.0 + vSeed * 13.0, f = fract(n);
        float h = fract(sin(floor(n) * 91.7 + vSeed * 7.0) * 43758.5);
        float rin = mix(0.22, 0.8, k) + h * 0.12;
        al = step(0.4, h) * smoothstep(0.32, 0.08, abs(f - 0.5)) * smoothstep(rin, rin + 0.1, r) * smoothstep(1.0, 0.8, r) * (1.0 - k);
        col = mix(vec3(1.0), vC, 0.4);
      }
      if (al < 0.01) discard;
      gl_FragColor = vec4(col, al);
    }`;
  const imp = { n: 16, head: 0, mesh: null, clock: 0, last: -9, uHit: { value: 0 } };
  function buildImpact() {
    const geo = new THREE.PlaneGeometry(2, 2);
    const attr = (k) => new THREE.InstancedBufferAttribute(new Float32Array(imp.n * k).fill(-99), k).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("aI", attr(4)); geo.setAttribute("aD", attr(4)); geo.setAttribute("aC", attr(3));
    const m = new THREE.ShaderMaterial({ vertexShader: IMP_VS, fragmentShader: IMP_FS, uniforms: { uHit: imp.uHit },
      transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide });
    imp.mesh = new THREE.InstancedMesh(geo, m, imp.n); imp.mesh.frustumCulled = false; imp.mesh.name = "fx impact"; imp.mesh.visible = false;
    imp.mesh.renderOrder = 10;
    imp.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(imp.mesh);
  }
  const KIND = { flash: 0, ring: 1, swoosh: 2, lines: 3 };
  function burst(kind, pos, dir, size, life, color, delay) {
    const j = imp.head; imp.head = (imp.head + 1) % imp.n;
    _m.makeTranslation(pos.x, pos.y, pos.z); imp.mesh.setMatrixAt(j, _m);
    const g = imp.mesh.geometry.attributes;
    g.aI.setXYZW(j, imp.clock + (delay || 0), life, KIND[kind], size);
    g.aD.setXYZW(j, dir.x, dir.y, dir.z, Math.random());
    _c.set(color); g.aC.setXYZ(j, _c.r, _c.g, _c.b);
    g.aI.needsUpdate = g.aD.needsUpdate = g.aC.needsUpdate = imp.mesh.instanceMatrix.needsUpdate = true;
    imp.last = Math.max(imp.last, imp.clock + (delay || 0) + life);
    imp.mesh.visible = true; spawned[kind]++;
  }
  // a blow at pos (the fist), along dir. what: "swing" (every punch: the arc), "hit" (it landed:
  // flash and ring), "release" (a power punch lets go: speed lines). power: the bigger, orange set.
  function impact(pos, dir, what, power) {
    if (!imp.mesh || !on("impact")) return 0;
    const col = power ? 0xff8a20 : 0xffd040;
    if (what === "swing") burst("swoosh", _t.copy(pos).addScaledVector(dir, -0.3), dir, power ? 0.62 : 0.48, power ? 0.2 : 0.15, power ? 0xffc070 : 0xffffff);
    else if (what === "release") burst("lines", pos, dir, power ? 1.5 : 1.1, 0.32, col);
    else {
      burst("flash", pos, dir, power ? 0.95 : 0.75, power ? 0.24 : 0.17, col);
      burst("ring", pos, dir, power ? 1.5 : 1.05, power ? 0.42 : 0.3, col, 0.02);
      if (power) burst("lines", pos, dir, 1.7, 0.36, col);
    }
    return 1;
  }

  // ---------- setup and the frame ----------
  function init(sc, cam, rend) {
    scene = sc; camera = cam; renderer = rend;
    buildRipples(); buildDebris(); buildStreaks(); buildTrail(); buildImpact();
  }
  // the star the hero is on: build its own effects once, show only those
  let theme = null;
  function setStar(planet, level) {
    theme = planet && planet.def.theme;
    deb.planet = planet; deb.level = level;
    if (theme === "furnace" && level) buildLava(planet, level);
    if (theme === "swamp" && level) buildFireflies(planet, level);
    // the embers stay on inside star 4's detail group, which is drawn only near that star
    if (fly.pts) fly.pts.visible = false;
    for (const d of deb.list) d.alive = false;
    if (deb.mesh) { deb.mesh.visible = false; deb.mesh.count = 0; }
    if (rip.mesh) {
      const rings = rip.mesh.geometry.attributes.aRing;
      rings.array.fill(-99); rings.needsUpdate = true;
      rip.mesh.visible = false;
    }
    if (str.mesh) {
      const streaks = str.mesh.geometry.attributes.aS;
      streaks.array.fill(-99); streaks.needsUpdate = true;
      str.mesh.visible = false; str.acc = 0;
    }
    if (trl.mesh) { trl.active = 0; trl.mesh.visible = false; }
    if (imp.mesh) { imp.mesh.geometry.attributes.aI.array.fill(-99); imp.mesh.geometry.attributes.aI.needsUpdate = true; imp.mesh.visible = false; }
  }
  // realDt: the wall clock, for the blows' sparks (they play through the hit-stop); the checks pass one dt
  function update(dt, realDt) {
    time += dt; uTime.value = time;
    imp.clock += realDt === undefined ? dt : realDt; imp.uHit.value = imp.clock;
    if (imp.mesh && imp.mesh.visible && imp.clock > imp.last) imp.mesh.visible = false;
    uPx.value = pixelScale();
    const sky = DayCycle.state;
    const night = sky && sky.night || 0;
    uLight.value = 1 - 0.55 * night; uNight.value = Math.min(1, Math.max(0, (night - 0.15) / 0.5));
    if (rip.mesh && rip.mesh.visible && time - rip.last > 1.6) rip.mesh.visible = false;
    if (str.mesh && str.mesh.visible && time - str.last > 1.4) str.mesh.visible = false;
    if (fly.pts) fly.pts.visible = theme === "swamp" && uNight.value > 0.01;
    updateDebris(dt);
  }
  // for tools/fx-check.js: drawn means it and every parent are visible
  function shown(o) { for (let p = o; p; p = p.parent) { if (!p.visible) return false; if (p.isScene) return true; } return false; }
  function stats() {
    const live = (o, last, span) => !!(o && o.visible && time - last < span);
    return {
      ripples: live(rip.mesh, rip.last, 1.4), streaks: live(str.mesh, str.last, 1.3),
      debris: deb.list.filter(d => d.alive).length, debrisLow: deb.list.filter(d => d.alive).reduce((m, d) => Math.min(m, deb.planet ? d.p.distanceTo(deb.planet.center) - deb.planet.radius : 0), Infinity),
      embers: shown(lava.embers), fireflies: shown(fly.pts), night: +uNight.value.toFixed(2),
      trail: !!(trl.mesh && trl.mesh.visible), impact: !!(imp.mesh && imp.mesh.visible), impactClock: imp.clock, spawned: Object.assign({}, spawned),
      meshes: [rip.mesh, str.mesh, trl.mesh, deb.mesh, lava.embers, fly.pts, imp.mesh].filter(o => shown(o)).map(o => o.name)
    };
  }
  return { init, setStar, update, ripple, debris, wind, trail, impact, stats };
})();
