"use strict";

/* ============================================================
   Space around the four stars (issue #36).

   What the player should feel: the journey crosses a wide, varied space.
   Deep stars in many colours and sizes, the band of the galaxy, far
   galaxies and nebulae, and the sun all hang in the sky, and each star sits
   in its own corner of space with a landmark at a real place in the world:

     star 1, Wind Gardens   a comet, its tail streaming away from the sun
     star 2, Basalt Mines   a meteor field of slow tumbling rocks
     star 3, Ink Swamp      the ink nebula, violet and teal clouds
     star 4, Furnace Moon   a black hole with a glowing disk

   The landmarks have fixed positions, so from every star they show at a
   different size and in a different direction: that is how the player knows
   where he is. The flights between the stars pass close to them (flight()).

   Cost (docs/performance-rules.md): one texture atlas made here at load
   (1024, no download), the star points, one merged mesh for the far sky,
   one for the near landmarks, the black hole, the sun's corona and one
   InstancedMesh of rocks. About 6 draw calls and 8 thousand triangles.
   Off with ?fx=-cosmos: the old white starfield, nothing else.
   ============================================================ */
const Cosmos = (() => {
  const V3 = THREE.Vector3;
  const ON = !(typeof FX !== "undefined" && FX.cosmos === false);
  const SPACE_SUN = new V3(60, 90, 40).normalize();       // the sun of the menu and of the flights (js/day-cycle.js)

  // the four regions, in star order (the menu's star map and the launch hint read them)
  const REGIONS = [
    { name: "The Comet's Trail", short: "Comet" },
    { name: "The Meteor Field", short: "Meteor field" },
    { name: "The Ink Nebula", short: "Nebula" },
    { name: "The Black Hole's Rim", short: "Black hole" }
  ];

  function rng(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const gauss = r => { let s = 0; for (let i = 0; i < 4; i++) s += r(); return (s - 2) * 1.73; };   // about N(0,1)
  const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  // ---------- the texture atlas: 4 x 4 cells of 256, made in code ----------
  const CELL = { PUFF: [0, 1, 2, 3, 12, 13, 14, 15], SPIRAL: 4, ELLIPTIC: 5, GLOW: 6, FLARE: 7, DUST: 8, ION: 9, CORONA: 10, WISP: 11 };
  function makeAtlas() {
    const N = 1024, C = 256, data = new Uint8Array(N * N * 4);
    // one tileable noise field (value noise, four octaves), sampled with offsets for every cell
    const F = 256, field = new Float32Array(F * F), r = rng(31);
    for (const [cells, amp] of [[8, 0.5], [16, 0.26], [32, 0.15], [64, 0.09]]) {
      const g = new Float32Array(cells * cells);
      for (let i = 0; i < g.length; i++) g[i] = r();
      const s = F / cells;
      for (let y = 0; y < F; y++) for (let x = 0; x < F; x++) {
        const gx = x / s, gy = y / s, ix = gx | 0, iy = gy | 0;
        let fx = gx - ix, fy = gy - iy; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
        const x1 = (ix + 1) % cells, y1 = (iy + 1) % cells;
        const a = g[iy * cells + ix], b = g[iy * cells + x1], c = g[y1 * cells + ix], d = g[y1 * cells + x1];
        field[y * F + x] += amp * ((a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy);
      }
    }
    let lo = 1e9, hi = -1e9;
    for (const v of field) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    for (let i = 0; i < field.length; i++) field[i] = (field[i] - lo) / (hi - lo);
    const noise = (u, v) => {                              // bilinear, wraps, u and v in field widths
      const x = ((u * F) % F + F) % F, y = ((v * F) % F + F) % F;
      const ix = x | 0, iy = y | 0, fx = x - ix, fy = y - iy, x1 = (ix + 1) % F, y1 = (iy + 1) % F;
      const a = field[iy * F + ix], b = field[iy * F + x1], c = field[y1 * F + ix], d = field[y1 * F + x1];
      return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
    };

    function paint(cell, fn) {                             // fn(x, y in -1..1 across the cell) -> [r, g, b, a] in 0..1
      const cx = (cell % 4) * C, cy = ((cell / 4) | 0) * C, out = [0, 0, 0, 0];
      for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) {
        const x = (i + 0.5) / C * 2 - 1, y = (j + 0.5) / C * 2 - 1;
        fn(x, y, out);
        const edge = 1 - sstep(0.9, 1, Math.max(Math.abs(x), Math.abs(y)));   // nothing bleeds into the next cell
        const o = ((cy + j) * N + cx + i) * 4;
        data[o] = Math.min(255, out[0] * 255); data[o + 1] = Math.min(255, out[1] * 255);
        data[o + 2] = Math.min(255, out[2] * 255); data[o + 3] = Math.min(255, out[3] * edge * 255);
      }
    }
    // cloud puffs: a soft round body broken up by warped noise, every one different
    CELL.PUFF.forEach((cell, k) => {
      const ox = k * 0.137, oy = k * 0.291, sc = 0.55 + (k % 3) * 0.22, wisp = k >= 4;
      paint(cell, (x, y, o) => {
        const rr = Math.sqrt(x * x + y * y);
        const w = noise(x * 0.3 + ox + 0.5, y * 0.3 + oy);
        const n = noise(x * sc + ox + w * 0.35, y * sc * (wisp ? 0.45 : 1) + oy - w * 0.25);
        const body = Math.max(0, 1 - sstep(0.25, 1, rr + (n - 0.5) * 0.5));
        const a = body * Math.pow(Math.max(0, n * 1.25 - 0.18), wisp ? 2.2 : 1.5);
        const b = 0.78 + 0.22 * n;
        o[0] = b; o[1] = b; o[2] = b; o[3] = Math.min(1, a * 1.3);
      });
    });
    // a spiral galaxy seen at a slant: warm core, blue arms with pink knots
    paint(CELL.SPIRAL, (x, y, o) => {
      const rr = Math.sqrt(x * x + y * y) + 1e-4, th = Math.atan2(y, x);
      const arm = Math.pow(0.5 + 0.5 * Math.cos(2 * (th - 2.6 * Math.log(rr + 0.04))), 2.5);
      const n = noise(x * 1.4 + 0.3, y * 1.4 + 0.7);
      const disk = Math.exp(-rr * 3.4) * (1 - sstep(0.75, 1, rr));
      const core = Math.exp(-rr * rr * 90);
      const arms = disk * (0.18 + 0.95 * arm) * (0.55 + 0.7 * n);
      const knot = arms * sstep(0.62, 0.8, n) * sstep(0.15, 0.35, rr);
      const a = Math.min(1, core * 1.3 + arms * 1.1);
      const t = core / (core + arms + 1e-4);
      o[0] = 0.66 + 0.34 * t + knot * 0.6; o[1] = 0.74 + 0.22 * t; o[2] = 1 - 0.18 * t;
      o[3] = a;
    });
    paint(CELL.ELLIPTIC, (x, y, o) => {
      const rr = x * x + y * y;
      o[0] = 1; o[1] = 0.88; o[2] = 0.74; o[3] = Math.exp(-rr * 7) * 0.85 + Math.exp(-rr * 70) * 0.5;
    });
    paint(CELL.GLOW, (x, y, o) => {
      const rr = x * x + y * y;
      o[0] = o[1] = o[2] = 1; o[3] = Math.exp(-rr * 6) * 0.75 + Math.exp(-rr * 60) * 0.5;
    });
    // a bright point with four long rays and two faint diagonal ones
    paint(CELL.FLARE, (x, y, o) => {
      const ax = Math.abs(x), ay = Math.abs(y), rr = x * x + y * y;
      const rays = Math.exp(-ay * 70) * Math.exp(-ax * 3.2) + Math.exp(-ax * 70) * Math.exp(-ay * 3.2);
      const d1 = Math.abs(x - y) * 0.707, d2 = Math.abs(x + y) * 0.707;
      const diag = 0.35 * (Math.exp(-d1 * 90) + Math.exp(-d2 * 90)) * Math.exp(-Math.sqrt(rr) * 4);
      o[0] = o[1] = o[2] = 1; o[3] = Math.min(1, Math.exp(-rr * 140) + Math.exp(-rr * 12) * 0.35 + rays * 0.8 + diag);
    });
    // comet tails: y = -1 is the head, y = +1 the far end
    paint(CELL.DUST, (x, y, o) => {
      const v = (y + 1) / 2, w = 0.16 + 0.8 * Math.sqrt(v), ac = x / w;
      const stri = noise(x * 2.2 + 0.4, v * 0.35);
      const a = Math.exp(-ac * ac * 2.6) * Math.pow(1 - v, 1.3) * (0.55 + 0.6 * stri) + Math.exp(-(x * x * 30 + v * v * 120));
      o[0] = 1; o[1] = 0.95; o[2] = 0.86; o[3] = Math.min(1, a);
    });
    paint(CELL.ION, (x, y, o) => {
      const v = (y + 1) / 2, w = 0.07 + 0.16 * v, ac = x / w;
      const stri = noise(x * 6 + 0.1, v * 1.4 + 0.2);
      const a = Math.exp(-ac * ac * 2) * Math.pow(1 - v, 0.8) * (0.45 + 0.75 * stri);
      o[0] = 0.8; o[1] = 0.9; o[2] = 1; o[3] = Math.min(1, a);
    });
    // the sun's corona: a glow with streamers
    paint(CELL.CORONA, (x, y, o) => {
      const rr = Math.sqrt(x * x + y * y), th = Math.atan2(y, x) / (Math.PI * 2) + 0.5;
      const s = noise(th * 2, rr * 0.25 + 0.5);
      const a = Math.exp(-rr * 3.6) * (0.45 + 0.9 * s * s) + Math.exp(-rr * rr * 40) * 0.6;
      o[0] = 1; o[1] = 0.93; o[2] = 0.8; o[3] = Math.min(1, a * (1 - sstep(0.8, 1, rr)));
    });
    paint(CELL.WISP, (x, y, o) => {
      const n = noise(x * 0.4 + 0.71, y * 1.6 + 0.13);
      const band = Math.exp(-y * y * 5) * (1 - sstep(0.6, 1, Math.abs(x)));
      o[0] = o[1] = o[2] = 1; o[3] = band * Math.pow(n, 1.6) * 1.4;
    });

    const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  }
  function cellUV(cell) {
    const u0 = (cell % 4) / 4, v0 = ((cell / 4) | 0) / 4;
    return [u0, v0, u0 + 0.25, v0 + 0.25];
  }

  // ---------- billboards: many quads, one draw call ----------
  // Each quad faces the camera (axis = null) or, with an axis, stretches along it like a comet tail.
  const BB_VERT = [
    "attribute vec2 corner; attribute vec2 size; attribute vec3 axis; attribute float spin; attribute vec3 tint; attribute float alpha;",
    "uniform float uOpacity; uniform float uFade;",
    "varying vec2 vUv; varying vec3 vTint; varying float vAlpha;",
    "void main(){",
    "  vUv = uv; vTint = tint;",
    "  vec4 wc = modelMatrix * vec4(position, 1.0);",
    "  vec4 mv; float fade = 1.0;",
    "  if (dot(axis, axis) > 0.0) {",
    "    vec3 ax = normalize(mat3(modelMatrix) * axis);",
    "    vec3 toCam = cameraPosition - wc.xyz;",
    "    vec3 side = normalize(cross(ax, toCam));",
    "    mv = viewMatrix * vec4(wc.xyz + side * corner.x * size.x + ax * corner.y * size.y, 1.0);",
    "    fade = smoothstep(0.3 * size.x, 1.4 * size.x, length(cross(toCam, ax)));",
    "  } else {",
    "    mv = viewMatrix * wc;",
    "    float c = cos(spin), s = sin(spin); vec2 o = corner * size;",
    "    mv.xy += vec2(c * o.x - s * o.y, s * o.x + c * o.y);",
    "    float r = max(size.x, size.y);",
    "    fade = smoothstep(0.12 * r, 0.75 * r, length(cameraPosition - wc.xyz));",   // inside a cloud it thins out instead of filling the screen
    "  }",
    "  vAlpha = alpha * uOpacity * mix(1.0, fade, uFade);",
    "  gl_Position = projectionMatrix * mv;",
    "}"].join("\n");
  const BB_FRAG = [
    "uniform sampler2D uMap; varying vec2 vUv; varying vec3 vTint; varying float vAlpha;",
    "void main(){ vec4 t = texture2D(uMap, vUv); gl_FragColor = vec4(t.rgb * vTint, t.a * vAlpha); }"].join("\n");

  function Billboards() {
    const q = [];
    return {
      add(o) { q.push(o); return o; },
      get count() { return q.length; },
      mesh(atlas, opts) {
        const n = q.length, g = new THREE.BufferGeometry();
        const pos = new Float32Array(n * 12), cor = new Float32Array(n * 8), siz = new Float32Array(n * 8), axi = new Float32Array(n * 12);
        const spn = new Float32Array(n * 4), uv = new Float32Array(n * 8), tin = new Float32Array(n * 12), alp = new Float32Array(n * 4);
        const idx = [], CORN = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
        q.forEach((b, i) => {
          const [u0, v0, u1, v1] = cellUV(b.cell);
          const ax = b.axis || null;
          for (let k = 0; k < 4; k++) {
            const j = i * 4 + k;
            pos.set([b.pos.x, b.pos.y, b.pos.z], j * 3);
            cor.set(CORN[k], j * 2);
            siz.set([b.w, b.h === undefined ? b.w : b.h], j * 2);
            axi.set(ax ? [ax.x, ax.y, ax.z] : [0, 0, 0], j * 3);
            spn[j] = b.spin || 0;
            uv.set([CORN[k][0] < 0 ? u0 : u1, CORN[k][1] < 0 ? v0 : v1], j * 2);
            tin.set(b.tint || [1, 1, 1], j * 3);
            alp[j] = b.alpha === undefined ? 1 : b.alpha;
          }
          idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
        });
        g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
        g.setAttribute("corner", new THREE.BufferAttribute(cor, 2));
        g.setAttribute("size", new THREE.BufferAttribute(siz, 2));
        g.setAttribute("axis", new THREE.BufferAttribute(axi, 3));
        g.setAttribute("spin", new THREE.BufferAttribute(spn, 1));
        g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
        g.setAttribute("tint", new THREE.BufferAttribute(tin, 3));
        g.setAttribute("alpha", new THREE.BufferAttribute(alp, 1));
        g.setIndex(idx);
        const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
          uniforms: { uMap: { value: atlas }, uOpacity: { value: 1 }, uFade: { value: opts.fade ? 1 : 0 } },
          vertexShader: BB_VERT, fragmentShader: BB_FRAG,
          transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
        }));
        m.frustumCulled = false;
        m.renderOrder = opts.order || 0;
        return m;
      }
    };
  }

  // ---------- the stars ----------
  const STAR_VERT = [
    "attribute float aSize; attribute vec3 aTint; attribute float aPhase;",
    "uniform float uTime; uniform float uScale;",
    "varying vec3 vTint; varying float vTw;",
    "void main(){",
    "  vTint = aTint;",
    "  vTw = 0.72 + 0.28 * sin(uTime * (1.1 + fract(aPhase * 7.13) * 2.6) + aPhase * 6.2832);",
    "  gl_PointSize = aSize * uScale;",
    "  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);",
    "}"].join("\n");
  const STAR_FRAG = [
    "uniform float uOpacity; varying vec3 vTint; varying float vTw;",
    "void main(){",
    "  vec2 p = gl_PointCoord * 2.0 - 1.0; float d = dot(p, p);",
    "  if (d > 1.0) discard;",
    "  float a = exp(-d * 5.0) * 0.8 + exp(-d * 22.0) * 0.6;",
    "  gl_FragColor = vec4(vTint * vTw, a * uOpacity);",
    "}"].join("\n");

  // the plane of the galaxy's band, shared by the stars and the glow along it
  const BAND_N = new V3(0.55, 0.75, -0.35).normalize();
  const BAND_E1 = new V3(0.25, 0.3, 0.92).projectOnPlane(BAND_N).normalize();   // its bright centre
  const BAND_E2 = new V3().crossVectors(BAND_N, BAND_E1);
  function bandDir(lon, lat) {
    return BAND_E1.clone().multiplyScalar(Math.cos(lat) * Math.cos(lon))
      .addScaledVector(BAND_E2, Math.cos(lat) * Math.sin(lon)).addScaledVector(BAND_N, Math.sin(lat)).normalize();
  }
  function randomDir(r) {
    const u = r() * 2 - 1, a = r() * Math.PI * 2, s = Math.sqrt(1 - u * u);
    return new V3(s * Math.cos(a), u, s * Math.sin(a));
  }

  let stars = null, starMat = null;
  function makeStars(scene) {
    const r = rng(7);
    if (!ON) {                                             // the starfield as it was before issue #36
      const g = new THREE.BufferGeometry(), n = 1400, pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { const d = randomDir(r).multiplyScalar(9000 + r() * 3000); pos.set([d.x, d.y, d.z], i * 3); }
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0.9, fog: false }));
      stars.frustumCulled = false;
      scene.add(stars);
      return stars;
    }
    const q = typeof QUALITY !== "undefined" ? QUALITY.name : "high";
    const n = q === "low" ? 2200 : q === "medium" ? 3200 : 4200;
    const pos = new Float32Array(n * 3), size = new Float32Array(n), tint = new Float32Array(n * 3), phase = new Float32Array(n);
    const TEMPS = [[0.68, 0.78, 1, 0.18], [0.9, 0.94, 1, 0.22], [1, 1, 1, 0.22], [1, 0.95, 0.82, 0.2], [1, 0.8, 0.58, 0.12], [1, 0.62, 0.5, 0.06]];
    for (let i = 0; i < n; i++) {
      let d;
      const kind = r();
      if (kind < 0.45) d = randomDir(r);
      else {                                               // the band: thin, thicker and denser near its centre
        const lon = kind < 0.62 ? gauss(r) * 0.55 : (r() * 2 - 1) * Math.PI;
        const thick = 0.06 + 0.1 * Math.exp(-lon * lon * 2);
        d = bandDir(lon, gauss(r) * thick);
      }
      d.multiplyScalar(9000 + r() * 3000);
      pos.set([d.x, d.y, d.z], i * 3);
      const bright = i < 70;                               // a few bright ones that stand out
      size[i] = bright ? 4.2 + r() * 2.6 : 1.7 + Math.pow(r(), 2.5) * 2.6;
      let pick = r(), t = TEMPS[0];
      for (const c of TEMPS) { if (pick < c[3]) { t = c; break; } pick -= c[3]; }
      const b = bright ? 1.2 : 0.45 + 0.6 * Math.pow(r(), 1.4);
      tint.set([t[0] * b, t[1] * b, t[2] * b], i * 3);
      phase[i] = r();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
    g.setAttribute("aTint", new THREE.BufferAttribute(tint, 3));
    g.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
    starMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uScale: { value: 1 }, uOpacity: { value: 0.9 } },
      vertexShader: STAR_VERT, fragmentShader: STAR_FRAG,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    });
    starMat.opacity = 0.9;                                 // js/day-cycle.js sets this; update() hands it to the shader
    stars = new THREE.Points(g, starMat);
    stars.frustumCulled = false;
    stars.renderOrder = -8;
    scene.add(stars);
    return stars;
  }

  // ---------- the black hole ----------
  const HOLE_FRAG = [
    "uniform float uTime; uniform float uVis; varying vec2 vUv;",
    "void main(){",
    "  vec2 p = vUv * 2.0 - 1.0;",
    "  float ca = cos(-0.24), sa = sin(-0.24); p = vec2(ca * p.x - sa * p.y, sa * p.x + ca * p.y);",
    "  float rr = length(p), R0 = 0.16;",
    "  vec2 q = vec2(p.x, p.y / 0.2); float r = length(q), ang = atan(q.y, q.x);",
    "  float band = smoothstep(0.24, 0.3, r) * (1.0 - smoothstep(0.6, 0.96, r));",
    "  float swirl = (0.55 + 0.45 * sin(ang * 5.0 + 9.0 / (r + 0.06) - uTime * 1.5)) * (0.7 + 0.3 * sin(ang * 13.0 - uTime * 2.2 + r * 28.0));",
    "  float dop = 1.0 + 0.75 * (-q.x / max(r, 0.001));",                       // the side turning toward us is brighter
    "  vec3 dcol = mix(vec3(1.0, 0.94, 0.8), mix(vec3(1.0, 0.56, 0.2), vec3(0.8, 0.2, 0.08), smoothstep(0.45, 0.9, r)), smoothstep(0.26, 0.5, r));",
    "  float front = step(q.y, 0.0);",                                         // the near half of the disk passes in front of the hole
    "  float shadow = 1.0 - smoothstep(R0 * 0.95, R0 * 1.02, rr);",
    "  vec3 col = dcol * band * swirl * dop * 1.5 * mix(1.0, front, shadow);",
    "  float ad = (rr - R0 * 1.5) / 0.05;",                                     // the far side of the disk, bent over the top by gravity
    "  float arc = exp(-ad * ad) * (0.3 + 0.7 * smoothstep(-0.3, 0.9, p.y / max(rr, 0.001)));",
    "  float rd = (rr - R0 * 1.04) / 0.012;",
    "  col += (vec3(1.0, 0.78, 0.5) * arc * 1.2 + vec3(1.0, 0.93, 0.82) * exp(-rd * rd) + vec3(1.0, 0.42, 0.14) * exp(-rr * 4.0) * 0.3) * (1.0 - shadow);",
    "  col *= 1.0 - smoothstep(0.85, 1.0, rr);",
    "  gl_FragColor = vec4(col * uVis, shadow * uVis);",                      // premultiplied: the hole hides the sky, the light adds
    "}"].join("\n");

  // ---------- space dust: short streaks that rush past the camera in a flight ----------
  // A box of dust wraps round the camera (so it never runs out); each grain is a line drawn back
  // along the camera's velocity, as long as the distance it travels in 0.03 s. One draw call.
  const DUST_VERT = [
    "attribute vec3 aSeed; attribute float aEnd;",
    "uniform vec3 uCam; uniform vec3 uVel; uniform float uBox; uniform float uOpacity;",
    "varying float vA;",
    "void main(){",
    "  vec3 p = (fract(aSeed - uCam / uBox) - 0.5) * uBox + uCam;",
    "  float d = length(p - uCam);",
    "  vA = uOpacity * smoothstep(5.0, 14.0, d) * (1.0 - smoothstep(0.3 * uBox, 0.5 * uBox, d)) * (1.0 - 0.75 * aEnd);",
    "  p -= uVel * 0.03 * aEnd;",
    "  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);",
    "}"].join("\n");
  const DUST_FRAG = "varying float vA; void main(){ gl_FragColor = vec4(0.78, 0.86, 1.0, vA); }";
  let dust = null;
  const _lastCam = new V3(), _vel = new V3(), _v = new V3();
  function makeDust(scene, r) {
    const n = 340, seed = new Float32Array(n * 6), end = new Float32Array(n * 2), pos = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) {
      const a = [r(), r(), r()];
      seed.set(a, i * 6); seed.set(a, i * 6 + 3);
      end[i * 2] = 0; end[i * 2 + 1] = 1;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));     // unused: the shader places every grain
    g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 3));
    g.setAttribute("aEnd", new THREE.BufferAttribute(end, 1));
    dust = new THREE.LineSegments(g, new THREE.ShaderMaterial({
      uniforms: { uCam: { value: new V3() }, uVel: { value: new V3() }, uBox: { value: 150 }, uOpacity: { value: 0 } },
      vertexShader: DUST_VERT, fragmentShader: DUST_FRAG,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    }));
    dust.frustumCulled = false; dust.visible = false; dust.renderOrder = -4;
    scene.add(dust);
  }

  // ---------- the world ----------
  let built = false, sceneRef = null, atlas = null, far = null, near = null, corona = null, hole = null, rocks = null, rockMat = null, sunDisc = null;
  const landmarks = [];          // per star: { pos, name, ... }
  let legs = [];                 // per flight from star k to k + 1: { via: [V3], name }
  let time = 0, skyVis = 1, markVis = 1;

  // build({ scene, sunDisc, planets: [{ center, radius, spawn, exit }] }) after the planets exist
  function build(o) {
    if (!ON || built) return;
    built = true;
    sunDisc = o.sunDisc; sceneRef = o.scene;
    const scene = o.scene, P = o.planets;
    atlas = makeAtlas();
    const r = rng(77);

    // A point in the sky of star k as seen from its landing, with the camera of the landing
    // (looking along world +z, index.html landOnPlanet): elevation and azimuth in degrees.
    const frames = P.map(p => {
      const up = p.spawn.clone().normalize();
      const fwd = new V3(0, 0, 1).addScaledVector(up, -up.z).normalize();
      return { eye: p.center.clone().addScaledVector(up, p.radius + 3.4), up, fwd, right: new V3().crossVectors(fwd, up) };
    });
    const skyPoint = (k, el, az, dist) => {
      const f = frames[k], e = el * Math.PI / 180, a = az * Math.PI / 180;
      return f.eye.clone().addScaledVector(f.fwd, dist * Math.cos(e) * Math.cos(a))
        .addScaledVector(f.right, dist * Math.cos(e) * Math.sin(a)).addScaledVector(f.up, dist * Math.sin(e));
    };

    // ---- the far sky: band glow, galaxies, far nebulae (follows the camera, like the stars) ----
    const fb = Billboards(), D = 8000;
    const at = (dir, d) => dir.clone().normalize().multiplyScalar(d || D);
    // the band: a smooth glow stretched along it, then softer clouds on top for texture
    const along = lon => BAND_E1.clone().multiplyScalar(-Math.sin(lon)).addScaledVector(BAND_E2, Math.cos(lon)).normalize();
    const bandTint = lon => { const c = Math.exp(-lon * lon * 3); return [[1, 0.86, 0.7], [0.74, 0.82, 1]].reduce((w, cool) => w.map((x, j) => x * c + cool[j] * (1 - c))); };
    for (let i = 0; i < 36; i++) {
      const lon = (i / 36) * Math.PI * 2 - Math.PI, centre = Math.exp(-lon * lon * 3);
      fb.add({ pos: at(bandDir(lon, gauss(r) * 0.02)), axis: along(lon), w: 520 + 380 * centre, h: 1100, cell: CELL.GLOW, tint: bandTint(lon), alpha: 0.16 + 0.22 * centre });
    }
    for (let i = 0; i < 70; i++) {
      const lon = i < 30 ? gauss(r) * 0.5 : (r() * 2 - 1) * Math.PI, centre = Math.exp(-lon * lon * 3);
      fb.add({ pos: at(bandDir(lon, gauss(r) * (0.04 + 0.05 * centre))), axis: along(lon), w: 260 + r() * 260, h: 520 + r() * 520,
        cell: CELL.PUFF[i % 8], tint: bandTint(lon), alpha: (0.1 + 0.08 * r()) * (1 + 0.8 * centre) });
    }
    for (let i = 0; i < 14; i++) {                         // pink knots where new stars are born
      const dir = bandDir((r() * 2 - 1) * 2.2, gauss(r) * 0.05);
      fb.add({ pos: at(dir), w: 90 + r() * 120, spin: r() * 6.28, cell: CELL.PUFF[(i + 3) % 8], tint: [1, 0.5, 0.68], alpha: 0.22 });
    }
    // the far galaxy (the big spiral), a round one and a small one, and a sprinkle of tiny ones
    const GALAXY = new V3(-0.42, 0.4, 0.81).normalize();
    fb.add({ pos: at(GALAXY), w: 560, h: 250, spin: 0.42, cell: CELL.SPIRAL, alpha: 1 });
    fb.add({ pos: at(GALAXY), w: 900, h: 500, spin: 0.42, cell: CELL.GLOW, tint: [0.55, 0.6, 0.9], alpha: 0.18 });
    fb.add({ pos: at(new V3(0.66, 0.28, 0.7)), w: 170, h: 120, spin: -0.3, cell: CELL.ELLIPTIC, alpha: 0.85 });
    fb.add({ pos: at(new V3(0.15, -0.3, -0.94)), w: 220, h: 90, spin: -0.9, cell: CELL.SPIRAL, alpha: 0.9 });
    for (let i = 0; i < 18; i++) {
      fb.add({ pos: at(randomDir(r)), w: 30 + r() * 45, h: 14 + r() * 22, spin: r() * 6.28, cell: r() < 0.6 ? CELL.SPIRAL : CELL.ELLIPTIC, alpha: 0.75 });
    }
    // far nebulae: a few coloured patches off the band
    const NEB = [[new V3(0.8, 0.45, -0.4), [1, 0.36, 0.46]], [new V3(-0.75, 0.2, 0.3), [0.3, 0.78, 0.85]], [new V3(-0.2, 0.75, -0.6), [0.62, 0.42, 1]],
      [new V3(0.35, -0.55, 0.75), [1, 0.5, 0.36]], [new V3(-0.6, -0.35, -0.7), [0.4, 0.6, 1]]];
    for (const [dir, tint] of NEB) for (let k = 0; k < 3; k++) {
      const d = dir.clone().normalize().add(randomDir(r).multiplyScalar(0.05));
      fb.add({ pos: at(d), w: 320 + r() * 340, spin: r() * 6.28, cell: CELL.PUFF[(k * 3 + 1) % 8], tint, alpha: 0.2 });
    }
    far = fb.mesh(atlas, { order: -9 });
    scene.add(far);

    // ---- the landmarks of the four regions, at real places ----
    const nb = Billboards();
    // 1. the comet: a bright head low on the left of Wind Gardens' sky, its tails rising across it to the
    // right (they point across the sun's direction of the menu and the flights, never toward it)
    const head = skyPoint(0, 9, -30, 700);
    const T = frames[0].right.clone().multiplyScalar(0.8).addScaledVector(frames[0].up, 0.5).addScaledVector(frames[0].fwd, 0.25).normalize();
    const T2 = T.clone().addScaledVector(frames[0].up, -0.3).normalize();              // the dust tail curves a little below
    nb.add({ pos: head.clone().addScaledVector(T, 480), axis: T, w: 40, h: 480, cell: CELL.ION, tint: [0.55, 0.78, 1], alpha: 0.9 });
    nb.add({ pos: head.clone().addScaledVector(T2, 340), axis: T2, w: 110, h: 340, cell: CELL.DUST, tint: [1, 0.92, 0.78], alpha: 0.75 });
    nb.add({ pos: head, w: 70, cell: CELL.GLOW, tint: [0.7, 0.88, 1], alpha: 0.85 });
    nb.add({ pos: head, w: 30, cell: CELL.FLARE, tint: [1, 1, 1], alpha: 0.95 });
    landmarks[0] = { pos: head, name: REGIONS[0].name, kind: "comet", tail: T };

    // 2. the meteor field: a wide slab of rocks across the sky of Basalt Mines
    const fieldC = skyPoint(1, 11, 10, 640);
    const fv = fieldC.clone().sub(frames[1].eye).normalize();                         // depth: along the view from the landing
    const fu = new V3().crossVectors(fv, frames[1].up).normalize();                    // width: across the sky
    const fw = new V3().crossVectors(fu, fv).normalize();                              // thickness
    landmarks[1] = { pos: fieldC, name: REGIONS[1].name, kind: "field", u: fu, v: fv, w: fw };
    for (let i = 0; i < 12; i++) {
      const p = fieldC.clone().addScaledVector(fu, gauss(r) * 260).addScaledVector(fv, gauss(r) * 140).addScaledVector(fw, gauss(r) * 40);
      nb.add({ pos: p, w: 140 + r() * 160, spin: r() * 6.28, cell: CELL.PUFF[i % 8], tint: [0.9, 0.6, 0.38], alpha: 0.06 });
    }

    // 3. the ink nebula: a big cluster of violet, magenta and teal clouds over Ink Swamp, and more all around it
    const nebC = skyPoint(2, 14, -12, 680);
    const INK = [[0.5, 0.24, 0.95], [0.85, 0.28, 0.75], [0.18, 0.72, 0.8], [0.26, 0.34, 0.95], [0.62, 0.3, 1]];
    for (let i = 0; i < 24; i++) {
      const p = nebC.clone().add(new V3(gauss(r) * 230, gauss(r) * 150, gauss(r) * 170));
      nb.add({ pos: p, w: 180 + r() * 260, h: 140 + r() * 200, spin: r() * 6.28, cell: CELL.PUFF[i % 8], tint: INK[i % 5], alpha: 0.13 + 0.1 * r() });
    }
    for (let i = 0; i < 14; i++) {
      const p = P[2].center.clone().addScaledVector(randomDir(r), 430 + r() * 450);
      nb.add({ pos: p, w: 200 + r() * 240, spin: r() * 6.28, cell: CELL.PUFF[(i + 2) % 8], tint: INK[(i + 2) % 5], alpha: 0.1 });
    }
    for (let i = 0; i < 7; i++) {                          // young stars lit inside the clouds
      const p = nebC.clone().add(new V3(gauss(r) * 180, gauss(r) * 120, gauss(r) * 140));
      nb.add({ pos: p, w: 26 + r() * 22, cell: CELL.FLARE, tint: [0.85, 0.9, 1], alpha: 0.9 });
    }
    nb.add({ pos: nebC, w: 520, h: 140, spin: 0.3, cell: CELL.WISP, tint: [0.4, 0.85, 0.9], alpha: 0.16 });
    landmarks[2] = { pos: nebC, name: REGIONS[2].name, kind: "nebula" };

    // 4. the black hole over Furnace Moon, with a warm glow around it
    const holeC = skyPoint(3, 5, 14, 700);
    nb.add({ pos: holeC, w: 430, cell: CELL.GLOW, tint: [1, 0.48, 0.2], alpha: 0.32 });
    nb.add({ pos: holeC, w: 900, cell: CELL.GLOW, tint: [0.9, 0.3, 0.12], alpha: 0.1 });
    landmarks[3] = { pos: holeC, name: REGIONS[3].name, kind: "hole", size: 250 };

    near = nb.mesh(atlas, { order: -7, fade: true });
    scene.add(near);

    hole = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uVis: { value: 1 } },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: HOLE_FRAG,
      transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor
    }));
    hole.position.copy(holeC); hole.scale.setScalar(landmarks[3].size);
    hole.frustumCulled = false; hole.renderOrder = -6;
    scene.add(hole);

    // ---- the flights: each passes close to the landmarks of the two stars it joins ----
    const gate = k => P[k].center.clone().addScaledVector(P[k].exit, P[k].radius);
    const land = k => P[k].center.clone().addScaledVector(P[k].spawn.clone().normalize(), P[k].radius);
    // around(L, from, to, R): three points that swing round landmark L on its far side, radius R
    const around = (L, from, to, R) => {
      const a = from.clone().sub(L).normalize(), b = to.clone().sub(L).normalize();
      let m = a.clone().add(b).negate();
      if (m.lengthSq() < 0.04) m = new V3().crossVectors(a, frames[0].up);      // straight through: pass beside it
      m.normalize();
      return [L.clone().addScaledVector(m.clone().add(a).normalize(), R), L.clone().addScaledVector(m, R),
        L.clone().addScaledVector(m.clone().add(b).normalize(), R)];
    };
    // pass(L, from, to, R): a point beside landmark L on the side of the destination, so the flight
    // heads almost straight at it and slips past at distance R before it turns away
    const pass = (L, from, to, R) => {
      const a = L.clone().sub(from).normalize(), toD = to.clone().sub(L);
      return L.clone().addScaledVector(toD.addScaledVector(a, -toD.dot(a)).normalize(), R);
    };
    legs = [
      // the long scenic way: round the comet's head, then through the meteor field and down to the mines
      { name: "round the comet and through the Meteor Field",
        via: [...around(head, gate(0), fieldC, 120), fieldC.clone().addScaledVector(fu, -60)] },
      // straight up into the ink nebula, then down to the swamp (the young villain strikes on this one)
      { name: "along the Ink Nebula",
        via: [pass(nebC, gate(1), land(2), 230)] },
      // out of the nebula, a swing round the black hole, and down to the furnace
      { name: "past the Black Hole's Rim",
        via: [pass(holeC, gate(2), land(3), 230)] }
    ];
    legs.forEach((leg, k) => {
      leg.from = k; leg.to = k + 1;
      leg.nominal = curveFor(leg, gate(k), P[k].exit, land(k + 1), P[k + 1].spawn.clone().normalize());
      leg.length = leg.nominal.getLength();
      leg.dur = Math.min(7.5, Math.max(4.2, leg.length / 300));
    });

    // ---- the rocks of the meteor field (one InstancedMesh), clear of the flight paths ----
    const q = typeof QUALITY !== "undefined" ? QUALITY.name : "high";
    const count = q === "low" ? 180 : q === "medium" ? 280 : 380;
    const geo = new THREE.IcosahedronGeometry(1, 0);
    const gp = geo.attributes.position, bumps = {};
    for (let i = 0; i < gp.count; i++) {                  // lumpy: shared corners move together, so no cracks
      const key = [gp.getX(i), gp.getY(i), gp.getZ(i)].map(v => v.toFixed(3)).join();
      const s = bumps[key] || (bumps[key] = 0.72 + r() * 0.5);
      gp.setXYZ(i, gp.getX(i) * s, gp.getY(i) * s, gp.getZ(i) * s);
    }
    geo.computeVertexNormals();
    rockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true, fog: false });
    rocks = new THREE.InstancedMesh(geo, rockMat, count);
    rocks.frustumCulled = false;
    const paths = legs.slice(0, 2).map(l => l.nominal.getSpacedPoints(160));
    const clearOf = (p, rad) => paths.every(pts => pts.every(c => c.distanceToSquared(p) > (rad + 40) * (rad + 40)));
    const m = new THREE.Matrix4(), qu = new THREE.Quaternion(), sc = new V3(), col = new THREE.Color();
    const BASALT = [0x4b4642, 0x5a4b3e, 0x3d4048, 0x66574a, 0x2f2d31];
    const group = new THREE.Group();
    group.position.copy(fieldC);
    let placed = 0;
    for (let tries = 0; placed < count && tries < count * 8; tries++) {
      const lp = new V3().addScaledVector(fu, gauss(r) * 250).addScaledVector(fv, gauss(r) * 130).addScaledVector(fw, gauss(r) * 34);
      const s = 1.4 + Math.pow(r(), 3.2) * 13;
      if (!clearOf(lp.clone().add(fieldC), s)) continue;
      qu.setFromEuler(new THREE.Euler(r() * 6.28, r() * 6.28, r() * 6.28));
      sc.set(s * (0.7 + r() * 0.6), s * (0.6 + r() * 0.5), s * (0.7 + r() * 0.6));
      rocks.setMatrixAt(placed, m.compose(lp, qu, sc));
      col.setHex(BASALT[(r() * BASALT.length) | 0]);
      if (r() < 0.06) col.setHex(0x8a4026);                  // a few still glowing from an old impact
      rocks.setColorAt(placed, col);
      placed++;
    }
    rocks.count = placed;
    rocks.instanceMatrix.needsUpdate = true;
    if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
    group.add(rocks);
    rocks.userData.axis = fw;
    scene.add(group);
    rocks.userData.group = group;

    makeDust(scene, r);

    // ---- the sun's corona: a glow and long rays around the sun disc ----
    const cb = Billboards();
    cb.add({ pos: new V3(), w: 520, cell: CELL.CORONA, tint: [1, 0.86, 0.62], alpha: 0.9 });
    cb.add({ pos: new V3(), w: 380, cell: CELL.FLARE, tint: [1, 0.95, 0.85], alpha: 0.7 });
    cb.add({ pos: new V3(), w: 1300, cell: CELL.GLOW, tint: [1, 0.7, 0.4], alpha: 0.22 });
    corona = cb.mesh(atlas, { order: -5 });
    scene.add(corona);
  }

  function curveFor(leg, start, startUp, end, endDir) {
    const pts = [start.clone(), start.clone().addScaledVector(startUp, 110)];
    for (const v of leg.via) pts.push(v.clone());
    pts.push(end.clone().addScaledVector(endDir, 90), end.clone());
    return new THREE.CatmullRomCurve3(pts, false, "centripetal");
  }

  // The flight from star `from` to star `to`: { curve, dur, name } or null (index.html then flies the old way).
  function flight(from, to, start, startUp, end, endDir) {
    const leg = ON && built && to === from + 1 ? legs[from] : null;
    if (!leg) return null;
    return { curve: curveFor(leg, start, startUp, end, endDir), dur: leg.dur, name: leg.name };
  }

  const _dir = new V3();
  function update(dt, camera, renderer) {
    if (!stars) return;
    time += dt;
    if (!ON) return;
    // how much of the night sky shows: the stars' opacity, set by js/day-cycle.js (0.9 = all of it)
    skyVis = stars.visible ? Math.min(1, stars.material.opacity / 0.9) : 0;
    markVis = 0.15 + 0.85 * skyVis;                       // landmarks stay faintly visible by day, like the moon
    starMat.uniforms.uOpacity.value = stars.material.opacity;
    starMat.uniforms.uTime.value = time;
    if (renderer) starMat.uniforms.uScale.value = renderer.getPixelRatio();
    if (!built) return;
    far.position.copy(camera.position);
    far.visible = skyVis > 0.01;
    far.material.uniforms.uOpacity.value = skyVis;
    near.material.uniforms.uOpacity.value = markVis;
    hole.material.uniforms.uTime.value = time;
    hole.material.uniforms.uVis.value = markVis;
    hole.quaternion.copy(camera.quaternion);              // always faces the camera
    // the field turns slowly; by day the rocks take on the colour of the haze
    const g = rocks.userData.group;
    g.rotateOnWorldAxis(rocks.userData.axis, dt * 0.012);
    const haze = 0.75 * (1 - skyVis);
    rockMat.color.setScalar(1 - haze);
    if (sceneRef.fog) rockMat.emissive.copy(sceneRef.fog.color).multiplyScalar(haze * 0.85);
    // space dust: only out in space and only at speed (the camera's own velocity, smoothed)
    if (dt > 0) { _v.copy(camera.position).sub(_lastCam).divideScalar(dt); if (_v.length() < 2000) _vel.lerp(_v, Math.min(1, dt * 6)); }
    _lastCam.copy(camera.position);
    const day = typeof DayCycle !== "undefined" ? DayCycle.state : null;
    const sp = day && day.name !== "space" ? day.space || 0 : 0;                   // not on the opening screen
    const fast = sstep(40, 160, _vel.length());
    dust.visible = sp * fast > 0.02;
    if (dust.visible) {
      const u = dust.material.uniforms;
      u.uCam.value.copy(camera.position); u.uVel.value.copy(_vel); u.uOpacity.value = 0.55 * sp * fast;
    }

    // the corona sits on the sun disc whenever the disc shows
    corona.visible = !!(sunDisc && sunDisc.visible);
    if (corona.visible) {
      _dir.copy(sunDisc.position).sub(camera.position).normalize();
      corona.position.copy(camera.position).addScaledVector(_dir, 2500);
      corona.material.uniforms.uOpacity.value = 0.4 + 0.6 * skyVis;
    }
  }

  return {
    REGIONS, makeStars, build, update, flight,
    get on() { return ON && built; },
    get stars() { return stars; },
    get landmarks() { return landmarks; },
    get legs() { return legs; },
    get skyVis() { return skyVis; },
    debug: { get dust() { return dust; }, get atlas() { return atlas; }, get far() { return far; }, get near() { return near; }, get hole() { return hole; }, get rocks() { return rocks; }, get corona() { return corona; } }
  };
})();
