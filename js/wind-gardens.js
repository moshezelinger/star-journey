"use strict";

/* ============================================================
   Wind Gardens - star 1 of Little Star Journey (issues #3-#6).
   Route (arc length `s` along a great circle from the landing, `l` = lateral,
   positive to Mario's right):
     s -15..20   landing meadow, Luigi's lantern visible on the horizon at night
     s  22       punch crate        s  34  goomba (alone, flat ground)
     s  26       straw training post (off the path, left): the combo
     s  40..46   double-jump pedestal
     s  50       winged koopa (alone, open meadow)
     s  57..66   training trench with a rescue net (3 units deep, walkable out)
     s  66..78   wind path with cloth flags
     s  69..125  bridge over a canyon ring: three wind passages (issue #134), each a double jump
                 timed to its own gust: wait for the calm, jump when the gust blows toward the
                 island, ride the gust that blows the way you go
     s 124       brake lever        s 129.5 windmill blades   s 139.5 tower
   Everything is built from primitives. Mario/Luigi GLBs are owned by #6.
   Load order: Three.js, GameShared, this file, then the inline game script.
   ============================================================ */
const WindGardens = (() => {
  const V3 = THREE.Vector3;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const band = (s, a, b, w) => smooth(a, a + w, s) * (1 - smooth(b - w, b, s));

  // ---- layout (all arc lengths in world units) ----
  const LAYOUT = {
    trench: { a: 57, b: 66, depth: 3, ramp: 3.2 },
    // the canyon is a ring; it is void (deeper than voidBelow) from about s 73.1 to 121.4, so
    // every gap of the bridge drops into it, whichever way the hero jumps over it
    canyon: { a: 72, b: 122.5, depth: 26, ramp: 4 },
    bridgeHalf: 2.8, plankTop: 0.35,
    // Four planks and three gaps (issue #134). The gap lengths come from TUNE.bridge (reload);
    // the planks around them keep their lengths, so the islands stay where the player can stand,
    // read the flag and run up again. Island 2 and the last plank sit 4 to the right: passage 2 is a diagonal jump.
    planks: (() => {
      // an island is longer than the most a double jump lands past its near edge (13.4 - gap 1),
      // so holding forward after the landing still leaves room to stop
      const g = TUNE.bridge, ISLAND1 = 5.5, ISLAND2 = 5;
      const p0 = { s0: 69, s1: 76.25, l: 0 };
      const p1 = { s0: p0.s1 + g.gap1, l: 0 }; p1.s1 = p1.s0 + ISLAND1;
      const p2 = { s0: p1.s1 + g.gap2, l: 4 }; p2.s1 = p2.s0 + ISLAND2;
      const p3 = { s0: p2.s1 + g.gap3, s1: 125, l: 4 };   // in line with island 2: passage 3 is straight
      return [p0, p1, p2, p3];
    })(),
    pedestal: { s0: 40, s1: 46, half: 3.5, top: 3.4 },
    crate: { s: 22, l: 0 },
    dummy: { s: 26, l: -5 },       // the straw post that takes the whole combo (issue #90)
    goomba: { s: 34, l: 7 }, koopa: { s: 50, l: -7 },
    lever: { s: 124, l: -9 },
    mill: { hubS: 129.5, hubH: 22, bladeLen: 20, towerS: 139.5, towerR: 6, towerH: 26 },
    balcony: { s0: 131.2, s1: 135, l0: 2, l1: 10, top: 21.5 },
    cart: { s: 150, l: -12 }, gate: { s: 152, l: 0 },
    voidBelow: -5, fallRespawn: -13, windS0: 60, windS1: 125,   // wind drift strength: TUNE.wind.drift
    // named checkpoints for death and retry; position + facing come from level data
    checkpoints: [
      { name: "landing", s: 0, l: 0 },
      { name: "training", s: 54, l: 0 },
      { name: "bridge", s: 70, l: 0, h: 0.4 },
      // the two islands between the passages: a fall comes back to the island before it
      { name: "island1", s: 0, l: 0, h: 0.4, split: false },
      { name: "island2", s: 0, l: 0, h: 0.4, split: false },
      { name: "windmill", s: 125, l: -3 }
    ]
  };
  // one entry per gap, between consecutive planks: where it starts and ends, and the lateral
  // centre of the plank on each side (different l0 and l1 make a diagonal jump)
  LAYOUT.gaps = LAYOUT.planks.slice(0, -1).map((p, i) => ({ s0: p.s1, s1: LAYOUT.planks[i + 1].s0, l0: p.l, l1: LAYOUT.planks[i + 1].l }));
  for (const k of [1, 2]) {
    const cp = LAYOUT.checkpoints.find(c => c.name === "island" + k), p = LAYOUT.planks[k];
    cp.s = p.s0 + 1; cp.l = p.l;
  }

  // ---- sphere frame, set once from the planet definition ----
  let R = 220, center = new V3(), N = new V3(0, 1, 0), T = new V3(0, 0, 1), B = new V3(1, 0, 0);
  let detail = 60;
  let bio = null;   // dunes, mountains and plains off the route (js/biomes.js, issue #93)
  function configure(def) {
    R = def.radius; center = def.center.clone(); detail = def.detail;
    N = def.spawnDir.clone().normalize();
    T = GameShared.projectTangent(new V3(0, 0, 1), N);   // same heading the camera starts with
    B = new V3().crossVectors(T, N).normalize();         // Mario's right
    bio = typeof Biomes !== "undefined" ? Biomes.make("wind", { R, dirAt, coordsOf, base: routeH }) : null;
  }
  function dirAt(s, l, out) {
    const a = s / R, c = l / R, ca = Math.cos(c);
    return (out || new V3()).set(0, 0, 0)
      .addScaledVector(N, Math.cos(a) * ca).addScaledVector(T, Math.sin(a) * ca).addScaledVector(B, Math.sin(c));
  }
  function coordsOf(dir) { // dir must be unit
    return { s: Math.atan2(dir.dot(T), dir.dot(N)) * R, l: Math.asin(clamp(dir.dot(B), -1, 1)) * R };
  }
  function localPos(s, l, h) { return dirAt(s, l).multiplyScalar(R + (h || 0)); }           // relative to planet center
  function worldPos(s, l, h) { return localPos(s, l, h).add(center); }
  function frameAt(dir) { // right, up, forward(s+) at a surface direction
    const f = GameShared.projectTangent(T, dir);
    const r = new V3().crossVectors(f, dir).normalize();
    return { r, u: dir, f };
  }
  function put(obj, s, l, h) { // local +X right, +Y up, +Z back toward the player
    const dir = dirAt(s, l), fr = frameAt(dir);
    obj.position.copy(dir).multiplyScalar(R + (h || 0));
    obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(fr.r, fr.u, fr.f.clone().negate()));
    return obj;
  }

  // ---- terrain: one function drives the mesh deformation and the physics ----
  // Off the route the hero walks anywhere (issue #175); there he stands on the ground as the
  // planet mesh draws it (`ground`, filled in shapeGround), see Cells.groundOf and Roam.land.
  let ground = null;
  const _g = new V3();
  const inFine = (cs, s, l) => s > cs.s0 && s < cs.s1 && Math.abs(l) < cs.maxL;      // a fine strip draws the ground here
  function terrainH(s, l) {
    if (ground && bio && bio.beltMask(s, l) > 0 && !inFine(CANYON_STRIP, s, l) && !inFine(TRENCH_STRIP, s, l)) return ground(dirAt(s, l, _g));   // never inside the play belt
    return routeH(s) + (bio ? bio.height(s, l) : 0);
  }
  // the height under his feet: the ground, and in a lake the water that carries him
  function walkH(s, l) {
    const h = terrainH(s, l), water = FX.roam && bio ? bio.waterAt(s, l) : null;
    return water ? Math.max(h, water.level - Roam.WADE) : h;
  }
  function routeH(s) {
    const tr = LAYOUT.trench, cn = LAYOUT.canyon;
    return -tr.depth * band(s, tr.a, tr.b, tr.ramp) - cn.depth * band(s, cn.a, cn.b, cn.ramp);
  }

  // solid boxes: Mario stands on a top within step height, is blocked by a body that overlaps him
  const solids = [];
  function addSolid(o) { solids.push(o); return o; }
  const bridgeHalf = LAYOUT.bridgeHalf, plankTop = LAYOUT.plankTop, planks = LAYOUT.planks, gaps = LAYOUT.gaps;
  for (const p of planks) addSolid({ s0: p.s0, s1: p.s1, l0: p.l - bridgeHalf, l1: p.l + bridgeHalf, bottom: 0, top: plankTop });
  const onPlank = (s, l, margin) => planks.some(p => s >= p.s0 - (margin || 0) && s <= p.s1 + (margin || 0) && Math.abs(l - p.l) <= bridgeHalf);
  const ped = LAYOUT.pedestal;
  addSolid({ s0: ped.s0, s1: ped.s1, l0: -ped.half, l1: ped.half, bottom: 0, top: ped.top });
  const mill = LAYOUT.mill, bal = LAYOUT.balcony;
  // Rung dimensions, in the blade's own frame. Its +Y points down when stopped.
  const RUNG_SPACING = 0.32, RUNG_BOTTOM = mill.bladeLen - 0.32, RUNG_DEPTH = 0.34;
  const RUNG_COUNT = 1 + Math.floor((RUNG_BOTTOM - 1.65) / RUNG_SPACING);
  const MOUNT_TIME = 0.48, HOP_TIME = 0.95, RUNG_TIME = 0.25;
  const CLIMB_STEPS = RUNG_COUNT - 4;
  const CLIMB_TIME = MOUNT_TIME + CLIMB_STEPS * RUNG_TIME;
  const rungY = index => RUNG_BOTTOM - index * RUNG_SPACING;
  const LUIGI_SPOT = { s: bal.s1 - 1.0, l: 7.5 };   // deep in the balcony, clear of the tower (see balconyLanding)
  addSolid({ cs: mill.towerS, cl: 0, r: mill.towerR, bottom: -1, top: 60 });                        // tower
  if (FX.windmill) addSolid({ cs: mill.towerS, cl: 0, oct: (mill.towerR * 1.04 + 0.77) * Math.cos(Math.PI / 8), bottom: -1, top: 2.6 });   // and its stone foot, wider than the tower
  addSolid({ s0: bal.s0, s1: bal.s1, l0: bal.l0, l1: bal.l1, bottom: bal.top - 1, top: bal.top });  // balcony floor
  const crateSolid = addSolid({ s0: LAYOUT.crate.s - 0.9, s1: LAYOUT.crate.s + 0.9, l0: -0.9, l1: 0.9, bottom: 0, top: 1.6 });
  addSolid({ s0: LAYOUT.lever.s - 0.4, s1: LAYOUT.lever.s + 0.4, l0: LAYOUT.lever.l - 0.4, l1: LAYOUT.lever.l + 0.4, bottom: 0, top: 0.72 });
  addSolid({ cs: LAYOUT.dummy.s, cl: LAYOUT.dummy.l, r: 0.35, bottom: -1, top: 1.9 });

  const STEP = 0.65;
  function inFoot(o, s, l) {
    if (o.oct) {                                       // eight-sided, a flat side toward the landing; oct: to the middle of a side
      const d = Math.hypot(s - o.cs, l - o.cl), a = Math.atan2(l - o.cl, s - o.cs) + Math.PI / 8;
      return d * Math.cos(a - Math.floor(a / (Math.PI / 4)) * (Math.PI / 4) - Math.PI / 8) < o.oct;
    }
    if (o.r !== undefined) return Math.hypot(s - o.cs, l - o.cl) < o.r;
    return s >= o.s0 && s <= o.s1 && l >= o.l0 && l <= o.l1;
  }
  // Ground under a world position. curH is Mario's height above the base sphere before this move.
  const _u = new V3();
  function query(pos, curH) {
    _u.copy(pos).sub(center).normalize();
    const c = coordsOf(_u);
    let ground = walkH(c.s, c.l), blocked = !!(FX.roam && planet && Math.abs(c.l) > 8 && planet.cells.trunkAt(_u, curH));   // a tree
    let isVoid = ground < LAYOUT.voidBelow;
    if (ground > curH + STEP) blocked = true;
    for (const o of solids) {
      if (o.gone || !inFoot(o, c.s, c.l)) continue;
      if (o.top <= curH + STEP) { if (isVoid || o.top > ground) { ground = o.top; isVoid = false; } }
      else if (o.bottom < curH + 1.6) blocked = true;
    }
    return { radius: isVoid ? -Infinity : R + ground, blocked, s: c.s, l: c.l, void: isVoid };
  }

  // ---- shared wind and brake (GameShared is the one source of truth) ----
  const wind = GameShared.wind, brake = GameShared.brake;
  function windAt(dir, t) {
    const psi = 1.5 * Math.sin(0.28 * t);
    const d = new V3().addScaledVector(B, Math.sin(psi)).addScaledVector(T, 0.5 * Math.cos(psi));
    wind.direction.copy(GameShared.projectTangent(d, dir));
    wind.strength = Math.max(0.15, 0.95 + 0.6 * Math.sin(0.6 * t) + 0.25 * Math.sin(1.9 * t));
  }

  // ---- the three wind passages of the bridge (issue #134) ----
  // Each gap has its own gust, timed on the level's own clock (S.gustT, advanced by dt), so the
  // checks can step it exactly. A gust is a push in units/s added to where the hero steers in the
  // air; it blows across the bridge (cross, along B) or along it (along, along T).
  //   passage 1: across, always the same way, then calm: wait for the calm
  //   passage 2: across, right then left, a short calm between: jump when it blows toward the island
  //   passage 3: along, forward then back: the gap is too wide without it, ride the one going your way
  // Over the bridge only these gusts blow (the meadow wind fades out), and only in the air: standing
  // on a plank is safe. The rule of #87 stays: during the first jump nothing pushes along the bridge.
  const PASS = [
    { axis: "cross", flip: false, key: "pass1", offset: 0 },
    { axis: "cross", flip: true, key: "pass2", offset: 1.3 },
    { axis: "along", flip: true, key: "pass3", offset: 0.6 }
  ];
  const GUST_RAMP = 0.45;
  // phase of passage i at the gust clock: k 0 (calm) to 1 (full), sign (+1 right or forward),
  // mid (true in the steady middle of a gust), next (seconds until the gust changes)
  function gustPhase(i, t) {
    const P = PASS[i], W = TUNE.wind, cyc = W[P.key + "Cycle"], calm = Math.min(W[P.key + "Calm"], cyc - 2 * GUST_RAMP);
    const tt = (t === undefined ? S.gustT : t) + P.offset, n = Math.floor(tt / cyc), ph = tt - n * cyc, on = cyc - calm;
    const k = smooth(0, GUST_RAMP, ph) * (1 - smooth(on - GUST_RAMP, on, ph));
    const sign = P.flip && n % 2 ? -1 : 1;
    return { k, sign, mid: ph > GUST_RAMP && ph < on - GUST_RAMP, calm: ph >= on, ph, on, cyc, next: ph < on ? on - ph : cyc - ph };
  }
  // how much passage i reaches s: full over the gap and 1.5 into the planks, fading over 1.5 more
  function passReach(i, s) { const g = gaps[i]; return band(s, g.s0 - 3, g.s1 + 3, 1.5); }
  const _ax = new V3();
  // the push of passage i at a surface direction `up`, in units/s, at full reach
  function gustVec(i, up, out) {
    const ph = gustPhase(i), P = PASS[i];
    _ax.copy(P.axis === "cross" ? B : T);
    _ax.addScaledVector(up, -_ax.dot(up)).normalize();
    return (out || new V3()).copy(_ax).multiplyScalar(ph.k * ph.sign * TUNE.wind[P.key + "Push"]);
  }
  // the passage whose wind the hero meets at s (the nearest one ahead or under him), or -1
  function passAt(s, l, back) {
    if (Math.abs(l) > 9) return -1;
    for (let k = 0; k < gaps.length; k++) {
      const i = back ? gaps.length - 1 - k : k, g = gaps[i];
      if (back ? s > g.s0 - 1.5 && s < g.s1 + 7 : s > g.s0 - 7 && s < g.s1 + 1.5) return i;
    }
    return -1;
  }
  const bridgeS0 = planks[0].s0 + 2, bridgeS1 = planks[planks.length - 1].s1 - 1;
  // the meadow wind fades out over the bridge, so a calm there is really calm
  const meadowWind = s => 1 - band(s, bridgeS0 - 2, bridgeS1 + 2, 2);
  // single: still on the first jump (an air jump left). Over a gap only a double jump crosses
  // (Moshe, 4.12.2026): during the first jump the wind there does not push along the bridge, only
  // sideways; after the second jump it pushes in full, so a tailwind helps the crossing.
  const _gv = new V3();
  function drift(pos, grounded, up, single) {
    const c = coordsOf(_u.copy(pos).sub(center).normalize());
    if (c.s < LAYOUT.windS0 || c.s > LAYOUT.windS1) return new V3();
    const d = GameShared.projectTangent(wind.direction, up);
    d.multiplyScalar(wind.strength * TUNE.wind.drift * (grounded ? 0.5 : 1) * meadowWind(c.s));
    if (!grounded) for (let i = 0; i < gaps.length; i++) {
      const r = passReach(i, c.s);
      if (r > 0) d.addScaledVector(gustVec(i, up, _gv), r);
    }
    if (single && !grounded && gaps.some(g => c.s > g.s0 - 0.5 && c.s < g.s1 + 0.5)) {
      const along = GameShared.projectTangent(T, up);
      d.addScaledVector(along, -d.dot(along));
    }
    return d;
  }
  // what the wind streaks show around the hero: on the bridge, the gust of the passage ahead even
  // while he stands (to read it before the jump); elsewhere the push he feels
  function windShown(pos, up, felt) {
    const c = coordsOf(_u.copy(pos).sub(center).normalize());
    const i = passAt(c.s, c.l, false);
    if (i < 0) return felt;
    return gustVec(i, up, new V3());
  }

  // The canyon gets its own fine mesh (the planet sphere is ~4 units per triangle, which turned
  // the 4 unit wide canyon walls into teeth). The strip covers s0..s1 and |l| < maxL; the coarse
  // sphere is pushed under it in hide0..hide1, |l| < hideL, with a margin larger than one coarse
  // triangle so no gap shows at the seam.
  // Since the hero walks anywhere, both strips run on nearly to the poles (issue #175).
  const FAR_L = FX.roam ? { maxL: 330, hideL: 320, rows: 207 } : { maxL: 165, hideL: 155, rows: 131 };
  const CANYON_STRIP = Object.assign({ s0: 68, s1: 130, hide0: 72.5, hide1: 125.5, ds: 0.5 }, FAR_L);
  // The training trench gets the same treatment (the net was hidden under the coarse triangles).
  // It ends where the canyon strip starts, so the two never overlap.
  const TRENCH_STRIP = Object.assign({ s0: 51.5, s1: 68, hide0: 56, hide1: 67, ds: 0.5, trench: true }, FAR_L);
  const inStrip = (cs, c) => c.s > cs.hide0 && c.s < cs.hide1 && Math.abs(c.l) < cs.hideL;

  // ---- terrain mesh shaping + painting ----
  function shapeGround(geo) {
    const pos = geo.attributes.position, v = new V3();
    ground = null;
    for (let i = 0; i < pos.count; i++) {
      v.set(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
      const c = coordsOf(v);
      // inside the detailed canyon strip the coarse sphere sinks out of sight (see buildCanyon)
      const hidden = (FX.canyon && inStrip(CANYON_STRIP, c)) || (FX.path && inStrip(TRENCH_STRIP, c));
      const hb = bio && !hidden ? bio.height(c.s, c.l) : 0;
      v.multiplyScalar(R + (hidden ? -45 : routeH(c.s) + hb));
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    pos.needsUpdate = true;
    ground = Cells.groundOf(geo, R, detail);
    const col = geo.attributes.color, tmp = new THREE.Color(), cen = new V3(), rr = (() => { let sd = 5; return () => (sd = (sd * 16807) % 2147483647) / 2147483647; })();
    const dirt = new THREE.Color(0xeac67e), rock = new THREE.Color(0x76655a), deep = new THREE.Color(0x3b3550), net = new THREE.Color(FX.path ? 0x6e5236 : 0xb78b52), plaza = new THREE.Color(0x92d874);
    for (let i = 0; i < pos.count; i += 3) {
      cen.set(0, 0, 0);
      for (let k = 0; k < 3; k++) cen.x += pos.getX(i + k), cen.y += pos.getY(i + k), cen.z += pos.getZ(i + k);
      cen.normalize();
      const c = coordsOf(cen), h = routeH(c.s);           // the trench and the canyon (not a stream bed)
      let set = null;
      if (h < -1.5) {
        const k = clamp(-h / LAYOUT.canyon.depth, 0, 1);
        if (-h > LAYOUT.trench.depth + 0.5) set = tmp.copy(rock).lerp(deep, k);
        else set = tmp.copy(net);
      } else if (h < -0.4) set = tmp.copy(net).lerp(rock, 0.2);
      else if (!FX.path && Math.abs(c.l) < 3.2 && c.s > -14 && c.s < 160) set = tmp.copy(dirt);
      else if (Math.abs(c.l) < 11 && c.s > 20 && c.s < 56) set = tmp.copy(plaza);
      if (set) {
        set.multiplyScalar(0.94 + rr() * 0.1);
        for (let k = 0; k < 3; k++) col.setXYZ(i + k, set.r, set.g, set.b);
      }
    }
    col.needsUpdate = true;
  }
  // Smooth ground (issue #5): one colour per vertex instead of per face, and normals that point
  // straight out from the planet, so the meadow shades as a soft rolling surface instead of large
  // flat triangles. The training plaza blends in over two units. Where the coarse sphere is
  // hidden under a fine strip (trench, canyon) nothing shows, so those vertices are left as they are.
  function smoothGround(geo, tint) {
    const pos = geo.attributes.position, col = geo.attributes.color, v = new V3(), c = new THREE.Color();
    const plaza = new THREE.Color(0x92d874), nrm = new Float32Array(pos.count * 3);
    const n = new V3();
    for (let i = 0; i < pos.count; i++) {
      v.set(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
      (bio ? bio.normal(v, n) : v).toArray(nrm, i * 3);
      const k = coordsOf(v);
      tint(v, c);
      const pz = (1 - smooth(9, 12, Math.abs(k.l))) * smooth(18, 21, k.s) * (1 - smooth(54, 57, k.s));
      if (pz > 0) c.lerp(plaza, pz);
      col.setXYZ(i, c.r, c.g, c.b);
    }
    geo.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
    col.needsUpdate = true;
  }
  function exitDir() { return dirAt(LAYOUT.gate.s, LAYOUT.gate.l); }

  // ============================================================
  // build: static scenery, windmill, characters, enemies
  // ============================================================
  const S = {}; // runtime state, rebuilt by reset()
  const colliders = [];  // meshes the camera must not hide Mario behind
  let group = null, planet = null, H = null, env = null;
  let flags = [], blades = [], ladderRungMaterial = null, lever = null, luigi = null, cart = null, lanternGlow = null, lanternHalo = null, lanternGlint = null, lampLight = null, lampPool = null, skyGlow = null;
  let crateMesh = null, goomba = null, koopa = null, punchHint = null, dummy = null, dummyBase = null;

  // Shared kit (issue #5): identical parts share one geometry, and parts of one plain colour share
  // one material. A material passed in, or one with options (glow, emissive), stays its own,
  // because some of those are changed at run time (ladder rungs, the lever knob).
  const kitGeo = new Map(), kitMat = new Map();
  const kitSurface = {
    0xb98b4e: "timber", 0x6a4a2a: "timber", 0x8a5a3b: "timber", 0x9b6a42: "timber",
    0x6b4b34: "timber", 0xc8935a: "timber", 0xb8854d: "timber", 0xd4a068: "timber",
    0x7a5233: "timber", 0xf1e3b8: "timber", 0x5a3a22: "timber",
    0xf0e2c0: "masonry", 0x9a948a: "masonry", 0xb94c3a: "masonry"
  };
  function kitGeometry(key, make) { let g = kitGeo.get(key); if (!g) { g = make(); kitGeo.set(key, g); } return g; }
  function kitMaterial(color, opts) {
    if (opts || typeof color !== "number") return color && color.isMaterial ? color : H.mat(color, opts);
    let m = kitMat.get(color); if (!m) { m = Grain.surface(H.mat(color), kitSurface[color]); kitMat.set(color, m); } return m;
  }
  function box(w, h, d, color, opts) {
    return new THREE.Mesh(kitGeometry("b" + w + "," + h + "," + d, () => new THREE.BoxGeometry(w, h, d)), kitMaterial(color, opts));
  }
  function cyl(rt, rb, h, seg, color, opts) {
    seg = seg || 10;
    return new THREE.Mesh(kitGeometry("c" + rt + "," + rb + "," + h + "," + seg, () => new THREE.CylinderGeometry(rt, rb, h, seg)), kitMaterial(color, opts));
  }
  // a box from a to b (in the parent's frame), w thick
  const _bz = new V3(0, 0, 1);
  function strut(parent, a, b, w, color) {
    const d = new V3().subVectors(b, a), len = d.length();
    const m = box(w, w, +len.toFixed(2), color);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(_bz, d.normalize());
    parent.add(m);
    return m;
  }
  function add(parent, obj, x, y, z) { obj.position.set(x || 0, y || 0, z || 0); parent.add(obj); return obj; }

  function makeFlag(s, l, h, height) {
    const g = new THREE.Group();
    add(g, cyl(0.07, 0.09, height, 6, 0x6b4b34), 0, height / 2, 0);
    const hub = new THREE.Group(); hub.position.y = height - 0.8; g.add(hub);
    const geo = new THREE.PlaneGeometry(2.0, 0.9, 8, 2);
    geo.translate(1.0, 0, 0);
    const cloth = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xff5a4a, emissive: 0x551008, side: THREE.DoubleSide, roughness: 0.8 }));
    hub.add(cloth);
    group.add(put(g, s, l, h || 0));
    flags.push({ g, hub, cloth, base: geo.attributes.position.array.slice(), s });
    return g;
  }

  const sails = [];          // cloth that billows with GameShared.wind
  let windowMat = null;      // tower windows, lit at night
  function makeBlade(index, isLadder) {
    const L = mill.bladeLen;
    const g = new THREE.Group();
    const wood = 0x8a5a3b;
    add(g, box(0.55, L, 0.4, wood), 0, L / 2, isLadder ? -0.12 : 0);                       // spar
    if (isLadder) {
      const railM = 0x9b6a42;
      add(g, box(0.14, L, 0.58, railM), -0.55, L / 2, 0.11);
      add(g, box(0.14, L, 0.58, railM), 0.55, L / 2, 0.11);
      const rung = box(1.15, 0.09, 0.19, 0xffd36a, { emissive: 0xffa020, emissiveIntensity: 0.35 });
      const rungs = new THREE.InstancedMesh(rung.geometry, rung.material, RUNG_COUNT);
      const transform = new THREE.Matrix4();
      for (let i = 0; i < RUNG_COUNT; i++) rungs.setMatrixAt(i, transform.makeTranslation(0, rungY(i), RUNG_DEPTH));
      rungs.frustumCulled = false; // r128 culls using only the source geometry
      rungs.userData.turns = true;                                    // with the blade: not a thing with one place (tools/biome-check.js)
      g.add(rungs);
      ladderRungMaterial = rungs.material;
      if (FX.windmill) {               // a red pennant at the tip: the one blade without a sail
        const geo = new THREE.PlaneGeometry(1.8, 0.8, 6, 1); geo.translate(0.9, 0, 0);
        const pen = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xe8402e, emissive: 0x501008, side: THREE.DoubleSide, roughness: 0.8 }));
        pen.position.set(0.3, L - 0.2, 0.1);
        g.add(pen);
        sails.push({ cloth: pen, base: geo.attributes.position.array.slice(), phase: 0.3, pennant: true });
      }
    } else if (!FX.windmill) {
      const sailC = [0xf4efe2, 0xf0e4c8, 0xe9ddc0][index % 3];
      for (let k = 0; k < 3; k++) {
        const sail = add(g, box(3.6, 3.4, 0.12, sailC), 2.1, 4.2 + k * 4.8, 0);
        sail.rotation.x = 0.05;
        add(g, box(0.18, 3.5, 0.2, wood), 0.35, 4.2 + k * 4.8, 0);
      }
    } else {
      // a lattice frame with one long cloth sail: a broad, readable silhouette from across the canyon
      const y0 = 2.4, y1 = L - 0.3, len = y1 - y0, frame = 0x6b4b34;
      add(g, box(0.18, len, 0.18, frame), 4.3, (y0 + y1) / 2, 0);
      for (let y = y0; y <= y1 + 0.01; y += len / 9) add(g, box(4.4, 0.13, 0.15, frame), 2.2, y, 0);
      const sailC = [0xf6f0e2, 0xf2e6cc, 0xece0c4][index % 3];
      const geo = new THREE.PlaneGeometry(3.7, len - 0.2, 4, 12);
      const cloth = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: sailC, side: THREE.DoubleSide, roughness: 0.9 }));
      cloth.position.set(2.3, (y0 + y1) / 2, -0.14);
      g.add(cloth);
      sails.push({ cloth, base: geo.attributes.position.array.slice(), phase: index * 1.7, half: 1.85, len });
    }
    return g;
  }

  // sails bulge with the wind strength and ripple; the pennant streams like the flags
  function updateSails(t) {
    const w = wind.strength;
    for (const sl of sails) {
      const a = sl.cloth.geometry.attributes.position, base = sl.base;
      for (let i = 0; i < a.count; i++) {
        const x = base[i * 3], y = base[i * 3 + 1];
        let z;
        if (sl.pennant) z = Math.sin(t * (4 + w * 4) - x * 3 + sl.phase) * 0.18 * (x / 1.8) * (0.4 + w);
        else {
          const across = 1 - Math.pow(x / sl.half, 2), along = Math.cos(y / sl.len * Math.PI);
          z = -(0.25 + 0.35 * w) * across * along + 0.05 * w * Math.sin(t * 5 + y * 0.7 + sl.phase) * across;
        }
        a.setZ(i, z);
      }
      a.needsUpdate = true;
    }
  }

  // the brother with his lantern (js/characters.js); the glow sphere around the lantern is the
  // level's, it grows at night and flashes with the signal
  function makeLuigi() {
    const b = Characters.brother({ height: 2.1, lantern: true });
    // the light of the lantern (issue #156, round 2): a hot core and a wide warm halo, soft
    // sprites on the shared glow texture (no extra light: docs/performance-rules.md, rule 5)
    lanternGlow = glowSprite(0xfff4d0, 1.4);
    lanternHalo = glowSprite(0xffa848, 5.5);
    // seen from far (the landing) a light is a point that does not shrink away: a few pixels, fixed on screen
    lanternGlint = glowSprite(0xffe0a0, 0.05, { sizeAttenuation: false });
    for (const sp of [lanternGlow, lanternHalo, lanternGlint]) { b.lantern.add(sp); sp.position.copy(b.bulb.position); }
    // The lantern lights what is around it (Moshe, 10.12.2026): one point light, no shadow, on the
    // lantern, so Luigi, the deck, the rail and the tower take its warm light and its shading.
    // The one exception to rule 5 of docs/performance-rules.md; ?fx=-lampLight, off on the low tier.
    if (FX.lampLight && QUALITY.name !== "low") {
      lampLight = new THREE.PointLight(0xffa850, 0, 11, 2);
      lampLight.castShadow = false;
      b.lantern.add(lampLight); lampLight.position.copy(b.bulb.position);
    }
    b.g.scale.setScalar(1.15);
    return b;
  }

  function makeCart() {
    const g = new THREE.Group();
    add(g, box(3.2, 1.4, 2.2, 0x6a3f24), 0, 1.1, 0);
    add(g, box(3.4, 0.2, 2.4, 0x3a2416), 0, 1.85, 0);
    for (const x of [-1.1, 1.1]) for (const z of [-1.05, 1.05]) {
      const w = add(g, cyl(0.45, 0.45, 0.3, 12, 0x2a2a30), x, 0.45, z); w.rotation.x = Math.PI / 2;
    }
    const cv = document.createElement("canvas"); cv.width = 256; cv.height = 128;
    const cx = cv.getContext("2d"); cx.fillStyle = "#6a3f24"; cx.fillRect(0, 0, 256, 128);
    cx.fillStyle = "#ffd23f"; cx.font = "bold 92px sans-serif"; cx.textAlign = "center"; cx.textBaseline = "middle"; cx.fillText("DK", 128, 68);
    const tex = new THREE.CanvasTexture(cv);
    const label = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.1), new THREE.MeshBasicMaterial({ map: tex }));
    label.position.set(0, 1.15, 1.12);
    g.add(label);
    return g;
  }

  // Characters are GLB/glTF models (js/models.js, CLAUDE.md). The parts built in code below are
  // the stand-in: they show until the model has loaded, and stay when it is not installed.
  // keep: parts that stay visible with the model too (Luigi's lantern).
  function withModel(id, parent, keep, opts) {
    const stand = new THREE.Group(); stand.name = "stand-in";
    for (const c of parent.children.slice()) if (!keep.includes(c)) stand.add(c);
    parent.add(stand);
    return Models.load(id, parent, stand, opts);
  }

  // Enemies (js/characters.js): original creatures built in code. The returned parts (g, body,
  // bang / wings, shadow) and their sizes are the ones the behaviour code below animates.
  function makeGoomba() { return Characters.mushroomWalker(); }
  function makeKoopa() { return Characters.wingedTurtle(); }

  // ---------- canyon strip: fine mesh, strata colours, darker and bluer with depth ----------
  function buildCanyon(cs) {
    cs = cs || CANYON_STRIP;
    const plaza = new THREE.Color(0x92d874), netFloor = new THREE.Color(0x6e5236);
    const cols = Math.round((cs.s1 - cs.s0) / cs.ds) + 1, rows = cs.rows;
    const pos = new Float32Array(cols * rows * 3), colA = new Float32Array(cols * rows * 3);
    const strata = [0xe0b07a, 0xc8845a, 0xe8c896, 0xb06a4e, 0xd6a072, 0x9a6050, 0xcc9468].map(h => new THREE.Color(h));
    const haze = new THREE.Color(0x4a4778), dirt = new THREE.Color(0xeac67e), c = new THREE.Color(), v = new V3();
    let n = 0;
    for (let j = 0; j < rows; j++) {
      const u = j / (rows - 1) * 2 - 1;
      const l = Math.sign(u) * Math.pow(Math.abs(u), 1.5) * cs.maxL;   // finer near the route
      for (let i = 0; i < cols; i++, n++) {
        const s = cs.s0 + i * cs.ds;
        const h = terrainH(s, l);
        localPos(s, l, h).toArray(pos, n * 3);
        const depth = -h;
        if (depth < 0.25) {
          if (!FX.path && Math.abs(l) < 3.2) c.copy(dirt);
          else if (Math.abs(l) < 11 && s > 20 && s < 56) c.copy(plaza);
          else H.tint(dirAt(s, l, v), c);
        } else if (cs.trench) {
          H.tint(dirAt(s, l, v), c).lerp(netFloor, Math.min(1, depth / 1.2));
          c.multiplyScalar(0.92 + 0.08 * Math.sin(l * 0.9 + s * 1.7));
        } else {
          const wob = depth + 0.7 * Math.sin(l * 0.11 + s * 0.35) + 0.4 * Math.sin(l * 0.37);
          const band = Math.floor(wob / 2.3);
          c.copy(strata[((band % strata.length) + strata.length) % strata.length]);
          c.multiplyScalar(0.92 + 0.08 * Math.sin(l * 0.9 + band));
          c.lerp(haze, Math.pow(Math.min(1, depth / LAYOUT.canyon.depth), 1.3) * 0.72);  // depth haze
        }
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
    // keep the winding facing outward (normals point away from the planet centre)
    const nrm = geo.attributes.normal;
    if (nrm.getX(0) * pos[0] + nrm.getY(0) * pos[1] + nrm.getZ(0) * pos[2] < 0) {
      for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; }
      geo.setIndex(idx); geo.computeVertexNormals();
    }
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    Grain.apply(m.material);
    m.userData.noCast = true;     // its self-shadow ended in the straight edge of the shadow map
    m.userData.noReceive = true;  // and rim plants threw speckles down the steep walls
    m.name = cs.trench ? "trench" : "canyon";
    group.add(H.cells.ground(m));
  }

  // ---------- the dirt path: its own soft-edged ribbon (issue #5) ----------
  // The planet triangles are about 4 units wide, so painting the 6 unit path into them gave a
  // jagged yellow polygon. The ribbon follows terrainH at 0.5 unit steps, wobbles a little at
  // its edges and fades into the grass through vertex alpha. It is skipped wherever the ground
  // dips (trench, canyon), where the net and the bridge take over.
  let pathMat = null;
  function buildPath() {
    const S0 = -16, S1 = 162, DS = 0.5;
    const across = [-1, -0.88, -0.74, -0.3, 0, 0.3, 0.74, 0.88, 1];   // fraction of the half width
    const dirt = new THREE.Color(0xe6c27c), rut = new THREE.Color(0xd2aa66), plaza = new THREE.Color(0x92d874);
    const c = new THREE.Color(), g = new THREE.Color(), v = new V3();
    const pos = [], col = [], idx = [];
    let prev = -1;
    const noise = (s, l) => 0.5 + 0.25 * Math.sin(s * 0.9 + l * 2.1) + 0.25 * Math.sin(s * 2.3 - l * 1.3);
    for (let s = S0; s <= S1 + 1e-6; s += DS) {
      const half = 3.0 + 0.3 * Math.sin(s * 0.37) + 0.18 * Math.sin(s * 1.13 + 1.0);
      const shift = 0.25 * Math.sin(s * 0.21 + 0.5);
      let ok = true;
      for (const f of across) if (terrainH(s, shift + f * half) < -0.3) { ok = false; break; }
      if (!ok) { prev = -1; continue; }
      const endFade = Math.min(1, (s - S0) / 4, (S1 - s) / 4);
      const base = pos.length / 3;
      for (const f of across) {
        const l = shift + f * half;
        localPos(s, l, terrainH(s, l) + 0.03).toArray(pos, pos.length);
        if (Math.abs(l) < 11 && s > 20 && s < 56) g.copy(plaza); else H.tint(dirAt(s, l, v), g);
        const a = Math.abs(f);
        c.copy(Math.abs(a - 0.3) < 0.01 ? rut : dirt).multiplyScalar(0.94 + 0.08 * noise(s, l));
        if (a > 0.8) c.lerp(g, 0.3);
        const alpha = (a > 0.95 ? 0 : a > 0.8 ? 0.8 : 1) * endFade;
        col.push(c.r, c.g, c.b, alpha);
      }
      if (prev >= 0) for (let k = 0; k < across.length - 1; k++) {
        const a0 = prev + k, b0 = base + k;
        idx.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1);
      }
      prev = base;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 4));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const nrm = geo.attributes.normal;
    if (nrm.getX(0) * pos[0] + nrm.getY(0) * pos[1] + nrm.getZ(0) * pos[2] < 0) {
      for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; }
      geo.setIndex(idx); geo.computeVertexNormals();
    }
    pathMat = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false,
      roughness: 1, metalness: 0, emissive: 0xe6c27c, emissiveIntensity: 0,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const m = new THREE.Mesh(geo, pathMat);
    Grain.apply(pathMat);
    m.renderOrder = -1;           // before the other see-through things (flags' halos, beams)
    m.receiveShadow = true;
    group.add(m);
  }

  // ---------- grass clumps that sway with the shared wind (issue #5) ----------
  // Five thin blades, darker at the root; normals point up so the clump shades like soft grass.
  function grassClump() {
    // five blades, each a bent strip (a quad and a tip); one winding, drawn double-sided with the
    // normal kept pointing up on both faces (see grassMat), so no blade turns black from behind
    const pos = [], col = [], nrm = [], root = new THREE.Color(0x3f9a4a), mid = new THREE.Color(0x6cc25a), tip = new THREE.Color(0xb4e88a);
    const push = (p, c) => { pos.push(p[0], p[1], p[2]); col.push(c.r, c.g, c.b); nrm.push(0, 1, 0); };
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2 + 0.4 * Math.sin(i * 7.1), hgt = 0.42 + 0.22 * ((i * 37) % 5) / 4;
      const ca = Math.cos(a), sa = Math.sin(a), w = 0.055, bend = 0.1 + 0.06 * (i % 3);
      const off = 0.04, bx = ca * off, bz = sa * off;
      const A = [bx - sa * w, 0, bz + ca * w], B = [bx + sa * w, 0, bz - ca * w];
      const mh = hgt * 0.55, mo = bend * 0.35;
      const C = [bx + ca * mo - sa * w * 0.7, mh, bz + sa * mo + ca * w * 0.7], D = [bx + ca * mo + sa * w * 0.7, mh, bz + sa * mo - ca * w * 0.7];
      const T = [bx + ca * bend * 1.6, hgt, bz + sa * bend * 1.6];
      push(A, root); push(B, root); push(C, mid);
      push(B, root); push(D, mid); push(C, mid);
      push(C, mid); push(D, mid); push(T, tip);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
    return g;
  }
  const grassU = { uTime: { value: 0 }, uWind: { value: 1 } };
  const grassBatches = [];
  function arrivalDetail(density) {
    // The low landing camera sees both batches at once. Use the same
    // distributed instances with a smaller draw during this shot.
    for (const { mesh, count } of grassBatches) mesh.count = Math.round(count * density);
    if (planet && planet.cells) planet.cells.density = density;
  }
  let grassM = null;
  function grassMat() {
    if (grassM) return grassM;
    grassM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide });
    grassM.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = grassU.uTime; sh.uniforms.uWind = grassU.uWind;
      // keep the up normal on the back face too (three.js flips it for double-sided materials)
      sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>",
        "vec3 normal = normalize( vNormal ); vec3 geometryNormal = normal;");
      sh.vertexShader = "uniform float uTime; uniform float uWind;\n" + sh.vertexShader.replace("#include <begin_vertex>",
        "#include <begin_vertex>\n" +
        "#ifdef USE_INSTANCING\n float ph = dot(instanceMatrix[3].xyz, vec3(0.31, 0.17, 0.23));\n#else\n float ph = 0.0;\n#endif\n" +
        " float sw = position.y * position.y * (0.25 + 0.35 * uWind);\n" +
        " transformed.x += sw * sin(uTime * 2.3 + ph);\n transformed.z += sw * 0.6 * sin(uTime * 1.7 + ph * 1.3);");
    };
    return Grain.surface(grassM, "foliage");
  }

  // ---------- merge static scenery (docs/performance-rules.md) ----------
  // Every mesh that never moves and uses a plain shared kit material is baked into one mesh per
  // material: planks, posts, rails, the trestle, the tower trim, the housing, flag poles. Anything
  // under a moving or collider root (blades, lever, characters, enemies, the crate, the tower and
  // roof, the balcony, the pedestal) is left alone, so animation and camera ray tests still work.
  function mergeStatic(keepRoots) {
    const kitSet = new Set(kitMat.values()), keep = new Set(keepRoots);
    const byMat = new Map(), victims = [];
    group.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
    const walk = (o) => {
      if (keep.has(o)) return;
      if (o.isMesh && !o.isInstancedMesh && kitSet.has(o.material) && !o.userData.noMerge) {
        const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
        let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
        g.applyMatrix4(m);
        if (!byMat.has(o.material)) byMat.set(o.material, []);
        byMat.get(o.material).push(g);
        victims.push(o);
      }
      for (const c of o.children.slice()) walk(c);
    };
    for (const c of group.children.slice()) walk(c);
    for (const v of victims) v.parent.remove(v);
    let merged = 0;
    for (const [mat, geos] of byMat) {
      let n = 0; for (const g of geos) n += g.attributes.position.count;
      const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3);
      let k = 0;
      for (const g of geos) {
        pos.set(g.attributes.position.array, k * 3);
        if (g.attributes.normal) nrm.set(g.attributes.normal.array, k * 3);
        k += g.attributes.position.count; g.dispose();
      }
      const bg = new THREE.BufferGeometry();
      bg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      bg.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
      bg.computeBoundingSphere();
      group.add(new THREE.Mesh(bg, mat)); merged++;
    }
    return { meshes: victims.length, into: merged };
  }

  // ---------- the safety net over the training trench (issue #5) ----------
  // A light rope grid on a darker floor, so the net reads by its pattern, not only its colour
  // (also in greyscale). Same span as the old line grid; it sits 0.08 above the trench floor.
  function buildNet() {
    const t = LAYOUT.trench, cv = document.createElement("canvas");
    cv.width = cv.height = 64;
    const cx = cv.getContext("2d");
    cx.strokeStyle = "#fff1cf"; cx.lineWidth = 7;
    cx.beginPath(); cx.moveTo(0, 2); cx.lineTo(64, 2); cx.moveTo(2, 0); cx.lineTo(2, 64); cx.stroke();
    cx.fillStyle = "#f4d79a"; cx.beginPath(); cx.arc(2, 2, 6, 0, 7); cx.fill();
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 4;
    const DS = 0.5, DL = 2, CELL = 1.2, pos = [], uv = [], idx = [];
    let cols = 0, rows = 0;
    // only the lower part of the trench: on the walls the grid read as a fence from the meadow
    let s0 = t.a, s1 = t.b;
    while (terrainH(s0, 0) > -1.3 && s0 < t.b) s0 += 0.1;
    while (terrainH(s1, 0) > -1.3 && s1 > t.a) s1 -= 0.1;
    for (let s = s0; s <= s1 + 1e-6; s += (s1 - s0) / Math.ceil((s1 - s0) / DS), rows++) {
      cols = 0;
      for (let l = -100; l <= 100 + 1e-6; l += DL, cols++) {
        localPos(s, l, terrainH(s, l) + 0.08).toArray(pos, pos.length);
        uv.push(l / CELL, (s - t.a) / CELL);
      }
    }
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
      const a = j * cols + i, b = a + 1, d = a + cols, e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.35,
      side: THREE.DoubleSide, roughness: 0.9, emissive: 0x6a5530, emissiveIntensity: 0.25 }));
    m.userData.noCast = true;
    group.add(m);
  }

  // ---------- soft light (issue #156, round 2) ----------
  // One small canvas texture, a round falloff with a hot centre, shared by every glow on the star:
  // the marker halos, the lantern and the pool of light on the balcony. Additive, no depth write,
  // no fog (a light seen from far keeps its colour), so it reads as light and not as a ball.
  // The falloff is the way light spreads in air: a small hot core and a long soft tail,
  // 1 / (1 + (r / core)^2), pulled to zero at the edge, instead of an even disc.
  let glowTex = null;
  function glowTexture() {
    if (glowTex) return glowTex;
    const N = 128, c = document.createElement("canvas"); c.width = c.height = N;
    const x = c.getContext("2d"), img = x.createImageData(N, N), core = 0.07, edge = 1 / (1 + 1 / (core * core));
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const r = Math.hypot(i + 0.5 - N / 2, j + 0.5 - N / 2) / (N / 2);
      const f = r >= 1 ? 0 : (1 / (1 + (r / core) * (r / core)) - edge) / (1 - edge) * (1 - r * r);
      const k = (j * N + i) * 4;
      img.data[k] = img.data[k + 1] = img.data[k + 2] = 255; img.data[k + 3] = Math.round(255 * Math.min(1, f * 1.15));
    }
    x.putImageData(img, 0, 0);
    glowTex = new THREE.CanvasTexture(c);
    return glowTex;
  }
  // light scattered in the air (the glow over the hill): a wide gaussian, no hot core
  let hazeTex = null;
  function hazeTexture() {
    if (hazeTex) return hazeTex;
    const N = 64, c = document.createElement("canvas"); c.width = c.height = N;
    const x = c.getContext("2d"), img = x.createImageData(N, N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const r = Math.hypot(i + 0.5 - N / 2, j + 0.5 - N / 2) / (N / 2), k = (j * N + i) * 4;
      img.data[k] = img.data[k + 1] = img.data[k + 2] = 255;
      img.data[k + 3] = r >= 1 ? 0 : Math.round(255 * (Math.exp(-3.2 * r * r) - Math.exp(-3.2)) / (1 - Math.exp(-3.2)));
    }
    x.putImageData(img, 0, 0);
    hazeTex = new THREE.CanvasTexture(c);
    return hazeTex;
  }
  const glowMat = (color, o) => Object.assign(new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), o || {});
  function glowSprite(color, size, o) { const sp = new THREE.Sprite(glowMat(color, o)); sp.scale.set(size, size, 1); sp.userData.size = size; sp.userData.noCast = true;
    sp.raycast = () => {};     // light is not a body: the camera and ground rays pass through it
    return sp; }
  // a light that falls on the ground around a lamp: the glow texture laid flat on the surface
  // (one instanced mesh for every pool, additive; it brightens what is under it, as the light would)
  function lightPools(spots, color, size) {
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ map: glowTexture(), color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const m = new THREE.InstancedMesh(geo, mat, spots.length), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new V3(0, 1, 0), sc = new V3(size, 1, size);
    spots.forEach(([s0, l0, h0], i) => { const dir = dirAt(s0, l0); q.setFromUnitVectors(up, dir); m.setMatrixAt(i, m4.compose(dir.clone().multiplyScalar(R + h0 + 0.05), q, sc)); });
    m.instanceMatrix.needsUpdate = true;
    m.userData.noCast = true; m.renderOrder = 1;
    return m;
  }

  // ---------- small lights that mark edges, brighter as night falls ----------
  const markers = [];
  let markerMat = null, markerHalo = null;
  // Each marker is a post (kit, merged) and a bulb. The bulbs are one instanced mesh and their halos
  // one set of points on the soft glow texture (issue #156, round 2: was a sphere each, 2 draw calls a marker).
  function addMarker(s, l, h, post) {
    const g = new THREE.Group();
    if (post) add(g, cyl(0.07, 0.09, post, 6, 0x5a4030), 0, post / 2, 0);
    group.add(put(g, s, l, h));
    markers.push(localPos(s, l, (h || 0) + (post || 0) + 0.12));
    if (post) markerGround.push([s, l, terrainH(s, l)]);
  }
  const markerGround = [];
  let markerPools = null;
  let markerGeo = null;
  function buildMarkers() {
    markerGeo = new THREE.SphereGeometry(0.2, 10, 8);
    markerMat = new THREE.MeshStandardMaterial({ color: 0xffe6a8, emissive: 0xffb848, emissiveIntensity: 0.4, roughness: 0.4 });
    markerHalo = new THREE.PointsMaterial({ color: 0xffc870, map: glowTexture(), size: 4.5, sizeAttenuation: true, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const bh = bridgeHalf + 0.05;
    // the two edges of each gap, at the plank's own lateral centre on that side, and both ends of the bridge
    for (const g of gaps) for (const sx of [-1, 1]) {
      addMarker(g.s0 - 0.15, g.l0 + sx * bh, plankTop + 1.5, 0);
      addMarker(g.s1 + 0.15, g.l1 + sx * bh, plankTop + 1.5, 0);
    }
    const p0 = planks[0], pN = planks[planks.length - 1];
    for (const sx of [-1, 1]) {
      addMarker(p0.s0, p0.l + sx * (bh + 0.5), 0, 1.2);
      addMarker(pN.s1, pN.l + sx * (bh + 0.5), 0, 1.2);
    }
    // the training trench rim and the pedestal top
    for (const sx of [-1, 1]) { addMarker(LAYOUT.trench.a - 1, sx * 4.2, 0, 0.9); addMarker(LAYOUT.trench.b + 1, sx * 4.2, 0, 0.9); }
    for (const ss of [ped.s0 + 0.3, ped.s1 - 0.3]) for (const sx of [-1, 1]) addMarker(ss, sx * (ped.half - 0.3), ped.top + 0.15, 0);
    // balcony corners and the lever stand
    addMarker(bal.s0 + 0.2, bal.l1 - 0.2, bal.top + 1.2, 0);
    addMarker(bal.s0 + 0.2, bal.l0 + 0.2, bal.top + 1.2, 0);
    addMarker(LAYOUT.lever.s, LAYOUT.lever.l + 1.2, 0, 1.0);
    const bulbs = new THREE.InstancedMesh(markerGeo, markerMat, markers.length);
    const m4 = new THREE.Matrix4();
    markers.forEach((p, i) => bulbs.setMatrixAt(i, m4.makeTranslation(p.x, p.y, p.z)));
    bulbs.instanceMatrix.needsUpdate = true;
    bulbs.castShadow = false;
    group.add(bulbs);
    const halos = new THREE.Points(new THREE.BufferGeometry().setFromPoints(markers), markerHalo);
    halos.frustumCulled = false;
    group.add(halos);
    // the light each lamp on a post throws on the grass around it
    if (FX.lampLight && markerGround.length) group.add(markerPools = lightPools(markerGround, 0xffb860, 5.5));
  }

  // ---------- light-coloured stones along the path edges: the route reads in greyscale too ----------
  function buildStones(rand) {
    const geo = new THREE.DodecahedronGeometry(0.24, 0);
    const mesh = new THREE.InstancedMesh(geo, Grain.surface(H.mat(0xf2ead8), "stone"), 260);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new V3(0, 1, 0), sc = new V3();
    let n = 0;
    const ranges = [[-12, 39], [47, 56], [67, 68.5], [123.5, 158]];
    for (const [a, b] of ranges) for (let s = a; s <= b && n < 260; s += 2.1) for (const sx of [-1, 1]) {
      const l = sx * (3.55 + rand() * 0.25), dir = dirAt(s + rand() * 0.6, l);
      q.setFromUnitVectors(up, dir);
      sc.set(1 + rand() * 0.4, 0.5 + rand() * 0.2, 1 + rand() * 0.4);
      m.compose(dir.clone().multiplyScalar(R + terrainH(s, l) + 0.04), q, sc);
      mesh.setMatrixAt(n++, m);
    }
    mesh.count = n; mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
  }

  // ---------- low-contrast floating islands far behind the route ----------
  function buildIslands(rand) {
    const rock = Grain.surface(H.mat(0x9d9aae, { roughness: 1, vertexColors: true, flatShading: true }), "islandRock");
    const top = Grain.surface(H.mat(0xa8c8a0, { roughness: 1 }), "islandTurf");
    const leaf = Grain.surface(H.mat(0x8fb898, { roughness: 1 }), "foliage");
    for (let i = 0; i < 12; i++) {
      const g = new THREE.Group();
      const r = 5 + rand() * 9, spots = [];
      // Keep the random stream unchanged: all chips and strata are deterministic.
      // Four rings break up the straight cone silhouette without extra meshes.
      if (FX.buildings) {                                    // js/buildings.js; the dice below are thrown as before
        g.add(Buildings.island(r, 211 + i * 7));
        for (let k = 0; k < 9; k++) spots.push(rand());
      } else {
      const geo = new THREE.ConeGeometry(r, r * 1.6, 12, 4).toNonIndexed();
      const pos = geo.attributes.position, colors = new Float32Array(pos.count * 3);
      for (let v = 0; v < pos.count; v++) {
        const x = pos.getX(v), y = pos.getY(v), z = pos.getZ(v);
        const angle = Math.atan2(z, x);
        const chip = 1 + 0.09 * Math.sin(angle * 5 + i) + 0.045 * Math.cos(angle * 9 - y * 1.7);
        pos.setXYZ(v, x * chip, y, z * chip);
        const strata = 0.84 + 0.13 * Math.sin(y * 2.1 + i) + 0.06 * Math.cos(angle * 7);
        colors.set([strata * 1.04, strata, strata * 0.96], v * 3);
      }
      geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      geo.computeVertexNormals();
      add(g, new THREE.Mesh(geo, rock), 0, -r * 0.8, 0).rotation.x = Math.PI;
      add(g, new THREE.Mesh(new THREE.CylinderGeometry(r * 1.02, r, 1.2, 12), top), 0, 0.6, 0);
      for (let k = 0; k < 3; k++) add(g, new THREE.Mesh(new THREE.IcosahedronGeometry(1.4 + rand() * 1.4, 0), leaf), (rand() - 0.5) * r, 2.2, (rand() - 0.5) * r);
      }
      g.rotation.y = rand() * 6;
      const s = -40 + rand() * 300, l = (rand() < 0.5 ? -1 : 1) * (70 + rand() * 90);
      const holder = new THREE.Group(); holder.add(g);
      holder.name = "wind-garden-island-" + i;
      group.add(put(holder, s, l, 40 + rand() * 60 + (bio ? bio.height(s, l) : 0)));   // float above a mountain, never in it
    }
  }

  function build(p, grp, helpers) {
    planet = p; group = grp; H = helpers;
    const rand = H.rng(4242);
    const dirtM = H.mat(0xe3bd68);

    // ---------- scatter decoration near the route (rejection sampled) ----------
    const parts = {
      tree: [
        { geo: new THREE.CylinderGeometry(0.13, 0.18, 1.1, 6), mat: Grain.surface(H.mat(0xc9a06a), "bark"), y: 0.55 },
        { geo: new THREE.IcosahedronGeometry(0.62, 0), mat: Grain.surface(H.mat(0x55bf60), "foliage"), y: 1.35 }],
      flower: [
        { geo: new THREE.CylinderGeometry(0.04, 0.04, 0.34, 4), mat: Grain.surface(H.mat(0x4cae52), "foliage"), y: 0.17 },
        { geo: new THREE.IcosahedronGeometry(0.16, 0), mat: Grain.surface(H.mat(0xfff0a8, { emissive: 0xffc040, emissiveIntensity: 0.25 }), "petals"), y: 0.4 }],
      tuft: FX.path ? [{ geo: grassClump(), mat: grassMat(), y: 0, noCast: true }]
                    : [{ geo: new THREE.ConeGeometry(0.16, 0.5, 4), mat: Grain.surface(H.mat(0x62cf6b), "foliage"), y: 0.25 }],
      rock: [{ geo: new THREE.DodecahedronGeometry(0.45, 0), mat: Grain.surface(H.mat(0xa6a39a), "stone"), y: 0 }]
    };
    const ok = (s, l) => {
      if (Math.abs(l) < 5.5 && s > -16 && s < 165) return false;
      const k = LAYOUT.canyon, t = LAYOUT.trench;
      if (s > k.a - 3 && s < k.b + 3) return false;
      if (s > t.a - 3 && s < t.b + 3) return false;
      if (Math.hypot(s - mill.towerS, l) < 14) return false;
      if (Math.abs(l) < 14 && s > 118 && s < 160) return false;
      return true;
    };
    const _ic = new THREE.Color();
    // grass colour per clump: big soft patches from yellow-green to deep green, a little noise
    const grassTint = (s, l, c) => {
      const n = Math.sin(s * 0.11 + l * 0.07) * 0.5 + Math.sin(s * 0.031 - l * 0.13 + 1.3) * 0.5;
      const j = 0.9 + 0.2 * rand();                       // a multiplier on the blade colours
      c.setRGB((0.92 + 0.18 * n) * j, (1.0 + 0.04 * n) * j, (0.88 - 0.12 * n) * j);
      return c;
    };
    // the kinds that stand where the simple models stood (js/flora.js); the places are the same
    const growing = FX.flora && planet.cells;
    const flora = growing && Flora.grower(planet.cells, Flora.material({ time: grassU.uTime, wind: grassU.uWind }), {
      R, coordsOf, height: (dir, s, l, any) => { if (any) { const c = coordsOf(dir); s = c.s; l = c.l; } return terrainH(s, l); } });
    const KINDS = {
      tree: ["tree oak", "tree birch", "tree poplar", "tree blossom", "tree oak", "tree poplar"],
      flower: ["plant daisy", "plant poppy", "plant lavender", "plant tulip"],
      tuft: ["plant grass", "plant meadow", "plant grass"],
      rock: ["rock grey 0", "rock grey 1", "rock grey 2", "rock grey 3"],
      sand: ["rock sand 0", "rock sand 1", "rock sand 2", "rock sand 3"]
    };
    const treeTint = (s, l) => { const n = 0.5 + 0.5 * Math.sin(s * 0.9 + l * 1.7), m = 0.5 + 0.5 * Math.sin(s * 0.13 - l * 0.09); return new THREE.Color(0.86 + 0.22 * m, 0.9 + 0.16 * n, 0.84 + 0.16 * (1 - m)); };
    function scatterNear(def, count, sMin, sMax, h, sc0, sc1, test, lMax, opts) {
      test = test || ok; lMax = lMax || 90; opts = opts || {};
      if (growing) {
        const kind = Object.keys(parts).find(k => parts[k] === def);
        for (let n = 0, guard = 0; n < count && guard < count * 20; guard++) {      // the same draws of the same dice as below
          const u = rand() * 2 - 1, s = sMin + rand() * (sMax - sMin), l = Math.sign(u) * Math.pow(Math.abs(u), opts.bias || 1) * lMax;
          if (!test(s, l)) continue;
          const k = sc0 + Math.pow(rand(), 2.2) * (sc1 - sc0), rot = rand() * 6.28;
          let color = null;
          if (opts.tint) color = opts.tint(s, l, new THREE.Color());
          n++;
          if (bio && !bio.allows(s, l, opts.kind || "plant")) continue;
          const x = { color: color || (kind === "tree" ? treeTint(s, l) : null), space: kind === "tree", trunk: kind === "tree" && Math.abs(l) > 8 ? 0.17 : 0 };
          flora.add(KINDS[kind === "rock" && bio && bio.sample(s, l).desert * bio.sample(s, l).mask > 0.35 ? "sand" : kind], dirAt(s, l), terrainH(s, l) + h * k - (kind === "tree" ? 0.03 * k : 0), k, kind === "tree" ? 0.92 + 0.2 * ((s * 7.3) % 1 + 1) % 1 : 1, rot, x);
        }
        return;
      }
      const meshes = def.map(pt => { const m = new THREE.InstancedMesh(pt.geo, pt.mat, count); m.userData.noCast = !!pt.noCast; group.add(m); return m; });
      const loc = def.map(pt => new THREE.Matrix4().makeTranslation(0, pt.y || 0, 0));
      const base = new THREE.Matrix4(), out = new THREE.Matrix4(), q = new THREE.Quaternion(), spin = new THREE.Quaternion();
      const sc = new V3(), up = new V3(0, 1, 0);
      // n counts every spot drawn, so the random stream is the same with or without biomes;
      // `placed` counts the ones kept (no plant on sand, rock or snow)
      let n = 0, placed = 0, guard = 0;
      while (n < count && guard++ < count * 20) {
        const u = rand() * 2 - 1;
        const s = sMin + rand() * (sMax - sMin), l = Math.sign(u) * Math.pow(Math.abs(u), opts.bias || 1) * lMax;
        if (!test(s, l)) continue;
        const dir = dirAt(s, l);
        const k = sc0 + Math.pow(rand(), 2.2) * (sc1 - sc0);
        q.setFromUnitVectors(up, dir); spin.setFromAxisAngle(up, rand() * 6.28); q.multiply(spin);
        sc.set(k, k, k);
        base.compose(dir.clone().multiplyScalar(R + terrainH(s, l) + h * k), q, sc);
        const keep = !bio || bio.allows(s, l, opts.kind || "plant");
        if (keep) meshes.forEach((m, i) => { out.multiplyMatrices(base, loc[i]); m.setMatrixAt(placed, out); });
        if (opts.tint) { opts.tint(s, l, _ic); if (keep) meshes.forEach(m => m.setColorAt(placed, _ic)); }
        if (keep) placed++;
        n++;
      }
      meshes.forEach(m => { m.count = placed; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; });
      if (def === parts.tuft) for (const mesh of meshes) grassBatches.push({ mesh, count: placed });
    }
    scatterNear(parts.tree, 260, -60, 230, 0, 1.3, 4.2);
    scatterNear(parts.flower, Math.round(900 * Math.max(0.6, QUALITY.grass)), -40, 200, 0, 1.0, 1.6, null, 90, { bias: 1.4 });
    const GQ = QUALITY.grass;
    if (FX.path) scatterNear(parts.tuft, Math.round(5200 * GQ), -40, 200, 0, 0.9, 2.0, null, 90, { bias: 1.7, tint: grassTint });
    else scatterNear(parts.tuft, 1400, -40, 200, 0, 1.0, 2.2);
    if (FX.path) {
      // low grass along both path edges: foreground depth, clear of the path itself so the
      // hero's feet and the path edge stay visible
      const edge = (s, l) => {
        const a = Math.abs(l);
        if (a < 3.9 || a > 8.5 || s < -14 || s > 118) return false;
        const k = LAYOUT.canyon, t = LAYOUT.trench;
        if (s > k.a - 2 && s < k.b + 2) return false;
        if (s > t.a - 2 && s < t.b + 2) return false;
        if (s > 21 && s < 25 && a < 6) return false;              // around the punch crate
        return true;
      };
      scatterNear(parts.tuft, Math.round(2200 * GQ), -14, 118, 0, 0.55, 1.05, edge, 9, { tint: grassTint });
    }
    scatterNear(parts.rock, 160, -40, 200, 0.1, 0.8, 4.5, null, 90, { kind: "rock" });
    if (flora) {
      // bushes between the trees, with dice of their own so nothing else moves
      const dice = H.rng(977);
      for (let i = 0; i < 230; i++) {
        const s = -50 + dice() * 270, l = (dice() * 2 - 1) * 88, k = 0.9 + dice() * 1.5, rot = dice() * 6.28, ky = 0.85 + dice() * 0.3;
        if (!ok(s, l) || Math.abs(l) < 9 || (bio && !bio.allows(s, l, "plant"))) continue;
        flora.add(["plant bush", 'plant bush {"dark":2908742,"light":10737254,"berry":16756224}'], dirAt(s, l), terrainH(s, l) - 0.06, k, ky, rot, { color: treeTint(s, l) });
      }
      flora.fromSpace("tree oak");
      // the land far from the route: meadows and woods on the plains, firs up the hills, cactus in the dunes
      const land = (s, l, dir) => { const m = bio ? bio.sample(s, l) : { desert: 0, mountain: 0, mask: 0 }; m.dry = m.desert * m.mask; m.high = m.mountain * m.mask; return m; };
      const plain = (s, l) => (!bio || bio.allows(s, l, "plant")), low = (s, l) => plain(s, l) && land(s, l).high < 0.4, hill = (s, l) => plain(s, l) && land(s, l).high >= 0.25;
      const ring = (s, l) => { const k = LAYOUT.canyon, t = LAYOUT.trench; return s > t.a - 4 && s < k.b + 5; };        // the rim of the canyon and the trench stays bare
      const planted = (s, l) => { if (ring(s, l)) return true; if (s < -60 || s > 230 || Math.abs(l) > 90) return false; const m = land(s, l); return m.dry < 0.35 && m.high < 0.35; };
      const wood = (s, l) => Math.sin(s * 0.045 + 1.2) * Math.sin(l * 0.052 + 0.4) > -0.15;                                // groves, with clearings between them
      flora.wild([
        { kinds: KINDS.tree, per: 6, size: [1.4, 4.4], where: (s, l) => low(s, l) && wood(s, l), trunk: 0.17, tint: treeTint, sink: 0.03 },
        { kinds: ["tree pine"], per: 11, size: [1.6, 4.6], where: hill, trunk: 0.13, sink: 0.05, tint: treeTint },
        { kinds: ["plant bush", 'plant bush {"dark":2908742,"light":10737254,"berry":16756224}'], per: 3.5, size: [0.9, 2.2], where: low, sink: 0.05, tint: treeTint },
        { kinds: KINDS.flower, per: 14 * Math.max(0.6, QUALITY.grass), size: [1, 1.7], where: low },
        { kinds: KINDS.tuft, per: 62 * QUALITY.grass, size: [0.9, 2], where: plain, tint: (s, l, c) => grassTint(s, l, c) },
        { kinds: KINDS.rock, per: 2.6, size: [0.8, 5], where: (s, l) => (!bio || bio.allows(s, l, "rock")) && land(s, l).dry <= 0.35, trunk: 0.42, solidFrom: 1.8, top: 0.5 },
        { kinds: KINDS.sand, per: 2.2, size: [0.7, 4.8], where: (s, l) => land(s, l).dry > 0.35 && bio.allows(s, l, "rock"), trunk: 0.42, solidFrom: 1.8, top: 0.5 },
        { kinds: ["plant cactus"], per: 2.4, size: [1.2, 2.6], where: (s, l) => land(s, l).dry > 0.6 && bio.allows(s, l, "rock"), trunk: 0.16, top: 1.4 },
        { kinds: ["plant drybush"], per: 7, size: [1, 2], where: (s, l) => land(s, l).dry > 0.4 && bio.allows(s, l, "rock") }
      ], planted);
    }

    // ---------- training: punch crate, pedestal, net ----------
    crateMesh = box(1.8, 1.6, 1.8, 0xb98b4e);
    add(crateMesh, box(1.9, 0.14, 1.9, 0x6a4a2a), 0, 0.8, 0);
    add(crateMesh, box(0.14, 1.7, 1.9, 0x6a4a2a), 0, 0, 0);
    group.add(put(crateMesh, LAYOUT.crate.s, LAYOUT.crate.l, 0.8));

    // a straw training post beside the crate (issue #90): every blow of the combo lands on it.
    // One mesh with vertex colours (Characters.part), turned toward the path.
    dummy = new THREE.Group(); dummy.name = "Training post";
    const WOOD = 0x7a5532, STRAW = 0xd9b65c, ROPE = 0x8b5a2b, flat = [Math.PI / 2, 0, 0];
    Characters.part()
      .cyl(WOOD, { at: [0, 0.95, 0], size: [0.08, 1.9, 0.08], sides: 8 })
      .cyl(STRAW, { at: [0, 1.08, 0], size: [0.3, 0.78, 0.3], taper: 0.88, sides: 12 })
      .cyl(ROPE, { at: [0, 0.76, 0], size: [0.31, 0.06, 0.31], sides: 12 })
      .cyl(ROPE, { at: [0, 1.38, 0], size: [0.28, 0.06, 0.28], sides: 12 })
      .ball(0xe4cf96, { at: [0, 1.68, 0], size: 0.22 })
      .limb([-0.5, 1.22, 0], [0.5, 1.22, 0], 0.05, 0.05, WOOD, { noEnds: true })
      .ball(STRAW, { at: [-0.52, 1.22, 0], size: 0.1 }).ball(STRAW, { at: [0.52, 1.22, 0], size: 0.1 })
      .cyl(0xc0392b, { at: [0, 1.08, 0.29], rot: flat, size: [0.13, 0.03, 0.13], sides: 14 })
      .cyl(0xf3ead2, { at: [0, 1.08, 0.302], rot: flat, size: [0.06, 0.03, 0.06], sides: 10 })
      .build(dummy);
    group.add(put(dummy, LAYOUT.dummy.s, LAYOUT.dummy.l, terrainH(LAYOUT.dummy.s, LAYOUT.dummy.l)));
    dummy.rotateY(Math.PI / 4);                 // its target faces the player coming up the path
    dummyBase = dummy.quaternion.clone();

    const pedMesh = new THREE.Group();
    const pw = (ped.s1 - ped.s0), pd = ped.half * 2;
    if (FX.path) {
      // a dry-stone block (issue #5): courses of stones of uneven length around a darker core,
      // flush with the old faces so the look matches the collision box; a grass cap on top.
      // All stones are one instanced mesh with per-stone colour, so it costs one draw call.
      add(pedMesh, box(pd - 0.24, ped.top - 0.1, pw - 0.24, 0x6f6a60), 0, (ped.top - 0.1) / 2, 0);
      const pal = [0xb2ac9c, 0xa29c8c, 0xbdb7a6, 0x958f81, 0xaaa597].map(h => new THREE.Color(h));
      const rows = 3, ch = (ped.top - 0.12) / rows, depth = 0.3, stones = [];
      const side = (len, place) => {
        for (let r = 0; r < rows; r++) {
          let x = -len / 2 + (r % 2 ? 0.5 : 0);
          if (r % 2) stones.push([place, -len / 2, x, r]);            // a short stone fills the stagger
          while (x < len / 2 - 0.05) {
            const w = Math.min(len / 2 - x, 1.1 + rand() * 1.0);
            stones.push([place, x, x + w, r]); x += w;
          }
        }
      };
      side(pw, "+l"); side(pw, "-l"); side(pd, "+s"); side(pd, "-s");
      const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), Grain.surface(H.mat(0xffffff), "masonry"), stones.length);
      const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new V3(), p = new V3();
      stones.forEach(([place, a, b, r], i) => {
        const len = b - a - 0.06, mid = (a + b) / 2, y = 0.06 + ch * (r + 0.5), hh = ch - 0.07;
        if (place === "+l" || place === "-l") { p.set((place === "+l" ? 1 : -1) * (pd / 2 - depth / 2), y, mid); sc.set(depth, hh, len); }
        else { p.set(mid, y, (place === "+s" ? 1 : -1) * (pw / 2 - depth / 2)); sc.set(len, hh, depth); }
        mtx.compose(p, q, sc); inst.setMatrixAt(i, mtx);
        inst.setColorAt(i, pal[Math.floor(rand() * pal.length)].clone().multiplyScalar(0.95 + rand() * 0.1));
      });
      pedMesh.add(inst);
      add(pedMesh, box(pd + 0.3, 0.32, pw + 0.3, 0x7cc463), 0, ped.top - 0.02, 0);
      add(pedMesh, box(pd + 0.1, 0.14, pw + 0.1, 0x8a6a48), 0, ped.top - 0.22, 0);
    } else {
      add(pedMesh, box(pd, ped.top, pw, 0x8d9a7a), 0, ped.top / 2, 0);
      add(pedMesh, box(pd + 0.4, 0.3, pw + 0.4, 0xc4d8a0), 0, ped.top, 0);
    }
    group.add(put(pedMesh, (ped.s0 + ped.s1) / 2, 0, 0));
    colliders.push(pedMesh);

    if (FX.path) { buildCanyon(TRENCH_STRIP); buildNet(); }
    else {
      const pts = [], t = LAYOUT.trench;
      for (let l = -100; l <= 100; l += 3) for (let s = t.a; s < t.b; s += 1) {
        pts.push(localPos(s, l, terrainH(s, l) + 0.07), localPos(s + 1, l, terrainH(s + 1, l) + 0.07));
      }
      for (let s = t.a; s <= t.b; s += 1.5) for (let l = -100; l < 100; l += 3) {
        pts.push(localPos(s, l, terrainH(s, l) + 0.07), localPos(s, l + 3, terrainH(s, l + 3) + 0.07));
      }
      const g = new THREE.BufferGeometry().setFromPoints(pts);
      group.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xfff0c8 })));
    }

    // ---------- flags: before the leap point, on the wind path, at the bridge ----------
    makeFlag(10, 4.5, 0, 3.2); makeFlag(10, -4.5, 0, 3.2);
    makeFlag(66, 5.5, 0, 4.2); makeFlag(69.5, -5.5, 0, 4.2);
    // one flag at each end of each passage, on the railing a step before the edge: it shows that
    // passage's gust (it hangs in the calm), seen from either direction of travel
    gaps.forEach((g, i) => {
      makeFlag(g.s0 - 1.4, g.l0 - bridgeHalf - 0.05, plankTop, 4.4).userData.pass = i;
      makeFlag(g.s1 + 1.4, g.l1 + bridgeHalf + 0.05, plankTop, 4.4).userData.pass = i;
    });

    // ---------- bridge ----------
    // Paint matching landing lanes on both sides of the gap. Bake the stripes
    // into one mesh so the guides cost one draw call and cast no shadow.
    const stripePositions = [], stripeColors = [], stripeIndices = [];
    const stripeOutline = new THREE.Color(0x513325), stripePaint = new THREE.Color(0xffe6a8);
    function stripe(plank, x, w, length, height, color) {
      const start = stripePositions.length / 3;
      for (const [dx, dz] of [[-w, -length], [-w, length], [w, length], [w, -length]]) {
        const p = new V3(x + dx, height, dz).applyMatrix4(plank.matrix);
        stripePositions.push(p.x, p.y, p.z);
        stripeColors.push(color.r, color.g, color.b);
      }
      stripeIndices.push(start, start + 1, start + 2, start, start + 2, start + 3);
    }
    const woodC = [0xc8935a, 0xb8854d, 0xd4a068];
    for (let i = 0; i < planks.length; i++) {
      const p = planks[i], a = p.s0, b = p.s1;
      // stripes near each edge that faces a gap (the first and last planks face one)
      const edges = [i > 0 ? a : null, i < planks.length - 1 ? b : null].filter(e => e !== null);
      for (let s = a; s < b - 0.05; s += 1.1) {
        const plank = box(bridgeHalf * 2, 0.22, 1.0, woodC[Math.floor(rand() * 3)]);
        group.add(put(plank, s + 0.5, p.l, plankTop - 0.11));
        if (FX.markers && edges.some(edge => { const d = Math.abs(s + 0.5 - edge); return d >= 0.45 && d < 3.7; })) {
          plank.updateMatrix();
          for (const x of [-1.15, 1.15]) {
            stripe(plank, x, 0.28, 0.46, 0.116, stripeOutline);
            stripe(plank, x, 0.17, 0.39, 0.122, stripePaint);
          }
        }
      }
      for (const side of [-1, 1]) {
        for (let s = a; s <= b + 0.01; s += 4) {
          const post = cyl(0.12, 0.14, 1.5, 6, 0x7a5233);
          group.add(put(post, Math.min(s, b), p.l + side * (bridgeHalf + 0.05), plankTop + 0.75));
        }
        if ((b - a) % 4 > 0.5) group.add(put(cyl(0.12, 0.14, 1.5, 6, 0x7a5233), b, p.l + side * (bridgeHalf + 0.05), plankTop + 0.75));
        const rail = box(0.08, 0.08, b - a, 0xf1e3b8);
        group.add(put(rail, (a + b) / 2, p.l + side * (bridgeHalf + 0.05), plankTop + 1.35));
      }
    }
    if (FX.buildings) group.add(Buildings.windBridge({ planks, half: bridgeHalf, top: plankTop, pos: localPos }));
    if (stripeIndices.length) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(stripePositions, 3));
      geometry.setAttribute("color", new THREE.Float32BufferAttribute(stripeColors, 3));
      geometry.setIndex(stripeIndices);
      const guide = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true }));
      guide.name = "Bridge landing stripes";
      guide.userData.noCast = true;
      group.add(guide);
    }

    if (FX.canyon) buildCanyon();
    if (FX.path) buildPath();
    if (FX.markers) buildMarkers();
    if (FX.stones) buildStones(rand);
    if (FX.islands) buildIslands(rand);

    // ---------- windmill ----------
    const towerG = new THREE.Group();
    let tower, roof;
    const TR = mill.towerR, TH = mill.towerH, rAt = (y) => TR - 1.4 * (y / TH);
    if (FX.windmill) {
      // An eight-sided tower (issue #5): a flat face toward the route, timber battens on the
      // corners, two timber bands, a stone foot with steps up to the door, framed windows, and an
      // eight-sided cap on a timber curb with a finial. The corners sit 4% outside the collision
      // cylinder, so the flat faces stay close to where the hero is stopped.
      const OCT = 1.04, ROT = Math.PI / 8, COS8 = Math.cos(Math.PI / 8);
      const apo = (y) => rAt(y) * OCT * COS8;                          // distance to a flat face
      const wood = 0x8a5a3b, wall = 0xf0e2c0, stone = 0x9a948a;
      tower = cyl((TR - 1.4) * OCT, TR * OCT, TH, 8, wall);
      tower.position.y = TH / 2; tower.rotation.y = ROT; towerG.add(tower);
      add(towerG, cyl(TR * OCT + 0.6, TR * OCT + 0.95, 2.6, 8, stone), 0, 1.3, 0).rotation.y = ROT;
      for (let k = 0; k < 8; k++) {                                    // corner battens, following the taper
        const a = ROT + k * Math.PI / 4, sa = Math.sin(a), ca = Math.cos(a);
        const r0 = TR * OCT + 0.08, r1 = rAt(TH) * OCT + 0.08;
        strut(towerG, new V3(sa * r0, 2.6, ca * r0), new V3(sa * r1, TH, ca * r1), 0.38, wood);
      }
      for (const y of [9.5, 18]) {                                    // timber bands
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(rAt(y + 0.25) * OCT + 0.1, rAt(y - 0.25) * OCT + 0.1, 0.5, 8, 1, true), kitMaterial(wood));
        ring.position.y = y; ring.rotation.y = ROT; towerG.add(ring);
      }
      // door, frame and steps on the route side
      const zd = apo(4.4);
      add(towerG, box(2.7, 4.1, 0.3, wood), 0, 2.6 + 2.05, zd - 0.02);
      add(towerG, box(2.1, 3.5, 0.4, 0x5a3a22), 0, 2.6 + 1.75, zd + 0.05);
      add(towerG, box(3.1, 0.35, 0.6, wood), 0, 2.6 + 4.15, zd + 0.15);
      const foot = TR * OCT + 0.95;
      [[2.0, 0.55], [1.3, 1.15], [0.65, 1.75]].forEach(([hgt, out]) => add(towerG, box(2.8, hgt, 0.6, stone), 0, hgt / 2, foot + out - 0.3));
      // framed windows with sills; they glow at night
      windowMat = new THREE.MeshStandardMaterial({ color: 0x3a3040, emissive: 0xffc060, emissiveIntensity: 0.1, roughness: 0.6 });
      const lean = Math.atan(1.4 * OCT * COS8 / TH);
      for (const [y, x] of [[10.8, -1.4], [15.5, 1.3], [21, -0.6]]) {
        const z = apo(y);
        const fr = add(towerG, box(1.55, 1.95, 0.22, wood), x, y, z); fr.rotation.x = lean;
        const win = add(towerG, new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.5, 0.3), windowMat), x, y, z + 0.06); win.rotation.x = lean;
        add(towerG, box(1.8, 0.18, 0.45, wood), x, y - 1.0, z + 0.2);
      }
      // cap: a timber curb, an eight-sided roof with a deep overhang, and a finial
      const curbR = rAt(TH) * OCT + 0.35;
      add(towerG, cyl(curbR, curbR, 0.9, 8, wood), 0, TH + 0.45, 0).rotation.y = ROT;
      roof = new THREE.Mesh(new THREE.ConeGeometry(TR + 1.2, 6.8, 8), kitMaterial(0xb94c3a));
      roof.position.y = TH + 0.9 + 3.4; roof.rotation.y = ROT; towerG.add(roof);
      add(towerG, cyl(0.12, 0.12, 2.2, 6, 0x5a3a22), 0, TH + 0.9 + 6.8 + 0.9, 0);
      add(towerG, new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), H.mat(0xf2c24a, { emissive: 0x8a5a10, emissiveIntensity: 0.3, roughness: 0.4 })), 0, TH + 0.9 + 6.8 + 2.1, 0);
      if (FX.buildings) towerG.add(Buildings.windmill({ TR, TH, rAt, OCT, ROT }));
    } else {
      tower = cyl(TR - 1.4, TR, TH, 14, 0xf0e2c0);
      tower.position.y = TH / 2; towerG.add(tower);
      roof = new THREE.Mesh(new THREE.ConeGeometry(TR + 0.8, 7, 14), kitMaterial(0xb94c3a));
      roof.position.y = TH + 3.2; towerG.add(roof);
      for (let k = 0; k < 4; k++) add(towerG, box(0.4, TH, 0.5, 0x8a5a3b), Math.cos(k * 1.57) * (TR - 0.9), TH / 2, Math.sin(k * 1.57) * (TR - 0.9));
    }
    group.add(put(towerG, mill.towerS, 0, 0));
    colliders.push(tower, roof);

    // axle from the blade hub back to the tower, hub on the plane s = hubS
    const faceS = mill.towerS - rAt(mill.hubH) * (FX.windmill ? 1.04 * Math.cos(Math.PI / 8) : 1);
    const axle = box(0.7, 0.7, faceS - mill.hubS + 0.4, 0x6b4b34);
    group.add(put(axle, (mill.hubS + faceS + 0.4) / 2, 0, mill.hubH));
    if (FX.windmill) {
      // a timber housing where the shaft leaves the tower, with a small pitched roof
      const hl = 2.4, hs = faceS - hl / 2 + 0.3;
      const hous = new THREE.Group();
      add(hous, box(2.4, 2.4, hl, 0x7a5233), 0, 0, 0);
      add(hous, box(2.7, 0.25, hl + 0.3, 0x5a3a22), 0, -1.2, 0);
      for (const sx of [-1, 1]) add(hous, box(1.75, 0.18, hl + 0.4, 0xb94c3a), sx * 0.62, 1.55, 0).rotation.z = -sx * 0.62;
      group.add(put(hous, hs, 0, mill.hubH));
    }
    const bladeRoot = new THREE.Group();
    group.add(put(bladeRoot, mill.hubS, 0, mill.hubH));
    add(bladeRoot, new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 10), H.mat(0x6b4b34)), 0, 0, 0);
    if (FX.windmill) {
      // hub cap and bolts, turning with the blades
      add(bladeRoot, cyl(1.45, 1.45, 0.7, 8, 0x5a3a22), 0, 0, 0.45).rotation.x = Math.PI / 2;
      add(bladeRoot, cyl(0.55, 0.75, 0.6, 8, 0xc8a24a), 0, 0, 0.95).rotation.x = Math.PI / 2;
      for (let k = 0; k < 4; k++) add(bladeRoot, new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 5), kitMaterial(0x3a3a40)), Math.cos(k * 1.571 + 0.785) * 1.05, Math.sin(k * 1.571 + 0.785) * 1.05, 0.85);
    }
    for (let i = 0; i < 4; i++) {
      const g = makeBlade(i, i === 0);
      bladeRoot.add(g);
      blades.push({ g, index: i, ladder: i === 0 });
    }

    // balcony
    const balG = new THREE.Group();
    const bw = bal.l1 - bal.l0, bd = bal.s1 - bal.s0;
    if (FX.windmill) {
      // Plank deck on joists, an open rail on the tower side and the outer side (so the brother
      // stays in view), no rail on the entry side (toward the hub) or the blade side. Below, a
      // timber trestle with cross braces down to the ground. The floor top stays at bal.top.
      add(balG, box(bw + 0.2, 0.25, bd + 0.2, 0x5a3a22), 0, -0.33, 0);
      const plankC = [0xc8935a, 0xb8854d, 0xd4a068];
      for (let x = -bw / 2 + 0.25, i = 0; x < bw / 2; x += 0.5, i++) add(balG, box(0.46, 0.2, bd, plankC[(i * 7) % 3]), x, -0.1, 0);
      const railC = 0xf1e3b8, postC = 0x7a5233, x0 = -bw / 2 + 0.1, x1 = bw / 2 - 0.1, z0 = -bd / 2 + 0.1, z1 = bd / 2 - 0.1;
      const posts = [];
      for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / 4) posts.push([x, z0]);          // tower side
      for (let z = z0 + (z1 - z0) / 2; z <= z1 + 0.01; z += (z1 - z0) / 2) posts.push([x1, z]); // outer side
      posts.push([x0, z1]);                                                                   // entry corner
      for (const [x, z] of posts) add(balG, box(0.16, 1.15, 0.16, postC), x, 0.575, z);
      for (const y of [1.15, 0.6]) {
        strut(balG, new V3(x0, y, z0), new V3(x1, y, z0), y > 1 ? 0.14 : 0.09, railC);
        strut(balG, new V3(x1, y, z0), new V3(x1, y, z1), y > 1 ? 0.14 : 0.09, railC);
      }
    } else {
      add(balG, box(bw, 0.5, bd, 0xc8935a), 0, -0.25, 0);
      for (const sx of [-1, 1]) add(balG, box(0.14, 1.2, bd, 0xf1e3b8), sx * (bw / 2 - 0.07), 0.6, 0);
      add(balG, box(bw, 1.2, 0.14, 0xf1e3b8), 0, 0.6, -(bd / 2 - 0.07));
      for (const sx of [-1, 1]) add(balG, box(0.3, bal.top - 0.5, 0.3, 0x7a5233), sx * (bw / 2 - 0.3), -(bal.top - 0.5) / 2 - 0.25, 0);
    }
    group.add(put(balG, (bal.s0 + bal.s1) / 2, (bal.l0 + bal.l1) / 2, bal.top));
    colliders.push(balG);
    if (FX.windmill) {
      // the trestle is not a camera collider: thin beams should not pull the camera in
      const tr = new THREE.Group(), wood = 0x7a5233, brace = 0x6b4b34;
      const xa = -bw / 2 + 0.3, xb = bw / 2 - 0.3, za = -bd / 2 + 0.3, zb = bd / 2 - 0.3, top = -0.45, bot = -bal.top;
      for (const x of [xa, xb]) for (const z of [za, zb]) strut(tr, new V3(x, top, z), new V3(x, bot, z), 0.34, wood);
      const levels = [top, (top + bot) / 2, bot + 0.3];
      for (const y of levels) {
        strut(tr, new V3(xa, y, za), new V3(xb, y, za), 0.2, brace); strut(tr, new V3(xa, y, zb), new V3(xb, y, zb), 0.2, brace);
        strut(tr, new V3(xa, y, za), new V3(xa, y, zb), 0.2, brace); strut(tr, new V3(xb, y, za), new V3(xb, y, zb), 0.2, brace);
      }
      for (let k = 0; k < levels.length - 1; k++) {
        const y0 = levels[k], y1 = levels[k + 1], f = k % 2 ? 1 : -1;
        for (const z of [za, zb]) strut(tr, new V3(f * xa, y0, z), new V3(-f * xa, y1, z), 0.13, brace);
        for (const x of [xa, xb]) strut(tr, new V3(x, y0, f * za), new V3(x, y1, -f * za), 0.13, brace);
      }
      group.add(put(tr, (bal.s0 + bal.s1) / 2, (bal.l0 + bal.l1) / 2, bal.top));
    }

    // brake lever
    const lv = new THREE.Group();
    add(lv, box(0.9, 0.72, 0.9, 0x44444e), 0, 0.36, 0);
    const stick = new THREE.Group(); stick.position.y = 0.72; lv.add(stick);
    add(stick, cyl(0.08, 0.08, 1.98, 6, 0x333340), 0, 0.99, 0);
    const knob = add(stick, new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), H.mat(0xff4030, { emissive: 0xaa1000, emissiveIntensity: 0.5 })), 0, 2.03, 0);
    add(stick, cyl(0.05, 0.05, 0.9, 6, 0x333340), 0, GRIP, 0).rotation.x = Math.PI / 2;      // the bar he takes hold of: the knob is above his reach (issue #172)
    for (const z of [-0.3, 0.3]) add(stick, new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.34, 8), knob.material), 0, GRIP, z).rotation.x = Math.PI / 2;
    group.add(put(lv, LAYOUT.lever.s, LAYOUT.lever.l, 0));
    lever = { g: lv, stick, knob, angle: -0.5 };

    // Luigi on the balcony with his lantern
    luigi = makeLuigi();
    luigi.model = withModel("luigi", luigi.g, [luigi.lantern], { height: Models.REGISTRY.luigi.height / 1.15 });
    group.add(put(luigi.g, LUIGI_SPOT.s, LUIGI_SPOT.l, bal.top));
    luigi.base = luigi.g.quaternion.clone();
    // From the landing the lantern is just under the curve of the star (it stands 23 high, 140
    // away), so what shows there is its light in the night air over the hill: a wide faint warm
    // glow above the balcony that blinks with the signal. It fades as the hero comes near.
    skyGlow = glowSprite(0xffa860, 50, { map: hazeTexture() });
    group.add(put(skyGlow, LUIGI_SPOT.s, LUIGI_SPOT.l, bal.top + 12));
    // the lantern's warm pool on the deck, as large as the deck allows (it is drawn over whatever
    // is behind it, so it must not hang past the planks)
    if (FX.lampLight) {
      lampPool = new THREE.Mesh(new THREE.PlaneGeometry(bal.l1 - bal.l0 - 3, bal.s1 - bal.s0 - 0.3).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0xffb860, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      lampPool.userData.noCast = true;
      group.add(put(lampPool, (bal.s0 + bal.s1) / 2, (bal.l0 + bal.l1) / 2 + 1.5, bal.top + 0.04));
    }

    cart = makeCart();
    group.add(put(cart, LAYOUT.cart.s + 25, LAYOUT.cart.l, 0));
    cart.visible = false;

    // ---------- enemies ----------
    goomba = makeGoomba(); group.add(goomba.g);
    goomba.model = withModel("goomba", goomba.body, []);
    koopa = makeKoopa(); group.add(koopa.g); group.add(koopa.shadow);
    koopa.model = withModel("paratroopa", koopa.body, [koopa.dazed]);

    if (FX.merge) S.mergeInfo = mergeStatic([crateMesh, dummy, bladeRoot, lever.g, luigi.g, cart, goomba.g, koopa.g, koopa.shadow, tower, roof, balG, pedMesh]);

    if (FX.clouds) buildClouds(p, rand);

  }

  // A single batch of radial-up billboards: soft lit lobes, no external image or 3D cloud meshes.
  function buildClouds(p, rand) {
    const count = 26, origins = [], shapes = [];
    for (let i = 0; i < count; i++) {
      // Keep the old 12 random samples per cloud so the positions and sky coverage do not shift.
      const width = 20 + rand() * 9, height = 8 + rand() * 4, seed = rand() * 32;
      for (let skip = 0; skip < 9; skip++) rand();
      const s = -40 + rand() * 260, l = (rand() < 0.5 ? -1 : 1) * (35 + rand() * 60);
      const pos = localPos(s, l, 45 + rand() * 35);
      origins.push(pos.x, pos.y, pos.z);
      shapes.push(width, height, seed);
    }
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    geo.setAttribute("cloudOrigin", new THREE.InstancedBufferAttribute(new Float32Array(origins), 3));
    geo.setAttribute("cloudShape", new THREE.InstancedBufferAttribute(new Float32Array(shapes), 3));
    geo.instanceCount = count;
    const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { daylight: { value: 1 } }]);
    const material = new THREE.ShaderMaterial({
      uniforms, fog: true, transparent: true, depthWrite: false,
      vertexShader: `
        attribute vec3 cloudOrigin, cloudShape;
        varying vec2 vPoint;
        varying float vSeed;
        #include <fog_pars_vertex>
        void main() {
          vec4 mvPosition = modelViewMatrix * vec4(cloudOrigin, 1.0);
          vec2 up = (modelViewMatrix * vec4(normalize(cloudOrigin), 0.0)).xy;
          up = length(up) > 0.06 ? normalize(up) : vec2(0.0, 1.0);
          vec2 right = vec2(up.y, -up.x);
          mvPosition.xy += right * position.x * cloudShape.x + up * position.y * cloudShape.y;
          gl_Position = projectionMatrix * mvPosition;
          vPoint = position.xy * 2.0;
          vSeed = cloudShape.z;
          #include <fog_vertex>
        }
      `,
      fragmentShader: `
        uniform float daylight;
        varying vec2 vPoint;
        varying float vSeed;
        #include <fog_pars_fragment>
        float puff(vec2 p, vec2 o, vec2 size) {
          float r = length((p - o) / size);
          return 1.0 - smoothstep(0.50, 1.0, r);
        }
        void main() {
          vec2 p = vPoint;
          float bend = sin(vSeed) * 0.09;
          // Wide belly, four puff tops with different heights, feathered edges.
          float d = puff(p, vec2(-0.01, -0.19), vec2(0.97, 0.62)) * 0.85;
          d += puff(p, vec2(-0.58, 0.02), vec2(0.38, 0.57)) * 0.72;
          d += puff(p, vec2(-0.27, 0.25 + bend), vec2(0.40, 0.67)) * 0.91;
          d += puff(p, vec2(0.11, 0.29 - bend), vec2(0.45, 0.66)) * 0.97;
          d += puff(p, vec2(0.54, 0.00 + bend), vec2(0.43, 0.56)) * 0.82;
          float alpha = smoothstep(0.012, 0.94, d) * 0.95;
          if (alpha <= 0.005) discard;
          float bright = smoothstep(-0.6, 0.72, p.y) * 0.70 + min(1.0, d) * 0.30;
          vec3 dayColor = mix(vec3(0.69, 0.78, 0.88), vec3(1.0, 0.99, 0.97), bright);
          vec3 nightColor = mix(vec3(0.18, 0.22, 0.34), vec3(0.44, 0.51, 0.66), bright);
          gl_FragColor = vec4(mix(nightColor, dayColor, daylight), alpha);
          #include <fog_fragment>
        }
      `
    });
    const batch = new THREE.Mesh(geo, material);
    batch.name = "Wind Gardens cloud puffs";
    batch.frustumCulled = false;
    batch.onBeforeRender = () => { uniforms.daylight.value = DayCycle.state.daylight; };
    p.clouds = batch;
    group.add(batch);
  }

  // ============================================================
  // runtime
  // ============================================================
  const tmpV = new V3();
  function angDiff(a, b) { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; }

  function reset() {
    S.t = 0; S.rescueCount = 0; S.splits = [];
    S.gustT = 0;
    S.cp = 0;
    S.blades = { angle: 0.5, w: TUNE.mill.bladeSpeed, state: "spin", heldT: 0 };
    S.rescued = false; S.rescueT = 0; S.luigiAt = null; S.luigiMet = null; S.hopT = undefined; S.locked = false; S.climb = null;
    S.hints = {};
    S.talks = {}; S.lampT = 0; S.lampSteady = false;
    S.fade = 0;
    S.climbReady = false;
    S.puncherT = 0; S.pull = null;
    brake.engaged = false;
    crateSolidReset();
    S.dummy = { tilt: new V3(), tiltV: new V3(), spin: 0, spinV: 0, spinTo: 0, chain: 0, last: -9, hits: 0, finals: 0 };
    initEnemies();
    if (cart) { cart.visible = false; put(cart, LAYOUT.cart.s + 25, LAYOUT.cart.l, 0); }
    if (planet && planet.gate) planet.gate.holder.visible = false;
    if (luigi) { luigi.g.quaternion.copy(luigi.base); put(luigi.g, LUIGI_SPOT.s, LUIGI_SPOT.l, bal.top); luigi.g.visible = true; luigi.g.scale.setScalar(1.15); }
    ladderRungMaterial.emissiveIntensity = 0.35;
  }
  function crateSolidReset() {
    crateSolid.gone = false; if (crateMesh) crateMesh.visible = true;
    S.crate = { s: LAYOUT.crate.s, l: LAYOUT.crate.l, half: 0.9, mass: 1.15, v: 0, ds: 1, dl: 0, dust: 0 }; placeCrate();
  }
  // the crate is heavy, but he can push it (js/press.js): on flat ground near its place, clear of the straw post
  const CRATE_AREA = [16, 30.5, -4.6, 4.6];
  function placeCrate() {
    const C = S.crate, h = terrainH(C.s, C.l);
    crateSolid.s0 = C.s - C.half; crateSolid.s1 = C.s + C.half; crateSolid.l0 = C.l - C.half; crateSolid.l1 = C.l + C.half; crateSolid.bottom = h; crateSolid.top = h + 1.6;
    if (crateMesh) put(crateMesh, C.s, C.l, h + 0.8);
  }
  function crateFits(s, l) {
    const A = CRATE_AREA, h = terrainH(s, l), r = 1.05;
    if (s < A[0] || s > A[1] || l < A[2] || l > A[3] || Math.hypot(s - LAYOUT.dummy.s, l - LAYOUT.dummy.l) < 1.7) return false;
    for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) {
      if (Math.abs(terrainH(s + i * r, l + k * r) - h) > 0.22) return false;
      for (const o of solids) if (o !== crateSolid && !o.gone && o.top > h + 0.1 && o.bottom < h + 1.5 && inFoot(o, s + i * r, l + k * r)) return false;
    }
    return true;
  }
  function push(dt, P) {
    const C = S.crate;
    if (!C || crateSolid.gone) { if (C && C.v) { C.v = 0; env.Audio.moveLoop("scrape", 0); } Press.load = 0; return; }
    let at = null;
    if (P) {
      const p = tmpV.copy(P.at[0]).add(P.at[1]).multiplyScalar(0.5).sub(center), a = coordsOf(p.clone().normalize()), b = coordsOf(p.addScaledVector(P.n, -0.5).normalize());
      at = { s: a.s, l: a.l, ds: b.s - a.s, dl: b.l - a.l };
    }
    const was = C.v, v = Press.shove(C, dt, at, crateFits);
    if (!v && !was) return;
    placeCrate();
    env.Audio.moveLoop("scrape", v / 0.85, worldPos(C.s, C.l, crateSolid.bottom + 0.3));
    if ((C.dust -= dt * v) < 0) {                       // a little dust from under its front edge
      C.dust = 0.22;
      const side = (Math.random() - 0.5) * 1.5, q = worldPos(C.s + C.ds * 0.95 + C.dl * side, C.l + C.dl * 0.95 + C.ds * side, crateSolid.bottom + 0.05);
      Dust.step(q, q.clone().sub(center).normalize(), GameShared.projectTangent(worldPos(C.s + C.ds, C.l + C.dl, 0).sub(worldPos(C.s, C.l, 0)), q.clone().sub(center).normalize()).normalize(), 0, "dirt", 0.7, 1);
    }
  }

  // Orient so that local +Z faces direction f (an enemy's front).
  function faceObj(obj, dir, f) {
    const r = new V3().crossVectors(dir, f).normalize();          // local +X
    obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(r, dir, f));
  }

  function newEnemy(kind) {
    const e = { kind, state: "idle", t: 0, dead: false, pos: new V3(), fwd: new V3(), dirLock: new V3(), anchor: new V3(), h: 0 };
    return e;
  }
  function initEnemies() {
    const gp = worldPos(LAYOUT.goomba.s, LAYOUT.goomba.l, 0).sub(center);
    S.goomba = newEnemy("goomba");
    S.goomba.pos.copy(gp).normalize().multiplyScalar(R);
    S.goomba.anchor.copy(S.goomba.pos);
    S.goomba.fwd.copy(GameShared.projectTangent(T.clone().negate(), gp.clone().normalize()));
    if (goomba) { goomba.g.visible = true; goomba.g.scale.set(1, 1, 1); goomba.bang.visible = false; }
    const kp = worldPos(LAYOUT.koopa.s, LAYOUT.koopa.l, 0).sub(center);
    S.koopa = newEnemy("koopa");
    S.koopa.pos.copy(kp).normalize().multiplyScalar(R);
    S.koopa.anchor.copy(S.koopa.pos);
    S.koopa.fwd.copy(GameShared.projectTangent(T.clone().negate(), kp.clone().normalize()));
    S.koopa.h = 6.5; S.koopa.target = new V3();
    if (koopa) { koopa.g.visible = true; koopa.shadow.material.opacity = 0; koopa.shadow.visible = true; }
  }

  function snap(v, h) { return v.normalize().multiplyScalar(R + (h || 0)); }

  function updateGoomba(dt, P, ctx) {
    const e = S.goomba; if (!e || e.dead && e.t > (e.fly ? KNOCK_END : 0.5)) { if (goomba) goomba.g.visible = false; return; }
    e.t += dt;
    const up = e.pos.clone().normalize();
    const mp = P.pos.clone().sub(center);
    const toM = GameShared.projectTangent(mp.clone().sub(e.pos), up);
    const dist = mp.distanceTo(e.pos);
    const body = goomba.body, bang = goomba.bang;
    if (e.dead) {
      if (!e.fly) goomba.g.scale.set(1.3, Math.max(0.1, 0.35 - e.t * 0.3), 1.3);
    } else if (e.state === "idle") {
      // wander in a small circle around the anchor
      const a = ctx.t * 0.6;
      const sway = GameShared.projectTangent(new V3(Math.cos(a), 0.2, Math.sin(a)), up).multiplyScalar(0.8 * dt * 2);
      e.pos.add(sway); e.fwd.copy(sway.lengthSq() ? GameShared.projectTangent(sway, up) : e.fwd);
      if (e.pos.distanceTo(e.anchor) > 3) e.pos.lerp(e.anchor, 0.05);
      snap(e.pos, 0);
      body.position.y = 0;
      if (dist < TUNE.goomba.sightRange && Math.abs(ctx.heightOf(P) - 0) < 3) { e.state = "alert"; e.t = 0; env.Audio.tone(900, 0.2, "square", 0.1); }
    } else if (e.state === "alert") {
      e.fwd.copy(toM); bang.visible = true; bang.position.y = 2.1 + Math.sin(e.t * 20) * 0.1;
      body.position.y = Math.abs(Math.sin(e.t * 10)) * 0.4;
      if (e.t > TUNE.goomba.warnTime) { e.state = "charge"; e.t = 0; e.dirLock.copy(toM); bang.visible = false; }
    } else if (e.state === "charge") {
      e.fwd.copy(e.dirLock);
      e.pos.addScaledVector(e.dirLock, TUNE.goomba.chargeSpeed * dt); snap(e.pos, 0);
      body.position.y = Math.abs(Math.sin(e.t * 22)) * 0.18;
      if (e.t > TUNE.goomba.chargeTime) { e.state = "recover"; e.t = 0; }
    } else if (e.state === "recover") {
      body.position.y = 0; body.rotation.z = Math.sin(e.t * 14) * 0.18;
      if (e.t > TUNE.goomba.recoverTime) { body.rotation.z = 0; e.state = dist < TUNE.goomba.sightRange ? "alert" : "idle"; e.t = 0; }
    }
    const upN = e.pos.clone().normalize();
    goomba.g.position.copy(e.pos); faceObj(goomba.g, upN, GameShared.projectTangent(e.fwd, upN));
    if (e.dead) { if (e.fly) knockAway(goomba.g, e, 0); return; }
    // contact: stomp from above defeats it, anything else hurts
    const hm = ctx.heightOf(P);
    if (dist < 1.25 && hm < 1.4) {
      if (P.vel.dot(upN) < -1 && hm > 0.5) { defeat(e, goomba, P, upN); P.vel.addScaledVector(upN, 9 - P.vel.dot(upN)); P.airJumps = 1; }
      else if (e.state === "charge" || e.state === "alert") ctx.hurt(mp.clone().sub(e.pos));
    }
  }
  // A punched opponent flies off along the blow in a low arc, tumbling, lands in a puff of dust
  // and shrinks away (issue #90). The flight starts fast, so the knockout's slow motion sees it go.
  const KNOCK_TIME = 0.95, KNOCK_END = KNOCK_TIME + 0.3, KNOCK_DIST = 7.5, KNOCK_ARC = 1.6, KNOCK_MID = 0.7;
  const _knockAxis = new V3(), _knockUp = new V3(), _knockFwd = new V3();
  function knockAway(g, e, lift) {
    const k = Math.min(1, e.t / KNOCK_TIME), go = 1 - (1 - k) * (1 - k);
    const up = _knockUp.copy(e.pos).normalize();
    _knockAxis.crossVectors(up, e.fly).normalize();
    const at = e.pos.clone().applyAxisAngle(_knockAxis, KNOCK_DIST * go / R);      // along the ground, not off it
    up.copy(at).normalize();
    faceObj(g, up, _knockFwd.copy(GameShared.projectTangent(e.fwd, up)));
    g.rotateOnWorldAxis(_knockAxis.crossVectors(up, e.fly).normalize(), go * Math.PI * 3);
    // the body turns about its middle, not about its feet
    const mid = _knockFwd.set(0, KNOCK_MID, 0).applyQuaternion(g.quaternion);
    g.position.copy(at).addScaledVector(up, lift * (1 - k) + KNOCK_ARC * 4 * k * (1 - k) + KNOCK_MID).sub(mid);
    g.scale.setScalar(1 - THREE.MathUtils.smoothstep(e.t, KNOCK_TIME, KNOCK_END));
    if (k >= 1 && !e.landed) {
      e.landed = true;
      const w = at.clone().add(center);
      Dust.land(w, up, surfaceAt(w), 9, 1.2);
    }
  }
  // The straw post leans away from each blow on a damped spring and, after the kick that closes
  // a full combo, spins two turns and settles facing the path again.
  const _dq = new THREE.Quaternion(), _dq2 = new THREE.Quaternion(), _dA = new V3(), _dY = new V3(0, 1, 0);
  function updateDummy(dt) {
    const d = S.dummy; if (!dummy || !d) return;
    const w = 11, damp = Math.exp(-2 * 0.22 * w * dt);
    d.tiltV.addScaledVector(d.tilt, -w * w * dt).multiplyScalar(damp);
    d.tilt.addScaledVector(d.tiltV, dt);
    d.spinV = (d.spinV + (d.spinTo - d.spin) * 25 * dt) * Math.exp(-8 * dt);        // a stiff, well-damped spring
    d.spin += d.spinV * dt;
    if (Math.abs(d.spinTo - d.spin) < 1e-3 && Math.abs(d.spinV) < 1e-2) { d.spin = d.spinTo = d.spinTo % (Math.PI * 2); d.spinV = 0; }
    const ang = d.tilt.length();
    if (ang > 1e-5) _dq.setFromAxisAngle(_dA.crossVectors(_dY, d.tilt).divideScalar(ang), ang); else _dq.identity();
    dummy.quaternion.copy(dummyBase).multiply(_dq).multiply(_dq2.setFromAxisAngle(_dY, d.spin));
  }
  function defeat(e, mesh, P, up, punchDir) {
    e.dead = true; e.t = 0; e.state = "dead";
    if (punchDir) { e.fly = GameShared.projectTangent(punchDir, up).normalize(); e.landed = false; }
    if (!env.cue("pop")) env.Audio.collect();
    const hit = e.pos.clone().add(center).addScaledVector(up, 0.8);
    if (punchDir) Dust.impact(hit, up, punchDir, 1);
    else env.Particles.spawn(hit, 0xffd76a, 18, 3.5);
    if (mesh.bang) mesh.bang.visible = false;
  }

  function updateKoopa(dt, P, ctx) {
    const e = S.koopa; if (!e) return;
    if (e.dead && e.fly) {
      koopa.shadow.visible = false;
      if (e.t > KNOCK_END) { koopa.g.visible = false; return; }
      e.t += dt;
      knockAway(koopa.g, e, e.h);
      return;
    }
    if (e.dead) { if (e.t < 0.9) { e.t += dt; koopa.g.position.addScaledVector(e.pos.clone().normalize(), -dt * 2); koopa.g.scale.setScalar(Math.max(0.05, 1 - e.t)); } else koopa.g.visible = false; koopa.shadow.visible = false; return; }
    e.t += dt;
    const up = e.pos.clone().normalize();
    const mp = P.pos.clone().sub(center);
    const mUp = mp.clone().normalize();
    const flat = mp.clone().sub(e.pos); const dist = flat.length();
    const fl = GameShared.projectTangent(flat, up);
    const sh = koopa.shadow;
    let flap = 6;
    if (e.state === "idle") {            // hover in a slow circle
      const a = ctx.t * 0.7;
      const off = GameShared.projectTangent(new V3(Math.cos(a), 0.3, Math.sin(a)), up).multiplyScalar(3.5);
      const tgt = e.anchor.clone().add(off); snap(tgt, 0);
      e.pos.lerp(tgt, Math.min(1, dt * 1.5)); snap(e.pos, 0);
      e.h += (6.5 - e.h) * Math.min(1, dt * 3);
      e.fwd.copy(GameShared.projectTangent(off.clone().applyAxisAngle(up, 1.4), up));
      sh.material.opacity += (0.12 - sh.material.opacity) * Math.min(1, dt * 3);
      if (dist < 17 && ctx.heightOf(P) < 8) { e.state = "track"; e.t = 0; }
    } else if (e.state === "track") {     // follow Mario overhead; the shadow marks the ground below
      e.pos.addScaledVector(fl, Math.min(dist, 6 * dt)); snap(e.pos, 0);
      e.fwd.copy(fl);
      sh.material.opacity += (0.35 - sh.material.opacity) * Math.min(1, dt * 6);
      if (e.t > TUNE.koopa.trackTime) { e.state = "lock"; e.t = 0; }
      if (dist > 26) { e.state = "idle"; e.t = 0; }
    } else if (e.state === "lock") {      // shadow stops and flashes: the warning
      sh.material.opacity = 0.45 + 0.25 * Math.sin(e.t * 30);
      flap = 14;
      if (e.t > TUNE.koopa.telegraphTime) { e.state = "dive"; e.t = 0; }
    } else if (e.state === "dive") {
      e.h = Math.max(0.2, 6.5 * (1 - e.t / TUNE.koopa.diveTime));
      flap = 2;
      if (e.t >= TUNE.koopa.diveTime) {
        e.state = "grounded"; e.t = 0; e.h = 0.2;
        env.Particles.spawn(e.pos.clone().add(center).addScaledVector(up, 0.3), 0xffffff, 10, 2.5);
        if (dist < 1.9 && ctx.heightOf(P) < 1.6) ctx.hurt(mp.clone().sub(e.pos));
        env.Audio.land();
      }
    } else if (e.state === "grounded") {  // dazed on the ground: the safe moment to punch it
      sh.material.opacity *= 0.9; flap = 0;
      if (e.t > TUNE.koopa.dazedTime) { e.state = "rise"; e.t = 0; }
    } else if (e.state === "rise") {
      e.h = Math.min(6.5, e.h + dt * 7);
      if (e.h >= 6.5) { e.state = "idle"; e.t = 0; }
    }
    const upN = e.pos.clone().normalize();
    koopa.g.position.copy(e.pos).addScaledVector(upN, e.h);
    faceObj(koopa.g, upN, GameShared.projectTangent(e.fwd, upN));
    for (const w of koopa.wings) w.w.rotation.z = w.sx * Math.sin(ctx.t * flap) * 0.7;
    koopa.body.rotation.z = e.state === "grounded" ? Math.sin(e.t * 12) * 0.12 : 0;
    if (koopa.dazed) koopa.dazed.visible = e.state === "grounded";      // stars over its head: punch it now
    // ground shadow, lying flat on the surface
    sh.position.copy(e.pos).addScaledVector(upN, 0.12);
    faceObj(sh, upN, GameShared.projectTangent(e.fwd, upN));
    sh.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new V3(1, 0, 0), -Math.PI / 2));
    // diving body hurts on the way down
    if (e.state === "dive") {
      const body = koopa.g.position.clone();
      if (body.distanceTo(mp) < 1.3) ctx.hurt(mp.clone().sub(e.pos));
    }
    // touch while hovering low
    if (e.state !== "dive" && e.h < 2 && e.state !== "grounded" && koopa.g.position.distanceTo(mp) < 1.2) ctx.hurt(mp.clone().sub(e.pos));
  }

  // Aim assist: if something punchable is close and roughly in front, turn the punch toward it.
  function aim(P, dir, up) {
    const mp = P.pos.clone().sub(center);
    let best = null, bestD = 4.6;
    const consider = (local, ok) => {
      if (!ok) return;
      const d = local.distanceTo(mp);
      if (d >= bestD) return;
      const to = GameShared.projectTangent(local.clone().sub(mp), up);
      if (to.dot(dir) < -0.2) return;
      best = to; bestD = d;
    };
    if (S.goomba && !S.goomba.dead && goomba) consider(S.goomba.pos, true);
    if (S.koopa && !S.koopa.dead && koopa) consider(S.koopa.pos, S.koopa.h < 2.2);
    if (lever && S.blades.state === "spin" && !S.rescued) consider(lever.g.position, true);
    if (!crateSolid.gone && crateMesh) consider(crateMesh.position, true);
    if (dummy) consider(dummy.position, true);
    return best || dir;
  }

  // ---- punch: called once per punch at the impact moment ----
  function punchHit(P, fwd, up) {
    const origin = P.pos.clone().addScaledVector(up, 0.9).addScaledVector(fwd, 1.2);
    let hit = 0;
    const loc = origin.clone().sub(center);
    // crate
    if (!crateSolid.gone && crateMesh) {
      const cw = crateMesh.getWorldPosition(new V3());
      if (cw.distanceTo(origin) < 2.4) {
        crateSolid.gone = true; crateMesh.visible = false; hit++;
        Dust.impact(cw, up, fwd, 1.3, 0xe7d4b7);
        if (!env.cue("pop")) env.Audio.bossHit();
        GameFx.debris(cw, 0xc08a4c, 14, 5.5, 1.1);                                     // splinters and boards fall and bounce
        env.toast("קראק!", 900);
      }
    }
    // the straw post: each blow of the combo lands; the kick that closes a full chain is a knockout
    if (dummy) {
      const dUp = dummy.position.clone().normalize();
      const dw = dummy.getWorldPosition(new V3()).addScaledVector(dUp, 1.1);
      if (dw.distanceTo(origin) < 2.3) {
        const d = S.dummy, st = P.punchStyle, late = S.t - d.last > 1.2;
        d.chain = st === "normal" ? 1 : st === "hook" && d.chain === 1 && !late ? 2 : st === "kick" && d.chain === 2 && !late ? 3 : 0;
        d.last = S.t; d.hits++;
        const final = d.chain === 3;
        // lean away from the blow, in the post's own frame
        const inv = dummy.parent.getWorldQuaternion(new THREE.Quaternion()).multiply(dummyBase).invert();
        const lf = GameShared.projectTangent(fwd, dUp).applyQuaternion(inv); lf.y = 0;
        if (lf.lengthSq() > 1e-6) d.tiltV.addScaledVector(lf.normalize(), st === "kick" ? 6 : st === "power" || st === "uppercut" ? 6 : st === "hook" ? 4.2 : 3.6);
        if (final) { d.spinTo = d.spin + Math.PI * 4; d.finals++; d.chain = 0; env.Audio.bossHit(); }
        Dust.impact(dw, dUp, fwd, final ? 1 : 0.7, 0xe8d39a);
        GameFx.debris(dw, 0xd9b65c, final ? 10 : 4, final ? 4.5 : 3, 0.5);   // straw flies off
        env.strike(dw, final);
        hit++;
      }
    }
    // enemies
    if (S.goomba && !S.goomba.dead && goomba) {
      const gw = goomba.g.getWorldPosition(new V3());
      if (gw.distanceTo(origin) < 2.8) { defeat(S.goomba, goomba, P, gw.clone().sub(center).normalize(), fwd); hit++; env.Audio.bossHit(); env.strike(gw, true); }
    }
    if (S.koopa && !S.koopa.dead && koopa && S.koopa.h < 2.2) {
      const kw = koopa.g.getWorldPosition(new V3());
      if (kw.distanceTo(origin) < 2.8) {
        const e = S.koopa; e.dead = true; e.t = 0; hit++; if (!env.cue("pop")) env.Audio.bossHit();
        e.fly = GameShared.projectTangent(fwd, e.pos.clone().normalize()).normalize(); e.landed = false;
        Dust.impact(kw.addScaledVector(up, 0.5), up, fwd, 1);
        env.strike(kw, true);
      }
    }
    // brake lever
    if (lever && S.blades.state !== "held" && !S.rescued) {
      const kw = lever.knob.getWorldPosition(new V3());
      if (kw.distanceTo(origin) < 2.6 && S.blades.state === "spin") {
        S.blades.state = "braking"; brake.engaged = true; hit++;
        env.Audio.effect("lever", { pos: kw });
        takeBrake(P);
        Dust.impact(kw, up, fwd, 0.75);
      }
    }
    return hit;
  }

  // ---- windmill ----
  function advanceMill(dt) {
    const b = S.blades;
    b.angle += b.w * dt;
    for (const bl of blades) bl.g.rotation.z = -(b.angle + bl.index * Math.PI / 2);
  }

  // His blow at the brake is a pull (issue #172): he steps up to it, both hands go to the bar and throw the
  // lever over with it. Only when he is near and looks at it.
  const GRIP = 0.34, PULL = 0.72, brakeAt = [new V3(), new V3()], brakeMid = new V3();
  function brakeWay(P, out) { out.copy(lever.g.position).add(center).sub(P.pos); return out.addScaledVector(P.up, -out.dot(P.up)); }
  function takeBrake(P) {
    const to = brakeWay(P, tmpV), far = to.length();
    S.pull = far < 1.8 && to.dot(P.face) > 0.4 * far && P.grounded ? { t: 0 } : null;
  }
  function pullBrake(dt, P) {
    const Q = S.pull; if (!Q) return;
    const to = brakeWay(P, tmpV), far = to.length();
    if ((Q.t += dt) > PULL || far > 1.9 || !P.grounded || S.locked) { S.pull = null; return; }
    to.multiplyScalar(1 / far); P.face.lerp(to, Math.min(1, dt * 12)).normalize();
    if (far > 0.8) P.vel.addScaledVector(to, Math.min(1, dt * 14) * (4.5 - P.vel.dot(to)));
    // the end of the bar that points at him, or both sides of the lever when he stands beside it
    const side = to.dot(lever.g.localToWorld(brakeMid.set(0, 0, 1)).sub(center).sub(lever.g.position)), end = Math.abs(side) > 0.6;
    lever.stick.updateWorldMatrix(true, false);
    [0.36, 0.45].forEach((z, i) => lever.stick.localToWorld(brakeAt[i].set(0, GRIP, end ? -Math.sign(side) * z : i ? 0.3 : -0.3)));
    P.hold = { at: brakeAt, lean: end ? 0.1 : 0.2, center: lever.stick.localToWorld(brakeMid.set(0, GRIP, end ? -Math.sign(side) * 0.4 : 0)), w: smooth(0.06, 0.2, Q.t) * (1 - smooth(PULL - 0.16, PULL, Q.t)) };
  }

  function updateMill(dt, P, ctx) {
    const b = S.blades;
    pullBrake(dt, P);
    if (b.state === "spin") { b.w += (TUNE.mill.bladeSpeed - b.w) * Math.min(1, dt * 1.2); }
    else if (b.state === "braking") {
      b.w *= Math.exp(-dt * 5);
      if (b.w < 0.01) {
        b.w = 0; b.state = "stopped"; b.heldT = 0;
        const d = Math.abs(angDiff(b.angle, Math.PI)) * 180 / Math.PI;       // ladder blade vs pointing straight down
        S.ladderOff = d;
        if (d <= TUNE.mill.stopWindowDeg) {
          S.climbReady = true; Crew.event("open");
          ladderRungMaterial.emissiveIntensity = 1.4;
          ctx.hint("הלהב עם הסולם נעצר. התקרבו לקצה הזוהר שלו.", 6000);
          const look = worldPos(mill.hubS, 0, Math.max(2, mill.hubH - 4.5));
          if (!ctx.scene("ladder", {
            score: "solve", heading: "תחנת הרוח", text: "הסולם במקום",
            duration: 1.25, frame: () => ({ pos: worldPos(mill.hubS - 13, -6, 7), look })
          })) ctx.Audio.gate();
        } else {
          ctx.cue("wrong"); Crew.event("wrong");
          ctx.toast("זה הלהב הלא נכון!", 1600);
          ctx.hint("רק הלהב עם הסולם הזוהר מגיע ללואיג׳י.\nהבלם ישתחרר ותוכלו לנסות שוב עם הידית.", 5000);
        }
      }
    } else if (b.state === "stopped" && !S.climbReady) {
      b.heldT += dt;
      if (b.heldT > TUNE.mill.brakeSlip) { b.state = "spin"; brake.engaged = false; b.w = 0.1; ctx.Audio.tone(300, 0.3, "sawtooth", 0.08, 160); }
    }
    advanceMill(dt);
    ctx.Audio.moveLoop("mill", Math.abs(b.w) / Math.max(0.1, TUNE.mill.bladeSpeed), worldPos(mill.hubS - 3, 0, 6));
    // lever pose follows the shared brake state
    const target = brake.engaged ? 0.75 : -0.5;
    lever.angle += (target - lever.angle) * Math.min(1, dt * (S.pull ? S.pull.t < 0.16 ? 1 : 7 : 10));
    lever.stick.rotation.z = lever.angle;

    // climb trigger: walk to the lower end of the ladder blade
    if (S.climbReady && !S.locked && !S.rescued) {
      const th = b.angle;
      const tipL = mill.bladeLen * Math.sin(th);
      const base = worldPos(mill.hubS - 0.6, tipL, 0);
      if (P.pos.distanceTo(base) < 3.4 && ctx.heightOf(P) < 3) {
        S.locked = true;
        ladderRungMaterial.emissiveIntensity = 0.55;
        const blade = blades[0].g;
        blade.updateWorldMatrix(true, false);
        const from = P.pos.clone(), mount = new V3(0, rungY(0) + 0.015, 0.60).applyMatrix4(blade.matrixWorld);
        S.climb = {
          t: 0, blade, from, mount, fromUp: P.up.clone(), fromFace: P.face.clone(),
          up: new V3(0, -1, 0).transformDirection(blade.matrixWorld),
          forward: new V3(0, 0, -1).transformDirection(blade.matrixWorld),
          progress: 0, weight: 0
        };
        ctx.hint("", 1);
      }
    }
  }

  // Mario lands near the open (blade) end of the balcony, Luigi stands deeper in; seen from
  // the +l end both stay visible side by side instead of one hiding the other.
  function balconyLanding() { return { s: bal.s0 + 0.9, l: bal.l0 + 1.4 }; }
  const climbStart = new V3();
  function scripted(dt, P, hooks) {
    const c = S.climb;
    if (!c) { S.locked = false; return null; }
    c.t += dt;
    const mount = smooth(0, MOUNT_TIME, c.t);
    const elapsed = clamp(c.t - MOUNT_TIME, 0, CLIMB_STEPS * RUNG_TIME);
    c.progress = elapsed / RUNG_TIME;
    const hop = clamp((c.t - CLIMB_TIME) / HOP_TIME, 0, 1);
    c.weight = smooth(0.18, MOUNT_TIME, c.t) * (1 - smooth(0, 0.24, hop));
    const sway = 0.023 * Math.sin(c.progress * Math.PI);
    const lift = 0.016 * (1 - Math.cos(c.progress * Math.PI * 2));
    climbStart.copy(c.mount).addScaledVector(c.up, c.progress * RUNG_SPACING + lift);
    climbStart.addScaledVector(tmpV.set(1, 0, 0).transformDirection(c.blade.matrixWorld), sway);

    if (hop > 0) {
      const land = balconyLanding(), landing = worldPos(land.s, land.l, bal.top);
      // Rise past the last rung before moving across the blade and onto the balcony.
      const across = smooth(0.15, 0.95, hop);
      const rise = smooth(0, 0.64, hop);
      P.pos.lerpVectors(climbStart, landing, across);
      const up = tmpV.copy(P.pos).sub(center).normalize();
      const riseHeight = landing.distanceTo(center) - climbStart.distanceTo(center);
      P.pos.addScaledVector(up, riseHeight * (rise - across) + 0.95 * Math.sin(Math.PI * hop));
      P.up.copy(c.up).lerp(up, smooth(0, 0.65, hop)).normalize();
      const landingHeading = tmpV.subVectors(landing, climbStart);
      landingHeading.addScaledVector(P.up, -landingHeading.dot(P.up)).normalize();
      P.face.copy(c.forward).lerp(landingHeading, smooth(0, 0.65, hop)).normalize();
    } else {
      // A short upward arc mounts the tilted blade from wherever the player approached it.
      P.pos.lerpVectors(c.from, climbStart, mount).addScaledVector(c.fromUp, 0.35 * Math.sin(Math.PI * mount));
      P.up.copy(c.fromUp).lerp(c.up, mount).normalize();
      P.face.copy(c.fromFace).lerp(c.forward, mount).normalize();
    }
    P.vel.set(0, 0, 0);
    P.grounded = hop === 0 || hop === 1;
    P.airJumps = 1;
    P.climbing = hop === 0 || c.weight > 0;
    if (hop === 1) {
      S.locked = false; S.climb = null;
      startRescue(P, hooks);
      return null;
    }
    return c.weight > 0 ? c : null;
  }

  // Hold on an actual rung until the next reach. Only one limb swings at a time.
  function climbContact(climb, side, hand, out) {
    const phase = (climb.progress + (side > 0 ? 0 : 1) + (hand ? 0.25 : 0.75)) / 2;
    const step = Math.floor(phase);
    const move = smooth(0.75, 1, phase - step);
    const rung = 2 * (step + move) + (hand ? 3 : 1) - (side > 0 ? 0 : 1);
    const lift = 4 * move * (1 - move);
    const x = side * ((hand ? 0.255 : 0.215) + 0.035 * lift);
    const y = rungY(rung) - (hand ? 0.034 : 0.15 + 0.045 * lift);
    const z = RUNG_DEPTH + (hand ? 0.135 : 0.145) + (hand ? 0.045 : 0.065) * lift;
    out.set(x, y, z).applyMatrix4(climb.blade.matrixWorld);
    return lift;
  }

  function startRescue(P, hooks) {
    if (S.rescued) return;
    S.rescued = true; S.rescueT = 0; S.rescueCount = (S.rescueCount || 0) + 1;
    split("rescue");
    hooks.toast("לואיג׳י!", 2400);
    hooks.hint("מצאתם את לואיג׳י! למטה התגלגלה עגלה ועליה האותיות DK.", 7000);
    if (!hooks.scene("brother-found", {
      score: "reunion", heading: "מעל תחנת הרוח", text: "העששית הובילה אתכם לכאן",
      duration: 1.55, frame: () => cameraShot(P)
    })) env.Audio.victory();
    else Characters.cheer();
    env.Particles.spawn(luigi.g.getWorldPosition(new V3()).add(new V3(0, 2, 0)), 0xffe08a, 40, 5);
  }

  // balcony landing also counts (double jump from the ladder top, or any route that gets there)
  function checkBalcony(P, ctx) {
    if (S.rescued || S.locked) return;
    const u = tmpV.copy(P.pos).sub(center).normalize();
    const c = coordsOf(u), h = ctx.heightOf(P);
    if (h > bal.top - 0.6 && h < bal.top + 3 && c.s > bal.s0 - 0.5 && c.s < bal.s1 + 0.5 && c.l > bal.l0 - 0.5 && c.l < bal.l1 + 0.5) startRescue(P, ctx);
  }

  function updateRescue(dt, P, ctx) {
    if (!S.rescued) return;
    S.rescueT += dt;
    const t = S.rescueT;
    // the brothers' two lines over the reunion (issue #148): bubbles that do not stop the play
    const at = k => t >= k && t - dt < k;
    if (at(0.5) && ctx.say) ctx.say("brother", "ידעתי שתראה את העששית בלילה!", luigi.g);
    if (at(5.0) && ctx.say) ctx.say("hero", "אמרתי לך שאמצא אותך. קטן עליי!", ctx.hero);
    // Luigi turns to face Mario, waves, runs to him and they clap hands (js/mates.js); then he joins him at the cart
    const lw = luigi.g.getWorldPosition(new V3());
    const up = lw.clone().sub(center).normalize();
    const B = LAYOUT.balcony, me = S.luigiAt || (S.luigiAt = { s: LUIGI_SPOT.s, l: LUIGI_SPOT.l });
    const run = t < 6 && S.hopT === undefined ? Mates.greet("luigi", luigi.g, me, coordsOf(tmpV.copy(P.pos).sub(center).normalize()), S.luigiMet || (S.luigiMet = {}), dt, { box: [B.s0 + 0.5, B.s1 - 0.5, B.l0 + 0.5, B.l1 - 0.5] }) : null;
    if (S.hopT === undefined && t >= 3.2 && !run) S.hopT = t;
    if (run && (run.on || Mates.meeting)) {
      put(luigi.g, me.s, me.l, bal.top);
      const at = luigi.g.position.clone(), aup = at.clone().normalize();
      faceObj(luigi.g, aup, GameShared.projectTangent(localPos(run.fs, run.fl, bal.top).sub(at), aup));
      luigi.armR.rotation.z = 0.3;
    } else if (S.hopT === undefined) {
      const toM = GameShared.projectTangent(P.pos.clone().sub(lw), up);
      faceObj(luigi.g, up, toM);
      luigi.armR.rotation.z = Math.PI * 0.8 + Math.sin(t * 9) * 0.3;
      luigi.g.position.y += 0;
    } else if (t < S.hopT + 2.2) {
      const k = smooth(0, 1, (t - S.hopT) / 2.2);
      const from = localPos(me.s, me.l, bal.top), to = localPos(LAYOUT.cart.s - 2, LAYOUT.cart.l + 3, 0);
      const mid = from.clone().lerp(to, k);
      const arc = Math.sin(k * Math.PI) * 6;
      luigi.g.position.copy(mid).addScaledVector(mid.clone().normalize(), arc);
      luigi.armR.rotation.z = 0.3;
    }
    if (t > 1.5 && !cart.visible) { cart.visible = true; }
    if (cart.visible) {
      const k = smooth(0, 1, (t - 1.5) / 3.0);
      put(cart, LAYOUT.cart.s + 25 * (1 - k), LAYOUT.cart.l, 0);
    }
    if (t > 5.4 && planet.gate && !planet.gate.holder.visible) {
      ctx.revealGate();
      ctx.toast("לואיג׳י מצטרף למסע!", 2600);
      ctx.hint("עקבו אחרי האור של עגלת DK עד לשער.", 6000);
    }
  }

  // ---- lantern: one long flash, then two short ones ----
  function updateLantern(t) {      // t: the level's own lamp clock (S.lampT), which also runs in the talks
    const ph = (t % 6);
    // once he has seen Mario (the mill talk) Luigi stops signalling and holds the lantern low
    const on = !S.lampSteady && (ph < 1.0 || (ph > 1.5 && ph < 1.8) || (ph > 2.2 && ph < 2.5));
    const lit = S.rescued || S.lampSteady ? 0.25 : (on ? 1 : 0);
    const night = (GameShared.sky && GameShared.sky.night) || 0;   // the signal is at its best in the dark
    const ease = (m, goal, k) => { m.opacity += (goal - m.opacity) * k; };
    // a flame: never quite still (two slow waves and a quick one)
    const flicker = 0.9 + 0.06 * Math.sin(t * 7.3) + 0.04 * Math.sin(t * 13.1 + 1.7) + 0.03 * Math.sin(t * 23.7);
    // between the flashes the flame still burns low, so the lamp never goes black
    const glow = Math.max(lit, S.rescued ? 0 : 0.18) * flicker;
    const held = S.lampSteady && !S.rescued;
    ease(lanternGlow.material, Math.min(1, glow * (0.8 + 0.2 * night)), 0.5);
    const halo = lanternHalo.userData.size * (held ? 0.7 : 0.8 + 0.4 * night) * (0.96 + 0.04 * flicker);
    lanternHalo.scale.set(halo, halo, 1);
    ease(lanternHalo.material, Math.min(1, glow * (0.35 + 0.5 * night) * (held ? 1.4 : 1)), 0.5);
    ease(lanternGlint.material, S.rescued ? 0 : Math.min(1, glow * night * 1.1), 0.5);
    const far = smooth(45, 100, S.heroDist || 0);                  // only seen from far away
    ease(skyGlow.material, S.rescued ? 0 : lit * night * far * 0.7, 0.5);
    if (lampLight) lampLight.intensity = (S.rescued && S.rescueT > 3 ? 0 : glow) * (0.6 + 2.4 * night);
    if (lampPool) ease(lampPool.material, S.rescued && S.rescueT > 3 ? 0 : glow * (0.25 + 0.45 * night), 0.5);
    luigi.bulb.material.opacity = 0.35 + lit * 0.65;
  }


  // A flag on the bridge shows its passage's gust: it points where the gust blows and hangs limp in
  // the calm. The other flags show the meadow wind.
  const _fw = new V3();
  function updateFlags(t) {
    for (const f of flags) {
      const fr = frameAt(f.g.position.clone().normalize());
      const pass = f.g.userData.pass;
      let dirW = wind.direction, str = wind.strength;
      if (pass !== undefined) {
        gustVec(pass, fr.u, _fw);
        const push = _fw.length();
        str = 2.2 * push / Math.max(0.1, TUNE.wind[PASS[pass].key + "Push"]);   // a full gust: taut
        if (push > 0.05) dirW = _fw.multiplyScalar(1 / push); else dirW = null;     // calm: keep its heading
      }
      if (dirW) {
        // wind direction in the flag's local XZ plane (+X right, +Z back)
        const lx = dirW.dot(fr.r), lz = dirW.dot(fr.f.clone().negate());
        f.hub.rotation.y = Math.atan2(-lz, lx);
      }
      const droop = (1 - clamp(str / 1.4, 0, 1)) * 1.05;
      f.cloth.rotation.z = -droop;
      const a = f.cloth.geometry.attributes.position, base = f.base;
      for (let i = 0; i < a.count; i++) {
        const x = base[i * 3];
        a.setZ(i, Math.sin(t * (3 + str * 4) - x * 3) * 0.14 * (x / 2.0) * (0.4 + str));
      }
      a.needsUpdate = true;
    }
  }

  // ---- the story talks (issue #156): Mario thinks aloud at the landing, Luigi calls from the mill ----
  // The journey starts at night (TUNE.day.startAngle), so from the landing the lantern is
  // the brightest thing on the horizon. At the landing Mario asks where his brother is, guesses
  // (Luigi is afraid of the dark, so he lights the lantern), sees the signal (long, short, short,
  // the brothers' sign from the Home Star) and guesses why it is up on the windmill. Near the
  // lever Luigi answers him: he climbed the ladder blade to look for Mario from up high, the wind
  // turned the blades and took the ladder up with them. That is the lever puzzle, in their words.
  // Each talk plays once per run, through ctx.talk (index.html, talkScene), with gestures.
  function updateTalks(P, ctx, s, l) {
    if (!ctx.talk || S.rescued || S.climb || (window.__dbg && window.__dbg.noLevelTalks)) return;   // the mechanics checks skip the story
    if (!S.talks.landing && S.t > 0.5 && ctx.grounded && s > -20 && s < 12) { S.talks.landing = true; landingTalk(ctx); }
    else if (!S.talks.mill && ctx.grounded && s > 123 && s < 129 && Math.abs(l) < 14) { S.talks.mill = true; millTalk(ctx); }
  }
  // lines: { who: "hero" | "brother", text, hero: gesture, luigi: gesture, shot: name }
  function talk(ctx, id, o) {
    let cur = null, last = {};
    const layer = (now, before, k) => (before && before !== now ? [[before, 1 - k]] : []).concat(now ? [[now, before === now ? 1 : k]] : []).filter(([, w]) => w > 0.001);
    const clear = () => Characters.gesture(luigi.g, []);
    const played = ctx.talk(id, {
      heading: o.heading, text: o.text, color: "blue",
      start: o.start,
      lines: o.lines.map(L => ({ who: L.who, text: L.text, mood: L.mood, obj: () => L.who === "hero" ? ctx.hero : luigi.g })),
      act(i, t, dt) {
        const L = o.lines[i], k = smooth(0, 0.35, t);
        if (L !== cur) { last = cur || {}; cur = L; }
        Characters.gesture(luigi.g, layer(L.luigi, last.luigi, k));
        ctx.heroGesture(layer(L.hero, last.hero, k).map(([name, w]) => ({ name, k: w })));
        S.lampT += dt; updateLantern(S.lampT);           // the signal goes on blinking while they talk
        if (o.act) o.act(i, t, dt);
      },
      finish() { clear(); },
      frame: (i, t) => o.frame(o.lines[Math.max(0, i)], t)
    });
    if (!played) clear();
    return played;
  }
  const lampPos = () => luigi.lantern.getWorldPosition(new V3());
  const heroHead = P => P.pos.clone().addScaledVector(P.up, 1.3);
  // the hero's face, from the side he looks to (toward: a world point he faces)
  function faceShot(P, toward, back, height, side) {
    const head = heroHead(P), dir = GameShared.projectTangent(toward.clone().sub(head), P.up).normalize();
    const across = new V3().crossVectors(P.up, dir);
    return { pos: head.clone().addScaledVector(dir, back).addScaledVector(P.up, height).addScaledVector(across, side), look: head };
  }
  // over the hero's shoulder toward a far point (the lantern), aimed a little above it
  function overShoulder(P, at, back, height, side, aimUp) {
    const head = heroHead(P), dir = GameShared.projectTangent(at.clone().sub(head), P.up).normalize();
    const across = new V3().crossVectors(P.up, dir);
    const pos = head.clone().addScaledVector(dir, -back).addScaledVector(P.up, height).addScaledVector(across, side);
    const look = at.clone().addScaledVector(at.clone().sub(center).normalize(), aimUp || 0);
    return { pos, look };
  }
  function faceHeroToward(P, at) {
    const f = GameShared.projectTangent(at.clone().sub(P.pos), P.up);
    if (f.lengthSq() > 1e-4) P.face.copy(f.normalize());
  }

  function landingTalk(ctx) {
    const P = ctx.P;
    return talk(ctx, "landing-talk", {
      heading: "גני הרוח", text: "איפה לואיג׳י?",
      start() { faceHeroToward(P, lampPos()); },
      lines: [
        { who: "hero", hero: "worry", shot: "face", text: "לואיג׳י? איפה אתה? היית ממש לידי!" },
        { who: "hero", hero: "shade", shot: "around", text: "הוא מפחד מהחושך... בטח הדליק את העששית!" },
        { who: "hero", hero: "point", mood: "joy", shot: "lamp", text: "הנה האור! ארוך, קצר, קצר... זה הסימן שלנו!" },
        { who: "hero", hero: "think", shot: "mill", text: "הוא על תחנת הרוח! אולי הוא טיפס לחפש אותי ונתקע שם?" },
        { who: "hero", hero: "fist", shot: "face", text: "אני בא, אחי!" }
      ],
      frame(L, t) {
        const lamp = lampPos();
        if (L.shot === "face") return faceShot(P, lamp, 3.4, 0.35, 1.1);
        if (L.shot === "around") return faceShot(P, lamp, 3.0 + 0.6 * smooth(0, 4, t), 0.6, -1.6);
        if (L.shot === "lamp") return overShoulder(P, lamp, 3.2, 1.1, 0.9, 3);
        return overShoulder(P, lamp, 4.5, 2.0, -1.2, 8);           // the mill: the tower, the blades and the lantern
      }
    });
  }

  function millTalk(ctx) {
    const P = ctx.P;
    const toHero = () => {                                // Luigi turns to the hero while they talk
      const lw = luigi.g.getWorldPosition(new V3()), up = lw.clone().sub(center).normalize();
      faceObj(luigi.g, up, GameShared.projectTangent(P.pos.clone().sub(lw), up));
    };
    return talk(ctx, "mill-talk", {
      heading: "תחנת הרוח", text: "לואיג׳י למעלה",
      start() { faceHeroToward(P, lampPos()); toHero(); S.lampSteady = true; },
      lines: [
        { who: "brother", luigi: "wave", shot: "luigi", text: "מריו! אני פה למעלה! ראית את העששית?" },
        { who: "hero", hero: "wave", shot: "hero", text: "ראיתי אותה ברגע שנחתתי! איך נתקעת שם?" },
        { who: "brother", luigi: "talk", shot: "luigi", text: "טיפסתי בסולם שעל הלהב כדי לחפש אותך." },
        { who: "brother", luigi: "show", shot: "luigi", text: "ואז הרוח סובבה את הלהב, והסולם עלה איתו." },
        { who: "hero", hero: "think", shot: "hero", text: "אז הסולם בסדר. הלהבים פשוט לא עוצרים..." },
        { who: "hero", hero: "fist", shot: "hero", text: "אני אעצור אותם בדיוק כשהסולם למטה!" },
        { who: "brother", luigi: "point", shot: "luigi", text: "שם, הידית האדומה! היא עוצרת את הלהבים." }
      ],
      act() { toHero(); },
      frame(L) {
        const lamp = lampPos();
        if (L.shot === "hero") return faceShot(P, lamp, 3.4, 0.6, 1.3);
        // Luigi, from the open end of the balcony (as the rescue shot), clear of the tower and the blades
        const head = luigi.g.getWorldPosition(new V3()).addScaledVector(dirAt(LUIGI_SPOT.s, LUIGI_SPOT.l), 1.6);
        return { pos: worldPos(LUIGI_SPOT.s - 3.5, bal.l1 + 5.5, bal.top + 2.6), look: head };
      }
    });
  }

  // ---- hints: shown once, when Mario first gets near ----
  function updateHints(P, ctx, s, l) {
    const once = (k, cond, text, ms) => { if (!S.hints[k] && cond) { S.hints[k] = true; ctx.hint(text, ms || 6500); } };
    once("punch", s > 14 && s < 30, ctx.isTouch ? "לחצו על אגרוף כדי לשבור את הארגז." : "לחצו על J או F כדי לתת אגרוף לארגז.");
    once("combo", crateSolid.gone && Math.hypot(s - LAYOUT.dummy.s, l - LAYOUT.dummy.l) < 3.5,
      ctx.isTouch ? "מול עמוד הקש, לחצו שלוש פעמים מהר על אגרוף: ישרה, מכת וו ובעיטה." : "מול עמוד הקש, לחצו שלוש פעמים מהר על J: ישרה, מכת וו ובעיטה.");
    once("goomba", s > 28 && s < 40 && !S.goomba.dead, "גומבה מתקרב בקו ישר. זוזו הצידה ואז תנו לו אגרוף.");
    once("double", s > 36 && s < 48, "קפצו ושוב קפצו באוויר כדי להגיע לאבן.");
    once("koopa", s > 44 && s < 56 && !S.koopa.dead, "קופה אורב לכם. הצל שלו מראה איפה הוא יצלול.");
    once("trench", s > 52 && s < 64, "אפשר לקפוץ מעל הפער. אם תיפלו, הרשת תתפוס אתכם.");
    once("wind", s > 62 && s < 76, "הדגלים מראים לאן נושבת הרוח. בקפיצה היא תדחוף אתכם הצידה.");
    once("bridge", s > gaps[0].s0 - 4.5 && s < gaps[0].s0 && Math.abs(l) < 9,
      "על הגשר נושבים משבים. לפני כל קפיצה הסתכלו על הדגל: הוא מראה לאן הרוח תדחוף אתכם.", 7000);
    once("lever", s > 120 && s < 130, "תנו אגרוף לידית האדומה כדי לעצור את תחנת הרוח. כוונו ללהב עם הסולם הזוהר.", 8000);
  }

  // ---- main update ----
  // split times per route segment (game time, so pauses do not count): landing -> training ->
  // bridge -> windmill -> rescue. Shown in the tuning panel for the child test (#8).
  function split(name) {
    if (S.splits.some(x => x.name === name)) return;
    const prev = S.splits.length ? S.splits[S.splits.length - 1].t : 0;
    S.splits.push({ name, t: S.t, seg: S.t - prev });
  }
  function checkpointUpdate(P, ctx, s, l) {
    if (!ctx.grounded || s < -50) return;
    const cps = LAYOUT.checkpoints;
    for (let i = cps.length - 1; i > S.cp; i--) {
      if (s >= cps[i].s && Math.abs(l) < 8 && ctx.heightOf(P) > -0.5 && s < cps[i].s + 30) { S.cp = i; if (cps[i].split !== false) split(cps[i].name); break; }
    }
  }
  function respawn(P, hooks, hurtRestore) {
    const cp = LAYOUT.checkpoints[S.cp];
    const pos = worldPos(cp.s, cp.l, cp.h || 0.05);
    const up = pos.clone().sub(center).normalize();
    hooks.teleport(pos, GameShared.projectTangent(T, up));
    if (hurtRestore) hooks.restoreHealth();
    hooks.fade();
  }

  // night: markers, tower windows, the koopa's ring and the ladder brighten as the light goes
  function updateNight() {
    const night = (GameShared.sky && GameShared.sky.night) || 0;
    if (markerMat) { markerMat.emissiveIntensity = 0.4 + 1.6 * night; markerHalo.opacity = 0.08 + 0.8 * night; if (markerPools) markerPools.material.opacity = 0.08 + 0.92 * night; }
    if (windowMat) windowMat.emissiveIntensity = 0.1 + 1.3 * night;
    if (pathMat) pathMat.emissiveIntensity = 0.16 * night;      // the route stays a lighter band in the dark
    if (koopa && koopa.ring) koopa.ring.material.opacity = Math.min(1, koopa.shadow.material.opacity * (0.25 + 1.8 * night));
  }

  function update(dt, ctx) {
    const P = ctx.P;
    S.t += dt;
    windAt(P.up, ctx.t);
    S.gustT += dt;
    updateFlags(ctx.t);
    updateSails(ctx.t);
    updateNight();
    grassU.uTime.value = ctx.t; grassU.uWind.value = Math.min(1.6, wind.strength);
    S.lampT += dt;
    S.heroDist = P.pos.distanceTo(luigi.g.getWorldPosition(tmpV));
    updateLantern(S.lampT);
    if (!S.locked) { updateGoomba(dt, P, ctx); updateKoopa(dt, P, ctx); }
    updateDummy(dt);
    updateMill(dt, P, ctx);
    updateRescue(dt, P, ctx);
    const u = tmpV.copy(P.pos).sub(center).normalize();
    const c = view(coordsOf(u));
    updateHints(P, ctx, c.s, c.l);
    updateTalks(P, ctx, c.s, c.l);
    gustSound(P, ctx, c);
    checkpointUpdate(P, ctx, c.s, c.l);
    checkBalcony(P, ctx);
    // fell into the canyon: back to the last checkpoint, no penalty
    if (ctx.heightOf(P) < LAYOUT.fallRespawn && !S.locked) {
      ctx.toast("אופס! בחזרה לדגל.", 1400);
      respawn(P, ctx, false);
    }
  }

  // the gust of the passage nearest the hero, heard from its gap: louder as it blows harder
  function gustSound(P, ctx, c) {
    if (!ctx.Audio) return;
    const i = passAt(c.s, c.l, false);
    if (i < 0 || S.locked) return ctx.Audio.moveLoop("gust", 0, null);
    const g = gaps[i];
    ctx.Audio.moveLoop("gust", gustPhase(i).k, worldPos((g.s0 + g.s1) / 2, (g.l0 + g.l1) / 2, 2));
  }

  // rope railings: stay on the planks while walking, not while jumping
  function constrain(P, curH) {
    if (S.locked) return;
    const u = tmpV.copy(P.pos).sub(center).normalize();
    const c = coordsOf(u);
    // a margin only at the two outer ends of the bridge; an edge that faces a gap holds to the end
    if (P.grounded && curH > plankTop - 0.3 && curH < plankTop + 0.4) {
      for (let i = 0; i < planks.length; i++) {
        const p = planks[i], m0 = i === 0 ? 0.5 : 0, m1 = i === planks.length - 1 ? 0.5 : 0;
        if (c.s < p.s0 + m0 || c.s > p.s1 - m1) continue;
        const lim = bridgeHalf - 0.3, rel = c.l - p.l;
        if (Math.abs(rel) > lim) {
          P.pos.copy(worldPos(c.s, p.l + clamp(rel, -lim, lim), curH));
          const out = P.vel.dot(B) * Math.sign(rel);
          if (out > 0) P.vel.addScaledVector(B, -P.vel.dot(B));
        }
        break;
      }
    }
    Roam.fence(P, c, EDGE_L, curH, worldPos, B);
  }

  // ---- camera support ----
  // On the balcony the right-hand blade hangs between a camera in front of the mill and Mario,
  // and the tower fills the space behind him. Look along the balcony from its open (+l) end,
  // so the camera sits outside the blade plane and clear of the tower.
  function onBalcony(P) {
    const u = tmpV.copy(P.pos).sub(center);
    const h = u.length() - R; u.normalize();
    const c = coordsOf(u);
    return h > bal.top - 1.5 && c.s > bal.s0 - 1 && c.s < bal.s1 + 1 && c.l > bal.l0 - 1.5 && c.l < bal.l1 + 1;
  }
  function cameraHint(P) {
    if (!onBalcony(P)) return null;
    return GameShared.projectTangent(B.clone().negate(), tmpV.copy(P.pos).sub(center).normalize());
  }

  // Height (above the base sphere) of the first surface under a world point, for the camera.
  // Terrain comes from terrainH, the same function the mesh and the physics use. A solid counts
  // when the point is not below its underside (so the space under the balcony stays free).
  const EDGE_L = 100, view = Roam.view(EDGE_L);     // how far off to the side the scripts follow the hero
  const _cu = new V3();
  function cameraFloor(pos) {
    _cu.copy(pos).sub(center);
    const h = _cu.length() - R; _cu.normalize();
    const c = coordsOf(_cu);
    let f = walkH(c.s, c.l);
    for (const o of solids) {
      if (o.gone || h < o.bottom - 0.3 || !inFoot(o, c.s, c.l)) continue;
      if (o.top > f) f = o.top;
    }
    return { floor: f, h };
  }

  // Soft framing at the brake lever (issue #5 frame 3): lever low in the frame, the ladder blade in
  // the middle and Luigi on the balcony, together. The follow camera backs off a few units and
  // aims part of the way toward the hub; the player keeps yaw, pitch and zoom.
  function cameraFocus(P) {
    if (S.rescued || S.locked) return null;
    const u = tmpV.copy(P.pos).sub(center).normalize();
    const c = coordsOf(u);
    if (c.s < 114 || c.s > 128.5 || Math.abs(c.l) > 15) return null;
    const w = smooth(114, 118, c.s) * (1 - smooth(126, 128.5, c.s)) * (1 - smooth(11, 15, Math.abs(c.l)));
    return { point: worldPos(mill.hubS, (bal.l0 + bal.l1) / 2, mill.hubH * 0.9), weight: w };
  }

  // Fixed framings for the scripted parts of the mill. Returns { pos, look } in world space, or null.
  // Climb: from the front-left of the mill, below the hub, so neither the left blade nor the
  // tower can come between camera and Mario. Rescue: from the open end of the balcony,
  // on the tower side of the blade plane, looking back across Mario to Luigi.
  function cameraShot(P) {
    const c = S.climb;
    if (!c && !(S.rescued && S.rescueT < 5.6 && onBalcony(P))) return null;
    let follow, heroLook;
    if (c) {
      const side = new V3(1, 0, 0).transformDirection(c.blade.matrixWorld);
      follow = P.pos.clone().addScaledVector(c.forward, -4.2).addScaledVector(side, -3.8).addScaledVector(c.up, 1.15);
      heroLook = P.pos.clone().addScaledVector(c.up, 0.81);
      if (c.t < CLIMB_TIME) return { pos: follow, look: heroLook, kind: "climb" };
    }

    const land = balconyLanding();
    const pos = worldPos(bal.s0 + 0.4, bal.l1 + 6, bal.top + 4.8);
    const look = worldPos(land.s + (LUIGI_SPOT.s - land.s) * 0.4, land.l + (LUIGI_SPOT.l - land.l) * 0.4, bal.top + 1);
    if (!c) return { pos, look, kind: "rescue" };

    // Stay on the outside of the blades while circling to the balcony view.
    const t = smooth(CLIMB_TIME, CLIMB_TIME + HOP_TIME, c.t);
    const wide = worldPos(mill.hubS - 8, bal.l1 + 6, bal.top + 4.8);
    follow.lerp(wide, smooth(0, 0.7, t)).lerp(pos, smooth(0.55, 1, t));
    return { pos: follow, look: heroLook.lerp(look, t), kind: "rescue" };
  }

  function wantsSmooth() { return FX.path && FX.canyon; }
  function dayAxis() { const a = dirAt(70, 0), b = dirAt(71, 0); return { up: a, forward: b.sub(a) }; }   // the sun turns over s = 70
  function hudText() { return "💡 " + objective(); }
  function objective() {
    if (S.rescued) return S.rescueT > 5.4 ? "לואיג׳י ניצל! היכנסו לשער" : "לואיג׳י ניצל!";
    if (S.climbReady) return "טפסו בסולם אל לואיג׳י";
    return "מצאו את העששית של לואיג׳י";
  }

  // ---- debug / test access ----
  const debug = {
    get state() { return S; }, layout: LAYOUT,
    coordsOf: (p) => coordsOf(p.clone().sub(center).normalize()),
    worldPos, query, dirAt, terrainH, biome: () => bio,
    get enemies() { return { goomba: S.goomba, koopa: S.koopa }; },
    get dummy() { return S.dummy; },
    dummyMesh: () => dummy,
    mill: () => ({ angle: S.blades.angle, w: S.blades.w, state: S.blades.state, ladderOff: S.ladderOff, climbReady: S.climbReady }),
    setBladeAngle(a) { S.blades.angle = a; },
    models: () => ({ goomba: goomba && goomba.g, koopa: koopa && koopa.g, luigi: luigi && luigi.g }),
    get crate() { return S.crate; }, resetCrate: () => crateSolidReset(), get crateGone() { return !!crateSolid.gone; },
    get splits() { return S.splits || []; },
    get rescueCount() { return S.rescueCount || 0; },
    get gateOpen() { return !!(planet && planet.gate && planet.gate.holder.visible); },
    get checkpoint() { return LAYOUT.checkpoints[S.cp].name; },
    brakeAt: () => brakeAt,
    leverPos() { return lever.g.position.clone().add(center); },
    bladeBase() { const th = S.blades.angle; return worldPos(mill.hubS - 0.6, mill.bladeLen * Math.sin(th), 0); },
    cameraShot: (P) => cameraShot(P),
    // the bridge passages (issue #134): phase of passage i (k, sign, mid, calm, next), its push at s,
    // and the push the hero would feel in the air at (s, l)
    gustPhase: (i, t) => gustPhase(i, t),
    gustPush(i) { const g = gaps[i], v = gustVec(i, dirAt((g.s0 + g.s1) / 2, 0)); return { across: v.dot(B), along: v.dot(T), size: v.length() }; },
    driftAt(s, l, grounded, single) { const p = worldPos(s, l, 1); return drift(p, !!grounded, dirAt(s, l), !!single); },
    get gustT() { return S.gustT; }, set gustT(v) { S.gustT = v; },
    passAt: (s, l) => passAt(s, l, false),
    windShown
  };

  function surfaceAt(pos) {
    const h = pos.distanceTo(center) - R;
    const { s, l } = coordsOf(_u.copy(pos).sub(center).normalize());
    if (h > 0.2 && onPlank(s, l)) return "wood";
    if (h > 2 && s > bal.s0 && s < bal.s1) return "wood";
    const ground = bio && bio.surface(s, l);   // sand of the dunes, rock and snow of the mountains
    if (ground) return ground;
    if (h < -0.7 || h > 2) return "rock";
    return Math.abs(l) < 3.2 && s > -14 && s < 160 ? "dirt" : "grass";
  }

  function attach(e) { env = e; reset(); }

  return {
    configure, landH: dir => { const c = coordsOf(dir); return walkH(c.s, c.l); }, windShown, shapeGround, smoothGround, wantsSmooth, dayAxis, hudText, exitDir, build, attach, reset, update, query, surfaceAt, drift, constrain,
    worldPos, windmillView: () => worldPos(mill.hubS, 0, mill.hubH + 6), arrivalDetail, advanceMill,
    push, punchHit, aim, scripted, climbContact, objective, debug, colliders, cameraHint, cameraFloor, cameraShot, cameraFocus, biome: () => bio,
    // the brother, found: he is part of it from here (js/crew.js)
    // and before that, from the moment they saw each other at the mill, he follows the hero from the balcony
    crew: () => luigi && luigi.g.visible && env && (S.rescued || (S.talks && S.talks.mill && !Drama.talking)) ? { foe: env.P.pos, state: S.climb ? "climb" : "calm", freed: S.rescued ? 2 : S.climbReady ? 1 : 0,
      members: [{ who: "luigi", obj: luigi.g, busy: S.hopT !== undefined && S.rescueT < S.hopT + 2.3 }] } : null,
    edge: EDGE_L,                                    // from here on he roams, off the route (js/roam.js)
    folk: () => luigi ? [[luigi.g, 0.4, 2.2, 0.3]] : null,        // who stands in the hero's way (js/folk.js)
    respawn: (P, hooks, restoreHealth) => respawn(P, hooks, restoreHealth),
    isLocked: () => S.locked,
    get layout() { return LAYOUT; }
  };
})();
