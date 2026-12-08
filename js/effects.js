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
     flame      Bowser's fire breath: a stream of fire and smoke along a spine the level gives (star 4),
                and the fireballs of his fire rain with a trail of fire and smoke (one more mesh)

   Each one has an FX switch: index.html?fx=-streaks,-embers ... (js/tuning.js).
   ============================================================ */
const GameFx = (() => {
  const V3 = THREE.Vector3;
  let scene = null, camera = null, renderer = null, time = 0;
  const on = (k) => !(typeof FX !== "undefined" && FX[k] === false);
  const uTime = { value: 0 }, uPx = { value: 400 }, uLight = { value: 1 }, uNight = { value: 0 };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const spawned = { ripples: 0, debris: 0, streaks: 0 };   // for tools/fx-check.js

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

  // ---------- flame: a stream of fire (Bowser's breath on star 4, issue #94) ----------
  // Each piece is a quad facing the camera with ragged, rising edges (noise in the shader). It is born at
  // the mouth and runs along a spine of 9 points the level gives each frame (the mouth, down to the ground,
  // out to the tip) at the stream's speed. On the way it grows, breaks up into wisps, cools from
  // white-yellow to orange and red, and turns to dark smoke at its end. The spine follows the stream's
  // current direction, so the fire shows exactly where it hurts. Premultiplied blending: the fire adds
  // light, the smoke hides what is behind it, both in one draw call.
  const FLAME_VS = `
    attribute vec4 aB;                       // birth, life, seed, size
    uniform float uTime, uSpeed, uLen;
    uniform vec3 uSpine[9];
    uniform vec3 uSide, uUp;
    varying vec2 vUv; varying float vK; varying float vSeed; varying float vR; varying float vSpark;
    void main() {
      float age = uTime - aB.x, k = age / aB.y;
      vK = k; vSeed = aB.z; vUv = position.xy + 0.5;
      // about one piece in eight is a spark: a small hot speck thrown out of the stream in an arc
      vSpark = step(fract(aB.z * 91.7), 0.12);
      if (k < 0.0 || k > 1.0) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
      // out along the spine at the stream's speed; near its own end it slows and lingers
      float end = uLen * (0.72 + 0.33 * fract(aB.z * 7.31));
      float x = uSpeed * age, x0 = 0.8 * end;
      float r = x < x0 ? x : x0 + 0.2 * end * (1.0 - exp(-(x - x0) / (0.2 * end)));
      float f = clamp(r / uLen, 0.0, 1.0) * 8.0;
      int i = int(min(floor(f), 7.0));
      vec3 c = mix(uSpine[i], uSpine[i + 1], f - float(i));
      // a cone that widens, licks from side to side, and billows up as it cools
      float s1 = fract(aB.z * 13.7) - 0.5, s2 = fract(aB.z * 31.1);
      float w = 0.1 + 0.12 * r;
      // (a wave runs down the whole stream, and each piece flutters on its own)
      c += uSide * (s1 * 2.0 * w + 0.045 * r * sin(uTime * 9.0 - r * 0.9) + 0.035 * r * sin(uTime * 17.0 + aB.z * 6.0));
      c += uUp * (s2 * w * 0.7 + 1.5 * k * k + 1.1 * smoothstep(0.6, 1.0, k));
      // a spark leaves the stream sideways and up, and falls back as it dies
      c += vSpark * (uSide * s1 * 9.0 * k + uUp * (7.0 * k - 8.0 * k * k));
      float size = mix(aB.w * (0.35 + 0.9 * r / uLen + 0.45 * k), 0.24 * (1.0 - 0.45 * k), vSpark);
      vec4 mv = viewMatrix * vec4(c, 1.0);
      mv.xy += position.xy * size * vec2(1.0, 1.25);       // a little taller than wide: tongues of fire
      gl_Position = projectionMatrix * mv;
      vR = r / uLen;
    }`;
  const FLAME_FS = `
    uniform float uTime, uSmoke;
    varying vec2 vUv; varying float vK; varying float vSeed; varying float vR; varying float vSpark;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    void main() {
      vec2 p = vUv - 0.5;
      if (vSpark > 0.5) {
        float g = smoothstep(0.5, 0.1, length(p)) * (1.0 - vK);
        if (g < 0.01) discard;
        gl_FragColor = vec4(mix(vec3(1.0, 0.95, 0.6), vec3(1.0, 0.45, 0.08), vK) * g * 1.4, 0.0);
        return;
      }
      // the pattern runs upward through the piece, so its edge licks up like a flame
      vec2 o = vec2(vSeed * 17.0, vSeed * 9.0 - uTime * 3.4);
      float n = 0.62 * noise(vUv * 3.2 + o) + 0.38 * noise(vUv * 7.5 + o * 1.7);
      float shape = 1.0 - 2.0 * length(p * vec2(1.0, 0.9)) + (n - 0.5) * (0.75 + 1.3 * max(p.y, 0.0));
      float cut = 0.55 * vK;                               // it breaks up into wisps as it ages
      float a = smoothstep(cut, cut + 0.22, shape);
      if (a < 0.01) discard;
      // hot in the middle and when young, near his mouth; cooler at the edge and further out
      float heat = clamp(shape * 1.25 + 0.2 - 0.8 * vK - 0.3 * vR, 0.0, 1.0);
      vec3 col = mix(vec3(0.5, 0.05, 0.01), vec3(1.0, 0.33, 0.03), smoothstep(0.0, 0.35, heat));
      col = mix(col, vec3(1.0, 0.72, 0.2), smoothstep(0.35, 0.7, heat));
      col = mix(col, vec3(1.0, 0.96, 0.78), smoothstep(0.75, 1.0, heat));
      float smoke = smoothstep(uSmoke, uSmoke + 0.31, vK);
      vec3 rgb = mix(col * 0.62, vec3(0.1, 0.045, 0.035), smoke) * a * (1.0 - 0.5 * smoke);
      gl_FragColor = vec4(rgb, a * mix(0.08, 0.5, smoke));
    }`;
  const flm = { n: 192, head: 0, mesh: null, last: -9, acc: 0, start: 0, lastOn: -9 };
  const uSpine = { value: Array.from({ length: 9 }, () => new V3()) }, uSide = { value: new V3(1, 0, 0) }, uUp = { value: new V3(0, 1, 0) };
  const uSpeed = { value: 26 }, uLen = { value: 10 };
  function buildFlame() {
    const base = new THREE.PlaneGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index; g.setAttribute("position", base.attributes.position);
    g.setAttribute("aB", new THREE.InstancedBufferAttribute(new Float32Array(flm.n * 4).fill(-99), 4).setUsage(THREE.DynamicDrawUsage));
    g.instanceCount = flm.n;
    flm.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: FLAME_VS, fragmentShader: FLAME_FS,
      uniforms: { uTime, uSpine, uSide, uUp, uSpeed, uLen, uSmoke: { value: 0.66 } }, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
    flm.mesh.frustumCulled = false; flm.mesh.name = "fx flame"; flm.mesh.visible = false;
    scene.add(flm.mesh);
  }
  // One frame of the stream: spine = 9 world points from the mouth to the tip, side and up (unit vectors)
  // at the mouth, power 0..1 (how much fire comes out now), speed in units per second.
  // Returns false when the effect is off (?fx=-flame): the level then draws its own fire.
  // ground (optional): 9 world points on the ground under the spine, for the glow the fire casts there.
  function flame(spine, side, up, power, dt, speed, ground) {
    if (!flm.mesh || !on("flame")) return false;
    let len = 0;
    for (let i = 0; i < 9; i++) { uSpine.value[i].copy(spine[i]); if (i) len += spine[i].distanceTo(spine[i - 1]); }
    uSide.value.copy(side); uUp.value.copy(up); uLen.value = len; uSpeed.value = speed;
    if (power > 0 && time - flm.lastOn > 0.3) flm.start = time;        // a new breath: its fire starts at the mouth
    if (power > 0) flm.lastOn = time;
    if (ground && glw.mesh) groundGlow(ground, side, power, Math.min(1, speed * (time - flm.start) / len));
    if (power > 0) {
      const A = flm.mesh.geometry.attributes.aB, travel = len / speed;
      flm.acc += dt * 270 * power;
      while (flm.acc > 1) {
        flm.acc -= 1;
        const j = flm.head; flm.head = (flm.head + 1) % flm.n;
        A.setXYZW(j, time - Math.random() * dt, travel * rnd(1.1, 1.75), Math.random(), rnd(0.9, 1.5) * (0.45 + 0.55 * power));
      }
      A.needsUpdate = true;
      flm.last = time + travel * 1.8;
    }
    flm.mesh.visible = true;
    return true;
  }
  // the glow the fire casts on the ground under it: a strip along the ground points, lit as far as the fire
  // has reached, flickering, fading in at the mouth's end (the fire is still in the air there) and fading out
  // over half a second after the breath. Additive, one small mesh (16 triangles).
  const GLOW_FS = `
    uniform float uTime, uGlow, uFront;
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    void main() {
      float across = smoothstep(1.0, 0.0, abs(vUv.y - 0.5) * 2.0);
      float along = smoothstep(0.12, 0.4, vUv.x) * smoothstep(uFront + 0.02, uFront - 0.12, vUv.x) * smoothstep(1.0, 0.85, vUv.x);
      float n = noise(vec2(vUv.x * 14.0 - uTime * 5.0, vUv.y * 4.0 + uTime * 2.0));
      float a = uGlow * across * along * (0.55 + 0.45 * n) * 0.8;
      if (a < 0.01) discard;
      gl_FragColor = vec4(mix(vec3(1.0, 0.3, 0.05), vec3(1.0, 0.7, 0.25), across * n), a);
    }`;
  const glw = { mesh: null, k: 0, glow: { value: 0 }, front: { value: 0 } };
  function buildGlow() {
    const g = new THREE.BufferGeometry(), uv = [], idx = [];
    for (let i = 0; i < 9; i++) { uv.push(i / 8, 0, i / 8, 1); if (i < 8) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(18 * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    glw.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: GLOW_FS, uniforms: { uTime, uGlow: glw.glow, uFront: glw.front }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    glw.mesh.frustumCulled = false; glw.mesh.name = "fx flame glow"; glw.mesh.visible = false;
    scene.add(glw.mesh);
  }
  function groundGlow(ground, side, power, front) {
    const P = glw.mesh.geometry.attributes.position;
    for (let i = 0; i < 9; i++) {
      const w = 0.8 + 0.24 * i, p = ground[i];
      P.setXYZ(i * 2, p.x + side.x * w, p.y + side.y * w, p.z + side.z * w);
      P.setXYZ(i * 2 + 1, p.x - side.x * w, p.y - side.y * w, p.z - side.z * w);
    }
    P.needsUpdate = true;
    if (power > 0) glw.k = Math.max(glw.k, power);
    glw.front.value = power > 0 ? front : glw.front.value;
    glw.glow.value = glw.k; glw.mesh.visible = glw.k > 0.01;
  }
  // the stream stops at once (a reset, the end of the fight)
  function flameClear() {
    if (glw.mesh) { glw.k = 0; glw.mesh.visible = false; }
    if (!flm.mesh) return;
    const A = flm.mesh.geometry.attributes.aB;
    A.array.fill(-99); A.needsUpdate = true;
    flm.mesh.visible = false; flm.acc = 0;
  }
  // pieces of fire alive now (for tools/bowser-check.js and tools/fx-check.js)
  function flameCount(o) {
    o = o || flm;
    if (!o.mesh || !o.mesh.visible) return 0;
    const a = o.mesh.geometry.attributes.aB.array;
    let n = 0;
    for (let j = 0; j < o.n; j++) { const age = time - a[j * 4]; if (age >= 0 && age <= a[j * 4 + 1]) n++; }
    return n;
  }

  // ---------- fireballs: flame around a flying ball and a trail of fire and smoke behind it (issue #94) ----------
  // The same pieces of flame as the breath, but each stays where it was born and rises a little, so a
  // moving ball leaves a trail: fire close behind it, then dark smoke that billows up and fades.
  const BALL_VS = `
    attribute vec3 aP; attribute vec4 aB;          // where it was born; birth, life, seed, size
    uniform float uTime; uniform vec3 uUp;
    varying vec2 vUv; varying float vK; varying float vSeed; varying float vR; varying float vSpark;
    void main() {
      vSpark = 0.0;
      float age = uTime - aB.x, k = age / aB.y;
      vK = k; vSeed = aB.z; vUv = position.xy + 0.5; vR = 0.5 * k;
      if (k < 0.0 || k > 1.0) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
      vec3 c = aP + uUp * (0.5 * k + 1.4 * k * k);
      float size = aB.w * (0.55 + 1.3 * k);
      vec4 mv = viewMatrix * vec4(c, 1.0);
      mv.xy += position.xy * size * vec2(1.0, 1.25);
      gl_Position = projectionMatrix * mv;
    }`;
  const FIREBALL = { rate: 110, size: 1.2, spread: 0.28, life: [0.55, 1.0] };
  const bal = { n: 384, head: 0, mesh: null, last: -9, acc: 0, up: { value: new V3(0, 1, 0) } };
  function buildFireballs() {
    const base = new THREE.PlaneGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index; g.setAttribute("position", base.attributes.position);
    g.setAttribute("aP", new THREE.InstancedBufferAttribute(new Float32Array(bal.n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aB", new THREE.InstancedBufferAttribute(new Float32Array(bal.n * 4).fill(-99), 4).setUsage(THREE.DynamicDrawUsage));
    g.instanceCount = bal.n;
    bal.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: BALL_VS, fragmentShader: FLAME_FS,
      uniforms: { uTime, uUp: bal.up, uSmoke: { value: 0.32 } }, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
    bal.mesh.frustumCulled = false; bal.mesh.name = "fx fireballs"; bal.mesh.visible = false;
    scene.add(bal.mesh);
  }
  // One frame of a flying fireball at pos (world), up = the star's up there. Returns false when it is off.
  // opts (optional): rate (pieces a second), size, spread (how far from pos a piece is born), life [min, max];
  // small, slow ones make the wisps of fire and smoke at Bowser's mouth while he breathes in.
  function fireball(pos, up, dt, opts) {
    const o = opts || FIREBALL;
    if (!bal.mesh || !on("flame")) return false;
    bal.up.value.copy(up);
    const P = bal.mesh.geometry.attributes.aP, A = bal.mesh.geometry.attributes.aB;
    let n = Math.floor(bal.acc += dt * o.rate); bal.acc -= n;
    while (n-- > 0) {
      const j = bal.head; bal.head = (bal.head + 1) % bal.n;
      _t.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(o.spread).add(pos);
      P.setXYZ(j, _t.x, _t.y, _t.z);
      A.setXYZW(j, time - Math.random() * dt, rnd(o.life[0], o.life[1]), Math.random(), o.size * rnd(0.75, 1.15));
    }
    P.needsUpdate = A.needsUpdate = true;
    bal.last = time + 1.05; bal.mesh.visible = true;
    return true;
  }
  function fireballClear() {
    if (!bal.mesh) return;
    const A = bal.mesh.geometry.attributes.aB;
    A.array.fill(-99); A.needsUpdate = true; bal.mesh.visible = false; bal.acc = 0;
  }

  // ---------- setup and the frame ----------
  function init(sc, cam, rend) {
    scene = sc; camera = cam; renderer = rend;
    buildRipples(); buildDebris(); buildStreaks(); buildTrail(); buildFlame(); buildGlow(); buildFireballs();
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
    flameClear(); fireballClear();
  }
  function update(dt) {
    time += dt; uTime.value = time;
    uPx.value = pixelScale();
    const sky = DayCycle.state;
    const night = sky && sky.night || 0;
    uLight.value = 1 - 0.55 * night; uNight.value = Math.min(1, Math.max(0, (night - 0.15) / 0.5));
    if (rip.mesh && rip.mesh.visible && time - rip.last > 1.6) rip.mesh.visible = false;
    if (str.mesh && str.mesh.visible && time - str.last > 1.4) str.mesh.visible = false;
    if (flm.mesh && flm.mesh.visible && time > flm.last) flm.mesh.visible = false;
    if (glw.mesh && glw.mesh.visible) {                      // the ground glow dies down after the breath
      if (time - flm.lastOn > 0.05) glw.k = Math.max(0, glw.k - dt * 2.2);
      glw.glow.value = glw.k; if (glw.k <= 0.01) glw.mesh.visible = false;
    }
    if (bal.mesh && bal.mesh.visible && time > bal.last) bal.mesh.visible = false;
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
      trail: !!(trl.mesh && trl.mesh.visible), flame: flameCount(), fireballs: flameCount(bal), spawned: Object.assign({}, spawned),
      meshes: [rip.mesh, str.mesh, trl.mesh, flm.mesh, glw.mesh, bal.mesh, deb.mesh, lava.embers, fly.pts].filter(o => shown(o)).map(o => o.name)
    };
  }
  return { init, setStar, update, ripple, debris, wind, trail, flame, flameClear, fireball, fireballClear, stats };
})();
