"use strict";

/* ============================================================
   Basalt Mines - star 2 (issues #12 to #17). Story: game-design/four-planets.md.
   Route (arc length `s` along a great circle from the landing, `l` lateral,
   positive to the hero's right), same frame as js/wind-gardens.js:
     s   0        jungle landing with Luigi; three thuds sound from the mountain
     s  10        power glove shrine (hold Punch to charge a Power Punch)
     s  18..28    training yard: cracked basalt boulders, one with a gold vein
     s  30..35    rock spur; a cracked wall closes the only gap (three power punches)
     s  37..50    beetle valley: a basalt beetle, armoured in front
     s  50..56    side grotto behind a cracked wall (l -10..-19), coins
     s  57..100   mine track climbing 9 units, monkeys roll stones down, alcoves for cover
     s 100..118   junction: the beam cart held by a basalt block, Luigi at the switch
     s 112        switch: straight to DK, right to a dead end (l 17 at s 124)
     s 124..136   DK's chamber under a sagging roof; DK holds the last beam
     s 137        rubble DK clears after the rescue; exit tunnel down to daylight
     s 166, 168   the young villain at the launch pad, then the gate; he strikes during the flight (index.html)
   Characters are GLB/glTF models (js/models.js); the parts built here are
   stand-ins that show until a model is installed.
   Load order: Three.js, GameShared, tuning, models, this file, the game script.
   ============================================================ */
const BasaltMines = (() => {
  const V3 = THREE.Vector3;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const band = (s, a, b, w) => smooth(a, a + w, s) * (1 - smooth(b - w, b, s));

  // ---- layout ----
  const LAYOUT = {
    shrine: { s: 10, l: 0 },
    boulders: [{ s: 20, l: -3.6, gold: 0 }, { s: 23, l: 3.8, gold: 5 }, { s: 26.5, l: -0.8, gold: 0 }],
    spur: { s0: 30, s1: 35, open: 4.2, top: 8, wallS: 32.6, wallLayers: 3, layerDepth: 1.2 },
    beetle: { s: 45, l: 0, s0: 37.5, s1: 52, l0: -9, l1: 9 },
    grotto: { s0: 50, s1: 56, l0: -19, l1: -10, wallL: -10, coins: 8 },
    mineS: 57, climbTop: 100, floorTop: 9,
    alcoves: [{ s: 66, side: 1 }, { s: 75, side: -1 }, { s: 84, side: 1 }, { s: 93, side: -1 }],
    monkeys: [{ s: 82, from: 57, to: 80 }, { s: 99, from: 79, to: 97.5 }],
    cart: { s: 103.5 }, block: { s0: 106.2, s1: 108 },
    switchS: 112, luigi: { s: 113.6, l: -5.2 }, lever: { s: 112, l: -3.6 },
    branchEnd: { s: 124, l: 17 },
    chamber: { s0: 124, s1: 136, half: 7 }, dk: { s: 126.8, l: -2.0 }, cartStop: 127.2,
    // the release (issue #155): the post he stands under the crack, where the hero and the brother watch
    luigiWall: { s: 27.6, l: 2.4 }, post: { s: 129.0, l: -1.3 }, watch: { s: 124.6, l: 3.4 }, brotherWatch: { s: 124.2, l: 1.2 },
    // the boulder that fell from the crack onto his legs, half on the track; the cart knocks it to the wall
    boulder: { s: 127.5, l: -0.8, r: 1.3, rest: { s: 130.0, l: -5.4 } }, cartCut: 116,
    slab: { s0: 124.6, s1: 136.6, half: 7.6, bottom: 12.9, top: 15 },
    rubble: { s0: 136.6, s1: 138.2 },
    pad: { s: 165.5, l: 0 }, jr: { s: 167.5, l: 3.5 }, gate: { s: 169, l: 0 },
    edgeL: 46,
    checkpoints: [
      { name: "landing", s: 0, l: 0 },
      { name: "training", s: 15, l: 0 },
      { name: "valley", s: 37, l: 0 },
      { name: "mine", s: 57.5, l: 0 },
      { name: "junction", s: 101, l: 0 },
      { name: "chamber", s: 121, l: 0 },
      { name: "exit", s: 140, l: 0 }
    ]
  };

  // ---- sphere frame ----
  let R = 150, center = new V3(), N = new V3(0, 1, 0), T = new V3(0, 0, 1), B = new V3(1, 0, 0);
  let bio = null;   // deserts, mountains and plains off the route (js/biomes.js, issue #93)
  function configure(def) {
    R = def.radius; center = def.center.clone();
    N = def.spawnDir.clone().normalize();
    T = GameShared.projectTangent(new V3(0, 0, 1), N);
    B = new V3().crossVectors(T, N).normalize();
    bio = typeof Biomes !== "undefined" ? Biomes.make("mines", { R, dirAt, coordsOf, base: routeH }) : null;
  }
  function dirAt(s, l, out) {
    const a = s / R, c = l / R, ca = Math.cos(c);
    return (out || new V3()).set(0, 0, 0)
      .addScaledVector(N, Math.cos(a) * ca).addScaledVector(T, Math.sin(a) * ca).addScaledVector(B, Math.sin(c));
  }
  function coordsOf(dir) { return { s: Math.atan2(dir.dot(T), dir.dot(N)) * R, l: Math.asin(clamp(dir.dot(B), -1, 1)) * R }; }
  function localPos(s, l, h) { return dirAt(s, l).multiplyScalar(R + (h || 0)); }
  function worldPos(s, l, h) { return localPos(s, l, h).add(center); }
  function frameAt(dir) { const f = GameShared.projectTangent(T, dir); const r = new V3().crossVectors(f, dir).normalize(); return { r, u: dir, f }; }
  function put(obj, s, l, h) {          // local +X right, +Y up, +Z back toward the landing (-s)
    const dir = dirAt(s, l), fr = frameAt(dir);
    obj.position.copy(dir).multiplyScalar(R + (h || 0));
    obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(fr.r, fr.u, fr.f.clone().negate()));
    return obj;
  }
  const _c = new V3();
  function coordsAt(pos) { return coordsOf(_c.copy(pos).sub(center).normalize()); }
  function heightAt(pos) { return pos.distanceTo(center) - R; }

  // ---- terrain: one function for the mesh, the physics and the camera ----
  function floorH(s) {
    if (s < 58) return 0;
    if (s < 100) return LAYOUT.floorTop * smooth(58, 100, s);
    if (s < 118) return LAYOUT.floorTop;
    if (s < 137) return LAYOUT.floorTop - 2 * smooth(118, 134, s);
    return (LAYOUT.floorTop - 2) * (1 - smooth(139, 161, s));
  }
  function mountain(s, l) {
    const m = 26 * band(s, 43, 154, 3.5) * (1 - smooth(37, 42, Math.abs(l)));
    if (m <= 0) return 0;
    return m + (1.6 * Math.sin(s * 0.21 + l * 0.13) + 1.1 * Math.sin(l * 0.31 - s * 0.17)) * Math.min(1, m / 6);
  }
  function spur(s, l) {
    const sp = LAYOUT.spur;
    return sp.top * band(s, sp.s0, sp.s1, 1.4) * smooth(sp.open, sp.open + 0.9, Math.abs(l));
  }
  // half width of the open floor at s, on one side (side = sign of l)
  function halfWidth(s, side) {
    if (s < 43) return 99;
    if (s < 56) return 10;
    if (s < 58.5) return 10 - 5.5 * smooth(56, 58.5, s);
    if (s < 100) {
      let w = 4.5;
      for (const a of LAYOUT.alcoves) if (a.side === side) w = Math.max(w, 4.5 + 4 * band(s, a.s - 2.6, a.s + 2.6, 0.8));
      return w;
    }
    if (s < 117) return 4.5 + 5.5 * smooth(99, 102, s);
    if (s < 124) return 5;
    if (s < 136.6) return LAYOUT.chamber.half;
    return 4.5;
  }
  // the dead-end branch: a curve from the switch to the bumper
  function branchPoint(u) {
    const be = LAYOUT.branchEnd, s0 = LAYOUT.switchS;
    return { s: s0 + (be.s - s0) * u, l: be.l * smooth(0, 1, u) };
  }
  function branchDist(s, l) {
    if (s < 110 || s > 127 || l < -4 || l > 21) return 99;
    let best = 99;
    for (let i = 0; i <= 24; i++) { const p = branchPoint(i / 24); best = Math.min(best, Math.hypot(s - p.s, l - p.l)); }
    return best;
  }
  function openness(s, l) {
    const side = l < 0 ? -1 : 1;
    let o = 1 - smooth(halfWidth(s, side) - 0.4, halfWidth(s, side) + 0.8, Math.abs(l));
    const bd = branchDist(s, l);
    if (bd < 5) o = Math.max(o, 1 - smooth(2.8, 4, bd));
    const g = LAYOUT.grotto;
    if (s > g.s0 - 1 && s < g.s1 + 1 && l > g.l0 - 1 && l < g.l1 + 1)
      o = Math.max(o, band(s, g.s0, g.s1, 1) * band(l, g.l0, g.l1 + 0.6, 1));
    return o;
  }
  // the ground of the route, then the land around it (zero inside the play belt)
  function terrainH(s, l) { return routeH(s, l) + (bio ? bio.height(s, l) : 0); }
  function routeH(s, l) {
    const base = mountain(s, l) + spur(s, l);
    const f = floorH(s);
    if (s < 43) return base;                // jungle and the spur: no carving
    const o = openness(s, l);
    return base + (f - base) * o;
  }
  // steep ground (mountain and spur flanks) cannot be walked up and is slid down
  function slopeAt(s, l) {
    const e = 0.35;
    const gs = (terrainH(s + e, l) - terrainH(s - e, l)) / (2 * e), gl = (terrainH(s, l + e) - terrainH(s, l - e)) / (2 * e);
    return { mag: Math.hypot(gs, gl), gs, gl };
  }

  // ---- solids: boxes (s0..s1, l0..l1) or columns (cs, cl, r), heights above the base sphere ----
  const solids = [];
  function addSolid(o) { solids.push(o); return o; }
  const breakables = [];      // cracked rock: gone after a power punch
  for (const b of LAYOUT.boulders) breakables.push({ kind: "boulder", gold: b.gold, s: b.s, l: b.l, h: 1.1,
    solid: addSolid({ cs: b.s, cl: b.l, r: 1.25, bottom: 0, top: 2.2 }) });
  const sp = LAYOUT.spur;
  // Three full-height slabs; one solid always covers the unbroken depth.
  const wallFront = sp.wallS - sp.wallLayers * sp.layerDepth / 2;
  const spurWall = { kind: "wall", gold: 0, s: sp.wallS, l: 0, h: 2.2, broken: 0, layers: [], cracks: [],
    solid: addSolid({ s0: wallFront, s1: sp.wallS + sp.wallLayers * sp.layerDepth / 2,
      l0: -sp.open - 0.4, l1: sp.open + 0.4, bottom: 0, top: sp.top }) };
  breakables.push(spurWall);
  const gr = LAYOUT.grotto;
  breakables.push({ kind: "grotto", gold: 0, s: (gr.s0 + gr.s1) / 2, l: gr.wallL, h: 2.2,
    solid: addSolid({ s0: gr.s0 - 0.5, s1: gr.s1 + 0.5, l0: gr.wallL - 0.5, l1: gr.wallL + 0.5, bottom: 0, top: 6 }) });
  const blockSolid = addSolid({ s0: LAYOUT.block.s0, s1: LAYOUT.block.s1, l0: -1.2, l1: 1.2, bottom: LAYOUT.floorTop - 1, top: LAYOUT.floorTop + 2 });
  breakables.push({ kind: "block", gold: 0, s: (LAYOUT.block.s0 + LAYOUT.block.s1) / 2, l: 0, h: LAYOUT.floorTop + 1, solid: blockSolid });
  const shrineSolid = addSolid({ cs: LAYOUT.shrine.s, cl: LAYOUT.shrine.l, r: 0.9, bottom: 0, top: 0.5 });
  const cartSolid = addSolid({ cs: LAYOUT.cart.s, cl: 0, r: 1.45, bottom: LAYOUT.floorTop - 1, top: LAYOUT.floorTop + 2.1 });
  const dkSolid = addSolid({ cs: LAYOUT.dk.s, cl: LAYOUT.dk.l, r: 1.5, bottom: 5, top: floorH(LAYOUT.dk.s) + 3.2 });
  const boulderSolid = addSolid({ cs: LAYOUT.boulder.s, cl: LAYOUT.boulder.l, r: 1.2, bottom: 5, top: floorH(LAYOUT.boulder.s) + 2.2 });
  const postSolid = addSolid({ cs: LAYOUT.post.s, cl: LAYOUT.post.l, r: 0.35, bottom: 5, top: LAYOUT.slab.bottom, gone: true });
  const sl = LAYOUT.slab;
  const slabSolid = addSolid({ s0: sl.s0, s1: sl.s1, l0: -sl.half, l1: sl.half, bottom: sl.bottom, top: sl.top });
  const rubbleSolid = addSolid({ s0: LAYOUT.rubble.s0, s1: LAYOUT.rubble.s1, l0: -5, l1: 5, bottom: 0, top: 13 });
  addSolid({ cs: LAYOUT.lever.s, cl: LAYOUT.lever.l, r: 0.45, bottom: 0, top: LAYOUT.floorTop + 1.0 });

  const STEP = 0.65;
  function inFoot(o, s, l) {
    if (o.r !== undefined) return Math.hypot(s - o.cs, l - o.cl) < o.r;
    return s >= o.s0 && s <= o.s1 && l >= o.l0 && l <= o.l1;
  }
  const _u = new V3();
  // ---- tree trunks: decorative trees near the walkable belt block like the other solids ----
  // (issue #20: the dinosaur used to walk through them). Kept in buckets along s, so a query only
  // looks at the trees around it. Trees right next to a coin get no collider, so a coin is never blocked.
  const treeGrid = new Map(), TREE_CELL = 4;
  let treeList = [];
  function registerTrees(trunkR, reachL, coinSpots) {
    treeGrid.clear();
    for (const t of treeList) {
      if (Math.abs(t.l) > reachL) continue;
      const r = trunkR * t.k;
      if (coinSpots.some(c => Math.hypot(c.s - t.s, c.l - t.l) < r + 1.4)) continue;
      const key = Math.floor(t.s / TREE_CELL);
      if (!treeGrid.has(key)) treeGrid.set(key, []);
      treeGrid.get(key).push({ s: t.s, l: t.l, r });
    }
  }
  function treeAt(s, l) {
    const key = Math.floor(s / TREE_CELL);
    for (let d = -1; d <= 1; d++) { const b = treeGrid.get(key + d); if (b) for (const t of b) if (Math.hypot(s - t.s, l - t.l) < t.r) return true; }
    return false;
  }

  function query(pos, curH) {
    _u.copy(pos).sub(center).normalize();
    const c = coordsOf(_u);
    let ground = terrainH(c.s, c.l), blocked = false;
    if (ground > curH + STEP) blocked = true;
    else if (ground > curH + 0.2 && slopeAt(c.s, c.l).mag > 1.25) blocked = true;    // too steep to walk up
    if (treeAt(c.s, c.l)) blocked = true;
    for (const o of solids) {
      if (o.gone || !inFoot(o, c.s, c.l)) continue;
      if (o.top <= curH + STEP) { if (o.top > ground) ground = o.top; }
      else if (o.bottom < curH + 1.6) blocked = true;
    }
    return { radius: R + ground, blocked, s: c.s, l: c.l, void: false };
  }
  function drift() { return new V3(); }

  // ---- terrain mesh ----
  const STRIP = { s0: -22, s1: 178, maxL: 64, hideS0: -18, hideS1: 174, hideL: 59, ds: 0.6, rows: 141 };
  const inHide = (c) => c.s > STRIP.hideS0 && c.s < STRIP.hideS1 && Math.abs(c.l) < STRIP.hideL;
  function shapeGround(geo) {
    const pos = geo.attributes.position, v = new V3();
    for (let i = 0; i < pos.count; i++) {
      v.set(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
      const c = coordsOf(v);
      v.multiplyScalar(R + (inHide(c) ? -45 : terrainH(c.s, c.l)));
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    pos.needsUpdate = true;
  }
  function smoothGround(geo, tint) {
    const pos = geo.attributes.position, col = geo.attributes.color, v = new V3(), c = new THREE.Color();
    const nrm = new Float32Array(pos.count * 3);
    const n = new V3();
    for (let i = 0; i < pos.count; i++) {
      v.set(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
      (bio ? bio.normal(v, n) : v).toArray(nrm, i * 3);
      tint(v, c); col.setXYZ(i, c.r, c.g, c.b);
    }
    geo.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
    col.needsUpdate = true;
  }
  function wantsSmooth() { return true; }
  function exitDir() { return dirAt(LAYOUT.gate.s, LAYOUT.gate.l); }

  // ============================================================
  // build
  // ============================================================
  const S = {};
  const colliders = [];
  let group = null, planet = null, H = null, env = null;
  const kitGeo = new Map(), kitMat = new Map(), mergeMats = new Set();
  const kitSurface = {
    0x4f4a5a: "stone", 0x48434f: "stone", 0x3f3b49: "stone", 0x433e4c: "stone",
    0x524a59: "stone", 0x635367: "stone", 0x3e4655: "stone",  // the three spur wall slabs
    0x9a7046: "timber", 0x6e4c2c: "timber", 0x5a3e26: "timber", 0x8a6a40: "timber", 0xc8955a: "timber",
    0x5a5566: "masonry", 0x5a5f78: "masonry"
  };
  function kitGeometry(key, make) { let g = kitGeo.get(key); if (!g) { g = make(); kitGeo.set(key, g); } return g; }
  function kitMaterial(color, opts) {
    if (color && color.isMaterial) return color;
    const key = color + (opts ? JSON.stringify(opts) : "");
    let m = kitMat.get(key); if (!m) { m = Grain.surface(H.mat(color, opts), kitSurface[color]); kitMat.set(key, m); mergeMats.add(m); } return m;
  }
  function box(w, h, d, color, opts) { return new THREE.Mesh(kitGeometry("b" + w + "," + h + "," + d, () => new THREE.BoxGeometry(w, h, d)), kitMaterial(color, opts)); }
  function cyl(rt, rb, h, seg, color, opts) { seg = seg || 10; return new THREE.Mesh(kitGeometry("c" + rt + "," + rb + "," + h + "," + seg, () => new THREE.CylinderGeometry(rt, rb, h, seg)), kitMaterial(color, opts)); }
  function ball(r, color, opts, w, hh) { return new THREE.Mesh(kitGeometry("s" + r + "," + (w || 12), () => new THREE.SphereGeometry(r, w || 12, hh || 9)), kitMaterial(color, opts)); }
  function add(parent, obj, x, y, z) { obj.position.set(x || 0, y || 0, z || 0); parent.add(obj); return obj; }
  // a box from a to b (both in the group frame, relative to the planet centre), w wide and t thick,
  // its "up" kept close to the planet's radial direction
  function beamBetween(a, b, w, t, color) {
    const d = new V3().subVectors(b, a), len = d.length();
    const m = box(w, t, +len.toFixed(2), color);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    const z = d.clone().normalize(), upv = m.position.clone().normalize();
    const x = new V3().crossVectors(upv, z).normalize(), y = new V3().crossVectors(z, x);
    m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    group.add(m);
    return m;
  }

  // materials that change at night (glow) or show cracks
  let crackMat = null, lampMat = null, goldMat = null, coinMat = null;

  // ---- the ground strip: jungle, basalt flanks, mine floor ----
  function buildStrip() {
    const cols = Math.round((STRIP.s1 - STRIP.s0) / STRIP.ds) + 1, rows = STRIP.rows;
    const pos = new Float32Array(cols * rows * 3), colA = new Float32Array(cols * rows * 3);
    const basalt = [0x4a4655, 0x55505f, 0x3f3b49, 0x5d5866, 0x47424f].map(h => new THREE.Color(h));
    const floorC = new THREE.Color(0x7a6650), gravel = new THREE.Color(0x8a7a66), moss = new THREE.Color(0x3d7436), c = new THREE.Color(), g = new THREE.Color(), v = new V3();
    let n = 0;
    for (let j = 0; j < rows; j++) {
      const u = j / (rows - 1) * 2 - 1;
      const l = Math.sign(u) * Math.pow(Math.abs(u), 1.5) * STRIP.maxL;
      for (let i = 0; i < cols; i++, n++) {
        const s = STRIP.s0 + i * STRIP.ds;
        const h = terrainH(s, l);
        localPos(s, l, h).toArray(pos, n * 3);
        const f = floorH(s), rise = h - f;
        const o = s >= 43 ? openness(s, l) : 0;
        H.tint(dirAt(s, l, v), g);
        if (o > 0.6 && s >= 55) {                      // mine floor: packed earth, gravel along the track
          c.copy(floorC).lerp(gravel, Math.abs(l) < 1.6 ? 0.6 : 0.1).multiplyScalar(0.92 + 0.08 * Math.sin(s * 2.1 + l * 1.3));
        } else if (h > 1.2) {                          // basalt: bands by height, moss on the top
          const band = Math.floor((h + 0.8 * Math.sin(l * 0.4 + s * 0.3)) / 2.2);
          c.copy(basalt[((band % basalt.length) + basalt.length) % basalt.length]);
          c.multiplyScalar(0.93 + 0.07 * Math.sin(s * 0.9 + band));
          const top = mountain(s, l) > 20 || (spur(s, l) > 7.5 && s < 43);
          if (top && rise > 9) c.lerp(moss, 0.75);
        } else c.copy(g);
        c.toArray(colA, n * 3);
      }
    }
    const idx = [];
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
      const a = j * cols + i, b = a + 1, d = a + cols, e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(colA, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const nrm = geo.attributes.normal;
    if (nrm.getX(0) * pos[0] + nrm.getY(0) * pos[1] + nrm.getZ(0) * pos[2] < 0) {
      for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; }
      geo.setIndex(idx); geo.computeVertexNormals();
    }
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    Grain.apply(m.material);
    m.userData.noCast = true;
    group.add(m);
  }

  // ---- jungle: trees, ferns, basalt columns (instanced) ----
  function placeInstanced(geo, mat, list) {
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), spin = new THREE.Quaternion(), sc = new V3(), up = new V3(0, 1, 0);
    list.forEach((p, i) => {
      const dir = dirAt(p.s, p.l);
      q.setFromUnitVectors(up, dir); spin.setFromAxisAngle(up, p.rot || 0); q.multiply(spin);
      sc.set(p.k, p.k * (p.ky || 1), p.k);
      mtx.compose(dir.clone().multiplyScalar(R + p.h), q, sc);
      im.setMatrixAt(i, mtx);
      if (p.color && im.setColorAt) im.setColorAt(i, p.color);
    });
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    group.add(im);
    return im;
  }
  function onRoute(s, l) {
    if (Math.abs(l) < 7.5 && s > -16 && s < 58) return true;
    if (Math.hypot(s, l) < 9) return true;
    return false;
  }
  function buildJungle(rand) {
    const trees = [], ferns = [], cols = [];
    const n = Math.round(260 * QUALITY.grass + 60);
    for (let i = 0; i < n * 3 && trees.length < n; i++) {
      const s = -20 + rand() * 200, l = (rand() * 2 - 1) * 62;
      const h = terrainH(s, l);
      if (onRoute(s, l) || h > 1.5 || (s > 42 && Math.abs(l) < 44) || Math.abs(l) > 60 && s > -16 && s < 174) continue;
      trees.push({ s, l, h: h - 0.1, k: 0.9 + rand() * 1.3, ky: 0.9 + rand() * 0.6, rot: rand() * 6.28 });
    }
    // a ring of jungle just outside the strip too, so the edge of the walkable belt reads as forest
    for (let i = 0; i < 160; i++) {
      const s = -20 + rand() * 200, l = (rand() < 0.5 ? -1 : 1) * (47 + rand() * 13);
      if (terrainH(s, l) > 1.5) continue;
      trees.push({ s, l, h: terrainH(s, l) - 0.1, k: 1.3 + rand() * 1.2, ky: 1 + rand() * 0.5, rot: rand() * 6.28 });
    }
    const nf = Math.round(900 * QUALITY.grass);
    for (let i = 0; i < nf * 3 && ferns.length < nf; i++) {
      const s = -20 + rand() * 200, l = (rand() * 2 - 1) * 58;
      const h = terrainH(s, l);
      if (h > 0.8 || Math.abs(l) < 3.2 && s < 58 || (s > 43 && openness(s, l) > 0.15)) continue;
      if (Math.hypot(s - LAYOUT.shrine.s, l) < 2.5) continue;
      const g = new THREE.Color().setHSL(0.27 + rand() * 0.07, 0.55, 0.28 + rand() * 0.12);
      ferns.push({ s, l, h: h - 0.05, k: 0.45 + rand() * 0.55, rot: rand() * 6.28, color: g });
    }
    for (let i = 0; i < 260; i++) {                    // basalt columns on the flanks and in the valley
      const s = 30 + rand() * 135, l = (rand() * 2 - 1) * 44;
      const h = terrainH(s, l);
      if (s > 56 && openness(s, l) > 0.2) continue;
      if (s < 56 && Math.abs(l) < 6) continue;
      if (Math.abs(s - LAYOUT.spur.wallS) < 3 && Math.abs(l) < 8) continue;
      const g = LAYOUT.grotto;
      if (s > g.s0 - 2 && s < g.s1 + 2 && l > g.l0 - 2 && l < g.l1 + 3) continue;
      if (h < 0.5 && !(s > 36 && s < 56)) continue;
      cols.push({ s, l, h: h - 0.4, k: 0.7 + rand() * 0.8, ky: 1 + rand() * 2.2, rot: rand() * 6.28,
        color: new THREE.Color(0x4a4655).multiplyScalar(0.85 + rand() * 0.3) });
    }
    treeList = trees;
    const trunkG = new THREE.CylinderGeometry(0.22, 0.34, 4.2, 6); trunkG.translate(0, 2.1, 0);
    const crownG = new THREE.IcosahedronGeometry(1.7, 0); crownG.scale(1.25, 0.7, 1.25); crownG.translate(0, 4.6, 0);
    const crown2 = new THREE.IcosahedronGeometry(1.2, 0); crown2.scale(1.1, 0.8, 1.1); crown2.translate(0.6, 5.5, -0.3);
    const fernG = new THREE.ConeGeometry(0.55, 0.9, 5, 1, true); fernG.translate(0, 0.45, 0);
    const colG = new THREE.CylinderGeometry(0.8, 0.85, 2, 6); colG.translate(0, 1, 0);
    placeInstanced(trunkG, Grain.surface(H.mat(0x6b4a2e), "bark"), trees);
    placeInstanced(crownG, Grain.surface(H.mat(0x2f7a35), "foliage"), trees);
    placeInstanced(crown2, Grain.surface(H.mat(0x3c9440), "foliage"), trees);
    const fm = Grain.surface(H.mat(0xffffff, { side: THREE.DoubleSide }), "foliage"); fm.userData.noCastAll = true;
    const fi = placeInstanced(fernG, fm, ferns); fi.userData.noCast = true;
    placeInstanced(colG, Grain.surface(H.mat(0xffffff, { roughness: 0.8 }), "stone"), cols);
  }

  // ---- cracked basalt: a dark rock with glowing orange cracks; gold veins for the rich ones ----
  function crackLines(parent, w, h, d, n, seed) {
    let sd = seed;
    const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < n; i++) {
      const c = box(0.08, 0.6 + r() * h * 0.5, 0.08, crackMat);
      c.position.set((r() - 0.5) * w * 0.8, h * (0.2 + r() * 0.6), d / 2 + 0.01);
      c.rotation.z = (r() - 0.5) * 1.6;
      parent.add(c);
      const c2 = c.clone(); c2.position.z = -d / 2 - 0.01; c2.rotation.z = -c.rotation.z; parent.add(c2);
    }
  }
  function buildBreakables() {
    for (const b of breakables) {
      const g = new THREE.Group();
      if (b.kind === "boulder") {
        const rock = add(g, new THREE.Mesh(kitGeometry("boulder", () => new THREE.DodecahedronGeometry(1.25, 0)), kitMaterial(0x4f4a5a)), 0, 1.05, 0);
        rock.scale.set(1, 0.9, 1);
        for (let k = 0; k < 4; k++) {
          const c = add(g, box(0.09, 0.9, 0.09, crackMat), Math.sin(k * 1.7) * 0.6, 1.1 + Math.cos(k * 2.3) * 0.3, 0);
          c.rotation.set(k * 0.8, k * 1.57, 0.5 * Math.sin(k));
          c.translateZ(1.05);
        }
        if (b.gold) for (let k = 0; k < 5; k++) {
          const v = add(g, box(0.22, 0.12, 0.5, goldMat), Math.sin(k * 2.1) * 0.5, 0.7 + k * 0.2, 0);
          v.rotation.y = k * 1.25; v.translateZ(1.05);
        }
        group.add(put(g, b.s, b.l, terrainH(b.s, b.l)));
      } else if (b.kind === "wall") {
        const across = 2 * (sp.open + 0.4);
        const colors = [0x524a59, 0x635367, 0x3e4655];
        b.layers = []; b.cracks = [];
        for (let i = 0; i < sp.wallLayers; i++) {
          const layer = new THREE.Group(), cracks = new THREE.Group();
          // +Z faces the approach; the rear slabs are revealed as the front ones break.
          layer.position.z = (sp.wallLayers / 2 - i - 0.5) * sp.layerDepth;
          add(layer, box(across, sp.top, sp.layerDepth - 0.02, colors[i]), 0, sp.top / 2, 0);
          crackLines(cracks, across, sp.top, sp.layerDepth, 9, [7, 17, 29][i]);
          layer.add(cracks); g.add(layer);
          b.layers.push(layer); b.cracks.push(cracks);
        }
        group.add(put(g, b.s, b.l, -0.05));
        refreshSpurWall();
      } else if (b.kind === "grotto") {
        const across = LAYOUT.grotto.s1 - LAYOUT.grotto.s0 + 1;
        const wall = add(g, box(across, 5, 1.2, 0x48434f), 0, 2.5, 0);
        wall.rotation.y = Math.PI / 2;
        const holder = new THREE.Group(); holder.rotation.y = wall.rotation.y; g.add(holder);
        crackLines(holder, across, 5, 1.2, 9, 11);
        for (let k = 0; k < 6; k++) {
          const v = add(holder, box(0.3, 0.14, 0.14, goldMat), (k - 2.5) * 0.9, 1 + (k % 3) * 1.1, 0.62);
          v.rotation.z = k * 0.7;
        }
        group.add(put(g, b.s, b.l, terrainH(b.s, b.l) - 0.05));
      } else if (b.kind === "block") {
        add(g, box(2.4, 2.1, 1.8, 0x3f3b49), 0, 1.05, 0);
        crackLines(g, 2.4, 2.1, 1.8, 5, 3);
        group.add(put(g, b.s, b.l, LAYOUT.floorTop));
        colliders.push(g);
      }
      b.mesh = g;
    }
  }

  // ---- mine: portal, timber frames with lamps, rails, alcove props ----
  function railLine(points, step) {
    // two rails and sleepers along a list of {s, l} points (heights from floorH)
    const sleepers = [];
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i], b = points[i + 1];
      const ds = b.s - a.s, dl = b.l - a.l, len = Math.hypot(ds, dl), ns = -dl / len, nl = ds / len;
      for (const side of [-0.62, 0.62]) {
        const pa = localPos(a.s + ns * side, a.l + nl * side, floorH(a.s) + 0.22);
        const pb = localPos(b.s + ns * side, b.l + nl * side, floorH(b.s) + 0.22);
        beamBetween(pa, pb, 0.1, 0.12, 0x6d6a72);
      }
    }
    let acc = 0;
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i], b = points[i + 1], len = Math.hypot(b.s - a.s, b.l - a.l);
      for (; acc < len; acc += step) {
        const k = acc / len, s = a.s + (b.s - a.s) * k, l = a.l + (b.l - a.l) * k;
        sleepers.push({ s, l, h: floorH(s) + 0.06, k: 1, rot: Math.atan2(b.l - a.l, b.s - a.s) });
      }
      acc -= len;
    }
    return sleepers;
  }
  function buildMine() {
    const wood = 0x9a7046, darkWood = 0x6e4c2c;
    // portal at the mine entrance
    const portal = new THREE.Group();
    add(portal, box(0.7, 6.2, 0.7, darkWood), -5, 3.1, 0);
    add(portal, box(0.7, 6.2, 0.7, darkWood), 5, 3.1, 0);
    add(portal, box(11.6, 0.8, 0.9, wood), 0, 6.3, 0);
    add(portal, box(3.6, 1.2, 0.2, 0x3a2a1c), 0, 7.3, 0.2);
    group.add(put(portal, 57.2, 0, floorH(57.2)));
    // timber frames along the climb, the junction and the exit; a lamp on every second one
    const frameAt = [];
    for (let s = 61; s < 99; s += 6) frameAt.push(s);
    frameAt.push(LAYOUT.monkeys[0].s, LAYOUT.monkeys[1].s, 120, 140, 146, 152);
    let lamp = 0;
    for (const s of frameAt) {
      const hw = Math.min(halfWidth(s, 1), halfWidth(s, -1)) + 0.2, f = floorH(s);
      const fr = new THREE.Group();
      add(fr, box(0.5, 7.4, 0.5, darkWood), -hw, 3.7, 0);
      add(fr, box(0.5, 7.4, 0.5, darkWood), hw, 3.7, 0);
      add(fr, box(2 * hw + 0.8, 0.55, 0.6, wood), 0, 7.3, 0);
      if (lamp++ % 2 === 0) { add(fr, box(0.08, 0.5, 0.08, 0x2a2a30), hw - 0.6, 6.8, 0.35); add(fr, ball(0.22, lampMat, null, 8, 6), hw - 0.6, 6.45, 0.35); }
      group.add(put(fr, s, 0, f));
    }
    // rails: the main line from the entrance to DK's chamber, and the dead-end branch
    const main = [];
    for (let s = LAYOUT.mineS + 0.5; s <= 128.6; s += 1.5) main.push({ s, l: 0 });
    const branch = [];
    for (let i = 0; i <= 14; i++) branch.push(branchPoint(i / 14));
    const sleepers = railLine(main, 0.9).concat(railLine(branch, 0.9));
    placeInstanced(new THREE.BoxGeometry(0.34, 0.12, 2.0), kitMaterial(0x5a3e26), sleepers.map(p => Object.assign(p, { rot: p.rot + Math.PI / 2 })));
    // bumpers at both track ends
    for (const p of [{ s: 128.8, l: 0, rot: 0 }, { s: LAYOUT.branchEnd.s + 0.5, l: LAYOUT.branchEnd.l, rot: 0 }]) {
      const b = new THREE.Group();
      add(b, box(2.2, 1.1, 0.5, 0x8a2a20), 0, 0.8, 0);
      add(b, box(0.3, 1.2, 0.3, darkWood), -0.9, 0.6, -0.4); add(b, box(0.3, 1.2, 0.3, darkWood), 0.9, 0.6, -0.4);
      group.add(put(b, p.s, p.l, floorH(p.s)));
    }
    // the alcoves: a crate and a lantern post in each, so they read as places to stand
    for (const a of LAYOUT.alcoves) {
      const g = new THREE.Group();
      add(g, box(1.1, 1.0, 1.1, 0x8a6a40), 1.3 * a.side, 0.5, 1.2);
      add(g, box(0.15, 2.4, 0.15, darkWood), 1.6 * a.side, 1.2, -1.4);
      add(g, ball(0.2, lampMat, null, 8, 6), 1.6 * a.side, 2.5, -1.4);
      group.add(put(g, a.s, a.side * 6.7, floorH(a.s)));
    }
    // dead-end sign: a red cross by the branch tunnel mouth
    const sign = new THREE.Group();
    add(sign, box(0.15, 2.2, 0.15, darkWood), 0, 1.1, 0);
    const x1 = add(sign, box(1.2, 0.22, 0.1, 0xc8302a), 0, 2.2, 0); x1.rotation.z = 0.7;
    const x2 = add(sign, box(1.2, 0.22, 0.1, 0xc8302a), 0, 2.2, 0); x2.rotation.z = -0.7;
    group.add(put(sign, 119.5, 11.5, floorH(119.5)));
    // DK's chamber: the sagging roof slab with a crack line
    const slab = new THREE.Group();
    const sl = LAYOUT.slab;
    const sm = add(slab, box(sl.s1 - sl.s0, sl.top - sl.bottom, 2 * sl.half, 0x433e4c), 0, (sl.top - sl.bottom) / 2, 0);
    sm.rotation.y = Math.PI / 2;
    for (let k = 0; k < 4; k++) add(slab, box(0.1, 0.12, 2.4, crackMat), -1.5 + k, 0.02, (k - 1.5) * 0.8).rotation.y = 0.4 * k;
    group.add(put(slab, (sl.s0 + sl.s1) / 2, 0, sl.bottom));
    colliders.push(slab);
    S.slabMesh = slab;
    // rubble that closes the exit until DK clears it
    const rub = new THREE.Group();
    for (let k = 0; k < 9; k++) {
      const r = add(rub, new THREE.Mesh(kitGeometry("boulder", () => new THREE.DodecahedronGeometry(1.25, 0)), kitMaterial(0x4f4a5a)), (k % 3 - 1) * 3, 1.0 + Math.floor(k / 3) * 1.9, (k % 2) * 0.3);
      r.scale.setScalar(1.1 + 0.3 * Math.sin(k * 3.1));
      r.userData.home = r.position.clone();
    }
    group.add(put(rub, (LAYOUT.rubble.s0 + LAYOUT.rubble.s1) / 2, 0, floorH(LAYOUT.rubble.s0)));
    colliders.push(rub);
    S.rubbleMesh = rub;
    // launch pad on the far side
    const pad = new THREE.Group();
    add(pad, cyl(3.2, 3.6, 0.5, 20, 0x5a5f78), 0, 0.25, 0);
    add(pad, cyl(2.4, 2.4, 0.08, 20, 0x8fd8ff, { emissive: 0x38c6ff, emissiveIntensity: 0.6 }), 0, 0.54, 0);
    group.add(put(pad, LAYOUT.pad.s, LAYOUT.pad.l, 0));
  }

  // ---- the power glove shrine ----
  function buildShrine() {
    const g = new THREE.Group();
    add(g, cyl(0.9, 1.05, 0.5, 8, 0x5a5566), 0, 0.25, 0);
    const glove = new THREE.Group(); glove.position.y = 1.5; g.add(glove);
    add(glove, ball(0.36, 0xffb030, { emissive: 0xff7a10, emissiveIntensity: 0.8, flatShading: false }, 14, 10), 0, 0, 0).scale.set(1, 0.85, 1.15);
    add(glove, cyl(0.26, 0.3, 0.32, 10, 0xffffff, { emissive: 0xffd080, emissiveIntensity: 0.4 }), 0, -0.05, -0.42).rotation.x = Math.PI / 2;
    const halo = new THREE.Mesh(new THREE.SphereGeometry(0.9, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false }));
    glove.add(halo);
    g.add(H.makeBeam(0xffa040, 40));
    group.add(put(g, LAYOUT.shrine.s, LAYOUT.shrine.l, 0));
    S.glove = glove; S.shrine = g;
  }

  // ---- coins ----
  const coins = [];
  function makeCoin(s, l, h, hidden) {
    const c = new THREE.Mesh(kitGeometry("coin", () => { const g = new THREE.CylinderGeometry(0.42, 0.42, 0.1, 16); g.rotateX(Math.PI / 2); return g; }), coinMat);
    const holder = new THREE.Group(); holder.add(c); c.position.y = 1.0;
    group.add(put(holder, s, l, h));
    const e = { s, l, h, holder, spin: c, taken: false, hidden: !!hidden, base: { s, l, h } };
    holder.visible = !hidden;
    coins.push(e);
    return e;
  }
  function buildCoins() {
    const g = LAYOUT.grotto;
    for (let k = 0; k < g.coins; k++) makeCoin(g.s0 + 1 + (k % 4) * 1.3, g.l0 + 2.5 + Math.floor(k / 4) * 2.6, 0, false);
    // the gold-vein boulder and the beetle drop theirs when they break
    S.veinCoins = [];
    for (let k = 0; k < 5; k++) S.veinCoins.push(makeCoin(23 + Math.cos(k * 1.26) * 1.6, 3.8 + Math.sin(k * 1.26) * 1.6, 0, true));
    S.beetleCoins = [];
    for (let k = 0; k < 3; k++) S.beetleCoins.push(makeCoin(0, 0, 0, true));
  }

  // ---- characters: stand-ins under GLB slots (js/models.js) ----
  function withModel(id, parent, keep, opts) {
    const stand = new THREE.Group(); stand.name = "stand-in";
    for (const c of parent.children.slice()) if (!keep.includes(c)) stand.add(c);
    parent.add(stand);
    return Models.load(id, parent, stand, opts);
  }
  // the characters themselves are built in js/characters.js (original designs)
  function makeLuigi() { return Characters.brother({ height: 1.9, lantern: true, lit: true }); }
  function makeDK() { return Characters.bigApe(); }
  function makeBeetle() { return Characters.basaltBeetle({ crackMat }); }
  function makeMonkey() { return Characters.mineMonkey(); }
  function makeJr() { return Characters.youngVillain(); }

  // ---- night / glow materials ----
  function makeMaterials() {
    crackMat = H.mat(0xff8a30, { emissive: 0xff6010, emissiveIntensity: 0.9 }); mergeMats.add(crackMat);
    lampMat = H.mat(0xffe9a0, { emissive: 0xffc860, emissiveIntensity: 1.2 }); mergeMats.add(lampMat);
    goldMat = H.mat(0xffd040, { emissive: 0xc08010, emissiveIntensity: 0.7, roughness: 0.35, metalness: 0.4 }); mergeMats.add(goldMat);
    coinMat = H.mat(0xffd84a, { emissive: 0xffa020, emissiveIntensity: 0.6, roughness: 0.3, metalness: 0.5, flatShading: false });
  }

  // merge static meshes whose material is shared, one mesh per material (docs/performance-rules.md)
  function mergeStatic(keepRoots) {
    const keep = new Set(keepRoots), byMat = new Map(), victims = [];
    group.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
    const walk = (o) => {
      if (keep.has(o)) return;
      if (o.isMesh && !o.isInstancedMesh && mergeMats.has(o.material)) {
        const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
        const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
        g.applyMatrix4(m);
        if (!byMat.has(o.material)) byMat.set(o.material, []);
        byMat.get(o.material).push(g); victims.push(o);
      }
      for (const c of o.children.slice()) walk(c);
    };
    for (const c of group.children.slice()) walk(c);
    for (const v of victims) v.parent.remove(v);
    for (const [mat, geos] of byMat) {
      let n = 0; for (const g of geos) n += g.attributes.position.count;
      const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3);
      let k = 0;
      for (const g of geos) { pos.set(g.attributes.position.array, k * 3); if (g.attributes.normal) nrm.set(g.attributes.normal.array, k * 3); k += g.attributes.position.count; g.dispose(); }
      const bg = new THREE.BufferGeometry();
      bg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      bg.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
      bg.computeBoundingSphere();
      group.add(new THREE.Mesh(bg, mat));
    }
    return { meshes: victims.length, into: byMat.size };
  }

  let luigi = null, dk = null, beetle = null, monkeys = [], jr = null, cart = null, lever = null, arrow = null, spareBeam = null, dkBeam = null;
  function build(p, grp, helpers) {
    planet = p; group = grp; H = helpers;
    makeMaterials();
    buildStrip();
    if (FX.jungle) buildJungle(H.rng(4242));
    buildMine();
    buildBreakables();
    buildShrine();
    buildCoins();
    registerTrees(0.3, LAYOUT.edgeL + 2, coins);

    // the switch lever and its arrow sign (straight = to DK, right = the dead end)
    const lv = new THREE.Group();
    add(lv, box(0.8, 0.8, 0.8, 0x44444e), 0, 0.4, 0);
    const stick = new THREE.Group(); stick.position.y = 0.8; lv.add(stick);
    add(stick, cyl(0.07, 0.07, 1.3, 6, 0x333340), 0, 0.65, 0);
    add(stick, ball(0.22, 0x2eaa4a, { emissive: 0x108020, emissiveIntensity: 0.4 }), 0, 1.3, 0);
    group.add(put(lv, LAYOUT.lever.s, LAYOUT.lever.l, LAYOUT.floorTop));
    const sign = new THREE.Group();
    add(sign, box(0.15, 3.2, 0.15, 0x6e4c2c), 0, 1.6, 0);
    const ar = new THREE.Group(); ar.position.y = 3.4; sign.add(ar);
    add(ar, box(0.22, 0.18, 1.3, 0xffe060, { emissive: 0xffb020, emissiveIntensity: 0.7 }), 0, 0, 0.1);
    const head = add(ar, new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.6, 4), H.mat(0xffe060, { emissive: 0xffb020, emissiveIntensity: 0.7 })), 0, 0, -0.75);
    head.rotation.x = -Math.PI / 2;
    group.add(put(sign, LAYOUT.switchS - 1.0, -2.2, LAYOUT.floorTop));
    lever = { g: lv, stick }; arrow = ar;

    // the beam cart: a mine cart loaded with three beams
    cart = new THREE.Group();
    add(cart, box(2.0, 1.1, 3.0, 0x6a3f24), 0, 0.95, 0);
    add(cart, box(2.2, 0.15, 3.2, 0x3a2416), 0, 1.55, 0);
    for (const x of [-0.75, 0.75]) for (const z of [-1.0, 1.0]) { const w = add(cart, cyl(0.38, 0.38, 0.25, 12, 0x2a2a30), x, 0.4, z); w.rotation.z = Math.PI / 2; }
    // the load: three beams as long as the chamber is high at the post's spot (issue #155)
    const beamLen = +(LAYOUT.slab.bottom - floorH(LAYOUT.post.s)).toFixed(2);
    S.cargo = [0, 1, 2].map(k => add(cart, box(0.35, 0.35, beamLen, 0xc8955a), (k - 1) * 0.45, 1.85 + (k === 1 ? 0.3 : 0), 0));
    group.add(cart);
    colliders.push(cart);
    spareBeam = box(0.35, beamLen, 0.35, 0xc8955a); spareBeam.visible = false; group.add(spareBeam);   // the cargo beam he takes

    luigi = makeLuigi(); luigi.model = withModel("luigi", luigi.g, [luigi.lantern]); group.add(luigi.g);
    dk = makeDK(); dk.model = withModel("dk", dk.g, []); group.add(dk.g);
    dkBeam = box(0.45, OLD_BEAM, 0.45, 0xc8955a);
    group.add(dkBeam); placeOldBeam(0);
    beetle = makeBeetle(); beetle.model = withModel("buzzy", beetle.body, [beetle.back, beetle.dazed]); group.add(beetle.g);
    monkeys = LAYOUT.monkeys.map(m => { const k = makeMonkey(); k.model = withModel("ukiki", k.body, []); group.add(k.g); return Object.assign(k, { def: m }); });
    jr = makeJr(); jr.model = withModel("bowserjr", jr.g, [jr.brush]); group.add(jr.g);

    S.stones = [];
    S.stoneMeshes = [];
    const rollingStone = Grain.surface(H.mat(0x57525f), "stone");
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(kitGeometry("stone", () => new THREE.DodecahedronGeometry(1.5, 1)), rollingStone);
      m.visible = false; group.add(m); S.stoneMeshes.push(m);
    }
    // the boulder on his legs (issue #155): a little flat and long, so it reads as a rock that rolls
    const br = LAYOUT.boulder.r / 1.5;
    S.boulderMesh = new THREE.Mesh(kitGeometry("stone", () => new THREE.DodecahedronGeometry(1.5, 1)), rollingStone);
    S.boulderMesh.scale.set(br * 1.06, br * 0.86, br);
    group.add(S.boulderMesh);
    // the switch's tongue: two short bright rails at the junction that swing to the line Luigi sets
    S.tongue = new THREE.Group();
    const tp = branchPoint(0.2), tlen = Math.hypot(tp.s - LAYOUT.switchS, tp.l);
    for (const x of [-0.62, 0.62]) add(S.tongue, box(0.14, 0.15, tlen, 0xe0d8c4), x, 0.33, tlen / 2);
    add(S.tongue, box(1.6, 0.1, 0.24, 0x8a8a96), 0, 0.3, 0.2);             // the tie bar at its tip
    group.add(S.tongue);
    S.tongueRight = Math.atan2(tp.l, tp.s - LAYOUT.switchS);

    const keep = [S.shrine, cart, lever.g, arrow, luigi.g, dk.g, dkBeam, spareBeam, beetle.g, jr.g, S.rubbleMesh, S.boulderMesh, S.tongue]
      .concat(monkeys.map(m => m.g), breakables.map(b => b.mesh), coins.map(c => c.holder), S.stoneMeshes);
    if (FX.merge) S.mergeInfo = mergeStatic(keep);
    // characters cast shadows; the big strip does not
  }

  // ============================================================
  // runtime
  // ============================================================
  function faceObj(obj, up, f) {
    const r = new V3().crossVectors(up, f).normalize();
    obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(r, up, f));
  }
  function placeAt(obj, s, l, h, faceS, faceL) {   // put obj at (s, l, h), its +Z facing toward (faceS, faceL)
    const p = localPos(s, l, h), up = p.clone().normalize();
    obj.position.copy(p);
    const to = GameShared.projectTangent(localPos(faceS, faceL, h).sub(p), up);
    faceObj(obj, up, to);
  }

  function refreshSpurWall() {
    const b = spurWall;
    b.solid.s0 = wallFront + b.broken * sp.layerDepth;
    b.solid.gone = b.broken === sp.wallLayers;
    if (b.mesh) b.mesh.visible = !b.solid.gone;
    b.layers.forEach((layer, i) => {
      layer.visible = i >= b.broken;
      b.cracks[i].visible = i === b.broken;        // only the exposed face needs glowing cracks
    });
  }

  function reset() {
    S.t = 0; S.splits = []; S.cp = 0; S.hints = {}; S.coins = 0;
    S.hasPower = false; S.thudT = 2.5; S.thudN = 0;
    S.switchStraight = false; S.luigiLatch = false; S.switchCount = 0; S.pullT = 9; S.arrowFrom = -Math.PI / 2;
    S.cart = { state: "parked", s: LAYOUT.cart.s, l: 0, u: 0, v: 0, t: 0 };
    S.cartRun = false; S.cartCut = false; S.heroIn = false; S.dkLook = 0;
    S.boulder = { state: "pinning", t: 0, s: LAYOUT.boulder.s, l: LAYOUT.boulder.l, h: 0, roll: 0 };
    boulderSolid.cs = LAYOUT.boulder.s; boulderSolid.cl = LAYOUT.boulder.l;
    S.rescued = false; S.rescueT = 0; S.rescueCount = 0; S.beamWarnT = 0; S.beamWarns = 0;
    S.release = null; S.freedTalk = null; postSolid.gone = true;
    // the checks that test something else mark the three talks on the way as heard (debug.heard)
    S.talked = debug.heard ? { landing: true, wall: true, junction: true, switch: true } : {};
    S.jr = { state: "off", t: 0 }; S.gateOpen = false;
    S.luigi = { state: "landing", t: 0, go: !!debug.heard };
    S.dk = { state: "holding", s: LAYOUT.dk.s, l: LAYOUT.dk.l, hits: 0 };
    S.stones = []; S.monkeys = LAYOUT.monkeys.map(() => ({ t: 1.0, fled: false, fleeT: 0 }));
    for (const b of breakables) { b.solid.gone = false; if (b.mesh) b.mesh.visible = true; }
    spurWall.broken = 0; refreshSpurWall();
    rubbleSolid.gone = false;
    if (S.rubbleMesh) {
      S.rubbleMesh.visible = true;
      S.rubbleMesh.children.forEach(rock => { rock.visible = true; rock.position.copy(rock.userData.home); rock.rotation.set(0,0,0); rock.userData.flight = null; });
    }
    cartSolid.cs = LAYOUT.cart.s; cartSolid.cl = 0;
    dkSolid.cs = LAYOUT.dk.s; dkSolid.cl = LAYOUT.dk.l; dkSolid.gone = false;
    for (const c of coins) { c.taken = false; c.holder.visible = !c.hidden; if (c.hidden) c.revealed = false; }
    if (S.glove) { S.shrine.visible = true; }
    if (group) {
      placeAt(luigi.g, 1.5, 2.6, 0, 6, 2.6); luigi.g.visible = true;
      placeAt(dk.g, LAYOUT.dk.s, LAYOUT.dk.l, floorH(LAYOUT.dk.s) - PINNED, LAYOUT.dk.s, LAYOUT.dk.l + 5);   // he faces the track, his knees bent under the weight
      placeBoulder();
      poseSwitchParts(1, false);
      dk.arms.forEach((a, i) => { a.rotation.x = 0; a.rotation.z = (i ? -1 : 1) * 0.35; a.userData.rescuePose = false; dk.elbows[i].rotation.x = 0; });
      dkBeam.visible = true; spareBeam.visible = false; placeOldBeam(0);
      for (const m of S.cargo) m.visible = true;
      Characters.gesture(luigi.g, []); Characters.gesture(dk.g, []);
      jr.g.visible = false;
      for (const m of S.stoneMeshes) m.visible = false;
      monkeys.forEach(m => { m.g.visible = true; });
      if (planet && planet.gate) planet.gate.holder.visible = false;
    }
    initBeetle();
    if (env && env.P) env.P.hasPower = false;
  }

  // ---- beetle ----
  function initBeetle() {
    const L = LAYOUT.beetle;
    S.beetle = { state: "idle", t: 0, s: L.s, l: L.l, fs: -1, fl: 0, dead: false, knock: 0 };
  }
  function updateBeetle(dt, P, ctx, hs, hl, hh) {
    const e = S.beetle, L = LAYOUT.beetle;
    if (e.dead) {
      e.t += dt;
      beetle.g.scale.setScalar(Math.max(0.01, 1 - e.t * 1.2));
      if (e.t > 0.9) beetle.g.visible = false;
      return;
    }
    e.t += dt;
    const ds = hs - e.s, dl = hl - e.l, dist = Math.hypot(ds, dl);
    const sees = dist < TUNE.beetle.sightRange && hh < 3 && hs > L.s0 - 4 && hs < L.s1 + 4;
    let speed = 0;
    if (e.state === "idle") {
      const a = S.t * 0.5;
      e.fs = Math.cos(a); e.fl = Math.sin(a); speed = 1.2;
      if (Math.hypot(e.s - L.s, e.l - L.l) > 3) { e.fs = L.s - e.s; e.fl = L.l - e.l; const n = Math.hypot(e.fs, e.fl); e.fs /= n; e.fl /= n; }
      if (sees) { e.state = "alert"; e.t = 0; ctx.Audio.tone(220, 0.25, "square", 0.1, 160); }
    } else if (e.state === "alert") {
      e.fs = ds / (dist || 1); e.fl = dl / (dist || 1);
      if (e.t > TUNE.beetle.warnTime) { e.state = "charge"; e.t = 0; e.lockS = e.fs; e.lockL = e.fl; }
    } else if (e.state === "charge") {
      e.fs = e.lockS; e.fl = e.lockL; speed = TUNE.beetle.chargeSpeed;
      const ns = e.s + e.fs * speed * dt, nl = e.l + e.fl * speed * dt;
      const wall = ns < L.s0 || ns > L.s1 || nl < L.l0 || nl > L.l1;
      if (dist < 1.4 && hh < 1.5) { ctx.hurt(GameShared.projectTangent(localPos(hs, hl, 0).sub(localPos(e.s, e.l, 0)), dirAt(hs, hl)), "sting"); e.state = "recover"; e.t = 0; speed = 0; }
      else if (wall || e.t > TUNE.beetle.chargeTime) {        // missed: horns stuck in the rock, cracked back exposed
        e.state = "stuck"; e.t = 0; speed = 0;
        ctx.Audio.boom(); ctx.shake(0.12);
        ctx.Particles.spawn(worldPos(e.s + e.fs * 1.2, e.l + e.fl * 1.2, 0.4), 0x8a8070, 14, 3);
        once("beetleStuck", ctx, P.hasPower ? "החיפושית נתקעה! תנו אגרוף עוצמה לגב הזוהר שלה." : "החיפושית נתקעה! השריון שלה סדוק בגב.");
      }
    } else if (e.state === "stuck") {
      if (e.t > TUNE.beetle.stuckTime) { e.state = "recover"; e.t = 0; }
    } else if (e.state === "recover") {
      if (e.t > 0.9) { e.state = dist < TUNE.beetle.sightRange ? "alert" : "idle"; e.t = 0; }
    }
    if (e.knock > 0) {                         // pushed back by a punch on its armour
      const k = Math.min(e.knock, 9 * dt); e.knock -= k;
      e.s -= e.fs * k; e.l -= e.fl * k;
    }
    e.s = clamp(e.s + e.fs * speed * dt, L.s0, L.s1); e.l = clamp(e.l + e.fl * speed * dt, L.l0, L.l1);
    placeAt(beetle.g, e.s, e.l, terrainH(e.s, e.l), e.s + e.fs, e.l + e.fl);
    const stuck = e.state === "stuck";
    beetle.body.rotation.x = stuck ? 0.45 : 0;
    beetle.body.position.y = stuck ? -0.15 : (speed > 2 ? Math.abs(Math.sin(S.t * 22)) * 0.12 : 0);
    beetle.body.position.z = stuck ? 0.25 : 0;
    beetle.back.scale.setScalar(stuck ? 1.25 + 0.15 * Math.sin(S.t * 10) : 1);
    if (beetle.dazed) beetle.dazed.visible = stuck;                       // stars: the moment for the power punch
  }

  // ---- monkeys and rolling stones ----
  function updateMonkeys(dt, P, ctx, hs, hl, hh) {
    LAYOUT.monkeys.forEach((m, i) => {
      const st = S.monkeys[i], mk = monkeys[i], f = floorH(m.s);
      if (st.fled) {
        st.fleeT += dt;
        if (st.fleeT < 1.2) placeAt(mk.g, m.s, 2 + st.fleeT * 3, f + 7.6 + st.fleeT * 6, m.s - 4, 0);
        else mk.g.visible = false;
        return;
      }
      placeAt(mk.g, m.s, 2.0, f + 7.6, m.s - 4, hl);
      mk.body.position.y = Math.abs(Math.sin(S.t * 3 + i)) * 0.12;
      if (hs > m.s - 3.5 && hs < m.s + 6 && hh > f - 1) {              // the hero reached the beam: it runs off
        st.fled = true; st.fleeT = 0; ctx.Audio.tone(1200, 0.2, "square", 0.08, 1800);
        return;
      }
      const active = hs > m.from && hs < m.to;
      mk.stone.visible = active;
      if (!active) return;
      st.t -= dt;
      if (st.t <= 0) {
        st.t = TUNE.rocks.interval;
        for (const lane of [-2.6, 0, 2.6]) S.stones.push({ s: m.s - 1.5, l: lane, r: 1.5, rot: 0 });   // a full wave: only the alcoves are safe
        ctx.Audio.tone(160, 0.3, "triangle", 0.1, 90);
      }
    });
    // stones roll down the track (toward -s)
    const keep = [];
    let nearest = null, closest = Infinity;
    for (const st of S.stones) {
      st.s -= TUNE.rocks.speed * dt; st.rot += TUNE.rocks.speed * dt / st.r;
      if (st.s < LAYOUT.mineS + 0.5 || st.gone) {
        if (!st.gone) {
          const pos = worldPos(st.s, st.l, floorH(st.s) + 1);
          ctx.Particles.spawn(pos, 0x8a8070, 8, 2.5);
          ctx.Audio.effect("shatter", { pos, mass: 1.4, force: 0.66 });
        }
        continue;
      }
      const f = floorH(st.s), d = Math.hypot(hs - st.s, hl - st.l, hh - f);
      if (d < closest) { closest = d; nearest = st; }
      if (Math.hypot(hs - st.s, hl - st.l) < st.r + 0.55 && hh - f < 2 * st.r + 0.1 && P.invuln <= 0) {
        ctx.Audio.effect("wall", { pos: P.pos, mass: 1.6, force: 1.1 });
        ctx.hurt(GameShared.projectTangent(localPos(hs - 3, hl, 0).sub(localPos(hs, hl, 0)), dirAt(hs, hl)));
        once("stoneHit", ctx, "כשהאבנים מתגלגלות, תפסו מחסה בגומחות עם העששיות!");
      }
      keep.push(st);
    }
    S.stones = keep.slice(0, S.stoneMeshes.length);
    if (nearest) ctx.Audio.moveLoop("rockRoll", TUNE.rocks.speed / 9, worldPos(nearest.s, nearest.l, floorH(nearest.s) + nearest.r));
    else ctx.Audio.moveLoop("rockRoll", 0);
    S.stoneMeshes.forEach((m, i) => {
      const st = S.stones[i];
      m.visible = !!st;
      if (!st) return;
      placeAt(m, st.s, st.l, floorH(st.s) + st.r * 0.9, st.s - 1, st.l);
      m.rotateX(-st.rot);
    });
  }

  // ---- the cart, the switch and Luigi ----
  function cartPos(c) {
    if (c.u > 0) { const p = branchPoint(Math.min(1, c.u)); return { s: p.s, l: p.l }; }
    return { s: c.s, l: 0 };
  }
  function updateCart(dt, P, ctx, hs, hl, hh) {
    const c = S.cart;
    c.t += dt;
    if (c.state === "rolling") {
      if (c.hit) c.v = Math.max(0.7, c.v - 1.9 * dt);   // the boulder took its speed: it creeps on to its stop
      else c.v = Math.min(6.5, c.v + 3.2 * dt);
      if (c.u > 0 || (!S.switchStraight && c.s >= LAYOUT.switchS)) {
        if (c.u === 0) c.u = 0.0001;
        c.u += c.v * dt / 20;                             // the branch is about 20 units long
        if (c.u >= 1) {                                   // the dead end: crash, then try again
          c.u = 1; c.state = "crashed"; c.t = 0;
          const p = cartPos(c);
          ctx.Audio.effect("metalCrash", { pos: worldPos(p.s, p.l, floorH(p.s) + 1) }); ctx.shake(0.25);
          ctx.Particles.spawn(worldPos(p.s, p.l, floorH(p.s) + 1.5), 0xc8955a, 26, 5);
          ctx.cue("wrong");
          ctx.toast("בום! זו המנהרה הלא נכונה.", 1800);
          ctx.hint("החבטות מגיעות מהמנהרה הישרה.\nגשו ללואיג׳י כדי להחליף מסילה, ואז שחררו שוב את העגלה.", 7000);
        }
      } else {
        c.s += c.v * dt;
        if (S.cartRun && !S.cartCut && c.s >= LAYOUT.cartCut) cartCut(ctx);
        if (!c.hit && c.s + 1.5 >= LAYOUT.boulder.s - 1.15) { c.hit = true; c.v = 3.0; crashBoulder(ctx); }
        if (c.s >= LAYOUT.cartStop) {
          c.s = LAYOUT.cartStop; c.state = "arrived"; c.t = 0;
          ctx.Audio.tone(70, 0.2, "square", 0.12, 50); ctx.Audio.noise(0.08, 0.1);      // it bumps to a stop beside him
          if (!S.rescued) startRescue(ctx);
        }
      }
      // a rolling cart knocks the hero aside
      const p = cartPos(c);
      if (Math.hypot(hs - p.s, hl - p.l) < 1.9 && hh - floorH(p.s) < 2.4) ctx.hurt(GameShared.projectTangent(localPos(hs, hl, 0).sub(localPos(p.s, p.l, 0)), dirAt(hs, hl)));
    } else if (c.state === "crashed" && c.t > 2.6) {
      ctx.fade();
      c.state = "parked"; c.s = LAYOUT.cart.s; c.u = 0; c.v = 0;
      const b = breakables.find(x => x.kind === "block"); b.solid.gone = false; b.mesh.visible = true;
    }
    const p = cartPos(c);
    const f = floorH(p.s);
    ctx.Audio.moveLoop("cartRoll", c.state === "rolling" ? c.v / 6.5 : 0, worldPos(p.s, p.l, f + 0.5));
    let aheadS = p.s + 1, aheadL = p.l;
    if (c.u > 0) { const q = branchPoint(Math.min(1, c.u + 0.05)); aheadS = q.s; aheadL = q.l; }
    placeAt(cart, p.s, p.l, f + 0.05, aheadS, aheadL);
    cart.rotateY(Math.PI);
    cart.visible = c.state !== "crashed" || c.t < 0.15;
    cartSolid.cs = p.s; cartSolid.cl = p.l; cartSolid.top = f + 2.1; cartSolid.bottom = f - 1;
    cartSolid.gone = c.state === "crashed";
  }
  // The cart's run (issue #155): the camera rides behind it down the straight tunnel while the
  // brother shouts after it, then cuts to the chamber, where the ape turns to it and shouts; the
  // crash into the boulder is a moment of slow motion (crashBoulder).
  function cartRunScene(ctx) {
    S.cartRun = !!ctx.scene("mine-cart-run", {
      score: "tension", heading: "עגלת הקורות", text: "ישר אל דונקי קונג", color: "warm", duration: 12,
      complete: () => S.rescued,
      start() { if (ctx.say) ctx.say("brother", "סעי, עגלה! ישר אליו!", luigi.g); },
      frame: () => {
        const c = S.cart, f = floorH(c.s);
        if (!S.cartCut) return { pos: worldPos(c.s - 4.6, 0.9, f + 2.7), look: worldPos(c.s + 5, 0, f + 1.1) };
        return chamberShot();
      }
    });
  }
  // the chamber from across the track: the tunnel mouth, the ape under his beam, the boulder on his legs
  function chamberShot() {
    const f = floorH(LAYOUT.dk.s);
    return { pos: worldPos(128.2, 6.4, f + 3.4), look: worldPos(126.6, -1.6, f + 1.5) };
  }
  function heroToWatch(ctx, fade) {                   // the hero runs in after the cart: he watches from the mouth
    if (S.heroIn || !ctx.teleport) return;
    S.heroIn = true;
    const at = LAYOUT.watch, pos = worldPos(at.s, at.l, terrainH(at.s, at.l) + 0.05);
    ctx.teleport(pos, worldPos(LAYOUT.dk.s, LAYOUT.dk.l, 0).sub(worldPos(at.s, at.l, 0)));
    if (fade && ctx.fade) ctx.fade();
  }
  function cartCut(ctx) {
    S.cartCut = true;
    heroToWatch(ctx, false);
    if (ctx.say) ctx.say("ape", "קרון?! הוא יעיף את הסלע!", dk.g);
  }
  function crashBoulder(ctx) {
    const B = LAYOUT.boulder, at = worldPos(B.s - 0.9, B.l + 0.5, floorH(B.s) + 1.0);
    S.boulder.state = "flying"; S.boulder.t = 0;
    heroToWatch(ctx, !S.cartRun);
    ctx.Audio.effect("metalCrash", { pos: at }); ctx.Audio.effect("shatter", { pos: at, force: 1.4, mass: 3 });
    ctx.shake(0.45); Characters.startle();
    const up = at.clone().sub(center).normalize();
    Dust.impact(at, up, GameShared.projectTangent(T, up), 1.6, 0xa89a88);
    GameFx.debris(at, 0x57525f, 10, 6, 0.9);
    ctx.Particles.spawn(at, 0xa89a88, 30, 4.5);
    ctx.scene("mine-boulder", {
      score: "win", heading: "בום!", text: "העגלה מעיפה את הסלע", color: "warm", duration: 2.0, slow: [0.55, 0.3],
      frame: () => {                                   // the same shot, turning a little after the boulder
        const sh = chamberShot(), b = S.boulder, B = LAYOUT.boulder, f = floorH(b.s);
        const k = smooth(0, 1, Math.hypot(b.s - B.s, b.l - B.l) / Math.hypot(B.rest.s - B.s, B.rest.l - B.l));
        sh.look.lerp(worldPos(b.s, b.l, f + 1.2), 0.45 * k);
        sh.pos.lerp(worldPos(129.6, 6.6, f + 3.6), k);
        return sh;
      }
    });
    startRescue(ctx);
  }
  // the boulder: on his legs, then knocked off the track: two hops and a roll to the chamber's wall
  const BOULDER_FLY = 1.7;
  function placeBoulder() {
    const b = S.boulder, B = LAYOUT.boulder, f = floorH(b.s);
    const ds = B.rest.s - B.s, dl = B.rest.l - B.l;
    placeAt(S.boulderMesh, b.s, b.l, f + B.r * 0.8 + b.h, b.s + ds, b.l + dl);
    S.boulderMesh.rotateX(b.roll);
  }
  function updateBoulder(dt, ctx) {
    const b = S.boulder;
    if (b.state !== "flying") return;
    const B = LAYOUT.boulder, k0 = clamp(b.t / BOULDER_FLY, 0, 1);
    b.t += dt;
    const k = clamp(b.t / BOULDER_FLY, 0, 1), e = 1 - Math.pow(1 - k, 2.2);   // fast off the track, slower to the wall
    const s = B.s + (B.rest.s - B.s) * e, l = B.l + (B.rest.l - B.l) * e;
    b.roll += Math.hypot(s - b.s, l - b.l) / (B.r * 0.9);
    b.s = s; b.l = l;
    b.h = k < 0.42 ? Math.sin(Math.PI * k / 0.42) * 1.5 : k < 0.68 ? Math.sin(Math.PI * (k - 0.42) / 0.26) * 0.4 : 0;
    for (const at of [0.42, 0.68, 1]) if (k >= at && k0 < at) {            // it lands, and at last hits the wall
      const p = worldPos(s, l, floorH(s) + 0.3);
      ctx.Particles.spawn(p, 0xa89a88, at === 1 ? 10 : 16, 2.6);
      ctx.Audio.tone(at === 1 ? 52 : 60, 0.3, "sine", at === 0.68 ? 0.16 : 0.26, 36); ctx.Audio.noise(0.1, 0.12);
      ctx.shake(at === 0.42 ? 0.22 : 0.1);
    }
    if (k >= 1) b.state = "rest";
    boulderSolid.cs = s; boulderSolid.cl = l;
    placeBoulder();
  }
  // before the cart: he holds the roof, the boulder on his legs; he turns to the cart as it comes
  function updatePinned(dt) {
    if (S.rescued) return;
    const D = LAYOUT.dk;
    S.dkLook += ((S.cartCut ? 1 : 0) - S.dkLook) * Math.min(1, dt * 5);
    placeAt(dk.g, D.s, D.l, floorH(D.s) - PINNED, D.s - 2.6 * S.dkLook, D.l + 5);
  }

  // The switch (issue #155): Luigi steps to the lever and pulls it with both hands; the tongue swings
  // across with a clack, the arrow turns to the new line, goes a little past it and settles; then he
  // says where the cart will go. Times on S.pullT, from the throw.
  const SW_STEP = 0.3, SW_PULL = 0.75, SW_CLACK = 0.85, SW_TURN0 = 0.75, SW_TURN1 = 1.85, SW_SAY = 1.45, SW_BACK = 1.95;
  const SW_STAND = { s: 112.6, l: -4.25 }, SW_HERO = { s: 114.2, l: -2.2 };
  const arrowAngle = straight => straight ? 0 : -Math.PI / 2;
  function throwSwitch(ctx) {
    S.arrowFrom = arrowAngle(S.switchStraight);
    S.switchStraight = !S.switchStraight; S.switchCount++; S.pullT = 0;
    const ft = LAYOUT.floorTop;
    const played = ctx.scene("mine-switch", {
      score: "none", heading: "הידית", text: S.switchStraight ? "ישר אל החבטות" : "ימינה, אל האיקס האדום", color: "warm", duration: 2.4,
      frame: () => ({ pos: worldPos(108.2, -4.6, ft + 3.0), look: worldPos(112.6, -2.6, ft + 1.9) })
    });
    if (played && ctx.teleport) {                       // the hero beside the brother, looking at the lever
      const H0 = SW_HERO, L = LAYOUT.lever;
      ctx.teleport(worldPos(H0.s, H0.l, ft + 0.05), worldPos(L.s, L.l, 0).sub(worldPos(H0.s, H0.l, 0)));
    }
  }
  function poseSwitchParts() {
    const pt = S.pullT, st = S.switchStraight;
    const pull = smooth(SW_STEP, SW_PULL, pt), slide = smooth(SW_PULL - 0.1, SW_CLACK, pt);
    const lv = st ? 0.6 : -0.6;
    lever.stick.rotation.x = -lv + 2 * lv * pull;
    const to = st ? 0 : S.tongueRight, from = st ? S.tongueRight : 0;
    const a = from + (to - from) * slide;
    placeAt(S.tongue, LAYOUT.switchS, 0, floorH(LAYOUT.switchS), LAYOUT.switchS + Math.cos(a), Math.sin(a));
    const k = clamp((pt - SW_TURN0) / (SW_TURN1 - SW_TURN0), 0, 1);
    const u = clamp((k - 0.55) / 0.45, 0, 1);
    const back = smooth(0, 0.65, k) + 0.12 * Math.sin(2 * Math.PI * u) * (1 - u);   // slowly over, a little past the mark and back
    arrow.rotation.y = S.arrowFrom + (arrowAngle(st) - S.arrowFrom) * back;
  }
  function poseLuigiSwitch(hs, hl) {
    const L = LAYOUT.luigi, pt = S.pullT, lv = LAYOUT.lever;
    const go = smooth(0, SW_STEP, pt) * (1 - smooth(SW_BACK - 0.35, SW_BACK, pt));
    const s = L.s + (SW_STAND.s - L.s) * go, l = L.l + (SW_STAND.l - L.l) * go;
    const turn = smooth(SW_PULL + 0.2, SW_SAY, pt);            // from the lever to the hero
    placeAt(luigi.g, s, l, LAYOUT.floorTop, lv.s + (hs - lv.s) * turn, lv.l + (hl - lv.l) * turn);
    const reach = smooth(0.05, SW_STEP, pt) * (1 - smooth(SW_PULL + 0.15, SW_PULL + 0.45, pt));
    const pull = smooth(SW_STEP, SW_PULL, pt);
    for (const a of [luigi.armL, luigi.armR]) a.rotation.x = (-1.3 + 0.6 * pull) * reach;
  }
  function updateSwitch(dt, P, ctx, hs, hl, hh) {
    const t0 = S.pullT;
    S.pullT += dt;
    const at = k => S.pullT >= k && t0 < k, L = LAYOUT.luigi, ft = LAYOUT.floorTop;
    if (at(SW_STEP + 0.05)) ctx.Audio.effect("lever", { pos: worldPos(LAYOUT.lever.s, LAYOUT.lever.l, ft + 0.7) });
    if (at(SW_CLACK)) { ctx.Audio.tone(240, 0.07, "square", 0.14, 150); ctx.Audio.noise(0.05, 0.1); ctx.Particles.spawn(worldPos(LAYOUT.switchS + 0.4, 0, ft + 0.4), 0xa89a88, 6, 1.2); }
    if (at(SW_SAY) && ctx.say) ctx.say("brother", S.switchStraight ? "ישר אל החבטות!" : "ימינה... אבל שם אין חבטות.", luigi.g);
    poseSwitchParts();
    // Luigi throws the switch when the hero walks up to him; the first time he says what the arrow means
    if (S.luigi.state !== "switch") return;
    const d = Math.hypot(hs - L.s, hl - L.l);
    if (d < 2.3 && Math.abs(hh - ft) < 2 && !S.luigiLatch && S.cart.state !== "rolling" && S.pullT > SW_BACK) {
      S.luigiLatch = true;
      if (!S.talked.switch) talkSwitch(ctx); else throwSwitch(ctx);
    }
    if (d > 3.6) S.luigiLatch = false;
  }
  function updateLuigi(dt, P, ctx, hs, hl) {
    const st = S.luigi; st.t += dt;
    if (S.rescued && S.dk.state === "holding") {
      const k = smooth(0, 3.4, S.rescueT);
      const retreat = S.rescueT >= DK_STRIKE_START && S.rescueT < DK_STRIKE_END ? 0.65 * Math.sin(Math.PI * clamp(((S.rescueT - DK_STRIKE_START) % DK_STRIKE_PERIOD) / DK_STRIKE_PERIOD, 0, 1)) : 0;
      const W = LAYOUT.brotherWatch;
      const s = LAYOUT.luigi.s + (W.s - LAYOUT.luigi.s) * k - retreat, l = LAYOUT.luigi.l + (W.l - LAYOUT.luigi.l) * k;
      placeAt(luigi.g, s, l, floorH(s), S.dk.s, S.dk.l);
      // he holds his lantern out over the work while the beam goes up
      if (S.rescueT < R_TALK) Characters.gesture(luigi.g, "show", smooth(R_GRAB, R_GRAB + 0.4, S.rescueT) * (1 - smooth(R_LOWER, R_DROP, S.rescueT)));
    } else if (st.state === "landing") {             // he waits for the talk at the landing (issue #155)
      const a = st.at || { s: 1.5, l: 2.6 };
      placeAt(luigi.g, a.s, a.l, terrainH(a.s, a.l), hs, hl);
      if (st.go) { st.state = "run"; st.t = 0; st.s = a.s; }
    } else if (st.state === "run") {                  // he runs ahead to the spur wall, and on into the mine once it is open
      const W = LAYOUT.luigiWall, open = spurWall.solid.gone;
      st.s += 7 * dt;
      if (!open && st.s >= W.s) { st.state = "wall"; st.s = W.s; }
      const l = open ? 2.6 : 2.6 + (W.l - 2.6) * smooth(W.s - 4, W.s, st.s);
      placeAt(luigi.g, st.s, l, terrainH(st.s, l), st.s + 2, l);
      if (open && (st.s > 56 || st.s > hs + 18)) { st.state = "switch"; st.t = 0; }
    } else if (st.state === "wall") {                 // by the wall: he listens to it, and turns to the hero to talk
      const W = LAYOUT.luigiWall;
      placeAt(luigi.g, W.s, W.l, terrainH(W.s, W.l), hs < W.s - 6 ? W.s + 3 : hs, hs < W.s - 6 ? 0 : hl);
      if (spurWall.solid.gone) { st.state = "run"; st.s = W.s; }
    } else if (st.state === "switch") {
      poseLuigiSwitch(hs, hl);
      luigi.g.visible = true;
    } else if (st.state === "exit") {
      placeAt(luigi.g, LAYOUT.pad.s - 2, -3.5, 0, hs, hl);
    }
    luigi.glass.material.emissiveIntensity = 1.2;
  }

  // ---- DK: thuds, the beam, the rescue ----
  function thud(ctx, hs, hl) {
    const d = Math.hypot(hs - LAYOUT.dk.s, hl - LAYOUT.dk.l);
    const k = clamp(1 - d / 170, 0.15, 1);
    ctx.Audio.tone(62, 0.32, "sine", 0.32 * k, 38); ctx.Audio.noise(0.12, 0.12 * k);
    ctx.shake(0.06 + 0.16 * k);
    ctx.Particles.spawn(worldPos(119.5, 0, floorH(119.5) + 6.5), 0xa89a88, 10, 2.2);       // dust from DK's tunnel mouth
    if (d > 60) ctx.Particles.spawn(worldPos(110, 0, 30), 0xb8ac9a, 14, 5);                  // and from the mountain top, seen from afar
    if (dk && S.dk.state === "holding") dk.arms.forEach((a, i) => { a.rotation.x = -0.25; });
  }
  function updateThuds(dt, ctx, hs, hl) {
    if (S.rescued) return;
    S.thudT -= dt;
    if (S.thudT <= 0) {
      thud(ctx, hs, hl);
      S.thudN++;
      if (S.thudN < 3) S.thudT = 0.5;
      else {
        S.thudN = 0;
        const d = Math.hypot(hs - LAYOUT.dk.s, hl);
        S.thudT = 3.5 + 5 * clamp(d / 140, 0, 1);       // he answers faster as the hero comes closer
      }
    }
    if (dk && S.dk.state === "holding") dk.arms.forEach(a => { a.rotation.x *= 0.9; });
  }
  // The release (issue #155). The cart rolls in beside him; he keeps the roof up with one arm,
  // takes a beam off the cart with the other, stands it under the crack and taps it tight; then he
  // lowers his own beam and lets it fall to the floor. Every beam is held by a hand, rests on the
  // cart or stands from floor to roof: none hangs in the air. Times on the rescue clock (S.rescueT).
  // R_FREE: the cart has knocked the boulder off his legs; he pulls them out and stands up straight.
  const R_FREE = 1.6, PINNED = 0.08;
  const R_REACH = R_FREE + 0.7, R_GRAB = R_FREE + 1.5, R_SLIDE = R_FREE + 2.1, R_RAISE = R_FREE + 3.0, R_TAP = R_FREE + 3.8,
    R_LOWER = R_FREE + 4.6, R_DROP = R_FREE + 5.3, R_TALK = R_FREE + 5.9;
  const DK_WALK = 2.4;                                    // from his spot to the rubble
  const DK_STRIKE_START = R_TALK + DK_WALK, DK_STRIKE_PERIOD = 1.15, DK_CONTACT = 0.60;
  const DK_STRIKE_END = DK_STRIKE_START + 3 * DK_STRIKE_PERIOD;
  const DK_CALL_END = DK_STRIKE_END + 1.15;
  const DK_COLUMNS = [2, 0, 1]; // side, opposite side, centre (the passage stays blocked)
  const OLD_BEAM = 2.6;                                   // the beam he holds over his head
  function startRescue(ctx) {
    if (S.rescued) return;
    S.rescued = true; S.rescueT = 0; S.rescueCount++;
    split("rescue");
    heroToWatch(ctx, true);
    ctx.Audio.gate();
  }
  // once the cart stands beside him: which arm lets go of the roof, and the beam on the cart on his side
  function takeCargo() {
    // the arm nearer the post's spot lets go of the roof; the other keeps holding it
    const sh = dk.arms.map(a => coordsOf(group.worldToLocal(a.getWorldPosition(new V3())).normalize()));
    const free = Math.abs(sh[0].s - LAYOUT.post.s) < Math.abs(sh[1].s - LAYOUT.post.s) ? 0 : 1;
    // the beam on the cart on his side: lying along the track, on the cart's deck
    let cargo = null, best = 1e9;
    for (const m of S.cargo) {
      const c = coordsOf(group.worldToLocal(m.getWorldPosition(new V3())).normalize());
      if (Math.abs(c.l - LAYOUT.dk.l) < best) { best = Math.abs(c.l - LAYOUT.dk.l); cargo = { m, c }; }
    }
    const cargoH = group.worldToLocal(cargo.m.getWorldPosition(new V3())).length() - R;
    const gripS = sh[free].s;
    S.release = { free, hold: 1 - free, cargo: cargo.m, s0: gripS, l0: cargo.c.l, h0: cargoH, off: gripS - cargo.c.s, beamDrop: 0 };
  }
  // a beam (its long axis is the mesh's +Y) along dir, through the local point `at`
  const _bx = new V3(), _bm = new THREE.Matrix4();
  function orientBeam(mesh, at, dir, side) {
    _bx.copy(side).addScaledVector(dir, -side.dot(dir)).normalize();
    _bm.makeBasis(_bx, dir, new V3().crossVectors(_bx, dir));
    mesh.quaternion.setFromRotationMatrix(_bm);
    mesh.position.copy(at);
  }
  // the route's directions at (s, l): along it (+s), across it (+l) and up
  function routeAxes(s, l) {
    const up = dirAt(s, l), p = localPos(s, l, 0);
    const along = GameShared.projectTangent(localPos(s + 0.05, l, 0).sub(p), up).normalize();
    const across = GameShared.projectTangent(localPos(s, l + 0.05, 0).sub(p), up).normalize();
    return { up, along, across };
  }
  // turn one of his shoulders so the arm points at a local point (w: how much, from its pose now)
  const _ap = new V3();
  function aimArm(i, local, w) {
    const a = dk.arms[i];
    a.userData.rescuePose = true;
    dk.g.updateMatrixWorld(true);
    _ap.copy(local); group.localToWorld(_ap); dk.g.worldToLocal(_ap);
    _ap.sub(a.position).normalize();
    const z = -Math.asin(clamp(_ap.x, -1, 1)), x = Math.atan2(_ap.z, _ap.y);
    a.rotation.x += (x - a.rotation.x) * w;
    a.rotation.z += (z - a.rotation.z) * w;
    dk.elbows[i].rotation.x *= 1 - w;
  }
  function armPose(i, x, z, e) {
    const a = dk.arms[i];
    a.userData.rescuePose = true;
    a.rotation.x = x; a.rotation.z = (i ? -1 : 1) * z; dk.elbows[i].rotation.x = e || 0;
  }
  function dkRestArms() {
    dk.arms.forEach((a, i) => { a.rotation.x = 0; a.rotation.z = (i ? -1 : 1) * 2.8; a.userData.rescuePose = false; dk.elbows[i].rotation.x = 0; });
  }
  const postLen = () => LAYOUT.slab.bottom - floorH(LAYOUT.post.s);
  // where the post is at rescue time t: the grip (his hand) and the angle from lying (0) to standing (pi/2)
  function postPose(t) {
    const Rl = S.release, P = LAYOUT.post, len = postLen();
    // it stands up on the end nearer the post's spot (+s): the far end rises over the cart
    const off = -Rl.off;                                   // the grip from the middle, along the beam toward its top
    const down = len / 2 + off, upto = len / 2 - off;      // grip to the lower end, and to the upper end
    let s = Rl.s0, l = Rl.l0, h = Rl.h0, a = 0;
    if (t >= R_GRAB) {                                     // off the cart's deck, sideways, still lying
      const k = smooth(R_GRAB, R_SLIDE, t);
      l = Rl.l0 + (P.l - Rl.l0) * k; h = Rl.h0 + 0.25 * k;
    }
    if (t >= R_SLIDE) {                                    // swung up to stand on its lower end
      const k = smooth(R_SLIDE, R_RAISE, t);
      s = Rl.s0 + (P.s - Rl.s0) * k; a = k * Math.PI / 2;
      h = Rl.h0 + 0.25 + (floorH(P.s) + down - Rl.h0 - 0.25) * k;
      h = Math.min(h, LAYOUT.slab.bottom - upto * Math.sin(a) - 0.01);   // the top end stays under the roof
      h = Math.max(h, floorH(s) + down * Math.sin(a));                    // and the lower end over the floor
    }
    if (t >= R_RAISE) { s = P.s; l = P.l; h = floorH(P.s) + down; a = Math.PI / 2; }
    return { s, l, h, a, down, upto, len, off };
  }
  function placePost(t) {
    const q = postPose(t), F = routeAxes(q.s, q.l);
    const dir = F.along.clone().multiplyScalar(-Math.cos(q.a)).addScaledVector(F.up, Math.sin(q.a)).normalize();
    const grip = localPos(q.s, q.l, q.h);
    let wob = 0;
    if (t > R_RAISE && t < R_TAP) wob = 0.035 * Math.sin((t - R_RAISE) * 40) * Math.exp(-(t - R_RAISE) * 3);
    if (wob) dir.addScaledVector(F.across, wob).normalize();
    orientBeam(spareBeam, grip.clone().addScaledVector(dir, -q.off), dir, F.across);
    return grip;
  }
  // his own beam: over his head (drop 0), lowered with his hands, then tipped over to lie on the floor
  function placeOldBeam(t) {
    const D = LAYOUT.dk, F = routeAxes(D.s, D.l), top = LAYOUT.slab.bottom;
    const lower = smooth(R_TAP, R_LOWER, t) * 0.8;
    if (t < R_LOWER) {
      orientBeam(dkBeam, localPos(D.s, D.l, top - OLD_BEAM / 2 - lower), F.up, F.across);
      return localPos(D.s, D.l, top - OLD_BEAM - lower + 0.35);          // where his hands hold it
    }
    const k = clamp((t - R_LOWER) / (R_DROP - R_LOWER), 0, 1), fall = k * k;   // it topples faster and faster
    const f = floorH(D.s), h0 = top - OLD_BEAM - 0.8, lie = 0.23;
    const foot = localPos(D.s, D.l - 0.6 * fall, h0 + (f + lie - h0) * fall);
    const th = fall * Math.PI / 2;
    const dir = F.up.clone().multiplyScalar(Math.cos(th)).addScaledVector(F.across, -Math.sin(th)).normalize();
    orientBeam(dkBeam, foot.clone().addScaledVector(dir, OLD_BEAM / 2), dir, F.along);
    return null;
  }
  function roofDust(ctx, s, l, n) { ctx.Particles.spawn(worldPos(s, l, LAYOUT.slab.bottom - 0.15), 0xa89a88, n, 1.6); }
  // the first moments after the crash: still holding the roof, he turns back from the cart, tugs his
  // legs out from where the boulder lay and stands up straight
  function poseFree(t, at, ctx) {
    const D = LAYOUT.dk, F = routeAxes(D.s, D.l);
    armPose(0, 0, 0.35); armPose(1, 0, 0.35);
    const look = S.dkLook * (1 - smooth(0.1, 0.6, t));
    const tug = smooth(0.5, 0.65, t) * (1 - smooth(1.05, 1.2, t));
    const up = smooth(1.1, 1.4, t);
    placeAt(dk.g, D.s, D.l, floorH(D.s) - PINNED * (1 - up) + 0.12 * Math.sin(Math.PI * up), D.s - 2.6 * look, D.l + 5);
    dk.g.position.addScaledVector(F.across, 0.1 * Math.sin((t - 0.5) * 17) * tug);
    if (at(0.45) && ctx.say) ctx.say("ape", "הסלע עף! הרגליים שלי חופשיות!", dk.g);
    for (const k of [0.62, 0.9, 1.15]) if (at(k)) {                 // a foot comes out of the gravel
      ctx.Particles.spawn(worldPos(D.s + (k === 0.9 ? 0.4 : -0.3), D.l + 0.5, floorH(D.s) + 0.2), 0xa89a88, 8, 1.6);
      ctx.Audio.noise(0.08, 0.1);
    }
  }
  function poseRelease(t, t0, ctx) {
    const at = k => t >= k && t0 < k, P = LAYOUT.post;
    if (t < R_FREE) { poseFree(t, at, ctx); return; }
    if (!S.release) takeCargo();
    const Rl = S.release;
    if (at(R_FREE + 0.2) && ctx.say) ctx.say("ape", "קורות! בדיוק בזמן!", dk.g);
    // the post: on the cart until his hand takes it
    if (t >= R_GRAB) { Rl.cargo.visible = false; spareBeam.visible = true; }
    const grip = t >= R_GRAB ? placePost(t) : null;
    postSolid.gone = t < R_RAISE;
    // the holding arm: up under his beam, then down with it, then hanging
    const hands = placeOldBeam(t);
    if (t < R_TAP) armPose(Rl.hold, 0, 0.35);
    else if (hands) aimArm(Rl.hold, hands, 1);
    else armPose(Rl.hold, 0.35 * Math.sin((t - R_LOWER) * 9) * (1 - smooth(R_DROP, R_TALK, t)), 0.6 + 2.2 * smooth(R_LOWER, R_DROP, t));
    // the free arm: down to the cart, with the beam up to its place, two taps, then rest
    if (t < R_REACH) armPose(Rl.free, 0, 0.35);
    else if (t < R_GRAB) {
      armPose(Rl.free, 0, 0.35 + 0.3 * smooth(R_REACH, R_GRAB, t));
      aimArm(Rl.free, localPos(Rl.s0, Rl.l0, Rl.h0), smooth(R_REACH, R_GRAB, t));
    } else if (t < R_RAISE) aimArm(Rl.free, grip, 1);
    else if (t < R_TAP) {
      const tap = Math.abs(Math.sin((t - R_RAISE) / (R_TAP - R_RAISE) * 2 * Math.PI));
      const F = routeAxes(P.s, P.l);
      aimArm(Rl.free, localPos(P.s, P.l, floorH(P.s) + 2.2).addScaledVector(F.across, -0.5 * (1 - tap)), 1);
    } else armPose(Rl.free, 0.3 * Math.sin((t - R_TAP) * 9) * (1 - smooth(R_DROP, R_TALK, t)), 0.35 + 2.45 * smooth(R_TAP, R_TAP + 0.6, t));
    // sounds and dust: the cart's bump, the roof's creak as he lets go with one arm, the post set
    // and tapped tight, the creak as his beam comes off the roof, and the thud on the floor
    if (at(R_REACH + 0.1)) { roofDust(ctx, LAYOUT.dk.s, LAYOUT.dk.l, 10); ctx.shake(0.1); ctx.Audio.tone(48, 0.5, "sawtooth", 0.08, 36); }
    if (at(R_RAISE)) { roofDust(ctx, P.s, P.l, 14); ctx.shake(0.16); ctx.Audio.tone(90, 0.22, "square", 0.14, 50); ctx.Audio.noise(0.1, 0.12); }
    for (const k of [R_RAISE + 0.2, R_RAISE + 0.6]) if (at(k)) {
      roofDust(ctx, P.s, P.l, 8); ctx.shake(0.1); ctx.Audio.tone(120, 0.14, "square", 0.12, 70); ctx.Audio.noise(0.06, 0.1);
    }
    if (at(R_TAP + 0.2)) { roofDust(ctx, LAYOUT.dk.s, LAYOUT.dk.l, 16); ctx.shake(0.08); ctx.Audio.tone(44, 0.6, "sawtooth", 0.07, 34); }
    if (at(R_DROP)) {
      const p = worldPos(LAYOUT.dk.s, LAYOUT.dk.l - 1.9, floorH(LAYOUT.dk.s) + 0.2);
      ctx.Particles.spawn(p, 0xa89a88, 18, 2.4); ctx.shake(0.26);
      ctx.Audio.tone(66, 0.35, "sine", 0.3, 40); ctx.Audio.noise(0.14, 0.16);
    }
    placeAt(dk.g, LAYOUT.dk.s, LAYOUT.dk.l, floorH(LAYOUT.dk.s), LAYOUT.dk.s, LAYOUT.dk.l + 5);
  }
  function dkRubbleHit(ctx, n) {
    const rocks = S.rubbleMesh.children;
    for (let row = 0; row < 3; row++) {
      const rock = rocks[row * 3 + DK_COLUMNS[n]];
      const at = rock.getWorldPosition(new V3());
      const side = DK_COLUMNS[n] === 0 ? -1 : DK_COLUMNS[n] === 2 ? 1 : (row % 2 ? -1 : 1);
      rock.userData.flight = { v: new V3(side * (4.8 + row * 0.6), 2.2 + row * 0.65, -3.4 - row * 0.5),
        spin: new V3(2.4 + row, side * 1.8, side * 3.1), age: 0 };
      GameFx.debris(at, 0x4f4a5a, n === 2 ? 8 : 5, n === 2 ? 6 : 4, 0.85);
    }
    const at = rocks[DK_COLUMNS[n]].getWorldPosition(new V3());
    const up = at.clone().sub(center).normalize();
    const forward = GameShared.projectTangent(T, up);
    Dust.impact(at, up, forward, 1.45, 0xa89a88);
    ctx.Audio.effect("shatter", { pos: at, force: n === 2 ? 1.5 : 0.9, mass: 2 });
    ctx.shake(n === 2 ? 0.40 : 0.19);
    Characters.startle();
    ctx.Particles.spawn(at, 0x8a8070, n === 2 ? 26 : 12, 4);
    if (n === 2) rubbleSolid.gone = true;
  }
  // Simulate the actual nine meshes, in the wall's local frame. +Z faces the chamber.
  function updateRubble(dt) {
    for (const rock of S.rubbleMesh.children) {
      const f = rock.userData.flight;
      if (!f || f.settled) continue;
      f.age += dt;
      f.v.y -= 13 * dt;
      rock.position.addScaledVector(f.v, dt);
      rock.rotation.x += f.spin.x * dt; rock.rotation.y += f.spin.y * dt; rock.rotation.z += f.spin.z * dt;
      const radius = 0.92 * rock.scale.x;
      if (rock.position.y < radius) {
        rock.position.y = radius;
        if (f.v.y < 0) f.v.y *= -0.28;
        f.v.x *= Math.exp(-3.6 * dt); f.v.z *= Math.exp(-3.6 * dt);
        f.spin.multiplyScalar(Math.exp(-4 * dt));
      }
      if (Math.abs(rock.position.x) > 5.8) { rock.position.x = Math.sign(rock.position.x) * 5.8; f.v.x *= -0.22; }
      if (f.age > 2.8 || (f.age > 0.6 && f.v.length() < 0.2)) {
        f.settled = true; f.v.set(0,0,0); f.spin.set(0,0,0);
      }
    }
  }
  function dkCall(t, hs, hl, after) {
    const k = smooth(0, 0.28, t) * (1 - smooth(0.85, 1.15, t));
    placeAt(dk.g, S.dk.s, 0, floorH(S.dk.s), Math.min(hs, S.dk.s - 3), hl);
    const a = dk.arms[1]; a.userData.rescuePose = true;
    a.rotation.z = -2.8 + 1.05 * k;
    a.rotation.x = -0.85 * k;
    dk.elbows[1].rotation.x = (0.8 + 0.5 * Math.sin(t * 13)) * k;
    if (after) dk.elbows[1].rotation.x += 0.35 * k;
  }
  function dkStrikePose(t) {
    const u = clamp((t - DK_STRIKE_START) / DK_STRIKE_PERIOD, 0, 3);
    const n = Math.min(2, Math.floor(u)), phase = u - n;
    const wind = smooth(0, 0.34, phase);
    const thrust = smooth(0.34, DK_CONTACT, phase);
    const recover = smooth(DK_CONTACT + 0.06, 1, phase);
    const angle = (0.62 * wind - 2.05 * thrust) * (1 - recover);
    dk.arms.forEach((a, i) => {
      // Wall-local +X is character-local -X when he faces the exit.
      const striking = n === 2 || i === n;
      a.userData.rescuePose = true;
      a.rotation.x = striking ? angle : -0.24 * wind * (1 - recover);
      dk.elbows[i].rotation.x = striking ? (1.45 * wind - 1.32 * thrust) * (1 - recover) : 0.45 * wind * (1 - recover);
      a.rotation.z = (i ? -1 : 1) * (2.8 + (striking ? 0.23 * thrust * (1 - recover) : 0));
    });
    const lateral = (n === 0 ? 0.85 : n === 1 ? -0.85 : 0) * Math.sin(Math.PI * phase);
    const lean = 0.24 * thrust * (1 - recover);
    S.dk.s = LAYOUT.rubble.s0 - 1.65 + lean;
    S.dk.l = lateral;
    placeAt(dk.g, S.dk.s, lateral, floorH(S.dk.s) - 0.16 * wind * (1 - thrust), S.dk.s + 5, lateral + (n === 0 ? -0.5 : n === 1 ? 0.5 : 0) * wind * (1 - thrust));
    dkSolid.cs = S.dk.s; dkSolid.cl = lateral;
  }
  function updateRescue(dt, P, ctx, hs, hl) {
    if (!S.rescued) return;
    const t0 = S.rescueT;
    if (S.freedTalk === "on") return;                    // the talk was queued behind another scene
    S.rescueT += dt;
    updateRubble(dt);
    const t = S.rescueT;
    const at = k => t >= k && t0 < k;
    if (t >= R_FREE && !S.release && S.cart.state !== "arrived") { S.rescueT = R_FREE; poseFree(R_FREE, () => false, ctx); return; }
    if (t < R_TALK) { poseRelease(t, t0, ctx); return; }
    if (S.freedTalk !== "done") {                         // free at last: the three of them talk
      S.rescueT = R_TALK;
      poseRelease(R_TALK, R_TALK, ctx);
      if (!S.freedTalk) talkFreed(ctx);
      return;
    }
    if (t < DK_STRIKE_START) {                            // he walks to the rubble, around the post
      const k = smooth(R_TALK, DK_STRIKE_START, t), D = LAYOUT.dk, s1 = LAYOUT.rubble.s0 - 1.65;
      S.dk.s = D.s + (s1 - D.s) * k;
      S.dk.l = D.l * (1 - smooth(0.45, 1, k));
      placeAt(dk.g, S.dk.s, S.dk.l, floorH(S.dk.s), S.dk.s + 5, S.dk.l * 0.5);
      dkSolid.cs = S.dk.s; dkSolid.cl = S.dk.l;
      dkRestArms();
    } else if (t < DK_STRIKE_END || S.dk.state === "holding") {
      // Count crossed contact thresholds even if a frame runs late.
      if (t < DK_STRIKE_END) dkStrikePose(t);
      while (S.dk.hits < 3 && t >= DK_STRIKE_START + (S.dk.hits + DK_CONTACT) * DK_STRIKE_PERIOD) {
        dkRubbleHit(ctx, S.dk.hits++);
      }
      if (t < DK_STRIKE_END) return;
      dkRestArms();
      if (at(DK_STRIKE_END) && ctx.say) ctx.say("ape", "אוּ־אוּ! אור יום! אחריי!", dk.g);
      if (t < DK_CALL_END) { dkCall(t - DK_STRIKE_END, hs, hl, true); return; }
      S.dk.l = 0;
      S.dk.state = "walk";
      ctx.Audio.gate();
      Characters.cheer();
      ctx.toast("דונקי קונג מצטרף למסע!", 2600);
      if (ctx.say) ctx.say("brother", "מהר, לפני שהנבל הקטן בורח!", luigi.g);
      else ctx.hint("צאו בעקבות דונקי קונג אל אור היום.", 6000);
    }
    if (S.dk.state === "walk") {                     // DK walks out ahead and waits by the launch pad
      S.dk.s = Math.min(LAYOUT.pad.s - 2.5, S.dk.s + 5 * dt);
      placeAt(dk.g, S.dk.s, S.dk.s > 160 ? 3.5 : 0, terrainH(S.dk.s, S.dk.s > 160 ? 3.5 : 0), S.dk.s + 3, 3.5);
      dkSolid.gone = true;
      if (S.dk.s >= LAYOUT.pad.s - 2.5) { S.dk.state = "waiting"; S.luigi.state = "exit"; }
    }
  }

  // ---- the story told in talks (issue #155) ----
  // Four scenes: at the landing the brother guesses who knocks (a friend calling for help from the
  // mountain); at the spur wall he hears that the knocks come from behind it; at the junction the
  // big ape answers from the tunnel and says why he cannot leave and what he needs; after the
  // release the three of them talk and he tells who shut him in and where the villain went.
  // Each line: who says it, the text, the gestures (brother, hero: js/characters.js and index.html's
  // HERO_GESTURES; ape: his own, below); voice: a voice from out of sight. index.html's talkScene
  // shows the bubbles, says the lines and waits for Next.
  const speakerOf = (who, ctx) => who === "brother" ? luigi.g : who === "ape" ? dk.g : who === "hero" ? ctx.hero : null;
  function talk(ctx, id, o) {
    let cur = null, last = {};
    const layer = (now, before, k) => (before && before !== now ? [[before, 1 - k]] : []).concat(now ? [[now, before === now ? 1 : k]] : []).filter(([, w]) => w > 0.001);
    const clear = () => { Characters.gesture(luigi.g, []); ctx.heroGesture([]); };
    const played = ctx.talk(id, {
      score: o.score, heading: o.heading, text: o.text, color: o.color,
      start() { if (o.start) o.start(); },
      lines: o.lines.map(L => ({ who: L.who, text: L.text, start: L.start, obj: L.voice ? null : () => speakerOf(L.who, ctx) })),
      act(i, t, dt) {
        const L = o.lines[i], k = smooth(0, 0.35, t);
        if (L !== cur) { last = cur || {}; cur = L; }
        Characters.gesture(luigi.g, layer(L.brother, last.brother, k));
        ctx.heroGesture(layer(L.hero, last.hero, k).map(([name, w]) => ({ name, k: w })));
        if (o.act) o.act(i, t, L);
      },
      finish() { clear(); if (o.finish) o.finish(); },
      frame: o.frame
    });
    if (!played) { clear(); if (o.finish) o.finish(); }   // no scenes (?fx=-drama): a hint says the gist
    return played;
  }
  // a shot of the speaker's head from the side of whoever he talks to
  const headOf = (obj, h) => obj.getWorldPosition(new V3()).addScaledVector(obj.getWorldPosition(new V3()).sub(center).normalize(), h);
  function faceShot(at, toward, back, height, side) {
    const up = at.clone().sub(center).normalize();
    const dir = GameShared.projectTangent(toward.clone().sub(at), up).normalize();
    const across = new V3().crossVectors(up, dir);
    return { pos: at.clone().addScaledVector(dir, back).addScaledVector(up, height).addScaledVector(across, side), look: at.clone() };
  }
  // two of them in one frame, from one side of the line between them (a, b in a fixed order, so
  // the camera never jumps across it), the one who speaks (first: a) a little nearer the middle
  function twoShot(a, b, first, dist) {
    const ha = headOf(a, 1.3), hb = headOf(b, 1.3), mid = ha.clone().lerp(hb, first ? 0.42 : 0.58);
    const up = mid.clone().sub(center).normalize();
    const ab = GameShared.projectTangent(hb.clone().sub(ha), up).normalize();
    const side = new V3().crossVectors(up, ab);
    return { pos: mid.clone().addScaledVector(side, dist || 5.2).addScaledVector(up, 1.1).addScaledVector(ab, first ? -0.8 : 0.8), look: mid };
  }
  const say = (ctx, text, ms) => ctx.hint(text, ms || 8000);
  function talkLanding(ctx, hs, hl) {
    S.talked.landing = true;
    // a player who ran ahead: the brother catches up with him for the talk
    const st = S.luigi;
    if (Math.hypot(hs - 1.5, hl - 2.6) > 5) st.at = { s: hs + 0.6, l: hl + (hl > 0 ? -2.4 : 2.4) };
    talk(ctx, "mine-landing", {
      score: "tension", heading: "מכרות הבזלת", text: "מי דופק בתוך ההר?", color: "warm",
      start() { if (ctx.facePlayer) ctx.facePlayer(luigi.g.getWorldPosition(new V3())); },
      lines: [
        { who: "brother", text: "שמעת? בום, בום, בום. ושוב שלוש פעמים.", brother: "show", hero: "brace" },
        { who: "hero", text: "סלע שנופל לא דופק בקצב. מישהו עושה את זה בכוונה.", hero: "talk", brother: "show" },
        { who: "brother", text: "כמו שאני הבהבתי לך בעששית מהטחנה. ככה קוראים לעזרה.", brother: "talk" },
        { who: "hero", text: "אבל מאיפה? מסביב יש רק ג׳ונגל.", hero: "wide" },
        { who: "brother", text: "החבטות באות מתוך ההר. יש לי השערה: הנבל הצעיר העיף לכאן אחד מהחברים שלנו.", brother: "point", hero: "talk" },
        { who: "hero", text: "אז הולכים אחרי החבטות, עד ההר.", hero: "fist", brother: "up" }
      ],
      frame(i) { return twoShot(ctx.hero, luigi.g, i % 2 === 1); },
      finish() { S.luigi.go = true; }
    }) || say(ctx, "בום, בום, בום... שלוש חבטות מתוך ההר.\nלואיג׳י חושב שמישהו קורא לעזרה. לכו אחרי החבטות!");
  }
  function talkWall(ctx, P) {
    S.talked.wall = true;
    const W = LAYOUT.luigiWall;
    if (S.luigi.state !== "wall") { S.luigi.state = "wall"; S.luigi.s = W.s; }
    placeAt(luigi.g, W.s, W.l, terrainH(W.s, W.l), W.s - 3, 0);
    const glove = P.hasPower;
    const wallAt = worldPos(sp.wallS, 0, 3);
    talk(ctx, "mine-wall", {
      score: "tension", heading: "קיר של בזלת", text: "למה לשבור אותו?", color: "warm",
      start() { if (ctx.facePlayer) ctx.facePlayer(wallAt); },
      lines: [
        { who: "hero", text: "קיר סלע. הדרך להר חסומה.", hero: "wide" },
        { who: "brother", text: "תקשיב… החבטות באות בדיוק מאחוריו.", brother: "point" },
        { who: "hero", text: "אולי נעקוף אותו?", hero: "talk", brother: "point" },
        { who: "brother", text: "הצדדים תלולים מדי, ניסיתי. הדרך היחידה להר עוברת דרך הקיר.", brother: "talk" },
        glove ? { who: "brother", text: "בשביל זה מצאנו את הכפפה! החזק את האגרוף עד שהוא זוהר, ושחרר. שכבה אחרי שכבה.", brother: "show", hero: "fist" }
              : { who: "brother", text: "ראיתי כפפה זוהרת על המזבח בדרך. אולי היא חזקה מספיק.", brother: "point" },
        glove ? { who: "hero", text: "שלוש שכבות, שלושה אגרופים. מתחילים.", hero: "fist" }
              : { who: "hero", text: "אני חוזר להביא אותה.", hero: "talk" }
      ],
      frame(i) {
        if (i === 1) return faceShot(headOf(luigi.g, 1.5), wallAt, -4.5, 1.6, 2.2);       // over his shoulder: the wall
        // from behind the two of them, up the middle of the spur: they and the wall in one frame
        // (a side shot would sit in the boulders of the yard)
        const W = LAYOUT.luigiWall, mid = worldPos(W.s + 1.5, 0.6, 1.6);
        return { pos: worldPos(W.s - 8.5, -1.2, 6.5), look: mid };           // high: over the yard's boulders
      }
    }) || say(ctx, "לואיג׳י: ״החבטות באות מאחורי הקיר, ואין דרך לעקוף.\nאגרוף עוצמה שובר אותו, שכבה אחרי שכבה.״");
  }
  function talkJunction(ctx) {
    S.talked.junction = true;
    const tunnel = worldPos(LAYOUT.chamber.s0, 0, LAYOUT.floorTop + 1.5);
    talk(ctx, "mine-junction", {
      score: "tension", heading: "הצומת", text: "מי שם, בסוף המנהרה?", color: "warm",
      start() { if (ctx.facePlayer) ctx.facePlayer(luigi.g.getWorldPosition(new V3())); },
      lines: [
        { who: "brother", text: "המסילה מתפצלת. והחבטות פה חזקות מתמיד.", brother: "point" },
        { who: "hero", text: "הלו! מי שם?", hero: "wave" },
        { who: "ape", voice: true, text: "אוּ־אוּ! אני פה, בסוף המנהרה הישרה!", hero: "brace", brother: "show" },
        { who: "brother", text: "זה דונקי קונג! מכוכב הבית!", brother: "up", hero: "wide" },
        { who: "ape", voice: true, text: "התקרה נסדקה, וסלע ענק נפל ממנה ודחק אותי לצד. הרגליים שלי תקועות מתחתיו.", brother: "show" },
        { who: "hero", text: "אז תעזוב את הקורה ותדחוף אותו!", hero: "talk" },
        { who: "ape", voice: true, text: "הידיים שלי מחזיקות את התקרה. אם אעזוב, הכול יקרוס. צריך מכה חזקה בסלע, וקורה חדשה במקומי.", hero: "brace" },
        { who: "brother", text: "העגלה הזאת! היא מלאה קורות, והיא תעיף את הסלע. אבל גוש בזלת תוקע לה את הגלגלים.", brother: "point" },
        { who: "hero", text: "את הגוש אני שובר. ואתה תכוון את המסילה ישר אליו.", hero: "fist" },
        { who: "brother", text: "ישר אל החבטות. בוא אליי לידית, ואראה לך איך מכוונים.", brother: "show", hero: "up" }
      ],
      frame(i, t) {
        if ([2, 4, 6].includes(i)) {                              // the voice from the tunnel: down the straight track
          const from = worldPos(105 - 0.3 * t, 1.5, LAYOUT.floorTop + 2.6);
          return { pos: from, look: tunnel };
        }
        // the junction from the climb: the hero, the cart and its block, the brother at the switch
        return { pos: worldPos(97.4, 3.4, LAYOUT.floorTop + 4.0), look: worldPos(108.2, -1.8, LAYOUT.floorTop + 0.6) };
      }
    }) || say(ctx, "דונקי קונג עונה מסוף המנהרה הישרה: הוא מחזיק את התקרה, וסלע תקוע על הרגליים שלו.\nשברו את הגוש שתוקע את עגלת הקורות, ולואיג׳י יכוון את המסילה אליו.", 10000);
  }
  // the first time at the lever: what the arrow means (issue #155); then he throws the switch
  function talkSwitch(ctx) {
    S.talked.switch = true;
    const ft = LAYOUT.floorTop;
    talk(ctx, "mine-switch-talk", {
      score: "tension", heading: "הידית והחץ", text: "לאן תיסע העגלה?", color: "warm",
      start() { if (ctx.facePlayer) ctx.facePlayer(luigi.g.getWorldPosition(new V3())); },
      lines: [
        { who: "brother", text: "רואה את החץ הצהוב? הוא מראה לאן העגלה תיסע.", brother: "point", hero: "talk" },
        { who: "brother", text: "עכשיו הוא פונה ימינה, אל המנהרה עם האיקס האדום. שם המסילה נגמרת בקיר.", brother: "point" },
        { who: "hero", text: "והחבטות באות מהמנהרה הישרה.", hero: "point", brother: "show" },
        { who: "brother", text: "אז אני מושך את הידית, והמסילה זזה. תסתכל על החץ!", brother: "show", hero: "up" }
      ],
      frame(i) {
        if (i === 0) return { pos: worldPos(107.2, -0.6, ft + 2.6), look: worldPos(111.6, -3.0, ft + 2.8) };                       // the arrow on its post
        if (i === 1) return { pos: worldPos(109.0, 1.0, ft + 3.2), look: worldPos(119.5, 11.5, ft + 1.6) };  // the right tunnel and its cross
        if (i === 2) return { pos: worldPos(109.4, 1.6, ft + 2.6), look: worldPos(124, 0, ft + 1.6) };       // down the straight one
        return twoShot(ctx.hero, luigi.g, false);
      },
      finish() { throwSwitch(ctx); }
    }) || say(ctx, "לואיג׳י: ״החץ הצהוב מראה לאן העגלה תיסע.\nעכשיו הוא פונה ימינה, אל המבוי הסתום. אני מעביר את הידית.״");
  }
  // the big ape's own gestures while he talks: his arms are the level's (the shoulders turn)
  function apeTalkPose(kind, t) {
    const R = S.release, f = R ? R.free : 1, o = R ? R.hold : 0;
    if (kind === "up") { armPose(0, 0.25 * Math.sin(t * 11), 0.5, 0.2); armPose(1, 0.25 * Math.sin(t * 11 + 1), 0.5, 0.2); return; }
    if (kind === "point") {                         // toward the rubble and the daylight past it
      armPose(o, 0, 2.8);
      aimArm(f, localPos(LAYOUT.rubble.s0, 0, floorH(LAYOUT.rubble.s0) + 2.6), 1);
      return;
    }
    armPose(o, 0, 2.8);
    armPose(f, -0.55 - 0.28 * Math.sin(t * 5.2), 2.5, 0.35 + 0.2 * Math.sin(t * 3.4));
  }
  function talkFreed(ctx) {
    S.freedTalk = "on";
    const dkHead = () => headOf(dk.g, 2.6);
    talk(ctx, "mine-freed", {
      score: "home", heading: "דונקי קונג חופשי", text: "קורה חדשה מחזיקה את התקרה", color: "gold",
      start() {
        Characters.cheer();
        if (ctx.facePlayer) ctx.facePlayer(dk.g.getWorldPosition(new V3()));
      },
      lines: [
        { who: "ape", text: "אוּ־אוּ… הקורה מחזיקה, והסלע כבר לא עליי! הידיים שלי לא הרגישו כלום.", ape: "up", hero: "up", brother: "up" },
        { who: "hero", text: "שמענו כל דפיקה שלך, כל הדרך מהג׳ונגל.", hero: "talk" },
        { who: "brother", text: "ניחשתי שמי שדופק שלוש פעמים קורא לעזרה. לא ניחשתי שזה אתה, ענק!", brother: "show" },
        { who: "ape", text: "הנבל הקטן עם המכחול העיף אותי לכאן. הוא צייר סדק בתקרה, הסלע נפל עליי, והוא סתם את היציאה באבנים.", ape: "talk", hero: "brace" },
        { who: "hero", text: "ראית לאן הוא הלך?", hero: "talk" },
        { who: "ape", text: "למשטח השיגור, למעלה באור. תתרחקו, אני מפרק את האבנים!", ape: "point", hero: "fist", brother: "up" }
      ],
      act(i, t, L) { apeTalkPose(L.ape || "talk", t); },
      frame(i, t) {
        if (i === 0) return faceShot(dkHead(), ctx.P.pos, 5.2, 0.2, 1.8);
        if ([3, 5].includes(i)) return faceShot(dkHead(), ctx.P.pos, 5.6, 0.4, -1.6);
        return twoShot(ctx.hero, dk.g, true, 6.5);
      },
      finish() { S.freedTalk = "done"; }
    }) || say(ctx, "דונקי קונג חופשי! הנבל הצעיר סתם את היציאה בסלעים וברח למשטח השיגור.");
  }

  // ---- the young villain at the launch pad ----
  function updateJr(dt, P, ctx, hs, hl) {
    const j = S.jr, J = LAYOUT.jr;
    if (j.state === "off") {
      if (S.rescued && S.dk.state !== "holding" && hs > 152) {
        j.state = "aim"; j.t = 0; jr.g.visible = true;
        ctx.toast("באוזר ג׳וניור!", 2400);
        if (!ctx.scene("mine-villain", {
          score: "danger", heading: "במשטח השיגור", text: "שימו לב למכחול",
          color: "violet", duration: 1.7, start: Characters.startle, frame: () => cameraShot(P)
        })) ctx.Audio.roar();
        split("villain");
      }
      return;
    }
    j.t += dt;
    if (j.state === "aim") {
      placeAt(jr.g, J.s, J.l, 0, hs, hl);
      jr.g.position.addScaledVector(jr.g.position.clone().normalize(), Math.max(0, 1.6 - j.t * 3));
      jr.brush.rotation.x = -1.2 * smooth(0, 1, j.t);
      jr.tip.material.emissiveIntensity = 0.6 + 1.4 * smooth(0.5, 1.8, j.t);
      if (j.t > 0.8 && !j.taunt) { j.taunt = true; ctx.hint("הוא מכוון אליכם את המכחול!\nואז הוא צוחק וממריא לאורך מסלול השיגור...", 5000); ctx.Audio.fire(); }
      if (j.t > 2.4) { j.state = "leave"; j.t = 0; ctx.Particles.spawn(jr.tip.getWorldPosition(new V3()), 0xb050ff, 20, 3); }
    } else if (j.state === "leave") {
      placeAt(jr.g, J.s, J.l, 1.5 * j.t * j.t * 4, hs, hl);
      jr.g.rotateY(j.t * 9);
      if (j.t > 1.6) { jr.g.visible = false; j.state = "gone"; }
      if (j.t > 0.8 && !S.gateOpen) {
        S.gateOpen = true;
        ctx.revealGate();
        ctx.toast("הוא עף מכאן! השער פתוח.", 2600);
        ctx.hint("היכנסו לשער עם לואיג׳י ודונקי קונג.\nהיזהרו מבאוזר ג׳וניור בדרך!", 6000);
      }
    }
  }

  // ---- punch ----
  function aim(P, dir, up) {
    const hp = P.pos.clone().sub(center);
    let best = null, bestD = 4.6;
    const consider = (local, ok) => {
      if (!ok) return;
      const d = local.distanceTo(hp);
      if (d >= bestD) return;
      const to = GameShared.projectTangent(local.clone().sub(hp), up);
      if (to.dot(dir) < -0.2) return;
      best = to; bestD = d;
    };
    for (const b of breakables) if (!b.solid.gone) consider(localPos(b.kind === "wall" ? b.solid.s0 : b.s, b.l, b.h), true);
    if (S.beetle && !S.beetle.dead) consider(localPos(S.beetle.s, S.beetle.l, 0.6), true);
    return best || dir;
  }
  function once(key, ctx, text, ms) { if (!S.hints[key]) { S.hints[key] = true; ctx.hint(text, ms || 6000); } }
  function punchHit(P, fwd, up) {
    const ctx = env;
    const origin = P.pos.clone().addScaledVector(up, 0.9).addScaledVector(fwd, 1.2).sub(center);
    const power = !!P.punchPower;
    let hit = 0;
    for (const b of breakables) {
      if (b.solid.gone) continue;
      const near = b.kind === "wall" || b.kind === "grotto" ? distToWall(b, origin) : localPos(b.s, b.l, b.h).distanceTo(origin);
      if (near > 2.5) continue;
      hit++;
      const wp = localPos(b.kind === "wall" ? b.solid.s0 : b.s, b.l, b.h).add(center);
      if (power) {
        if (b.kind === "wall") {
          b.broken++; refreshSpurWall();             // only one slab per completed swing
          const left = sp.wallLayers - b.broken;
          ctx.toast(left === 0 ? "נפתח מעבר בקיר!" : `שברתם ${b.broken} מתוך ${sp.wallLayers} שכבות · נותרו ${left}`, 2200);
        } else {
          b.solid.gone = true; b.mesh.visible = false;
        }
        ctx.Audio.effect("shatter", { pos: wp, force: 1, mass: 1.3 }); ctx.shake(0.25);
        Dust.impact(wp, up, fwd, 1.45, 0xc9bcb4);
        GameFx.debris(wp, 0x55505e, b.kind === "wall" || b.kind === "grotto" ? 18 : 12, 6, 1.3);          // chunks that fall and bounce
        if (b.gold) GameFx.debris(wp, 0xffc23a, 5, 5, 0.8);
        if (b.gold) { for (const c of S.veinCoins) { c.holder.visible = true; c.revealed = true; } ctx.toast("עורק זהב! מטבעות!", 1600); ctx.Audio.collect(); }
        if (b.kind === "grotto") ctx.toast("מערה נסתרת!", 1600);
        if (b.kind === "block") {
          S.cart.state = "rolling"; S.cart.v = 0.5; S.cart.t = 0;
          if (S.switchStraight) cartRunScene(ctx); else ctx.toast("העגלה מתגלגלת!", 1400);
        }
      } else {
        ctx.Audio.effect("wall", { pos: wp, force: 0.95 });
        Dust.impact(wp, up, fwd, 0.78);
        P.vel.addScaledVector(fwd, -6);
        once("tooHard", ctx, P.hasPower ? "הסלע קשה מדי לאגרוף מהיר.\nהחזיקו את כפתור האגרוף עד שהאגרוף יזהר, ואז שחררו." : "קלאנג! הסלע קשה מדי. אולי הכפפה הזוהרת תעזור.", 6500);
      }
    }
    // the beetle: armour in front, a cracked back when it is stuck
    const e = S.beetle;
    if (e && !e.dead) {
      const bp = localPos(e.s, e.l, 0.6);
      if (bp.distanceTo(origin) < 2.6) {
        hit++;
        if (e.state === "stuck" && power) {
          e.dead = true; e.t = 0;
          env.cue("pop");
          ctx.Audio.bossHit(); ctx.shake(0.2);
          Dust.impact(bp.clone().add(center), up, fwd, 1.22);
          ctx.strike(bp.clone().add(center), true);
          S.beetleCoins.forEach((c, k) => { c.s = e.s + Math.cos(k * 2.1) * 1.4; c.l = e.l + Math.sin(k * 2.1) * 1.4; put(c.holder, c.s, c.l, terrainH(c.s, c.l)); c.holder.visible = true; c.revealed = true; });
        } else {
          ctx.Audio.tone(1000, 0.08, "square", 0.12);
          Dust.impact(bp.clone().add(center), up, fwd, 0.8);
          ctx.strike(bp.clone().add(center), false);
          if (e.state !== "stuck") { e.knock = power ? 3 : 1.5; }
          once("beetleArmour", ctx, e.state === "stuck" ? "החזיקו את כפתור האגרוף לטעינה, ואז הכו בגב הסדוק!" : "השריון מגן עליה מלפנים. זוזו הצידה כשהיא מסתערת כדי שתפספס ותיתקע.", 6500);
        }
      }
    }
    // rolling stones shatter under a power punch
    if (power) for (const st of S.stones) {
      if (localPos(st.s, st.l, floorH(st.s) + st.r).distanceTo(origin) < st.r + 1.4) { st.gone = true; hit++; Dust.impact(localPos(st.s, st.l, floorH(st.s) + 1).add(center), up, fwd, 1.3, 0xc0b9ba); GameFx.debris(localPos(st.s, st.l, floorH(st.s) + 1).add(center), 0x6a6470, 10, 6, 1.1); ctx.Audio.boom(); }
    }
    // DK's beam: never break it
    if (!S.rescued) {
      const dp = localPos(LAYOUT.dk.s, LAYOUT.dk.l, floorH(LAYOUT.dk.s) + 1.6);
      if (dp.distanceTo(origin) < 3.0) {
        hit++; S.beamWarns++; S.beamWarnT = 1.2;
        ctx.Audio.boom(); ctx.shake(0.45);
        Dust.impact(dp.clone().add(center), up, fwd, 0.94, 0xc9bcb4);
        ctx.toast("זהירות! התקרה רועדת.", 1800);
        ctx.hint("הקורה של דונקי קונג מחזיקה את התקרה.\nמצאו לו קורה אחרת בלי לשבור אותה.", 7000);
      }
    }
    return hit;
  }
  function distToWall(b, p) {
    // distance from a local point to the middle line of a cracked wall
    const c = coordsOf(p.clone().normalize()), h = p.length() - R;
    if (b.kind === "wall") return Math.hypot(c.s - b.solid.s0, Math.max(0, Math.abs(c.l) - sp.open), Math.max(0, h - 4));
    const g = LAYOUT.grotto;
    return Math.hypot(c.l - b.l, Math.max(0, g.s0 - c.s, c.s - g.s1), Math.max(0, h - 4));
  }

  // ---- pickups ----
  function updatePickups(dt, P, ctx, hs, hl, hh) {
    if (!P.hasPower && S.shrine.visible) {
      S.glove.rotation.y += dt * 1.6; S.glove.position.y = 1.5 + Math.sin(S.t * 2) * 0.12;
      if (Math.hypot(hs - LAYOUT.shrine.s, hl - LAYOUT.shrine.l) < 1.7 && hh < 2.5) {
        P.hasPower = true; S.shrine.visible = false;
        shrineSolid.gone = true;
        if (!ctx.celebrateAbility("אגרוף עוצמה", "gold", 0xffa040)) {
          ctx.Audio.victory();
          ctx.Particles.spawn(worldPos(LAYOUT.shrine.s, 0, 1.5), 0xffa040, 40, 5);
        }
        ctx.toast("אגרוף עוצמה!", 2400);
        ctx.hint(ctx.isTouch ? "החזיקו את כפתור האגרוף עד שהאגרוף יזהר, ואז שחררו.\nאגרוף עוצמה שובר סלע סדוק." : "החזיקו את J או F עד שהאגרוף יזהר, ואז שחררו.\nאגרוף עוצמה שובר סלע סדוק.", 9000);
        split("glove");
      }
    }
    for (const c of coins) {
      if (c.taken || !c.holder.visible) continue;
      c.spin.rotation.y += dt * 3;
      if (Math.hypot(hs - c.s, hl - c.l) < 1.3 && Math.abs(hh - terrainH(c.s, c.l) - 0.6) < 1.6) {
        c.taken = true; c.holder.visible = false; S.coins++;
        P.coins = (P.coins || 0) + 1;                  // coins carry over to stars 3 and 4 (abilities)
        ctx.Audio.collect();
        if (P.coins % 10 === 0 && P.health < 3) { P.health++; ctx.cue("heart"); ctx.toast("10 מטבעות החזירו לכם לב!", 1600); }
        else if (P.coins % 10 === 0) ctx.toast(P.coins + " מטבעות!", 1200);
        ctx.Particles.spawn(worldPos(c.s, c.l, terrainH(c.s, c.l) + 1), 0xffd84a, 8, 2.5);
        env.refreshHud && env.refreshHud();
      }
    }
  }

  // ---- hints, checkpoints, splits ----
  function updateHints(P, ctx, s, l) {
    const h = (k, cond, text, ms) => { if (cond) once(k, ctx, text, ms); };
    // the talks (issue #155): each once, the first after the first three knocks
    if (!S.talked.landing && s < wallFront - 3 && S.t > 4.0) talkLanding(ctx, s, l);
    if (!S.talked.wall && S.luigi.go && s > 24.5 && s < wallFront && !spurWall.solid.gone) talkWall(ctx, P);
    if (!S.talked.junction && s > 101.5 && s < 112 && !S.rescued && S.luigi.state === "switch") talkJunction(ctx);
    h("glove", s > 5 && s < 12 && !P.hasPower, "כפפה זוהרת על המזבח. אספו אותה!");
    h("spurWall", s > 27 && s < wallFront + 0.4 && P.hasPower && !spurWall.solid.gone,
      "שלוש שכבות של סלע סדוק.\nלכל שכבה צריך אגרוף עוצמה אחד: החזיקו את כפתור האגרוף ואז שחררו.");
    h("valley", s > 35 && s < 40, "חיפושית בזלת! השריון מגן עליה מלפנים.\nכשהיא מסתערת, זוזו הצידה כדי שתפספס.", 7000);
    h("grotto", s > 47 && s < 56 && l < -4, "משהו זהוב מנצנץ בקיר הסדוק משמאל...");
    h("mine", s > 57 && s < 62, "הקופים שעל הקורות מגלגלים אבנים במורד המסילה.\nחכו בגומחה עם עששית ואז רוצו לבאה.", 8000);
    h("junction", s > 101 && s < 106 && S.talked.junction, "שברו את הגוש שתוקע את העגלה באגרוף עוצמה.\nהחבטות מגיעות מהמנהרה הישרה.", 8000);
    h("luigi", s > 106 && s < 116 && !S.switchCount, "גשו ללואיג׳י כדי להחליף מסילה.\nהחץ הצהוב מראה לאן העגלה תיסע.", 6000);
    h("dk", s > 124 && !S.rescued && S.cart.state !== "rolling", "דונקי קונג מחזיק את התקרה הסדוקה. אם יעזוב, היא תקרוס.\nשלחו לו את עגלת הקורות מהצומת, ואל תשברו את הקורה שלו.", 8000);
  }
  function split(name) {
    if (S.splits.some(x => x.name === name)) return;
    const prev = S.splits.length ? S.splits[S.splits.length - 1].t : 0;
    S.splits.push({ name, t: S.t, seg: S.t - prev });
  }
  function checkpointUpdate(P, ctx, s, l, hh) {
    if (!ctx.grounded) return;
    const cps = LAYOUT.checkpoints;
    for (let i = cps.length - 1; i > S.cp; i--) {
      if (s >= cps[i].s && s < cps[i].s + 25 && Math.abs(l) < 10 && Math.abs(hh - floorH(s)) < 1.2) {
        if (cps[i].name === "exit" && !S.rescued) continue;
        S.cp = i; split(cps[i].name); break;
      }
    }
  }
  function respawn(P, hooks, hurtRestore) {
    const cp = LAYOUT.checkpoints[S.cp];
    const pos = worldPos(cp.s, cp.l, terrainH(cp.s, cp.l) + 0.05);
    const up = pos.clone().sub(center).normalize();
    hooks.teleport(pos, GameShared.projectTangent(T, up));
    if (hurtRestore) hooks.restoreHealth();
    hooks.fade();
    S.stones = [];
  }

  function updateNight() {
    const night = (GameShared.sky && GameShared.sky.night) || 0;
    if (crackMat) crackMat.emissiveIntensity = 0.9 + 1.2 * night;
    if (lampMat) lampMat.emissiveIntensity = 1.2 + 1.0 * night;
    if (goldMat) goldMat.emissiveIntensity = 0.7 + 0.8 * night;
  }

  function update(dt, ctx) {
    const P = ctx.P;
    S.t += dt;
    const c = coordsAt(P.pos), hh = heightAt(P.pos);
    updateNight();
    updateThuds(dt, ctx, c.s, c.l);
    updateLuigi(dt, P, ctx, c.s, c.l);
    updatePickups(dt, P, ctx, c.s, c.l, hh);
    updateBeetle(dt, P, ctx, c.s, c.l, hh);
    updateMonkeys(dt, P, ctx, c.s, c.l, hh);
    updateSwitch(dt, P, ctx, c.s, c.l, hh);
    updateCart(dt, P, ctx, c.s, c.l, hh);
    updateBoulder(dt, ctx);
    updatePinned(dt);
    updateRescue(dt, P, ctx, c.s, c.l);
    updateJr(dt, P, ctx, c.s, c.l);
    if (S.beamWarnT > 0) {                       // the roof trembles after a punch at DK's beam
      S.beamWarnT -= dt;
      if (S.slabMesh) S.slabMesh.position.copy(localPos((LAYOUT.slab.s0 + LAYOUT.slab.s1) / 2, 0, LAYOUT.slab.bottom - Math.max(0, S.beamWarnT) * 0.25 * Math.abs(Math.sin(S.t * 40))));
    }
    updateHints(P, ctx, c.s, c.l);
    checkpointUpdate(P, ctx, c.s, c.l, hh);
  }

  // slide down steep flanks, keep inside the walkable belt, and under the chamber roof
  function constrain(P, curH) {
    const c = coordsAt(P.pos);
    if (P.grounded) {
      const sl = slopeAt(c.s, c.l);
      const onSolid = solids.some(o => !o.gone && inFoot(o, c.s, c.l) && Math.abs(o.top - curH) < 0.3);
      if (sl.mag > 1.25 && !onSolid && curH > floorH(c.s) + 0.8) {
        const k = 7 * (1 / 60) / sl.mag;
        const s2 = c.s - sl.gs * k, l2 = c.l - sl.gl * k;
        P.pos.copy(worldPos(s2, l2, Math.max(curH - 0.12, terrainH(s2, l2))));
        P.grounded = false;
      }
    }
    if (Math.abs(c.l) > LAYOUT.edgeL) {
      const l = clamp(c.l, -LAYOUT.edgeL, LAYOUT.edgeL);
      P.pos.copy(worldPos(c.s, l, curH));
      P.vel.addScaledVector(B, -P.vel.dot(B));
    }
    const sb = LAYOUT.slab;
    if (c.s > sb.s0 && c.s < sb.s1 && Math.abs(c.l) < sb.half && curH < sb.bottom && curH > sb.bottom - 1.75) {
      P.pos.copy(worldPos(c.s, c.l, sb.bottom - 1.75));
      const up = P.pos.clone().sub(center).normalize(), vu = P.vel.dot(up);
      if (vu > 0) P.vel.addScaledVector(up, -vu);
    }
  }

  // ---- camera support ----
  function cameraFloor(pos) {
    const u = _c.copy(pos).sub(center);
    const h = u.length() - R; u.normalize();
    const c = coordsOf(u);
    let f = terrainH(c.s, c.l);
    for (const o of solids) {
      if (o.gone || o === cartSolid || o === dkSolid || h < o.bottom - 0.3 || !inFoot(o, c.s, c.l)) continue;
      if (o.top > f) f = o.top;
    }
    return { floor: f, h };
  }
  function cameraHint() { return null; }
  // the junction: back off so Luigi, the switch, the cart and both tunnel mouths fit together
  function cameraFocus(P) {
    if (S.rescued) return null;
    const c = coordsAt(P.pos);
    if (c.s < 101 || c.s > 117 || Math.abs(c.l) > 10) return null;
    const w = smooth(101, 104, c.s) * (1 - smooth(114, 117, c.s));
    return { point: worldPos(117, 3, LAYOUT.floorTop + 2), weight: w * 0.7 };
  }
  function cameraShot(P) {
    if (S.rescued && S.rescueT < DK_CALL_END) {
      // the release from the exit's side, down the gap between the ape and the cart: the post in
      // front, he and the beam going up, the two watching behind; then a cut to the rubble's blows
      const f = floorH(LAYOUT.dk.s), fr = floorH(LAYOUT.rubble.s0);
      const k = S.rescueT >= R_TALK ? 1 : 0;              // a cut, not a pan: a pan would cross his walk
      const pos = worldPos(133.6, -4.6, f + 3.4).lerp(worldPos(132.0, -6.4, fr + 3.5), k);
      const look = worldPos(127.2, -0.9, f + 2.2).lerp(worldPos(LAYOUT.rubble.s0 - 0.7, 0, fr + 2.0), k);
      return { pos, look, kind: "rescue" };
    }
    if (S.jr.state === "aim") {
      const c = coordsAt(P.pos);
      return { pos: worldPos(c.s - 6, c.l - 3, heightAt(P.pos) + 3.4), look: worldPos(LAYOUT.jr.s, LAYOUT.jr.l, 1.4), kind: "villain" };
    }
    return null;
  }
  function dayAxis() { const a = dirAt(90, 0), b = dirAt(91, 0); return { up: a, forward: b.sub(a) }; }

  function objective() {
    if (S.gateOpen) return "היכנסו לשער";
    if (S.rescued) return S.dk.state === "holding" ? "דונקי קונג ניצל!" : "החוצה אל אור היום";
    if (!env || !env.P || !env.P.hasPower) return "עקבו אחרי החבטות";
    if (S.cart && S.cart.state !== "parked") return "שחררו את דונקי קונג";
    return "גלו מי דופק";
  }
  function hudText() { const n = (env && env.P && env.P.coins) || 0; return "🍌 " + objective() + (n ? "   🪙 " + n : ""); }

  const debug = {
    get state() { return S; }, layout: LAYOUT,
    treeColliders() { const out = []; for (const b of treeGrid.values()) out.push(...b); return out; }, treeAt,
    coordsOf: (p) => coordsAt(p), worldPos, dirAt, query, terrainH, biome: () => bio, floorH,
    get beetle() { return S.beetle; },
    get spurWall() {
      return { front: spurWall.solid.s0, back: spurWall.solid.s1, broken: spurWall.broken,
        gone: spurWall.solid.gone, visibleLayers: spurWall.layers.map(layer => layer.visible) };
    },
    get breakables() { return breakables.map(b => ({ kind: b.kind, gone: !!b.solid.gone, s: b.s, l: b.l })); },
    get cart() { return Object.assign({}, S.cart); },
    get boulder() {
      const b = S.boulder, D = LAYOUT.dk, P = LAYOUT.post, r = LAYOUT.boulder.r;
      return { state: b.state, s: +b.s.toFixed(2), l: +b.l.toFixed(2),
        legs: +(Math.hypot(b.s - D.s, b.l - D.l) - r).toFixed(2),            // from his middle to its surface
        track: +(b.l + r).toFixed(2),                                          // how far it reaches over the track (l > -1: in the cart's way)
        post: +(Math.hypot(b.s - P.s, b.l - P.l) - r).toFixed(2), solid: [+boulderSolid.cs.toFixed(2), +boulderSolid.cl.toFixed(2)] };
    },
    get switchParts() {
      const st = S.switchStraight;
      return { pullT: S.pullT, arrow: +arrow.rotation.y.toFixed(3), arrowTo: arrowAngle(st), lever: +lever.stick.rotation.x.toFixed(3),
        tongue: +coordsOf(group.worldToLocal(S.tongue.children[0].getWorldPosition(new V3())).normalize()).l.toFixed(2),
        head: (() => {                                   // where the arrow's head points, in route terms
          const c = q => coordsOf(group.worldToLocal(q.getWorldPosition(new V3())).normalize());
          const a = c(arrow.children[0]), b = c(arrow.children[1]);
          return { ds: +(b.s - a.s).toFixed(2), dl: +(b.l - a.l).toFixed(2) };
        })() };
    },
    get coins() { return S.coins; },
    get rescueCount() { return S.rescueCount; },
    get rescued() { return S.rescued; },
    get cartRun() { return { run: S.cartRun, cut: S.cartCut, heroIn: S.heroIn }; },
    get rubble() { return { hits: S.dk.hits, blocked: !rubbleSolid.gone,
      rocks: S.rubbleMesh.children.filter(rock => !rock.userData.flight).length,
      moving: S.rubbleMesh.children.filter(rock => rock.userData.flight && !rock.userData.flight.settled).length,
      elbows: dk.elbows.map(a => a.rotation.x), arms: dk.arms.map(a => a.rotation.x) }; },
    get gateOpen() { return !!(planet && planet.gate && planet.gate.holder.visible); },
    get checkpoint() { return LAYOUT.checkpoints[S.cp].name; },
    get splits() { return S.splits || []; },
    get stones() { return S.stones.map(s => ({ s: s.s, l: s.l })); },
    get switchStraight() { return S.switchStraight; },
    get jr() { return S.jr.state; },
    get beamWarns() { return S.beamWarns; },
    // the release and the talks (issue #155)
    times: { free: R_FREE, grab: R_GRAB, raise: R_RAISE, tap: R_TAP, lower: R_LOWER, drop: R_DROP, talk: R_TALK, strike: DK_STRIKE_START, strikePeriod: DK_STRIKE_PERIOD },
    get talked() { return Object.assign({ freed: S.freedTalk === "done" }, S.talked); },
    get beams() {
      // each beam's two ends as heights over the floor below them, and the roof there
      const ends = (m, len) => {
        m.updateMatrixWorld(true);
        const dir = new V3(0, 1, 0).applyQuaternion(m.quaternion);
        return [-1, 1].map(k => {
          const p = m.position.clone().addScaledVector(dir, k * len / 2), c = coordsOf(p.clone().normalize());
          return { s: +c.s.toFixed(2), l: +c.l.toFixed(2), overFloor: +(p.length() - R - floorH(c.s)).toFixed(2), underRoof: +(LAYOUT.slab.bottom - (p.length() - R)).toFixed(2) };
        });
      };
      return { post: spareBeam.visible ? ends(spareBeam, spareBeam.geometry.parameters.height) : null,
        old: ends(dkBeam, OLD_BEAM), cargo: S.cargo.map(m => m.visible), postSolid: !postSolid.gone };
    },
    get luigiState() { return S.luigi.state; },
    heard: false,
    setSwitch(v) { S.switchStraight = !!v; },
    luigiReady() { S.luigi.state = "switch"; },
    models: () => ({ luigi: luigi && luigi.g, dk: dk && dk.g, beetle: beetle && beetle.g, jr: jr && jr.g, monkey: monkeys[0] && monkeys[0].g })
  };

  // the young villain for the flight to the next star (index.html, the ambush in updateTransition)
  function makeVillain(parent) { const v = makeJr(); v.model = withModel("bowserjr", v.g, [v.brush]); parent.add(v.g); return v; }

  function surfaceAt(pos) {
    const { s, l } = coordsAt(pos);
    const h = heightAt(pos), cart = cartPos(S.cart);
    if (Math.hypot(s - cart.s, l - cart.l) < 1.8 && Math.abs(h - floorH(cart.s) - 2.1) < 0.25) return "wood";
    return s < 17 ? "dirt" : "rock";
  }
  function acoustics(pos) {
    const { s, l } = coordsAt(pos);
    return smooth(LAYOUT.mineS - 3, LAYOUT.mineS + 5, s) *
      (1 - smooth(132, 140, s)) * (1 - smooth(6, 12, Math.abs(l)));
  }

  function attach(e) { env = e; reset(); }

  return {
    configure, shapeGround, smoothGround, wantsSmooth, exitDir, build, biome: () => bio, attach, reset, update, query, surfaceAt, acoustics, drift, constrain,
    punchHit, aim, scripted() {}, objective, hudText, makeVillain, debug, colliders, cameraHint, cameraFloor, cameraShot, cameraFocus, dayAxis,
    respawn: (P, hooks, restoreHealth) => respawn(P, hooks, restoreHealth),
    isLocked: () => false,
    get layout() { return LAYOUT; }
  };
})();
