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
    chamber: { s0: 124, s1: 136, half: 7 }, dk: { s: 127.6, l: -4.0 }, cartStop: 127.2,
    // the release (issue #155): where the hero and the brother watch, and where they help him dig
    luigiWall: { s: 27.6, l: 2.4 }, watch: { s: 125.4, l: 4.6 }, brotherWatch: { s: 124.6, l: 5.6 },
    cartWatch: { s: 107.4, l: 2.9 },     // the hero steps off the rails as the cart starts
    cheer: { hero: [124.9, -1.5], brother: [125.35, -2.35] },              // he pulls his arm out: the two of them by his side
    stakeBy: { s: 125.74, l: -1.74, from: [124.7, -2.5] },                 // Luigi by post A, with the hammer; the stake he drives in
    stake: { s: 126.25, l: -1.85 },
    freed: { hero: [124.8, -0.9], brother: [125.3, -2.2] },               // the talk after it, in front of the frame
    junctionTalk: { s: 102.6, l: 3.0 },  // where the hero stands for the talk at the junction, clear of the cart
    dig: { s: 125.9, l: -3.45 },        // the hero and the brother stand on either side of this line
    // the giant boulder at the foot of the pile, against his hip and over the near rail; the cart
    // knocks it off along the floor to the chamber's wall
    boulder: { s: 129.4, l: -1.9, r: 2.1, rest: { s: 134.2, l: -4.8 } }, cartCut: 112.5,
    // the roof: most of it fell on him (the pile); the part left over the track (A) sags toward
    // the hole, the part over the way out (B) holds
    slab: { s0: 124.6, s1: 136.6, split: 131.5, edge: -1.9, half: 7.6, bottom: 12.9, sag: 1.65, top: 15 },
    // the frame he sets under the sagging edge from the cart's beams: two posts and a cap
    frame: { l: -1.6, a: 126.5, b: 130.3, cap: 4.4, w: 0.35 },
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
  let detail = 42;
  let bio = null;   // deserts, mountains and plains off the route (js/biomes.js, issue #93)
  function configure(def) {
    R = def.radius; center = def.center.clone(); detail = def.detail;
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
  // The ground as it is drawn (issue #172): the strip is a grid of triangles, and a rock wall between two of
  // its rows stands up to 0.9 away from where the formula has it. The hero stands on, and is stopped by, the
  // triangles he sees. drawn: the grid's heights, filled in buildStrip.
  let drawn = null;
  const rowL = j => { const u = j / (STRIP.rows - 1) * 2 - 1; return Math.sign(u) * Math.pow(Math.abs(u), 1.5) * STRIP.maxL; };
  function groundH(s, l) {
    const x = (s - STRIP.s0) / STRIP.ds, y = (Math.sign(l) * Math.pow(Math.abs(l) / STRIP.maxL, 1 / 1.5) + 1) / 2 * (STRIP.rows - 1), i = Math.floor(x), j = Math.floor(y);
    if (!drawn || i < 0 || j < 0 || i >= drawn.cols - 1 || j >= STRIP.rows - 1) return terrainH(s, l);
    const H = drawn.h, a = j * drawn.cols + i, d = a + drawn.cols, l0 = rowL(j), u = x - i, v = clamp((l - l0) / (rowL(j + 1) - l0), 0, 1);
    return u + v <= 1 ? H[a] + u * (H[a + 1] - H[a]) + v * (H[d] - H[a]) : H[d + 1] + (1 - u) * (H[d] - H[d + 1]) + (1 - v) * (H[a + 1] - H[d + 1]);
  }
  // steep ground (mountain and spur flanks) cannot be walked up and is slid down
  function slopeAt(s, l) {
    const e = 0.35;
    const gs = (groundH(s + e, l) - groundH(s - e, l)) / (2 * e), gl = (groundH(s, l + e) - groundH(s, l - e)) / (2 * e);
    return { mag: Math.hypot(gs, gl), gs, gl };
  }

  // ---- solids: boxes (s0..s1, l0..l1) or columns (cs, cl, r), heights above the base sphere ----
  const solids = [];
  function addSolid(o) { solids.push(o); return o; }
  const breakables = [];      // cracked rock: gone after a power punch
  for (const b of LAYOUT.boulders) breakables.push({ kind: "boulder", gold: b.gold, s: b.s, l: b.l, h: 1.1,
    solid: addSolid({ cs: b.s, cl: b.l, r: 1.12, bottom: 0, top: 2.2 }) });      // the middle between the flats and the corners it is drawn with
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
  const cartSolid = addSolid({ cs: LAYOUT.cart.s, cl: 0, half: 1.6, wide: 1.1, ds: 1, dl: 0, bottom: LAYOUT.floorTop - 1, top: LAYOUT.floorTop + 2.1 });   // a box that turns with the cart (ds, dl: its way)
  const dkSolid = addSolid({ cs: LAYOUT.dk.s, cl: LAYOUT.dk.l, r: 1.5, bottom: 5, top: floorH(LAYOUT.dk.s) + 3.2 });
  const boulderSolid = addSolid({ cs: LAYOUT.boulder.s, cl: LAYOUT.boulder.l, r: 1.9, bottom: 5, top: floorH(LAYOUT.boulder.s) + 3.4 });
  // the pile around him: a wall until it is cleared, then only its back half stays (issue #155)
  const pileSolid = addSolid({ s0: 125.4, s1: 129.3, l0: -7.2, l1: -2.6, bottom: 5, top: 13 });
  addSolid({ cs: 128.7, cl: -5.9, r: 1.05, bottom: 5, top: 11 });          // its last stone reaches further than the rest
  const sl = LAYOUT.slab, FR = LAYOUT.frame;
  // the bottom of the roof over (s, l), or null under the hole the fallen part left
  function roofAt(s, l) {
    if (s < sl.s0 || s > sl.s1 || Math.abs(l) > sl.half) return null;
    if (s < sl.split) return l < sl.edge ? null : sl.bottom - sl.sag * (sl.half - l) / (sl.half - sl.edge);
    return sl.bottom;
  }
  const capBottom = () => roofAt(FR.a, FR.l) - FR.w;                     // the cap's underside: the posts' tops
  const postLen = s => +(capBottom() - floorH(s)).toFixed(3);
  const slabSolidA = addSolid({ s0: sl.s0, s1: sl.split, l0: sl.edge, l1: sl.half, bottom: roofAt(sl.s0, sl.edge), top: sl.top });
  const slabSolidB = addSolid({ s0: sl.split, s1: sl.s1, l0: -sl.half, l1: sl.half, bottom: sl.bottom, top: sl.top });
  const postSolids = [FR.a, FR.b].map(s => addSolid({ cs: s, cl: FR.l, r: 0.3, bottom: 5, top: capBottom(), gone: true }));
  const rubbleSolid = addSolid({ s0: LAYOUT.rubble.s0, s1: LAYOUT.rubble.s1, l0: -5, l1: 5, bottom: 0, top: 13 });
  const rubbleRocks = [-3, 0, 3].map((l, k) => addSolid({ cs: 137.4 - (k % 2) * 0.3, cl: l, r: 1.25, bottom: 0, top: 13 }));      // and the round fronts of its lowest rocks
  // what stands in the mine stops him too: the portal, the timber frames, a crate in each alcove, the bumper, the sign
  const FRAMES = [61, 67, 73, 79, 85, 91, 97, LAYOUT.monkeys[0].s, LAYOUT.monkeys[1].s, 120, 140, 146, 152].map(s => ({ s, hw: Math.min(halfWidth(s, 1), halfWidth(s, -1)) + 0.2 }));
  // in an alcove: the crate at its back and the lantern on the timber post at its mouth, so the way in is free
  const CORNERS = LAYOUT.alcoves.map(a => ({ s: a.s, side: a.side, crate: { s: a.s - 1.2 * a.side, l: 7.6 * a.side }, lamp: a.s + (a.side > 0 ? 1 : -2) }));
  const post = (s, l, r) => addSolid({ cs: s, cl: l, r, bottom: floorH(s) - 1, top: floorH(s) + 6 });
  for (const side of [-1, 1]) { post(57.2, 5 * side, 0.4); for (const f of FRAMES) post(f.s, f.hw * side, 0.28); }      // round, so he slips past a post on his way
  for (const c of CORNERS) addSolid({ cs: c.crate.s, cl: c.crate.l, half: 0.55, wide: 0.55, ds: 1, dl: 0, bottom: floorH(c.s) - 1, top: floorH(c.s) + 1 });
  post(119.5, 11.5, 0.12);
  { const b = LAYOUT.branchEnd; addSolid({ cs: b.s + 0.5, cl: b.l, half: 0.3, wide: 1.1, ds: 1, dl: 0, bottom: floorH(b.s) - 1, top: floorH(b.s) + 1.35 }); }
  addSolid({ cs: LAYOUT.lever.s, cl: LAYOUT.lever.l, r: 0.45, bottom: 0, top: LAYOUT.floorTop + 1.0 });

  const STEP = 0.65;
  function inFoot(o, s, l) {
    if (o.half !== undefined) { const a = s - o.cs, b = l - o.cl; return Math.abs(a * o.ds + b * o.dl) < o.half && Math.abs(b * o.ds - a * o.dl) < o.wide; }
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

  // Off the strip of fine ground the hero stands on what he sees (issue #175, js/roam.js).
  const land = Roam.land({ get R() { return R; }, get detail() { return detail; }, get bio() { return bio; }, exact: groundH,
    fine: (s, l) => s > STRIP.s0 && s < STRIP.s1 && Math.abs(l) < STRIP.maxL ? groundH(s, l) : null });
  function query(pos, curH) {
    _u.copy(pos).sub(center).normalize();
    const c = coordsOf(_u);
    let ground = land.height(_u, c.s, c.l), blocked = false;
    if (ground > curH + STEP) blocked = true;
    else if (ground > curH + 0.2 && slopeAt(c.s, c.l).mag > 1.25) blocked = true;    // too steep to walk up
    if (treeAt(c.s, c.l) || (FX.roam && planet && Math.abs(c.l) > LAYOUT.edgeL && planet.cells.trunkAt(_u, curH))) blocked = true;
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
    land.shaped(geo);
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
    const pos = new Float32Array(cols * rows * 3), colA = new Float32Array(cols * rows * 3), heights = new Float32Array(cols * rows);
    const basalt = [0x4a4655, 0x55505f, 0x3f3b49, 0x5d5866, 0x47424f].map(h => new THREE.Color(h));
    const floorC = new THREE.Color(0x7a6650), gravel = new THREE.Color(0x8a7a66), moss = new THREE.Color(0x3d7436), c = new THREE.Color(), g = new THREE.Color(), v = new V3();
    let n = 0;
    for (let j = 0; j < rows; j++) {
      const l = rowL(j);
      for (let i = 0; i < cols; i++, n++) {
        const s = STRIP.s0 + i * STRIP.ds;
        const h = terrainH(s, l);
        localPos(s, l, h).toArray(pos, n * 3); heights[n] = h;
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
    drawn = { cols, h: heights };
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
    m.name = "strip";
    group.add(H.cells.ground(m));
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
    if (FX.flora) return plantJungle(trees, ferns, cols);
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

  // the same places with the kinds of js/flora.js, and jungle over the rest of the star (issue #173)
  const floraTime = { value: 0 };
  function plantJungle(trees, ferns, cols) {
    const G = Flora.grower(planet.cells, Flora.material({ time: floraTime }), {
      R, coordsOf, height: (dir, s, l, any) => { if (any) { const c = coordsOf(dir); s = c.s; l = c.l; } return terrainH(s, l); } });
    const TREES = ["tree kapok", "tree fig", "tree palm"], FERNS = ["plant fern", "plant fern", "plant bigleaf", "plant orchid"], COLS = ["columns 0", "columns 1", "columns 2"];
    const treeTint = (s, l) => { const n = 0.5 + 0.5 * Math.sin(s * 0.8 + l * 1.3), m = 0.5 + 0.5 * Math.sin(s * 0.11 - l * 0.08); return new THREE.Color(0.82 + 0.26 * m, 0.88 + 0.18 * n, 0.82 + 0.16 * (1 - m)); };
    const leafy = (c) => c.clone().multiplyScalar(1.38);                        // the leaves are painted light, so the colour of the place is brighter
    for (const t of trees) G.add(TREES, dirAt(t.s, t.l), t.h, t.k, t.ky, t.rot, { color: treeTint(t.s, t.l), space: true });
    for (const f of ferns) G.add(FERNS, dirAt(f.s, f.l), f.h, f.k * 1.15, 1, f.rot, { color: leafy(f.color) });
    for (const c of cols) G.add(COLS, dirAt(c.s, c.l), c.h, c.k * 0.92, c.ky, c.rot, { color: c.color.clone().multiplyScalar(1.9) });
    G.fromSpace("tree kapok");
    // moss and stones on the floor of the jungle and in the valley, with dice of their own
    const dice = H.rng(613);
    for (let i = 0; i < 420; i++) {
      const s = -20 + dice() * 196, l = (dice() * 2 - 1) * 44, k = 0.5 + Math.pow(dice(), 3) * 1.6, rot = dice() * 6.28, grass = i % 2 === 0;
      if (Math.abs(l) < 4 || onRoute(s, l) || (s > 42 && openness(s, l) > 0.15) || (!grass && k > 0.9 && Math.abs(l) < 9)) continue;
      const h = terrainH(s, l); if (grass && h > 4) continue;
      G.add(grass ? ["plant grass", "plant meadow"] : ["rock basalt 0", "rock basalt 1", "rock basalt 2", "rock basalt 3"], dirAt(s, l), h - (grass ? 0.02 : 0.1 * k), grass ? 1 + k : Math.min(k, 1.3), 1, rot, {});
    }
    const sample = (s, l) => { const m = bio ? bio.sample(s, l) : { desert: 0, mountain: 0, mask: 0 }; m.dry = m.desert * m.mask; m.high = m.mountain * m.mask; m.open = m.plain * m.mask; return m; };
    const grows = (s, l) => !bio || bio.allows(s, l, "plant"), stands = (s, l) => !bio || bio.allows(s, l, "rock");
    const mount = (s, l) => s > LAYOUT.mineS - 14 && s < 178 && Math.abs(l) < 66;                                  // the mountain of the mine keeps what it has
    G.wild([
      { kinds: TREES, per: 9, size: [0.9, 2.4], where: (s, l) => grows(s, l) && sample(s, l).open < 0.5, trunk: 0.34, tint: treeTint, sink: 0.05 },
      { kinds: ["tree fig", "tree palm"], per: 1.6, size: [0.9, 1.7], where: (s, l) => grows(s, l) && sample(s, l).open >= 0.5, trunk: 0.3, tint: treeTint, sink: 0.05 },
      { kinds: ["plant bush"], per: 4, size: [1.2, 2.8], where: grows, tint: treeTint, sink: 0.08 },
      { kinds: FERNS, per: 26 * QUALITY.grass, size: [0.6, 1.2], where: (s, l) => grows(s, l) && sample(s, l).open < 0.6, tint: (s, l, c, r) => c.setHSL(0.27 + r() * 0.07, 0.46, 0.42 + r() * 0.14) },
      { kinds: ["plant meadow", "plant grass"], per: 30 * QUALITY.grass, size: [1, 2.2], where: grows, tint: (s, l, c, r) => sample(s, l).open > 0.5 ? c.setRGB(1, 0.92 + 0.1 * r(), 0.62) : c.setRGB(0.9, 1, 0.85) },
      { kinds: ["rock basalt 0", "rock basalt 1", "rock basalt 2", "rock basalt 3"], per: 3, size: [0.8, 5], where: stands, trunk: 0.42, solidFrom: 1.8, top: 0.5, sink: 0.06 },
      { kinds: COLS, per: 1.5, size: [0.8, 1.9], tall: 1, where: (s, l) => stands(s, l) && sample(s, l).high > 0.2, trunk: 0.95, top: 2.2, sink: 0.4, tint: (s, l, c, r) => c.setHex(0x8c86a0).multiplyScalar(0.85 + 0.3 * r()) },
      { kinds: ["plant cactus"], per: 1.8, size: [1.4, 3], where: (s, l) => stands(s, l) && sample(s, l).dry > 0.5, trunk: 0.16, top: 1.4 },
      { kinds: ["plant drybush"], per: 7, size: [1, 2], where: (s, l) => stands(s, l) && sample(s, l).dry > 0.3 }
    ], (s, l) => mount(s, l) || (s > -20 && s < 180 && Math.abs(l) < 62));
  }

  // ---- cracked basalt: a dark rock with glowing orange cracks; gold veins for the rich ones ----
  function crackLines(parent, w, h, d, n, seed) {
    if (FX.buildings) { parent.add(new THREE.Mesh(Buildings.cracks(w, h, Math.ceil(n * 0.6), seed, d / 2 + 0.012), crackMat)); return; }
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
  const boulderGeo = () => FX.buildings ? Buildings.boulder(1.25, 17) : new THREE.DodecahedronGeometry(1.25, 0);
  function buildBreakables() {
    for (const b of breakables) {
      const g = new THREE.Group();
      if (b.kind === "boulder") {
        const rock = add(g, new THREE.Mesh(kitGeometry("boulder", boulderGeo), kitMaterial(0x4f4a5a)), 0, 1.05, 0);
        rock.scale.set(1, 0.9, 1);
        if (FX.buildings) add(rock, new THREE.Mesh(kitGeometry("boulder cracks", () => Buildings.boulderCracks(rock.geometry, 7, 23)), crackMat), 0, 0, 0);
        else for (let k = 0; k < 4; k++) {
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
    if (FX.buildings) portal.add(Buildings.minePortal());
    group.add(put(portal, 57.2, 0, floorH(57.2)));
    // timber frames along the climb, the junction and the exit; a lamp on every second one
    let lamp = 0;
    const dressed = [];
    for (const { s, hw } of FRAMES) {
      const f = floorH(s);
      const fr = new THREE.Group();
      add(fr, box(0.5, 7.4, 0.5, darkWood), -hw, 3.7, 0);
      add(fr, box(0.5, 7.4, 0.5, darkWood), hw, 3.7, 0);
      add(fr, box(2 * hw + 0.8, 0.55, 0.6, wood), 0, 7.3, 0);
      dressed.push({ s, hw, f, lamp: lamp % 2 === 0, side: !LAYOUT.alcoves.some(a => Math.abs(a.s - s) < 5) && s < 98 && halfWidth(s, 1) > 3.4 ? (lamp % 4 < 2 ? 1 : -1) : 0 });
      if (lamp++ % 2 === 0) { add(fr, box(0.08, 0.5, 0.08, 0x2a2a30), hw - 0.6, 6.8, 0.35); add(fr, ball(0.22, lampMat, null, 8, 6), hw - 0.6, 6.45, 0.35); }
      group.add(put(fr, s, 0, f));
    }
    if (FX.buildings) { const at = new THREE.Object3D(); group.add(Buildings.mineFrames(dressed, { frame: (s, f) => { put(at, s, 0, f); at.updateMatrix(); return at.matrix.clone(); } })); }
    // rails: the main line from the entrance to DK's chamber, and the dead-end branch
    const main = [];
    for (let s = LAYOUT.mineS + 0.5; s <= 128.6; s += 1.5) main.push({ s, l: 0 });
    const branch = [];
    for (let i = 0; i <= 14; i++) branch.push(branchPoint(i / 14));
    const sleepers = railLine(main, 0.9).concat(railLine(branch, 0.9));
    placeInstanced(new THREE.BoxGeometry(0.34, 0.12, 2.0), kitMaterial(0x5a3e26), sleepers.map(p => Object.assign(p, { rot: p.rot + Math.PI / 2 })));
    // bumpers at both track ends
    for (const p of [{ s: 128.8, l: 0, crushed: true }, { s: LAYOUT.branchEnd.s + 0.5, l: LAYOUT.branchEnd.l }]) {
      const b = new THREE.Group();
      if (p.crushed) {                                 // the boulder fell on the main line's end: its bumper lies flat
        add(b, box(2.2, 0.3, 0.5, 0x8a2a20), 0.2, 0.2, 0.1).rotation.z = 0.08;
        add(b, box(0.3, 0.3, 1.2, darkWood), -0.9, 0.15, -0.3).rotation.y = 0.3;
        add(b, box(0.3, 0.3, 1.2, darkWood), 0.9, 0.15, -0.5).rotation.y = -0.2;
      } else {
        add(b, box(2.2, 1.1, 0.5, 0x8a2a20), 0, 0.8, 0);
        add(b, box(0.3, 1.2, 0.3, darkWood), -0.9, 0.6, -0.4); add(b, box(0.3, 1.2, 0.3, darkWood), 0.9, 0.6, -0.4);
      }
      group.add(put(b, p.s, p.l, floorH(p.s)));
    }
    // the alcoves: a crate and a lantern post in each, so they read as places to stand (issue #172: he does not run into them on his way in)
    for (const c of CORNERS) {
      group.add(put(add(new THREE.Group(), box(1.1, 1.0, 1.1, 0x8a6a40), 0, 0.5, 0).parent, c.crate.s, c.crate.l, floorH(c.crate.s)));
      const g = new THREE.Group();
      add(g, box(0.1, 0.1, 0.5, darkWood), 0, 2.75, 0.4 * c.side);
      add(g, ball(0.2, lampMat, null, 8, 6), 0, 2.5, 0.5 * c.side);
      group.add(put(g, c.lamp, 4.7 * c.side, floorH(c.lamp)));
    }
    // dead-end sign: a red cross by the branch tunnel mouth
    const sign = new THREE.Group();
    add(sign, box(0.15, 2.2, 0.15, darkWood), 0, 1.1, 0);
    const x1 = add(sign, box(1.2, 0.22, 0.1, 0xc8302a), 0, 2.2, 0); x1.rotation.z = 0.7;
    const x2 = add(sign, box(1.2, 0.22, 0.1, 0xc8302a), 0, 2.2, 0); x2.rotation.z = -0.7;
    group.add(put(sign, 119.5, 11.5, floorH(119.5)));
    // DK's chamber (issue #155): most of the roof lies on him; what is left is two slabs. A, over the
    // track, is hinged on the far wall and sags toward the hole, cracked along its broken edge, with
    // chunks hanging off it; B, over the way out, is whole.
    // (put: local +X is -l, +Z is -s; each part is put at its own middle, so it follows the sphere)
    const sl = LAYOUT.slab, roofCol = 0x433e4c, th = sl.top - sl.bottom;
    const wA = sl.half - sl.edge, tilt = Math.atan2(sl.sag, wA), wT = wA / Math.cos(tilt), lenA = sl.split - sl.s0;
    const slabA = new THREE.Group(), A = new THREE.Group();
    A.position.set(-sl.half, 0, 0); A.rotation.z = -tilt;     // hinged on the far (+l) wall, the -l edge (local +x) lower
    slabA.add(A);
    add(A, box(wT, th, lenA, roofCol), wT / 2, th / 2, 0);
    for (let k = 0; k < 5; k++) add(A, box(0.1, 0.12, 1.5 + 0.5 * (k % 2), crackMat), wT - 0.7 - 0.25 * (k % 2), -0.02, -2.6 + 1.3 * k).rotation.y = 0.35 * (k % 2 ? 1 : -1);
    for (let k = 0; k < 3; k++) add(A, box(2.0, 0.12, 0.1, crackMat), wT - 2.2 - 1.6 * k, -0.02, -1.8 + 1.8 * k).rotation.y = 0.3 * k - 0.3;
    const hang = kitGeometry("stone", () => new THREE.DodecahedronGeometry(1.5, 1)), hangMat = kitMaterial(0x4a4553);
    for (const [z, r] of [[-2.7, 0.26], [-0.4, 0.2], [2.4, 0.24]]) {         // chunks hanging off the broken edge, over the hole
      const m = add(A, new THREE.Mesh(hang, hangMat), wT + 0.05, -r * 0.3, z);
      m.scale.set(r / 1.5 * 1.2, r / 1.5, r / 1.5 * 1.6);
    }
    group.add(put(slabA, (sl.s0 + sl.split) / 2, 0, sl.bottom));
    const slabB = new THREE.Group();
    add(slabB, box(2 * sl.half, th, sl.s1 - sl.split, roofCol), 0, th / 2, 0);
    for (let k = 0; k < 3; k++) add(slabB, box(0.1, 0.12, 2.0, crackMat), (k - 1) * 1.8, -0.02, -1 + 0.9 * k).rotation.y = 0.4 * k;
    group.add(put(slabB, (sl.split + sl.s1) / 2, 0, sl.bottom));
    colliders.push(slabA, slabB);
    S.slabMesh = slabA;                                   // the part that trembles when he is punched at
    // rubble that closes the exit until DK clears it
    const rub = new THREE.Group();
    for (let k = 0; k < 9; k++) {
      const r = add(rub, new THREE.Mesh(kitGeometry("boulder", boulderGeo), kitMaterial(0x4f4a5a)), (k % 3 - 1) * 3, 1.0 + Math.floor(k / 3) * 1.9, (k % 2) * 0.3);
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
    if (FX.buildings) pad.add(Buildings.pad(3.2));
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
    if (FX.buildings) g.add(Buildings.shrine(0.98, [0x5a5566, 0x6a6476, 0x4c4858], 0xffb050));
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
  function makeLuigi() { return Characters.brother({ height: 1.9, lantern: true, lit: true, hammer: true }); }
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

  let luigi = null, dk = null, beetle = null, monkeys = [], jr = null, cart = null, lever = null, arrow = null;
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
    // the load (issue #155): the frame for the sagging roof, cut to fit. The cap lies in the middle
    // of the deck, the two posts on top of it, the post for the near end on his side.
    const FR = LAYOUT.frame;
    S.frameParts = [{ name: "a", len: postLen(FR.a), x: -0.42, y: 2.17 }, { name: "b", len: postLen(FR.b), x: 0.02, y: 2.17 },
      { name: "cap", len: FR.cap, x: -0.2, y: 1.82 }].map(f => {
      f.cargo = add(cart, box(FR.w, FR.w, f.len, 0xc8955a), f.x, f.y, 0);
      f.m = box(FR.w, f.len, FR.w, 0xc8955a); f.m.visible = false; group.add(f.m);     // the same beam once he takes it
      return f;
    });
    S.cargo = S.frameParts.map(f => f.cargo);
    // the stake Luigi drives into the floor against post A's foot
    S.stake = box(0.13, 0.8, 0.13, 0xa8743f); S.stake.visible = false; group.add(S.stake);
    group.add(cart);
    colliders.push(cart);

    luigi = makeLuigi(); luigi.model = withModel("luigi", luigi.g, [luigi.lantern]); group.add(luigi.g);
    dk = makeDK(); dk.model = withModel("dk", dk.g, []); group.add(dk.g);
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
    // the giant boulder at the foot of the pile (issue #155): a little flat and long, so it reads as a rock that rolls
    const br = LAYOUT.boulder.r / 1.5;
    S.boulderMesh = new THREE.Mesh(kitGeometry("stone", () => new THREE.DodecahedronGeometry(1.5, 1)), rollingStone);
    S.boulderMesh.scale.set(br * 1.06, br * 0.86, br);
    group.add(S.boulderMesh);
    // the pile on him, and the stone in his stuck arm's hand: one instanced mesh (they move one by one)
    S.pileMesh = new THREE.InstancedMesh(kitGeometry("stone", () => new THREE.DodecahedronGeometry(1.5, 1)), rollingStone, PILE.length + 1);
    S.pileMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    S.pileMesh.frustumCulled = false;
    group.add(S.pileMesh);
    // the switch's tongue: two short bright rails at the junction that swing to the line Luigi sets
    S.tongue = new THREE.Group();
    const tp = branchPoint(0.2), tlen = Math.hypot(tp.s - LAYOUT.switchS, tp.l);
    for (const x of [-0.62, 0.62]) add(S.tongue, box(0.14, 0.15, tlen, 0xe0d8c4), x, 0.33, tlen / 2);
    add(S.tongue, box(1.6, 0.1, 0.24, 0x8a8a96), 0, 0.3, 0.2);             // the tie bar at its tip
    group.add(S.tongue);
    S.tongueRight = Math.atan2(tp.l, tp.s - LAYOUT.switchS);

    const keep = [S.shrine, cart, lever.g, arrow, luigi.g, dk.g, beetle.g, jr.g, S.rubbleMesh, S.boulderMesh, S.pileMesh, S.tongue, S.slabMesh]
      .concat(S.frameParts.map(f => f.m), S.stake)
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
    letGo(); S.holdAt = null;
    S.t = 0; S.splits = []; S.cp = 0; S.hints = {}; S.coins = 0; junctionHelp.reset();
    S.hasPower = false; S.thudT = 2.5; S.thudN = 0;
    S.switchStraight = false; S.luigiLatch = false; S.switchCount = 0; S.pullT = 9; S.arrowFrom = -Math.PI / 2;
    S.cart = { state: "parked", s: LAYOUT.cart.s, l: 0, u: 0, v: 0, t: 0 };
    S.cartRun = false; S.cartCut = false; S.heroIn = false; S.dkLook = 0;
    S.boulder = { state: "pinning", t: 0, s: LAYOUT.boulder.s, l: LAYOUT.boulder.l, h: 0, roll: 0 };
    boulderSolid.cs = LAYOUT.boulder.s; boulderSolid.cl = LAYOUT.boulder.l;
    S.rescued = false; S.rescueT = 0; S.rescueCount = 0; S.beamWarnT = 0; S.beamWarns = 0; S.knockT = 9;
    S.freedTalk = null; S.digTalk = null; S.digLine = -1;
    for (const p of postSolids) p.gone = true;
    pileSolid.s0 = 125.4; pileSolid.l1 = -2.6;
    S.rocks = PILE.map((p, i) => newRock(p.pin[0], p.pin[1], floorH(p.pin[0]) + p.pin[2], 1.7 * i, "pin"));
    S.rocks.push(newRock(STUCK[0], STUCK[1], floorH(STUCK[0]) + 1, 0, "hand"));        // the stone in his stuck hand
    S.ape = newApe(); S.dt = 1 / 60; S.lineT = 0; S.lamps = 0;
    // the checks that test something else mark the three talks on the way as heard (debug.heard)
    S.talked = debug.heard ? { landing: true, wall: true, junction: true, switch: true } : {};
    S.jr = { state: "off", t: 0 }; S.gateOpen = false;
    S.luigi = { state: "landing", t: 0, go: !!debug.heard }; Mates.clear();
    S.dk = { state: "holding", s: LAYOUT.dk.s, l: LAYOUT.dk.l, hits: 0, yaw: 0, v: 0 };
    S.stones = []; S.monkeys = LAYOUT.monkeys.map(() => ({ t: 1.0, fled: false, fleeT: 0 }));
    for (const b of breakables) { b.solid.gone = false; if (b.mesh) b.mesh.visible = true; }
    spurWall.broken = 0; refreshSpurWall();
    rubbleSolid.gone = false; rubbleRocks.forEach(o => { o.gone = false; });
    if (S.rubbleMesh) {
      S.rubbleMesh.visible = true;
      S.rubbleMesh.children.forEach(rock => { rock.visible = true; rock.position.copy(rock.userData.home); rock.rotation.set(0,0,0); rock.userData.flight = null; });
    }
    cartSolid.cs = LAYOUT.cart.s; cartSolid.cl = 0; cartSolid.ds = 1; cartSolid.dl = 0;
    dkSolid.cs = LAYOUT.dk.s; dkSolid.cl = LAYOUT.dk.l; dkSolid.gone = false;
    for (const c of coins) { c.taken = false; c.holder.visible = !c.hidden; if (c.hidden) c.revealed = false; }
    if (S.glove) { S.shrine.visible = true; }
    if (group) {
      placeAt(luigi.g, 1.5, 2.6, 0, 6, 2.6); luigi.g.visible = true;
      placeDK(LAYOUT.dk.s, LAYOUT.dk.l, PINNED, 0, true);   // he faces the track, buried to the chest
      dkRestArms(); S.stake.visible = false; Characters.takeHammer(luigi.g, false);
      placeBoulder();
      poseSwitchParts(1, false);
      pinArms();
      for (const f of S.frameParts) { f.cargo.visible = true; f.m.visible = false; f.from = null; }
      placeRocks();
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
        puff(worldPos(e.s + e.fs * 1.2, e.l + e.fl * 1.2, 0.4), 14, 3, 0x8a8070);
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
          puff(pos, 8, 2.5, 0x8a8070);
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
          junctionHelp.miss(ctx);                         // Luigi saw it (issue #154)
        }
      } else {
        c.s += c.v * dt;
        if (S.cartRun && !S.cartCut && c.s >= LAYOUT.cartCut) cartCut(ctx);
        if (!c.hit && c.s + 1.5 >= boulderFace()) { c.hit = true; c.v = 3.0; crashBoulder(ctx); }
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
    const aw = Math.hypot(aheadS - p.s, aheadL - p.l) || 1; cartSolid.ds = (aheadS - p.s) / aw; cartSolid.dl = (aheadL - p.l) / aw;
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
      start() {
        const at = LAYOUT.cartWatch;                       // off the rails, watching it go
        if (ctx.teleport) ctx.teleport(worldPos(at.s, at.l, LAYOUT.floorTop + 0.05), worldPos(at.s + 1, 0.6, 0).sub(worldPos(at.s, at.l, 0)));
        if (ctx.heroGesture) ctx.heroGesture([{ name: "up", k: 1 }]);
        if (ctx.say) ctx.say("brother", "סעי, קרונית! ישר אליו!", luigi.g);
      },
      alive: true, finish() { if (ctx.heroGesture) ctx.heroGesture([]); },
      frame: () => {
        const c = S.cart, f = floorH(c.s);
        // (the way is tested only near the camera: the cart itself, in the way, pulled it in front of
        // the cart, and the ride behind it showed bare rails)
        if (!S.cartCut) { const pos = worldPos(c.s - 5.2, 2.0, f + 3.0), look = worldPos(c.s + 3.5, -0.6, f + 0.85); return { pos, look, clearanceLook: pos.clone().lerp(look, 0.1), cut: true }; }
        return c.s < 119.5 ? pinnedShot() : chamberShot();            // he sees it come; then past his back: the cart, the boulder
      }
    });
  }
  // the crash, from behind him by the pile: he, the cart on the rails and the boulder between them
  const chamberShot = () => rescueShot(0);
  // where the cart's front meets the boulder: its near (-l) side, at the boulder's surface
  function boulderFace() {
    const B = LAYOUT.boulder, dl = B.l + 1.0;
    return B.s - Math.sqrt(Math.max(0, B.r * B.r - dl * dl));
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
    if (ctx.say) ctx.say("ape", "קרונית?! היא תדחוף את הסלע הגדול!", dk.g);
  }
  function crashBoulder(ctx) {
    const B = LAYOUT.boulder, at = worldPos(boulderFace() + 0.2, -0.8, floorH(B.s) + 1.0);
    S.boulder.state = "flying"; S.boulder.t = 0;
    heroToWatch(ctx, !S.cartRun);
    ctx.Audio.effect("metalCrash", { pos: at }); ctx.Audio.effect("shatter", { pos: at, force: 1.4, mass: 3 });
    ctx.shake(0.45); Characters.startle();
    const up = at.clone().sub(center).normalize();
    Dust.impact(at, up, GameShared.projectTangent(T, up), 1.6, 0xa89a88);
    GameFx.debris(at, 0x57525f, 10, 6, 0.9);
    puff(at, 30, 4.5, 0xa89a88);
    ctx.scene("mine-boulder", {
      score: "win", heading: "בום!", text: "העגלה דוחפת את הסלע מתחת לערמה", color: "warm", duration: 2.2, slow: [0.55, 0.3], alive: true,
      frame: () => rescueShot(S.rescueT)
    });
    startRescue(ctx);
  }
  // the boulder: knocked out from under the pile along the floor, a little hop off the crushed
  // bumper, and a roll to the chamber's wall (the cart hits its near side: it goes on and away)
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
    const k = clamp(b.t / BOULDER_FLY, 0, 1), e = 1 - Math.pow(1 - k, 2.2);   // fast at the hit, slower to the wall
    const s = B.s + (B.rest.s - B.s) * e, l = B.l + (B.rest.l - B.l) * e;
    b.roll += Math.hypot(s - b.s, l - b.l) / (B.r * 0.9);
    b.s = s; b.l = l;
    b.h = k < 0.3 ? Math.sin(Math.PI * k / 0.3) * 0.35 : 0;
    for (const at of [0.3, 1]) if (k >= at && k0 < at) {                     // it lands, and at last hits the wall
      const p = worldPos(s, l, floorH(s) + 0.3);
      puff(p, at === 1 ? 12 : 18, 2.8, 0xa89a88);
      ctx.Audio.tone(at === 1 ? 50 : 58, 0.34, "sine", 0.28, 34); ctx.Audio.noise(0.12, 0.14);
      ctx.shake(at === 1 ? 0.2 : 0.16);
    }
    if (k >= 1) b.state = "rest";
    boulderSolid.cs = s; boulderSolid.cl = l; boulderSolid.top = floorH(s) + 3.4;
    placeBoulder();
  }
  // before the cart: buried to the chest (BURIED, STUCK below); the knocks heard all over the star are
  // the stone in his stuck fist
  function pinArms() {
    dk.g.updateMatrixWorld(true);
    const sh = dk.arms.map(a => coordsOf(group.worldToLocal(a.getWorldPosition(new V3())).normalize()).s);
    S.pin = { near: sh[0] > sh[1] ? 0 : 1, stuck: sh[0] > sh[1] ? 1 : 0 };
    updatePinned(0);
    S.ape.w[0] = S.ape.w[1] = 1; dressApe(0);
  }
  function knockLift() { return S.knockT < KNOCK ? Math.sin(Math.PI * S.knockT / KNOCK) : 0; }
  function updatePinned(dt) {
    if (S.rescued) return;
    const D = LAYOUT.dk;
    S.dt = dt;
    S.dkLook += ((S.cartCut ? 1 : 0) - S.dkLook) * Math.min(1, dt * 5);
    S.knockT += dt;
    placeDK(D.s, D.l, PINNED, yawTo(-1.2 * S.dkLook, 5));
    fist(S.pin.near, over(...BURIED));
    stuckFist(knockLift(), 0);
    bend(0.03 * Math.sin(S.t * 1.7), 0, 0, 0);
    dressApe(dt); placeRocks();
  }

  // The switch (issue #155): Luigi steps to the lever and pulls it with both hands; the tongue swings
  // across with a clack, the arrow turns to the new line, goes a little past it and settles; then he
  // says where the cart will go. Times on S.pullT, from the throw.
  const SW_STEP = 0.3, SW_PULL = 0.75, SW_CLACK = 0.85, SW_TURN0 = 0.75, SW_TURN1 = 1.85, SW_SAY = 1.45, SW_BACK = 1.95;
  const SW_STAND = { s: 112.6, l: -4.25 }, SW_HERO = { s: 114.2, l: -2.2 };
  // the throw, from the right of the track and a little behind the arrow, above it (yaw 65 degrees
  // from straight across, 3.4 away; Moshe, 14.12.2026): right leads to the right of the screen, toward
  // the branch, and straight up the rails to the ape in the tunnel, both whole, a quarter turn
  // apart on the screen; the brother and the lever at the lower left, his bubble clear of the arrow
  const SW_SHOT = { pos: [107.92, -0.76, 4.7], look: [111.5, -1.9, 2.8] };
  const arrowAngle = straight => straight ? 0 : -Math.PI / 2;
  function throwSwitch(ctx) {
    S.arrowFrom = arrowAngle(S.switchStraight);
    S.switchStraight = !S.switchStraight; S.switchCount++; S.pullT = 0;
    const ft = LAYOUT.floorTop;
    const played = ctx.scene("mine-switch", {
      score: "none", heading: "הידית", text: S.switchStraight ? "ישר אל החבטות" : "ימינה, אל האיקס האדום", color: "warm", duration: 2.4,
      frame: () => ({ pos: worldPos(...SW_SHOT.pos.map((v, i) => i === 2 ? ft + v : v)), look: worldPos(...SW_SHOT.look.map((v, i) => i === 2 ? ft + v : v)), cut: true })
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
    if (at(SW_CLACK)) { ctx.Audio.tone(240, 0.07, "square", 0.14, 150); ctx.Audio.noise(0.05, 0.1); puff(worldPos(LAYOUT.switchS + 0.4, 0, ft + 0.4), 6, 1.2, 0xa89a88); }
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
  // beetle valley: the brother stands with the hero, keeps out of the beetle's way, and claps hands with
  // him when it is down; then, or when the hero goes on without a fight, he runs ahead to the switch
  const VALLEY = [36.8, 54, -8.6, 8.6];
  function fightBeetle(st, dt, P, hs, hl) {
    const e = S.beetle, a = st.at, hero = { s: hs, l: hl }, box = VALLEY;
    let r;
    if (e.dead) {
      if (!st.beat) { st.beat = true; Crew.event("beat"); }
      r = Mates.greet("luigi", luigi.g, a, hero, st.met, dt, { box });
    } else if (hs < 55) {
      Mates.watch(P, hero, [["luigi", a]]);
      const o = { box, avoid: [[e.s, e.l, e.state === "stuck" ? 2.6 : 3.4], Mates.lens(coordsAt)] };
      if (e.state === "alert" || e.state === "charge") {
        const on = e.state === "charge", d = Math.hypot(hs - e.s, hl - e.l) || 1;
        o.charge = { s: e.s, l: e.l, ds: on ? e.lockS : (hs - e.s) / d, dl: on ? e.lockL : (hl - e.l) / d, on };
      }
      r = Mates.company("luigi", luigi.g, a, hero, e, dt, o);
    }
    if (!r) { st.state = "run"; st.t = 0; st.fought = true; st.s = a.s; st.l = a.l; st.busy = true; return; }
    st.busy = r.on;
    placeAt(luigi.g, a.s, a.l, terrainH(a.s, a.l), r.fs, r.fl);
  }
  // who is there and what the villain does (js/crew.js): the beetle, and the young villain at the launch pad
  const BEETLE_DOES = { alert: "snort", charge: "charge", stuck: "stuck", idle: "idle", recover: "recover" };
  function crew() {
    if (!luigi || !luigi.g.visible) return null;
    const st = S.luigi, e = S.beetle, j = S.jr;
    if (st.state === "with" || (st.state === "run" && st.fought && st.t < 3)) {
      return { foe: worldPos(e.s, e.l, terrainH(e.s, e.l) + 0.8), state: e.dead ? "beaten" : BEETLE_DOES[e.state], open: !e.dead && e.state === "stuck",
        members: [{ who: "luigi", obj: luigi.g, mate: true, busy: st.state === "run" || st.busy }] };
    }
    if (st.state === "exit") {                            // he aims his brush at them, then laughs and flies off
      const members = [{ who: "luigi", obj: luigi.g }];
      if (S.dk.state === "waiting") members.push({ who: "dk", obj: dk.g });
      return { foe: j.state === "off" || j.state === "gone" ? worldPos(LAYOUT.gate.s, LAYOUT.gate.l, 2) : jr.g.getWorldPosition(new V3()), state: j.state === "aim" && !Drama.locked ? "aim" : "away", freed: 2, members };
    }
    return null;
  }
  function updateLuigi(dt, P, ctx, hs, hl) {
    const st = S.luigi; st.t += dt;
    if (st.state === "leave") {
      luigiLeaves(st, dt);
    } else if ((S.rescued || S.cartCut) && S.dk.state === "holding") {
      luigiInRescue(st, dt, hs, hl);
    } else if (st.state === "landing") {             // he waits for the talk at the landing (issue #155)
      const a = st.at || { s: 1.5, l: 2.6 };
      placeAt(luigi.g, a.s, a.l, terrainH(a.s, a.l), hs, hl);
      if (st.go) { st.state = "run"; st.t = 0; st.s = a.s; }
    } else if (st.state === "run") {                  // he runs ahead to the spur wall, and on into the mine once it is open
      const W = LAYOUT.luigiWall, open = spurWall.solid.gone;
      st.s += 7 * dt;
      if (!open && st.s >= W.s) { st.state = "wall"; st.s = W.s; }
      // the beetle is still there: they face it together (js/mates.js)
      if (FX.mates && open && !S.beetle.dead && !st.fought && st.s >= VALLEY[0] && st.s < 50) { st.state = "with"; st.t = 0; st.at = { s: st.s, l: st.l === undefined ? 2.6 : st.l }; st.met = {}; }
      if (st.l !== undefined) st.l += clamp(2.6 - st.l, -3 * dt, 3 * dt);
      const l = open ? st.l === undefined ? 2.6 : st.l : 2.6 + (W.l - 2.6) * smooth(W.s - 4, W.s, st.s);
      placeAt(luigi.g, st.s, l, terrainH(st.s, l), st.s + 2, l);
      if (open && (st.s > 56 || st.s > hs + 18)) { st.state = "switch"; st.t = 0; }
    } else if (st.state === "with") {
      fightBeetle(st, dt, P, hs, hl);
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
    puff(worldPos(119.5, 0, floorH(119.5) + 6.5), 10, 2.2, 0xa89a88);       // dust from DK's tunnel mouth
    if (d > 60) puff(worldPos(110, 0, 30), 14, 5, 0xb8ac9a);                  // and from the mountain top, seen from afar
    S.knockT = 0;                                          // his stuck hand lifts the stone for the next knock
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
  }
  // The release (issue #155, round 3). Most of the roof lies on him: a pile buries him to the chest,
  // and the giant boulder at its foot, against his hip, holds up the rocks that press on his near
  // side. The cart knocks the boulder away along the floor; those rocks slide into the gap it
  // leaves, and his near arm and leg come free. He throws the rocks off his lap with that arm; the
  // hero and the brother lift the rocks off his far elbow, and he pulls the arm out himself. Then
  // the roof that is left creaks, and he sets a frame under its sagging edge from the cart's beams:
  // a post at each end, and the cap slid over them, so the way out under it is safe. Every rock and
  // beam lies on something, is held by a hand or flies: none hangs in the air. Times on the rescue
  // clock (S.rescueT), from the crash.
  const PINNED = 0.45;                                   // how deep he sits in the pile
  // pin: where each rock lies (s, l, its middle's height over the floor); to: where it comes to rest
  const PILE = [
    // slide: between the boulder and his near side; when it goes they slide down into its place
    { kind: "slide", r: 0.75, pin: [128.3, -3.3, 2.7], to: [130.4, -3.4] },
    { kind: "slide", r: 0.7, pin: [128.6, -4.5, 1.3], to: [131.4, -4.4] },
    { kind: "slide", r: 0.55, pin: [128.4, -3.8, 0.55], to: [130.2, -4.8] },
    // lap: on his lap and chest; he throws them to the back of the chamber with his free arm
    { kind: "lap", r: 0.6, pin: [127.3, -3.0, 1.05], to: [131.3, -6.0] },
    { kind: "lap", r: 0.55, pin: [127.95, -2.95, 0.6], to: [130.3, -6.2] },
    { kind: "lap", r: 0.5, pin: [127.65, -3.25, 1.6], to: [132.1, -3.0] },
    // help: on his far elbow; the hero and the brother carry the two big ones off together, one on
    // each side, and set them down a few side steps away; last he pulls the arm out himself
    { kind: "help", r: 0.62, pin: [126.1, -3.45, 1.0], to: [124.4, -3.45] },
    { kind: "help", r: 0.45, pin: [126.15, -3.5, 0.4], to: [125.55, -3.45] },
    { kind: "help", r: 0.42, pin: [126.58, -2.95, 0.45], to: [124.9, -5.1], by: "ape" },
    // stay: the bulk of the fallen roof behind him
    { kind: "stay", r: 1.0, pin: [127.2, -5.7, 0.8] },
    { kind: "stay", r: 1.1, pin: [128.7, -5.9, 1.0] },
    { kind: "stay", r: 0.85, pin: [126.1, -5.5, 0.6] },
    { kind: "stay", r: 0.9, pin: [127.9, -6.6, 1.9] }
  ];
  // a way over the floor through points [s, l], rounded: at(d) is the place d units along it and the
  // direction there. wayAt: how far one gets on it in t seconds, speeding up, at a pace, slowing to a
  // stop; wayTime: how long all of it takes
  function makeWay(pts) {
    const out = [[pts[0][0], pts[0][1], 0]], n = pts.length;
    for (let i = 0; i < n - 1; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(n - 1, i + 2)];
      const f = (j, u) => 0.5 * (2 * b[j] + (c[j] - a[j]) * u + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * u * u + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * u * u * u);
      for (let k = 1; k <= 14; k++) { const s = f(0, k / 14), l = f(1, k / 14), q = out[out.length - 1]; out.push([s, l, q[2] + Math.hypot(s - q[0], l - q[1])]); }
    }
    const length = out[out.length - 1][2];
    return { length, at(d) {
      let i = 1; d = clamp(d, 0, length);
      while (i < out.length - 1 && out[i][2] < d) i++;
      const a = out[i - 1], b = out[i], k = (d - a[2]) / (b[2] - a[2] || 1);
      // the direction turns evenly from point to point (each piece's own made him twitch at every joint)
      const dir = j => { const u = out[Math.max(0, j - 1)], w = out[Math.min(out.length - 1, j + 1)], n = Math.hypot(w[0] - u[0], w[1] - u[1]) || 1; return [(w[0] - u[0]) / n, (w[1] - u[1]) / n]; };
      const p = dir(i - 1), q = dir(i);
      return { s: a[0] + (b[0] - a[0]) * k, l: a[1] + (b[1] - a[1]) * k, ds: p[0] + (q[0] - p[0]) * k, dl: p[1] + (q[1] - p[1]) * k };
    } };
  }
  function wayTime(len, v, acc) { return len < v * v / acc ? 2 * Math.sqrt(len / acc) : len / v + v / acc; }
  function wayAt(len, v, acc, t) {
    const T = wayTime(len, v, acc), top = Math.min(v, Math.sqrt(len * acc)), ta = top / acc;
    t = clamp(t, 0, T);
    return t < ta ? acc * t * t / 2 : t > T - ta ? len - acc * (T - t) * (T - t) / 2 : top * (t - ta / 2);
  }

  const HAND_STONE = PILE.length, STONE_R = 0.2;
  const rockR = i => i < PILE.length ? PILE[i].r : STONE_R;
  const lyingH = (i, to) => to[2] !== undefined ? to[2] : rockR(i) * 0.8;       // its middle over the floor, at rest
  const rockSolids = PILE.map(p => addSolid({ cs: p.pin[0], cl: p.pin[1], r: p.r * 0.85, bottom: 5, top: 0, gone: true }));
  const _rk = new THREE.Object3D(), _rq = new THREE.Quaternion(), _rd = new V3(), _ru = new V3();
  // a rock: where its middle is (s, l, h over the base sphere), how it is turned (q, and roll: how far
  // it has turned in all) and a small tilt over that (tilt: { axis, a }) while it is rocked
  function newRock(s, l, h, spin, state) {
    placeAt(_rk, s, l, h, s + Math.cos(spin), l + Math.sin(spin));
    return { s, l, h, q: _rk.quaternion.clone(), roll: 0, tilt: null, state, fly: null };
  }
  function placeRocks() {
    if (!S.pileMesh || !S.rocks) return;
    S.rocks.forEach((k, i) => {
      const r = rockR(i), sc = k.state === "gone" ? 1e-4 : r / 1.5;
      _rk.position.copy(localPos(k.s, k.l, k.h));
      _rk.quaternion.copy(k.q);
      if (k.tilt) _rk.quaternion.premultiply(_rq.setFromAxisAngle(k.tilt.axis, k.tilt.a));
      _rk.scale.set(sc, sc * 0.88, sc);
      _rk.updateMatrix();
      S.pileMesh.setMatrixAt(i, _rk.matrix);
      if (i < PILE.length) {                            // a rock that came to rest is in the way
        const o = rockSolids[i];
        o.gone = k.state !== "rest"; o.cs = k.s; o.cl = k.l; o.top = k.h + r * 0.7;
      }
    });
    S.pileMesh.instanceMatrix.needsUpdate = true;
  }
  function setRockAt(k, p) { const c = coordsOf(p.clone().normalize()); k.s = c.s; k.l = c.l; k.h = p.length() - R; }
  // it moved from (s0, l0) to where it is now: turn it as a rolling stone turns over that way
  function rollRock(k, s0, l0, r, part) {
    _ru.copy(dirAt(k.s, k.l, _ru));
    _rd.copy(localPos(k.s, k.l, 0)).sub(localPos(s0, l0, 0));
    const way = _rd.length(), a = way / r * (part === undefined ? 1 : part);
    if (way < 1e-5) return;
    k.q.premultiply(_rq.setFromAxisAngle(_rd.crossVectors(_ru, _rd.divideScalar(way)).normalize(), a));
    k.roll += a;
  }
  // A loose rock's way to where it comes to rest (issue #179): it tips off what it lies on (tip), falls
  // or flies on a true arc for T seconds, hits the floor, hops once, low (hop), and rolls to a stop
  // (roll). Its speed along the floor goes down from part to part, never up, and it turns as far
  // as it travels. Every part is a formula of its own clock, so a slow frame cannot miss the end.
  const FALL = 16;
  function launch(i, to, o) {
    const k = S.rocks[i], h0 = k.h - floorH(k.s), h1 = lyingH(i, to);
    const tip = o.tip || 0, a0 = tip ? 0.12 : 0, T = o.T || Math.sqrt(2 * Math.max(0.1, h0 - h1) / FALL);
    const T2 = o.hop === undefined ? 0.2 : o.hop, T3 = o.roll === undefined ? 0.4 : o.roll;
    const x = (1 - a0) / (1 + 0.6 * T2 / T + 0.24 * T3 / T);
    k.state = "fly"; k.tilt = null;
    k.fly = { t: -(o.wait || 0), s0: k.s, l0: k.l, ds: to[0] - k.s, dl: to[1] - k.l, h0, h1, tip, a0, T, T2, T3, x, y: 0.6 * x * T2 / T, z: 0.24 * x * T3 / T,
      v: (h1 - h0) / T + FALL * T / 2, v2: FALL * T2 / 2 };
  }
  function moveRocks(dt, ctx) {
    S.rocks.forEach((k, i) => {
      const F = k.fly;
      if (k.state !== "fly" || !F) return;
      const t0 = F.t, t = F.t = t0 + dt;
      if (t <= 0) return;
      const b = F.tip, c = b + F.T, d = c + F.T2, e = d + F.T3, r = rockR(i), s0 = k.s, l0 = k.l;
      let m, h;
      if (t < b) { const x = t / b; m = F.a0 * x * x; h = F.h0; }
      else if (t < c) { const x = t - b; m = F.a0 + F.x * x / F.T; h = F.h0 + F.v * x - FALL * x * x / 2; }
      else if (t < d) { const x = t - c; m = F.a0 + F.x + F.y * x / F.T2; h = F.h1 + F.v2 * x - FALL * x * x / 2; }
      else { const x = clamp((t - d) / Math.max(1e-3, F.T3), 0, 1); m = 1 - F.z * (1 - x) * (1 - x); h = F.h1; }
      k.s = F.s0 + F.ds * m; k.l = F.l0 + F.dl * m; k.h = floorH(k.s) + h;
      rollRock(k, s0, l0, r, t > b && t < c ? 0.7 : 1);
      if (t0 < c && t >= c) landDust(ctx, i, r > 0.3);
      if (F.T2 > 0 && t0 < d && t >= d) landDust(ctx, i, false);
      if (t >= e) { k.state = "rest"; k.fly = null; }
    });
  }
  function restRock(i) {                                  // where it ends, at once (a line read before its end)
    const k = S.rocks[i], to = i === HAND_STONE ? STONE_REST : PILE[i].to;
    k.state = "rest"; k.fly = null; k.landed = true; k.tilt = null;
    k.s = to[0]; k.l = to[1]; k.h = floorH(to[0]) + lyingH(i, to);
  }
  function landDust(ctx, i, big) {
    const k = S.rocks[i], p = worldPos(k.s, k.l, floorH(k.s) + 0.2);
    puff(p, big ? 14 : 7, big ? 2.4 : 1.4, 0xa89a88);
    ctx.Audio.tone(big ? 64 : 82, 0.22, "sine", big ? 0.22 : 0.1, 44); ctx.Audio.noise(0.08, big ? 0.12 : 0.05);
    if (big) ctx.shake(0.08);
  }

  // ---- his fists on things (issue #179) ----
  // The level says where each fist goes (fist: a local point) and how his back bends (bend: down, turn,
  // tilt; sink); Characters.pose lays them on whichever ape shows, the model or the code version. A
  // fist that is not asked for goes back to his side by itself, moving with him, not left in the air.
  function newApe() { return { at: [new V3(), new V3()], own: [new V3(), new V3()], w: [0, 0], on: [false, false], pole: [null, null], bend: [0, 0, 0], want: [0, 0, 0], sink: 0, wantSink: 0, from: [new V3(), new V3()] }; }
  function fist(i, p, pole) { const A = S.ape; A.at[i].copy(p); A.on[i] = true; A.pole[i] = pole || null; }          // pole: where the elbow points (his own x, y, z)
  function bend(x, y, z, sink) { const A = S.ape; A.want[0] = x; A.want[1] = y; A.want[2] = z; A.wantSink = sink || 0; }
  function keepFists() {                                  // where they are now: the next reach starts from here
    const A = S.ape;
    for (const i of [0, 1]) if (A.w[i] > 0.5) A.from[i].copy(A.at[i]); else if (Characters.fistAt(dk.g, i, _rd)) A.from[i].copy(group.worldToLocal(_rd));
  }
  function dressApe(dt) {
    const A = S.ape, e = 1 - Math.exp(-9 * (dt || 1 / 60));
    dk.g.updateMatrixWorld(true);
    const hands = [0, 1].map(i => {
      if (A.on[i]) { A.w[i] = Math.min(1, A.w[i] + (dt || 1 / 60) * 7); A.own[i].copy(A.at[i]); group.localToWorld(A.own[i]); dk.g.worldToLocal(A.own[i]); }
      else A.w[i] = Math.max(0, A.w[i] - (dt || 1 / 60) * 3.5);
      A.on[i] = false;
      const w = A.w[i] * A.w[i] * (3 - 2 * A.w[i]);
      return w > 0.001 ? { to: dk.g.localToWorld(A.own[i].clone()), w, pole: A.pole[i] } : null;
    });
    for (const i of [0, 1, 2]) A.bend[i] += (A.want[i] - A.bend[i]) * e;
    A.sink += (A.wantSink - A.sink) * e;
    A.want[0] = A.want[1] = A.want[2] = A.wantSink = 0;
    const idle = !hands[0] && !hands[1] && A.sink < 0.002 && A.bend.every(v => Math.abs(v) < 0.002);
    Characters.pose(dk.g, idle ? null : { hands, lean: A.bend, drop: A.sink });
  }
  // a point on a curve through three (or a straight line between two), k in 0..1
  function along(pts, k) {
    const P = pts.map(p => p.isVector3 ? p : localPos(p[0], p[1], floorH(p[0]) + p[2]));
    if (P.length === 2) return P[0].clone().lerp(P[1], k);
    const mid = P[1].clone().multiplyScalar(2).addScaledVector(P[0], -0.5).addScaledVector(P[2], -0.5);          // so that it passes through the middle one
    return P[0].clone().lerp(mid, k).lerp(mid.clone().lerp(P[2], k), k);
  }
  const over = (s, l, h) => localPos(s, l, floorH(s) + h);

  // the times: the slide and the free arm, the creak, three throws, the dig talk, then the frame
  const R_SLIDE = 0.12, R_FREE = 1.0, R_CREAK = 1.5;
  const R_THROW = 2.1, LAP = [5, 3, 4], LAP_T = [1.4, 1.15, 1.15];                // the top rock first
  const LAP_AT = LAP.map((_, j) => R_THROW + LAP_T.slice(0, j).reduce((a, b) => a + b, 0));
  const GRAB = 0.28, LIFT = 0.62, HURL = 0.74;                                     // shares of one throw
  const R_DIG = R_THROW + LAP_T.reduce((a, b) => a + b, 0) + 0.45;
  // after the dig (u = t - R_DIG): he gets up, looks at the roof, sets post A, post B and the cap, and
  // Luigi drives a stake against a post's foot with the hammer from his bag. A cut takes post B into his hands,
  // another the cap: nobody slides from beam to beam.
  const U_UP = 0.85, U_GO = 1.45, W_REACH = 0.32, W_LIFT = 0.85, W_BACK = 1.3, W_SWING = 2.0, W_TAPS = [2.18, 2.42], W_END = 2.65;
  const WORK = [
    { part: 0, start: 2.2, from: 0, grab: [127.1, -1.85], stand: [127.2, -2.75], turn: -0.5, foot: () => [LAYOUT.frame.a, LAYOUT.frame.l], lower: -1 },
    { part: 1, start: 4.85, from: 0.95, grab: [128.6, -2.0], stand: [129.6, -2.75], turn: 0.5, foot: () => [LAYOUT.frame.b, LAYOUT.frame.l], lower: 1 }
  ];
  const U_CAP = 6.55, C_REACH = 0.28, C_CHEST = 0.75, C_LIFT = 1.35, C_SLIDE = 1.7, C_TEST = [1.95, 2.2], C_STEP = 2.45, C_END = 3.0;
  const CAP_SPOT = [128.4, -1.8], CAP_OUT = [128.4, -2.8];
  const U_STAKE = U_CAP + C_END, STEP_IN = 0.55, HITS = [0.95, 1.4, 1.85], STAKE_END = 2.7;      // HITS: the hammer gesture's own times (js/characters.js)
  const R_TALK = R_DIG + U_STAKE + STAKE_END;
  // his way out: under the frame, past the cart's end, to the rubble (js: makeWay), at an ape's walk
  const DK_PACE = 2.7, DK_ACC = 4;
  const OUT_WAY = makeWay([CAP_OUT, [128.75, -2.0], [129.45, -0.95], [131.0, -0.35], [LAYOUT.rubble.s0 - 1.65, 0]]);
  const DK_WALK = 0.25 + wayTime(OUT_WAY.length, DK_PACE, DK_ACC);
  const DK_STRIKE_START = R_TALK + DK_WALK, DK_STRIKE_PERIOD = 1.15, DK_CONTACT = 0.60;
  const DK_STRIKE_END = DK_STRIKE_START + 3 * DK_STRIKE_PERIOD;
  const DK_CALL_END = DK_STRIKE_END + 1.4;
  const DK_COLUMNS = [2, 0, 1]; // side, opposite side, centre (the passage stays blocked)
  // the brother's way in, from the lever over the rails behind the cart to beside the hero
  const RUN_IN = makeWay([[LAYOUT.luigi.s, LAYOUT.luigi.l], [115.6, -3.8], [118.2, -1.0], [120.4, 1.9], [122.8, 3.2], [LAYOUT.brotherWatch.s, LAYOUT.brotherWatch.l]]);
  function startRescue(ctx) {
    if (S.rescued) return;
    S.rescued = true; S.rescueT = 0; S.rescueCount++;
    split("rescue");
    if (ctx.hint) ctx.hint("", 1);                        // what the last hint asked for is done
    heroToWatch(ctx, true);
    ctx.Audio.gate();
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
  // the shoulders of the code version, which the model's follow: for the blows and the calls
  function armPose(i, x, z, e) {
    const a = dk.arms[i];
    a.userData.rescuePose = true;
    a.rotation.x = x; a.rotation.z = (i ? -1 : 1) * z; dk.elbows[i].rotation.x = e || 0;
  }
  function dkRestArms() {
    dk.arms.forEach((a, i) => { a.rotation.x = 0; a.rotation.z = (i ? -1 : 1) * 2.8; a.userData.rescuePose = false; dk.elbows[i].rotation.x = 0; });
  }
  // where he stands and which way he faces: yaw from across the track (0: toward it) to down the
  // route (pi/2: +s). He turns at the pace of a heavy animal; snap: at once (a cut)
  const yawTo = (ds, dl) => Math.atan2(ds, dl);
  function placeDK(s, l, sink, yaw, snap) {
    const D = S.dk;
    D.s = s; D.l = l;
    if (yaw !== undefined) {
      const d = Math.atan2(Math.sin(yaw - D.yaw), Math.cos(yaw - D.yaw));
      D.yaw = snap ? yaw : D.yaw + clamp(d * Math.min(1, S.dt * 7), -5 * S.dt, 5 * S.dt);
    }
    placeAt(dk.g, s, l, floorH(s) - (sink || 0), s + 5 * Math.sin(D.yaw), l + 5 * Math.cos(D.yaw));
    dkSolid.cs = s; dkSolid.cl = l;
  }
  // stone dust, in soft clouds (js/dust.js), never the square sparks
  function puff(at, n, speed, color) { Dust.puff(at, at.clone().sub(center).normalize(), n, speed, color); }
  function roofDust(ctx, s, l, n) { puff(worldPos(s, l, (roofAt(s, l) || LAYOUT.slab.bottom) - 0.15), n, 1.6, 0xa89a88); }
  function creak(ctx, s, l, n) { roofDust(ctx, s, l, n); ctx.shake(0.12); ctx.Audio.tone(46, 0.6, "sawtooth", 0.08, 34); }

  // -- before the cart: buried to the chest, his near arm under the rocks, the far one stuck at the
  // elbow; its fist, out of the pile, knocks a stone on the rock in front of it
  const BURIED = [128.25, -3.35, 0.95], STUCK = [126.64, -2.7, 1.2], KNOCK = 0.42;
  const STONE_REST = [LAYOUT.dk.s - 1.3, LAYOUT.dk.l + 1.3];
  function stuckFist(lift, shake) {
    const p = over(STUCK[0] + (shake || 0), STUCK[1], STUCK[2] + 0.32 * (lift || 0));
    fist(S.pin.stuck, p, [-1, -0.2, 0.25]);              // the elbow out to his side, under the two big rocks
    const k = S.rocks[HAND_STONE];
    if (k.state === "hand") { k.s = STUCK[0] + (shake || 0) + 0.06; k.l = STUCK[1] + 0.06; k.h = p.length() - R - 0.26; }
  }
  // -- 1. the boulder goes: the rocks on his near side slide off, and the arm and the leg come free
  function poseSlide(t, at, ctx) {
    const D = LAYOUT.dk, n = S.pin.near;
    placeDK(D.s, D.l, PINNED, 0);
    stuckFist(0, 0);
    if (at(R_SLIDE)) for (let i = 0; i < 3; i++) launch(i, PILE[i].to, { wait: 0.13 * i, tip: 0.24, hop: 0.2, roll: 0.45 });
    // the arm trembles as they go off it, pulls out, and shakes off the dust
    const out = smooth(R_FREE, R_FREE + 0.42, t), wave = smooth(R_FREE + 0.42, R_FREE + 0.55, t) * (1 - smooth(R_THROW - 0.25, R_THROW, t));
    const p = along([BURIED, [128.95, -3.05, 1.3], [129.35, -3.5, 2.45]], out);
    const A = routeAxes(D.s, D.l), jig = 0.03 * Math.sin(t * 7) * smooth(0, 0.2, t) * (1 - out);
    fist(n, p.addScaledVector(A.along, jig + 0.22 * Math.sin((t - R_FREE) * 12) * wave).addScaledVector(A.up, jig));
    bend(-0.08 * out, 0.12 * out, 0, 0);
    if (at(R_FREE + 0.05) && ctx.say) ctx.say("ape", "הסלע זז! יד אחת ורגל אחת חופשיות!", dk.g);
    if (at(R_FREE + 0.2)) {                              // his near foot comes out of the gravel
      const q = worldPos(D.s + 0.9, D.l + 0.6, floorH(D.s) + 0.2);
      puff(q, 10, 1.8, 0xa89a88); ctx.Audio.noise(0.08, 0.1);
    }
    // the rest of the pile gives a little where the boulder held it
    for (let i = 0; i < PILE.length; i++) if (PILE[i].kind === "stay") {
      const k = S.rocks[i], a = 0.05 * Math.sin(t * 9 + i * 2) * Math.exp(-2.4 * t) * (t > R_SLIDE ? 1 : 0);
      k.tilt = Math.abs(a) > 1e-3 ? { axis: A.along, a } : null;
    }
    if (at(R_CREAK)) creak(ctx, D.s + 0.5, LAYOUT.slab.edge + 0.2, 12);
  }
  // -- 2. three rocks off his lap, the top one first: the fist comes down on it, rolls it up his arm
  // to the shoulder, and hurls it to the back of the chamber; the rock leads, the fist stays on it
  function poseThrow(t, at, ctx) {
    const D = LAYOUT.dk, n = S.pin.near;
    placeDK(D.s, D.l, PINNED, 0);
    stuckFist(0, 0);
    let j = 0;
    while (j < 2 && t >= LAP_AT[j + 1]) j++;
    const i = LAP[j], k = S.rocks[i], r = rockR(i), P0 = PILE[i].pin, dur = LAP_T[j], p = (t - LAP_AT[j]) / dur;
    if (at(LAP_AT[j])) keepFists();
    const A = routeAxes(D.s, D.l), to = PILE[i].to;
    const side = localPos(to[0], to[1], 0).sub(localPos(129.2, -3.6, 0)).normalize();       // the way it will fly
    const top = A.up.clone().multiplyScalar(0.75).addScaledVector(A.along, 0.55).addScaledVector(A.across, -0.35).normalize();
    const under = A.up.clone().multiplyScalar(-0.8).addScaledVector(A.along, -0.2).addScaledVector(A.across, -0.5).normalize();
    const behind = A.up.clone().multiplyScalar(-0.35).addScaledVector(side, -0.9).normalize();
    const HIGH = [129.2, -3.2, 2.35], GO = [129.55, -3.85, 2.9];
    const grip = (c, dir) => c.clone().addScaledVector(dir, r + 0.1);                       // the middle of the fist on the rock's skin
    const from = over(...P0), high = over(...HIGH), go = over(...GO);
    if (p < GRAB) {
      const e = smooth(0, GRAB, p), a = grip(from, top);
      fist(n, along([S.ape.from[n], S.ape.from[n].clone().lerp(a, 0.55).addScaledVector(A.up, 0.35), a], e));
      bend(0.26 * e, -0.22 * e, 0, 0);
      if (e > 0.8) k.tilt = { axis: A.along, a: 0.05 * smooth(0.8, 1, e) };                  // it loosens
    } else if (p < HURL) {
      const s0 = k.s, l0 = k.l;
      let c, dir;
      if (p < LIFT) {
        const e = smooth(GRAB, LIFT, p);
        c = along([from, from.clone().lerp(high, 0.5).addScaledVector(A.across, 0.45), high], e);
        dir = top.clone().lerp(under, smooth(0.1, 0.8, e)).normalize();
        bend(0.26 - 0.3 * e, -0.22 + 0.1 * e, 0, 0);
      } else {
        const e = (p - LIFT) / (HURL - LIFT);
        c = high.clone().lerp(go, e * e);
        dir = under.clone().lerp(behind, smooth(0, 0.6, e)).normalize();
        bend(0.1, 0.65, 0, 0);
      }
      k.state = "held"; k.tilt = null;
      setRockAt(k, c); rollRock(k, s0, l0, r, 0.5);
      fist(n, grip(c, dir));
    } else {
      const e = smooth(HURL, 0.9, p), b = smooth(0.86, 1, p);
      fist(n, along([grip(go, behind), over(129.55, -4.2, 2.45), over(129.1, -3.4, 1.9)], 0.5 * e + 0.5 * b));
      bend(0.1 * (1 - b), 0.6 * (1 - b), 0, 0);
    }
    if (at(LAP_AT[j] + HURL * dur) && k.state === "held") { launch(i, to, { T: 0.62, hop: 0.17, roll: 0.3 }); ctx.Audio.noise(0.06, 0.06); }
    if (at(R_THROW + 0.1) && ctx.say) ctx.say("ape", "אוּ! אחת... שתיים...", dk.g);
  }
  // -- 3. the dig: a talk. The two big rocks on his elbow are too heavy for one: the hero and the
  // brother stand one on each side, hands under it, knees bent; the big one first only rocks when
  // they try, one side and then the other; then on three it comes up, they side-step with it held
  // low and set it down. The second one is smaller and goes quicker, but it is still heavy. Then he
  // pulls the arm out himself.
  // A carry on the line's clock t: the plan's s0 (where they stand to lift), s1 (where they set
  // it down), the times of the grip, the lift, the steps and the set, and how many side steps
  const CARRY = {
    try:  { rock: 6, s0: 125.9, s1: 125.9, grip: 0.4, lift: 0, step: 0, set: 0, shake: 1 },
    big:  { rock: 6, s0: 125.9, s1: 124.4, grip: 0.3, count: 1.1, lift: 1.3, step: 1.9, set: 0.7, steps: 4, shake: 1 },
    next: { rock: 7, s0: 125.95, s1: 125.55, grip: 0.3, count: 0.2, lift: 0.9, step: 0.8, set: 0.5, steps: 2, shake: 0.55 }
  };
  // the hands on the rock (the hero's IK, P.hold; the brother's, Characters.hold): two points on
  // the side facing each of them, B below the rock's middle so the hands carry it from under its
  // weight, A to either side of his middle (the brother's shoulders are wider); off: from the
  // surface out to the wrist (the hero's glove is longer). Measured (tools: the hold probe): in the
  // squat the hero's shoulder is 0.79 over the floor and his arm 0.30 long, the brother's 0.9 and
  // 0.45; reach: from the grip to his middle, along the floor. The squat puts the knees forward and
  // the lean the head over the rock, so reach keeps the whole body outside it, the arms reaching out
  // (tools/carry-check.js, live: the brother at 0.3 had his head 0.18 deep in the big rock, the
  // hero at 0.14 his head 0.15). HOLD_H: the rock's middle, its grip just under the hero's shoulder.
  const GRIP = {
    hero:    { B: 0.3, A: 0.35, off: 0.08, reach: 0.25 },
    brother: { B: 0.3, A: 0.5, off: 0.04, reach: 0.45 }
  };
  const HOLD_H = r => 0.79 - 0.14 + 0.88 * r * Math.sin(GRIP.hero.B);
  const gapOf = (who, r) => r * Math.cos(GRIP[who].B) * Math.cos(GRIP[who].A) - r + GRIP[who].reach;   // from the rock's side to his middle
  function holdRock(i, w, step) {
    const k = S.rocks[i], r = rockR(i), C = worldPos(k.s, k.l, k.h), up = C.clone().sub(center).normalize(), out = {};
    for (const [who, obj] of [["hero", ctx0.hero], ["brother", luigi.g]]) {
      const G = GRIP[who], u = GameShared.projectTangent(obj.getWorldPosition(new V3()).sub(C), up).normalize(), a = new V3().crossVectors(up, u);
      out[who] = [-1, 1].map(sg => {
        const n = u.clone().multiplyScalar(Math.cos(G.A)).addScaledVector(a, sg * Math.sin(G.A)).multiplyScalar(Math.cos(G.B)).addScaledVector(up, -Math.sin(G.B));
        // on the surface (the rock is 0.88 as tall as it is wide), then out to where the wrist is
        return C.clone().addScaledVector(n, r).addScaledVector(up, 0.12 * r * Math.sin(G.B)).addScaledVector(n, G.off);
      });
    }
    S.holdAt = out; out.w = w;                             // (the checks read the grip too)
    // step: how far each foot is ahead of the body toward -s; the hero's own +x side is -s, the brother's +s
    if (ctx0.P) ctx0.P.hold = { at: out.hero, center: C, w, step: step && { x: [step.trail, step.lead], up: [step.trailUp, step.leadUp] } };
    Characters.hold(luigi.g, { at: out.brother, up, w, step: step && { x: [-step.lead, -step.trail], up: [step.leadUp, step.trailUp] } });
  }
  // side steps: over the way e (0..1) in n steps, the lead foot goes out, then the other one closes
  function sideSteps(e, n, way) {
    const x = clamp(e, 0, 1) * n, u = x >= n ? 0 : x - Math.floor(x), one = way / n;
    return { lead: one * (smooth(0, 0.5, u) - u), trail: one * (smooth(0.5, 1, u) - u), leadUp: Math.sin(Math.PI * clamp(u / 0.5, 0, 1)), trailUp: Math.sin(Math.PI * clamp((u - 0.5) / 0.5, 0, 1)) };
  }
  function digPair(s, r, bob, strain, t) {                  // the hero and the brother, one each side of the rock
    const D = LAYOUT.dig, f = floorH(s);
    const hl = D.l + r + gapOf("hero", r), bl = D.l - r - gapOf("brother", r);
    if (ctx0.P && ctx0.hero) {
      ctx0.P.pos.copy(worldPos(s, hl, f + 0.05 + bob));
      ctx0.hero.position.copy(ctx0.P.pos);
      ctx0.P.face.copy(GameShared.projectTangent(worldPos(s, bl, f).sub(ctx0.P.pos), ctx0.P.up)).normalize();
    }
    placeAt(luigi.g, s, bl, f + bob + 0.008 * strain * Math.sin(t * 4.3), s, hl);   // the heave gesture squats him
  }
  function digCarry(C, t, ctx) {
    const i = C.rock, k = S.rocks[i], P0 = PILE[i], r = P0.r, D = LAYOUT.dig, A = routeAxes(D.s, D.l);
    const tg = C.grip, tc = tg + (C.count || 0), tl = tc + C.lift, ts = tl + C.step, td = ts + C.set;
    const strain = C.shake * smooth(0, tg, t) * (t > td ? 1 - 0.6 * smooth(td, td + 0.4, t) : 1);
    const quake = 0.012 * strain * Math.sin(t * 5);         // the weight sways slowly in their hands (a quick tremble read as a fault)
    const pin = P0.pin, low = floorH(pin[0]) + pin[2];
    let s = C.s0, bob = 0, step = null, tilt = 0, roll = 0;
    if (C.lift === 0) {                                     // the try: one side comes up, then the other, and it sinks back
      const a = Math.sin(Math.PI * smooth(tg, tg + 0.8, t)), b = Math.sin(Math.PI * smooth(tg + 0.85, tg + 1.7, t));
      k.state = "held"; k.s = pin[0]; k.l = pin[1];
      k.h = low + 0.1 * a + 0.13 * b + quake * (t > tg ? 0.5 : 0);
      roll = 0.16 * a - 0.19 * b;
    } else {
      const fh = floorH(C.s0) + HOLD_H(r);
      if (t < tc) {                                         // one, two: they only take its weight
        const n = C.count > 0.5 ? 2 : 1, u = clamp((t - tg) / Math.max(0.01, C.count), 0, 1) * n, dip = Math.abs(Math.sin(Math.PI * u));
        k.s = pin[0]; k.l = pin[1]; k.h = low + 0.05 * dip; bob = -0.03 * dip; roll = 0.05 * dip;
      } else if (t < tl) {                                  // up off his elbow into their arms: slow to start, then it comes
        const e = smooth(tc, tl, t), m = e * e * (1.6 - 0.6 * e);
        k.s = pin[0] + (C.s0 - pin[0]) * e; k.l = pin[1] + (D.l - pin[1]) * e;
        k.h = low + (fh - low) * m + 0.3 * Math.sin(Math.PI * m) + quake;
        roll = 0.12 * Math.sin(Math.PI * e); bob = 0.05 * Math.sin(Math.PI * e);
      } else if (t < ts) {                                  // side steps, the rock low between them, swinging with each step
        const e = clamp((t - tl) / C.step, 0, 1), n = C.steps, u = e * n;
        s = C.s0 + (C.s1 - C.s0) * e; step = sideSteps(e, n, Math.abs(C.s1 - C.s0));
        bob = 0.03 * Math.abs(Math.sin(Math.PI * u));
        k.s = s + 0.035 * Math.sin(2 * Math.PI * u - 0.7) * (1 - e); k.l = D.l; k.h = floorH(s) + HOLD_H(r) - 0.05 * smooth(0, 0.2, e) + bob * 1.4 + quake;
        tilt = 0.07 * Math.sin(2 * Math.PI * u - 0.7); roll = 0.05 * Math.sin(Math.PI * u);
      } else {                                              // and down, with a thud
        s = C.s1;
        const e = smooth(ts, td, t), rest = floorH(C.s1) + lyingH(i, P0.to);
        k.s = s; k.l = D.l; k.h = floorH(s) + HOLD_H(r) - 0.05 + (rest - floorH(s) - HOLD_H(r) + 0.05) * e * e + quake * (1 - e);
        const b = Math.max(0, t - td);
        tilt = t >= td ? 0.05 * Math.exp(-7 * b) * Math.sin(16 * b) : 0;                        // it settles
        if (t >= td && !k.landed) {
          restRock(i);
          landDust(ctx, i, true); ctx.Audio.noise(0.12, 0.14); ctx.shake(0.12 * C.shake + 0.04);
        }
      }
      if (!k.landed) k.state = "held";
    }
    k.tilt = tilt || roll ? { axis: Math.abs(tilt) > Math.abs(roll) ? A.across : A.along, a: Math.abs(tilt) > Math.abs(roll) ? tilt : roll } : null;
    digPair(s, r, bob, strain, t);
    // the grip: the hands go to the rock as they reach it, and come off once it is down
    const grip = smooth(0, tg, t) * (C.lift === 0 || t < td ? 1 : 1 - smooth(td + 0.1, td + 0.45, t));
    if (grip > 0) holdRock(i, grip, step);
  }
  let ctx0 = null;
  function letGo() { if (ctx0 && ctx0.P) ctx0.P.hold = null; if (luigi) Characters.hold(luigi.g, null); }
  function digAct(line, t, L, ctx, dt) {
    ctx0 = ctx;
    letGo();                                              // a carry below takes hold again
    const D = LAYOUT.dk, n = S.pin.near, o = S.pin.stuck, X = routeAxes(D.s, D.l);
    if (line !== S.digLine) {                             // a new line: the carries of the lines before it are done
      for (let i = 6; i < 9; i++) if (S.rocks[i].state !== "rest" && S.digDone(i, line)) restRock(i);
      if (S.rocks[6].state === "held" && !S.digDone(6, line)) { const p = PILE[6].pin; S.rocks[6].s = p[0]; S.rocks[6].l = p[1]; S.rocks[6].h = floorH(p[0]) + p[2]; S.rocks[6].state = "pin"; }
      S.digLine = line; S.pullT = 9; keepFists();
    }
    const last = S.lineT || 0, at = k => t >= k && (last < k || last > t);
    S.lineT = t;
    placeDK(D.s, D.l, PINNED, 0);
    // his free fist: on the floor beside him while they work, up in front of him while he talks
    const from = S.ape.from[n], ease = smooth(0, 0.45, t);
    const go = p => fist(n, from.clone().lerp(p, ease));
    if (L.rock === undefined) {                           // he talks with his free arm, the stuck one knocks
      const talks = L.who === "ape" ? 1 : 0.35;
      go(over(128.95, -3.05, 1.75).addScaledVector(X.up, 0.28 * talks * Math.sin(t * 5.2)).addScaledVector(X.along, 0.18 * talks * Math.sin(t * 3.4)));
      stuckFist(L.who === "ape" ? 0.5 + 0.5 * Math.sin(t * 9) : 0, 0);
      bend(0.05 + 0.04 * talks * Math.sin(t * 2.6), 0.05, 0, 0);
      digPair(CARRY.try.s0, PILE[6].r, 0, 0, t);
    } else if (L.by !== "ape") {                          // the two of them carry it; he holds still and watches, leaning away from it
      go(over(128.9, -3.2, 0.95));
      stuckFist(0.1, 0);
      bend(-0.1, 0.16, -0.05, 0);
      digCarry(CARRY[L.carry], t, ctx);
    } else {                                              // he heaves: the elbow strains, then comes out and up
      S.pullT = t;
      for (const [who, W] of [["hero", LAYOUT.cheer.hero], ["brother", LAYOUT.cheer.brother]]) standBy(who, W, D.s, D.l);
      const i = L.rock, k = S.rocks[i], pull = smooth(0.1, 0.9, t), out = smooth(0.95, 1.35, t);
      go(over(128.75, -3.15, 0.75));                       // the free one pushes against the floor
      const shake = Math.sin(t * 8) * pull * (1 - out);
      if (t < 0.95) stuckFist(0, 0.03 * shake);
      else fist(o, along([over(...STUCK), [126.2, -2.75, 2.0], [126.2, -3.35, 2.75]], out).addScaledVector(X.along, 0.16 * Math.sin((t - 1.35) * 10) * smooth(1.35, 1.5, t)));
      bend(-0.3 * pull + 0.22 * out + 0.03 * shake, 0.28 * pull * (1 - out) - 0.1 * out, 0, 0);
      if (t < 0.95) k.tilt = { axis: X.along, a: 0.1 * pull * Math.sin(t * 8) };
      if (at(0.95) && k.state === "pin") {
        launch(i, PILE[i].to, { T: 0.62, hop: 0.1, roll: 0.12 });
        S.rocks[HAND_STONE].state = "pin"; launch(HAND_STONE, STONE_REST, { hop: 0.12, roll: 0.35 });
        ctx.Audio.noise(0.1, 0.12); ctx.shake(0.1);
        puff(worldPos(k.s, k.l, k.h), 12, 2, 0xa89a88);
      }
    }
    moveRocks(dt || 0, ctx);
    placeRocks();
    dressApe(dt);
  }
  // one of the two stands at a place [s, l], facing (fs, fl)
  function standBy(who, at, fs, fl) {
    const f = floorH(at[0]);
    if (who === "brother") { placeAt(luigi.g, at[0], at[1], f, fs, fl); return; }
    if (!ctx0.P || !ctx0.hero) return;
    ctx0.P.pos.copy(worldPos(at[0], at[1], f + 0.05)); ctx0.hero.position.copy(ctx0.P.pos);
    ctx0.P.face.copy(GameShared.projectTangent(worldPos(fs, fl, f).sub(ctx0.P.pos), ctx0.P.up)).normalize();
  }
  function finishDig(ctx) {
    letGo();
    for (let i = 0; i < 9; i++) if (S.rocks[i].state !== "rest") restRock(i);
    if (S.rocks[HAND_STONE].state !== "rest") restRock(HAND_STONE);
    S.digTalk = "done";
    pileSolid.l1 = -5.0;                                  // only the back of the pile stays
    S.heroIn = false; heroToWatch(ctx, false);            // (a cut: the shots change here anyway)
    placeRocks(); keepFists();
  }
  function talkDig(ctx) {
    S.digTalk = "on"; S.digLine = -1; S.lineT = 0; ctx0 = ctx;
    const G = LAYOUT.dig, f = floorH(G.s), hl = G.l + PILE[6].r + gapOf("hero", PILE[6].r);
    if (ctx.teleport) ctx.teleport(worldPos(CARRY.try.s0, hl, f + 0.05), worldPos(G.s, G.l, 0).sub(worldPos(G.s, hl, 0)));
    const lines = [
      { who: "brother", mood: "worry", text: "מריו, היד השנייה שלו עוד תקועה! המרפק מתחת לסלעים האלה.", brother: "point", hero: "brace" },
      { who: "ape", mood: "worry", text: "כף היד זזה, אבל המרפק לא. תרימו את הסלעים מלמעלה, ולא במכות. הכול ייפול!", hero: "talk", brother: "show" },
      { who: "hero", text: "הסלע הזה ענק. לואיג׳י, תפוס מהצד השני!", hero: "heave", brother: "heave", rock: 6, carry: "try" },
      { who: "brother", text: "ביחד, בשלוש. אחת, שתיים... הופ! אוף, כמה שהוא כבד!", hero: "heave", brother: "heave", rock: 6, carry: "big" },
      { who: "hero", text: "עוד אחד. קטן יותר, אבל גם הוא כבד!", hero: "heave", brother: "heave", rock: 7, carry: "next" },
      { who: "ape", text: "עכשיו אני מושך... יצאה!", rock: 8, by: "ape", hero: "up", brother: "up" }
    ];
    // a carry is done once a later line starts (the try is not: the next line lifts the same rock)
    S.digDone = (i, line) => lines.some((L, j) => j < line && L.rock === i && L.carry !== "try");
    return talk(ctx, "mine-dig", {
      score: "tension", heading: "היד השנייה", text: "המרפק שלו תקוע מתחת לסלעים", color: "warm",
      start() { digPair(CARRY.try.s0, PILE[6].r, 0, 0, 0); },
      lines,
      act(i, t, L, dt) { digAct(i, t, L, ctx, dt); },
      frame(i, t, L) { return digShot(ctx, i, t, L); },
      finish() { finishDig(ctx); }
    }) || say(ctx, "מריו ולואיג׳י סוחבים ביחד את הסלעים הכבדים מהמרפק של דונקי קונג, והוא מושך את היד החוצה.");
  }
  // -- the shots of the release (issue #179): each one a clean cut to where the one who acts is seen
  // whole, his face toward us and nothing in between. Places are [s, l, height over the floor under
  // the big ape]; the way is tested for obstacles only near the camera (clearance), because the
  // rocks, the cart and the posts around the subject would pull it in onto his face
  function shotAt(pos, look, near) {
    const f = floorH(LAYOUT.dk.s), a = worldPos(pos[0], pos[1], f + pos[2]), b = worldPos(look[0], look[1], f + look[2]);
    return { pos: a, look: b, clearanceLook: a.clone().lerp(b, near === undefined ? 0.12 : near), cut: true, kind: "rescue", steady: 0.3 };
  }
  function rescueShot(t) {
    const u = t - R_DIG;
    if (t < 0.3) return shotAt([123.9, -4.4, 3.0], [128.6, -1.8, 1.2]);                         // past his back: the cart hits the boulder
    if (t < R_FREE) return shotAt([133.0, 2.2, 3.0], [127.6, -2.2, 1.1]);                       // it rolls off and uncovers him, and the rocks come down
    if (t < R_DIG) return shotAt([131.4, -0.2, 2.1], [128.3, -3.8, 1.75]);                      // the arm comes free, and the three throws
    if (u < WORK[0].start - 0.45) return shotAt([124.7, -1.7, 1.7], [127.6, -3.8, 2.0]);        // up on his feet, a look at the roof
    if (u < WORK[1].start) return shotAt([123.6, -2.4, 1.6], [127.4, -2.0, 1.9]);               // post A
    if (u < U_CAP) return shotAt([133.4, -1.4, 2.0], [129.4, -2.2, 1.7]);                       // post B, from the other side
    if (u < U_STAKE) return shotAt([128.4, 4.2, 2.6], [128.4, -2.2, 2.0]);                      // the cap goes up over his head
    if (t < R_TALK) return shotAt([126.65, -3.8, 1.35], [126.0, -1.8, 0.82]);                  // Luigi, his bag and his hammer
    const d = OUT_WAY.at(wayAt(OUT_WAY.length, DK_PACE, DK_ACC, t - R_TALK - 0.2)).s;
    if (d < 131.4) return shotAt([134.2, 1.0, 1.6], [129.4, -1.3, 1.5]);                        // out under the frame, toward us
    if (t < DK_STRIKE_END) return shotAt([132.2, 4.6, 1.9], [134.4, -0.1, 1.7]);                // to the rubble, and the blows
    return shotAt([130.8, 2.2, 1.5], [134.9, 0, 1.9]);                                          // daylight behind him: he calls them
  }
  // the talk after it: the big ape over their shoulders, the two of them over his, all three at first
  function freedShot(i, t, L) {
    if (i === 0) return shotAt([122.6, -3.0, 1.9], [127.4, -2.0, 1.7]);
    if (L.who === "ape") return L.ape === "point" ? shotAt([124.0, -3.3, 2.3], [128.4, -2.1, 1.8]) : shotAt([125.2, -3.2, 1.9], [128.25, -2.65, 2.2]);
    return shotAt([126.9, -2.6, 1.7], [125.2, -2.0, 1.45]);
  }
  function digShot(ctx, i, t, L) {
    if (L.carry === "try") return shotAt([123.3, -2.6, 1.6], [126.2, -3.5, 1.2]);                // the two of them and the rock, both faces
    if (L.carry === "big") {                                                                      // Luigi counts; then we back away before them as they carry it
      const s = Math.max(CARRY.big.s1, Math.min(CARRY.big.s0, S.rocks[6].s));
      return t < 1.55 ? shotAt([124.55, -2.75, 1.7], [126.1, -4.45, 1.45]) : shotAt([s - 2.9, -3.0, 1.75 + 0.4 * (floorH(s - 2.9) - floorH(LAYOUT.dk.s))], [s, -3.45, 1.2]);
    }
    if (L.carry === "next") return shotAt([124.1, -1.3, 1.9], [125.8, -3.7, 1.2]);               // past the first rock, lying before them
    if (L.by === "ape") return shotAt([129.9, -0.9, 2.2], [127.2, -3.8, 1.9]);                   // he pulls the arm out, the two of them cheer
    if (L.who === "ape") return pinnedShot();
    return shotAt([123.4, -2.9, 1.9], [126.6, -4.0, 1.7]);
  }
  // -- 4. the frame: he gets up, sets a post at each end of the sagging edge, and lays the cap over
  function cargoAt(f) {                                   // a beam on the cart, where it lies now (local, and s, l, h)
    cart.updateMatrixWorld(true);
    const p = group.worldToLocal(f.cargo.getWorldPosition(new V3())), c = coordsOf(p.clone().normalize());
    return { s: c.s, l: c.l, h: p.length() - R };
  }
  function beamPose(f, s, l, h, a) {                      // its middle at (s, l, h); a: 0 lying toward +s, pi/2 standing, pi toward -s
    const F = routeAxes(s, l);
    const dir = F.along.clone().multiplyScalar(Math.cos(a)).addScaledVector(F.up, Math.sin(a)).normalize();
    orientBeam(f.m, localPos(s, l, h), dir, F.across);
    return dir;
  }
  function takeBeam(f) { if (!f.from) { f.from = cargoAt(f); f.cargo.visible = false; f.m.visible = true; } }
  // his two fists on two local points: the one further along s takes the further point; w: from where they were
  function twoFists(p, q, w) {
    const cp = coordsOf(p.clone().normalize()).s, cq = coordsOf(q.clone().normalize()).s, hi = S.pin.near, A = S.ape;
    for (const [i, to] of [[hi, cp > cq ? p : q], [1 - hi, cp > cq ? q : p]]) fist(i, w < 1 ? A.from[i].clone().lerp(to, w) : to);
  }
  function postWork(w, v, at, ctx) {
    const f = S.frameParts[w.part], len = f.len, [fs, fl] = w.foot(), a0 = w.lower < 0 ? 0 : Math.PI;
    // where he stands: at the cart to take it, a step back to stand it up, turned to its foot
    const back = smooth(W_LIFT - 0.1, W_BACK + 0.1, v), low = w.lower < 0 ? 1 - S.pin.near : S.pin.near, high = 1 - low;
    placeDK(w.grab[0] + (w.stand[0] - w.grab[0]) * back, w.grab[1] + (w.stand[1] - w.grab[1]) * back, 0, v < W_BACK ? 0 : w.turn);
    if (v < W_REACH) {
      const C = cargoAt(f), e = smooth(0, W_REACH, v);
      twoFists(localPos(C.s - 0.6, C.l - 0.06, C.h), localPos(C.s + 0.6, C.l - 0.06, C.h), e);
      bend(0.3 * e, 0, 0, 0);
      return;
    }
    takeBeam(f);
    // against his chest, under his chin
    const carry = { s: S.dk.s, l: S.dk.l + 1.0, h: floorH(S.dk.s) + 1.62 };
    let a = a0, dir;
    if (v < W_BACK) {
      const k = smooth(W_REACH, W_LIFT, v), F = f.from;     // off the cart, up a little and in to him
      const s = F.s + (carry.s - F.s) * k, l = F.l + (carry.l - F.l) * k, h = F.h + (carry.h - F.h) * k + 0.45 * Math.sin(Math.PI * k);
      dir = beamPose(f, s, l, h, a0);
      const c = localPos(s, l, h);
      twoFists(c.clone().addScaledVector(dir, -0.6), c.clone().addScaledVector(dir, 0.6), 1);
      bend(0.3 * (1 - k) - 0.06 * k, 0, 0, 0);
      return;
    }
    // stood up on its lower end: the end goes down to the foot, the beam turns up to stand; slow as he
    // gets under its weight, quicker as it comes up, and it bumps to a stop
    const u = clamp((v - W_BACK) / (W_SWING - W_BACK), 0, 1), k = u * u * (2.4 - 1.4 * u), Fa = routeAxes(fs, fl);
    const e0s = carry.s + (w.lower < 0 ? -len / 2 : len / 2);
    const es = e0s + (fs - e0s) * k, el = carry.l + (fl - carry.l) * k;
    const eh = floorH(es) + (carry.h - floorH(es)) * (1 - k) * (1 - k);
    a = a0 + (Math.PI / 2 - a0) * k;
    const E = localPos(es, el, eh), up = routeAxes(es, el);
    dir = up.along.clone().multiplyScalar(Math.cos(a)).addScaledVector(up.up, Math.sin(a)).normalize();
    if (v > W_SWING && v < W_END) dir.addScaledVector(Fa.across, 0.02 * Math.sin((v - W_SWING) * 18) * Math.exp(-(v - W_SWING) * 4)).normalize();
    orientBeam(f.m, E.clone().addScaledVector(dir, len / 2), dir, up.across);
    // the lower fist slides down to it, the upper one pushes it up; then the upper one knocks it firm
    const lowAt = E.clone().addScaledVector(dir, len / 2 - 0.6 + (1.15 - len / 2 + 0.6) * k), highAt = E.clone().addScaledVector(dir, len / 2 + 0.6 + (2.15 - len / 2 - 0.6) * k);
    if (v < W_SWING) { fist(low, lowAt); fist(high, highAt); bend(-0.06 + 0.12 * k, 0, 0, 0); }
    else if (v < W_TAPS[1] + 0.08) {
      let off = 0;                                         // how far the knocking fist is off the post
      for (const t0 of W_TAPS) if (v < t0) { off = 0.42 * Math.sin(Math.PI * clamp((v - (t0 - 0.2)) / 0.2, 0, 1) * 0.5 + (v > t0 - 0.07 ? Math.PI * 0.5 * clamp((v - t0 + 0.07) / 0.07, 0, 1) : 0)); break; }
      const away = localPos(S.dk.s, S.dk.l, 0).sub(localPos(fs, fl, 0)).normalize();
      fist(low, lowAt); fist(high, highAt.addScaledVector(away, 0.12 + off));
      bend(0.06 - 0.25 * off, 0, 0, 0);
    }
    if (at(W_SWING)) {                                    // it stands: floor to roof
      postSolids[w.part].gone = false;
      puff(worldPos(fs, fl, floorH(fs) + 0.15), 12, 1.8, 0xa89a88);
      ctx.Audio.tone(88, 0.22, "square", 0.14, 50); ctx.Audio.noise(0.1, 0.12); ctx.shake(0.12);
    }
    for (const t0 of W_TAPS) if (at(t0)) { ctx.Audio.tone(122, 0.12, "square", 0.12, 70); ctx.Audio.noise(0.05, 0.08); }
  }
  // the cut to the cap: his fists already near it, on their way to take it
  function capHands() {
    const C = cargoAt(S.frameParts[2]), A = S.ape;
    A.w[0] = A.w[1] = 1;
    for (const i of [0, 1]) A.from[i].copy(localPos(C.s + (i === S.pin.near ? 0.8 : -0.8), C.l - 0.45, C.h - 0.25));
  }
  function capWork(v, at, ctx) {
    const f = S.frameParts[2], FR = LAYOUT.frame, sMid = (FR.a + FR.b) / 2;
    const capH = capBottom() + FR.w / 2, out = smooth(C_STEP, C_END - 0.1, v);
    placeDK(CAP_SPOT[0], CAP_SPOT[1] + (CAP_OUT[1] - CAP_SPOT[1]) * out, 0, out > 0.3 ? -0.7 : 0);
    if (v < C_REACH) {
      const C = cargoAt(f), e = smooth(0, C_REACH, v);
      twoFists(localPos(C.s - 0.7, C.l - 0.06, C.h), localPos(C.s + 0.7, C.l - 0.06, C.h), e);
      bend(0.34 * e, 0, 0, 0.05 * e);
      return;
    }
    takeBeam(f);
    // along the deck toward him to his chest, up in front of his face, over his head, onto the posts
    const F = f.from, lift = clamp((v - C_REACH) / (C_LIFT - C_REACH), 0, 1), test = C_TEST.reduce((m, t0) => m + Math.exp(-Math.pow((v - t0) / 0.07, 2)), 0);
    let s = sMid, l, h;
    const fl = floorH(sMid);
    if (v < C_CHEST) { const k = smooth(C_REACH, C_CHEST, v); s = F.s + (sMid - F.s) * k; l = F.l + (-0.62 - F.l) * k; h = F.h + (fl + 2.0 - F.h) * k; }
    else if (v < C_LIFT) {
      const k = smooth(C_CHEST, C_LIFT, v), P = [[-0.62, 2.0], [-0.62, 3.05], [-1.15, capH - fl + 0.05]];
      l = (1 - k) * (1 - k) * P[0][0] + 2 * k * (1 - k) * P[1][0] + k * k * P[2][0]; h = fl + (1 - k) * (1 - k) * P[0][1] + 2 * k * (1 - k) * P[1][1] + k * k * P[2][1];
    } else { const k = smooth(C_LIFT, C_SLIDE, v); l = -1.15 + (FR.l + 1.15) * k; h = capH + 0.05 * (1 - k); }
    const dir = beamPose(f, s, l, h, 0), c = localPos(s, l, h - 0.16 * smooth(C_CHEST, C_LIFT, v)), A = routeAxes(s, l);
    if (v < C_STEP) {                                      // his fists under it; then two pushes from below: it holds
      const down = 0.14 * smooth(C_SLIDE + 0.05, C_SLIDE + 0.15, v) * (1 - Math.min(1, test));
      c.addScaledVector(A.up, -down);
      twoFists(c.clone().addScaledVector(dir, -0.65), c.clone().addScaledVector(dir, 0.65), 1);
      bend(0.34 * (1 - smooth(C_REACH, C_CHEST, v)) - 0.16 * smooth(C_CHEST, C_LIFT, v), 0, 0, 0.1 * (1 - lift) + (v > C_SLIDE ? 0.6 * down : 0));
    }
    if (at(C_SLIDE)) { roofDust(ctx, sMid, FR.l, 14); ctx.Audio.tone(96, 0.26, "square", 0.14, 50); ctx.Audio.noise(0.1, 0.12); ctx.shake(0.14); }
    for (const t0 of C_TEST) if (at(t0)) { ctx.Audio.tone(118, 0.12, "square", 0.12, 70); ctx.Audio.noise(0.05, 0.08); roofDust(ctx, sMid, FR.l, 5); }
  }
  // -- 5. the stake: Luigi takes the hammer out of his bag and drives a stake against post A's foot,
  // so that it cannot slide. STAKE: its top over the floor before the first blow and after each one
  const STAKE = [0.58, 0.47, 0.37, 0.28];
  function placeStake(top) {
    const K = LAYOUT.stake;
    S.stake.visible = true;
    placeAt(S.stake, K.s, K.l, floorH(K.s) + top - 0.4, K.s + 3, K.l);
  }
  function stakeWork(v, at, ctx) {
    placeDK(CAP_OUT[0], CAP_OUT[1], 0, -0.75);
    dkRestArms();
    if (at(0.05) && ctx.say) ctx.say("brother", "רגע, נחזק את העמוד ביתד!", luigi.g);
    const F = LAYOUT.frame, hits = HITS.filter(t0 => v >= t0).length;
    if (v > STEP_IN * 0.7) placeStake(hits ? STAKE[hits - 1] + (STAKE[hits] - STAKE[hits - 1]) * Math.min(1, (v - HITS[hits - 1]) / 0.05) : STAKE[0]);
    for (const t0 of HITS) if (at(t0)) {
      const p = worldPos(LAYOUT.stake.s, LAYOUT.stake.l, floorH(F.a) + STAKE[hits]);
      ctx.Audio.tone(520, 0.07, "square", 0.1, 260); ctx.Audio.tone(140, 0.12, "square", 0.1, 80); ctx.Audio.noise(0.05, 0.1);
      GameFx.debris(p, 0xb98a55, 3, 2.4, 0.22); ctx.shake(0.05);
    }
    if (at(HITS[2])) roofDust(ctx, F.a + 0.4, F.l, 8);
  }
  function poseBuild(u, at, ctx) {
    const D = LAYOUT.dk, n = S.pin.near, o = S.pin.stuck;
    if (u < WORK[0].start) {                               // up on his fists out of the pile, a look at the roof, and to the cart
      const up = smooth(0.1, U_UP, u), G = WORK[0].grab, way = smooth(U_GO, WORK[0].start, u);
      placeDK(D.s + (G[0] - D.s) * way, D.l + (G[1] - D.l) * way, PINNED * (1 - up), 0);
      if (at(0)) keepFists();
      const e = smooth(0, 0.2, u);
      if (u < U_UP) {
        const down = [over(126.75, -3.1, 0.35), over(128.55, -3.1, 0.35)];
        for (const [i, p] of [[n, down[1]], [o, down[0]]]) fist(i, S.ape.from[i].clone().lerp(p, e));
        bend(0.34 * Math.sin(Math.PI * smooth(0, U_UP, u)), 0, 0.05 * Math.sin(u * 14) * (1 - up), 0);
      } else bend(-0.24 * (1 - smooth(U_GO - 0.1, U_GO + 0.2, u)), 0, 0, 0);          // he leans back and looks up at it
      dkRestArms();
      if (at(0.2)) for (const ds of [-0.5, 0.5]) puff(worldPos(D.s + ds, D.l, floorH(D.s) + 0.2), 10, 1.8, 0xa89a88);
      if (at(U_UP)) { creak(ctx, 127.6, LAYOUT.slab.edge + 0.3, 16); if (ctx.say) ctx.say("ape", "התקרה זזה! צריך לבנות מסגרת מהקורות, מהר!", dk.g); }
      return;
    }
    for (const w of WORK) {
      const end = w.start + W_END - w.from;
      if (u < w.start || u >= end) continue;
      if (at(w.start)) { if (w.from) { frameUpTo(w.part); placeDK(w.grab[0], w.grab[1], 0, 0, true); S.ape.w[0] = S.ape.w[1] = 1; } else keepFists(); }
      postWork(w, u - w.start + w.from, k => at(w.start + k - w.from), ctx);
      return;
    }
    if (u < U_CAP) return;
    if (at(U_CAP)) { frameUpTo(2); placeDK(CAP_SPOT[0], CAP_SPOT[1], 0, 0, true); capHands(); }
    if (u < U_STAKE) { capWork(u - U_CAP, k => at(U_CAP + k), ctx); return; }
    if (at(U_STAKE)) frameUpTo(3);
    stakeWork(u - U_STAKE, k => at(U_STAKE + k), ctx);
  }
  // the first n parts of the frame (post A, post B, the cap) where they end up: at a cut, a check that
  // read past the build
  function frameUpTo(n) {
    const FR = LAYOUT.frame, capH = capBottom() + FR.w / 2;
    WORK.forEach(w => {
      if (w.part >= n) return;
      const f = S.frameParts[w.part], [fs, fl] = w.foot();
      takeBeam(f);
      beamPose(f, fs, fl, floorH(fs) + f.len / 2, Math.PI / 2);
      postSolids[w.part].gone = false;
    });
    if (n > 2) { const c = S.frameParts[2]; takeBeam(c); beamPose(c, (FR.a + FR.b) / 2, FR.l, capH, 0); }
  }
  function frameDone() {
    frameUpTo(3);
    placeStake(STAKE[3]);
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
    puff(at, n === 2 ? 26 : 12, 4, 0x8a8070);
    if (n === 2) { rubbleSolid.gone = true; rubbleRocks.forEach(o => { o.gone = true; }); }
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
  // he turns to them, waves them on, and turns back to the way out
  function dkCall(t, hs, hl) {
    const D = S.dk, k = smooth(0.25, 0.55, t) * (1 - smooth(1.1, 1.35, t));
    placeDK(D.s, 0, 0, yawTo(Math.min(hs, D.s - 3) - D.s, hl * 0.4));
    const a = dk.arms[1]; a.userData.rescuePose = true;
    a.rotation.z = -2.8 + 1.05 * k;
    a.rotation.x = -0.85 * k;
    dk.elbows[1].rotation.x = (1.15 + 0.5 * Math.sin(t * 13)) * k;
    bend(-0.1 * k, 0, -0.06 * k, 0);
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
    const sg = n === 0 ? 1 : n === 1 ? -1 : 0;
    const lateral = 0.85 * sg * Math.sin(Math.PI * phase);
    const lean = 0.24 * thrust * (1 - recover);
    // the whole back goes into the blow: it winds up away from the wall and comes round with the arm
    const back = wind * (1 - thrust), blow = thrust * (1 - recover);
    bend(-0.2 * back + 0.3 * blow, sg * (0.42 * back - 0.4 * blow), 0, 0.1 * back);
    placeDK(LAYOUT.rubble.s0 - 1.65 + lean, lateral, 0.16 * back, Math.PI / 2 + 0.1 * sg * back);
  }
  // the rocks of the phases already over are where they end up (a check that ran ahead)
  function settleRocks(t) {
    const done = t >= R_DIG ? 6 : t >= R_THROW ? 3 : 0;            // one still on its way lands on its own (moveRocks)
    for (let i = 0; i < done; i++) if (S.rocks[i].state !== "rest" && !S.rocks[i].fly) restRock(i);
  }
  function updateRescue(dt, P, ctx, hs, hl) {
    if (!S.rescued) return;
    const t0 = S.rescueT;
    if (S.freedTalk === "on" || S.digTalk === "on") return;   // a talk was queued behind another scene
    S.rescueT += dt; S.dt = dt;
    updateRubble(dt);
    const t = S.rescueT;
    const at = k => t >= k && t0 < k;
    if (t >= R_THROW && S.cart.state !== "arrived") { S.rescueT = R_THROW - 1e-4; moveRocks(dt, ctx); placeRocks(); return; }   // the cart still creeps in
    if (S.digTalk !== "done" || t < R_TALK) { settleRocks(t); moveRocks(dt, ctx); }
    if (t < R_THROW) { poseSlide(t, at, ctx); placeRocks(); dressApe(dt); return; }
    if (t < R_DIG) { poseThrow(t, at, ctx); placeRocks(); dressApe(dt); return; }
    if (S.digTalk !== "done") {                           // his far arm: the hero and the brother help
      S.rescueT = R_DIG;
      if (!S.digTalk) talkDig(ctx);
      return;
    }
    if (t < R_TALK) { poseBuild(t - R_DIG, k => at(R_DIG + k), ctx); placeRocks(); dressApe(dt); return; }
    if (S.freedTalk !== "done") {                         // free at last: the three of them talk
      S.rescueT = R_TALK;
      frameDone(); placeDK(CAP_OUT[0], CAP_OUT[1], 0); dkRestArms();
      if (!S.freedTalk) talkFreed(ctx);
      return;
    }
    if (t < DK_STRIKE_START) {                            // he walks out under the frame, past the cart, to the rubble
      const q = OUT_WAY.at(wayAt(OUT_WAY.length, DK_PACE, DK_ACC, t - R_TALK - 0.2));
      placeDK(q.s, q.l, 0, t - R_TALK < 0.2 + wayTime(OUT_WAY.length, DK_PACE, DK_ACC) - 0.3 ? yawTo(q.ds, q.dl) : Math.PI / 2);
      dkRestArms(); dressApe(dt);
    } else if (t < DK_STRIKE_END || S.dk.state === "holding") {
      // Count crossed contact thresholds even if a frame runs late.
      if (t < DK_STRIKE_END) dkStrikePose(t);
      while (S.dk.hits < 3 && t >= DK_STRIKE_START + (S.dk.hits + DK_CONTACT) * DK_STRIKE_PERIOD) {
        dkRubbleHit(ctx, S.dk.hits++);
      }
      if (t < DK_STRIKE_END) { dressApe(dt); return; }
      if (at(DK_STRIKE_END) && ctx.say) ctx.say("ape", "אוּ־אוּ! אור יום! אחריי!", dk.g);
      if (t < DK_CALL_END) { dkRestArms(); dkCall(t - DK_STRIKE_END, hs, hl); dressApe(dt); return; }
      dkRestArms();
      S.dk.l = 0; S.dk.v = 0;
      S.dk.state = "walk"; S.luigi.state = "leave"; S.luigi.t = 0;
      dkSolid.gone = true;
      if (ctx.backToHero)                                 // back to the hero with a cut, not a swing through the cart
        ctx.backToHero(worldPos(LAYOUT.rubble.s0, 0, floorH(LAYOUT.rubble.s0)));
      ctx.Audio.gate();
      Characters.cheer();
      ctx.toast("דונקי קונג מצטרף למסע!", 2600);
      if (ctx.say) ctx.say("brother", "מהרו, לפני שהנבל הקטן בורח!", luigi.g);
      else ctx.hint("צאו בעקבות דונקי קונג אל אור היום.", 6000);
    }
    const D = S.dk;
    if (D.state === "walk") {                        // he runs out ahead, bears off to the side of the pad, and slows down there
      const end = LAYOUT.pad.s - 2.5, side = s => 3.5 * smooth(146, 160, s);
      const ahead = yawTo(1, (side(D.s + 0.5) - side(D.s)) / 0.5), turned = Math.max(0, Math.cos(ahead - D.yaw));
      const want = turned > 0.5 ? Math.min(5, Math.sqrt(2 * 3 * Math.max(0, end - D.s)) + 0.25) * turned : 0;
      D.v += clamp(want - D.v, -8 * dt, 4.5 * dt);
      const s = Math.min(end, D.s + D.v * dt), l = side(s);
      placeDK(s, l, floorH(s) - terrainH(s, l), ahead);
      dkRestArms(); dressApe(dt);
      if (s >= end) D.state = "waiting";
    } else if (D.state === "waiting") {              // and turns to the hero coming out
      placeDK(D.s, D.l, floorH(D.s) - terrainH(D.s, D.l), yawTo(hs - D.s, hl - D.l));
      dressApe(dt);
      if (S.luigi.state === "leave" && S.luigi.there) S.luigi.state = "exit";
    }
  }
  // the brother while the big ape is set free: he runs in after the cart and watches from beside the
  // hero, out of the shots; the dig talk puts him by the pile; he holds his lantern out over the work
  // on the frame, comes in with the hammer from his bag to drive the stake, and runs out with them
  function luigiInRescue(st, dt, hs, hl) {
    const t = S.rescueT, L = LAYOUT, u = t - R_DIG, v = u - U_STAKE;
    st.runT = (st.runT || 0) + dt;
    let hammer = 0, squat = 0;
    if (S.freedTalk || v >= 0) {
      const by = L.stakeBy, home = L.freed.brother;
      if (!S.freedTalk) {
        const k = smooth(0, STEP_IN, v), leave = smooth(HITS[2] + 0.3, STAKE_END, v);
        const s = by.from[0] + (by.s - by.from[0]) * k;
        placeAt(luigi.g, s, by.from[1] + (by.l - by.from[1]) * k, floorH(s), L.frame.a, L.frame.l);
        hammer = smooth(STEP_IN * 0.3, STEP_IN * 0.7, v) * (1 - leave); squat = smooth(STEP_IN * 0.8, STEP_IN + 0.25, v) * (1 - leave);
      } else {                                            // he steps back a little from each blow at the rubble
        const back = t >= DK_STRIKE_START && t < DK_STRIKE_END ? 0.3 * Math.sin(Math.PI * clamp(((t - DK_STRIKE_START) % DK_STRIKE_PERIOD) / DK_STRIKE_PERIOD, 0, 1)) : 0;
        placeAt(luigi.g, home[0] - back, home[1], floorH(home[0]), S.dk.s, S.dk.l);
      }
    } else {
      const q = RUN_IN.at(wayAt(RUN_IN.length, 5.2, 9, st.runT)), turn = smooth(-0.45, 0.25, st.runT - wayTime(RUN_IN.length, 5.2, 9));
      placeAt(luigi.g, q.s, q.l, floorH(q.s), ...((n, d) => [q.s + q.ds / n * (1 - turn) + (S.dk.s - q.s) / d * turn, q.l + q.dl / n * (1 - turn) + (S.dk.l - q.l) / d * turn])(Math.hypot(q.ds, q.dl) || 1, Math.hypot(S.dk.s - q.s, S.dk.l - q.l) || 1));
    }
    const K = L.stake, blow = hammer > 0.5 ? Characters.hammerDown(v) : 0, hits = HITS.filter(t0 => v >= t0).length;
    // each blow lands on the stake's top where it is then (the middle of the hammer's head is a little over it)
    Characters.takeHammer(luigi.g, hammer > 0.02, blow > 0 ? { to: worldPos(K.s, K.l, floorH(K.s) + STAKE[v < (HITS[hits - 1] || 0) + 0.2 ? hits : Math.min(hits, 3)] + 0.04), w: blow } : null);
    const show = u > 0 && v < 0 && S.digTalk === "done" ? smooth(U_GO, U_GO + 0.4, u) * (1 - smooth(U_STAKE - 0.5, U_STAKE, u)) : 0;
    Characters.gesture(luigi.g, [["show", show], ["hammer", hammer, Math.max(0, v)], ["kneel", squat]]);
  }
  // out to the light with the big ape, to his place by the launch pad
  function luigiLeaves(st, dt) {
    const F = LAYOUT.freed.brother, end = [LAYOUT.pad.s - 2, -3.5];
    if (!st.way || st.t === 0) { st.way = makeWay([F, [126.6, -2.7], [128.3, -2.3], [129.6, -0.8], [133, 0.4], [138, 0.7], [150, 0.4], [158, -2], end]); st.there = false; }
    const T = wayTime(st.way.length, 5, 7), d = wayAt(st.way.length, 5, 7, st.t), q = st.way.at(d);
    placeAt(luigi.g, q.s, q.l, terrainH(q.s, q.l), q.s + q.ds, q.l + q.dl);
    if (st.t >= T) st.there = true;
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
      lines: o.lines.map(L => ({ who: L.who, text: L.text, mood: L.mood, start: L.start, obj: L.voice ? null : () => speakerOf(L.who, ctx) })),
      act(i, t, dt) {
        const L = o.lines[i], k = smooth(0, 0.35, t);
        if (L !== cur) { last = cur || {}; cur = L; }
        Characters.gesture(luigi.g, layer(L.brother, last.brother, k));
        ctx.heroGesture(layer(L.hero, last.hero, k).map(([name, w]) => ({ name, k: w })));
        if (o.act) o.act(i, t, L, dt);
      },
      finish() { clear(); if (o.finish) o.finish(); },
      // every shot a clean cut: a blend from the follow camera behind the hero swung over his head
      frame: o.frame ? (i, t) => { const sh = o.frame(i, t, o.lines[i]); if (sh) sh.cut = true; return sh; } : null
    });
    if (!played) { clear(); if (o.finish) o.finish(); }   // no scenes (?fx=-drama): a hint says the gist
    return played;
  }
  // A close shot of whoever speaks (issue #155, round 4): his head and shoulders, the camera on the
  // side of the one he talks to, a little off the line between them, at his eye level, so he looks
  // past the camera at the other. The side is kept per pair (by the order hero, brother, ape), so
  // a reply cuts to the reverse shot from the same side of the line and the two face each other
  // across the cut. who: "hero", "brother", "ape"; to: one of them or a point (V3).
  const EYE = { hero: 1.3, brother: 1.45, ape: 2.35 }, ORDER = ["hero", "brother", "ape"];
  function eyeOf(ctx, who) {
    const obj = speakerOf(who, ctx);
    const h = who === "ape" && !S.freedTalk ? EYE.ape - PINNED : EYE[who];    // pinned in the pile until the talk after the release
    return headOf(obj, h);
  }
  // the pinned ape: his face turns toward the open chamber, and the giant boulder stands in front
  // of him until the cart comes. Close from above his near shoulder, on the tunnel's side: we look
  // down at him, small under the pile, and see his eyes (probed from eight sides)
  function pinnedShot() {
    const D = LAYOUT.dk, f = floorH(D.s);
    const pos = worldPos(D.s - 1.6, D.l + 1.7, f + 2.45), look = worldPos(D.s, D.l, f + 1.7);
    // the rocks of the pile lie between his head and the camera: test the way only near the camera
    return { pos, look, clearanceLook: pos.clone().lerp(look, 0.15), cut: true };
  }
  function turnTo(obj, worldAt) {                          // turn a character on the spot to face a point
    const up = obj.position.clone().normalize();
    const f = GameShared.projectTangent(group.worldToLocal(worldAt.clone()).sub(obj.position), up);
    if (f.lengthSq() > 1e-4) faceObj(obj, up, f.normalize());
  }
  function closeUp(ctx, who, to, o) {
    o = o || {};
    const at = eyeOf(ctx, who), there = to && to.isVector3 ? to.clone() : eyeOf(ctx, to);
    const up = at.clone().sub(center).normalize();
    const span = GameShared.projectTangent(there.sub(at), up), dir = span.clone().normalize();
    const across = new V3().crossVectors(up, dir);
    const sign = typeof to === "string" && ORDER.indexOf(who) > ORDER.indexOf(to) ? -1 : 1;
    // over the listener's shoulder at most: never past him
    // (wide: the big ape standing is taller than the camera's way allows: it may pass the listener)
    const side = sign * (o.side === undefined ? 0.9 : o.side), dist = Math.min(o.dist || (who === "ape" ? 3.6 : 2.5), typeof to === "string" && !o.wide ? 0.75 * span.length() : 1e9);
    return {
      pos: at.clone().addScaledVector(dir, dist).addScaledVector(across, side).addScaledVector(up, o.up === undefined ? 0.05 : o.up),
      look: at.clone().addScaledVector(up, -0.12).addScaledVector(across, -side * 0.12),
      cut: true                                      // shot, reverse shot: a clean cut, no pan between them
    };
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
        { who: "brother", mood: "surprise", text: "שמעת? בום, בום, בום. ושוב שלוש פעמים.", brother: "show", hero: "brace" },
        { who: "hero", mood: "think", text: "סלע שנופל לא דופק בקצב. מישהו עושה את זה בכוונה.", hero: "talk", brother: "show" },
        { who: "brother", text: "כמו שהבהבתי לך בעששית מתחנת הרוח. ככה קוראים לעזרה.", brother: "talk" },
        { who: "hero", mood: "think", text: "אבל מאיפה? מסביב יש רק ג׳ונגל.", hero: "wide" },
        { who: "brother", mood: "worry", text: "החבטות באות מתוך ההר. אולי זה אחד החברים שלנו? ג׳וניור העיף את כולנו לכוכבים אחרים.", brother: "point", hero: "talk" },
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
        { who: "hero", mood: "worry", text: "קיר סלע. הדרך להר חסומה.", hero: "wide" },
        { who: "brother", text: "תקשיב… החבטות באות בדיוק מאחוריו.", brother: "point" },
        { who: "hero", mood: "think", text: "אולי נעקוף אותו?", hero: "talk", brother: "point" },
        { who: "brother", text: "הצדדים תלולים מדי, ניסיתי. הדרך היחידה להר עוברת דרך הקיר.", brother: "talk" },
        glove ? { who: "brother", text: "בשביל זה מצאנו את הכפפה! החזק את האגרוף עד שהוא זוהר, ואז שחרר. שכבה אחרי שכבה.", brother: "show", hero: "fist" }
              : { who: "brother", text: "ראיתי בדרך כפפה זוהרת על המזבח. אולי היא חזקה מספיק.", brother: "point" },
        glove ? { who: "hero", mood: "focus", text: "שלוש שכבות, שלושה אגרופים. מתחילים.", hero: "fist" }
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
      start() {
        // he steps out beside the cart, so nothing stands between him and the brother at the switch
        const J = LAYOUT.junctionTalk, at = worldPos(J.s, J.l, LAYOUT.floorTop + 0.05);
        if (ctx.teleport) ctx.teleport(at, luigi.g.getWorldPosition(new V3()).sub(at));
        if (ctx.facePlayer) ctx.facePlayer(luigi.g.getWorldPosition(new V3()));
        turnTo(luigi.g, ctx.hero.getWorldPosition(new V3()));
      },
      lines: [
        { who: "brother", text: "המסילה מתפצלת. והחבטות פה חזקות יותר מאי פעם.", brother: "point" },
        { who: "hero", text: "הלו! מי שם?", hero: "wave" },
        { who: "ape", voice: true, mood: "surprise", text: "אוּ־אוּ! אני פה, בסוף המנהרה הישרה!", hero: "brace", brother: "show" },
        { who: "brother", text: "זה דונקי קונג! מכוכב הבית!", brother: "up", hero: "wide" },
        { who: "ape", voice: true, mood: "worry", text: "התקרה קרסה, ואני לכוד מתחת לסלעים עד החזה! וסלע ענק נשען עליי מהצד.", brother: "show" },
        { who: "hero", text: "אז תשבור אותם!", hero: "fist" },
        { who: "ape", voice: true, mood: "worry", text: "הידיים שלי תקועות! רק כף יד אחת זזה. אני דופק עם אבן כדי שתשמעו אותי. אל תכו בסלעים, התקרה עלולה לקרוס!", hero: "brace" },
        { who: "brother", text: "אז צריך דחיפה חזקה מלמטה. הקרונית! היא כבדה ומלאה קורות. אבל גוש בזלת תוקע לה את הגלגלים.", brother: "point" },
        { who: "hero", mood: "focus", text: "את הגוש אני שובר. ואתה תכוון את המסילה ישר אליו.", hero: "fist" },
        { who: "brother", text: "ישר אל החבטות. בוא אליי לידית, ואראה לך איך מכוונים.", brother: "show", hero: "up" }
      ],
      frame(i, t, L) {
        // each line close on whoever speaks; the voice from the tunnel cuts to him in the pile,
        // looking up the straight track toward the junction where the call came from
        if (L.who === "ape") return pinnedShot();
        return closeUp(ctx, L.who, L.who === "hero" ? "brother" : "hero", { side: -1.1, dist: 2.6, up: 0.2 });
      }
    }) || say(ctx, "דונקי קונג עונה מסוף המנהרה הישרה: הוא לכוד מתחת לסלעים שקרסו, וסלע ענק נשען עליו.\nשברו את הגוש שתוקע את עגלת הקורות, ולואיג׳י יכוון את המסילה אליו.", 10000);
  }
  // the first time at the lever: what the arrow means (issue #155); then he throws the switch
  function talkSwitch(ctx) {
    S.talked.switch = true;
    const ft = LAYOUT.floorTop;
    talk(ctx, "mine-switch-talk", {
      score: "tension", heading: "הידית והחץ", text: "לאן תיסע העגלה?", color: "warm",
      start() { if (ctx.facePlayer) ctx.facePlayer(luigi.g.getWorldPosition(new V3())); },
      lines: [
        { who: "brother", text: "רואה את החץ הצהוב? הוא מראה לאן הקרונית תיסע.", brother: "point", hero: "talk" },
        { who: "brother", text: "עכשיו הוא פונה ימינה, אל המנהרה עם האיקס האדום. שם המסילה נגמרת בקיר.", brother: "point" },
        { who: "hero", text: "והחבטות באות מהמנהרה הישרה.", hero: "point", brother: "show" },
        { who: "brother", text: "אז אני מושך את הידית והמסילה זזה. תסתכל על החץ!", brother: "show", hero: "up" }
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
  // the big ape's own gestures while he talks: his fists (fist) and his back (bend); the arm that
  // is not in it hangs at his side
  function apeTalkPose(kind, t) {
    const D = S.dk, f = S.pin.near, A = routeAxes(D.s, D.l), c = Math.cos(D.yaw), z = Math.sin(D.yaw);
    // ahead of him, to his +x side, over the floor
    const by = (ahead, side, h) => localPos(D.s, D.l, floorH(D.s) + h).addScaledVector(A.across, ahead * c - side * z).addScaledVector(A.along, ahead * z + side * c);
    if (kind === "point") {                              // toward the rubble and the daylight past it, his head still to them
      const to = localPos(LAYOUT.rubble.s0, 0, floorH(LAYOUT.rubble.s0) + 2.2).sub(by(0, 0.85, 1.9)).normalize();
      fist(f, by(0, 0.85, 1.9).addScaledVector(to, 1.42)); bend(0, 0.35, 0, 0);
      return;
    }
    if (kind === "roof") {                               // up at the frame over his head
      const top = localPos((LAYOUT.frame.a + LAYOUT.frame.b) / 2, LAYOUT.frame.l, capBottom()).sub(by(0, 0.85, 1.9)).normalize();
      fist(f, by(0, 0.85, 1.9).addScaledVector(top, 1.3 + 0.06 * Math.sin(t * 7))); bend(-0.12, 0, 0, 0);
      return;
    }
    if (kind === "chest") {                              // both fists on his chest, in turn
      const p = k => Math.max(0, Math.sin(t * 9 + k * Math.PI));
      fist(0, by(0.62 + 0.4 * p(0), -0.3 - 0.2 * p(0), 1.55)); fist(1, by(0.62 + 0.4 * p(1), 0.3 + 0.2 * p(1), 1.55)); bend(-0.14, 0, 0, 0);
      return;
    }
    if (kind === "still") { bend(0.05, 0, 0.03 * Math.sin(t * 1.6), 0); return; }
    fist(f, by(0.85 + 0.12 * Math.sin(t * 3.4), 1.05, 1.25 + 0.24 * Math.sin(t * 5.2)));                              // he talks with one hand, below his chin
    bend(0.03 * Math.sin(t * 2.6), 0.06 * Math.sin(t * 1.9), 0, 0);
  }
  function talkFreed(ctx) {
    S.freedTalk = "on"; ctx0 = ctx;
    const F = LAYOUT.freed, yaw = yawTo(F.hero[0] - CAP_OUT[0], F.hero[1] - CAP_OUT[1]);
    talk(ctx, "mine-freed", {
      score: "home", heading: "דונקי קונג חופשי", text: "מסגרת מהקורות מחזיקה את התקרה", color: "gold",
      start() {
        Characters.cheer();
        // the three of them before the frame, close enough to talk (a cut)
        if (ctx.teleport) ctx.teleport(worldPos(F.hero[0], F.hero[1], floorH(F.hero[0]) + 0.05), worldPos(CAP_OUT[0], CAP_OUT[1], 0).sub(worldPos(F.hero[0], F.hero[1], 0)));
        Characters.takeHammer(luigi.g, false);
        placeAt(luigi.g, F.brother[0], F.brother[1], floorH(F.brother[0]), CAP_OUT[0], CAP_OUT[1]);
        placeDK(CAP_OUT[0], CAP_OUT[1], 0, yaw, true); keepFists();
      },
      lines: [
        { who: "ape", text: "אוּ־אוּ… אני על הרגליים! והמסגרת מחזיקה את מה שנשאר מהתקרה.", ape: "roof", hero: "up", brother: "up" },
        { who: "hero", text: "שמענו כל דפיקה של האבן שלך, כל הדרך מהג׳ונגל.", ape: "still", hero: "talk" },
        { who: "brother", text: "ניחשתי שמי שדופק שלוש פעמים קורא לעזרה. לא ניחשתי שזה אתה, ענק!", ape: "still", brother: "talk" },
        { who: "ape", mood: "anger", text: "הנבל הקטן עם המכחול צייר סדק בתקרה, והיא קרסה עליי. אחר כך הוא סתם את היציאה באבנים.", ape: "talk", hero: "brace" },
        { who: "hero", mood: "focus", text: "ראית לאן הוא הלך?", ape: "still", hero: "talk" },
        { who: "ape", text: "למשטח השיגור, למעלה באור. עברו מתחת למסגרת והתרחקו, אני מפרק את האבנים!", ape: "point", hero: "fist", brother: "up" }
      ],
      act(i, t, L, dt) { S.dt = dt || 0; S.freedLine = i; apeTalkPose(L.ape || "talk", t); dressApe(dt); },
      frame(i, t, L) { return freedShot(i, t, L); },
      finish() { S.freedTalk = "done"; }
    }) || say(ctx, "דונקי קונג חופשי, והמסגרת מחזיקה את התקרה. הנבל הצעיר סתם את היציאה בסלעים וברח למשטח השיגור.");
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
    // the pile and the boulder on him: a punch would bring the rest of the roof down (issue #155)
    if (!S.rescued) {
      const b = S.boulder, D = LAYOUT.dk;
      const near = [localPos(D.s, D.l, floorH(D.s) + 1.2), localPos(b.s, b.l, floorH(b.s) + 1.6), localPos(D.s + 0.6, D.l + 0.9, floorH(D.s) + 1.0)]
        .some(q => q.distanceTo(origin) < 3.0);
      if (near) {
        hit++; S.beamWarns++; S.beamWarnT = 1.2;
        ctx.Audio.boom(); ctx.shake(0.45);
        roofDust(ctx, D.s, LAYOUT.slab.edge + 0.4, 18);
        ctx.toast("זהירות! התקרה רועדת.", 1800);
        if (ctx.say) ctx.say("ape", "לא במכות! הכול ייפול!", dk.g);
        ctx.hint("הערמה מחזיקה את מה שנשאר מהתקרה. אגרוף יפיל אותה.\nשלחו לו את עגלת הקורות מהצומת: היא תדחוף את הסלע הגדול.", 7000);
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
  // The junction (issue #154): the player works out the tunnel; Luigi, at the switch, helps only
  // when he is stuck there or after the cart crashes (js/companion-hints.js)
  const atLuigi = () => luigi && luigi.g;
  const junctionHelp = CompanionHints.ladder("junction", {
    steps: [
      { who: "brother", obj: atLuigi, text: () => S.switchStraight
          ? "המסילה כבר ישרה אל החבטות. אבל משהו עוד מחזיק את הקרונית, נכון?"
          : "שמעת? החבטות באות מקדימה. ולאן המסילה פונה עכשיו?" },
      { who: "brother", obj: atLuigi, text: () => S.switchStraight
          ? "גוש הבזלת הסדוק מחזיק את הקרונית. אתה יודע מה שובר סלע סדוק?"
          : "אני ליד הידית של המסילה. בוא אליי ונכוון אותה ישר אל החבטות!" },
      { hint: "גשו ללואיג׳י כדי לכוון את המסילה ישר.\nאחר כך שברו את גוש הבזלת באגרוף עוצמה כדי לשחרר את העגלה." }
    ],
    praise: { who: "brother", obj: atLuigi, text: "הצלחנו! הקרונית הגיעה לדונקי קונג!" }
  });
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
    h("dk", s > 124 && !S.rescued && S.cart.state !== "rolling", "דונקי קונג לכוד מתחת לסלעים שקרסו, וסלע ענק נשען עליו. אל תכו בערמה: מה שנשאר מהתקרה ייפול.\nשלחו לו את עגלת הקורות מהצומת.", 8000);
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
    ctx0 = ctx;
    const P = ctx.P;
    S.t += dt; floraTime.value = S.t;
    const c = view(coordsAt(P.pos)), hh = heightAt(P.pos);
    updateNight();
    // the brother's lantern lights the chamber while they set the big ape free (js/day-cycle.js)
    S.lamps += ((S.cart.state === "rolling" && S.switchStraight || S.rescued) && S.dk.state === "holding" ? 1 : -1) * dt / 1.2;
    S.lamps = clamp(S.lamps, 0, 1);
    updateThuds(dt, ctx, c.s, c.l);
    if (!S.rescued) updateLuigi(dt, P, ctx, c.s, c.l);
    updatePickups(dt, P, ctx, c.s, c.l, hh);
    updateBeetle(dt, P, ctx, c.s, c.l, hh);
    updateMonkeys(dt, P, ctx, c.s, c.l, hh);
    updateSwitch(dt, P, ctx, c.s, c.l, hh);
    updateCart(dt, P, ctx, c.s, c.l, hh);
    updateBoulder(dt, ctx);
    updatePinned(dt);
    updateRescue(dt, P, ctx, c.s, c.l);
    if (S.rescued) updateLuigi(dt, P, ctx, c.s, c.l);      // after the rescue's clock, so a cut finds him in his place
    updateJr(dt, P, ctx, c.s, c.l);
    if (S.beamWarnT > 0) {                       // what is left of the roof trembles after a punch at the pile
      S.beamWarnT -= dt;
      const sl = LAYOUT.slab;
      if (S.slabMesh) put(S.slabMesh, (sl.s0 + sl.split) / 2, 0, sl.bottom - Math.max(0, S.beamWarnT) * 0.25 * Math.abs(Math.sin(S.t * 40)));
    }
    updateHints(P, ctx, c.s, c.l);
    junctionHelp.update(dt, ctx, c.s > 101 && c.s < 126 && hh > LAYOUT.floorTop - 2, S.cart.state === "arrived" || S.rescued);
    checkpointUpdate(P, ctx, c.s, c.l, hh);
  }

  const view = Roam.view(LAYOUT.edgeL);
  // slide down steep flanks, keep inside the walkable belt, and under the chamber roof
  function constrain(P, curH) {
    const c = coordsAt(P.pos);
    if (P.grounded) {
      const sl = slopeAt(c.s, c.l);
      const onSolid = solids.some(o => !o.gone && inFoot(o, c.s, c.l) && Math.abs(o.top - curH) < 0.3);
      if (sl.mag > 1.25 && !onSolid && curH > floorH(c.s) + 0.8) {
        const k = 7 * (1 / 60) / sl.mag;
        const s2 = c.s - sl.gs * k, l2 = c.l - sl.gl * k;
        P.pos.copy(worldPos(s2, l2, Math.max(curH - 0.12, land.height(dirAt(s2, l2, _u), s2, l2))));
        P.grounded = false;
      }
    }
    Roam.fence(P, c, LAYOUT.edgeL, curH, worldPos, B);
    const roof = roofAt(c.s, c.l);
    if (roof !== null && curH < roof && curH > roof - 1.75) {
      P.pos.copy(worldPos(c.s, c.l, roof - 1.75));
      const up = P.pos.clone().sub(center).normalize(), vu = P.vel.dot(up);
      if (vu > 0) P.vel.addScaledVector(up, -vu);
    }
  }

  // ---- camera support ----
  function cameraFloor(pos) {
    const u = _c.copy(pos).sub(center);
    const h = u.length() - R; u.normalize();
    const c = coordsOf(u);
    let f = land.height(u, c.s, c.l);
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
      return rescueShot(S.rescueT);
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
    closeUp: (who, to, o) => closeUp(ctx0, who, to, o), swShot: SW_SHOT, grip: GRIP, get luigiG() { return luigi && luigi.g; },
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
      const b = S.boulder, D = LAYOUT.dk, r = LAYOUT.boulder.r, FR = LAYOUT.frame;
      return { state: b.state, s: +b.s.toFixed(2), l: +b.l.toFixed(2),
        dk: +(Math.hypot(b.s - D.s, b.l - D.l) - r).toFixed(2),             // from his middle to its surface
        track: +(b.l + r).toFixed(2),                                          // how far it reaches over the track (l > -1: in the cart's way)
        frame: +Math.min(...[FR.a, FR.b].map(s => Math.hypot(b.s - s, b.l - FR.l) - r)).toFixed(2),
        wall: +(terrainH(b.s, b.l - r - 0.3) - floorH(b.s)).toFixed(2),        // the ground just past its far side: high means a wall
        solid: [+boulderSolid.cs.toFixed(2), +boulderSolid.cl.toFixed(2)] };
    },
    // the pile (issue #155): each rock, where it is and how high over the floor its bottom is
    get pile() {
      return S.rocks.slice(0, PILE.length).map((k, i) => ({ kind: PILE[i].kind, state: k.state, s: +k.s.toFixed(2), l: +k.l.toFixed(2), r: PILE[i].r,
        bottom: +(k.h - PILE[i].r * 0.8 - floorH(k.s)).toFixed(2), to: PILE[i].to }));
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
    times: { free: R_FREE, throw: R_THROW, dig: R_DIG, build: R_DIG + WORK[0].start, cap: R_DIG + U_CAP, stake: R_DIG + U_STAKE, talk: R_TALK, strike: DK_STRIKE_START, strikePeriod: DK_STRIKE_PERIOD },
    get talked() { return Object.assign({ freed: S.freedTalk === "done" }, S.talked); },
    get beams() {
      // the frame: each beam's two ends as heights over the floor below them and under the roof over them
      const ends = (m, len) => {
        m.updateMatrixWorld(true);
        const dir = new V3(0, 1, 0).applyQuaternion(m.quaternion);
        return [-1, 1].map(k => {
          const p = m.position.clone().addScaledVector(dir, k * len / 2), c = coordsOf(p.clone().normalize()), h = p.length() - R;
          return { s: +c.s.toFixed(2), l: +c.l.toFixed(2), overFloor: +(h - floorH(c.s)).toFixed(2), underCap: +(capBottom() - h).toFixed(2) };
        });
      };
      const [a, b, cap] = S.frameParts, FR = LAYOUT.frame;
      const capMid = cap.m.position.length() - R;
      return { a: a.m.visible ? ends(a.m, a.len) : null, b: b.m.visible ? ends(b.m, b.len) : null,
        cap: cap.m.visible ? { ends: ends(cap.m, cap.len), underRoof: +(roofAt((FR.a + FR.b) / 2, FR.l) - (capMid + FR.w / 2)).toFixed(2) } : null,
        cargo: S.cargo.map(m => m.visible), posts: postSolids.map(o => !o.gone),
        // under the frame the way is open, beside the cart that stands before it; the posts themselves are in the way
        passage: [[[128.4, FR.l], [129.45, -0.9]].some(([s, l]) => query(worldPos(s, l, floorH(s) + 0.05), floorH(s) + 0.05).blocked),
          query(worldPos(FR.a, FR.l, floorH(FR.a) + 0.05), floorH(FR.a) + 0.05).blocked,
          query(worldPos(FR.b, FR.l, floorH(FR.b) + 0.05), floorH(FR.b) + 0.05).blocked] };
    },
    get luigiState() { return S.luigi.state; },
    heard: false,
    setSwitch(v) { S.switchStraight = !!v; },
    luigiReady() { S.luigi.state = "switch"; }, get brother() { return S.luigi; },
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
    cells: { edge: 28, near: 18 },              // the jungle is dense: smaller areas, and detailed trees only close by
    configure, landH: dir => { const c = coordsOf(dir); return land.height(dir, c.s, c.l); }, shapeGround, smoothGround, wantsSmooth, exitDir, build, biome: () => bio, attach, reset, update, query, surfaceAt, acoustics, drift, constrain,
    punchHit, aim, scripted() {}, objective, hudText, makeVillain, debug, colliders, cameraHint, cameraFloor, cameraShot, cameraFocus, dayAxis,
    // who stands in the hero's way (js/folk.js); the big ape has his own solid while he is pinned
    crew, lamps: () => S.lamps || 0,
    edge: LAYOUT.edgeL,                                    // from here on he roams, off the route (js/roam.js)
    folk: () => luigi ? [[luigi.g, 0.36, 1.9, 0.4]].concat(S.rescued && S.dk.state !== "holding" ? [[dk.g, 0.85, 2.3, 0.4]] : []) : null,
    respawn: (P, hooks, restoreHealth) => respawn(P, hooks, restoreHealth),
    isLocked: () => false,
    get layout() { return LAYOUT; }
  };
})();
