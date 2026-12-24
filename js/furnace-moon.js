"use strict";

/* ============================================================
   Furnace Moon - star 4, the last one (issue #21). Story: game-design/four-planets.md.
   The smallest star. From the rim of the landing crater the whole of it shows:
   a lava lake, two tall erupting volcanoes on its walls, a low cone and the villain's citadel. Both fights happen
   on two sides of the same crater.
   Route (arc length `s` from the landing, `l` positive to the right):
     s   0        landing on the crater rim; the friends land with the hero
     s   4..17    down the rim; the young villain rolls paint balls down the side slope
     s  18..42    the lava lake and three basalt bridges he painted; only the real one
                  is reflected in the lava
     s  44..56    the far shore: coins, and the shrine that sells the deflect punch (8 coins)
     s  58..80    fight 1: he swings his brush and rolls a paint ball down the slope;
                  a punch sends it back, the paint covers his eyes, punch him (3 times)
     s  81        a paint wall, gone once he flees
     s  86..124   fight 2: the villain breaks the rim and locks the friends in basalt cages.
                  Stand by a cage and dodge his charge so he cracks it; a power punch frees
                  the friend. Each friend helps: the brother lights the shaded crater, the
                  mushroom friend finds the fire mushroom, the dinosaur pulls it over the lava,
                  the big ape lifts slabs with coins (9 coins: the dash). Last round: eat the
                  fire mushroom, cross the ring of fire, jump the shockwave and dash into him
     s 130        the crater edge: the young villain hangs there; reach out to him
   Characters are GLB/glTF models (js/models.js) with stand-ins.
   ============================================================ */
const FurnaceMoon = (() => {
  const V3 = THREE.Vector3;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const band = (s, a, b, w) => smooth(a, a + w, s) * (1 - smooth(b - w, b, s));

  const LAYOUT = {
    lake: { s0: 18, s1: 42 },
    bridges: [{ l: -9 }, { l: 0 }, { l: 9 }], realBridge: 0, bridgeHalf: 1.5,
    slope: { s0: 4, s1: 17, jr: { s: 11, l: -17 }, from: -14, to: 15 },
    shoreCoins: [[45, -4], [46.5, 3], [48, -1], [49.5, 5], [51, -5], [52, 1.5], [53.5, -2.5], [54.5, 4]],
    shrine: { s: 56, l: 7, cost: 8 },
    pillar: { s: 77, l: 0, r: 1.8, top: 9 },
    jrLand: { s: 72.5, l: 0 },
    wall: { s: 81 },
    arena: { s: 103, l: 0 },
    cages: [{ s: 95, l: -9, who: "luigi" }, { s: 95, l: 9, who: "dk" }, { s: 111, l: -9, who: "toad" }, { s: 111, l: 9, who: "yoshi" }],
    channel: { s0: 108, s1: 124, l0: -15.5, l1: -12.5 },
    shade: { s: 116, l: -19.5, r: 4.5 },
    shrooms: [{ s: 113.5, l: -19 }, { s: 116, l: -20.5 }, { s: 118.5, l: -19 }], fireShroom: 1,
    bank: { s: 116, l: -10.5 },
    slabs: [{ s: 90, l: 15 }, { s: 103, l: 17 }, { s: 116, l: 15 }], dashCost: 9,
    fireRing: 6.5,
    edge: { s: 130.3, l: 0 }, chasm: { s0: 131, s1: 139 },
    citadel: { s: 147, l: 0 },
    edgeL: 28, voidBelow: -2.5, fallRespawn: -1.4,
    checkpoints: [
      { name: "landing", s: 0, l: 0 }, { name: "shore", s: 44, l: 0 }, { name: "arena", s: 59, l: 0 },
      { name: "crater", s: 86, l: 0 }
    ]
  };

  // ---- sphere frame (same as the other levels) ----
  let detail = 36;
  let R = 100, center = new V3(), N = new V3(0, 1, 0), T = new V3(0, 0, 1), B = new V3(1, 0, 0);
  function configure(def) {
    R = def.radius; center = def.center.clone(); detail = def.detail;
    N = def.spawnDir.clone().normalize();
    T = GameShared.projectTangent(new V3(0, 0, 1), N);
    B = new V3().crossVectors(T, N).normalize();
  }
  function dirAt(s, l, out) {
    const a = s / R, c = l / R, ca = Math.cos(c);
    return (out || new V3()).set(0, 0, 0).addScaledVector(N, Math.cos(a) * ca).addScaledVector(T, Math.sin(a) * ca).addScaledVector(B, Math.sin(c));
  }
  function coordsOf(dir) { return { s: Math.atan2(dir.dot(T), dir.dot(N)) * R, l: Math.asin(clamp(dir.dot(B), -1, 1)) * R }; }
  function localPos(s, l, h) { return dirAt(s, l).multiplyScalar(R + (h || 0)); }
  function worldPos(s, l, h) { return localPos(s, l, h).add(center); }
  function frameAt(dir) { const f = GameShared.projectTangent(T, dir); const r = new V3().crossVectors(f, dir).normalize(); return { r, u: dir, f }; }
  function put(obj, s, l, h) {
    const dir = dirAt(s, l), fr = frameAt(dir);
    obj.position.copy(dir).multiplyScalar(R + (h || 0));
    obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(fr.r, fr.u, fr.f.clone().negate()));
    return obj;
  }
  const _c = new V3();
  function coordsAt(pos) { return coordsOf(_c.copy(pos).sub(center).normalize()); }
  function heightAt(pos) { return pos.distanceTo(center) - R; }
  function faceObj(obj, up, f) { const r = new V3().crossVectors(up, f).normalize(); obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(r, up, f)); }
  function placeAt(obj, s, l, h, faceS, faceL) {
    const p = localPos(s, l, h), up = p.clone().normalize();
    obj.position.copy(p);
    let to = GameShared.projectTangent(localPos(faceS, faceL, h).sub(p), up);
    if (to.lengthSq() < 1e-6) to = GameShared.projectTangent(T, up);
    faceObj(obj, up, to.normalize());
  }
  const dist = (s0, l0, s1, l1) => Math.hypot(s1 - s0, l1 - l0);
  const away = (s, l, fs, fl) => GameShared.projectTangent(localPos(s, l, 0).sub(localPos(fs, fl, 0)), dirAt(s, l));

  // ---- terrain ----
  function lavaDepth(s, l) {
    const L = LAYOUT;
    let d = 6 * band(s, L.lake.s0, L.lake.s1, 1.2);
    const ch = L.channel;
    if (s > ch.s0 - 2 && s < ch.s1 + 2) d = Math.max(d, 6 * band(s, ch.s0, ch.s1, 1.5) * band(l, ch.l0, ch.l1, 0.8));
    d = Math.max(d, 14 * band(s, L.chasm.s0, L.chasm.s1, 0.8));
    if (FX.roam && d > 0) d *= 1 - smooth(LAVA_END, LAVA_END + 6, Math.abs(l));
    return d;
  }
  // The lava lake cuts through the crater walls and goes on round the moon, so walking round it is
  // no shorter than the bridges (issue #175); only the foot of the east volcano stands in it.
  function moat(s, al, l) {
    if (!FX.roam || al < 29) return 0;
    let k = band(s, LAYOUT.lake.s0 - 1, LAYOUT.lake.s1 + 1, 1.2) * smooth(29, 36, al);
    if (k > 0 && FX.volcano) for (const V of VOLCANOES) k *= smooth(0.8, 0.95, polarOf(V, s, l).rho / V.r);
    return k;
  }
  function terrainH(s, l) {
    const al = Math.abs(l);
    const flat = 1 - band(s, 54, 128, 2) * (1 - smooth(20, 26, al));                  // the arenas are level
    let h = flat * (0.25 * Math.sin(s * 0.21 + l * 0.13) + 0.2 * Math.sin(l * 0.37 - s * 0.09));
    h += 3 * (1 - smooth(4, 15, s));                                                    // the landing rim
    h += 5 * smooth(6, 17, -l) * band(s, 2, 18, 3);                                     // the side slope the paint balls roll down
    h += 3 * smooth(62, 74, s) * (1 - smooth(78, 86, s));                               // fight 1: the slope below the pillar
    h += 8 * smooth(24, 34, al) * (1 - moat(s, al, l));                                 // the crater walls
    h -= 1.2 * (1 - smooth(2, 4.5, dist(s, l, LAYOUT.shade.s, LAYOUT.shade.l)));        // the shaded crater
    h += 2 * smooth(138, 141, s);                                                       // the citadel's plateau
    return h - lavaDepth(s, l);
  }

  // ---- solids ----
  const solids = [];
  function addSolid(o) { solids.push(o); return o; }
  const L0 = LAYOUT;
  const bridgeSolids = L0.bridges.map(b => addSolid({ s0: L0.lake.s0 - 1, s1: L0.lake.s1 + 1, l0: b.l - L0.bridgeHalf, l1: b.l + L0.bridgeHalf, bottom: -7, top: 0.35 }));
  const pillarSolid = addSolid({ cs: L0.pillar.s, cl: L0.pillar.l, r: L0.pillar.r, bottom: -1, top: L0.pillar.top });
  // The paint wall. It ran 30 units to each side; now that the hero can walk round it, it runs on to
  // the poles and over the volcano, in full view (issue #175).
  const WALL_L = FX.roam ? 150 : 28;
  const wallSolid = addSolid({ s0: L0.wall.s - 0.5, s1: L0.wall.s + 0.5, l0: FX.roam ? -160 : -30, l1: FX.roam ? 160 : 30, bottom: -1, top: FX.roam ? 200 : 14 });
  const cageSolids = L0.cages.map(c => addSolid({ cs: c.s, cl: c.l, r: 1.5, bottom: -1, top: 3.4 }));
  const slabSolids = L0.slabs.map(sl => addSolid({ s0: sl.s - 1.5, s1: sl.s + 1.5, l0: sl.l - 1.5, l1: sl.l + 1.5, bottom: -1, top: 0.55 }));
  const shrineSolid = addSolid({ cs: L0.shrine.s, cl: L0.shrine.l, r: 0.9, bottom: -1, top: 1.2 });

  // the scattered basalt rocks near the walkable belt: low solids in buckets along s (filled in buildRocks)
  const rockGrid = new Map(), ROCK_CELL = 4;
  function addRock(s, l, r, top) {
    const key = Math.floor(s / ROCK_CELL);
    if (!rockGrid.has(key)) rockGrid.set(key, []);
    rockGrid.get(key).push({ cs: s, cl: l, r, top, bottom: -1 });
  }
  function rocksNear(s, fn) {
    const key = Math.floor(s / ROCK_CELL);
    for (let d = -1; d <= 1; d++) { const b = rockGrid.get(key + d); if (b) for (const o of b) fn(o); }
  }

  const STEP = 0.65;
  function inFoot(o, s, l) {
    if (o.r !== undefined) return Math.hypot(s - o.cs, l - o.cl) < o.r;
    return s >= o.s0 && s <= o.s1 && l >= o.l0 && l <= o.l1;
  }
  const _u = new V3();
  // Off the fine ground the hero stands on what he sees, the slopes of the volcanoes too
  // (issue #175, js/roam.js).
  const land = Roam.land({ get R() { return R; }, get detail() { return detail; }, bio: null, exact: terrainH, fine: fineH });
  function fineH(s, l) {
    if (s > STRIP.s0 && s < STRIP.s1 && Math.abs(l) < STRIP.maxL) return terrainH(s, l);
    for (const d of DITCH) if (d.covers(s, l)) return d.height(s, l, terrainH);
    return null;
  }
  function walkH(u, s, l) {
    let h = land.height(u, s, l);
    if (FX.roam && FX.volcano && Math.abs(l) > 30) for (const V of VOLCANOES) {
      const p = polarOf(V, s, l);
      if (p.rho < V.r) h = Math.max(h, coneH(V, p.rho, p.th));
    }
    return h;
  }
  function query(pos, curH) {
    _u.copy(pos).sub(center).normalize();
    const c = coordsOf(_u);
    let ground = walkH(_u, c.s, c.l), blocked = !!(FX.roam && planet && Math.abs(c.l) > LAYOUT.edgeL && planet.cells.trunkAt(_u, curH));
    let isVoid = ground < LAYOUT.voidBelow;
    if (ground > curH + STEP) blocked = true;
    for (const o of solids) {
      if (o.gone || !inFoot(o, c.s, c.l)) continue;
      if (o.top <= curH + STEP) { if (isVoid || o.top > ground) { ground = o.top; isVoid = false; } }
      else if (o.bottom < curH + 1.6) blocked = true;
    }
    rocksNear(c.s, (o) => {
      if (!inFoot(o, c.s, c.l)) return;
      if (o.top <= curH + STEP) { if (o.top > ground) ground = o.top; }
      else blocked = true;
    });
    return { radius: isVoid ? -Infinity : R + ground, blocked, s: c.s, l: c.l, void: isVoid };
  }
  // the surface under a spot, solids included (for "is he on the ground" checks of waves and balls)
  function floorAt(s, l, h) {
    let f = terrainH(s, l);
    for (const o of solids) if (!o.gone && o.top <= h + 0.3 && o.top > f && inFoot(o, s, l)) f = o.top;
    rocksNear(s, (o) => { if (o.top <= h + 0.3 && o.top > f && inFoot(o, s, l)) f = o.top; });
    return f;
  }
  function drift() { return new V3(); }

  // ---- ground mesh ----
  const STRIP = { s0: -24, s1: 165, maxL: 46, hideS0: -20, hideS1: 161, hideL: 42, ds: 0.6, rows: 105 };
  // The lava lake and the chasm run on far to both sides of the strip, each as a ditch of fine
  // ground of its own (issue #175).
  const LAVA_END = 108;                        // from here to 6 further the lava ends in a bank
  const DITCH = FX.roam ? [LAYOUT.lake, LAYOUT.chasm].map(p => Roam.ditch({ s0: p.s0, s1: p.s1, R, l0: STRIP.maxL - 2, hideFrom: STRIP.hideL - 1, maxL: LAVA_END + 15, pad: 4.4, ds: 0.8, rows: 30 })) : [];
  const inHide = (c) => (c.s > STRIP.hideS0 && c.s < STRIP.hideS1 && Math.abs(c.l) < STRIP.hideL) || DITCH.some(d => d.hides(c.s, c.l));
  function shapeGround(geo) {
    const pos = geo.attributes.position, v = new V3();
    for (let i = 0; i < pos.count; i++) {
      v.set(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
      const c = coordsOf(v);
      v.multiplyScalar(R + (inHide(c) ? -30 : terrainH(c.s, c.l)));
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    pos.needsUpdate = true;
    land.shaped(geo);
  }
  function smoothGround(geo, tint) {
    const pos = geo.attributes.position, col = geo.attributes.color, v = new V3(), c = new THREE.Color();
    const nrm = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { v.set(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize(); v.toArray(nrm, i * 3); tint(v, c); col.setXYZ(i, c.r, c.g, c.b); }
    geo.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
    col.needsUpdate = true;
  }
  function wantsSmooth() { return true; }
  function exitDir() { return dirAt(LAYOUT.edge.s - 4, 0); }   // not used: the last star has no gate

  // ============================================================
  // build
  // ============================================================
  const S = {};
  let ledgeSeen = false;
  // The 720 kick that ends the fight (real seconds from the dash; beatBowser). As the kick is taught:
  // the hero settles in front of him (settle), coils on the ground with his weight back (coil),
  // plants and pivots on the ball of his foot, part of the turn still on the ground (plant), throws
  // his arms and lead knee up and leaves the ground (launch), turns tucked in slow motion (until
  // slow), opens and snaps the last turn and the kick out (until impact). The impact holds (freeze),
  // Bowser flies over the arena into the lava chasm (fly) and sinks (end). The world runs at
  // `slowScale` until `slow`, and at `fallScale` while he flies and splashes (kickWorldScale): his
  // fall is in slow motion too (issue #149). The pose clock (CINE in index.html) follows: see kickHero.
  const KICK = { settle: .25, coil: 1.15, plant: 1.45, launch: 1.72, slow: 3.45, impact: 3.6, freeze: .14, fly: 2.5, end: 7.95,
    slowScale: .14, fallScale: .35, coilTurn: -.4, groundTurn: .95, airTurn: .82, lift: 2.6, rise: .2, gap: 3.2, at: 134.6, splashDepth: -3 };
  KICK.plunge = KICK.impact + KICK.freeze + KICK.fly;
  const bossFallDuration = KICK.end, fallStart = KICK.plunge;
  // The end of the fight (issue #149): after the lava he comes up small and without his fire, and his
  // own hanging cage drops on him. Real seconds from the start of each scene.
  // SHRINK: the lava bubbles (until bubble), he rises out of it (until up), shrinks in three pulses of
  // steam (pulses, each `pulse` long, through `sizes`), then stands there dazed until end.
  // CAGE: the chain gives (release), the cage falls round him into the lava (slam), the chain pulls it
  // up (hoist to up) to hang over the chasm at the height of the edge, swinging (until end).
  // HANG: where the cage hangs (over the spot he fell in), its bottom high up at the start of the star,
  // down in the lava, and where it stays; the crane on the far rim that holds the chain.
  const SHRINK = { bubble: 1.0, up: 2.2, pulses: [2.4, 3.2, 4.0], pulse: .45, sizes: [1, .78, .58, .38], end: 5.6 };
  const CAGE = { release: .5, slam: 1.1, hoist: 1.8, up: 3.6, end: 4.6 };
  const HANG = { s: KICK.at, l: 0, high: 6.5, low: -3.4, hang: 0.1, floor: 0.4, r: 1.45, top: 3.4, anchorS: 141, anchorL: -3.5, anchorH: 11.2 };
  const colliders = [];
  let group = null, planet = null, H = null, env = null;
  const kitGeo = new Map(), kitMat = new Map(), mergeMats = new Set();
  const kitSurface = {
    0x3a2a2a: "stone", 0x2e282c: "stone", 0x4a4246: "stone",
    0x2a2228: "masonry", 0x241e22: "masonry", 0x8a1a14: "masonry",
    0x3a3236: "masonry", 0x2a2428: "masonry", 0x4a4248: "masonry"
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
  function glowMesh(geo, color, opacity) {
    return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: opacity === undefined ? 0.6 : opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  }
  let coinMat = null, lavaMat = null;

  // the strip along the route, or a ditch (d) on one side of it
  function buildStrip(d, side) {
    const cols = d ? d.cols : Math.round((STRIP.s1 - STRIP.s0) / STRIP.ds) + 1, rows = d ? d.rows : STRIP.rows;
    const pos = new Float32Array(cols * rows * 3), colA = new Float32Array(cols * rows * 3);
    const basalt = new THREE.Color(0x3a3436), ash = new THREE.Color(0x6a5e58), crust = new THREE.Color(0x1e1414), c = new THREE.Color(), v = new V3();
    let n = 0;
    for (let j = 0; j < rows; j++) {
      const u = j / (rows - 1) * 2 - 1, l = d ? side * d.l(j) : Math.sign(u) * Math.pow(Math.abs(u), 1.4) * STRIP.maxL;
      for (let i = 0; i < cols; i++, n++) {
        const s = d ? d.s(i, l) : STRIP.s0 + i * STRIP.ds, h = terrainH(s, l);
        localPos(s, l, h).toArray(pos, n * 3);
        H.tint(dirAt(s, l, v), c);
        c.lerp(h > 3 ? ash : basalt, 0.35 + 0.1 * Math.sin(s * 0.7 + l * 0.3));
        if (h < -0.5) c.copy(crust);
        else if (lavaDepth(s, l) > 0.02) c.lerp(new THREE.Color(0x8a3a1a), 0.55);         // scorched banks
        if (dist(s, l, LAYOUT.shade.s, LAYOUT.shade.l) < LAYOUT.shade.r + 1) c.multiplyScalar(0.45);
        if (Math.abs(l) < 2.6 && h > -0.4 && (s < LAYOUT.lake.s0 || s > LAYOUT.lake.s1)) c.lerp(new THREE.Color(0x8a7a6a), 0.35 * (1 - Math.abs(l) / 2.6));   // a trodden trail
        c.toArray(colA, n * 3);
      }
    }
    const idx = [];
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) { const a = j * cols + i, b = a + 1, d = a + cols, e = d + 1; idx.push(a, d, b, b, d, e); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(colA, 3));
    geo.setIndex(idx); geo.computeVertexNormals();
    const nrm = geo.attributes.normal;
    if (nrm.getX(0) * pos[0] + nrm.getY(0) * pos[1] + nrm.getZ(0) * pos[2] < 0) {
      for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; }
      geo.setIndex(idx); geo.computeVertexNormals();
    }
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    Grain.apply(m.material);
    m.userData.noCast = true;
    m.name = "strip";
    group.add(H.cells.ground(m));
  }

  // a curved sheet following the sphere (lava surfaces, reflections)
  function sheetGeo(s0, s1, l0, l1, h, ds, dl) {
    ds = ds || 1; dl = dl || 2;
    const cols = Math.max(2, Math.ceil((s1 - s0) / ds) + 1), rows = Math.max(2, Math.ceil((l1 - l0) / dl) + 1);
    const pos = [], uv = [], idx = [];
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const s = s0 + (s1 - s0) * i / (cols - 1), l = l0 + (l1 - l0) * j / (rows - 1);
      localPos(s, l, h).toArray(pos, pos.length); uv.push(s, l);
    }
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) { const a = j * cols + i; idx.push(a, a + cols, a + 1, a + 1, a + cols, a + cols + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const nrm = g.attributes.normal;
    if (nrm.getX(0) * pos[0] + nrm.getY(0) * pos[1] + nrm.getZ(0) * pos[2] < 0) { for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; } g.setIndex(idx); g.computeVertexNormals(); }
    return g;
  }
  // Lava: one unlit shader for every lava surface, the crust drifts in the shader (no per-frame CPU work)
  function makeLavaMat() {
    return new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 } },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      // plates of dark crust that drift on the hot rock, with a bright seam round each (issue #173)
      fragmentShader: FX.liquid ? `
        uniform float time; varying vec2 vUv;
        vec2 spot(vec2 c) { vec3 q = fract(vec3(c.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
        void main() {
          vec2 p = vUv * 0.42 + vec2(time * 0.035, 0.0);
          p += 0.28 * sin(p.yx * 1.9 + vec2(time * 0.13, -time * 0.1));
          vec2 cell = floor(p), f = fract(p), id = vec2(0.0);
          float a = 9.0, b = 9.0;                                   // the two nearest plates
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
            vec2 o = vec2(float(i), float(j)), h = spot(cell + o), d = o + 0.5 + 0.36 * sin(time * 0.17 + 6.2831 * h) - f;
            float r = dot(d, d);
            if (r < a) { b = a; a = r; id = h; } else if (r < b) b = r;
          }
          float seam = sqrt(b) - sqrt(a);
          float n = sin(vUv.x * 1.1 + time * 0.6) * sin(vUv.y * 0.8 - time * 0.4) + 0.5 * sin((vUv.x + vUv.y) * 2.0 + time * 0.9);
          float plate = smoothstep(0.42, 0.62, id.x + 0.1 * n) * smoothstep(0.1, 0.24, seam + 0.03 * n);
          float rim = smoothstep(0.42, 0.62, id.x + 0.1 * n) * (1.0 - smoothstep(0.02, 0.2, abs(seam - 0.1)));
          vec3 hot = mix(vec3(1.0, 0.40, 0.06), vec3(1.0, 0.80, 0.28), clamp(0.45 + 0.3 * n + 0.2 * sin(vUv.x * 0.6 - time), 0.0, 1.0));
          hot += vec3(0.0, 0.16, 0.12) * rim;
          vec3 crust = mix(vec3(0.20, 0.07, 0.05), vec3(0.42, 0.13, 0.05), id.y * 0.6 + 0.25 * sin(vUv.x * 5.0 + 3.0 * sin(vUv.y * 4.0)));
          gl_FragColor = vec4(mix(hot, crust, plate * 0.9), 1.0);
        }` : [
        "uniform float time; varying vec2 vUv;",
        "void main(){",
        "  vec2 p = vUv * 0.35;",
        "  float n = sin(p.x * 3.1 + time * 0.6) * sin(p.y * 2.3 - time * 0.4) + 0.5 * sin((p.x + p.y) * 5.7 + time * 0.9);",
        "  float crust = smoothstep(0.35, 0.9, n);",
        "  vec3 hot = mix(vec3(1.0, 0.45, 0.08), vec3(1.0, 0.82, 0.3), 0.5 + 0.5 * sin(p.x * 1.7 - time));",
        "  gl_FragColor = vec4(mix(hot, vec3(0.28, 0.08, 0.04), crust * 0.85), 1.0);",
        "}"].join("\n")
    });
  }
  function buildLava() {
    lavaMat = makeLavaMat();
    const L = LAYOUT, list = [];
    const reach = FX.roam ? LAVA_END + 6 : STRIP.maxL, dl = FX.roam ? 4 : 2;
    list.push(sheetGeo(L.lake.s0 + 0.5, L.lake.s1 - 0.5, -reach, reach, -0.7, 1, dl));
    list.push(sheetGeo(L.channel.s0 + 0.6, L.channel.s1 - 0.6, L.channel.l0 + 0.3, L.channel.l1 - 0.3, -0.7, 1, 1));
    list.push(sheetGeo(L.chasm.s0 + 0.4, L.chasm.s1 - 0.4, -reach, reach, -3, 1, dl));
    for (const g of list) { const m = new THREE.Mesh(g, lavaMat); m.name = "lava"; m.userData.noCast = true; group.add(H.cells.ground(m)); }
  }

  function placeInstanced(geo, mat, list) {
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), spin = new THREE.Quaternion(), sc = new V3(), up = new V3(0, 1, 0);
    list.forEach((p, i) => {
      const dir = dirAt(p.s, p.l);
      q.setFromUnitVectors(up, dir); spin.setFromAxisAngle(up, p.rot || 0); q.multiply(spin);
      sc.set(p.k, p.k * (p.ky || 1), p.k);
      mtx.compose(dir.clone().multiplyScalar(R + p.h), q, sc);
      im.setMatrixAt(i, mtx);
    });
    im.instanceMatrix.needsUpdate = true;
    group.add(im);
    return im;
  }
  // scattered basalt rocks and glowing vents, away from the route
  function buildRocks(rand) {
    const rocks = [], vents = [];
    for (let i = 0; i < 1200 && rocks.length < Math.round(160 + 140 * QUALITY.grass); i++) {
      const s = -22 + rand() * 185, l = (rand() * 2 - 1) * 44;
      if (Math.abs(l) < 6 || lavaDepth(s, l) > 0.05) continue;
      if (s > 84 && s < 126 && Math.abs(l) < 26) continue;          // keep fight 2 and the shaded crater clear
      if (s > 58 && s < 82 && Math.abs(l) < 10) continue;
      const L = LAYOUT;                                            // keep the bridge ends, the coins and the shrine free
      if (s > L.lake.s0 - 5 && s < L.lake.s1 + 5 && L.bridges.some(b => Math.abs(l - b.l) < 3.5)) continue;
      if (L.shoreCoins.some(c => Math.hypot(c[0] - s, c[1] - l) < 3.5) || Math.hypot(L.shrine.s - s, L.shrine.l - l) < 4) continue;
      const rk = { s, l, h: terrainH(s, l) - 0.15, k: 0.4 + Math.pow(rand(), 2.5) * 2.2, ky: 0.6 + rand() * 0.8, rot: rand() * 6.28 };
      rocks.push(rk);
      if (Math.abs(l) < LAYOUT.edgeL + 2 && rk.k > 0.6) addRock(s, l, 0.7 * rk.k, rk.h + 1.2 * rk.k * rk.ky);   // pebbles stay walkable
    }
    for (let i = 0; i < 400 && vents.length < 40; i++) {
      const s = -10 + rand() * 150, l = (rand() * 2 - 1) * 40;
      if (Math.abs(l) < 8 || lavaDepth(s, l) > 0.05 || (s > 86 && s < 124 && Math.abs(l) < 20)) continue;
      vents.push({ s, l, h: terrainH(s, l) + 0.02, k: 0.6 + rand() * 0.8, rot: rand() * 6.28 });
    }
    if (FX.flora) plantMoon(rocks);
    else {
      const rockG = new THREE.DodecahedronGeometry(0.8, 0); rockG.translate(0, 0.4, 0);
      placeInstanced(rockG, Grain.surface(H.mat(0x2e2a2e), "stone"), rocks);
    }
    const ventG = new THREE.CircleGeometry(0.5, 7); ventG.rotateX(-Math.PI / 2);
    const vi = placeInstanced(ventG, new THREE.MeshBasicMaterial({ color: 0xff6a20 }), vents); vi.userData.noCast = true;
  }
  // the same rocks with the kinds of js/flora.js: cracked stones with the heat showing, basalt spikes,
  // burnt trees and dry grass, over the whole moon (issue #173)
  const floraTime = { value: 0 }, floraGlow = { value: 0.9 };
  function plantMoon(rocks) {
    const G = Flora.grower(planet.cells, Flora.material({ time: floraTime, glow: floraGlow, wind: { value: 0.6 } }), {
      R, coordsOf, height: (dir, s, l) => walkH(dir, s, l) });
    const ROCKS = ["rock lava 0", "rock lava 1", "rock lava 2", "rock lava 3"];
    for (const r of rocks) G.add(ROCKS, dirAt(r.s, r.l), r.h + 0.36 * r.k * r.ky, r.k * 1.45, r.ky, r.rot, { space: true });
    G.fromSpace("rock lava 1");
    const L = LAYOUT, dice = H.rng(733), clear = (s, l, pad) => Math.abs(l) > 9 + pad && lavaDepth(s, l) < 0.02 && !(s > 80 && s < 128 && Math.abs(l) < 26) && !(s > 56 && s < 84 && Math.abs(l) < 24) &&
      Math.hypot(L.shrine.s - s, L.shrine.l - l) > 5 && !(s > 126 && Math.abs(l) < 24) && !(s < 20 && l < -8);       // the slope the paint balls roll down stays open
    for (let i = 0; i < 520; i++) {
      const s = -22 + dice() * 184, l = (dice() * 2 - 1) * 44, k = dice(), rot = dice() * 6.28, kind = i % 8;
      if (kind > 1) { if (Math.abs(l) > 5 && lavaDepth(s, l) < 0.02 && !(s > 84 && s < 126 && Math.abs(l) < 20)) G.add(["plant ashgrass"], dirAt(s, l), terrainH(s, l) - 0.02, 0.9 + 1.1 * k, 1, rot, {}); continue; }
      if (!clear(s, l, 3) || Math.abs(l) < L.edgeL + 1) continue;                                              // whatever stands in the way is a rock with a collider: these grow on the crater walls
      const h = terrainH(s, l);
      if (kind === 0) G.add(["tree charred"], dirAt(s, l), h - 0.1, 0.8 + 0.8 * k, 1, rot, { trunk: 0.3, tall: 3 });
      else G.add(["spikes 0", "spikes 1", "spikes 2"], dirAt(s, l), h - 0.1, 0.9 + 1.4 * k, 1, rot, { trunk: 0.36, tall: 1.6 });
    }
    const onCone = (s, l) => VOLCANOES.some(V => { const p = polarOf(V, s, l); return p.rho < V.r * 0.8; });
    const stands = (s, l) => lavaDepth(s, l) < 0.02 && !(FX.volcano && onCone(s, l)) && Math.abs(s - L.wall.s) > 3;
    G.wild([
      { kinds: ROCKS, per: 9, size: [0.6, 4.2], where: stands, trunk: 0.45, solidFrom: 1.4, top: 0.5, sink: 0.04 },
      { kinds: ["spikes 0", "spikes 1", "spikes 2"], per: 4, size: [0.8, 2.8], tall: 0.8, where: stands, trunk: 0.36, top: 1.6, sink: 0.05 },
      { kinds: ["tree charred"], per: 3, size: [0.8, 1.7], where: stands, trunk: 0.3, sink: 0.06 },
      { kinds: ["plant ashgrass"], per: 26 * QUALITY.grass, size: [0.9, 2], where: stands }
    ], (s, l) => s > -22 && s < 163 && Math.abs(l) < 44);
  }
  // low cones behind the crater walls (only the far right one with the volcanoes on), and the citadel beyond the chasm
  function buildScenery() {
    const cone = (s, l, r, hgt) => {
      const g = new THREE.Group();
      add(g, new THREE.Mesh(kitGeometry("volc" + r + "," + hgt, () => new THREE.CylinderGeometry(r * 0.22, r, hgt, 12, 1, true)), kitMaterial(0x3a2a2a, { side: THREE.DoubleSide })), 0, hgt / 2, 0);
      const mouth = add(g, new THREE.Mesh(new THREE.CircleGeometry(r * 0.22, 12), lavaMat), 0, hgt - 0.3, 0); mouth.rotation.x = -Math.PI / 2;
      group.add(put(g, s, l, terrainH(s, l) - 1));
    };
    if (!FX.volcano) { cone(60, 37, 9, 9); cone(100, -38, 11, 11); } cone(150, 34, 8, 8);   // the two volcanoes stand where these cones were
    const C = LAYOUT.citadel, g = new THREE.Group();
    add(g, box(18, 6, 10, 0x2a2228), 0, 3, 0);
    for (const x of [-9, 9]) { add(g, cyl(2, 2.4, 12, 8, 0x2a2228), x, 6, 0); add(g, new THREE.Mesh(kitGeometry("roof", () => new THREE.ConeGeometry(2.6, 3, 8)), kitMaterial(0x8a1a14)), x, 13.5, 0); }
    add(g, cyl(3, 3.6, 16, 8, 0x241e22), 0, 8, -2);
    add(g, new THREE.Mesh(kitGeometry("roofBig", () => new THREE.ConeGeometry(4, 4, 8)), kitMaterial(0x8a1a14)), 0, 18, -2);
    for (const x of [-5, -2, 2, 5]) add(g, box(1, 1.6, 0.2, 0xffa040, { emissive: 0xff6010, emissiveIntensity: 1.4 }), x, 3.5, 5.05);
    if (FX.buildings) g.add(Buildings.citadel());
    group.add(put(g, C.s, C.l, terrainH(C.s, C.l) - 0.2));
  }

  // ---- the volcanoes (issue #93): two tall cones on the crater walls, one on each side ----
  // The first stands left of the crater, between the two fights; the second, taller, right of the
  // landing, where a small cone stood. Their feet sit on the crater walls (|l| > 31), clear of the
  // lava lake and of the chasm (both run round the moon). Each erupts on its own clock: a flash in
  // the crater, lava bombs flung up and falling back on the slopes, and a burst of dark smoke.
  // Draw calls: a rock mesh each (vertex colours), the lava of both (one mesh, the lava shader),
  // the smoke of both (one batch of billboards) and the eruptions of both (one batch of billboards).
  const VOLCANOES = [
    { name: "Furnace Moon volcano", s: 82, l: -66, r: 36, top: 36, mouth: 6.5, depth: 7, lip: 1.3, breach: 0.9, lean: -0.35, period: 14, phase: 3 },
    { name: "Furnace Moon east volcano", s: 68, l: 77, r: 46, top: 78, mouth: 8.5, depth: 9, lip: 1.6, breach: 4.1, lean: 0.35, period: 19, phase: 12 }
  ];
  // the rings of points a volcano is drawn from, denser near the crater, and the height of the
  // drawn slope between them: the hero climbs what he sees (issue #175)
  const NR = 30, NS = 64;
  const rhoOf = (V, j) => { const t = j / NR; return t < 0.3 ? V.mouth * t / 0.3 : V.mouth + (V.r - V.mouth) * Math.pow((t - 0.3) / 0.7, 1.25); };
  function coneH(V, rho, th) {
    if (!V.grid) {
      V.grid = new Float32Array((NR + 1) * NS);
      for (let j = 0; j <= NR; j++) for (let k = 0; k < NS; k++) {
        const r = rhoOf(V, j), t = k / NS * Math.PI * 2, c = coordsOf(polarDir(V, r, t, _pv));
        V.grid[j * NS + k] = terrainH(c.s, c.l) + volcanoH(V, r, t);
      }
    }
    const t = rho < V.mouth ? 0.3 * rho / V.mouth : 0.3 + 0.7 * Math.pow((rho - V.mouth) / (V.r - V.mouth), 0.8);
    const j = Math.min(NR - 1, Math.floor(t * NR)), y = (rho - rhoOf(V, j)) / (rhoOf(V, j + 1) - rhoOf(V, j));
    const a = ((th / (Math.PI * 2)) % 1 + 1) % 1 * NS, k = Math.floor(a) % NS, x = a - Math.floor(a), k2 = (k + 1) % NS;
    const A = V.grid[j * NS + k], B2 = V.grid[j * NS + k2], E = V.grid[(j + 1) * NS + k], F = V.grid[(j + 1) * NS + k2];
    return x + y <= 1 ? A + (B2 - A) * x + (E - A) * y : F + (E - F) * (1 - x) + (B2 - F) * (1 - y);
  }
  // the lava streams of a volcano: [angle at the lip, how far down the slope (0..1), wobble]
  const streamsOf = V => [[V.breach, 0.62, 0], [V.breach + 2.3, 0.4, 1.7], [V.breach - 2.1, 0.48, 3.1]];
  // is a spot on the volcano (polar) on a stream? The same line buildVolcano lays it on
  function streamAt(V, [th0, reach, ph], p) {
    const rho0 = V.mouth + 0.2, rho1 = V.mouth + (V.r - V.mouth) * reach;
    if (p.rho < rho0 || p.rho > rho1) return false;
    const t = (p.rho - rho0) / (rho1 - rho0), th = th0 + 0.12 * Math.sin(p.rho * 0.35 + ph) * t, w = (0.7 + 1.1 * t) * (1 - smooth(0.85, 1, t) * 0.7);
    const off = Math.atan2(Math.sin(p.th - th), Math.cos(p.th - th)) * p.rho;
    return Math.abs(off) < w - 0.2;
  }
  // distance along the ground from the middle of a volcano, and the angle, as buildVolcano counts it
  const _pv = new V3(), _pc = new V3();
  function polarOf(V, s, l) {
    if (!V.dir || V.R !== R) { V.dir = dirAt(V.s, V.l); V.R = R; V.fr = frameAt(V.dir); }
    dirAt(s, l, _pv);
    const cos = clamp(_pv.dot(V.dir), -1, 1);
    _pc.copy(_pv).addScaledVector(V.dir, -cos);
    return { rho: Math.acos(cos) * R, th: Math.atan2(_pc.dot(V.fr.r), _pc.dot(V.fr.f)) };
  }
  function polarDir(V, rho, th, out) {
    polarOf(V, V.s, V.l);                                    // the frame, made once
    const a = rho / R;
    return out.copy(V.dir).multiplyScalar(Math.cos(a)).addScaledVector(V.fr.f, Math.cos(th) * Math.sin(a)).addScaledVector(V.fr.r, Math.sin(th) * Math.sin(a)).normalize();
  }
  const ERUPT = { bombs: 56 };                  // lava bombs per eruption
  let volcanoSmoke = null, volcanoBurst = null;
  // seconds since a volcano's last eruption began (the shaders use the same clock)
  function eruptAge(V, t) { const x = (t + V.phase) % V.period; return x < 0 ? x + V.period : x; }
  function volcanoH(V, rho, th) {             // height of the cone above the local ground at polar (rho, th)
    const lip = V.lip * (1 + 0.35 * Math.sin(th * 5 + 1.3));
    const notch = Math.exp(-Math.pow((((th - V.breach) % 6.2832) + 9.4248) % 6.2832 - 3.1416, 2) / 0.09);   // the breach the lava pours from
    if (rho < V.mouth) {
      const k = Math.pow(Math.max(0, 1 - (rho / V.mouth) * (rho / V.mouth)), 0.6);
      return V.top + lip * (1 - k) - V.depth * k - 2.2 * notch * (1 - k);
    }
    const u = Math.min(1, (rho - V.mouth) / (V.r - V.mouth));
    const gully = 1 + 0.06 * Math.sin(th * 11 + 2 * Math.sin(th * 3)) * smooth(0.05, 0.4, u);
    return (V.top + lip - 2.2 * notch * Math.max(0, 1 - u * 4)) * Math.pow(1 - u, 1.5) * gully - 3 * u * u;   // sunk 3 below at the foot
  }
  function buildVolcanoes() {
    const lp = [], luv = [], li = [], smokeAttr = { puff: [], origin: [], up: [], lean: [], clock: [] }, burstAttr = { seed: [], origin: [], up: [], fwd: [], clock: [] };
    for (const V of VOLCANOES) buildVolcano(V, lp, luv, li, smokeAttr, burstAttr);
    // ---- lava of both: the crater lakes and the streams ----
    const lgeo = new THREE.BufferGeometry();
    lgeo.setAttribute("position", new THREE.Float32BufferAttribute(lp, 3));
    lgeo.setAttribute("uv", new THREE.Float32BufferAttribute(luv, 2));
    lgeo.setIndex(li);
    const lmat = makeLavaMat();
    lmat.uniforms.time = lavaMat.uniforms.time;           // the same clock as the lake of the crater
    lmat.side = THREE.DoubleSide; lmat.polygonOffset = true; lmat.polygonOffsetFactor = -2; lmat.polygonOffsetUnits = -2;
    const lava = new THREE.Mesh(lgeo, lmat);
    lava.name = "Furnace Moon volcano lava"; lava.userData.noCast = true;
    group.add(lava);
    // both batches move their quads in the shader, so they get bounds that hold both volcanoes
    let mid = new V3(); for (let i = 0; i < smokeAttr.origin.length; i += 3) mid.add(new V3().fromArray(smokeAttr.origin, i));
    mid.divideScalar(smokeAttr.origin.length / 3);
    const bounds = (pad) => { let r = 0; for (let i = 0; i < smokeAttr.origin.length; i += 3) r = Math.max(r, new V3().fromArray(smokeAttr.origin, i).distanceTo(mid)); return new THREE.Sphere(mid.clone(), r + pad); };
    const quad = (attrs, count) => {
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      for (const [k, a] of Object.entries(attrs)) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(a), a.length / count));
      g.instanceCount = count;
      return g;
    };

    // ---- smoke: billboards that rise from the craters, swell, lean with the wind and fade; the puffs
    // let out during an eruption are bigger, darker and lit by the lava ----
    const nSmoke = smokeAttr.puff.length / 3;
    const sgeo = quad(smokeAttr, nSmoke);
    const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { time: { value: 0 }, daylight: { value: 1 } }]);
    const smat = new THREE.ShaderMaterial({
      uniforms, fog: true, transparent: true, depthWrite: false,
      vertexShader: `
        attribute vec3 puff, origin, up, lean; attribute vec2 clock;
        uniform float time;
        varying vec2 vPoint; varying float vAge, vSeed, vBurst;
        #include <fog_pars_vertex>
        void main() {
          float age = fract(time * 0.055 + puff.x);
          float born = time - age / 0.055;                          // when this puff left the crater
          float since = mod(born + clock.y, clock.x);
          float burst = exp(-since * 0.7) * step(0.0, born);
          vec3 side = normalize(cross(up, lean));
          vec3 at = origin + up * (age * (40.0 + 18.0 * burst)) + lean * (age * age * 24.0) + side * ((puff.y - 0.5) * (6.0 + 10.0 * burst) * age);
          vec4 mvPosition = modelViewMatrix * vec4(at, 1.0);
          float size = (5.0 + 20.0 * sqrt(age) + 4.0 * puff.z) * (1.0 + 0.7 * burst);
          mvPosition.xy += position.xy * size;
          gl_Position = projectionMatrix * mvPosition;
          vPoint = position.xy * 2.0; vAge = age; vSeed = puff.z; vBurst = burst;
          #include <fog_vertex>
        }`,
      fragmentShader: `
        uniform float daylight;
        varying vec2 vPoint; varying float vAge, vSeed, vBurst;
        #include <fog_pars_fragment>
        void main() {
          vec2 p = vPoint;
          float r = length(p) + 0.12 * sin(atan(p.y, p.x) * 5.0 + vSeed * 6.0);
          float body = 1.0 - smoothstep(0.45, 1.0, r);
          float alpha = body * smoothstep(0.0, 0.08, vAge) * (1.0 - smoothstep(0.45, 1.0, vAge)) * mix(0.62, 0.85, vBurst);
          if (alpha < 0.01) discard;
          float lit = smoothstep(-0.9, 0.8, p.y);
          vec3 smoke = mix(vec3(0.16, 0.13, 0.13), vec3(0.42, 0.38, 0.37), (lit * 0.7 + vAge * 0.3) * (1.0 - 0.6 * vBurst));
          float glow = (1.0 - smoothstep(0.0, 0.22 + 0.25 * vBurst, vAge)) * (1.0 - lit) * (0.8 + 0.2 * vBurst);
          smoke = mix(smoke, vec3(0.95, 0.42, 0.12), glow);           // glow of the lava from below
          smoke *= mix(0.45, 1.0, daylight);
          gl_FragColor = vec4(smoke, alpha);
          #include <fog_fragment>
        }`
    });
    sgeo.boundingSphere = bounds(70);
    volcanoSmoke = new THREE.Mesh(sgeo, smat);
    volcanoSmoke.name = "Furnace Moon volcano smoke"; volcanoSmoke.userData.noCast = true;
    volcanoSmoke.onBeforeRender = () => { uniforms.daylight.value = DayCycle.state.daylight; };
    group.add(volcanoSmoke);

    // ---- eruptions: per volcano one flash over the crater and lava bombs on ballistic arcs ----
    // seed.x < 0 marks the flash; a bomb has seed (launch delay, direction, speed, kind). A bomb
    // flies until it meets the cone (the slope approximated in the shader), cooling from yellow to red.
    const nBurst = burstAttr.seed.length / 4;
    const bgeo = quad(burstAttr, nBurst);
    const bun = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { time: { value: 0 }, R: { value: R } }]);
    const bmat = new THREE.ShaderMaterial({
      uniforms: bun, fog: true, transparent: true, depthWrite: false,
      vertexShader: `
        attribute vec4 seed, clock; attribute vec3 origin, up, fwd;
        uniform float time, R;
        varying vec2 vPoint; varying float vHeat, vFlash;
        #include <fog_pars_vertex>
        void main() {
          float since = mod(time + clock.y, clock.x);                 // clock: period, phase, foot radius, height
          vec3 side = normalize(cross(fwd, up));
          vec3 at = origin, vel = vec3(0.0); float size = 0.0; vHeat = 0.0; vFlash = 0.0;
          if (seed.x < 0.0) {                                        // the flash over the crater
            vFlash = exp(-since * 0.9) * smoothstep(0.0, 0.2, since);
            size = clock.w * (0.9 + 0.4 * since) * step(0.01, vFlash);
            at += up * (9.0 + 5.0 * since);                          // over the rim, rising with the blast
          } else {
            float a = since - seed.x * 1.6;                          // the bombs leave over 1.6 s
            float big = step(0.55, seed.w);                          // 45 % fly far, the rest is the fountain
            float vh = mix(mix(0.6, 2.5, seed.z), mix(4.0, 9.0, seed.z), big) * clock.w / 50.0;
            float vu = mix(mix(13.0, 20.0, seed.z), mix(18.0, 28.0, fract(seed.z * 7.3)), big) * sqrt(clock.w / 50.0);
            float th = seed.y * 6.2832;
            vec3 dir = fwd * cos(th) + side * sin(th);
            float rho = vh * a, z = vu * a - 4.9 * a * a;
            float u = clamp((rho - 3.0) / (clock.z - 3.0), 0.0, 1.0);
            float ground = -clock.w * (1.0 - pow(1.0 - u, 1.5)) - rho * rho / (2.0 * R) - 1.0;
            float alive = step(0.0, a) * step(ground, z) * step(a, 7.0);
            at += dir * rho + up * z;
            vel = dir * vh + up * (vu - 9.8 * a);
            vHeat = clamp(1.0 - a / 4.5, 0.0, 1.0);
            size = alive * mix(3.0, 5.5, big) * (0.7 + 0.5 * fract(seed.y * 13.1)) * mix(0.7, 1.0, vHeat);
          }
          vec4 mvPosition = modelViewMatrix * vec4(at, 1.0);
          vec2 sv = (modelViewMatrix * vec4(vel, 0.0)).xy;          // a bomb is drawn stretched along its flight
          float sl = length(sv);
          vec2 ax = sl > 0.01 ? sv / sl : vec2(0.0, 1.0);
          mvPosition.xy += (ax * position.y * (1.0 + min(sl * 0.08, 2.0)) + vec2(ax.y, -ax.x) * position.x) * size;
          gl_Position = projectionMatrix * mvPosition;
          vPoint = position.xy * 2.0;
          #include <fog_vertex>
        }`,
      fragmentShader: `
        varying vec2 vPoint; varying float vHeat, vFlash;
        #include <fog_pars_fragment>
        void main() {
          float r = length(vPoint);
          vec4 c;
          if (vFlash > 0.0) {
            float g = pow(1.0 - smoothstep(0.0, 1.0, r), 2.0);
            c = vec4(mix(vec3(1.0, 0.35, 0.08), vec3(1.0, 0.85, 0.45), g), g * vFlash * 0.95);
          } else {
            float core = 1.0 - smoothstep(0.35, 0.55, r), halo = (1.0 - smoothstep(0.45, 1.0, r)) * 0.55;
            vec3 hot = mix(vec3(0.55, 0.08, 0.03), mix(vec3(1.0, 0.45, 0.08), vec3(1.0, 0.92, 0.55), vHeat), smoothstep(0.0, 0.5, vHeat + 0.2));
            c = vec4(mix(vec3(1.0, 0.35, 0.06), hot, core), max(core, halo * (0.3 + 0.7 * vHeat)));
          }
          if (c.a < 0.01) discard;
          gl_FragColor = c;
          #include <fog_fragment>
        }`
    });
    bgeo.boundingSphere = bounds(80);
    volcanoBurst = new THREE.Mesh(bgeo, bmat);
    volcanoBurst.name = "Furnace Moon volcano eruptions"; volcanoBurst.userData.noCast = true;
    group.add(volcanoBurst);
  }
  function buildVolcano(V, lp, luv, li, smokeAttr, burstAttr) {
    const c0 = dirAt(V.s, V.l), fr = frameAt(c0);
    const dirOf = (rho, th, out) => {                 // the surface direction rho units from the centre, at angle th
      const a = rho / R;
      return out.copy(c0).multiplyScalar(Math.cos(a))
        .addScaledVector(fr.f, Math.cos(th) * Math.sin(a)).addScaledVector(fr.r, Math.sin(th) * Math.sin(a)).normalize();
    };
    const groundAt = (d) => { const k = coordsOf(d); return terrainH(k.s, k.l); };
    // ---- rock: rings denser near the crater ----
    const pos = [], col = [], idx = [], d = new V3();
    const basalt = new THREE.Color(0x2c2325), ash = new THREE.Color(0x56463e), scorch = new THREE.Color(0x1c1414), glow = new THREE.Color(0xb24a1c), c = new THREE.Color();
    for (let j = 0; j <= NR; j++) {
      const rho = rhoOf(V, j);
      for (let k = 0; k < NS; k++) {
        const th = k / NS * Math.PI * 2;
        dirOf(rho, th, d);
        const h = volcanoH(V, rho, th);
        d.multiplyScalar(R + groundAt(d) + h).toArray(pos, pos.length);
        const u = Math.min(1, Math.max(0, (rho - V.mouth) / (V.r - V.mouth)));
        const streak = 0.5 + 0.5 * Math.sin(th * 11 + 2 * Math.sin(th * 3) + 1.4);
        c.copy(basalt).lerp(ash, smooth(0.15, 0.7, u) * 0.6 + 0.25 * streak * smooth(0.1, 0.5, u));
        c.lerp(scorch, (1 - smooth(0, 0.25, u)) * 0.6);
        if (rho < V.mouth) c.copy(scorch).lerp(glow, Math.pow(1 - rho / V.mouth, 1.5) * 0.9);   // the inside, lit by the lava
        c.multiplyScalar(0.9 + 0.2 * ((Math.sin(th * 37 + j * 3.1) + 1) / 2));
        col.push(c.r, c.g, c.b);
      }
    }
    for (let j = 0; j < NR; j++) for (let k = 0; k < NS; k++) {
      const a = j * NS + k, b = j * NS + (k + 1) % NS, e = a + NS, f = b + NS;
      idx.push(a, b, e, b, f, e);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx); geo.computeVertexNormals();
    const nrm = geo.attributes.normal;            // face outward (away from the moon's centre)
    if (nrm.getX(NS * 20) * pos[NS * 60] + nrm.getY(NS * 20) * pos[NS * 60 + 1] + nrm.getZ(NS * 20) * pos[NS * 60 + 2] < 0) {
      for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; }
      geo.setIndex(idx); geo.computeVertexNormals();
    }
    const rock = new THREE.Mesh(geo, Grain.surface(H.mat(0xffffff, { vertexColors: true, roughness: 1, flatShading: false }), "islandRock"));
    rock.name = V.name; rock.userData.noCast = true;
    group.add(rock);

    // ---- lava: the crater lake and three streams down the slope ----
    const level = V.top - V.depth + 2.5, lakeR = V.mouth * 0.78;
    const base = lp.length / 3;
    dirOf(0, 0, d); d.multiplyScalar(R + groundAt(d) + level).toArray(lp, lp.length); luv.push(0, 0);
    for (let k = 0; k <= 24; k++) {
      const th = k / 24 * Math.PI * 2;
      dirOf(lakeR, th, d); d.multiplyScalar(R + groundAt(d) + level).toArray(lp, lp.length);
      luv.push(Math.cos(th) * lakeR * 2, Math.sin(th) * lakeR * 2);
      if (k > 0) li.push(base, base + k, base + k + 1);
    }
    const right = new V3(), p0 = new V3(), p1 = new V3();
    streamsOf(V).forEach(([th0, reach, ph]) => {
      const n = 28, start = lp.length / 3, rho0 = V.mouth + 0.2, rho1 = V.mouth + (V.r - V.mouth) * reach;
      let along = 0;
      for (let i = 0; i <= n; i++) {
        const t = i / n, rho = rho0 + (rho1 - rho0) * t;
        const th = th0 + 0.12 * Math.sin(rho * 0.35 + ph) * t;
        const w = (0.7 + 1.1 * t) * (1 - smooth(0.85, 1, t) * 0.7);
        dirOf(rho, th, p0); dirOf(rho + 0.5, th, p1);
        right.crossVectors(p1.sub(p0), p0).normalize();
        for (const side of [-1, 1]) {
          const q = new V3().copy(p0).addScaledVector(right, side * w / R).normalize();
          const k = coordsOf(q);
          q.multiplyScalar(R + terrainH(k.s, k.l) + volcanoH(V, rho, th) + 0.35).toArray(lp, lp.length);
          luv.push(side * w * 2, along * 2);
        }
        if (i > 0) { const a = start + (i - 1) * 2; li.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
        along += (rho1 - rho0) / n;
      }
    });

    // ---- smoke and eruption billboards of this volcano (drawn in the shared batches) ----
    dirOf(0, 0, d);
    const top = d.clone().multiplyScalar(R + groundAt(d) + V.top - 1), up = d.clone(), fd = frameAt(d);
    const lean = fd.r.clone().multiplyScalar(V.lean).addScaledVector(fd.f, 0.55).normalize();   // away from the route, a little ahead
    const SMOKE = 18;
    for (let i = 0; i < SMOKE; i++) {
      smokeAttr.puff.push(i / SMOKE, Math.sin(i * 12.9898 + V.s) * 0.5 + 0.5, Math.sin(i * 78.233 + V.l) * 0.5 + 0.5);
      smokeAttr.origin.push(top.x, top.y, top.z); smokeAttr.up.push(up.x, up.y, up.z); smokeAttr.lean.push(lean.x, lean.y, lean.z);
      smokeAttr.clock.push(V.period, V.phase);
    }
    const crater = d.clone().multiplyScalar(R + groundAt(d) + V.top - V.depth + 2.5);
    const fr2 = (i) => Math.sin(i * 91.7 + V.l * 3.3) * 43758.5453 % 1;
    for (let i = 0; i <= ERUPT.bombs; i++) {
      const rnd = (k) => { const x = fr2(i * 4 + k); return x < 0 ? x + 1 : x; };
      burstAttr.seed.push(i === 0 ? -1 : rnd(0), rnd(1), rnd(2), rnd(3));
      burstAttr.origin.push(crater.x, crater.y, crater.z); burstAttr.up.push(up.x, up.y, up.z); burstAttr.fwd.push(fd.f.x, fd.f.y, fd.f.z);
      burstAttr.clock.push(V.period, V.phase, V.r, V.top);
    }
  }

  // ---- props ----
  const coins = [];
  function makeCoin(s, l, h, tag) {
    const c = new THREE.Mesh(kitGeometry("coin", () => { const g = new THREE.CylinderGeometry(0.42, 0.42, 0.1, 16); g.rotateX(Math.PI / 2); return g; }), coinMat);
    const holder = new THREE.Group(); holder.add(c); c.position.y = 1.0;
    group.add(put(holder, s, l, h));
    const co = { s, l, h, holder, spin: c, taken: false, tag: tag || "shore", hidden: false };
    coins.push(co);
    return co;
  }
  function buildProps() {
    const L = LAYOUT;
    // the three bridges: dark basalt planks on posts; the fakes are paint and melt under the hero
    S.bridgeMeshes = L.bridges.map((b, i) => {
      const g = new THREE.Group();
      const len = L.lake.s1 - L.lake.s0 + 2, n = 12;
      for (let k = 0; k < n; k++) {
        const slab = add(g, box(3, 0.35, len / n - 0.15, 0x3a3236), 0, 0.17, -len / 2 + (k + 0.5) * len / n);
        slab.rotation.y = (k % 3 - 1) * 0.03;
      }
      for (let k = 0; k <= 4; k++) for (const x of [-1.4, 1.4]) add(g, cyl(0.16, 0.2, 1.1, 6, 0x2a2428), x, 0.55, -len / 2 + k * len / 4);
      if (FX.buildings) { S.bridgeDetail = S.bridgeDetail || Buildings.basaltBridge(len); g.add(S.bridgeDetail.clone()); }      // all three alike: which one is real shows only in the lava
      const holder = new THREE.Group(); holder.add(g); g.rotation.y = Math.PI;    // planks run along +s
      group.add(put(holder, (L.lake.s0 + L.lake.s1) / 2, b.l, 0));
      return holder;
    });
    // the reflection of the real bridge: a dark band wavering on the lava, wider than the bridge
    const rb = L.bridges[L.realBridge];
    S.reflection = new THREE.Mesh(sheetGeo(L.lake.s0 + 0.8, L.lake.s1 - 0.8, rb.l - 2.6, rb.l + 2.6, -0.66, 1, 1.3),
      new THREE.MeshBasicMaterial({ color: 0x120608, transparent: true, opacity: 0.6, depthWrite: false }));
    S.reflection.userData.noCast = true;
    group.add(S.reflection);
    // the shrine that sells the deflect punch: a stone with a glowing glove over it
    const sh = new THREE.Group();
    add(sh, cyl(0.8, 1.0, 1.2, 8, 0x4a4248), 0, 0.6, 0);
    S.glove = add(sh, new THREE.Group(), 0, 2.1, 0);
    add(S.glove, ball(0.38, 0xffffff, { emissive: 0x80c0ff, emissiveIntensity: 0.8, flatShading: false }), 0, 0, 0);
    for (let k = 0; k < 4; k++) add(S.glove, ball(0.14, 0xffffff, { emissive: 0x80c0ff, emissiveIntensity: 0.8 }, 8, 6), -0.24 + k * 0.16, 0.32, 0.12);
    S.gloveHalo = add(sh, glowMesh(new THREE.SphereGeometry(0.9, 12, 10), 0x80c0ff, 0.25), 0, 2.1, 0);
    if (FX.buildings) sh.add(Buildings.shrine(0.95, [0x4a4248, 0x584e55, 0x3d363b], 0x9ad0ff));
    group.add(put(sh, L.shrine.s, L.shrine.l, terrainH(L.shrine.s, L.shrine.l)));
    S.shrine = sh;
    // the pillar the young villain fights from
    const pl = new THREE.Group(), ground = terrainH(L.pillar.s, L.pillar.l);
    add(pl, cyl(1.6, 2.1, L.pillar.top - ground + 1, 8, 0x2e282c), 0, (L.pillar.top - ground + 1) / 2 - 1, 0);
    if (FX.buildings) pl.add(Buildings.pillar(2.1, 1.6, L.pillar.top - ground));
    group.add(put(pl, L.pillar.s, L.pillar.l, ground));
    colliders.push(pl);
    // the paint wall that closes the way to the villain's side until his son flees
    S.wall = new THREE.Mesh(sheetGeo(L.wall.s - 0.01, L.wall.s + 0.01, -28, 28, 0, 0.02, 2), new THREE.MeshBasicMaterial({ color: 0xb050ff, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false }));
    S.wall.name = "paint wall";
    // (a vertical wall: one sheet raised by a second row of points)
    {
      const pos = [], idx = [], rows = WALL_L + 1;
      for (let j = 0; j < rows; j++) {
        const l = -WALL_L + 2 * WALL_L * j / (rows - 1), g = walkH(dirAt(L.wall.s, l), L.wall.s, l);
        localPos(L.wall.s, l, g - 0.5).toArray(pos, pos.length);
        localPos(L.wall.s, l, Math.max(7, g + 7 * smooth(28, 40, Math.abs(l)))).toArray(pos, pos.length);
      }
      for (let j = 0; j < rows - 1; j++) { const a = j * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      S.wall.geometry.dispose();
      S.wall.geometry = new THREE.BufferGeometry(); S.wall.geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); S.wall.geometry.setIndex(idx);
    }
    S.wall.userData.noCast = true;
    group.add(S.wall);
    // the basalt cages (raised when the villain arrives)
    S.cageMeshes = L.cages.map(c => {
      const g = new THREE.Group();
      add(g, cyl(1.6, 1.7, 0.4, 10, 0x2a2428), 0, 0.2, 0);
      add(g, cyl(1.6, 1.4, 0.4, 10, 0x2a2428), 0, 3.2, 0);
      for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; add(g, cyl(0.14, 0.18, 3, 5, 0x3a3236), Math.cos(a) * 1.45, 1.7, Math.sin(a) * 1.45); }
      const cracks = add(g, glowMesh(new THREE.CylinderGeometry(1.55, 1.6, 2.6, 10, 1, true), 0xff7a20, 0), 0, 1.7, 0);
      group.add(put(g, c.s, c.l, terrainH(c.s, c.l)));
      colliders.push(g);
      return { g, cracks };
    });
    // his own cage (issue #149): the same basalt cage, hanging empty on a chain from a crane on the
    // far rim of the chasm, high over the spot where he will fall. One mesh per material.
    {
      const g = new THREE.Group();
      add(g, cyl(1.6, 1.7, 0.4, 10, 0x2a2428), 0, 0.2, 0);
      add(g, cyl(1.6, 1.4, 0.4, 10, 0x2a2428), 0, 3.2, 0);
      add(g, cyl(0.3, 0.45, 0.35, 8, 0x2a2428), 0, 3.55, 0);
      for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; add(g, cyl(0.14, 0.18, 3, 5, 0x3a3236), Math.cos(a) * 1.45, 1.7, Math.sin(a) * 1.45); }
      mergeGroup(g);
      S.hangCage = g; group.add(g);
      const chainGeo = new THREE.CylinderGeometry(0.08, 0.08, 1, 6, 1, true); chainGeo.translate(0, 0.5, 0);
      S.chain = new THREE.Mesh(chainGeo, H.mat(0x5a5258, { metalness: 0.6, roughness: 0.4 }));
      S.chain.userData.noCast = true; group.add(S.chain);
      // the crane: a post on the far rim and a beam out over the chasm (static, merged with the scenery)
      const cr = new THREE.Group(), gs = HANG.anchorS, gl = HANG.anchorL, gh = terrainH(gs, gl);
      const reach = dist(gs, gl, HANG.s, HANG.l), top = HANG.anchorH - gh;
      add(cr, cyl(0.7, 0.95, top + 0.6, 8, 0x2a2228), 0, (top + 0.6) / 2, 0);
      add(cr, box(0.8, 0.8, reach + 1.2, 0x2a2228), 0, top + 0.4, reach / 2 - 0.2);
      const strut = add(cr, box(0.45, 0.45, 4.2, 0x2a2228), 0, top - 1.2, 1.4); strut.rotation.x = -Math.PI / 4;
      add(cr, cyl(0.35, 0.35, 0.9, 8, 0x3a3236), 0, top, reach);
      placeAt(cr, gs, gl, gh, HANG.s, HANG.l);
      group.add(cr);
      S.craneTip = new V3(0, top - 0.1, reach).applyQuaternion(cr.quaternion).add(cr.position);   // in the group's frame, as the cage
    }
    // the stone slabs the big ape lifts, with coins under each
    S.slabMeshes = L.slabs.map(sl => {
      const g = new THREE.Group();
      add(g, box(3, 0.6, 3, 0x4a4246), 0, 0.3, 0);
      group.add(put(g, sl.s, sl.l, terrainH(sl.s, sl.l)));
      return g;
    });
    for (const sl of L.slabs) for (let k = 0; k < 3; k++) { const co = makeCoin(sl.s - 0.9 + k * 0.9, sl.l + (k === 1 ? 0.6 : -0.4), terrainH(sl.s, sl.l), "slab"); co.hidden = true; }
    // the shaded crater: dark until the brother lights it; three mushrooms, one of them guards from fire
    S.shade = new THREE.Mesh(new THREE.CircleGeometry(LAYOUT.shade.r + 0.8, 24), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.72, depthWrite: false }));
    S.shade.rotation.x = -Math.PI / 2;
    const shg = new THREE.Group(); shg.add(S.shade); group.add(put(shg, L.shade.s, L.shade.l, terrainH(L.shade.s, L.shade.l) + 0.25));
    S.lightCone = glowMesh(new THREE.ConeGeometry(4.5, 7, 16, 1, true), 0xfff0a0, 0);
    S.lightCone.geometry.translate(0, -3.5, 0);
    group.add(S.lightCone);
    S.shroomMeshes = L.shrooms.map((m, i) => {
      const g = new THREE.Group();
      add(g, cyl(0.15, 0.2, 0.7, 8, 0xf0e8d8), 0, 0.35, 0);
      const cap = add(g, new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), H.mat(i === L.fireShroom ? 0xff6a20 : 0xd04040, { emissive: i === L.fireShroom ? 0xff4010 : 0x401010, emissiveIntensity: 0.6, flatShading: false })), 0, 0.65, 0);
      add(cap, ball(0.1, 0xffffff, null, 6, 4), 0.25, 0.3, 0.1); add(cap, ball(0.08, 0xffffff, null, 6, 4), -0.2, 0.35, -0.15);
      group.add(put(g, m.s, m.l, terrainH(m.s, m.l)));
      return g;
    });
    S.mark = glowMesh(new THREE.TorusGeometry(0.8, 0.08, 6, 20), 0xffe060, 0.9); S.mark.rotation.x = Math.PI / 2;
    const mk = new THREE.Group(); mk.add(S.mark); S.markG = mk; group.add(mk);
    // the fire mushroom once the dinosaur has pulled it over the lava (and when it grows back)
    S.fireShroom = new THREE.Group();
    add(S.fireShroom, cyl(0.15, 0.2, 0.7, 8, 0xf0e8d8), 0, 0.35, 0);
    add(S.fireShroom, new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), H.mat(0xff6a20, { emissive: 0xff4010, emissiveIntensity: 0.9, flatShading: false })), 0, 0.65, 0);
    add(S.fireShroom, glowMesh(new THREE.SphereGeometry(0.9, 10, 8), 0xff8030, 0.25), 0, 0.7, 0);
    group.add(S.fireShroom);
    // the ring of fire around the villain in the last round, and the hero's fire shield
    // the flames fade upward: vertex colours from yellow at the ground to deep red at the top
    const rg = ringGeo(L.arena.s, L.arena.l, L.fireRing, 0, 3.2, 64), rc = [];
    for (let i = 0; i < rg.attributes.position.count; i++) rc.push(...(i % 2 ? [0.85, 0.12, 0.02] : [1, 0.8, 0.2]));
    rg.setAttribute("color", new THREE.Float32BufferAttribute(rc, 3));
    S.fireRing = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }));
    S.fireRing.userData.noCast = true; group.add(S.fireRing);
    S.shield = glowMesh(new THREE.SphereGeometry(1.15, 16, 12), 0xffa040, 0.3); group.add(S.shield);
    // the shockwave ring (rebuilt each frame while it runs) and the fire breath
    S.waveMesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xffd080, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    S.waveMesh.frustumCulled = false; S.waveMesh.userData.noCast = true; group.add(S.waveMesh);
    S.flames = [];
    for (let k = 0; k < 10; k++) { const f = glowMesh(kitGeometry("flame", () => new THREE.SphereGeometry(0.6, 10, 8)), k % 2 ? 0xff5010 : 0xffb030, 0.85); group.add(f); S.flames.push(f); }
    // paint balls
    S.ballMeshes = [];
    for (let k = 0; k < 4; k++) {
      const g = new THREE.Group();
      add(g, new THREE.Mesh(kitGeometry("pball", () => new THREE.SphereGeometry(0.7, 14, 10)), H.mat(0xb040ff, { emissive: 0x6010c0, emissiveIntensity: 0.5, flatShading: false })), 0, 0.7, 0);
      group.add(g); S.ballMeshes.push(g);
    }
    // the rainbow road home the young villain paints at the end
    S.road = [0xff4040, 0xffd040, 0x40c0ff].map((col, k) => {
      const pts = [];
      for (let i = 0; i <= 24; i++) { const t = i / 24; pts.push(localPos(L.edge.s - 2 + t * 22, -1 + k * 1 + t * 48, 1.5 + Math.sin(t * Math.PI * 0.9) * 22 + t * 26)); }   // off to the side, away from the citadel
      const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.45, 6, false), new THREE.MeshBasicMaterial({ color: col }));
      m.userData.noCast = true; group.add(m); return m;
    });
  }
  // a vertical ribbon around a centre (shockwave, fire ring), following the ground
  function ringGeo(cs, cl, r, h0, h1, n) {
    const pos = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const a = i / n * Math.PI * 2, s = cs + Math.cos(a) * r, l = cl + Math.sin(a) * r, g = terrainH(s, l);
      localPos(s, l, g + h0).toArray(pos, pos.length); localPos(s, l, g + h1).toArray(pos, pos.length);
    }
    for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    return g;
  }

  // ---- characters ----
  function withModel(id, parent, keep, opts) {
    const stand = new THREE.Group(); stand.name = "stand-in";
    for (const c of parent.children.slice()) if (!keep.includes(c)) stand.add(c);
    parent.add(stand);
    return Models.load(id, parent, stand, opts);
  }
  // the young villain built in code (js/characters.js), with a splash of paint that covers his eyes when a ball comes back
  function makeJr() {
    const v = Characters.youngVillain();
    const paint = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), new THREE.MeshBasicMaterial({ color: 0xb040ff }));
    paint.position.set(0, 0.08, 0.2); paint.scale.set(1.35, 0.6, 0.55); paint.visible = false;
    v.head.add(paint);
    return { g: v.g, brush: v.brush, tip: v.tip, paint };
  }
  function makeBowserStand() {
    const g = new THREE.Group();
    add(g, ball(1.35, 0x2f9a3a), 0, 1.9, -0.35).scale.set(1, 1.05, 0.9);
    add(g, ball(1.1, 0xe8c26a), 0, 1.7, 0.35);
    add(g, ball(0.8, 0xe8c26a), 0, 3.25, 0.55);
    for (const x of [-0.45, 0.45]) { add(g, cyl(0.35, 0.4, 0.9, 8, 0xe8c26a), x * 1.6, 0.45, 0); add(g, new THREE.Mesh(kitGeometry("horn", () => new THREE.ConeGeometry(0.14, 0.6, 6)), kitMaterial(0xf7f1dc)), x, 3.95, 0.4).rotation.z = -x * 0.8; }
    add(g, new THREE.Mesh(kitGeometry("hair", () => new THREE.ConeGeometry(0.5, 0.9, 6)), kitMaterial(0xe0442c)), 0, 3.9, 0.05).rotation.x = -0.6;
    return g;
  }
  let jr = null, bowser = null;
  const attackMarks = [], attackOrbs = [];
  let rainMarkGeometry, crackMarkGeometry;
  const friends = {};
  function buildCharacters() {
    jr = makeJr(); jr.model = withModel("bowserjr", jr.g, [jr.brush]); group.add(jr.g);
    bowser = new THREE.Group(); const bi = new THREE.Group(); bowser.add(bi); bi.add(makeBowserStand());
    bowser.inner = bi; bowser.model = withModel("bowser", bi, []);
    S.mouthGlow = add(bowser, glowMesh(new THREE.SphereGeometry(0.6, 10, 8), 0xff6020, 0), 0, 3.1, 1.2);
    S.dizzy = add(bowser, new THREE.Group(), 0, 4.6, 0);
    for (let k = 0; k < 3; k++) add(S.dizzy, glowMesh(new THREE.OctahedronGeometry(0.25, 0), 0xffe060, 0.9), Math.cos(k * 2.1) * 0.9, 0, Math.sin(k * 2.1) * 0.9);
    group.add(bowser);
    rainMarkGeometry = new THREE.RingGeometry(0.82, 1, 28);
    rainMarkGeometry.rotateX(-Math.PI / 2);
    const fault = new THREE.Shape();
    fault.moveTo(0.1, -1);
    fault.lineTo(-0.34, -0.48); fault.lineTo(0.11, -0.24);
    fault.lineTo(-0.12, 0.08); fault.lineTo(-0.72, 0.43);
    fault.lineTo(-0.06, 0.29); fault.lineTo(0.27, 0.59);
    fault.lineTo(-0.06, 1); fault.lineTo(0.17, 1);
    fault.lineTo(0.47, 0.58); fault.lineTo(0.14, 0.16);
    fault.lineTo(0.71, -0.13); fault.lineTo(0.26, -0.04);
    fault.lineTo(0.39, -0.3); fault.lineTo(-0.08, -0.5);
    fault.lineTo(0.28, -1); fault.closePath();
    crackMarkGeometry = new THREE.ShapeGeometry(fault);
    crackMarkGeometry.rotateX(-Math.PI / 2);
    const core = new THREE.IcosahedronGeometry(0.37, 1);
    for (let i = 0; i < 6; i++) {
      const mark = new THREE.Mesh(rainMarkGeometry, new THREE.MeshBasicMaterial({ color: 0xffbc64,
        side: THREE.DoubleSide, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
      mark.visible = false; group.add(mark); attackMarks.push(mark);
      if (i < 4) {
        const orb = new THREE.Mesh(core, new THREE.MeshBasicMaterial({ color: 0xff8028 }));
        orb.visible = false; group.add(orb); attackOrbs.push(orb);
      }
    }
    // the friends are built in code (js/characters.js); an installed model shows instead where there is one
    const mk = (id, stand) => { const g = new THREE.Group(); g.add(stand); g.model = withModel(id, g, []); group.add(g); return g; };
    const bro = Characters.brother({ height: 1.8, lantern: true, lit: true });
    friends.luigi = mk("luigi", bro.g);
    friends.yoshi = mk("yoshi", Characters.dinosaur().g);
    friends.toad = mk("toad", Characters.mushroomFriend().g);
    // the big ape's arms stand up by default (holding the beam on star 2): in the cage, and
    // walking out of it, they hang down as on star 2 once he lets go of the beam
    const ape = Characters.bigApe();
    ape.arms.forEach((a, i) => { a.rotation.z = (i ? -1 : 1) * 2.8; });
    friends.dk = mk("dk", ape.g);
    S.tongue = Characters.tongue(friends.yoshi); friends.yoshi.add(S.tongue.g);   // it comes out of the mouth, under the round nose
  }

  function makeMaterials() {
    coinMat = H.mat(0xffd84a, { emissive: 0xffa020, emissiveIntensity: 0.6, roughness: 0.3, metalness: 0.5, flatShading: false });
  }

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
      const bg = new THREE.BufferGeometry(); bg.setAttribute("position", new THREE.BufferAttribute(pos, 3)); bg.setAttribute("normal", new THREE.BufferAttribute(nrm, 3)); bg.computeBoundingSphere();
      group.add(new THREE.Mesh(bg, mat));
    }
  }

  // one mesh per material for a group of kit parts that moves as one (the hanging cage)
  function mergeGroup(g) {
    g.updateMatrixWorld(true);
    const byMat = new Map();
    for (const o of g.children.slice()) {
      if (!o.isMesh) continue;
      const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      geo.applyMatrix4(o.matrix);
      if (!byMat.has(o.material)) byMat.set(o.material, []);
      byMat.get(o.material).push(geo); g.remove(o);
    }
    for (const [mat, geos] of byMat) {
      let n = 0; for (const q of geos) n += q.attributes.position.count;
      const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3);
      let k = 0;
      for (const q of geos) { pos.set(q.attributes.position.array, k * 3); nrm.set(q.attributes.normal.array, k * 3); k += q.attributes.position.count; q.dispose(); }
      const bg = new THREE.BufferGeometry(); bg.setAttribute("position", new THREE.BufferAttribute(pos, 3)); bg.setAttribute("normal", new THREE.BufferAttribute(nrm, 3)); bg.computeBoundingSphere();
      g.add(new THREE.Mesh(bg, mat));
    }
  }

  function build(p, grp, helpers) {
    planet = p; group = grp; H = helpers;
    makeMaterials();
    buildStrip();
    for (const d of DITCH) for (const side of [-1, 1]) buildStrip(d, side);
    buildLava();
    if (FX.jungle) buildRocks(H.rng(4242));
    if (FX.islands) buildScenery();
    if (FX.volcano) buildVolcanoes();
    buildProps();
    for (const c of LAYOUT.shoreCoins) makeCoin(c[0], c[1], terrainH(c[0], c[1]));
    buildCharacters();
    const keep = [S.shrine, jr.g, bowser, S.hangCage, S.chain, S.markG, S.fireShroom, S.shield, S.waveMesh, S.fireRing, S.reflection, S.wall, S.lightCone]
      .concat(S.bridgeMeshes, S.cageMeshes.map(c => c.g), S.slabMeshes, S.shroomMeshes, S.flames, S.ballMeshes, S.road, coins.map(c => c.holder), Object.values(friends));
    if (FX.merge) mergeStatic(keep);
  }

  // ============================================================
  // runtime
  // ============================================================
  function reset({ newJourney = false } = {}) {
    if (newJourney) ledgeSeen = false;
    S.t = 0; S.splits = []; S.cp = 0; S.hints = {}; S.coins = 0; S.slabCoins = 0; bridgeHelp.reset();
    S.hasDeflect = false; S.hasDash = false;
    S.fake = LAYOUT.bridges.map(() => ({ gone: false, t: 0, steps: 0 }));
    S.wrongBridges = 0;
    S.jr = { phase: "slope", state: "idle", t: 0, hp: 3, s: LAYOUT.slope.jr.s, l: LAYOUT.slope.jr.l, h: 0, blind: 0 };
    S.balls = [];
    S.bowser = { state: "off", t: 0, s: LAYOUT.arena.s, l: LAYOUT.arena.l, ts: 0, tl: 0, ds: 0, dl: 0, left: 0, rage: 0, attack: 0, fireA: 0, fireFrom: 0, fireTo: 0 };
    S.wave = null;
    S.hazard = null;
    clearAttackMarks();
    S.caged = false; S.cages = LAYOUT.cages.map(() => "none");   // none | locked | cracked | open
    S.freed = {}; S.friendT = {}; S.friendAt = {}; S.atWork = {}; S.met = {}; S.leapt = {}; Mates.clear();
    S.lit = false; S.marked = false; S.delivered = false; S.shroomBack = 0; S.shroomTaken = false;
    S.slabsUp = 0; S.dkT = 0;
    S.shieldT = 0; S.final = false; S.beaten = false; S.beatenT = 0; S.burnT = -1; S.burnPuff = 0; S.kick = null; if (env && env.P) env.P.cine = null;
    S.hanging = false; S.saved = false; S.savedT = 0; S.won = false; S.thanked = false;
    S.fate = null; S.soot = 0; S.jrFace = null;
    S.introT = -1; S.capture = null;
    for (const b of bridgeSolids) b.gone = false;
    wallSolid.gone = false;
    for (const c of cageSolids) c.gone = true;
    for (const c of slabSolids) c.gone = false;
    for (const c of coins) { c.taken = false; c.hidden = c.tag === "slab"; c.holder.visible = !c.hidden; }
    if (group) {
      S.bridgeMeshes.forEach(m => { m.visible = true; m.scale.setScalar(1); });
      S.reflection.visible = true;
      S.wall.visible = true;
      S.cageMeshes.forEach(c => { c.g.visible = false; c.g.scale.set(1, 1, 1); c.cracks.material.opacity = 0; });
      S.slabMeshes.forEach((m, i) => { m.visible = true; put(m, LAYOUT.slabs[i].s, LAYOUT.slabs[i].l, terrainH(LAYOUT.slabs[i].s, LAYOUT.slabs[i].l)); });
      S.shroomMeshes.forEach(m => { m.visible = false; });
      S.shade.material.opacity = 0.72; S.lightCone.material.opacity = 0;
      S.markG.visible = false; S.fireShroom.visible = false; S.fireRing.visible = false; S.shield.visible = false;
      S.waveMesh.visible = false; S.flames.forEach(f => { f.visible = false; }); GameFx.flameClear(); GameFx.fireballClear(); S.ballMeshes.forEach(b => { b.visible = false; });
      S.road.forEach(r => { r.visible = false; r.geometry.setDrawRange(0, 0); });
      S.mouthGlow.material.opacity = 0; S.dizzy.visible = false;
      S.glove.visible = true; S.gloveHalo.visible = true;
      jr.paint.visible = false; jr.g.visible = true; jr.g.scale.setScalar(1);
      jr.brush.visible = true; jr.brush.rotation.set(0, 0, 0);
      placeAt(jr.g, S.jr.s, S.jr.l, terrainH(S.jr.s, S.jr.l), S.jr.s, 0);
      bowser.visible = false; bowser.scale.setScalar(1); bowser.inner.rotation.set(0, 0, 0); bowser.inner.scale.set(1, 1, 1); bowser.inner.position.y = 0;
      placeCage(HANG.high, 0);                                  // his own cage hangs empty, high over the chasm
      // the friends stand together at the landing, looking into the crater
      const spots = { luigi: [2, -3], yoshi: [1, 3.2], toad: [3.5, 1.4], dk: [-1, -5.5] };
      for (const k in friends) { friends[k].visible = true; S.friendAt[k] = { s: spots[k][0], l: spots[k][1] }; placeFriend(k, 20, 0); }
      S.tongue.set(0);
    }
  }
  function placeFriend(k, fs, fl) { const a = S.friendAt[k]; placeAt(friends[k], a.s, a.l, floorAt(a.s, a.l, 2), fs, fl); }
  function walkFriend(k, ts, tl, dt, speed, fs, fl) {
    const a = S.friendAt[k], d = dist(a.s, a.l, ts, tl), step = Math.min(d, (speed || 5) * dt);
    if (d > 1e-3) { a.s += (ts - a.s) / d * step; a.l += (tl - a.l) / d * step; }
    const hop = d > 0.05 ? Math.abs(Math.sin(S.t * 10)) * 0.15 : 0;
    S.atWork[k] = d > 0.05;                                              // on his way: his body stays with his feet (crew)
    placeAt(friends[k], a.s, a.l, floorAt(a.s, a.l, 2) + hop, d > 0.05 ? ts : fs, d > 0.05 ? tl : fl);
    return d - step < 0.05;
  }

  // ---- free, with the hero (js/mates.js) ----
  // his work is done and he is at the hero's side
  const isMate = k => FX.mates && S.caged && !!S.freed[k] && !S.hanging && !S.fate && !S.beaten && !!S.met[k] && S.met[k].met === "done" &&
    (k === "dk" ? S.slabsUp >= LAYOUT.slabs.length : S.delivered && !S.pullT);
  // what a friend keeps away from: the villain or his ring of fire, a cage, a slab, the camera, the other
  // friends, the marks where fire will fall
  function keepOff(k) {
    const Bw = S.bowser, L = LAYOUT, out = [S.final && !S.beaten ? [L.arena.s, L.arena.l, L.fireRing + 1.2] : [Bw.s, Bw.l, 4.3], Mates.lens(coordsAt)];
    L.cages.forEach((c, i) => { if (S.cages[i] !== "open") out.push([c.s, c.l, 2.2]); });
    L.slabs.forEach((c, i) => { if (!slabSolids[i].gone) out.push([c.s, c.l, 2.1]); });
    for (const o in friends) if (o !== k && S.freed[o]) out.push([S.friendAt[o].s, S.friendAt[o].l, o === "dk" || k === "dk" ? 1.7 : 1.15]);
    if (S.hazard && (Bw.state === "rain" || Bw.state === "fissure")) for (const q of S.hazard.spots) if (!q.hit) out.push([q.s, q.l, S.hazard.kind === "rain" ? RAIN_RADIUS + 0.6 : CRACK_WIDTH + 0.9]);
    return out;
  }
  const MATE_BOX = [85, 128.4, -11.2, 12.6];                              // the arena, short of the lava channel and the chasm
  function putMate(k, r) {
    const a = S.friendAt[k];
    S.atWork[k] = r.on;
    placeAt(friends[k], a.s, a.l, floorAt(a.s, a.l, 2), r.fs, r.fl);
  }
  // just out of the cage he runs to the hero and they clap hands; then to his work. true: still at it
  function greetHero(k, dt, hs, hl) {
    const r = Mates.greet(k, friends[k], S.friendAt[k], { s: hs, l: hl }, S.met[k] || (S.met[k] = {}), dt, { box: MATE_BOX, avoid: S.final ? keepOff(k) : [] });
    if (r) putMate(k, r);
    return !!r;
  }
  function standWithHero(k, dt, hs, hl) {
    const Bw = S.bowser, a = S.friendAt[k], o = { box: MATE_BOX, avoid: keepOff(k) };
    if ((Bw.state === "snort" && Bw.t > 0.45) || Bw.state === "charge") {
      const d = dist(Bw.s, Bw.l, Bw.ts, Bw.tl) || 1, on = Bw.state === "charge";
      o.charge = { s: Bw.s, l: Bw.l, ds: on ? Bw.ds : (Bw.ts - Bw.s) / d, dl: on ? Bw.dl : (Bw.tl - Bw.l) / d, on };
    }
    if (Bw.state === "breath") {                         // over the sweep of fire with a jump
      const w = (Bw.fireTo - Bw.fireFrom) / (1.5 - 0.15 * Bw.rage), by = Math.atan2(a.l - Bw.l, a.s - Bw.s) - Bw.fireA, when = Math.atan2(Math.sin(by), Math.cos(by)) / w;
      if (!S.leapt[k] && when > 0 && when < 0.3 && dist(a.s, a.l, Bw.s, Bw.l) < 2 + FLAME_REACH) { S.leapt[k] = true; Crew.event("leap", k); }
      o.stay = true;
    } else S.leapt[k] = false;
    putMate(k, Mates.company(k, friends[k], a, { s: hs, l: hl }, Bw, dt, o));
  }

  // ---- coins ----
  function takeCoin(c, ctx) {
    c.taken = true; c.holder.visible = false; S.coins++;
    if (c.tag === "slab") S.slabCoins++;
    env.P.coins = (env.P.coins || 0) + 1;
    ctx.Audio.collect();
    ctx.Particles.spawn(worldPos(c.s, c.l, c.h + 1), 0xffd84a, 8, 2.5);
    if (env.P.coins % 10 === 0 && env.P.health < 3) { env.P.health++; ctx.cue("heart"); ctx.toast("10 מטבעות החזירו לכם לב!", 1600); }
    if (c.tag === "slab" && S.slabCoins >= LAYOUT.dashCost && !S.hasDash) {
      S.hasDash = true; env.P.coins = Math.max(0, env.P.coins - LAYOUT.dashCost);
      if (!ctx.celebrateAbility("זינוק", "violet", 0xc99bff)) ctx.Audio.gate();
      split("dash");
      ctx.toast("9 מטבעות פתחו את יכולת הזינוק!", 2400);
      ctx.hint(ctx.isTouch ? "לחצו על קפיצה, שוב באוויר, ואז בפעם השלישית כדי שמריו יזנק קדימה!" : "לחצו על מקש הרווח, שוב באוויר, ואז בפעם השלישית כדי שמריו יזנק קדימה!", 8000);
    }
    env.refreshHud && env.refreshHud();
  }

  // ---- the shrine: 8 coins from the far shore buy the deflect punch ----
  function updateShrine(ctx, hs, hl) {
    if (S.hasDeflect) { S.glove.rotation.y += 0.02; return; }
    S.glove.rotation.y = S.t * 1.5; S.glove.position.y = 2.1 + Math.sin(S.t * 2) * 0.12;
    if (dist(hs, hl, LAYOUT.shrine.s, LAYOUT.shrine.l) > 2.2) return;
    if (S.coins >= LAYOUT.shrine.cost) {
      S.hasDeflect = true; env.P.coins = Math.max(0, env.P.coins - LAYOUT.shrine.cost);
      S.glove.visible = false; S.gloveHalo.visible = false;
      if (!ctx.celebrateAbility("אגרוף הדיפה", "blue", 0x80c0ff)) {
        ctx.Audio.gate();
        ctx.Particles.spawn(worldPos(LAYOUT.shrine.s, LAYOUT.shrine.l, 2.2), 0x80c0ff, 30, 4);
      }
      split("deflect");
      ctx.toast("אגרוף הדיפה!", 2200);
      ctx.hint("תנו אגרוף לכדור צבע רגע לפני שהוא פוגע בכם.\nהכדור יעוף בחזרה.", 8000);
      env.refreshHud && env.refreshHud();
    } else if (!S.shrineWarned || S.shrineWarned < S.t - 4) {
      S.shrineWarned = S.t;
      ctx.hint("כדי ללמוד אגרוף הדיפה צריך " + LAYOUT.shrine.cost + " מטבעות מהחוף הזה. אספתם " + S.coins + ".", 4000);
    }
  }

  // ---- the bridges: a fake one melts into paint under the hero, the young villain paints it again ----
  function updateBridges(dt, ctx, hs, hl, hh) {
    const L = LAYOUT;
    L.bridges.forEach((b, i) => {
      const f = S.fake[i], m = S.bridgeMeshes[i];
      if (i === L.realBridge) return;
      if (f.gone) {
        f.t += dt;
        m.scale.y = Math.max(0.01, 1 - f.t * 3);
        if (f.t > 5) { f.gone = false; f.t = 0; bridgeSolids[i].gone = false; m.visible = true; m.scale.y = 1; }
        return;
      }
      const on = hs > L.lake.s0 + 1.5 && hs < L.lake.s1 && Math.abs(hl - b.l) < L.bridgeHalf + 0.2 && Math.abs(hh - 0.35) < 0.3;
      if (on) {
        f.gone = true; f.t = 0; bridgeSolids[i].gone = true; S.wrongBridges++;
        ctx.Audio.tone(300, 0.3, "sawtooth", 0.1, 120);
        ctx.Particles.spawn(worldPos(hs, b.l, 0.4), 0xb050ff, 30, 4);
        ctx.toast("זה היה רק צבע!", 1600);
        bridgeHelp.miss(ctx);                         // Luigi saw it from the rim (issue #154)
      }
    });
  }

  // ---- paint balls ----
  function spawnBall(s, l, ds, dl, speed, kind) {
    if (S.balls.length >= S.ballMeshes.length) return;
    S.balls.push({ s, l, ds, dl, speed, kind, back: false, t: 0 });
  }
  function updateBalls(dt, ctx, hs, hl, hh) {
    for (let i = S.balls.length - 1; i >= 0; i--) {
      const b = S.balls[i];
      b.t += dt;
      let gone = false;
      if (b.back) {                                       // flying back to the young villain in an arc
        const k = Math.min(1, b.t / 0.7), J = S.jr;
        b.ps = b.fs + (J.s - b.fs) * k; b.pl = b.fl + (J.l - b.fl) * k;
        b.ph = b.fh + (J.h + 1.4 - b.fh) * k + Math.sin(k * Math.PI) * 3;
        if (k >= 1) { gone = true; blindJr(ctx); }
      } else {
        b.s += b.ds * b.speed * dt; b.l += b.dl * b.speed * dt;
        b.ps = b.s; b.pl = b.l; b.ph = terrainH(b.s, b.l);
        if (dist(b.s, b.l, hs, hl) < 1.1 && hh - floorAt(hs, hl, hh) < 1.2) {
          ctx.hurt(away(hs, hl, b.s, b.l)); gone = true;
          ctx.Particles.spawn(worldPos(b.s, b.l, b.ph + 0.7), 0xb040ff, 18, 3);
        }
        // it rolled past him: the young villain stamps his feet (js/crew.js)
        const by = (hs - b.s) * b.ds + (hl - b.l) * b.dl;
        if (!gone && !b.past && by < -0.6 && dist(b.s, b.l, hs, hl) < 5) { b.past = true; Crew.event("missed", "jr"); }
        if (b.t > 6 || Math.abs(b.l) > 26 || lavaDepth(b.s, b.l) > 0.5) gone = true;
      }
      if (gone) S.balls.splice(i, 1);
    }
    S.ballMeshes.forEach((m, k) => {
      const b = S.balls[k];
      m.visible = !!b;
      if (b) { put(m, b.ps, b.pl, b.ph); m.children[0].rotation.x += dt * (b.back ? -6 : 8); }
    });
  }
  function deflect(b, ctx, up, fwd) {
    b.back = true; b.t = 0; b.fs = b.ps; b.fl = b.pl; b.fh = b.ph;
    ctx.Audio.tone(900, 0.15, "square", 0.12, 1500); ctx.shake(0.15);
    Dust.impact(worldPos(b.ps, b.pl, b.ph + 0.7), up, fwd, 1);
  }

  // ---- the young villain ----
  function blindJr(ctx) {
    const J = S.jr;
    J.state = "blind"; J.t = 0; jr.paint.visible = true;
    Crew.event("stung", "jr"); Crew.event("beat");
    ctx.Audio.tone(260, 0.5, "sawtooth", 0.12, 100);
    ctx.Particles.spawn(worldPos(J.s, J.l, J.h + 1.4), 0xb040ff, 24, 3);
    once("blind", ctx, "הצבע מכסה לו את העיניים! הוא מועד ונופל.\nזה הזמן לתת לו אגרוף!", 5000);
  }
  // ---- the scenes where the villains talk (issue #117) ----
  // Each line: who says it, the text, and the gestures of everyone in it while it is said:
  // jr, hero, friends: a gesture of js/characters.js or of the hero (index.html, HERO_GESTURES);
  // bowser: one of BOWSER_GESTURES. voice: true is a voice from out of sight (no tail on the bubble).
  // A gesture eases in over the first 0.35 s of its line while the one before eases out.
  // index.html's talkScene shows the bubbles, says the lines and waits for Next.
  const speakerOf = (who, ctx) => who === "bowser" || who === "bowserSmall" ? bowser : who === "jr" ? jr.g : who === "hero" ? ctx.hero : null;
  function talk(ctx, id, o) {
    let cur = null, last = {};
    const layer = (now, before, k) => (before && before !== now ? [[before, 1 - k]] : []).concat(now ? [[now, before === now ? 1 : k]] : []).filter(([, w]) => w > 0.001);
    const clear = () => {
      Characters.gesture(jr.g, []);
      for (const f in friends) Characters.gesture(friends[f], []);
      S.bowserGest = null; S.bowserJaw = false;
    };
    const played = ctx.talk(id, {
      score: o.score, heading: o.heading, text: o.text, color: o.color, flash: o.flash, start: o.start,
      lines: o.lines.map(L => ({ who: L.who, text: L.text, mood: L.mood, start: L.start, obj: L.voice ? null : () => speakerOf(L.who, ctx) })),
      act(i, t, dt) {
        const L = o.lines[i], k = smooth(0, 0.35, t);
        if (L !== cur) { last = cur || {}; cur = L; }
        Characters.gesture(jr.g, layer(L.jr, last.jr, k));
        for (const f in friends) Characters.gesture(friends[f], layer(L.friends, last.friends, k));
        ctx.heroGesture(layer(L.hero, last.hero, k).map(([name, w]) => ({ name, k: w })));
        S.bowserGest = L.bowser ? { [L.bowser]: 1 } : null;
        const big = L.who === "bowser" || L.who === "bowserSmall";
        S.bowserJaw = big && !L.voice && (Dialogue.talking === L.who || (typeof Story !== "undefined" && Story.speaking));
        if (L.jrFace) { const c = L.jrFace === "cage" ? { s: HANG.s, l: HANG.l } : coordsAt(ctx.P.pos); S.jrFace = c; placeAt(jr.g, S.jr.s, S.jr.l, S.jr.h, c.s, c.l); }
        if (S.fate && S.fate.phase === "hung") updateHung(dt);
        if (bowser.visible) poseBowser(dt);
        if (o.act) o.act(i, t, dt);
      },
      finish() { clear(); if (o.finish) o.finish(); },
      frame: o.frame
    });
    if (!played) { clear(); if (o.finish) o.finish(); }      // no scenes (?fx=-drama): the story goes straight on
    return played;
  }
  // the head of each speaker, and a shot of a face from the side of whoever it talks to
  const jrHead = () => jr.g.getWorldPosition(new V3()).addScaledVector(dirAt(S.jr.s, S.jr.l), 1.35);
  const heroHead = ctx => ctx.P.pos.clone().addScaledVector(ctx.P.up, 1.35);
  const bowserHead = () => { const p = bowser.getWorldPosition(new V3()), c = coordsAt(p); return p.addScaledVector(dirAt(c.s, c.l), 3.4 * bowser.scale.y); };
  // (the camera stays 1.5 over the ground there, so a rise in the crater does not hide the speaker)
  function faceShot(at, toward, back, height, side) {
    const up = at.clone().sub(center).normalize();
    const dir = GameShared.projectTangent(toward.clone().sub(at), up).normalize();
    const across = new V3().crossVectors(up, dir);
    return lift({ pos: at.clone().addScaledVector(dir, back).addScaledVector(up, height).addScaledVector(across, side), look: at.clone() });
  }
  // two speakers face to face, seen from beside the line between them: aim 0 looks at a, 0.5
  // between them; toward moves the camera along the line, toward b (a face turned to b shows)
  function sideShot(a, b, dist, height, toward, aim) {
    const look = a.clone().lerp(b, aim === undefined ? 0.5 : aim), up = look.clone().sub(center).normalize();
    const along = GameShared.projectTangent(b.clone().sub(a), up).normalize();
    const across = new V3().crossVectors(up, along);
    return lift({ pos: look.clone().addScaledVector(across, dist).addScaledVector(up, height).addScaledVector(along, toward || 0), look });
  }
  // the first of the shots whose line of sight passes no friend (the friends follow the hero into
  // the crater and would stand in front of him); the last one if every shot is blocked
  const _seg = new THREE.Line3(), _near = new V3(), _fp = new V3();
  function clearShot(shots) {
    for (const shot of shots) {
      _seg.set(shot.pos, shot.look);
      let free = true;
      for (const k in friends) {
        const f = friends[k];
        if (!f.visible) continue;
        f.getWorldPosition(_fp);
        const up = _fp.clone().sub(center).normalize(), big = k === "dk" ? 1.9 : 1.1;
        _fp.addScaledVector(up, big);
        _seg.closestPointToPoint(_fp, true, _near);
        if (_near.distanceTo(_fp) < big + 0.3 && _near.distanceTo(shot.look) > 0.8) { free = false; break; }
      }
      if (free) return shot;
    }
    return shots[shots.length - 1];
  }
  function lift(shot) {
    const c = coordsAt(shot.pos), floor = terrainH(c.s, c.l) + 1.5, h = heightAt(shot.pos);
    if (h < floor) shot.pos.addScaledVector(shot.pos.clone().sub(center).normalize(), floor - h);
    return shot;
  }
  // the hero turns to whoever he talks to
  function faceHero(ctx, at) {
    const f = GameShared.projectTangent(at.clone().sub(ctx.P.pos), ctx.P.up);
    if (f.lengthSq() > 1e-4) ctx.P.face.copy(f.normalize());
  }

  function revealJrLedge(ctx) {
    const J = S.jr;
    if (ledgeSeen || S.t < 4 || J.phase !== "slope" || Drama.locked) return;
    ledgeSeen = true;
    let brushRest;
    ctx.scene("jr-ledge", {
      score: "villain", heading: "ירח הכבשן", text: "באוזר ג׳וניור!",
      color: "violet", duration: 2, pauseWorld: true,
      start() {
        brushRest = jr.brush.rotation.clone();
        for (const k in friends) placeFriend(k, J.s, J.l);
        Characters.startle();
      },
      progress(k) {
        const twirl = smooth(.6, 1, k);
        jr.brush.rotation.x = brushRest.x - Math.sin(twirl * Math.PI) * 1.35;
        jr.brush.rotation.y = brushRest.y + twirl * Math.PI * 2;
      },
      finish() { jr.brush.rotation.copy(brushRest); },
      frame(k) {
        const look = worldPos(J.s, J.l, J.h + 1.6);
        if (k < .6) return ctx.subjectFrame(look, 7 - 2 * k / .6, 1.5, 2.2);
        const { P } = ctx;
        const toward = GameShared.projectTangent(look.clone().sub(P.pos), P.up);
        const across = new V3().crossVectors(toward, P.up);
        const pos = P.pos.clone().addScaledVector(toward, -4.8)
          .addScaledVector(across, 1.6).addScaledVector(P.up, 3.2);
        return { pos, look };
      }
    });
  }

  function updateJr(dt, ctx, hs, hl, hh) {
    const J = S.jr, L = LAYOUT;
    J.t += dt;
    if (J.phase === "slope") {
      // he stands on the ledge above the side slope and rolls paint balls across the path
      J.h = terrainH(J.s, J.l);
      placeAt(jr.g, J.s, J.l, J.h, hs, hl);
      const near = hs > 0 && hs < L.slope.s1;
      if (J.state === "idle" && near && J.t > 2.2) { J.state = "swing"; J.t = 0; J.lane = clamp(hs + 1.5, L.slope.s0 + 2, L.slope.s1 - 1); }
      if (J.state === "swing") {
        jr.brush.rotation.x = -1.6 * Math.sin(Math.min(1, J.t / 0.7) * Math.PI);
        if (J.t > 0.7) { J.state = "idle"; J.t = 0; spawnBall(J.lane, L.slope.from, 0, 1, 6.5, "slope"); ctx.Audio.fire(); }
      } else jr.brush.rotation.x = 0;
      if (hs > L.slope.s1 + 0.5) {
        J.phase = "fly"; J.state = "fly"; J.t = 0; J.fs = J.s; J.fl = J.l; J.fh = J.h;
        ctx.toast("באוזר ג׳וניור: ״ציירתי לכם גשרים. נו, תבחרו!״", 2400);
        ctx.cue("danger");
        once("bridges", ctx, "הוא צייר שלושה גשרים מעל הלבה…\nרק אחד מהם אמיתי. איזה?", 8000);
      }
      return;
    }
    if (J.phase === "fly") {                              // over the lava to his pillar
      const k = smooth(0, 3, J.t), P0 = L.pillar;
      J.s = J.fs + (P0.s - J.fs) * k; J.l = J.fl + (P0.l - J.fl) * k; J.h = J.fh + (P0.top - J.fh) * k + Math.sin(k * Math.PI) * 10;
      placeAt(jr.g, J.s, J.l, J.h, P0.s - 10, 0);
      if (k >= 1) { J.phase = "pillar"; J.state = "wait"; J.t = 0; }
      return;
    }
    if (J.phase === "pillar") {
      const P0 = L.pillar;
      if (J.state === "wait") {
        J.s = P0.s; J.l = P0.l; J.h = P0.top;
        placeAt(jr.g, J.s, J.l, J.h, hs, hl);
        jr.g.position.addScaledVector(jr.g.position.clone().normalize(), Math.abs(Math.sin(S.t * 4)) * 0.15);
        if (hs > 58 && S.hasDeflect) { J.state = "idle"; J.t = 0; split("fight1");
          // the young villain taunts the hero, and his father answers from the citadel (issue #117)
          const C = LAYOUT.citadel, onJr = t => { const k = smooth(0, 6, t); return { pos: worldPos(P0.s - 8.5 + k * 2, P0.l - 4 + 2 * k, P0.top + 2.7), look: worldPos(P0.s, P0.l, P0.top + 1.65) }; };
          talk(ctx, "pillar", {
            score: "danger", heading: "ירח הכבשן", text: "באוזר ג׳וניור", color: "violet",
            start() { faceHero(ctx, jrHead()); },
            lines: [
              { who: "jr", mood: "focus", text: "עברת?! הגשרים שלי היו יצירות אמנות!", jr: "fist" },
              { who: "hero", mood: "anger", text: "שכחת לצייר להם רצפה! איפה החברים?", hero: "point" },
              { who: "bowser", voice: true, text: "ג׳וניור! פחות דיבורים, יותר צבע!", jr: "up" },
              { who: "jr", mood: "focus", text: "אבא מסתכל! הפעם זה יהיה מושלם!", jr: "wave" }
            ],
            frame(i, t) {
              if (i === 1) return faceShot(heroHead(ctx), jrHead(), 4.2, 0.9, 1.4);
              if (i === 2) return { pos: worldPos(C.s - 22 + t * 0.6, -11, 13), look: worldPos(C.s, 0, 8) };
              return onJr(i === 3 ? 6 + t : t);
            },
            finish() { ctx.hint("חכו שהוא יניף את המכחול.\nתנו אגרוף לכדור הצבע רגע לפני שהוא פוגע בכם, כדי להדוף אותו בחזרה!", 9000); }
          }); }
        else if (hs > 58 && !S.hasDeflect) once("needDeflect", ctx, "באוזר ג׳וניור: ״הא! אגרופים לא עפים עד לכאן!״\nבמזבח שליד החוף אפשר לקנות משהו שיעזור לכם.", 6000);
        return;
      }
      if (J.state === "idle") {
        placeAt(jr.g, J.s, J.l, J.h, hs, hl);
        jr.brush.rotation.x = 0;
        if (J.t > 1.6 - 0.25 * (3 - J.hp) && S.balls.length === 0 && hs > 55) { J.state = "swing"; J.t = 0; J.aimL = clamp(hl, -6, 6); }
      } else if (J.state === "swing") {                  // the telegraph: the brush goes up and glows
        placeAt(jr.g, J.s, J.l, J.h, hs, hl);
        jr.brush.rotation.x = -2.2 * smooth(0, 0.8, J.t);
        if (J.t > 0.8) {
          J.state = "idle"; J.t = 0; jr.brush.rotation.x = 0;
          const s0 = P0.s - 2.6, ds = -1, dl = (J.aimL - P0.l) / 18;
          const n = Math.hypot(ds, dl);
          spawnBall(s0, P0.l, ds / n, dl / n, 6 + 0.6 * (3 - J.hp), "arena");
          ctx.Audio.fire();
        }
      } else if (J.state === "blind") {                   // off the pillar, dizzy on the ground
        const k = smooth(0, 0.6, J.t), Ld = L.jrLand;
        J.s = P0.s + (Ld.s - P0.s) * k; J.l = P0.l + (Ld.l - P0.l) * k; J.h = P0.top + (terrainH(Ld.s, Ld.l) - P0.top) * k + Math.sin(k * Math.PI) * 1.5;
        placeAt(jr.g, J.s, J.l, J.h, J.s + Math.cos(S.t * 6), J.l + Math.sin(S.t * 6));
        if (J.t > 4.2) { J.state = "climb"; J.t = 0; jr.paint.visible = false; }
      } else if (J.state === "hit") {
        placeAt(jr.g, J.s, J.l, J.h, hs, hl);
        if (J.t > 0.9) { J.state = "climb"; J.t = 0; jr.paint.visible = false; }
      } else if (J.state === "climb") {
        const k = smooth(0, 0.8, J.t), Ld = L.jrLand;
        J.s = Ld.s + (P0.s - Ld.s) * k; J.l = Ld.l + (P0.l - Ld.l) * k; J.h = terrainH(Ld.s, Ld.l) + (P0.top - terrainH(Ld.s, Ld.l)) * k + Math.sin(k * Math.PI) * 2;
        placeAt(jr.g, J.s, J.l, J.h, hs, hl);
        if (k >= 1) { J.state = "idle"; J.t = 0; }
      }
      return;
    }
    if (J.phase === "flee") {                             // off to the citadel, calling for his father
      const k = smooth(0, 3, J.t), C = L.citadel;
      placeAt(jr.g, J.fs + (C.s - J.fs) * k, J.fl * (1 - k), J.fh + 18 * Math.sin(k * Math.PI * 0.5) + k * 6, C.s, 0);
      if (k >= 1) { J.phase = "gone"; jr.g.visible = false; }
      return;
    }
    if (J.phase === "hang") updateEnding(dt, ctx, hs, hl, hh);
  }
  function hitJr(ctx, up, fwd) {
    const J = S.jr;
    J.hp--; J.state = "hit"; J.t = 0;
    Crew.event("stung", "jr"); Crew.event("beat");
    ctx.Audio.bossHit ? ctx.Audio.bossHit() : ctx.Audio.boom();
    ctx.shake(0.2);
    ctx.strike(worldPos(J.s, J.l, J.h + 0.8), true);      // knocked off his feet: the fight slows down (issue #90)
    Dust.impact(worldPos(J.s, J.l, J.h + 1), up, fwd, 1.2);
    if (J.hp <= 0) {
      J.phase = "flee"; J.t = 0; J.fs = J.s; J.fl = J.l; J.fh = J.h; jr.paint.visible = false;
      S.balls.length = 0;
      wallSolid.gone = true; S.wall.visible = false;
      split("jr");
      ctx.toast("באוזר ג׳וניור: ״זה לא הוגן! אבאאא!״", 2600);
      ctx.hint("קיר הצבע נעלם. משהו גדול מתקרב...", 5000);
      S.introT = 0;   // his father arrives at the other side of the crater
      const C = LAYOUT.citadel;
      ctx.scene("citadel", {
        score: "win", heading: "קיר הצבע נעלם", text: "הוא קורא לעבר המצודה",
        color: "warm", duration: 2.25, slow: [0.4, 0.3],
        frame: k => k < .43
          ? ctx.subjectFrame(jr.g.getWorldPosition(new V3()).addScaledVector(dirAt(J.s, J.l), 1.4), 8, 3, 4)
          : { pos: worldPos(C.s - 22, -11, 13), look: worldPos(C.s, 0, 8) }
      });
    } else ctx.toast(J.hp === 2 ? "פגעתם! נשארו עוד שתי פגיעות." : "עוד פגיעה אחת!", 1400);
    env.refreshHud && env.refreshHud();
  }

  // ---- the villain arrives: he breaks the rim and locks the friends in basalt cages ----
  function updateIntro(dt, ctx, hs, hl) {
    if (S.introT < 0 || S.caged) return;
    S.introT += dt;
    const t = S.introT, Bw = S.bowser, A = LAYOUT.arena;
    // the friends follow the hero across the real bridge to the crater
    const rl = LAYOUT.bridges[LAYOUT.realBridge].l;
    const taken = S.capture ? S.capture.i : -1;            // friends already thrown toward their cage stay out of the walk
    for (const k in friends) {
      if (LAYOUT.cages.findIndex(c => c.who === k) <= taken) continue;
      const a = S.friendAt[k];
      if (!a.path) a.path = [[16, rl], [44, rl], [84, 0], [88, (k === "dk" || k === "yoshi") ? 3 : -3]];
      let tgt = a.path[0];
      while (tgt && dist(a.s, a.l, tgt[0], tgt[1]) < 0.2 && a.path.length > 1) { a.path.shift(); tgt = a.path[0]; }
      walkFriend(k, tgt[0], tgt[1], dt, 22, A.s, 0);
    }
    if (t > 2.4 && Bw.state === "off") {
      Bw.state = "land"; Bw.t = 0; bowser.visible = true;
      ctx.Audio.roar();
      ctx.scene("boss-landing", {
        score: "boss", heading: "באוזר שמע את הקריאה", text: "שפת המכתש נשברת",
        color: "warm", duration: 2.25,
        frame: k => k < .65
          ? ctx.subjectFrame(bowser.getWorldPosition(new V3()).addScaledVector(dirAt(Bw.s, Bw.l), 2.7), 11, 3.6, -4)
          : { pos: worldPos(A.s - 12, A.l - 9, 8), look: worldPos(A.s, A.l, 2.1) }
      });
    }
    if (Bw.state === "land") {
      Bw.t += dt;
      const k = smooth(0, 1.2, Bw.t), C = LAYOUT.citadel;
      Bw.s = C.s + (A.s - C.s) * k; Bw.l = 0;
      placeAt(bowser, Bw.s, Bw.l, terrainH(Bw.s, 0) + Math.sin(k * Math.PI) * 22, hs, hl);
      if (k >= 1) {
        Bw.state = "speech"; Bw.t = 0;
        if (FX.drama) Characters.startle();
        ctx.Audio.boom(); ctx.shake(0.8);
        ctx.Particles.spawn(worldPos(A.s, A.l, 1), 0xff7a30, 50, 8);
        ctx.toast("באוזר שובר את שפת המכתש!", 2600);
        // the capture scene: it ends when the last cage closes
        const capture = () => {
          if (Bw.state !== "speech") return;
          Bw.state = "capture"; Bw.t = 0;
          S.capture = { i: -1, from: null };
          ctx.scene("boss-capture", {
            score: "danger", heading: "באוזר", text: "הוא לוכד את החברים שלכם!",
            color: "warm", duration: 30, complete: () => S.caged,
            finish: () => { if (!S.caged) lockCages(ctx); },
            frame: () => ({ pos: worldPos(A.s - 21, -13, 13), look: worldPos(A.s - 4, 0, 1.5) })
          });
        };
        // before it, queued after the landing shot: a father who came for his son (issue #117)
        talk(ctx, "boss-speech", {
          score: "boss", heading: "באוזר", text: "אבא של באוזר ג׳וניור", color: "warm",
          start() { faceHero(ctx, bowserHead()); },
          lines: [
            { who: "bowser", mood: "surprise", text: "מי הבריון שהרגיז את הילד שלי?!", bowser: "point", friends: "cower" },
            { who: "hero", mood: "anger", text: "בריון? הבן שלך פיזר את החברים שלי!", hero: "fist", bowser: "talk" },
            { who: "bowser", mood: "anger", text: "חברים? אני אוהב חברים. בכלובים! מו־הא־הא!", bowser: "laugh", friends: "cower" }
          ],
          frame(i, t) {
            const chest = bowserHead().addScaledVector(dirAt(Bw.s, Bw.l), -0.8);
            if (i === 0) return faceShot(chest, heroHead(ctx), 9 - 0.3 * t, 1.6, -3);
            if (i === 1) return clearShot([[6, 2.8, 0.5], [5, 1.6, -3], [5, 1.6, 3], [4, 4.2, 0]].map(([b, hh, sd]) => faceShot(heroHead(ctx), bowserHead(), b, hh, sd)));
            return faceShot(chest, heroHead(ctx), 11, 0.6, 4);
          },
          finish: capture
        });
      }
    }
    if (Bw.state === "capture") updateCapture(dt, ctx);
  }
  // ---- the capture: he stomps toward each friend in turn, the ground throws the friend
  // into the place of a cage, and the cage grows out of the ground around them ----
  const CAPTURE_LEAD = 1.2, CAPTURE_EACH = 1.6, CAPTURE_STOMP = 0.5, CAPTURE_FLY = 0.8, CAPTURE_GROW = 0.35;
  function updateCapture(dt, ctx) {
    const Bw = S.bowser, A = LAYOUT.arena, cp = S.capture;
    Bw.t += dt;
    const gnd = terrainH(Bw.s, Bw.l);
    bowser.inner.position.y = 0; bowser.inner.rotation.x = 0; bowser.inner.rotation.z = 0; bowser.inner.scale.set(1, 1, 1);
    if (Bw.t < CAPTURE_LEAD) {                          // a roar first, toward the friends
      placeAt(bowser, Bw.s, Bw.l, gnd, 88, 0);
      bowser.inner.rotation.x = -0.2 * Math.sin(Bw.t * 12);
      return;
    }
    const tt = Bw.t - CAPTURE_LEAD, i = Math.min(3, Math.floor(tt / CAPTURE_EACH)), p = tt - i * CAPTURE_EACH;
    const cage = LAYOUT.cages[i], who = cage.who, a = S.friendAt[who];
    if (cp.i !== i) {                                   // the next friend: remember where the flight starts
      if (cp.i >= 0) closeCage(cp.i, ctx);
      cp.i = i; cp.from = { s: a.s, l: a.l }; cp.stomped = false;
    }
    placeAt(bowser, Bw.s, Bw.l, gnd, cp.from.s, cp.from.l);
    if (p < CAPTURE_STOMP) {                            // he rears up...
      const k = p / CAPTURE_STOMP;
      bowser.inner.position.y = 0.9 * Math.sin(k * Math.PI * 0.5);
      bowser.inner.rotation.x = -0.3 * k;
      placeAt(friends[who], a.s, a.l, floorAt(a.s, a.l, 2) + Math.abs(Math.sin(p * 30)) * 0.08, Bw.s, Bw.l);   // the friend shakes
      return;
    }
    if (!cp.stomped) {                                  // ...and stomps: the ground under the friend bursts
      cp.stomped = true;
      ctx.Audio.boom(); ctx.shake(0.35);
      GameFx.debris(worldPos(a.s, a.l, 0.3), 0x3a3436, 14, 6, 1.1);
      ctx.Particles.spawn(worldPos(a.s, a.l, 0.5), 0xff7a30, 18, 5);
    }
    const k = clamp((p - CAPTURE_STOMP) / CAPTURE_FLY, 0, 1), e = smooth(0, 1, k);
    a.s = cp.from.s + (cage.s - cp.from.s) * e; a.l = cp.from.l + (cage.l - cp.from.l) * e;
    const h = terrainH(a.s, a.l) + 0.25 + Math.sin(k * Math.PI) * 6;
    placeAt(friends[who], a.s, a.l, h, cage.s + (cage.s - cp.from.s), cage.l + (cage.l - cp.from.l));
    const grow = smooth(CAPTURE_STOMP + CAPTURE_FLY - 0.15, CAPTURE_STOMP + CAPTURE_FLY - 0.15 + CAPTURE_GROW, p);
    const g = S.cageMeshes[i].g;
    if (grow > 0) { g.visible = true; g.scale.set(1, Math.max(0.01, grow), 1); }
    if (i === 3 && p >= CAPTURE_EACH) lockCages(ctx);
  }
  function closeCage(i, ctx, quiet) {
    const c = LAYOUT.cages[i];
    S.cageMeshes[i].g.visible = true; S.cageMeshes[i].g.scale.set(1, 1, 1);
    S.friendAt[c.who] = { s: c.s, l: c.l };
    if (quiet) return;
    ctx.Audio.boom(); ctx.shake(0.25);
    GameFx.debris(worldPos(c.s, c.l, 3.2), 0x3a3436, 8, 4, 0.8);
  }
  // the end of the capture (or a skip): every friend in a closed cage, the fight begins
  function lockCages(ctx) {
    if (S.caged) return;
    const Bw = S.bowser;
    const from = S.capture ? Math.max(0, S.capture.i) : 0;   // one sound, even when a skip closes several at once
    for (let i = from; i < LAYOUT.cages.length; i++) closeCage(i, ctx, i > from);
    S.capture = null;
    S.caged = true; split("bowser");
    LAYOUT.cages.forEach((c, i) => { S.cages[i] = "locked"; cageSolids[i].gone = false; S.cageMeshes[i].g.visible = true; S.cageMeshes[i].g.scale.set(1, 1, 1); S.friendAt[c.who] = { s: c.s, l: c.l }; });
    Bw.state = "roar"; Bw.t = 0; bowser.inner.position.y = 0; bowser.inner.rotation.x = 0; bowser.inner.rotation.z = 0; bowser.inner.scale.set(1, 1, 1);
    ctx.Audio.roar();
    ctx.hint("הוא כלא את החברים שלכם בכלובי בזלת!\nעמדו מול כלוב וקפצו הצידה כשהוא מסתער.\nאחר כך שברו את הכלוב באגרוף עוצמה.", 11000);
    env.refreshHud && env.refreshHud();
  }

  // ---- the fight with the villain ----
  // Even a player who cracks every cage on the first try sees both new attacks.
  const SLAM_UP = 0.4, SLAM_HIGH = 4;                  // the slam: seconds rising (of 0.6), and how high
  // A thrown body: it slows as it climbs (gravity), then he drives himself down, faster than he rose.
  function slamHeight(t) {
    if (t < SLAM_UP) { const u = t / SLAM_UP; return SLAM_HIGH * (1 - (1 - u) * (1 - u)); }
    const v = Math.min(1, (t - SLAM_UP) / (0.6 - SLAM_UP));
    return SLAM_HIGH * (1 - v * v);
  }
  const FLAME_SPEED = 26, FLAME_REACH = 9.6;          // how fast the fire travels out of his mouth, and how far
  // The stream of fire (js/effects.js draws it, issue #94): 9 points from his mouth (3 up, 1.2 ahead) down to
  // the ground about 5.5 ahead and on along it to the tip of the reach, in the direction he blows now.
  // Returns false when the effect is switched off (?fx=-flame): the old balls show instead.
  const _mouth = new V3();
  const flameGround = Array.from({ length: 9 }, () => new V3());
  const flameSpine = Array.from({ length: 9 }, () => new V3()), _fSide = new V3(), _fUp = new V3();
  function blowFlame(Bw, a, power, dt) {
    const gnd = terrainH(Bw.s, Bw.l), tip = 1.4 + FLAME_REACH;
    for (let i = 0; i < 9; i++) {
      const r = 1.2 + (tip - 1.2) * i / 8, s = Bw.s + Math.cos(a) * r, l = Bw.l + Math.sin(a) * r;
      const down = smooth(1.2, 5.5, r);
      const h = terrainH(s, l);
      flameSpine[i].copy(worldPos(s, l, (gnd + 3) * (1 - down) + (h + 0.6) * down));
      flameGround[i].copy(worldPos(s, l, h + 0.06));
    }
    dirAt(Bw.s, Bw.l, _fUp);
    _fSide.subVectors(flameSpine[8], flameSpine[0]).cross(_fUp).normalize();
    return GameFx.flame(flameSpine, _fSide, _fUp, power, dt, FLAME_SPEED, flameGround);
  }
  const CHARGE_ACCEL = 0.45, CHARGE_BRAKE = 2.2;      // seconds to top speed, units of braking at the end of a charge
  const ATTACKS = ["snort", "inhale", "snort", "rain", "snort", "fissure", "snort", "crouch"];
  const RAIN_RADIUS = 2.4, CRACK_WIDTH = 1.35;
  function clearAttackMarks() {
    for (const m of attackMarks) m.visible = false;
    for (const m of attackOrbs) m.visible = false;
  }
  function startHazard(kind, ctx, hs, hl) {
    const Bw = S.bowser;
    const p = worldPos(Bw.s, Bw.l, terrainH(Bw.s, Bw.l) + 2);
    if (kind === "rain") {
      const s = clamp(hs, 88, 124), l = clamp(hl, -23, 23);
      const spots = [[0, 0], [-3.8, -1], [2.6, 3.3], [2.6, -3.3]]
        .map(([ds, dl], i) => ({ s: s + ds, l: l + dl, at: 1.36 + i * 0.18 }));
      S.hazard = { kind, spots, end: 2.2 };
      ctx.Audio.effect("fireWindup", { pos: p });
      once("rain", ctx, "גשם של אש! רוצו החוצה מהעיגולים הזוהרים.", 4200);
    } else {
      const a = Math.atan2(hl - Bw.l, hs - Bw.s);
      const reach = clamp(dist(hs, hl, Bw.s, Bw.l) + 2, 8, 34);
      const spots = Array.from({ length: 6 }, (_, i) => {
        const r = reach * (i + 0.8) / 6;
        return { s: Bw.s + Math.cos(a) * r, l: Bw.l + Math.sin(a) * r, at: 1.15 + i * 0.102, angle: a };
      });
      S.hazard = { kind, spots, end: 2.1, a, reach };
      once("fissure", ctx, "האדמה נסדקת! זוזו הצידה, הרחק מהסדק הזוהר.", 4700);
    }
  }
  const _orbAt = new V3();
  function updateHazard(ctx, hs, hl, hh, dt) {
    const Bw = S.bowser, hazard = S.hazard, t = Bw.t;
    const rain = hazard.kind === "rain";
    const origin = worldPos(Bw.s, Bw.l, terrainH(Bw.s, Bw.l) + 1.5);
    if (rain && !hazard.launched && t >= 0.58) {
      hazard.launched = true;
      ctx.Audio.fire({ pos: origin, force: 1, duration: 0.95 });
    }
    if (!rain) {
      // Three increasing stomps. The third sends the crack down its marked path.
      const times = [0.24, 0.64, 1.03], i = hazard.stomps || 0;
      if (i < times.length && t >= times[i]) {
        hazard.stomps = i + 1;
        ctx.Audio.effect("stomp", { pos: origin, force: 0.59 + i * 0.26 });
        ctx.shake(0.16 + i * 0.09);
      }
    }
    for (const [i, spot] of hazard.spots.entries()) {
      const { s, l } = spot, h = floorAt(s, l, 2), mark = attackMarks[i];
      mark.visible = t < spot.at + 0.22;
      if (mark.visible) {
        mark.geometry = rain ? rainMarkGeometry : crackMarkGeometry;
        put(mark, s, l, h + 0.1);
        const radius = rain ? RAIN_RADIUS : CRACK_WIDTH;
        mark.scale.set(radius, 1, rain ? radius : hazard.reach / 9);
        if (!rain) mark.rotateY(-spot.angle);
        mark.material.color.setHex(t >= spot.at ? 0xff5225 : 0xffb759);
        mark.material.opacity = t >= spot.at ? 0.8 : 0.48 + 0.33 * Math.sin(t * 16) ** 2;
      }
      if (rain) {
        const orb = attackOrbs[i], flight = clamp((t - 0.58) / (spot.at - 0.58), 0, 1);
        orb.visible = t >= 0.58 && t < spot.at;
        if (orb.visible) {
          const bs = Bw.s + (s - Bw.s) * flight, bl = Bw.l + (l - Bw.l) * flight;
          put(orb, bs, bl, h + 3 * (1 - flight) + 11 * Math.sin(flight * Math.PI));
          // a ball of fire with a trail of fire and smoke (issue #94); the old orange ball when that is off
          const fire = GameFx.fireball(orb.getWorldPosition(_orbAt), dirAt(bs, bl), dt || 1 / 60);
          orb.scale.set(fire ? 0.9 : 1.25, fire ? 0.9 : 1.7, fire ? 0.9 : 1.25);
          orb.material.color.setHex(fire ? 0xffe9a0 : 0xff8028);
        }
      }
      if (t >= spot.at && !spot.hit) {
        spot.hit = true;
        const pos = worldPos(s, l, h + 0.3);
        ctx.Audio.effect(rain ? "fire" : "stoneCrack", { pos, force: rain ? 0.78 : 0.57, duration: 0.43 });
        ctx.Particles.spawn(pos, rain ? 0xffa348 : 0xff6532, rain ? 18 : 13, rain ? 5.2 : 4.1);
      }
      if (!spot.hit || t > spot.at + 0.19 || S.shieldT > 0 || hh - floorAt(hs, hl, hh) > 1.75) continue;
      const ds = hs - s, dl = hl - l;
      const inside = rain ? Math.hypot(ds, dl) < RAIN_RADIUS :
        Math.abs(-ds * Math.sin(hazard.a) + dl * Math.cos(hazard.a)) < CRACK_WIDTH &&
        Math.abs(ds * Math.cos(hazard.a) + dl * Math.sin(hazard.a)) < hazard.reach / 9;
      if (inside) ctx.hurt(away(hs, hl, Bw.s, Bw.l), "fire");
    }
    if (t >= hazard.end || S.final) {
      clearAttackMarks();
      S.hazard = null;
      Bw.state = "idle"; Bw.t = 0;
    }
  }
  function bowserStep(Bw, ctx, distance, force) {
    Bw.stride = (Bw.stride || 0) + distance;
    if (Bw.stride < 1.9) return;
    Bw.stride %= 1.9; Bw.steps = (Bw.steps || 0) + 1;
    const pos = worldPos(Bw.s, Bw.l, terrainH(Bw.s, Bw.l));
    ctx.Audio.effect("step", { pos, surface: "ash", mass: 3.1, force });
    if (force > 1) bowserDust("step", Bw, Bw.s + Bw.ds, Bw.l + Bw.dl, Bw.steps % 2 ? 1 : -1);   // running steps kick up ash
    if (pos.distanceToSquared(ctx.P.pos) < 81) ctx.shake(0.09);
  }
  // Ash at his feet (issue #63): the shared Dust clouds, sized for his weight. No new mesh.
  function bowserDust(kind, Bw, toS, toL, foot) {
    if (typeof Dust === "undefined") return;
    const at = worldPos(Bw.s, Bw.l, terrainH(Bw.s, Bw.l)), up = dirAt(Bw.s, Bw.l);
    const fwd = GameShared.projectTangent(localPos(toS, toL, 0).sub(localPos(Bw.s, Bw.l, 0)), up);
    if (fwd.lengthSq() < 1e-6) fwd.copy(GameShared.projectTangent(T, up));
    fwd.normalize();
    if (kind === "land") Dust.land(at, up, "ash", 18, 2.6);
    else if (kind === "skid") Dust.stop(at.addScaledVector(fwd, 0.8), up, fwd, "ash");
    else if (kind === "paw") Dust.step(at.addScaledVector(fwd, -0.9), up, fwd, foot, "ash", 1, 3);
    else Dust.step(at, up, fwd, foot, "ash", 1, 3);
    S.dustCount = (S.dustCount || 0) + 1;
  }
  function updateBowser(dt, ctx, hs, hl, hh) {
    const Bw = S.bowser, A = LAYOUT.arena;
    if (!S.caged || S.beaten) return;
    Bw.t += dt;
    const rage = Bw.rage, gnd = terrainH(Bw.s, Bw.l);
    const face = (s, l) => placeAt(bowser, Bw.s, Bw.l, gnd, s, l);
    S.mouthGlow.material.opacity = 0; S.dizzy.visible = false; bowser.inner.position.y = 0; bowser.inner.rotation.x = 0;
    bowser.inner.rotation.z = 0; bowser.inner.scale.set(1, 1, 1);
    if (Bw.state === "roar") { face(hs, hl); bowser.inner.rotation.x = -0.2 * Math.sin(Bw.t * 12); if (Bw.t > 1.6) { Bw.state = "idle"; Bw.t = 0; } return; }
    if (Bw.state === "idle") {
      // walk back toward the middle between attacks
      const d = dist(Bw.s, Bw.l, A.s, A.l), st = Math.min(d, 3 * dt);
      if (d > 0.5) { Bw.s += (A.s - Bw.s) / d * st; Bw.l += (A.l - Bw.l) / d * st; bowserStep(Bw, ctx, st, 0.66); }
      face(hs, hl);
      if (Bw.t > (S.final ? 0.9 : 1.3 - 0.2 * rage)) {
        Bw.t = 0;
        if (S.final) { Bw.state = "crouch"; }
        else {
          const a = ATTACKS[Bw.attack++ % ATTACKS.length];
          Bw.state = a;
          if (a === "rain" || a === "fissure") startHazard(a, ctx, hs, hl);
        }
      }
      return;
    }
    if (Bw.state === "rain" || Bw.state === "fissure") {
      face(hs, hl);
      if (Bw.state === "rain") {
        bowser.inner.rotation.x = -0.34 * Math.sin(Math.min(1, Bw.t / 1.32) * Math.PI);
        S.mouthGlow.material.opacity = 0.88 * Math.max(0, 1 - Math.abs(Bw.t - 0.58) / 0.58);
      } else bowser.inner.position.y = 0.24 * Math.abs(Math.sin(Bw.t * Math.PI / 0.4)) * (1 - smooth(0.85, 1.2, Bw.t));
      updateHazard(ctx, hs, hl, hh, dt);
      return;
    }
    // --- charge: he paws the ground, locks onto where the hero stands, and runs straight ---
    if (Bw.state === "snort") {
      face(hs, hl);
      Bw.ts = hs; Bw.tl = hl;
      const wind = 1.0 - 0.1 * rage, k = Bw.t / wind;
      // he rears back while he paws the ground, then drops his head and leans in just before he runs
      const paw = Math.max(0, Math.sin(Bw.t * Math.PI / 0.3));
      bowser.inner.rotation.x = -0.12 * smooth(0, 0.2, k) * (1 - smooth(0.7, 0.95, k)) + 0.3 * smooth(0.75, 1, k);
      bowser.inner.rotation.z = 0.05 * paw * (1 - smooth(0.7, 0.9, k));
      bowser.inner.position.y = 0.12 * paw * (1 - smooth(0.7, 0.9, k));
      const scrape = Math.floor(Bw.t / 0.3);
      if (k < 0.75 && scrape !== Bw.scrape) { Bw.scrape = scrape; bowserDust("paw", Bw, hs, hl, scrape % 2 ? 1 : -1); ctx.Audio.effect("step", { pos: worldPos(Bw.s, Bw.l, gnd), surface: "ash", mass: 2, force: 0.4 }); }
      if (Bw.t > wind) {
        Bw.state = "charge"; Bw.t = 0; Bw.scrape = -1;
        const d = dist(Bw.s, Bw.l, Bw.ts, Bw.tl) || 1;
        Bw.ds = (Bw.ts - Bw.s) / d; Bw.dl = (Bw.tl - Bw.l) / d; Bw.left = d + 2.5; Bw.speed = 0;
        ctx.Audio.roar();
      }
      return;
    }
    if (Bw.state === "charge") {
      // The run keeps its length (the hero still dodges at the same spot), but he has weight:
      // he gets up to speed over the first strides and brakes over the last two units.
      const top = 12 + 2.5 * rage, brake = clamp(Bw.left / CHARGE_BRAKE, 0.22, 1);
      Bw.speed = top * Math.min(1, 0.3 + Bw.t / CHARGE_ACCEL) * brake;
      const step = Math.min(Bw.left, Bw.speed * dt);
      Bw.left -= step; Bw.s += Bw.ds * step; Bw.l += Bw.dl * step;
      bowserStep(Bw, ctx, step, 1.08);
      placeAt(bowser, Bw.s, Bw.l, terrainH(Bw.s, Bw.l), Bw.s + Bw.ds, Bw.l + Bw.dl);
      const pace = Bw.speed / top, gait = Math.sin(Math.PI * (Bw.stride || 0) / 1.9), side = (Bw.steps || 0) % 2 ? 1 : -1;
      if (brake < 1) {                                   // braking: heels dug in, body thrown back, ash sprayed forward
        bowser.inner.rotation.x = 0.1 - 0.25 * (1 - brake);
        if (S.t - (Bw.skidT || 0) > 0.09) { Bw.skidT = S.t; bowserDust("skid", Bw, Bw.s + Bw.ds, Bw.l + Bw.dl); }
      } else {
        bowser.inner.rotation.x = 0.12 + 0.24 * pace + 0.05 * gait;
        bowser.inner.position.y = 0.3 * pace * gait;
        bowser.inner.rotation.z = 0.08 * pace * gait * side;
      }
      if (dist(hs, hl, Bw.s, Bw.l) < 1.9 && hh - floorAt(hs, hl, hh) < 2) ctx.hurt(away(hs, hl, Bw.s, Bw.l));
      const ci = LAYOUT.cages.findIndex((c, i) => S.cages[i] !== "open" && S.cages[i] !== "none" && dist(c.s, c.l, Bw.s, Bw.l) < 2.7);
      if (ci >= 0) {
        Bw.state = "dazed"; Bw.t = 0; Bw.recoil = 1.5;
        ctx.Audio.effect("shatter", { pos: worldPos(Bw.s, Bw.l, gnd), mass: 2.6, force: 1.16 }); ctx.shake(0.45);
        ctx.Particles.spawn(worldPos(LAYOUT.cages[ci].s, LAYOUT.cages[ci].l, 1.5), 0xff7a20, 30, 5);
        GameFx.debris(worldPos(LAYOUT.cages[ci].s, LAYOUT.cages[ci].l, 1.6), 0x3a3436, 6, 5, 0.9);          // bits knocked off the cage
        if (S.cages[ci] === "locked") {
          S.cages[ci] = "cracked"; S.cageMeshes[ci].cracks.material.opacity = 0.7;
          Crew.event("crack", LAYOUT.cages[ci].who);
          once("cracked", ctx, "באוזר סדק את הכלוב בעצמו!\nהחזיקו את כפתור האגרוף לטעינה ושחררו ליד הכלוב.", 7000);
        }
      } else if (Bw.left <= 0 || Math.abs(Bw.l) > 21) {
        Bw.state = "dazed"; Bw.t = 0.9;
        once("missCage", ctx, "הוא פספס! עמדו ממש מול כלוב וקפצו הצידה כשהוא מסתער, כדי שיתנגש בו.", 6000);
      }
      return;
    }
    if (Bw.state === "dazed") {
      if (Bw.recoil > 0) {                               // thrown back off the cage, head snapped back, then he settles
        const back = Math.min(Bw.recoil, Bw.recoil * 9 * dt);
        Bw.recoil -= back; Bw.s -= Bw.ds * back; Bw.l -= Bw.dl * back;
        if (Bw.recoil < 0.02) Bw.recoil = 0;
      }
      const jolt = Math.exp(-5 * Bw.t);
      bowser.inner.rotation.x = -0.4 * jolt * Math.cos(Bw.t * 9);
      bowser.inner.rotation.z = 0.06 * Math.sin(Bw.t * 3);
      face(Bw.s + Bw.ds, Bw.l + Bw.dl);
      S.dizzy.visible = true; S.dizzy.rotation.y = S.t * 4;
      if (Bw.t > 2.2) { Bw.state = "idle"; Bw.t = 0; }
      return;
    }
    // --- fire breath: his mouth glows, then a sweep of fire along the ground ---
    if (Bw.state === "inhale") {
      face(hs, hl);
      // fire gathers in his mouth: small tongues of flame and smoke curl up from it, more as the breath fills
      // (issue #94; with ?fx=-flame the mouth only glows, as before)
      bowser.updateMatrixWorld(true);
      const wisps = GameFx.fireball(bowser.inner.localToWorld(_mouth.set(0, 3.1, 1.25)), dirAt(Bw.s, Bw.l, _fUp), dt,
        { rate: 18 + 60 * smooth(0, 1, Bw.t), size: 0.3 + 0.35 * smooth(0, 1, Bw.t), spread: 0.18, life: [0.35, 0.65] });
      S.mouthGlow.material.opacity = (wisps ? 0.3 : 0.9) * smooth(0, 1, Bw.t);
      // a deep breath: the chest swells and he rears back, then snaps forward as the fire comes out
      const fill = smooth(0, 0.85, Bw.t);
      bowser.inner.scale.set(1 + 0.07 * fill, 1 + 0.04 * fill, 1 + 0.08 * fill);
      bowser.inner.rotation.x = -0.24 * fill;
      if (Bw.t > 1.0) {
        Bw.state = "breath"; Bw.t = 0;
        const a = Math.atan2(hl - Bw.l, hs - Bw.s), span = 1.0 + 0.1 * rage, side = Math.random() < 0.5 ? 1 : -1;
        Bw.fireFrom = a - side * span; Bw.fireTo = a + side * span;
        ctx.Audio.fire({ pos: worldPos(Bw.s, Bw.l, gnd + 3), duration: 1.5 - 0.15 * rage });
      }
      return;
    }
    if (Bw.state === "breath") {
      const dur = 1.5 - 0.15 * rage, k = Math.min(1, Bw.t / dur), a = Bw.fireFrom + (Bw.fireTo - Bw.fireFrom) * k;
      Bw.fireA = a;
      placeAt(bowser, Bw.s, Bw.l, gnd, Bw.s + Math.cos(a), Bw.l + Math.sin(a));
      S.mouthGlow.material.opacity = FX.flame ? 0.35 : 0.9;     // the stream itself is the bright part now
      // The fire leaves his mouth and travels out (it is not there at full length at once), widens into a
      // cone, and thins out at the end. The push of the blast holds his head forward and shakes it a little.
      const out = FLAME_SPEED * Bw.t, fade = 1 - smooth(dur - 0.3, dur, Bw.t);
      Bw.fireReach = Math.min(FLAME_REACH, out);
      const breathIn = Math.exp(-6 * Bw.t);
      bowser.inner.scale.set(1 + 0.07 * breathIn, 1 + 0.04 * breathIn, 1 + 0.08 * breathIn);
      bowser.inner.rotation.x = 0.16 - 0.1 * breathIn + 0.025 * Math.sin(S.t * 37);
      if (!blowFlame(Bw, a, fade, dt)) S.flames.forEach((f, i) => {
        const r = 1.6 + i * 0.95, s = Bw.s + Math.cos(a) * r, l = Bw.l + Math.sin(a) * r;
        f.visible = r < 1.6 + out;
        if (!f.visible) return;
        const wob = 0.12 * i * Math.sin(S.t * 19 + i * 1.7);             // the stream licks from side to side further out
        const ps = s - Math.sin(a) * wob, pl = l + Math.cos(a) * wob;
        const drop = Math.max(0, 1 - r / 5);                                // from the mouth down to the ground
        put(f, ps, pl, terrainH(ps, pl) + 0.55 + 2.2 * drop + 0.2 * Math.sin(S.t * 30 + i));
        const front = smooth(0, 1.2, 1.6 + out - r);                         // the leading edge is still growing
        f.scale.setScalar((0.5 + i * 0.1 + 0.15 * Math.random()) * (0.4 + 0.6 * front) * (0.5 + 0.5 * fade));
        f.material.opacity = 0.85 * fade * (0.6 + 0.4 * front) * (1 - 0.5 * i / 9);   // thinner and cooler toward the tip
      });
      const ha = Math.atan2(hl - Bw.l, hs - Bw.s), dh = Math.abs(Math.atan2(Math.sin(ha - a), Math.cos(ha - a))), d = dist(hs, hl, Bw.s, Bw.l);
      if (dh < 0.22 && d < 1.4 + Bw.fireReach && hh - floorAt(hs, hl, hh) < 1.5 && S.shieldT <= 0) ctx.hurt(away(hs, hl, Bw.s, Bw.l), "fire");
      if (k >= 1) { Bw.state = "idle"; Bw.t = 0; Bw.fireReach = 0; S.flames.forEach(f => { f.visible = false; f.material.opacity = 0.85; }); }
      return;
    }
    // --- ground slam: he crouches, jumps and slams; a shockwave runs out along the ground ---
    if (Bw.state === "crouch") {
      if (S.final) { const d = dist(Bw.s, Bw.l, A.s, A.l); if (d > 0.3) { const st = Math.min(d, 6 * dt); Bw.s += (A.s - Bw.s) / d * st; Bw.l += (A.l - Bw.l) / d * st; } }
      face(hs, hl);
      // he sinks low and bulges, leaning in over his knees: the spring that throws him up
      const sink = smooth(0, 0.9, Bw.t);
      bowser.inner.scale.set(1 + 0.08 * sink, 1 - 0.22 * sink, 1 + 0.08 * sink);
      bowser.inner.rotation.x = 0.18 * sink;
      bowser.inner.position.y = 0;
      if (Bw.t > 1.0) { Bw.state = "jump"; Bw.t = 0; }
      return;
    }
    if (Bw.state === "jump") {
      face(hs, hl);
      bowser.inner.position.y = slamHeight(Bw.t);
      // stretched as he leaves the ground, round at the top, stretched again as he drives down
      const rise = Bw.t < SLAM_UP, u = rise ? Bw.t / SLAM_UP : (Bw.t - SLAM_UP) / (0.6 - SLAM_UP);
      const stretch = rise ? 0.12 * (1 - u) : 0.1 * u;
      bowser.inner.scale.set(1 - stretch * 0.5, 1 + stretch, 1 - stretch * 0.5);
      bowser.inner.rotation.x = rise ? -0.1 * (1 - u) : 0.22 * u;
      if (Bw.t > 0.6) {
        Bw.state = "recover"; Bw.t = 0;
        S.wave = { cs: Bw.s, cl: Bw.l, r: 1.5, speed: 10 + 1.5 * rage, max: 24 };
        ctx.Audio.effect("stomp", { pos: worldPos(Bw.s, Bw.l, gnd), force: 1.16 }); ctx.shake(0.5);
        ctx.Particles.spawn(worldPos(Bw.s, Bw.l, 0.5), 0xffc080, 30, 6);
        bowserDust("land", Bw, hs, hl);
        bowser.inner.position.y = 0; bowser.inner.scale.set(1.16, 0.74, 1.16);          // flattened the instant he hits
        GameFx.debris(worldPos(Bw.s, Bw.l, terrainH(Bw.s, Bw.l) + 0.4), 0x4a3a38, 10, 6, 1.1);   // chips of rock thrown up
        once("wave", ctx, "גל הדף! קפצו מעליו.", 4000);
      }
      return;
    }
    if (Bw.state === "recover") {                        // after the slam he pants for a moment: the opening in the last round
      face(hs, hl);
      S.dizzy.visible = S.final; S.dizzy.rotation.y = S.t * 4;
      // the landing squashes him flat, and he springs back up in a few wobbles
      const squash = 0.26 * Math.exp(-6 * Bw.t) * Math.cos(Bw.t * 15);
      bowser.inner.scale.set(1 + squash * 0.6, 1 - squash, 1 + squash * 0.6);
      bowser.inner.rotation.x = 0.2 + 0.15 * Math.exp(-5 * Bw.t);
      if (Bw.t > (S.final ? 2.4 : 1.0)) { Bw.state = "idle"; Bw.t = 0; }
    }
  }
  function updateWave(dt, ctx, hs, hl, hh) {
    const w = S.wave;
    if (!w) { S.waveMesh.visible = false; return; }
    w.r += w.speed * dt;
    const geo = ringGeo(w.cs, w.cl, w.r, 0.05, 0.85, 72);
    S.waveMesh.geometry.dispose(); S.waveMesh.geometry = geo; S.waveMesh.visible = true;
    S.waveMesh.material.opacity = 0.9 * (1 - w.r / w.max);
    const d = dist(hs, hl, w.cs, w.cl);
    if (Math.abs(d - w.r) < 0.75 && hh - floorAt(hs, hl, hh) < 0.6) ctx.hurt(away(hs, hl, w.cs, w.cl));
    if (w.r > w.max) { S.wave = null; S.waveMesh.visible = false; }
  }

  // ---- his own fire lights him (issue #34): his materials glow orange and flicker while he breathes
  // in and blows fire, a little while he spits the fire rain. No light is added: emissive only.
  function updateFireGlow(dt) {
    const Bw = S.bowser, st = Bw.state;
    const want = S.burnT >= 0 && bowser.visible ? 0.9 : S.beaten || !bowser.visible ? 0 : st === "inhale" ? 0.75 * smooth(0, 1, Bw.t) : st === "breath" ? 1 : st === "rain" ? 0.45 : 0;
    S.glow = (S.glow || 0) + (want - (S.glow || 0)) * Math.min(1, dt * (want > (S.glow || 0) ? 6 : 3));
    const charred = S.burnT >= 0 ? smooth(0, 0.5, S.burnT) : S.fate ? S.soot : 0;   // burning in the lava blackens him; he comes up sooty
    if (S.glow < 0.002 && !S.glowOn && !S.charOn) return;
    // his materials, made his own once (the stand-in shares kit materials with the scenery)
    let n = 0; bowser.inner.traverse(o => { if (o.isMesh) n++; });
    if (!S.glowMats || S.glowCount !== n) {
      S.glowMats = []; S.glowCount = n;
      bowser.inner.traverse(o => {
        if (!o.isMesh) return;
        const list = Array.isArray(o.material) ? o.material : [o.material];
        const own = list.map(m => { if (!m || !m.emissive) return m; if (m.userData.glowOwn) return m; const c = m.clone(); c.userData.glowOwn = true; c.userData.base = { e: m.emissive.clone(), i: m.emissiveIntensity }; return c; });
        o.material = Array.isArray(o.material) ? own : own[0];
        own.forEach(m => { if (m && m.userData.glowOwn) S.glowMats.push(m); });
      });
    }
    const flick = 0.78 + 0.16 * Math.sin(S.t * 23) + 0.08 * Math.sin(S.t * 57 + 1);
    const k = S.glow * flick;
    for (const m of S.glowMats) {
      const b = m.userData.base;
      m.emissive.copy(b.e).lerp(charred > 0 ? BURN_GLOW : FIRE_GLOW, Math.min(1, k * 1.05));
      m.emissiveIntensity = b.i + k * 0.7 * (1 - 0.55 * charred);
      if (m.color) { if (!b.c) b.c = m.color.clone(); m.color.copy(b.c).multiplyScalar(1 - 0.9 * charred); }
    }
    S.glowOn = S.glow >= 0.002; S.charOn = charred > 0;
  }
  const FIRE_GLOW = new THREE.Color(0xff6a1a), BURN_GLOW = new THREE.Color(0xc02008);   // his own fire; the lava burning him

  // ---- his body moves. The model has a skeleton but no animation clips, so without this he stood
  // in a T-pose with his arms straight out. The bones of the file are turned from their rest pose:
  // the arms hang, the legs step as he walks, the tail sways, and each attack has a pose of its own.
  // Axes (checked on the file): arm z < 0 lowers it, arm y < 0 brings it forward; leg x < 0 swings it
  // forward, knee x > 0 bends it; head x > 0 nods down; mouth x > 0 opens the jaw.
  // Spine x > 0 leans him forward, z sways him to the side, y twists him. Finger z < 0 curls it into
  // the palm (both hands); thumb y (+ right, - left) folds it over. Brow z < 0 frowns, z > 0 raises it.
  const BOWSER_BONES = { ra: "R_arm_1_013", la: "L_arm_1_026", rf: "R_arm_2_014", lf: "L_arm_2_027", rl: "R_leg_1_042", ll: "L_leg_1_045",
    rk: "R_leg_2_043", lk: "L_leg_2_046", head: "c_head_05", mouth: "c_mouth_06", tail: "c_tail_1_039",
    spine: "c_spine_03", rb: "R_brow_09", lb: "L_brow_010", rt: "R_finger1_1_023", lt: "L_finger1_1_036",
    r2a: "R_finger2_1_021", r2b: "R_finger2_2_022", r3a: "R_finger3_1_019", r3b: "R_finger3_2_020", r4a: "R_finger4_1_017", r4b: "R_finger4_2_018",
    l2a: "L_finger2_1_034", l2b: "L_finger2_2_035", l3a: "L_finger3_1_032", l3b: "L_finger3_2_033", l4a: "L_finger4_1_030", l4b: "L_finger4_2_031" };
  const POSE_REST = { arm: -1.1, fwd: 0, elbow: -0.7, elbowUp: 0, head: 0, mouth: 0, legs: 0, knees: 0, fist: 0.3, brow: 0, lean: 0 };
  let bowserRig = null;
  const _pq = new THREE.Quaternion(), _pe = new THREE.Euler();
  function findBowserRig() {
    const m = bowser.model;
    if (!m || !m.ready || !m.model) return null;
    if (bowserRig && bowserRig.model === m.model) return bowserRig;
    const all = {}; m.model.traverse(o => { if (o.isBone) all[o.name] = o; });
    const bones = {}, rest = {};
    for (const k in BOWSER_BONES) { const b = all[BOWSER_BONES[k]]; if (!b) return null; bones[k] = b; rest[k] = b.quaternion.clone(); }
    bowserRig = { model: m.model, bones, rest, cur: Object.assign({}, POSE_REST), phase: 0, amp: 0, s: S.bowser.s, l: S.bowser.l };
    return bowserRig;
  }
  function turnBone(r, k, x, y, z) { r.bones[k].quaternion.copy(r.rest[k]).multiply(_pq.setFromEuler(_pe.set(x, y, z))); }
  function poseBowser(dt) {
    const r = findBowserRig();
    if (!r || !bowser.visible) return;
    const Bw = S.bowser, st = Bw.state, t = Bw.t;
    const want = Object.assign({}, POSE_REST);
    want.arm += 0.04 * Math.sin(S.t * 2.2);                 // he breathes
    want.brow = -0.12 - 0.07 * Bw.rage;                       // he frowns harder with every friend set free
    let lift = null;                                          // a leg raised for a stomp: [side, amount]
    if (S.fate && !(S.fate.phase === "shrink" && S.fate.t < SHRINK.pulses[0])) {
      // small and dazed after the lava (issue #149): arms hanging, the head wobbling, the brows up
      Object.assign(want, { arm: -1.2, fwd: 0.1, elbow: -0.3, elbowUp: 0, head: 0.12 + 0.12 * Math.sin(S.t * 2.6), mouth: 0.2, fist: -0.1, brow: 0.5, lean: 0.05 });
    } else if (S.beaten && (!S.kick || S.kick.hit)) {
      Object.assign(want, { arm: 0.5 + 0.4 * Math.sin(S.beatenT * 14), fwd: 0.4 * Math.sin(S.beatenT * 11), elbow: 0, elbowUp: 0.4, head: -0.3, mouth: 0.5, fist: -0.2, brow: 0.45, lean: -0.3 });
    } else if (st === "land") {
      Object.assign(want, { arm: 0.7, elbow: -0.2, elbowUp: 0.4, mouth: 0.35, legs: -0.4, knees: 0.8 * Math.sin(smooth(0, 1.2, t) * Math.PI), fist: 1 });
    } else if (st === "roar") {
      Object.assign(want, { arm: 0.5, elbow: 0, elbowUp: 0.6, head: -0.3, mouth: 0.5, fist: -0.25, brow: -0.55, lean: -0.2 });
    } else if (st === "capture") {
      const p = (t - CAPTURE_LEAD) % CAPTURE_EACH;
      if (t < CAPTURE_LEAD) Object.assign(want, { arm: 0.5, elbow: 0, elbowUp: 0.6, head: -0.3, mouth: 0.5, fist: -0.25, brow: -0.55, lean: -0.2 });     // the roar
      else if (p < CAPTURE_STOMP) {                         // arms up and a leg raised for the stomp
        const k = p / CAPTURE_STOMP;
        Object.assign(want, { arm: 0.8 * k, elbow: 0, elbowUp: 0.5 * k, mouth: 0.4 * k, fist: k });
        lift = ["r", k];
      } else Object.assign(want, { arm: -0.9, fwd: 0.4, elbow: -0.3, head: 0.15, mouth: 0.3 });   // he points the friend away
    } else if (st === "snort") {
      Object.assign(want, { arm: -0.9, fwd: -0.5, elbow: -0.6, head: 0.2, mouth: 0.15, fist: 1, brow: -0.5, lean: 0.25 });
      lift = ["r", 0.6 * Math.max(0, Math.sin(t * 10))];    // he paws the ground
    } else if (st === "charge") {
      Object.assign(want, { arm: -1.0, fwd: 0.6, elbow: -0.3, head: 0.3, mouth: 0.3, fist: 1, lean: 0.35 });
    } else if (st === "dazed") {
      Object.assign(want, { arm: -1.25, elbow: -0.2, head: 0.3 + 0.1 * Math.sin(S.t * 4), mouth: 0.25, fist: -0.1, brow: 0.35, lean: 0.1 });
    } else if (st === "inhale") {
      const k = smooth(0, 1, t);
      Object.assign(want, { arm: -1.1 + 0.5 * k, fwd: 0.5 * k, elbow: -0.5, head: -0.35 * k, mouth: 0.1, fist: 0.6, lean: -0.25 * k });
    } else if (st === "breath") {
      Object.assign(want, { arm: -0.8, fwd: 0.2, elbow: -0.6, head: 0.15, mouth: 0.55, fist: 0.8, brow: -0.45, lean: 0.15 });
    } else if (st === "rain") {
      const spit = Math.max(0, 1 - Math.abs(t - 0.58) / 0.58);
      Object.assign(want, { arm: -1.1 + 1.2 * Math.sin(Math.min(1, t / 1.32) * Math.PI), elbowUp: 0.4, head: -0.2 * spit, mouth: 0.5 * spit, fist: 0.4 - 0.5 * spit, lean: -0.15 * spit });
    } else if (st === "fissure") {
      Object.assign(want, { arm: -0.4, elbow: -0.2, elbowUp: 0.4, mouth: 0.3, fist: 1, brow: -0.45 });
      [0.24, 0.64, 1.03].forEach((at, i) => { const a = Math.max(0, 1 - Math.abs(t - (at - 0.15)) / 0.17); if (a > 0) lift = [i % 2 ? "l" : "r", a]; });
    } else if (st === "crouch") {
      const k = smooth(0, 0.9, t);
      Object.assign(want, { arm: -1.1 + 1.5 * k, elbowUp: 0.5 * k, elbow: -0.7 * (1 - k), head: -0.1 * k, mouth: 0.3 * k, fist: 1, lean: 0.2 * k });
    } else if (st === "jump") {
      Object.assign(want, { arm: 0.9, elbow: 0, elbowUp: 0.3, mouth: 0.4, legs: -0.5, knees: 0.9, fist: 1, lean: -0.1 });
    } else if (st === "recover") {
      const pant = Math.sin(S.t * 9);
      Object.assign(want, { arm: -1.25, fwd: -0.2, elbow: -0.2, head: 0.35 + 0.08 * pant, mouth: 0.3 + 0.15 * pant, fist: 0.15, brow: 0.15, lean: 0.25 + 0.04 * pant });
    }
    // ease every value toward its pose, so one attack flows into the next
    const ease = 1 - Math.exp(-dt * 12), c = r.cur;
    for (const k in want) c[k] += (want[k] - c[k]) * ease;
    const arms = talkGestures(r, c, dt, ease);                 // the right arm on its own while he talks (issue #117)
    // walk cycle from the ground he actually covers: one footfall every 1.9 units, as his step sounds
    const moved = dist(Bw.s, Bw.l, r.s, r.l); r.s = Bw.s; r.l = Bw.l;
    const walking = dt > 0 && moved / dt > 0.5 && moved < 3 && !S.beaten && st !== "land" && st !== "jump";
    r.amp += ((walking ? (st === "charge" ? 0.6 : 0.45) : 0) - r.amp) * ease;
    if (walking) r.phase += moved * Math.PI / 1.9;
    const sw = Math.sin(r.phase), cw = Math.cos(r.phase), a = r.amp;
    let rLeg = c.legs - a * sw, lLeg = c.legs + a * sw;
    let rKnee = c.knees + a * 1.3 * Math.max(0, cw), lKnee = c.knees + a * 1.3 * Math.max(0, -cw);
    if (lift) { if (lift[0] === "r") { rLeg -= 0.7 * lift[1]; rKnee += 0.9 * lift[1]; } else { lLeg -= 0.7 * lift[1]; lKnee += 0.9 * lift[1]; } }
    turnBone(r, "rl", rLeg, 0, 0); turnBone(r, "ll", lLeg, 0, 0);
    turnBone(r, "rk", rKnee, 0, 0); turnBone(r, "lk", lKnee, 0, 0);
    // the arms swing against the legs
    turnBone(r, "ra", 0, arms.R.fwd + 0.5 * a * sw, arms.R.arm); turnBone(r, "la", 0, arms.L.fwd - 0.5 * a * sw, arms.L.arm);
    turnBone(r, "rf", 0, arms.R.elbow, arms.R.elbowUp); turnBone(r, "lf", 0, arms.L.elbow, arms.L.elbowUp);
    turnBone(r, "head", arms.head, arms.turn, arms.tilt); turnBone(r, "mouth", arms.mouth, 0, 0);
    turnBone(r, "tail", 0, 0.3 * a * sw + 0.08 * Math.sin(S.t * 1.3), 0);
    // the back leans into each attack and rolls with his steps; the hands close into fists; the brows frown
    turnBone(r, "spine", arms.lean, 0.1 * a * sw, 0.07 * a * cw);
    for (const f of ["2", "3", "4"]) for (const side of ["r", "l"]) { const fist = arms[side.toUpperCase()].fist; turnBone(r, side + f + "a", 0, 0, -1.1 * fist); turnBone(r, side + f + "b", 0, 0, -1.3 * fist); }
    turnBone(r, "rt", 0, 0.9 * Math.max(0, arms.R.fist), 0); turnBone(r, "lt", 0, -0.9 * Math.max(0, arms.L.fist), 0);
    turnBone(r, "rb", 0, 0, arms.brow); turnBone(r, "lb", 0, 0, arms.brow);
  }

  // ---- Bowser's gestures while he talks (issue #117) ----
  // S.bowserGest = { name: weight } (set by the talking scenes) lays a gesture over the pose of his
  // state, through the same bones: the right arm moves on its own (it talks, points, shakes a fist),
  // both arms for a laugh or a roar. S.bowserJaw: his jaw opens and shuts with the letters of his line.
  // The weights ease in and out, so one gesture flows into the next. Rotations only.
  const BOWSER_GESTURES = {
    talk:  t => ({ R: { arm: -0.3 + 0.16 * Math.sin(t * 4.6), fwd: 0.55, elbow: -1.0 + 0.25 * Math.sin(t * 3.3), elbowUp: 0.25, fist: -0.2 }, head: 0.07 * Math.sin(t * 6), tilt: 0.06 * Math.sin(t * 2.3) }),
    point: t => ({ R: { arm: -0.12, fwd: 0.95, elbow: -0.05, elbowUp: 0, fist: 0.75 }, head: 0.12, brow: -0.55, lean: 0.12 }),
    fist:  t => ({ R: { arm: 0.75 + 0.12 * Math.sin(t * 13), fwd: 0.2, elbow: -0.5, elbowUp: 0.6, fist: 1 }, brow: -0.7, head: 0.08 }),
    laugh: t => ({ R: { arm: -0.85, fwd: 0.4, elbow: -1.25, elbowUp: 0, fist: 0.2 }, L: { arm: -0.85, fwd: 0.4, elbow: -1.25, elbowUp: 0, fist: 0.2 },
      head: -0.45 + 0.07 * Math.sin(t * 17), mouth: 0.5 + 0.12 * Math.sin(t * 17), lean: -0.3 + 0.05 * Math.sin(t * 17), brow: 0.1 }),
    up:    t => ({ R: { arm: 0.7, fwd: 0, elbow: 0, elbowUp: 0.6, fist: -0.25 }, L: { arm: 0.7, fwd: 0, elbow: 0, elbowUp: 0.6, fist: -0.25 }, head: -0.3, mouth: 0.5, brow: -0.6, lean: -0.2 }),
    // issue #149: the head drops, the arms hang, the brows rise; he has no answer
    down:  t => ({ R: { arm: -1.3, fwd: 0.2, elbow: -0.15, elbowUp: 0, fist: -0.15 }, L: { arm: -1.3, fwd: 0.2, elbow: -0.15, elbowUp: 0, fist: -0.15 }, head: 0.5 + 0.03 * Math.sin(t * 2), mouth: 0.08, brow: 0.55, lean: 0.18 })
  };
  const SIDE_KEYS = ["arm", "fwd", "elbow", "elbowUp", "fist"];
  function talkGestures(r, c, dt, ease) {
    r.gt = (r.gt || 0) + dt;
    const W = r.gw || (r.gw = {});
    for (const n in BOWSER_GESTURES) { const w = W[n] || 0; W[n] = w + (((S.bowserGest && S.bowserGest[n]) || 0) - w) * ease; }
    const side = () => ({ arm: c.arm, fwd: c.fwd, elbow: c.elbow, elbowUp: c.elbowUp, fist: c.fist });
    const out = { R: side(), L: side(), head: c.head, turn: 0, tilt: 0, mouth: c.mouth, lean: c.lean, brow: c.brow };
    for (const n in BOWSER_GESTURES) {
      const k = W[n];
      if (k < 0.001) continue;
      const g = BOWSER_GESTURES[n](r.gt);
      for (const sd of ["R", "L"]) if (g[sd]) for (const key of SIDE_KEYS) out[sd][key] += (g[sd][key] - out[sd][key]) * k;
      for (const key of ["mouth", "lean", "brow"]) if (g[key] !== undefined) out[key] += (g[key] - out[key]) * k;
      if (g.head !== undefined) out.head += g.head * k;
      if (g.tilt !== undefined) out.tilt += g.tilt * k;
    }
    // the jaw: open on the letters, shut between the words
    r.jaw = (r.jaw || 0) + ((S.bowserJaw ? 0.18 + 0.32 * Math.abs(Math.sin(r.gt * 13)) : 0) - (r.jaw || 0)) * (1 - Math.exp(-dt * 25));
    out.mouth = Math.max(out.mouth, r.jaw);
    return out;
  }

  // ---- the cages, the friends and what each of them does once free ----
  function freeCage(i, ctx, up, fwd) {
    const c = LAYOUT.cages[i];
    S.cages[i] = "open"; cageSolids[i].gone = true; S.cageMeshes[i].g.visible = false;
    GameFx.debris(worldPos(c.s, c.l, 1.4), 0x3a3436, 22, 7, 1.5); GameFx.debris(worldPos(c.s, c.l, 1.2), 0xff6a20, 5, 5, 0.7);   // the cage bursts
    S.freed[c.who] = true; S.friendT[c.who] = 0;
    Crew.event("freed", c.who);
    S.bowser.rage++;
    if (!ctx.scene("cage-" + c.who, {
      score: "solve", heading: "כלוב הבזלת נשבר", text: "חבר יצא לחופשי",
      color: "gold", duration: 1.05, pauseWorld: true,
      frame: () => ctx.subjectFrame(worldPos(c.s, c.l, 1.6), 5.5, 1.85, -1.5)
    })) ctx.Audio.victory();
    else Characters.cheer();
    ctx.shake(0.3);
    Dust.impact(worldPos(c.s, c.l, 1.5), up, fwd, 1.5, 0xc8b8b2);
    split("free-" + c.who);
    const lines = {
      luigi: "לואיג׳י: ״ידעתי שתבוא! רגע, רגע… שם חשוך. אני אדליק אור.״",
      toad: "טואד: ״חופשי! תנו למומחה לעבוד. אחת הפטריות פה מגינה מאש.״",
      yoshi: "יושי: ״יוש־יוש־יושי!״ (הלשון שלו מגיעה רחוק, אפילו מעבר ללבה)",
      dk: "דונקי קונג: ״אוּ־אוּ! עכשיו אני רעב וכועס!״ הוא מסתכל על לוחות האבן הכבדים..."
    };
    ctx.hint(lines[c.who] + (Object.keys(S.freed).length < 4 ? "\nבאוזר כועס עוד יותר. שחררו את החבר הבא!" : ""), 7000);
    if (Object.keys(S.freed).length === 4) startFinal(ctx);
    env.refreshHud && env.refreshHud();
  }
  function startFinal(ctx) {
    S.final = true; S.bowser.state = "idle"; S.bowser.t = 0; S.bowser.rage = 4;
    S.fireRing.visible = true;
    split("final");
    ctx.Audio.roar(); ctx.shake(0.5);
    ctx.toast("באוזר מקיף את עצמו באש!", 2600);
    const A = LAYOUT.arena;
    talk(ctx, "fire-ring", {
      score: "boss", heading: "הסיבוב האחרון", text: "טבעת האש סוגרת עליכם", color: "warm",
      start() { Characters.startle(); faceHero(ctx, bowserHead()); },
      lines: [
        { who: "bowser", mood: "focus", text: "מספיק! בגללך הבן שלי בוכה!", bowser: "up" },
        { who: "hero", mood: "anger", text: "ובגללו כמעט שכחתי את אחי. עכשיו תורך!", hero: "fist", bowser: "fist" }
      ],
      frame(i, t) {
        if (i === 1) return clearShot([[4.5, 0.8, -1.4], [4.5, 0.8, 1.4], [5, 2.2, -2.5], [4, 4, 0]].map(([b, hh, sd]) => faceShot(heroHead(ctx), bowserHead(), b, hh, sd)));
        const chest = bowserHead().addScaledVector(dirAt(S.bowser.s, S.bowser.l), -1);
        return faceShot(chest, heroHead(ctx), 11 - 0.4 * t, 2.2, 3.5);   // over the ring of fire, closing in
      }
    });
  }
  function updateFriends(dt, ctx, hs, hl) {
    if (!S.caged) return;
    const L = LAYOUT, b = L.bank;
    if (S.hanging) {                                    // everyone gathers at the edge for the end
      const spots = { luigi: [-3.5, -2.5], yoshi: [-4, 2.5], toad: [-5.5, 0.8], dk: [-6.5, -4.5] };
      for (const k in friends) walkFriend(k, L.edge.s + spots[k][0], spots[k][1], dt, 7, L.edge.s, 0);
      S.tongue.set(0);
      return;
    }
    // the hero was hit: the nearest friend at his side comes to him
    Mates.watch(env.P, { s: hs, l: hl }, Object.keys(friends).filter(isMate).map(k => [k, S.friendAt[k]]));
    for (const k in friends) {
      if (!S.freed[k]) { const c = L.cages.find(x => x.who === k); S.friendAt[k] = { s: c.s, l: c.l }; placeAt(friends[k], c.s, c.l, terrainH(c.s, c.l) + 0.25, L.arena.s, L.arena.l); continue; }
      S.friendT[k] += dt;
      if (greetHero(k, dt, hs, hl)) continue;
      if (isMate(k)) { standWithHero(k, dt, hs, hl); continue; }
      if (k === "luigi") {
        if (walkFriend(k, b.s, b.l + 0.5, dt, 5, L.shade.s, L.shade.l) && !S.lit) {
          S.lit = true; ctx.Audio.gate(); split("lit");
          ctx.toast("לואיג׳י מאיר את המכתש החשוך!", 2400);
          if (!S.freed.toad) ctx.hint("שלוש פטריות מעל הלבה... איזו מגינה מאש? טואד בטח יודע.", 6000);
        }
      } else if (k === "toad") {
        if (walkFriend(k, b.s - 2.2, b.l + 0.5, dt, 5, L.shade.s, L.shade.l) && !S.marked) {
          if (S.lit) {
            S.marked = true; ctx.Audio.collect(); split("marked");
            ctx.toast("טואד: ״הכתומה! היא תגן עליכם מהאש!״", 2800);
            if (!S.freed.yoshi) ctx.hint("הפטרייה צומחת מעל הלבה. מי יכול להגיע כל כך רחוק?", 6000);
          } else once("toadDark", ctx, "טואד: ״חושך?! גם מומחה לפטריות צריך אור!״", 5000);
        }
      } else if (k === "yoshi") {
        if (walkFriend(k, b.s + 2.2, b.l + 0.5, dt, 5, L.shade.s, L.shade.l) && !S.delivered) {
          if (S.marked) {
            if (!S.pullT) { S.pullT = 0.001; ctx.Audio.tone(700, 0.12, "sine", 0.12, 1200); }
          } else once("yoshiWait", ctx, S.lit ? "יושי מחכה. איזו פטרייה כדאי לו לתפוס? טואד בטח יודע." : "יושי לא רואה שם כלום.", 5000);
        }
        if (S.pullT) {                                  // the tongue reaches over the lava and pulls it back
          S.pullT += dt;
          const m = L.shrooms[L.fireShroom], a = S.friendAt.yoshi, k2 = S.pullT < 0.4 ? S.pullT / 0.4 : Math.max(0, 1 - (S.pullT - 0.4) / 0.5);
          const d = dist(a.s, a.l, m.s, m.l);
          S.tongue.set(Math.max(0, d - 0.5) * k2);
          placeAt(friends.yoshi, a.s, a.l, terrainH(a.s, a.l), m.s, m.l);
          if (S.pullT > 0.4) { const kk = (S.pullT - 0.4) / 0.5; S.shroomMeshes[L.fireShroom].visible = false; S.fireShroom.visible = true; put(S.fireShroom, m.s + (b.s - m.s) * kk, m.l + (b.l - m.l) * kk, terrainH(b.s, b.l) + Math.sin(kk * Math.PI) * 1.5); }
          if (S.pullT > 0.9) { S.pullT = 0; S.tongue.set(0); S.delivered = true; put(S.fireShroom, b.s, b.l, terrainH(b.s, b.l)); ctx.Audio.collect(); split("delivered");
            ctx.toast("יושי משך את פטריית האש מעל הלבה!", 2600); ctx.hint("אכלו את פטריית האש כשתצטרכו הגנה. האש לא תזיק לכם לזמן קצר.", 6000); }
        }
      } else if (k === "dk") {
        const sl = L.slabs[Math.min(S.slabsUp, L.slabs.length - 1)];
        if (S.slabsUp < L.slabs.length) {
          if (walkFriend(k, sl.s - 2, sl.l, dt, 6, sl.s, sl.l)) {
            S.dkT += dt;
            const m = S.slabMeshes[S.slabsUp];
            put(m, sl.s, sl.l, terrainH(sl.s, sl.l) + 2.5 * smooth(0, 0.8, S.dkT));
            if (S.dkT > 0.9) {
              m.visible = false; slabSolids[S.slabsUp].gone = true;
              for (const co of coins) if (co.tag === "slab" && Math.abs(co.s - sl.s) < 1.6 && Math.abs(co.l - sl.l) < 1.6) { co.hidden = false; co.holder.visible = true; }
              ctx.Audio.boom(); S.slabsUp++; S.dkT = 0;
              if (S.slabsUp === 1) { split("slabs"); ctx.hint("יש מטבעות מתחת ללוחות! אספו 9 מהם כדי לפתוח את יכולת הזינוק.", 6000); }
            }
          }
        } else walkFriend(k, 92, 12, dt, 5, L.arena.s, L.arena.l);
      }
    }
    // the shaded crater and its mushrooms
    S.shade.material.opacity = S.lit ? Math.max(0, S.shade.material.opacity - dt) : 0.72;
    S.lightCone.material.opacity = S.lit ? 0.18 + 0.05 * Math.sin(S.t * 3) : 0;
    if (S.lit) { const a = S.friendAt.luigi; S.lightCone.position.copy(localPos(L.shade.s, L.shade.l, terrainH(L.shade.s, L.shade.l) + 7)); S.lightCone.quaternion.setFromUnitVectors(new V3(0, 1, 0), S.lightCone.position.clone().normalize()); }
    S.shroomMeshes.forEach((m, i) => { if (!(i === L.fireShroom && S.delivered)) m.visible = S.lit && !(i === L.fireShroom && S.pullT > 0.4); });
    S.markG.visible = S.marked && !S.delivered && !(S.pullT > 0.4);
    if (S.markG.visible) { const m = L.shrooms[L.fireShroom]; put(S.markG, m.s, m.l, terrainH(m.s, m.l) + 1.6 + 0.1 * Math.sin(S.t * 4)); S.mark.rotation.z = S.t * 2; }
  }
  function updateShield(dt, P, ctx, hs, hl, hh) {
    const L = LAYOUT, b = L.bank;
    if (S.delivered) {
      if (S.shroomTaken) { S.shroomBack -= dt; if (S.shroomBack <= 0) { S.shroomTaken = false; S.fireShroom.visible = true; } }
      else if (!S.pullT && dist(hs, hl, b.s, b.l) < 1.3 && hh - terrainH(b.s, b.l) < 1.5) {
        S.shroomTaken = true; S.shroomBack = 4; S.fireShroom.visible = false; S.shieldT = 20;
        if (!ctx.cue("power")) ctx.Audio.victory();
        split("shield");
        ctx.toast("אתם מוגנים מאש! לחצו פעמיים מהר על אגרוף למכת אש עולה בסיבוב של 720°.", 2700);
        if (S.final) ctx.hint("לחצו פעמיים מהר על אגרוף למכת אש עולה.\nמול באוזר: קפצו מעל גל ההדף וזנקו אליו כשהוא מתנשף.", 7500);
      }
    }
    if (S.shieldT > 0) S.shieldT -= dt;
    S.shield.visible = S.shieldT > 0 && (S.shieldT > 3 || Math.floor(S.shieldT * 6) % 2 === 0);
    if (S.shield.visible) {
      S.shield.position.copy(P.pos).sub(center).addScaledVector(P.up, 0.85);
      S.shield.material.opacity = P.punchStyle === "uppercut" && P.punchT > 0 ? 0.12 : 0.3;
    }
    // the ring of fire in the last round
    if (S.final && !S.beaten) {
      S.fireRing.scale.setScalar(1); S.fireRing.material.opacity = 0.55 + 0.25 * Math.sin(S.t * 13);
      const d = dist(hs, hl, L.arena.s, L.arena.l);
      if (Math.abs(d - L.fireRing) < 0.9 && S.shieldT <= 0) {
        ctx.hurt(away(hs, hl, L.arena.s, L.arena.l), "fire");
        once("ring", ctx, "טבעת האש חמה מדי! אכלו קודם את פטריית האש.", 6000);
      }
    }
  }

  // ---- the last blow, and the ending ----
  function updateFinalHit(P, ctx, hs, hl, hh) {
    const Bw = S.bowser;
    if (!S.final || S.beaten) return;
    // a dash counts until the hero lands, so one that just ran out of speed on the way in still hits
    const d = dist(hs, hl, Bw.s, Bw.l), dashing = P.dashT > 0 || (P.dashed && !P.grounded);
    if (d < 3.2 && hh - terrainH(Bw.s, Bw.l) < 4.5) {
      if (dashing && Bw.state === "recover") { beatBowser(ctx); return; }
      if (Bw.state === "recover") once("tooSlow", ctx, "צברו מהירות: קפצו, קפצו שוב באוויר ולחצו בפעם השלישית כדי לזנק לתוכו!", 6000);
      else ctx.hurt(away(hs, hl, Bw.s, Bw.l));
    }
  }
  function beatBowser(ctx) {
    clearAttackMarks();
    S.hazard = null;
    S.beaten = true; S.beatenT = 0; S.wave = null; S.waveMesh.visible = false; S.fireRing.visible = false;
    S.flames.forEach(f => { f.visible = false; }); GameFx.flameClear(); GameFx.fireballClear();
    bowser.inner.scale.set(1, 1, 1); bowser.inner.position.set(0, 0, 0); bowser.inner.rotation.set(0, 0, 0);
    split("beaten");
    // the 720 kick: where the two of them are when it starts, and the line of the kick (toward the chasm)
    S.kick = makeKick(ctx.P);
    S.shieldT = 0;                                                // the fight is over: the fire shield would hide the kick
    ctx.Audio.effect("swish", { force: 0.7, duration: 0.5 });
    ctx.toast("באוזר הובס!", 2600);
    let cheered = false;
    const played = ctx.scene("boss-falls", {
      score: "win", heading: "המכה האחרונה", text: "בעיטה בסיבוב של 720°",
      color: "gold", duration: bossFallDuration, slow: kickWorldScale,
      // updateBeaten keeps the clock (real seconds) and ends the scene once he has sunk
      complete: () => S.hanging || !!S.fate,
      progress(k) {
        if (S.kick) S.kick.real = k * bossFallDuration;
        if (!cheered && S.kick && S.kick.hit) { cheered = true; Characters.cheer(); Crew.event("won"); }
      },
      frame: k => kickFrame(k * bossFallDuration)
    });
    S.kick.scene = !!played;
    env.refreshHud && env.refreshHud();
  }

  // the world's speed in the kick scene: a seventh through the kick, full speed for the hit, and
  // `fallScale` from just after the hit until he has splashed into the lava (issue #149)
  function kickWorldScale(t) {
    const kick = 1 - (1 - KICK.slowScale) * smooth(0, 0.08, t) * (1 - smooth(KICK.slow, KICK.slow + 0.25, t));
    const from = KICK.impact + KICK.freeze;
    const fall = smooth(from, from + 0.15, t) * (1 - smooth(KICK.plunge + 0.7, KICK.plunge + 1.1, t));
    return kick * (1 - (1 - KICK.fallScale) * fall);
  }
  // ---- the 720 kick: one clock (real seconds since the dash) sets everyone's place ----
  function makeKick(P) {
    const Bw = S.bowser, from = coordsAt(P.pos), ks = Bw.s - KICK.gap, kl = Bw.l;
    return { real: -1, scene: false, from: { s: from.s, l: from.l, h: heightAt(P.pos) }, bs: Bw.s, bl: Bw.l, bh: terrainH(Bw.s, Bw.l),
      ks, kl, kh: terrainH(ks, kl), land: { s: ks - 0.7, l: kl }, hit: false, plunged: false, swishes: 0, snapped: false };
  }
  const lerp = THREE.MathUtils.lerp;
  function fwdAt(s, l) { return GameShared.projectTangent(localPos(s + 0.5, l, 0).sub(localPos(s - 0.5, l, 0)), dirAt(s, l)).normalize(); }
  // how far round the hero has turned (radians): wound back in the coil, part of the turn on the
  // planted foot, the tucked turns in slow motion, then the snap accelerating into his head (4 pi)
  function kickTurn(t) {
    const K = KICK, full = Math.PI * 4;
    if (t < K.settle) return 0;
    if (t < K.coil) return K.coilTurn * smooth(K.settle, K.coil, t);
    if (t < K.plant) return lerp(K.coilTurn, K.groundTurn, smooth(K.coil, K.plant, t));
    const air = full * K.airTurn, slowLen = K.slow - K.plant;
    // launch and the slow turns: a quicker start as he leaves the floor (speed 1.6 down to 0.4 of the mean)
    const slowAt = u => (1.6 * u - 0.6 * u * u) / 1.0;
    if (t < K.slow) return lerp(K.groundTurn, air, slowAt((t - K.plant) / slowLen));
    // the snap starts at the speed the slow turns ended with and accelerates into his head
    const v = (air - K.groundTurn) * 0.4 / slowLen, snapLen = K.impact - K.slow;
    const w = clamp(v * snapLen / (full - air), 0, 1), u = clamp((t - K.slow) / snapLen, 0, 1);
    return air + (full - air) * u * (w + (1 - w) * u);
  }
  // the hero: { s, l, h, pose (the clock of CINE), spin, tilt, trail, grounded }
  function kickHero(t) {
    const K = S.kick, ground = K.kh, top = ground + KICK.lift;
    const a = smooth(0, KICK.settle, t);
    let s = lerp(K.from.s, K.ks, a), l = lerp(K.from.l, K.kl, a);
    let h = lerp(K.from.h, ground, a), pose = 0;
    if (t >= KICK.settle) pose = .35 * smooth(KICK.settle, KICK.coil, t);
    if (t >= KICK.coil) pose = lerp(.35, .58, (t - KICK.coil) / (KICK.plant - KICK.coil));
    if (t >= KICK.plant) {
      const u = clamp((t - KICK.plant) / (KICK.launch - KICK.plant), 0, 1);
      pose = lerp(.58, .75, u);
      h = lerp(ground, top, 1 - (1 - u) * (1 - u));                // pushed off: fast up, slowing at the top
    }
    if (t >= KICK.launch) { pose = lerp(.75, 1.0, smooth(KICK.launch, KICK.slow, t)); h = top + KICK.rise * smooth(KICK.launch, KICK.slow, t); }
    if (t >= KICK.slow) pose = lerp(1.0, 1.10, smooth(KICK.slow, KICK.impact, t));
    const after = t - KICK.impact - KICK.freeze;
    if (t >= KICK.impact) pose = 1.10;                               // held on his head
    if (after > 0) {                                                 // the drop back to the ground, onto the kicking leg
      const u = clamp(after / 0.55, 0, 1);
      pose = after < 0.55 ? lerp(1.10, 1.45, u) : lerp(1.45, 1.6, clamp((after - .55) / .3, 0, 1));
      s = lerp(K.ks, K.land.s, smooth(0, 1, u)); l = K.kl;
      h = lerp(top + KICK.rise, terrainH(K.land.s, K.land.l), u * u);
    }
    const tilt = -0.22 * smooth(KICK.plant, KICK.launch, t) * (1 - smooth(0, 0.5, after));
    return { s, l, h, pose, spin: kickTurn(t), tilt,
      trail: t > KICK.launch - 0.08 && t < KICK.impact + 0.05, grounded: t < KICK.plant || after > 0.55 };
  }
  // Bowser after the blow: an arc over the arena, turning over backwards, into the lava; then he sinks
  function kickBowser(t) {
    const K = S.kick, after = t - KICK.impact - KICK.freeze;
    if (t < KICK.impact) return { s: K.bs, l: K.bl, h: K.bh, tumble: 0 };
    if (after <= 0) return { s: K.bs, l: K.bl, h: K.bh, tumble: -0.35 * smooth(0, KICK.freeze, t - KICK.impact) };
    const u = clamp(after / KICK.fly, 0, 1), endL = HANG.l;   // into the lava under his own cage
    const s = lerp(K.bs, KICK.at, u), l = lerp(K.bl, endL, u);
    let h = lerp(K.bh, KICK.splashDepth - 0.6, u * u) + 4 * 8.5 * u * (1 - u);
    const sink = t - KICK.plunge;
    if (sink > 0) h = Math.min(h, CHASM_LAVA - 0.2 - BURN_SINK * sink);   // sinking slowly as he burns (lavaSplash)
    return { s, l, h, tumble: -0.35 - 5.4 * u - 1.2 * smooth(0, 1, Math.max(0, sink)) };
  }
  // the shots: low and from the side, looking up at the kick; then beside his flight; then at the lava
  function kickFrame(t) {
    const K = S.kick;
    if (!K) return null;
    const fwd = fwdAt(K.bs, K.bl), up = dirAt(K.bs, K.bl), side = new V3().crossVectors(up, fwd).normalize();
    const shake = (amp, f) => side.clone().multiplyScalar(amp * Math.sin(t * f)).addScaledVector(up, amp * 0.7 * Math.cos(t * f * 1.3));
    if (t < KICK.impact + 0.45) {
      // the camera stands low beside the line of the kick and turns slowly round, a little closer each moment
      // the focus rises with him: his chest in the coil, the height of the kick once he is up
      const focus = worldPos((K.ks + K.bs) / 2 - 0.6 * (1 - smooth(KICK.plant, KICK.launch, t)), K.kl,
        K.kh + lerp(1.3, KICK.lift + 0.55, smooth(KICK.coil, KICK.launch + 0.3, t)));
      const k = smooth(0, KICK.impact, t), hit = smooth(KICK.impact, KICK.impact + 0.08, t);
      // close on the coil, wider as he leaves the ground, then closing in on the kick
      const ang = 1.08 + 0.62 * k, distance = 4.4 + 1.9 * smooth(KICK.coil, KICK.launch + 0.2, t) - 1.2 * smooth(KICK.launch, KICK.impact, t) - 0.9 * hit;
      const dir = fwd.clone().multiplyScalar(-Math.cos(ang)).addScaledVector(side, Math.sin(ang));
      const ground = worldPos((K.ks + K.bs) / 2, K.kl, K.kh + 0.35);
      const pos = ground.addScaledVector(dir, distance);
      const jolt = (1 - smooth(KICK.impact, KICK.impact + 0.4, t)) * hit;
      return { pos: pos.add(shake(0.22 * jolt, 47)), look: focus, cut: true };
    }
    const b = kickBowser(t), body = worldPos(b.s, b.l, b.h + 2);
    if (t < KICK.plunge - 0.3) {
      // beside his flight, low, trailing a little behind him
      const pos = worldPos(b.s - 5, b.l + 12.5, terrainH(b.s - 5, b.l + 12.5) + 0.6);
      return { pos, look: body, cut: true };
    }
    // down in the chasm at the level of the lava, from the side
    const lava = worldPos(KICK.at, HANG.l, KICK.splashDepth + 2.6);
    const sink = Math.max(0, t - KICK.plunge), jolt = Math.max(0, 1 - sink / 0.5) * (sink > 0 ? 1 : 0);
    const pos = worldPos(KICK.at - 1.2, HANG.l + 12, 0.15);   // the camera floor counts the lava as -0.7; a 12-unit chord sags 0.18
    // the clearance is tested from just above the lava: the sinking body is below the camera's floor
    return { pos: pos.add(shake(0.3 * jolt, 39)), look: lava.lerp(body, 0.35 * (1 - smooth(0, 0.6, sink))), cut: true,
      clearanceLook: worldPos(KICK.at, HANG.l, 0.4) };
  }

  function updateBeaten(dt, ctx, hs, hl) {
    if (!S.beaten) return;
    if (S.fate) { updateFate(dt, ctx); return; }
    if (S.hanging) return;
    S.beatenT += dt;
    const E = LAYOUT.edge, P = ctx.P;
    if (!S.kick) S.kick = makeKick(P);                         // beaten without the dash (a debug shortcut): no scene, game clock
    const K = S.kick;
    // the scene's real clock; without a scene (?fx=-drama) the game clock
    if (!K.scene) K.real = (K.real < 0 ? 0 : K.real) + dt;
    const t = Math.max(0, K.real);
    // the hero
    const hero = kickHero(t), hp = worldPos(hero.s, hero.l, hero.h), hu = dirAt(hero.s, hero.l);
    P.cine = Object.assign(P.cine || {}, { pos: hp, up: hu, face: fwdAt(hero.s, hero.l), pose: hero.pose, spin: hero.spin, tilt: hero.tilt, trail: hero.trail, grounded: hero.grounded });
    const turns = Math.floor(Math.max(0, kickTurn(t)) / Math.PI);   // a whoosh every half turn
    if (turns > K.swishes && t < KICK.impact) { K.swishes = turns; ctx.Audio.effect("swish", { force: 0.35 + 0.15 * turns, duration: 0.45 }); }
    if (!K.snapped && t >= KICK.slow) { K.snapped = true; ctx.Audio.effect("punchRelease"); }
    // Bowser
    const b = kickBowser(t);
    S.dizzy.visible = !K.hit;
    if (!K.hit && t >= KICK.impact) {
      K.hit = true;
      const head = worldPos(K.bs, K.bl, K.bh + 3.4);
      ctx.Audio.effect("slowHit"); ctx.Audio.boom(); ctx.Audio.roar(); ctx.shake(1);
      Drama.pulse("white", 0.45);
      ctx.Particles.spawn(head, 0xfff0a0, 70, 9);
      GameFx.debris(head, 0xffd060, 14, 7, 0.6);
      if (ctx.say) ctx.say("bowser", "ג׳וניוררר!", bowser);       // over the kick, without stopping it (issue #117)
    }
    placeAt(bowser, b.s, b.l, b.h, K.ks - 10, K.kl);              // he keeps facing the hero's side as he flies
    // turning over backwards about his middle, not his feet
    const c = 2.2, a = b.tumble;
    bowser.inner.rotation.set(a, 0, 0.25 * Math.sin(a * 0.7));
    bowser.inner.position.set(0, c - c * Math.cos(a), -c * Math.sin(a));
    if (!K.plunged && t >= KICK.plunge) {                         // into the lava: the splash, and he starts to burn
      K.plunged = true;
      ctx.cue("bossFall");
      lavaSplash(ctx, b.s, b.l);
    }
    if (S.burnT >= 0) {
      S.burnT += dt;
      S.burnPuff -= dt;
      if (S.burnPuff <= 0) {                                       // smoke and sparks rise off him while he burns
        S.burnPuff = 0.09;
        const up = dirAt(b.s, b.l), at = worldPos(b.s + (Math.random() - 0.5) * 2, b.l + (Math.random() - 0.5) * 2, CHASM_LAVA + 0.3);
        Dust.impact(at, up, _burnDir.set(Math.random() - 0.5, 0, Math.random() - 0.5).normalize(), 0.9, 0x2e2422);
        ctx.Particles.spawn(at, 0xff7a24, 6, 3.2);
      }
    }
    if (t >= KICK.end - 0.05) {
      // he is under the lava; the hero stands where he landed. Then he comes up small (issue #149)
      bowser.visible = false; bowser.inner.position.set(0, 0, 0); bowser.inner.rotation.set(0, 0, 0);
      P.cine = null; P.grounded = true; P.vel.set(0, 0, 0);
      S.kick = null;
      startFate(ctx);
    }
  }
  // the young villain slips over the edge, and the hero has to reach out to him (#127)
  function startHanging(ctx) {
    const E = LAYOUT.edge;
    S.hanging = true; S.jr.phase = "hang"; S.jr.t = 0;
    jr.g.visible = true; jr.paint.visible = false;
    ctx.Audio.boom(); ctx.shake(0.4);
    ctx.toast("באוזר ג׳וניור מחליק מעבר לקצה!", 2600);
    updateEnding(0, ctx, E.s - 3, 0, 0);                         // he hangs there from the first frame of the scene
    const edgeH = terrainH(E.s - .5, E.l);
    talk(ctx, "at-the-edge", {
      score: "tension", heading: "שפת המצוק מתפוררת", text: "הושיטו לו יד", color: "warm",
      start() { faceHero(ctx, worldPos(E.s, E.l, edgeH)); },
      lines: [
        { who: "jr", mood: "surprise", text: "אבא?! אבאאא!", jr: "flail" },
        { who: "jr", mood: "worry", text: "הצילו! אני מחליק!", jr: "flail" }
      ],
      frame(i, t) {
        const pos = i === 0 ? worldPos(E.s - 5 + 0.2 * t, E.l + 4, edgeH + 2.8) : worldPos(E.s + 2.4, E.l + 3.6, edgeH + 5);
        return { pos, look: jrHead() };
      },
      finish() { ctx.hint("המכחול נפל לתהום… התקרבו לקצה ולחצו על אגרוף כדי להושיט לו יד.", 9000); }
    });
  }

  // ---- after the lava (issue #149): he comes up small, says a word, and his own cage takes him ----
  // S.fate = { phase: shrink | small | cage | hung, t }: each phase has its scene; its clock is the
  // game's (the scenes do not slow the world), so without scenes (?fx=-drama) it plays the same.
  const LAVA_UP = -3.3;                                         // his feet in the lava, up to his ankles
  function startFate(ctx) {
    S.fate = { phase: "shrink", t: 0, bub: 0, pulsed: 0, up: false };
    S.burnT = -1; S.glow = 0; S.soot = 1;                       // the lava put his fire out; he comes up black with soot
    const played = ctx.scene("bowser-shrinks", {
      score: "curse", heading: "התהום", text: "מי עולה מהלבה?", color: "warm", duration: SHRINK.end + 2,
      complete: () => S.fate && S.fate.phase !== "shrink",
      finish: () => { if (S.fate && S.fate.phase === "shrink") { S.fate.t = SHRINK.end; shrinkAt(S.fate, 0, ctx); endShrink(ctx); } },
      frame: () => shrinkFrame()
    });
    if (!played) shrinkAt(S.fate, 0, ctx);
  }
  function updateFate(dt, ctx) {
    const F = S.fate;
    if (F.phase === "shrink") { F.t += dt; shrinkAt(F, dt, ctx); if (F.t >= SHRINK.end) endShrink(ctx); }
    else if (F.phase === "small") { F.t += dt; smallIdle(); }
    else if (F.phase === "cage") { F.t += dt; cageAt(F, ctx); if (F.t >= CAGE.end) endCage(ctx); }
    else updateHung(dt);
  }
  // the size of him at a moment of SHRINK: one step down at each pulse
  function shrinkSize(t) {
    let k = SHRINK.sizes[0];
    SHRINK.pulses.forEach((p, i) => { k = lerp(k, SHRINK.sizes[i + 1], smooth(p, p + SHRINK.pulse, t)); });
    return k;
  }
  function shrinkAt(F, dt, ctx) {
    const t = F.t, at = worldPos(HANG.s, HANG.l, CHASM_LAVA + 0.1), up = dirAt(HANG.s, HANG.l);
    // the lava bubbles where he went down
    F.bub -= dt;
    if (t < SHRINK.up && F.bub <= 0 && dt > 0) {
      F.bub = 0.12;
      const p = worldPos(HANG.s + (Math.random() - 0.5) * 2.4, HANG.l + (Math.random() - 0.5) * 2.4, CHASM_LAVA + 0.15);
      ctx.Particles.spawn(p, Math.random() < 0.5 ? 0xff8a2a : 0xffc050, 5, 2.2);
      if (Math.random() < 0.35) { GameFx.ripple(p, up, 1.6, 1); ctx.Audio.tone(70 + Math.random() * 40, 0.16, "sine", 0.08, 45); }
    }
    if (t < SHRINK.bubble) { bowser.visible = false; return; }
    if (!F.up) {                                                // he breaks the surface
      F.up = true; bowser.visible = true;
      ctx.Particles.spawn(at, 0xff8a2a, 40, 6); GameFx.ripple(at, up, 4, 2);
      Dust.impact(at, up, _burnDir.set(0, 0, 1), 1.2, 0x4a4040);
      ctx.Audio.fire({ duration: 0.6, force: 0.5 });
    }
    // up out of the lava, then a step smaller at each pulse, with a burst of steam and a falling note
    const k = smooth(SHRINK.bubble, SHRINK.up, t), size = shrinkSize(t);
    bowser.scale.setScalar(size);
    let squash = 0;
    SHRINK.pulses.forEach((p, i) => {
      const u = (t - p) / SHRINK.pulse;
      if (u > 0 && u < 1) squash = Math.sin(u * Math.PI) * (1 - u);
      if (t >= p && F.pulsed <= i && dt >= 0) {
        F.pulsed = i + 1;
        const head = worldPos(HANG.s, HANG.l, LAVA_UP + 3 * SHRINK.sizes[i]);
        for (let n = 0; n < 4; n++) Dust.impact(head, up, _burnDir.set(Math.cos(n * 1.6 + i), 0, Math.sin(n * 1.6 + i)), 1.1 - 0.2 * i, 0xd8d2cc);
        ctx.Audio.tone(330 - 70 * i, 0.32, "triangle", 0.12, 170 - 40 * i);
      }
    });
    bowser.inner.scale.set(1 + 0.16 * squash, 1 - 0.2 * squash, 1 + 0.16 * squash);
    bowser.inner.rotation.set(0, 0, t > SHRINK.pulses[2] ? 0.12 * Math.sin(t * 2.6) : 0);
    S.soot = lerp(1, 0.45, smooth(SHRINK.up, SHRINK.pulses[2] + SHRINK.pulse, t));
    S.dizzy.visible = t > SHRINK.pulses[2] + 0.3; S.dizzy.rotation.y = S.t * 4;
    placeAt(bowser, HANG.s, HANG.l, lerp(CHASM_LAVA - 3.4, LAVA_UP, k), LAYOUT.edge.s - 4, 0);
  }
  function endShrink(ctx) {
    const F = S.fate;
    if (F.phase !== "shrink") return;
    F.phase = "small"; F.t = 0; F.sneezed = false;
    bowser.inner.scale.set(1, 1, 1);
    talk(ctx, "bowser-small", {
      score: null, heading: "התהום", text: "באוזר?", color: "warm",
      lines: [
        { who: "bowserSmall", mood: "surprise", text: "מה… מה קרה? למה הכול פה כל כך גדול?", bowser: "talk" },
        { who: "bowserSmall", text: "אני המלך באוזר! גוואה… גווא… אפצ׳י!", bowser: "up" }
      ],
      act(i, t, dt) {
        smallIdle();
        // the roar comes out as a sneeze of smoke, not fire
        if (i === 1 && !F.sneezed && t > 0.4 && typeof Dialogue !== "undefined" && Dialogue.done) {
          F.sneezed = true;
          const mouth = bowserHead(), up = dirAt(HANG.s, HANG.l);
          for (let n = 0; n < 3; n++) Dust.impact(mouth, up, _burnDir.set(-1, 0, (n - 1) * 0.4).normalize(), 0.7, 0x5a5050);
          ctx.Audio.tone(520, 0.12, "square", 0.06, 260);
        }
      },
      frame: (i, t) => smallShot(t),
      finish: () => startCage(ctx)
    });
  }
  function smallIdle() {
    S.dizzy.visible = S.fate.phase === "small"; S.dizzy.rotation.y = S.t * 4;
    bowser.inner.rotation.set(0, 0, 0.1 * Math.sin(S.t * 2.6));
    placeAt(bowser, HANG.s, HANG.l, LAVA_UP, LAYOUT.edge.s - 4, 0);
  }
  function startCage(ctx) {
    const F = S.fate;
    if (!F || F.phase !== "small") return;
    F.phase = "cage"; F.t = 0; F.slammed = false; F.clank = 0;
    S.dizzy.visible = false;
    ctx.Audio.tone(150, 0.55, "sawtooth", 0.07, 95);                                // the chain gives with a creak
    const played = ctx.scene("bowser-caged", {
      score: "solve", heading: "התהום", text: "הכלוב התלוי", color: "warm", duration: CAGE.end + 2,
      complete: () => S.fate && S.fate.phase !== "cage",
      finish: () => { if (S.fate && S.fate.phase === "cage") { S.fate.t = CAGE.end; cageAt(S.fate, ctx); endCage(ctx); } },
      frame: () => cageFrame()
    });
    if (!played) cageAt(F, ctx);
  }
  // where the bottom of the cage is at a moment of CAGE, and how it swings
  function cageBottom(t) {
    if (t < CAGE.release) return HANG.high;
    if (t < CAGE.slam) { const u = (t - CAGE.release) / (CAGE.slam - CAGE.release); return lerp(HANG.high, HANG.low, u * u); }
    if (t < CAGE.hoist) return HANG.low;
    return lerp(HANG.low, HANG.hang, smooth(CAGE.hoist, CAGE.up, t));
  }
  function cageAt(F, ctx) {
    const t = F.t, bottom = cageBottom(t), up = dirAt(HANG.s, HANG.l);
    if (!F.slammed && t >= CAGE.slam) {                         // round him in the lava: a clang, a splash
      F.slammed = true;
      const at = worldPos(HANG.s, HANG.l, CHASM_LAVA + 0.2);
      ctx.Particles.spawn(at.clone().addScaledVector(up, 0.4), 0xff8a2a, 60, 7);
      GameFx.ripple(at, up, 5, 3); GameFx.debris(at, 0xff5a1a, 10, 6, 1);
      ctx.Audio.boom(); ctx.Audio.tone(880, 0.3, "square", 0.07, 520); ctx.shake(0.5);
    }
    if (t > CAGE.hoist && t < CAGE.up) {                        // the chain clanks as it pulls him up, dripping lava
      F.clank -= 1 / 60;
      if (F.clank <= 0) {
        F.clank = 0.22;
        ctx.Audio.tone(240, 0.06, "square", 0.05);
        if (t < CAGE.hoist + 0.8) ctx.Particles.spawn(worldPos(HANG.s, HANG.l, bottom), 0xff7a24, 6, 1.5);
      }
    }
    const since = t - CAGE.slam;
    const swing = since > 0 ? 0.09 * Math.exp(-since / 2.2) * Math.sin(since * 3.1) : 0.02 * Math.sin(t * 30) * (t < CAGE.release ? 1 : 0);
    placeCage(bottom, swing);
    S.bowserGest = since > 0 && since < 1.4 ? { up: 1 } : null;                  // caught: both arms up
    if (since > 0) placeInCage(Math.max(LAVA_UP, bottom + HANG.floor), swing);   // inside it once it is round him
    else smallIdle();
  }
  function endCage(ctx) {
    const F = S.fate;
    if (F.phase !== "cage") return;
    F.phase = "hung"; F.t = 0; S.bowserGest = null;
    startHanging(ctx);
  }
  // his cage hangs over the chasm, swinging a little, for the rest of the star
  function updateHung(dt) {
    const F = S.fate;
    F.t += dt;
    const swing = 0.03 * Math.sin(S.t * 1.7) + 0.05 * Math.exp(-F.t / 2) * Math.sin(F.t * 3.1);
    placeCage(HANG.hang, swing);
    placeInCage(HANG.hang + HANG.floor, swing);
  }
  // the cage (and the chain up to the crane) with its bottom at h, swung by `swing` radians toward the edge
  function placeCage(h, swing) {
    if (!S.hangCage) return;
    const len = HANG.anchorH - (h + HANG.top + 0.3), ds = Math.sin(swing) * len;
    placeAt(S.hangCage, HANG.s + ds, HANG.l, h + (1 - Math.cos(swing)) * len, LAYOUT.edge.s - 4, 0);
    S.hangCage.rotateX(-swing);
    const top = new V3(0, HANG.top + 0.3, 0).applyQuaternion(S.hangCage.quaternion).add(S.hangCage.position);
    const span = S.craneTip.clone().sub(top), n = span.length();
    S.chain.position.copy(top);
    S.chain.quaternion.setFromUnitVectors(_yAxis, span.divideScalar(n));
    S.chain.scale.set(1, n, 1);
    S.chainLen = n;
  }
  const _yAxis = new V3(0, 1, 0);
  function placeInCage(feet, swing) {
    const len = HANG.anchorH - (feet - HANG.floor + HANG.top + 0.3), ds = Math.sin(swing) * len;
    placeAt(bowser, HANG.s + ds, HANG.l, feet, LAYOUT.edge.s - 4, 0);
    bowser.rotateX(-swing);
    bowser.inner.rotation.set(0, 0, 0);
  }
  // the shots: low in the chasm from the side as he comes up; closer while he talks; wide for the cage
  const edgeLook = () => worldPos(HANG.s, HANG.l, 0.4);
  function shrinkFrame() {
    const t = S.fate ? S.fate.t : 0, k = smooth(SHRINK.bubble, SHRINK.end, t);
    const pos = worldPos(HANG.s - 1.2 - 1.4 * k, HANG.l + 8.5 - 3 * k, 0.15 + 0.2 * k);
    return { pos, look: worldPos(HANG.s, HANG.l, CHASM_LAVA + 1 - 0.3 * k), cut: true, clearanceLook: edgeLook() };
  }
  function smallShot(t) {
    const pos = worldPos(HANG.s - 3.6 + 0.15 * Math.min(t, 3), HANG.l + 2.4, 0.1);
    return { pos, look: worldPos(HANG.s, HANG.l, LAVA_UP + 0.8), clearanceLook: edgeLook() };
  }
  function cageFrame() {
    // from the side, over the chasm (it runs round the moon): the cage high up and he small in the
    // lava below it, then the cage as it comes up, a little closer
    const t = S.fate ? S.fate.t : 0, bottom = cageBottom(t);
    const both = (bottom + HANG.top / 2 + LAVA_UP + 0.6) / 2, k = smooth(CAGE.hoist, CAGE.end, t);
    const look = worldPos(HANG.s, HANG.l, t < CAGE.slam ? both : bottom + 1.6);
    const pos = worldPos(HANG.s - 2.5 + 0.5 * k, HANG.l + 13 - 4 * k, 1.2 + 0.4 * k);
    return { pos, look, cut: true, clearanceLook: edgeLook() };
  }

  // the splash when he falls into the chasm: glowing drops, molten chunks, a cloud of smoke, a hiss and his roar
  const CHASM_LAVA = -3, BURN_SINK = 3.6;                  // the chasm's lava sheet (buildLava); how fast he sinks in it
  const _burnDir = new V3();
  function lavaSplash(ctx, s, l) {
    S.burnT = 0; S.burnPuff = 0;
    const up = dirAt(s, l), at = worldPos(s, l, CHASM_LAVA + 0.2);
    ctx.Particles.spawn(at.clone().addScaledVector(up, 0.6), 0xff8a2a, 110, 11);
    ctx.Particles.spawn(at.clone().addScaledVector(up, 1.2), 0xffd060, 40, 7);
    GameFx.debris(at, 0xff5a1a, 24, 11, 1.7);
    GameFx.ripple(at, up, 6, 3);
    Dust.land(at, up, "ash", 16, 2.2);
    ctx.Audio.fire({ duration: 1.1, force: 1 }); ctx.Audio.boom({ force: 1.2 }); ctx.Audio.roar();
    ctx.shake(0.5);
  }
  function updateEnding(dt, ctx, hs, hl, hh) {
    const J = S.jr, E = LAYOUT.edge;
    if (!S.saved) {
      // Keep the body over the drop and the interaction point on solid ground.
      J.s = LAYOUT.chasm.s0 + 0.55; J.l = E.l; J.h = terrainH(E.s - 0.5, 0) - 0.85 + 0.08 * Math.sin(S.t * 9);
      placeAt(jr.g, J.s, J.l, J.h, E.s - 3, 0);
      jr.brush.visible = false;
      return;
    }
    S.savedT += dt;
    // Lift clear of the lip before pulling him onto the plateau.
    const k = smooth(0.38, 1, S.savedT), land = E.s - 1.5;
    J.s = lerp(S.rescueS, land, k);
    J.h = lerp(S.rescueH, terrainH(land, E.l), smooth(0, 0.38, S.savedT)) + 0.32 * Math.sin(Math.PI * k);
    if (S.jrFace) placeAt(jr.g, J.s, 0, J.h, S.jrFace.s, S.jrFace.l);              // the one he talks to (issue #149)
    else placeAt(jr.g, J.s, 0, J.h, S.savedT < 2 ? hs : E.s + 10, S.savedT < 2 ? hl : 6);
    jr.brush.visible = S.savedT > 1.6;
    if (S.savedT > 1.7 && !S.thanked) {                  // up on the ledge, brush in hand: they talk (issue #117)
      S.thanked = true;
      const pit = worldPos((LAYOUT.chasm.s0 + LAYOUT.chasm.s1) / 2, 0, CHASM_LAVA);
      talk(ctx, "thanks", {
        score: "home", heading: "על שפת המצוק", text: "חזרתם לעזור לו", color: "gold",
        start() {
          // he pulled the young villain up onto his own spot: a step back, so they stand face to face
          const P = ctx.P, at = coordsAt(P.pos), js = S.jr.s;
          if (dist(at.s, at.l, js, 0) < 2.4) {
            const back = Math.min(at.s, js - 2.4);
            ctx.teleport(worldPos(back, at.l, floorAt(back, at.l, heightAt(P.pos) + 1)), worldPos(js, 0, 0).sub(worldPos(back, at.l, 0)));
          }
          faceHero(ctx, jrHead());
        },
        // issue #149: his father hangs small in his own cage over the chasm, and the three of them talk
        lines: [
          { who: "bowserSmall", text: "ג׳וניור! אל תדאג, הכול בשליטה! זה… זה הכלוב שלי. אני בניתי אותו!", bowser: "fist", jr: "shy", jrFace: "cage" },
          { who: "jr", mood: "think", text: "אבא, אמרת לי שמריו הוא האויב. אז למה הוא חזר בשבילי?", jr: "shy", jrFace: "cage" },
          { who: "bowserSmall", text: "כי… כי הוא… אממ…", bowser: "down", jrFace: "cage" },
          { who: "bowserSmall", text: "תגיד לו תודה, ג׳וניור.", bowser: "down", jrFace: "cage" },
          { who: "jr", mood: "joy", text: "תודה, מריו. ומה יהיה עם אבא שלי?", jr: "shy", jrFace: "hero" },
          { who: "hero", mood: "focus", text: "זה תלוי בו.", jrFace: "hero" },
          { who: "bowserSmall", mood: "joy", text: "תלוי בי?! אני תלוי פה בשרשרת!", bowser: "fist", jrFace: "cage" },
          { who: "jr", text: "אבא, איך תצא מהכלוב?", jr: "shy", jrFace: "cage" },
          { who: "bowserSmall", text: "השומרים שלי במצודה. אקרא להם שיבואו לפתוח לי!", bowser: "talk", jrFace: "cage" },
          { who: "jr", text: "ואתה מבטיח שלא תרדוף אחרי מריו והחברים שלו?", jr: "talk", jrFace: "cage" },
          { who: "bowserSmall", text: "טוב, מבטיח! אבל אל תספרו לאף אחד שנלכדתי בכלוב שלי!", bowser: "fist", jrFace: "cage" },
          { who: "jr", text: "אצייר לך דרך הביתה, אבא. ניפגש שוב!", jr: "wave", jrFace: "cage" },
          { who: "hero", text: "קדימה, כולם הביתה!", hero: "up", jr: "up", friends: "up", start: () => Characters.cheer() }
        ],
        frame(i, t) {
          const h = terrainH(E.s - .5, E.l);
          if (i === 0 || i === 6 || i === 8 || i === 10) return { pos: worldPos(E.s - 1.2, 3.2, h + 1.7), look: bowserHead() };  // from the edge, over his son's shoulder
          if (i === 2 || i === 3) return { pos: worldPos(HANG.s - 3.6 + 0.08 * t, HANG.l + 1.1, 0.8), look: bowserHead() };   // close on him through the bars, his head down
          if (i === 1 || i === 7 || i === 9 || i === 11) return { pos: worldPos(E.s + 1.9, 2.4, h + 1.1), look: jrHead() };  // from over the chasm, at the son's face
          if (i === 4) return sideShot(jrHead(), heroHead(ctx), 3.4, 0.5, 1.6, 0.2);
          if (i === 5) return sideShot(heroHead(ctx), jrHead(), 3.6, 0.5, 1.6, 0.2);
          return sideShot(heroHead(ctx), jrHead(), 7, 1.6, -1.5);
        }
      });
    }
    if (S.savedT > 2) {                                  // he paints the road home
      const kk = Math.min(1, (S.savedT - 2) / 2.5);
      jr.brush.rotation.x = -1.2 + 0.8 * Math.sin(S.t * 8);
      S.road.forEach(r => { r.visible = true; r.geometry.setDrawRange(0, Math.floor(r.geometry.index.count * kk / 3) * 3); });
    }
    if (S.savedT > 5.2 && !S.won) {
      S.won = true; split("home");
      if (env.win) env.win();
    }
  }
  function reachOut(ctx) {
    S.rescueS = S.jr.s; S.rescueH = S.jr.h;
    S.saved = true; S.savedT = 0;
    if (!ctx.scene("reach-out", {
      score: "home", heading: "על שפת המצוק", text: "חזרתם לעזור לו",
      color: "gold", duration: 1.9, frame: () => cameraShot(ctx.P)
    })) ctx.Audio.victory();
    else Characters.cheer();
    ctx.toast("מריו אוחז ביד של באוזר ג׳וניור.", 2600);
  }

  // ---- punch: deflect, the young villain, cages, reaching out at the end ----
  function aim(P, dir, up) {
    const m = P.pos.clone().sub(center);
    let best = null, bestD = 4.5;
    const consider = (local, ok) => {
      if (!ok) return;
      const d = local.distanceTo(m); if (d >= bestD) return;
      const to = GameShared.projectTangent(local.clone().sub(m), up);
      if (to.lengthSq() < 1e-6 || to.normalize().dot(dir) < 0.2) return;
      best = to; bestD = d;
    };
    for (const b of S.balls) if (!b.back) consider(localPos(b.ps, b.pl, b.ph + 0.7), S.hasDeflect);
    const J = S.jr;
    consider(localPos(J.s, J.l, J.h + 0.8), J.state === "blind" || (J.phase === "hang" && !S.saved));
    LAYOUT.cages.forEach((c, i) => consider(localPos(c.s, c.l, 1.2), S.cages[i] === "cracked"));
    return best || dir;
  }
  function punchHit(P, fwd, up) {
    const ctx = env, c = coordsAt(P.pos), hh = heightAt(P.pos);
    const m = P.pos.clone().sub(center);
    const reach = (local, r) => {
      const v = local.clone().sub(m), along = v.dot(fwd);
      if (along < -0.6 || along > (r || 2.6)) return false;
      if (P.punchStyle === "uppercut") {
        // Sweep slightly wider and catch a rising target without moving the collision capsule.
        const height = v.dot(up);
        if (height < -0.65 || height > 2.65) return false;
        return v.addScaledVector(fwd, -along).addScaledVector(up, -height).length() < 2.15;
      }
      return v.addScaledVector(fwd, -along).length() < 1.8;
    };
    // a paint ball rolling at the hero goes back where it came from
    if (S.hasDeflect) for (const b of S.balls) if (!b.back && reach(localPos(b.ps, b.pl, b.ph + 0.7), 3.4)) { deflect(b, ctx, up, fwd); return 1; }
    const J = S.jr;
    if (J.phase === "pillar" && J.state === "blind" && reach(localPos(J.s, J.l, J.h + 0.8), 2.8)) { hitJr(ctx, up, fwd); return 1; }
    if (J.phase === "hang" && !S.saved && dist(c.s, c.l, LAYOUT.edge.s, LAYOUT.edge.l) < 2.8) { reachOut(ctx); return 1; }
    for (let i = 0; i < LAYOUT.cages.length; i++) {
      const cg = LAYOUT.cages[i];
      if (S.cages[i] === "none" || S.cages[i] === "open" || dist(c.s, c.l, cg.s, cg.l) > 3.2) continue;
      if (S.cages[i] === "cracked" && P.punchPower) { freeCage(i, ctx, up, fwd); return 1; }
      Dust.impact(worldPos(cg.s, cg.l, 1.2), up, fwd, 0.8);
      ctx.Audio.tone(200, 0.1, "square", 0.1);
      once(S.cages[i] === "cracked" ? "needPower" : "cageHard", ctx, S.cages[i] === "cracked"
        ? "כמעט! החזיקו את כפתור האגרוף עד שהאגרוף יזהר ואז שחררו."
        : "הכלוב קשיח מדי. עמדו מולו וקפצו הצידה כשבאוזר מסתער, כדי שיתנגש בו.", 6000);
      return 1;
    }
    const Bw = S.bowser;
    if (S.caged && !S.beaten && dist(c.s, c.l, Bw.s, Bw.l) < 3) { Dust.impact(worldPos(Bw.s, Bw.l, 1.2), up, fwd, 0.8); ctx.Audio.tone(160, 0.12, "square", 0.1); once("bowserHard", ctx, S.final ? "זנקו לתוך באוזר כשהוא מתנשף אחרי הרקיעה!" : "באוזר חזק מדי. שחררו קודם את החברים שלכם!", 5000); return 1; }
    return 0;
  }

  // ---- hints, checkpoints ----
  function once(key, ctx, text, ms) { if (!S.hints[key]) { S.hints[key] = true; ctx.hint(text, ms || 6000); } }
  // The painted bridges (issue #154): Luigi met the same trick at the huts on star 3, and tells the
  // hero what he learnt there only when the hero is stuck (js/companion-hints.js)
  const atLuigi = () => friends.luigi;
  const bridgeHelp = CompanionHints.ladder("bridges", {
    steps: [
      { who: "brother", obj: atLuigi, text: "מריו! בביצה הוא צייר לי בקתות מזויפות. אתה יודע איך גיליתי איזו מהן אמיתית?" },
      { who: "brother", obj: atLuigi, text: "רק האור של הבקתה האמיתית השתקף במים. אולי גם הלבה עובדת ככה?" },
      { hint: "הסתכלו על הלבה: רק הגשר האמיתי משתקף בה." }
    ],
    praise: { who: "brother", obj: atLuigi, text: "ישר על הגשר האמיתי! לי זה לקח הרבה יותר זמן בביצה." }
  });
  function updateHints(ctx, s, l) {
    const h = (k, cond, text, ms) => { if (cond) once(k, ctx, text, ms); };
    h("land", S.t > 0.5 && s < 4, "ירח הכבשן! אגם לבה, הרי געש והמצודה של באוזר…\nוממש למטה מחכה באוזר ג׳וניור עם המכחול.", 8000);
    h("slope", s > 4 && s < 12, "הוא מגלגל כדורי צבע במורד המדרון. התחמקו מהם!");
    h("shore", s > 44 && s < 50 && !S.hasDeflect, "מטבעות! אספו 8 כדי לקנות אגרוף הדיפה במזבח שליד החוף.");
  }
  function split(name) { if (S.splits.some(x => x.name === name)) return; const prev = S.splits.length ? S.splits[S.splits.length - 1].t : 0; S.splits.push({ name, t: S.t, seg: S.t - prev }); }
  function checkpointUpdate(ctx, s, l, hh) {
    if (!ctx.grounded) return;
    const cps = LAYOUT.checkpoints;
    for (let i = cps.length - 1; i > S.cp; i--) if (s >= cps[i].s && s < cps[i].s + 20 && Math.abs(l) < 12 && hh > -0.5) { S.cp = i; split(cps[i].name); break; }
  }
  function respawn(P, hooks, hurtRestore) {
    const cp = LAYOUT.checkpoints[S.cp];
    const pos = worldPos(cp.s, cp.l, terrainH(cp.s, cp.l) + 0.05);
    hooks.teleport(pos, GameShared.projectTangent(T, pos.clone().sub(center).normalize()));
    if (hurtRestore) hooks.restoreHealth();
    hooks.fade();
    S.balls.length = 0;
  }

  function update(dt, ctx) {
    const P = ctx.P;
    S.t += dt;
    if (lavaMat) lavaMat.uniforms.time.value = S.t;
    floraTime.value = S.t; floraGlow.value = 0.85 + 0.25 * Math.sin(S.t * 1.7) + 0.5 * ((GameShared.sky && GameShared.sky.night) || 0);
    if (volcanoSmoke) volcanoSmoke.material.uniforms.time.value = S.t;
    if (volcanoBurst) volcanoBurst.material.uniforms.time.value = S.t;
    const at = coordsAt(P.pos), c = view(at), hh = heightAt(P.pos);
    updateShrine(ctx, c.s, c.l);
    updateBridges(dt, ctx, c.s, c.l, hh);
    updateJr(dt, ctx, c.s, c.l, hh);
    revealJrLedge(ctx);
    updateBalls(dt, ctx, c.s, c.l, hh);
    updateIntro(dt, ctx, c.s, c.l);
    updateBowser(dt, ctx, c.s, c.l, hh);
    updateFireGlow(dt);
    updateWave(dt, ctx, c.s, c.l, hh);
    updateFriends(dt, ctx, c.s, c.l);
    updateShield(dt, P, ctx, c.s, c.l, hh);
    updateFinalHit(P, ctx, c.s, c.l, hh);
    updateBeaten(dt, ctx, c.s, c.l);
    poseBowser(dt);
    for (const co of coins) if (!co.taken && !co.hidden) {
      co.spin.rotation.y += dt * 3;
      if (Math.hypot(c.s - co.s, c.l - co.l) < 1.2 && Math.abs(hh - co.h - 0.6) < 1.6) takeCoin(co, ctx);
    }
    updateHints(ctx, c.s, c.l);
    bridgeHelp.update(dt, ctx, c.s > LAYOUT.slope.s1 - 1 && c.s < LAYOUT.lake.s1 + 1, c.s > LAYOUT.lake.s1 + 1 && hh > -0.5);
    checkpointUpdate(ctx, c.s, c.l, hh);
    if (!S.won && inLava(at.s, at.l, hh)) ctx.die("fire", -.7);
  }

  const view = Roam.view(LAYOUT.edgeL);
  function constrain(P, curH) { Roam.fence(P, coordsAt(P.pos), LAYOUT.edgeL, curH, worldPos, B); }
  // the lava he can fall into: the lake, the channel and the chasm, and up on the volcanoes the
  // craters and the streams that run from them
  function inLava(s, l, hh) {
    if ((lavaDepth(s, l) > .05 && hh < -.75) || hh < LAYOUT.fallRespawn) return true;
    if (!FX.roam || !FX.volcano || Math.abs(l) < 30) return false;
    for (const V of VOLCANOES) {
      const p = polarOf(V, s, l);
      if (p.rho > V.r) continue;
      if (p.rho < V.mouth * 0.8 && hh < terrainH(s, l) + V.top - V.depth + 2.5) return true;
      if (hh < terrainH(s, l) + volcanoH(V, p.rho, p.th) + 0.4 && streamsOf(V).some(st => streamAt(V, st, p))) return true;
    }
    return false;
  }

  // ---- camera ----
  function cameraFloor(pos) {
    const u = _c.copy(pos).sub(center);
    const h = u.length() - R; u.normalize();
    const c = coordsOf(u);
    let f = Math.max(walkH(u, c.s, c.l), -0.7);           // the lava surface counts as the floor for the camera
    for (const o of solids) { if (o.gone || o.top > 20 || h < o.bottom - 0.3 || !inFoot(o, c.s, c.l)) continue; if (o.top > f) f = o.top; }
    rocksNear(c.s, (o) => { if (h >= o.bottom - 0.3 && inFoot(o, c.s, c.l) && o.top > f) f = o.top; });
    return { floor: f, h };
  }
  function cameraHint() { return null; }
  function cameraFocus(P) {
    const c = coordsAt(P.pos);
    if (S.jr.phase === "pillar" && S.jr.state !== "wait" && c.s > 56 && c.s < 80) return { point: worldPos(S.jr.s, S.jr.l, S.jr.h), weight: 0.2 };
    if (S.caged && !S.beaten && dist(c.s, c.l, S.bowser.s, S.bowser.l) > 5) return { point: worldPos(S.bowser.s, S.bowser.l, 2), weight: 0.2 };
    return null;
  }
  function cameraShot(P) {
    const c = coordsAt(P.pos);
    if (S.t < 4 && c.s < 3) {                               // landing: the whole crater from the rim
      const k = smooth(0, 4, S.t);
      return { pos: worldPos(-7 + 4 * k, 0, 12 - 4 * k), look: worldPos(45 - 25 * k, 0, 3), kind: "crater" };
    }
    if (S.bowser.state === "land" || (S.bowser.state === "roar" && S.bowser.t < 1.2)) {
      return { pos: worldPos(c.s - 5, c.l - 3, heightAt(P.pos) + 4), look: worldPos(LAYOUT.arena.s, 0, 3), kind: "bowser" };
    }
    if (S.saved && S.savedT < 5) {
      const E = LAYOUT.edge;
      return S.savedT < 2 ? { pos: worldPos(E.s - 6, 4, terrainH(E.s - 6, 4) + 2.5), look: worldPos(E.s - 1, 0, 1.4), kind: "rescue" }
        : { pos: worldPos(E.s - 10, -12, terrainH(E.s - 10, -12) + 4), look: worldPos(E.s + 8, 18, 16), kind: "road" };
    }
    return null;
  }
  function dayAxis() { const a = dirAt(70, 0), b = dirAt(71, 0); return { up: a, forward: b.sub(a) }; }
  function avatar() { return null; }
  function abilities() { return { dash: !!S.hasDash }; }

  function objective() {
    if (S.won || S.saved) return "חוזרים הביתה יחד!";
    if (S.hanging) return "הושיטו יד לבאוזר ג׳וניור";
    if (S.beaten) return "המכה האחרונה";
    if (S.final) return S.shieldT > 0 ? "זנקו אל באוזר אחרי הרקיעה" : (S.delivered ? "אכלו את פטריית האש" : "עברו את טבעת האש");
    if (S.caged) return "שחררו את החברים (" + Object.keys(S.freed).length + "/4)";
    if (S.capture) return "באוזר לוכד את החברים שלכם!";
    if (S.introT >= 0) return "משהו מתקרב...";
    if (S.jr.phase === "pillar" && S.hasDeflect) return "הדפו את הצבע בחזרה (" + (3 - S.jr.hp) + "/3)";
    if (S.jr.phase === "pillar" || S.coins >= LAYOUT.shrine.cost) return S.hasDeflect ? "גשו לבאוזר ג׳וניור" : "קנו אגרוף הדיפה במזבח";
    if (S.jr.phase !== "slope") return S.coins > 0 ? "מטבעות למזבח (" + S.coins + "/" + LAYOUT.shrine.cost + ")" : "מצאו את הגשר האמיתי";
    return "רדו אל המכתש";
  }
  // recorded music (js/music.js): "The Volcanic Path" from the landing over the slope, the bridges and
  // the first fight; "The Volcano's Call" from the moment Bowser leaps down until he falls (its first
  // seconds are distant drums and a low rumble, which fits his landing); after that the arpeggio.
  function music() {
    if (S.beaten || S.hanging || S.won) return null;
    return S.bowser.state === "off" ? "volcanic" : "fight";
  }
  // Stage-local story state; no dependency on the time of day or a particular camera shot.
  function bossSky() {
    return !S.beaten && !S.saved && !S.won &&
      ((S.jr.phase === "pillar" && S.jr.state !== "wait") || S.introT >= 0 || S.bowser.state !== "off");
  }
  function hudText() { const n = (env && env.P && env.P.coins) || 0; return "🌋 " + objective() + (n ? "   🪙 " + n : ""); }

  const debug = {
    get state() { return S; }, layout: LAYOUT, volcanoes: VOLCANOES, eruptAge: (i, t) => eruptAge(VOLCANOES[i], t === undefined ? S.t : t),
    rockColliders() { const out = []; for (const b of rockGrid.values()) out.push(...b); return out; },
    coordsOf: (p) => coordsAt(p), worldPos, dirAt, query, terrainH, floorAt,
    get coins() { return S.coins; }, get hasDeflect() { return S.hasDeflect; }, get hasDash() { return S.hasDash; },
    get jr() { return Object.assign({}, S.jr); }, get balls() { return S.balls.map(b => Object.assign({}, b)); },
    get bowser() { return Object.assign({}, S.bowser); }, get cages() { return S.cages.slice(); }, get freed() { return Object.assign({}, S.freed); },
    get lit() { return S.lit; }, get marked() { return S.marked; }, get delivered() { return S.delivered; }, get slabsUp() { return S.slabsUp; },
    get shield() { return S.shieldT; }, get final() { return S.final; }, get beaten() { return S.beaten; }, get hanging() { return S.hanging; },
    kickTimes: KICK,
    get fate() { return S.fate && { phase: S.fate.phase, t: S.fate.t }; },
    get hang() { return { s: HANG.s, l: HANG.l, r: HANG.r, top: HANG.top, floor: HANG.floor, lava: CHASM_LAVA, cage: S.hangCage, chain: S.chain, chainLen: S.chainLen, glow: S.glow || 0, mouth: S.mouthGlow.material.opacity }; },
    get saved() { return S.saved; }, get won() { return S.won; }, get wave() { return S.wave && Object.assign({}, S.wave); },
    get fake() { return S.fake.map(f => Object.assign({}, f)); }, get wallGone() { return wallSolid.gone; },
    get checkpoint() { return LAYOUT.checkpoints[S.cp].name; }, get splits() { return S.splits; },
    // QA shortcuts to a stage of the story
    giveDeflect() { S.hasDeflect = true; S.glove.visible = false; S.gloveHalo.visible = false; },
    skipToJrFight() { S.jr.phase = "pillar"; S.jr.state = "wait"; S.jr.t = 0; S.jr.s = LAYOUT.pillar.s; S.jr.l = LAYOUT.pillar.l; S.jr.h = LAYOUT.pillar.top; },
    skipToBowser() {
      debug.giveDeflect(); S.jr.hp = 0; S.jr.phase = "gone"; jr.g.visible = false; wallSolid.gone = true; S.wall.visible = false; S.introT = 0;
      for (const k in friends) S.friendAt[k] = { s: 86, l: 0, path: [[88, 0]] };
    },
    setBowser(state) { S.bowser.state = state; S.bowser.t = 0; },
    free(i) { const c = LAYOUT.cages[i]; S.cages[i] = "cracked"; freeCage(i, env, dirAt(c.s, c.l), worldPos(LAYOUT.arena.s, 0, 0).sub(worldPos(c.s, c.l, 0)).normalize()); },
    isMate,
    get bowserRig() { return bowserRig; },
    models: () => ({ jr: jr.g, bowser, luigi: friends.luigi, yoshi: friends.yoshi, toad: friends.toad, dk: friends.dk })
  };

  function surfaceAt(pos) {
    const { s, l } = coordsAt(pos);
    if (s >= LAYOUT.lake.s0 && s <= LAYOUT.lake.s1 &&
        LAYOUT.bridges.some(b => Math.abs(l - b.l) < LAYOUT.bridgeHalf)) return "rock";
    return s < LAYOUT.wall.s && s > 48 ? "rock" : "ash";
  }

  // The friends in the crater, for js/crew.js (issue #174): who is there, caged or free, at his
  // work or not, and what Bowser is doing. From the closing of the last cage until he has fallen.
  function crew() {
    // the young villain on the slope and on his pillar: he laughs, stamps, and worries more with each blow
    const J = S.jr;
    if (jr && jr.g.visible && (J.phase === "slope" || J.phase === "fly" || (J.phase === "pillar" && !Drama.talking))) {
      // and the four friends at the landing watch from the rim: his brush and his paint frighten them, until it rolled past
      const c = coordsAt(env.P.pos), out = J.state === "swing" || S.balls.some(b => !b.back && !b.past && (c.s - b.s) * b.ds + (c.l - b.l) * b.dl > -0.6);
      const members = [{ who: "jr", obj: jr.g, foe: _foe.copy(env.P.pos).addScaledVector(env.P.up, 1), busy: J.state === "swing" || J.state === "blind" || J.state === "climb" || J.phase === "fly" }];
      if (!S.caged) for (const k in friends) if (friends[k].visible) members.push({ who: k, obj: friends[k] });
      return { foe: jrHead(), state: J.phase !== "fly" && out ? "aim" : "paint", pain: (3 - J.hp) / 3, members };
    }
    if (!S.caged || S.hanging || S.fate || !friends.luigi) return null;
    const Bw = S.bowser;
    return {
      foe: bowserHead(), state: S.beaten ? "beaten" : Bw.state, freed: Object.keys(S.freed).length,
      open: S.final && Bw.state === "recover",                        // the moment to strike him
      wave: S.wave, waveAt: m => dist(S.wave.cs, S.wave.cl, S.friendAt[m.who].s, S.friendAt[m.who].l),
      members: Object.keys(friends).map(who => ({ who, obj: friends[who], caged: !S.freed[who], cracked: S.cages[LAYOUT.cages.findIndex(c => c.who === who)] === "cracked", mate: isMate(who),
        busy: !!S.freed[who] && (S.atWork[who] || (who === "yoshi" && S.pullT > 0)) }))
    };
  }

  const _foe = new V3();
  function attach(e) { env = e; reset(); }

  return {
    configure, landH: dir => { const c = coordsOf(dir); return walkH(dir, c.s, c.l); }, shapeGround, smoothGround, wantsSmooth, exitDir, build, attach, reset, update, query, surfaceAt, drift, constrain,
    punchHit, aim, scripted() {}, objective, hudText, debug, colliders, cameraHint, cameraFloor, cameraShot, cameraFocus, dayAxis,
    air: { sky: 0x7d5058, fog: 0xdba88c, day: 0.82, night: 0.35 },      // ash and dust from the volcano (js/day-cycle.js)
    avatar, abilities, music, bossSky, firePunchReady: () => S.shieldT > 0,
    crew,
    edge: LAYOUT.edgeL,                                    // from here on he roams, off the route (js/roam.js)
    folk: () => friends.luigi ? [[friends.luigi, 0.36, 1.8, 0.4], [friends.yoshi, 0.5, 1.7, 0.4], [friends.toad, 0.42, 1.2, 0.4], [friends.dk, 0.85, 2.3, 0.4]] : null,   // who stands in the hero's way (js/folk.js)
    respawn: (P, hooks, restoreHealth) => respawn(P, hooks, restoreHealth),
    isLocked: () => false,
    get layout() { return LAYOUT; }
  };
})();
