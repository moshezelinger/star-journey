"use strict";

/* ============================================================
   Ink Swamp - star 3 (issue #20). Story: game-design/four-planets.md.
   The young villain's paint hit the hero on the way here. He runs off, and the
   player plays his brother, who rides the dinosaur: a second jump in the air is
   a flutter (hold to hover), and the punch button is the tongue.
   Route (arc length `s` from the landing, `l` positive to the right):
     s   0        landing: the painted hero runs off; purple footprints
     s   8        the dinosaur sniffs the trail; walking up to him mounts him
     s  14..24    hollow roots with coins only the tongue reaches
     s  27..39    first paint pool, 12 wide: jump, then flutter
     s  43..63    paint lake with stepping stones; an ink squid covers the stone ahead
     s  66..84    mushroom grove with two piranha plants; across the river (l 22..30)
                  the hero smashes a bridge with his power punch
     s  93..99    the pond; three huts painted on trunks beyond it, only the real one
                  is reflected in the water; the tongue pulls its lever; the mushroom friend
     s 104..122   roots with coins for the ferry (10 coins)
     s 124..148   the ferry over the ink lake
     s 150..176   the mushroom bed and the trunks: the hero charges, gets his fist stuck
                  in a trunk, and the dinosaur gives him a glowing mushroom (three times)
     s 180        the gate
   Characters are GLB/glTF models (js/models.js) with stand-ins.
   ============================================================ */
const InkSwamp = (() => {
  const V3 = THREE.Vector3;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const band = (s, a, b, w) => smooth(a, a + w, s) * (1 - smooth(b - w, b, s));

  const LAYOUT = {
    yoshi: { s: 8, l: -3 },
    roots: [{ s: 15, l: -6 }, { s: 18, l: 6 }, { s: 21, l: -6.5 }, { s: 23.5, l: 6.5 }],
    pools: [
      { s0: 27, s1: 39, color: 0x9a40ff },           // the first pool: flutter across
      { s0: 43, s1: 63, color: 0x2a2a6a },           // the ink lake with stepping stones
      { s0: 93, s1: 99, color: 0x3a8ad0, water: true },  // the pond (reflects)
      { s0: 124, s1: 148, color: 0x3a2050 }          // the ferry lake
    ],
    stones: [{ s: 46, l: 0 }, { s: 50.5, l: 1.2 }, { s: 55, l: -0.6 }, { s: 59.5, l: 0.6 }],
    squid: { s: 53, l: 6.5 },
    piranhas: [{ s: 72, l: -2.8 }, { s: 79, l: 2.8 }],
    river: { s0: 60, s1: 88, l0: 21, l1: 30 }, bridge: { s: 72, l0: 20, l1: 31 }, heroBank: { s: 72, l: 34 },
    huts: [{ l: -8 }, { l: 0 }, { l: 8 }], hutS: 102.5, leverS: 100.4, realHut: 2,
    rootCoins: [[106, -4, 3.2], [108, 3.5, 0.6], [110, -1, 3.6], [112, 5, 0.6], [114, -5, 0.6], [116, 2, 3.4], [118, -3, 0.6], [120, 4.5, 3.0]],
    ferry: { s0: 124.2, s1: 147.6, l: 0, halfWidth: 3.3, halfLength: 2.8, deckY: 0.4, fare: 10 },
    bed: { s: 152, l: 0 },
    trunks: [{ s: 158, l: -6 }, { s: 163, l: 6 }, { s: 169, l: -1 }],
    arena: { s: 163, l: 0 },
    gate: { s: 181, l: 0 },
    edgeL: 40, voidBelow: -2.5, fallRespawn: -4,
    checkpoints: [
      { name: "landing", s: 0, l: 0 }, { name: "roots", s: 12, l: 0 }, { name: "lake", s: 41, l: 0 },
      { name: "grove", s: 65, l: 0 }, { name: "pond", s: 87, l: 0 }, { name: "coins", s: 108, l: 0 },     // clear of the hut trunks (s 103.7, radius 2.6)
      { name: "bed", s: 150, l: 0 }
    ]
  };

  const MARIO_HEIGHT = Models.REGISTRY.mario.height;
  const GIANT_HEIGHT = 3;
  const GIANT_SCALE = GIANT_HEIGHT / MARIO_HEIGHT;
  const FALL_TIME = 0.65, DOWN_TIME = 10, RISE_TIME = 2.2, SHRINK_TIME = 0.9;
  // the charge runs at half its first speed (Moshe, 9.12.2026: easier, Mario twice as slow)
  const CHARGE = { prowl: 2.2, windup: 1.1, speed: 7.5, hit: 1.5, hitHeight: 1.8, stuck: 4.5 };
  const GIANT_CHARGE = { prowl: 1.45, windup: 0.8, speed: 11.5, hit: 2.8, hitHeight: 2.3, stuck: 3.0 };

  // ---- sphere frame (same as the other levels) ----
  let R = 140, center = new V3(), N = new V3(0, 1, 0), T = new V3(0, 0, 1), B = new V3(1, 0, 0);
  let detail = 40;
  let bio = null;   // deserts, mountains and plains off the route (js/biomes.js, issue #93)
  function configure(def) {
    R = def.radius; center = def.center.clone(); detail = def.detail;
    N = def.spawnDir.clone().normalize();
    T = GameShared.projectTangent(new V3(0, 0, 1), N);
    B = new V3().crossVectors(T, N).normalize();
    bio = typeof Biomes !== "undefined" ? Biomes.make("swamp", { R, dirAt, coordsOf, base: routeH }) : null;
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
    const to = GameShared.projectTangent(localPos(faceS, faceL, h).sub(p), up);
    faceObj(obj, up, to);
  }

  // ---- terrain ----
  function poolDepth(s, l) {
    let d = 0;
    for (const p of LAYOUT.pools) d = Math.max(d, 6 * band(s, p.s0, p.s1, 1.4));
    if (FX.roam && d > 0) d *= 1 - smooth(POOL_END, POOL_END + 8, Math.abs(l));
    const rv = LAYOUT.river;
    if (s > rv.s0 - 2 && s < rv.s1 + 2) d = Math.max(d, 6 * band(s, rv.s0, rv.s1, 2) * band(l, rv.l0, rv.l1, 1.2));
    return d;
  }
  // the ground of the route, then the land around it (zero inside the play belt)
  // The pools stay rings the hero cannot walk round: where one meets the hills it cuts a gorge
  // through them (issue #175).
  function terrainH(s, l) {
    const land = bio ? bio.height(s, l) : 0;
    return routeH(s, l) + (land && FX.roam ? land * gorge(s) : land);
  }
  function gorge(s) {
    let k = 1;
    for (const p of LAYOUT.pools) k = Math.min(k, smooth(1, 13, Math.max(p.s0 - s, s - p.s1)));
    return k;
  }
  function routeH(s, l) {
    const flat = 1 - band(s, 175, 188, 3) * (1 - smooth(6, 9, Math.abs(l)));      // level ground at the gate
    const bumps = flat * (0.35 * Math.sin(s * 0.23 + l * 0.17) + 0.25 * Math.sin(l * 0.41 - s * 0.11));
    const d = poolDepth(s, l);
    return bumps * (1 - Math.min(1, d)) - d;
  }
  function poolAt(s) { return LAYOUT.pools.find(p => s > p.s0 && s < p.s1) || null; }

  // ---- solids ----
  const solids = [];
  function addSolid(o) { solids.push(o); return o; }
  const stoneSolids = LAYOUT.stones.map(st => addSolid({ cs: st.s, cl: st.l, r: 1.7, bottom: -7, top: 0.3 }));
  const rootSolids = LAYOUT.roots.map(r => addSolid({ s0: r.s - 1.6, s1: r.s + 1.6, l0: r.l - 1.2, l1: r.l + 1.2, bottom: -1, top: 2.6 }));      // as it is drawn: long along the way
  for (const c of LAYOUT.rootCoins) if (c[2] > 2) addSolid({ cs: c[0], cl: c[1], r: 1.1, bottom: -1, top: c[2] - 0.6 });   // root stumps under the high coins
  const trunkSolids = LAYOUT.trunks.map(t => addSolid({ cs: t.s, cl: t.l, r: 1.5, bottom: -1, top: 30 }));
  const hutSolids = LAYOUT.huts.map(h => addSolid({ cs: LAYOUT.hutS + 1.2, cl: h.l, r: 2.6, bottom: -1, top: 30 }));
  const bridgeSolid = addSolid({ s0: LAYOUT.bridge.s - 1.2, s1: LAYOUT.bridge.s + 1.2, l0: LAYOUT.bridge.l0, l1: LAYOUT.bridge.l1, bottom: -1, top: 0.35 });
  const fe = LAYOUT.ferry;
  const raftSolid = addSolid({ s0: fe.s0 - fe.halfLength, s1: fe.s0 + fe.halfLength,
    l0: fe.l - fe.halfWidth, l1: fe.l + fe.halfWidth, bottom: -0.9, top: fe.deckY });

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

  // Off the fine ground the hero stands on what he sees (issue #175, js/roam.js).
  const land = Roam.land({ get R() { return R; }, get detail() { return detail; }, get bio() { return bio; }, exact: terrainH, fine: fineH });
  function fineH(s, l) {
    if (s > STRIP.s0 && s < STRIP.s1 && Math.abs(l) < STRIP.maxL) return terrainH(s, l);
    for (const d of DITCH) if (d.covers(s, l)) return d.height(s, l, terrainH);
    return null;
  }
  function query(pos, curH) {
    _u.copy(pos).sub(center).normalize();
    const c = coordsOf(_u);
    let ground = land.height(_u, c.s, c.l), blocked = false;
    let isVoid = ground < LAYOUT.voidBelow;
    if (ground > curH + STEP) blocked = true;
    if (treeAt(c.s, c.l) || (FX.roam && planet && Math.abs(c.l) > LAYOUT.edgeL && planet.cells.trunkAt(_u, curH))) blocked = true;
    for (const o of solids) {
      if (o.gone || !inFoot(o, c.s, c.l)) continue;
      if (o.top <= curH + STEP) { if (isVoid || o.top > ground) { ground = o.top; isVoid = false; } }
      else if (o.bottom < curH + 1.6) blocked = true;
    }
    return { radius: isVoid ? -Infinity : R + ground, blocked, s: c.s, l: c.l, void: isVoid };
  }
  function drift() { return new V3(); }

  // ---- ground mesh ----
  const STRIP = { s0: -24, s1: 190, maxL: 50, hideS0: -20, hideS1: 186, hideL: 46, ds: 0.6, rows: 111 };
  // The pools run on far to both sides of the strip (only a jump, the stones or the raft cross them;
  // walking round one is a long way), each as a ditch of fine ground of its own (issue #175).
  const POOL_END = 150;                        // from here to 8 further each pool ends in a bank
  const ditch = (a, b) => Roam.ditch({ s0: a, s1: b, R, l0: STRIP.maxL - 2, hideFrom: STRIP.hideL - 1, maxL: POOL_END + 18, pad: 5.2, ds: 0.8, rows: 36 });
  const DITCH = FX.roam ? [ditch(LAYOUT.pools[0].s0, LAYOUT.pools[1].s1), ...LAYOUT.pools.slice(2).map(p => ditch(p.s0, p.s1))] : [];     // the first two lie side by side
  const inHide = (c) => (c.s > STRIP.hideS0 && c.s < STRIP.hideS1 && Math.abs(c.l) < STRIP.hideL) || DITCH.some(d => d.hides(c.s, c.l));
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
    for (let i = 0; i < pos.count; i++) { v.set(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize(); (bio ? bio.normal(v, n) : v).toArray(nrm, i * 3); tint(v, c); col.setXYZ(i, c.r, c.g, c.b); }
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
    0x4a3828: "bark", 0x6a6470: "stone",
    0x8a6a40: "timber", 0xc89a5a: "timber", 0x5a3a22: "timber",
    0x6a4a2a: "timber", 0x7a5a36: "timber"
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
  let glowMat = null, coinMat = null, footMat = null;

  // the strip along the route, or a ditch (d) on one side of it
  function buildStrip(d, side) {
    const cols = d ? d.cols : Math.round((STRIP.s1 - STRIP.s0) / STRIP.ds) + 1, rows = d ? d.rows : STRIP.rows;
    const pos = new Float32Array(cols * rows * 3), colA = new Float32Array(cols * rows * 3);
    const mud = new THREE.Color(0x4a3a2e), bankC = new THREE.Color(0x5a6a3a), c = new THREE.Color(), v = new V3();
    let n = 0;
    for (let j = 0; j < rows; j++) {
      const u = j / (rows - 1) * 2 - 1, l = d ? side * d.l(j) : Math.sign(u) * Math.pow(Math.abs(u), 1.4) * STRIP.maxL;
      for (let i = 0; i < cols; i++, n++) {
        const s = d ? d.s(i, l) : STRIP.s0 + i * STRIP.ds, h = terrainH(s, l);
        localPos(s, l, h).toArray(pos, n * 3);
        H.tint(dirAt(s, l, v), c);
        if (h < -0.6) c.copy(mud).lerp(new THREE.Color(0x1a1420), Math.min(1, -h / 6));
        else if (poolDepth(s, l) > 0.02) c.lerp(bankC, 0.6);
        if (Math.abs(l) < 2.6 && h > -0.4) c.lerp(new THREE.Color(0x7a6a4a), 0.45 * (1 - Math.abs(l) / 2.6));   // a trodden trail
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

  // the paint (and water) surfaces: one curved sheet per pool, slightly below the banks
  const surfaces = [];
  // Slow waves, darker and lighter swirls, and a bright rim where the paint laps at the bank. All of it is
  // worked out in the shader from the spot on the star, so it costs no triangles and never repeats in tiles.
  const liquidTime = { value: 0 };
  function liquid(m, water) {
    m.onBeforeCompile = sh => {
      sh.uniforms.liquidTime = liquidTime;
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec3 aFlow;\nvarying vec3 vFlow;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvFlow = aFlow;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>
          uniform float liquidTime;
          varying vec3 vFlow;
          // the height of the surface in x, its slope along and across the route in yz
          vec3 liquidWave(vec2 p, float t) {
            vec2 bend = vec2(sin(p.y * 0.31 + t * 0.17), sin(p.x * 0.27 - t * 0.13)) * 1.7;
            vec3 w = vec3(0.0);
            vec2 d; float a;
            d = vec2(0.62, 0.41); a = dot(p + bend, d) + t * 0.8; w += vec3(sin(a), d * cos(a)) * 0.42;
            d = vec2(-0.53, 0.87); a = dot(p + bend.yx, d) - t * 0.65; w += vec3(sin(a), d * cos(a)) * 0.3;
            d = vec2(1.9, 0.7); a = dot(p + bend * 0.6, d) - t * 1.1; w += vec3(sin(a), d * cos(a)) * 0.14;
            d = vec2(-1.1, 2.3); a = dot(p + bend.yx * 0.6, d) + t * 1.3; w += vec3(sin(a), d * cos(a)) * 0.12;
            return w;
          }`)
        .replace("#include <color_fragment>", `#include <color_fragment>
          float liquidNear = 1.0 - smoothstep(0.35, 1.6, length(fwidth(vFlow.xy)));
          vec3 liquidW = liquidWave(vFlow.xy, liquidTime);
          float liquidSwirl = sin(dot(vFlow.xy, vec2(0.21, 0.13)) + 2.3 * sin(vFlow.y * 0.16 + liquidTime * 0.05) + 1.9 * sin(vFlow.x * 0.33 - liquidTime * 0.07));
          float liquidEdge = vFlow.z + 0.22 * liquidW.x + 0.1 * sin(liquidTime * 0.9 + vFlow.y * 0.5) + 0.08 * sin(vFlow.y * 3.1 + 2.0 * sin(vFlow.y * 0.9));
          float liquidFoam = (1.0 - smoothstep(0.32, 0.4, liquidEdge)) + 0.5 * smoothstep(0.72, 0.8, liquidEdge) * (1.0 - smoothstep(0.86, 0.96, liquidEdge)) * liquidNear;
          liquidFoam = clamp(liquidFoam, 0.0, 1.0);
          float liquidShade = clamp(0.8 + 0.3 * liquidW.x * liquidNear + 0.24 * liquidSwirl, 0.45, 1.3);
          float liquidCrest = smoothstep(0.42, 0.85, liquidW.x) * liquidNear;
          diffuseColor.rgb = diffuseColor.rgb * liquidShade + liquidCrest * ${water ? "vec3(0.1, 0.14, 0.16)" : "(diffuse * 0.12 + vec3(0.07))"};
          diffuseColor.rgb = mix(diffuseColor.rgb, ${water ? "vec3(0.93, 0.98, 1.0)" : "min(diffuse * 0.75 + vec3(0.42), vec3(1.0))"}, liquidFoam * ${water ? "0.8" : "0.62"});`)
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
          {
            vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
            vec2 dh = vec2(dot(liquidW.yz, dFdx(vFlow.xy)), dot(liquidW.yz, dFdy(vFlow.xy))) * ${water ? "0.3" : "0.42"} * liquidNear;
            vec3 r1 = cross(py, normal), r2 = cross(normal, px);
            float det = dot(px, r1) * (gl_FrontFacing ? 1.0 : -1.0);
            normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2));
          }`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          totalEmissiveRadiance *= liquidShade;
          totalEmissiveRadiance += ${water ? "vec3(0.62, 0.78, 0.9)" : "(diffuse * 0.5 + vec3(0.3))"} * pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0) * ${water ? "0.3" : "0.14"};`);
    };
    m.customProgramCacheKey = () => "liquid" + (water ? "W" : "P");
  }
  function sheet(s0, s1, l0, l1, h, color, opts) {
    const ds = 1, dl = l1 - l0 > 120 ? 4 : 2, cols = Math.max(2, Math.ceil((s1 - s0) / ds) + 1), rows = Math.max(2, Math.ceil((l1 - l0) / dl) + 1);
    const pos = [], idx = [];
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) localPos(s0 + (s1 - s0) * i / (cols - 1), l0 + (l1 - l0) * j / (rows - 1), h).toArray(pos, pos.length);
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) { const a = j * cols + i; idx.push(a, a + cols, a + 1, a + 1, a + cols, a + cols + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const nrm = g.attributes.normal;
    if (nrm.getX(0) * pos[0] + nrm.getY(0) * pos[1] + nrm.getZ(0) * pos[2] < 0) { for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; } g.setIndex(idx); g.computeVertexNormals(); }
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.25, metalness: 0.1, emissive: color, emissiveIntensity: 0.25 }, opts || {})));
    if (FX.liquid) {
      const at = [], side = l1 - l0 < 60;                     // where the vertex lies, and how far the bank is (a sheet ends in its banks)
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const s = s0 + (s1 - s0) * i / (cols - 1), l = l0 + (l1 - l0) * j / (rows - 1); at.push(s, l, Math.min(s - s0, s1 - s, side ? Math.min(l - l0, l1 - l) : 1e3)); }
      g.setAttribute("aFlow", new THREE.Float32BufferAttribute(at, 3));
      liquid(m.material, !!(opts && opts.transparent));
    }
    m.userData.noCast = true;
    group.add(H.cells.ground(m));
    return m;
  }
  function buildSurfaces() {
    const reach = FX.roam ? POOL_END + 8 : STRIP.maxL;
    for (const p of LAYOUT.pools) surfaces.push(sheet(p.s0 + 0.6, p.s1 - 0.6, -reach, reach, -0.7, p.color, p.water ? { transparent: true, opacity: 0.85, emissiveIntensity: 0.12 } : null));
    const rv = LAYOUT.river;
    surfaces.push(sheet(rv.s0 + 1, rv.s1 - 1, rv.l0 + 0.6, rv.l1 - 0.6, -0.7, 0xd04090));
  }

  // Low, separate banks of mist. Mario's 1.55 world units represent one metre.
  const FIGHT_MIST_FADE = 5;
  let mist = null;
  function fogDensity() {
    return S.mistClearingAt === null ? 1 : 1 - smooth(S.mistClearingAt, S.mistClearingAt + FIGHT_MIST_FADE, S.t);
  }
  function updateMist() {
    if (!mist) return;
    const density = fogDensity();
    mist.material.uniforms.time.value = S.t;
    mist.material.uniforms.density.value = density;
    mist.visible = density > 0;
  }
  function buildMist() {
    const patches = [
      { s: 16, l: -10, length: 9, spread: 4, density: 0.30 },  // hollow roots
      { s: 51, l: -9, length: 12, spread: 5, density: 0.46 },  // stepping-stone lake
      { s: 57, l: 11, length: 9, spread: 5, density: 0.39 },
      { s: 75, l: 8, length: 12, spread: 3, density: 0.32 },   // mushroom grove
      { s: 96, l: -13, length: 4, spread: 4, density: 0.23 },  // pond, clear of the hut reflections
      { s: 134, l: -9, length: 13, spread: 5, density: 0.48 }, // ferry lake
      { s: 140, l: 10, length: 10, spread: 4, density: 0.45 },
      { s: 166, l: -12, length: 9, spread: 4, density: 0.27 }  // edge of the clearing
    ];
    const rand = H.rng(3197), origins = [], shapes = [];
    const wisps = QUALITY.name === "low" ? 5 : 8;
    for (const patch of patches) {
      for (let i = 0; i < wisps; i++) {
        const s = patch.s + (rand() - 0.5) * patch.length;
        const l = patch.l + (rand() - 0.5) * patch.spread * 2;
        const floor = Math.max(-0.7, terrainH(s, l));
        localPos(s, l, floor + 0.35 + rand() * 0.3).toArray(origins, origins.length);
        shapes.push(4 + rand() * 4.5, 0.85 + rand() * 0.6, rand() * 20, patch.density);
      }
    }
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute([
      -0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0
    ], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    geo.setAttribute("mistOrigin", new THREE.InstancedBufferAttribute(new Float32Array(origins), 3));
    geo.setAttribute("mistShape", new THREE.InstancedBufferAttribute(new Float32Array(shapes), 4));
    geo.instanceCount = patches.length * wisps;
    const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      time: { value: 0 }, night: { value: 0 }, density: { value: 1 }, across: { value: B }
    }]);
    const material = new THREE.ShaderMaterial({
      uniforms, fog: true, transparent: true, depthWrite: false,
      vertexShader: `
        attribute vec3 mistOrigin;
        attribute vec4 mistShape;
        uniform float time, density;
        uniform vec3 across;
        varying vec2 vPuff;
        varying float vOpacity, vSeed;
        #include <fog_pars_vertex>
        void main() {
          vec3 radial = normalize(mistOrigin);
          vec3 tangent = across - radial * dot(across, radial);
          float phase = time * 0.14 + mistShape.z;
          vec3 center = mistOrigin + tangent * (1.5 * sin(phase))
            + radial * (0.13 * sin(phase * 1.3));
          vec4 mvPosition = modelViewMatrix * vec4(center, 1.0);
          vec2 up = (mat3(modelViewMatrix) * radial).xy;
          up = length(up) > 0.06 ? normalize(up) : vec2(0.0, 1.0);
          vec2 right = vec2(up.y, -up.x);
          mvPosition.xy += right * position.x * mistShape.x + up * position.y * mistShape.y;
          gl_Position = projectionMatrix * mvPosition;
          vPuff = position.xy * 2.0;
          vSeed = mistShape.z;
          vOpacity = density * mistShape.w * (0.69 + 0.31 * sin(phase * 0.83))
            * smoothstep(1.5, 5.0, -mvPosition.z) * (1.0 - smoothstep(44.0, 78.0, -mvPosition.z));
          #include <fog_vertex>
        }
      `,
      fragmentShader: `
        uniform float time, night;
        varying vec2 vPuff;
        varying float vOpacity, vSeed;
        #include <fog_pars_fragment>
        float hash(vec2 p) {
          vec3 q = fract(vec3(p.xyx) * 0.1031);
          q += dot(q, q.yzx + 33.33);
          return fract((q.x + q.y) * q.z);
        }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          vec2 w = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), w.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0)), w.x), w.y);
        }
        void main() {
          float edge = 1.0 - smoothstep(0.04, 1.0, length(vPuff));
          float curls = noise(vPuff * vec2(3.2, 1.8) + vec2(vSeed + time * 0.07, vSeed * 0.45));
          float alpha = vOpacity * edge * (0.26 + 0.74 * curls);
          if (alpha < 0.006) discard;
          vec3 tint = mix(vec3(0.72, 0.75, 0.83), vec3(0.40, 0.43, 0.59), night);
          gl_FragColor = vec4(tint, alpha);
          #include <fog_fragment>
        }
      `
    });
    const batch = new THREE.Mesh(geo, material);
    batch.name = "Ink Swamp low mist";
    batch.frustumCulled = false; // Geometry bounds exclude the instanced origins.
    batch.renderOrder = 1; // Draw above the pond surface, with opaque depth still tested.
    batch.onBeforeRender = () => { uniforms.night.value = GameShared.sky.night; };
    group.add(batch);
    mist = batch;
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
      if (p.color && im.setColorAt) im.setColorAt(i, p.color);
    });
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    group.add(im);
    return im;
  }
  function buildSwamp(rand) {
    const trees = [], shrooms = [], reeds = [];
    const free = (s, l, pad) => Math.abs(l) > 7 + (pad || 0) || s < -18 || s > 186;
    for (let i = 0; i < 900 && trees.length < Math.round(150 + 90 * QUALITY.grass); i++) {
      const s = -22 + rand() * 210, l = (rand() * 2 - 1) * 48;
      if (!free(s, l, 2) || poolDepth(s, l) > 0.1 || terrainH(s, l) < -0.3) continue;
      if (s > 100 && s < 106 && Math.abs(l) < 14) continue;
      if (s > 150 && s < 176 && Math.abs(l) < 16) continue;
      trees.push({ s, l, h: terrainH(s, l) - 0.2, k: 1 + rand() * 1.1, ky: 0.9 + rand() * 0.6, rot: rand() * 6.28 });
    }
    for (let i = 0; i < 1600 && shrooms.length < Math.round(520 * QUALITY.grass + 80); i++) {
      const s = -20 + rand() * 205, l = (rand() * 2 - 1) * 44;
      if (Math.abs(l) < 3 || poolDepth(s, l) > 0.05) continue;
      const hue = rand() < 0.5 ? 0.52 : 0.85;
      shrooms.push({ s, l, h: terrainH(s, l) - 0.05, k: 0.35 + Math.pow(rand(), 2) * 1.1, rot: rand() * 6.28, color: new THREE.Color().setHSL(hue + rand() * 0.06, 0.7, 0.55) });
    }
    for (const p of LAYOUT.pools) for (let i = 0; i < 70 * QUALITY.grass; i++) {
      const s = (rand() < 0.5 ? p.s0 - 1 : p.s1 + 1) + (rand() - 0.5) * 1.6, l = (rand() * 2 - 1) * 44;
      if (Math.abs(l) < 3.5) continue;
      reeds.push({ s, l, h: terrainH(s, l) - 0.1, k: 0.7 + rand() * 0.6, ky: 1 + rand(), rot: rand() * 6.28 });
    }
    treeList = trees;
    if (FX.flora) return plantSwamp(trees, shrooms, reeds);
    const trunkG = new THREE.CylinderGeometry(0.35, 0.7, 5, 7); trunkG.translate(0, 2.5, 0);
    const crownG = new THREE.IcosahedronGeometry(2.2, 0); crownG.scale(1.3, 0.55, 1.3); crownG.translate(0, 5.4, 0);
    const mossG = new THREE.ConeGeometry(1.6, 2.2, 6, 1, true); mossG.rotateX(Math.PI); mossG.translate(0, 4.2, 0);
    const stemG = new THREE.CylinderGeometry(0.1, 0.14, 0.6, 6); stemG.translate(0, 0.3, 0);
    const capG = new THREE.SphereGeometry(0.42, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2); capG.scale(1, 0.6, 1); capG.translate(0, 0.55, 0);
    const reedG = new THREE.CylinderGeometry(0.04, 0.06, 1.6, 4); reedG.translate(0, 0.8, 0);
    placeInstanced(trunkG, Grain.surface(H.mat(0x3a2e26), "bark"), trees);
    placeInstanced(crownG, Grain.surface(H.mat(0x2f5a3a), "foliage"), trees);
    const mm = Grain.surface(H.mat(0x5a7a4a, { side: THREE.DoubleSide }), "foliage"); const mi = placeInstanced(mossG, mm, trees); mi.userData.noCast = true;
    const si = placeInstanced(stemG, Grain.surface(H.mat(0xe8e0d0), "petals"), shrooms); si.userData.noCast = true;
    const ci = placeInstanced(capG, glowMat, shrooms); ci.userData.noCast = true;
    const ri = placeInstanced(reedG, Grain.surface(H.mat(0x6a7a3a), "foliage"), reeds); ri.userData.noCast = true;
  }

  // the same places with the kinds of js/flora.js, and swamp over the rest of the star (issue #173)
  const floraTime = { value: 0 }, floraGlow = { value: 0.45 };
  function plantSwamp(trees, shrooms, reeds) {
    const G = Flora.grower(planet.cells, Flora.material({ time: floraTime, glow: floraGlow, wind: { value: 0.45 } }), {
      R, coordsOf, height: (dir, s, l, any) => { if (any) { const c = coordsOf(dir); s = c.s; l = c.l; } return terrainH(s, l); } });
    const TREES = ["tree mangrove", "tree cypress", "tree mangrove", "tree snag"], ROCKS = ["rock swamp 0", "rock swamp 1", "rock swamp 2", "rock swamp 3"];
    const treeTint = (s, l) => { const n = 0.5 + 0.5 * Math.sin(s * 0.7 + l * 1.1), m = 0.5 + 0.5 * Math.sin(s * 0.12 - l * 0.07); return new THREE.Color(0.88 + 0.3 * m, 0.95 + 0.2 * n, 0.9 + 0.22 * (1 - m)); };
    const cap = (r, c) => (c || new THREE.Color()).setHSL((r() < 0.5 ? 0.5 : 0.83) + r() * 0.08, 0.75, 0.62);
    for (const t of trees) G.add(TREES, dirAt(t.s, t.l), t.h, t.k, t.ky, t.rot, { color: treeTint(t.s, t.l), space: true });
    for (const m of shrooms) G.add(["plant shroom"], dirAt(m.s, m.l), m.h, m.k, 1, m.rot, { color: m.color.clone().multiplyScalar(1.15) });
    for (const r of reeds) G.add(["plant cattail", "plant sedge", "plant cattail"], dirAt(r.s, r.l), r.h, r.k, r.ky * 0.8, r.rot, {});
    G.fromSpace("tree cypress");
    const dice = H.rng(359);
    for (let i = 0; i < 620; i++) {
      const s = -20 + dice() * 205, l = (dice() * 2 - 1) * 44, k = 0.5 + Math.pow(dice(), 3) * 1.4, rot = dice() * 6.28, kind = i % 5;
      if (Math.abs(l) < 3.6 || poolDepth(s, l) > 0.05 || (kind === 4 && k > 0.8 && Math.abs(l) < 10)) continue;
      G.add(kind === 4 ? ROCKS : ["plant sedge", "plant fern", "plant sedge"], dirAt(s, l), terrainH(s, l) - 0.04, kind === 4 ? Math.min(k, 1.2) : 0.7 + 0.5 * k, 1, rot, { color: kind === 4 ? null : new THREE.Color(0.62 + 0.2 * dice(), 0.74 + 0.16 * dice(), 0.5) });
    }
    // lilies on the pond and along the banks of the lakes, clear of the stones and the raft
    for (const p of LAYOUT.pools) for (let i = 0; i < 34; i++) {
      const edge = dice() < 0.5, s = p.water ? p.s0 + 1.2 + dice() * (p.s1 - p.s0 - 2.4) : edge ? p.s0 + 1.4 + dice() * 1.6 : p.s1 - 1.4 - dice() * 1.6, l = (dice() * 2 - 1) * 46, k = 0.8 + dice() * 0.9;
      if (Math.abs(l) < 6.5) continue;
      G.add(["plant lily"], dirAt(s, l), -0.7, k, 1, dice() * 6.28, {});
    }
    const sample = (s, l) => { const m = bio ? bio.sample(s, l) : { desert: 0, mountain: 0, mask: 0 }; m.dry = m.desert * m.mask; m.high = m.mountain * m.mask; return m; };
    const dryLand = (s, l) => poolDepth(s, l) < 0.02 && terrainH(s, l) > -0.4;
    const grows = (s, l) => dryLand(s, l) && (!bio || bio.allows(s, l, "plant")), stands = (s, l) => dryLand(s, l) && (!bio || bio.allows(s, l, "rock"));
    G.wild([
      { kinds: TREES, per: 7, size: [1, 2.2], where: grows, trunk: 0.7, tint: treeTint, sink: 0.12, top: 5 },
      { kinds: ["tree snag"], per: 1.6, size: [0.8, 1.5], where: (s, l) => stands(s, l) && sample(s, l).dry > 0.3, trunk: 0.5, sink: 0.1, top: 4 },
      { kinds: ["plant shroom"], per: 9 * QUALITY.grass + 2, size: [0.35, 1.5], where: grows, tint: (s, l, c, r) => cap(r, c) },
      { kinds: ["plant sedge", "plant fern", "plant cattail"], per: 34 * QUALITY.grass, size: [0.7, 1.4], where: grows, tint: (s, l, c, r) => c.setRGB(0.64 + 0.2 * r(), 0.76 + 0.16 * r(), 0.5) },
      { kinds: ROCKS, per: 3, size: [0.7, 4], where: stands, trunk: 0.42, solidFrom: 1.8, top: 0.5, sink: 0.06 }
    ], (s, l) => s > -22 && s < 188 && Math.abs(l) < 48);
  }

  // ---- props ----
  function buildProps() {
    // hollow roots: arches of dark wood with coins tucked behind them
    for (const r of LAYOUT.roots) {
      const g = new THREE.Group();
      if (FX.buildings) g.add(Buildings.hollowRoot(Math.round(r.s * 7)));
      else {
        add(g, box(2.4, 2.6, 3.2, 0x4a3828), 0, 1.3, 0);
        add(g, box(1.6, 1.4, 3.3, 0x1a120c), 0, 0.7, 0);
      }
      group.add(put(g, r.s, r.l, terrainH(r.s, r.l) - 0.1));
    }
    // stepping stones
    S.stoneMeshes = LAYOUT.stones.map((st, i) => {
      const g = new THREE.Group();
      const top = add(g, new THREE.Mesh(kitGeometry("stone", () => new THREE.CylinderGeometry(1.7, 1.9, 1.4, 9)), kitMaterial(0x6a6470)), 0, -0.4, 0);
      if (FX.buildings) { top.geometry = Buildings.steppingStone(31 + i * 12).geometry.translate(0, 0.4, 0); top.material = Buildings.material("stone"); }
      const ink = add(g, new THREE.Mesh(new THREE.CircleGeometry(FX.buildings ? 1.6 : 1.8, 16), new THREE.MeshBasicMaterial({ color: 0x0a0814, transparent: true, opacity: 0 })), 0, 0.32, 0);
      ink.rotation.x = -Math.PI / 2;
      group.add(put(g, st.s, st.l, 0));
      return { g, top, ink };
    });
    // the bridge across the river (the hero smashes it)
    const br = new THREE.Group();
    const bd = LAYOUT.bridge, len = bd.l1 - bd.l0;
    for (let k = 0; k < 8; k++) add(br, box(2.4, 0.25, len / 8 - 0.1, 0x8a6a40), 0, 0.2, -len / 2 + (k + 0.5) * len / 8);
    if (FX.buildings) br.add(Buildings.plankWay({ len, half: 1.2, y: 0.32, seed: 71 }));
    br.rotation.y = 0;
    const brh = new THREE.Group(); brh.add(br); br.rotation.y = Math.PI / 2;
    group.add(put(brh, bd.s, (bd.l0 + bd.l1) / 2, 0));
    S.bridgeMesh = brh;
    // the huts painted on trunks, their levers on the far bank, and the reflection of the real one
    S.huts = LAYOUT.huts.map((h, i) => {
      const g = new THREE.Group();
      add(g, cyl(2.5, 2.9, 14, 10, 0x4a3828), 0, 7, 0);
      const face = new THREE.Group(); face.position.set(0, 0, FX.buildings ? 2.86 : 2.55); g.add(face);
      if (FX.buildings) { const B = Buildings.maker(300 + i * 13); B.into(new THREE.Matrix4().makeTranslation(0, 0, 2.86), () => Buildings.hutFront(B)); Buildings.trunk({ B, r0: 2.9, r1: 2.5, h: 14, front: Math.PI / 2, wide: 0.72, seed: 300 + i }); g.add(B.mesh("bark", "hut detail")); }
      add(face, box(3.2, 2.6, 0.1, 0xc89a5a), 0, 2.3, 0);
      add(face, box(1.0, 1.6, 0.12, 0x5a3a22), 0, 1.6, 0.02);
      const roof = add(face, new THREE.Mesh(new THREE.ConeGeometry(2.4, 1.4, 4), Grain.surface(H.mat(0xa04030), "masonry")), 0, 4.2, -0.6); roof.rotation.y = Math.PI / 4;
      const win = add(face, box(0.7, 0.6, 0.12, i === LAYOUT.realHut ? 0xffd070 : 0x6a5a40, i === LAYOUT.realHut ? { emissive: 0xffa030, emissiveIntensity: 1.4 } : null), 1.0, 2.6, 0.03);
      group.add(put(g, LAYOUT.hutS + 1.2, h.l, terrainH(LAYOUT.hutS + 1.2, h.l) - 0.2));
      const lv = new THREE.Group();
      add(lv, box(0.6, 0.6, 0.6, 0x44444e), 0, 0.3, 0);
      const stick = new THREE.Group(); stick.position.y = 0.6; lv.add(stick);
      add(stick, cyl(0.07, 0.07, 1.3, 6, 0x333340), 0, 0.65, 0);
      add(stick, ball(0.22, 0xff4030, { emissive: 0xaa1000, emissiveIntensity: 0.5 }), 0, 1.3, 0);
      group.add(put(lv, LAYOUT.leverS, h.l, terrainH(LAYOUT.leverS, h.l)));
      colliders.push(g);
      return { g, lever: lv, stick, win, real: i === LAYOUT.realHut };
    });
    // the reflection: a warm glowing streak on the pond, in front of the real hut only
    const rh = LAYOUT.huts[LAYOUT.realHut];
    const refl = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 4.5), new THREE.MeshBasicMaterial({ color: 0xffc860, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    refl.rotation.x = -Math.PI / 2;
    const rhG = new THREE.Group(); rhG.add(refl);
    group.add(put(rhG, 97.5, rh.l, -0.62));
    S.reflection = refl;
    buildFerry();
    // the mushroom bed: big glowing mushrooms grow back after being picked
    S.bedShrooms = [];
    for (let k = 0; k < 5; k++) {
      const a = k / 5 * Math.PI * 2, s = LAYOUT.bed.s + Math.cos(a) * 2.6, l = LAYOUT.bed.l + Math.sin(a) * 3.4;
      const g = new THREE.Group();
      add(g, cyl(0.16, 0.2, 0.7, 8, 0xf0e8d8), 0, 0.35, 0);
      add(g, new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), H.mat(0x60ffd0, { emissive: 0x20d0a0, emissiveIntensity: 1.2, flatShading: false })), 0, 0.65, 0);
      group.add(put(g, s, l, terrainH(s, l)));
      S.bedShrooms.push({ g, s, l, t: 0, taken: false });
    }
    // the trunks in the arena
    S.trunkMeshes = LAYOUT.trunks.map(t => { const g = new THREE.Group(); add(g, cyl(1.4, 1.8, 12, 10, 0x4a3828), 0, 6, 0); if (FX.buildings) g.add(Buildings.trunk({ r0: 1.8, r1: 1.4, h: 12, ribs: 11, root: 0.7, seed: Math.round(t.s) })); group.add(put(g, t.s, t.l, terrainH(t.s, t.l) - 0.2)); colliders.push(g); return g; });
  }

  function buildFerry() {
    const raft = new THREE.Group();
    const width = 2 * fe.halfWidth, length = 2 * fe.halfLength;
    const boardCount = 8, spacing = length / boardCount;
    for (let k = 0; k < boardCount; k++) {
      const z = -fe.halfLength + (k + 0.5) * spacing;
      add(raft, box(width, 0.28, spacing - 0.04, k % 2 ? 0x8a6a40 : 0xc89a5a), 0, fe.deckY - 0.14, z);
    }
    for (const x of [-2.65, -1.35, 0, 1.35, 2.65]) {
      // Round log ends show above the ink, with two rope bands around each outer log.
      add(raft, cyl(0.44, 0.44, length, 10, 0x5a3a22), x, -0.36, 0).rotation.x = Math.PI / 2;
    }
    for (const x of [-2.65, 2.65]) {
      add(raft, box(0.28, 0.16, length - 0.12, 0x5a3a22), x, fe.deckY + 0.04, 0);
      for (const z of [-1.9, 1.9]) {
        add(raft, cyl(0.47, 0.47, 0.16, 10, 0xd7b17b), x, -0.36, z).rotation.x = Math.PI / 2;
        add(raft, box(0.4, 0.14, 0.16, 0xd7b17b), x, fe.deckY + 0.16, z);
      }
    }
    add(raft, box(0.62, 0.62, 0.55, 0x5a3a22), -2.65, fe.deckY + 0.31, 0);
    add(raft, box(0.69, 0.09, 0.62, 0xc89a5a), -2.65, fe.deckY + 0.66, 0);
    add(raft, box(0.24, 0.025, 0.065, 0x5a3a22), -2.65, fe.deckY + 0.72, 0);
    add(raft, cyl(0.09, 0.11, 2.2, 8, 0x5a3a22), 2.65, fe.deckY + 1.1, -1.55);
    add(raft, box(0.85, 0.48, 0.05, 0xd7b17b), 2.25, fe.deckY + 1.88, -1.55);
    if (FX.merge) mergeStatic([], raft);
    group.add(raft);
    S.raft = raft;

    // The docks meet the deck from raised, step-height approaches on both banks.
    const dockLength = 2.4, dockHalfWidth = 2.3, dockY = 0.26;
    const near = fe.s0 - fe.halfLength - dockLength / 2 + 0.12;
    const far = fe.s1 + fe.halfLength + dockLength / 2 - 0.12;
    for (const s of [near, far]) {
      const dock = new THREE.Group();
      add(dock, box(2 * dockHalfWidth, 0.3, dockLength, 0x7a5a36), 0, dockY - 0.15, 0);
      if (FX.buildings) dock.add(Buildings.plankWay({ len: dockLength, half: dockHalfWidth, y: dockY, seed: Math.round(s) }));
      group.add(put(dock, s, fe.l, 0));
      addSolid({ s0: s - dockLength / 2, s1: s + dockLength / 2,
        l0: fe.l - dockHalfWidth, l1: fe.l + dockHalfWidth, bottom: -0.15, top: dockY });
    }
  }

  // ---- coins ----
  const coins = [];
  function makeCoin(s, l, h) {
    const c = new THREE.Mesh(kitGeometry("coin", () => { const g = new THREE.CylinderGeometry(0.42, 0.42, 0.1, 16); g.rotateX(Math.PI / 2); return g; }), coinMat);
    const holder = new THREE.Group(); holder.add(c); c.position.y = 1.0;
    group.add(put(holder, s, l, h));
    coins.push({ s, l, h, holder, spin: c, taken: false });
  }
  function buildCoins() {
    for (const r of LAYOUT.roots) makeCoin(r.s, r.l + Math.sign(r.l) * 3.1, terrainH(r.s, r.l));   // behind each hollow root
    makeCoin(LAYOUT.stones[1].s, LAYOUT.stones[1].l, 0.3); makeCoin(LAYOUT.stones[3].s, LAYOUT.stones[3].l, 0.3);
    for (const c of LAYOUT.rootCoins) makeCoin(c[0], c[1], c[2] > 2 ? c[2] - 0.6 : terrainH(c[0], c[1]));
    // the high ones sit on root stumps
    for (const c of LAYOUT.rootCoins) if (c[2] > 2) { const g = new THREE.Group(); add(g, cyl(1.0, 1.2, c[2] - 0.6, 8, 0x4a3828), 0, (c[2] - 0.6) / 2, 0); group.add(put(g, c[0], c[1], terrainH(c[0], c[1]) - 0.05)); }
  }

  // ---- characters ----
  function withModel(id, parent, keep, opts) {
    const stand = new THREE.Group(); stand.name = "stand-in";
    for (const c of parent.children.slice()) if (!keep.includes(c)) stand.add(c);
    parent.add(stand);
    return Models.load(id, parent, stand, opts);
  }
  // the characters themselves are built in js/characters.js (original designs)
  function makeLuigiStand(o) { return Characters.brother(Object.assign({ height: 1.8, lantern: true, lit: true, carry: true }, o || {})).g; }
  function makeYoshiStand() { return Characters.dinosaur().g; }
  let luigiFoot = null, rider = null, riderSeat = null, riderDino = null, tongue = null, tongueCoin = null, yoshiNpc = null, toad = null, mario = null, squid = null, piranhas = [];
  let mb = null, mRest = null, mPrev = null, mPhase = 0, mMove = 0, mFist = 0;   // the painted hero's pose (poseMario)
  function buildCharacters() {
    // Luigi on foot (the player before the dinosaur comes)
    luigiFoot = new THREE.Group(); luigiFoot.add(makeLuigiStand());
    luigiFoot.model = withModel("luigi", luigiFoot, []);
    // the rider: the dinosaur with Luigi on his back; the tongue comes out of the snout
    rider = new THREE.Group();
    const y = new THREE.Group(); y.add(makeYoshiStand()); y.model = withModel("yoshi", y, []); rider.add(y); riderDino = y;
    const seat = new THREE.Group(); seat.position.set(0, 0.95, -0.35); seat.scale.setScalar(0.82); seat.add(makeLuigiStand({ sit: true })); rider.add(seat);
    seat.model = withModel("luigi", seat, []);
    riderSeat = seat;
    Characters.mount(seat, y);                 // the seat rises and falls with the dinosaur's steps
    tongue = Characters.tongue(y); rider.add(tongue.g);   // it comes out of the mouth, under the round nose
    tongueCoin = new THREE.Mesh(kitGeometry("coin", () => { const g = new THREE.CylinderGeometry(0.42, 0.42, 0.1, 16); g.rotateX(Math.PI / 2); return g; }), coinMat);
    tongueCoin.scale.setScalar(0.6); tongueCoin.position.z = 0.12; tongueCoin.visible = false; tongue.tip.add(tongueCoin);
    S.held = new THREE.Group(); S.held.position.set(0, 1.5, 1.25); S.held.visible = false;
    add(S.held, new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), H.mat(0x60ffd0, { emissive: 0x20d0a0, emissiveIntensity: 1.2 })), 0, 0, 0);
    rider.add(S.held);
    // the dinosaur waiting by the trail
    yoshiNpc = new THREE.Group(); yoshiNpc.add(makeYoshiStand()); yoshiNpc.model = withModel("yoshi", yoshiNpc, []); group.add(yoshiNpc);
    // the mushroom friend
    toad = new THREE.Group();
    toad.add(Characters.mushroomFriend().g); toad.model = withModel("toad", toad, []); group.add(toad);
    // the painted hero (same model as the player, tinted)
    mario = new THREE.Group();
    const mg = new THREE.Group(); add(mg, box(0.5, 0.7, 0.35, 0x2a2aa0), 0, 0.45, 0); add(mg, box(0.55, 0.5, 0.38, 0xd02020), 0, 1.0, 0); add(mg, ball(0.25, 0xffc79a), 0, 1.42, 0); add(mg, cyl(0.27, 0.27, 0.14, 12, 0xd02020), 0, 1.62, 0);
    mg.scale.setScalar(MARIO_HEIGHT / 1.69); // match the fitted model even before it loads
    S.standInPaint = mg.children.map(part => {
      part.material = part.material.clone();
      return { color: part.material.color, base: part.material.color.clone() };
    });
    mario.add(mg); mario.model = withModel("mario", mario, []); group.add(mario);
    S.marioFist = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    S.marioFist.position.set(0.4, 1.0, 0.5); mario.add(S.marioFist);
    // the ink squid
    squid = new THREE.Group();
    const sq = Characters.inkSquid().g;
    squid.add(sq); squid.body = sq; squid.model = withModel("blooper", squid, []); group.add(squid);
    S.inkBlob = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), new THREE.MeshBasicMaterial({ color: 0x0a0814 })); S.inkBlob.visible = false; group.add(S.inkBlob);
    // piranha plants
    piranhas = LAYOUT.piranhas.map(p => {
      const sn = Characters.swampSnapper();
      const mod = withModel("piranha", sn.stem, [sn.dazed]);
      group.add(sn.g);
      return { g: sn.g, stem: sn.stem, head: sn.head, dazed: sn.dazed, mod };
    });
  }

  function makeMaterials() {
    glowMat = Grain.surface(H.mat(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.45, flatShading: false }), "petals");
    coinMat = H.mat(0xffd84a, { emissive: 0xffa020, emissiveIntensity: 0.6, roughness: 0.3, metalness: 0.5, flatShading: false });
    footMat = new THREE.MeshBasicMaterial({ color: 0xc772ff, transparent: true, opacity: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
  }
  function buildFootprints() {
    const g = new THREE.CircleGeometry(0.22, 8); g.rotateX(-Math.PI / 2); g.scale(1, 1, 1.6);
    const list = [];
    for (let s = 2; s < 26; s += 1.2) list.push({ s, l: 0.6 * Math.sin(s * 0.5) + ((Math.round(s / 1.2) % 2) ? 0.3 : -0.3), h: terrainH(s, 0) + 0.04, k: 1, rot: 0 });
    const im = placeInstanced(g, footMat, list); im.userData.noCast = true;
  }

  function mergeStatic(keepRoots, root = group) {
    const keep = new Set(keepRoots), byMat = new Map(), victims = [];
    root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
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
    for (const c of root.children.slice()) walk(c);
    for (const v of victims) v.parent.remove(v);
    for (const [mat, geos] of byMat) {
      let n = 0; for (const g of geos) n += g.attributes.position.count;
      const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3);
      let k = 0;
      for (const g of geos) { pos.set(g.attributes.position.array, k * 3); if (g.attributes.normal) nrm.set(g.attributes.normal.array, k * 3); k += g.attributes.position.count; g.dispose(); }
      const bg = new THREE.BufferGeometry(); bg.setAttribute("position", new THREE.BufferAttribute(pos, 3)); bg.setAttribute("normal", new THREE.BufferAttribute(nrm, 3)); bg.computeBoundingSphere();
      root.add(new THREE.Mesh(bg, mat));
    }
  }

  function build(p, grp, helpers) {
    planet = p; group = grp; H = helpers;
    makeMaterials();
    buildStrip();
    for (const d of DITCH) for (const side of [-1, 1]) buildStrip(d, side);
    buildSurfaces();
    if (FX.jungle) buildSwamp(H.rng(5151));
    buildProps();
    buildCoins();
    buildFootprints();
    registerTrees(0.55, LAYOUT.edgeL + 2, coins);
    buildCharacters();
    const keep = [S.bridgeMesh, S.raft, S.held, yoshiNpc, toad, mario, squid, S.inkBlob]
      .concat(S.stoneMeshes.map(m => m.g), S.huts.map(h => h.g), S.huts.map(h => h.lever), S.bedShrooms.map(b => b.g), S.trunkMeshes, coins.map(c => c.holder), piranhas.map(p => p.g));
    if (FX.merge) mergeStatic(keep);
    if (FX.swampMist) buildMist();
  }

  // ============================================================
  // runtime
  // ============================================================
  function reset() {
    S.t = 0; S.splits = []; S.cp = 0; S.hints = {}; S.coins = 0; S.fell = false; poolHelp.reset(); hutHelp.reset();
    S.mistClearingAt = null;
    updateMist();
    S.mounted = false; S.holding = false; S.marioScene = "intro"; S.sceneT = 0;
    S.squid = { state: "idle", t: 0, target: -1, dead: false, h: 1.0 };
    S.inked = LAYOUT.stones.map(() => 0);
    S.piranha = LAYOUT.piranhas.map(() => ({ state: "idle", t: 0, dead: false, bs: 0, bl: 0 }));
    S.bridgeBroken = false; S.hutState = LAYOUT.huts.map(() => "closed"); S.toadFree = false; S.toadT = 0; S.toadSpoke = false; S.toadAt = null; S.toadBusy = false;
    S.ferry = { state: "dock", s: fe.s0, paid: false };
    S.fight = { state: "off", t: 0, cured: 0, ts: 0, tl: 0, s: LAYOUT.arena.s + 6, l: 0, ds: 0, dl: 0 };
    S.rescued = false; S.rescueT = 0; S.rescueCount = 0; S.wrongHuts = 0;
    for (const s of stoneSolids) s.gone = false;
    bridgeSolid.gone = false;
    for (const c of coins) { c.taken = false; c.holder.visible = true; }
    if (group) {
      S.bridgeMesh.visible = true;
      S.huts.forEach(h => { h.g.visible = true; h.stick.rotation.z = 0; });
      S.reflection.visible = true;
      S.bedShrooms.forEach(b => { b.taken = false; b.g.visible = true; });
      S.held.visible = false;
      placeAt(yoshiNpc, LAYOUT.yoshi.s, LAYOUT.yoshi.l, terrainH(LAYOUT.yoshi.s, LAYOUT.yoshi.l), LAYOUT.yoshi.s + 3, 0); yoshiNpc.visible = true;
      placeAt(toad, LAYOUT.hutS - 0.6, LAYOUT.huts[LAYOUT.realHut].l, 0, LAYOUT.hutS - 5, 0); toad.visible = false;
      placeAt(squid, LAYOUT.squid.s, LAYOUT.squid.l, 1, LAYOUT.squid.s, 0); squid.visible = true; squid.scale.setScalar(1);
      piranhas.forEach((p, i) => { placeAt(p.g, LAYOUT.piranhas[i].s, LAYOUT.piranhas[i].l, terrainH(LAYOUT.piranhas[i].s, LAYOUT.piranhas[i].l), LAYOUT.piranhas[i].s - 3, 0); p.g.visible = true; p.stem.rotation.x = 0; });
      placeAt(mario, 3, 2.5, terrainH(3, 2.5), 0, 0); mario.visible = true; mario.scale.setScalar(1);
      resetIntroPose();
      for (const st of S.stoneMeshes) st.ink.material.opacity = 0;
      S.inkBlob.visible = false;
      placeRaft();
    }
  }

  // ---- the painted hero: how much paint is left (3 = all over him, 0 = clean) ----
  let marioMats = null;
  const inkColor = new THREE.Color(0xa044ee);
  function tintMario(level) {
    const h = mario.model;
    const k = level / 3;
    if (!h.ready) {
      for (const { color, base } of S.standInPaint) color.copy(base).lerp(inkColor, k);
      return;
    }
    if (!marioMats) {
      marioMats = [];
      h.model.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); marioMats.push(o.material); } });
    }
    if (marioMats) for (const m of marioMats) {
      if (m.emissiveMap) { m.emissiveMap = null; m.needsUpdate = true; }
      if (m.emissive) { m.emissive.setHex(0x9a3cff); m.emissiveIntensity = 0.6 * k; }
      m.color.setRGB(1 - 0.45 * k, 1 - 0.65 * k, 1);
    }
  }
  // ---- the painted hero's pose: the file has no animation and loads in a T pose, so his arms
  // were spread out to the sides the whole star. The same bones and numbers as the player's walk
  // in index.html (updateAvatar): arms hanging, legs and arms swinging with his own speed, and
  // the right fist up while it glows (the bridge punch, the wind-up, the dash, stuck in a trunk).
  function poseMario(dt, intro) {
    const h = mario.model;
    if (!mario.visible || !h.ready) {
      mPrev = null;
      if (intro) {
        h.standIn.rotation.x = 0.44 * intro.hunch - 0.18 * intro.recoil;
        S.marioFist.position.set(-0.32, 0.96, 0.26);
      }
      return;
    }
    if (!mb) {
      mb = {}; mRest = {};
      h.model.traverse(o => { if (o.isBone) { mb[o.name] = o; mRest[o.name] = o.rotation.clone(); } });
    }
    const b = mb, r = mRest;
    // his speed from how far the level moved him this frame (a jump in place counts as standing)
    let sp = 0;
    if (mPrev && dt > 0) { sp = mario.position.distanceTo(mPrev) / dt; if (sp > 30) sp = 0; }
    mPrev = (mPrev || new THREE.Vector3()).copy(mario.position);
    const target = sp < 1 ? 0 : Math.min(1, sp / 8.5);
    mMove += (target - mMove) * Math.min(1, dt * 8);
    mPhase += dt * Math.PI * 2 * Math.max(sp, 0) / 2.6;
    const m = mMove, t = mPhase;
    const legSwing = Math.sin(t) * 0.7 * m, armSwing = Math.sin(t) * 1.0 * m;
    const kc = Math.cos(t), kneeL = (kc > 0 ? kc * kc : 0) * 1.1 * m, kneeR = (kc < 0 ? kc * kc : 0) * 1.1 * m;
    const hang = 0.87 - 0.12 * m, clav = 0.25;
    const elbowL = 0.5 + 0.25 * m + Math.max(0, -Math.sin(t)) * 0.5 * m;
    const elbowR = 0.5 + 0.25 * m + Math.max(0, Math.sin(t)) * 0.5 * m;
    const set = (n, x, y, z) => { if (b[n]) b[n].rotation.set(r[n].x + x, r[n].y + y, r[n].z + z); };
    set("LegL_03", 0, 0, -legSwing); set("LegR_06", 0, 0, -legSwing);
    set("KneeL_04", 0, 0, kneeL); set("KneeR_07", 0, 0, -kneeR);
    set("FootL_05", 0, 0, -kneeL * 0.4); set("FootR_08", 0, 0, -kneeR * 0.4);
    set("ShoulderL_017", 0, clav, 0); set("ShoulderR_025", 0, -clav, 0);
    set("ArmL_018", armSwing, hang, 0); set("ArmR_026", -armSwing, -hang, 0);
    set("ElbowL_019", 0, 0, -elbowL); set("ElbowR_027", 0, 0, elbowR);
    set("Spine1_09", 0.09 * m, 0, 0);
    set("Head_011", 0, 0, 0);
    const f = S.fight;
    if (f.state === "rising") {
      // Pull both fists in, then throw the shoulders back as he roars.
      const tense = smooth(0.25, 0.95, f.t), roar = band(f.t, 1.2, 1.9, 0.28);
      set("Spine1_09", 0.28 * tense - 0.46 * roar, 0, 0);
      set("Head_011", -0.12 * tense - 0.25 * roar, 0, 0);
      set("ArmL_018", 0.35 * tense, 0.87 - 0.36 * roar, 0);
      set("ArmR_026", 0.35 * tense, -0.87 + 0.36 * roar, 0);
      set("ElbowL_019", 0, 0, -0.5 - 0.75 * tense);
      set("ElbowR_027", 0, 0, 0.5 + 0.75 * tense);
    }
    // the glowing fist: the right arm goes out in front (the player's punch pose, PUNCH_ARM)
    const glow = intro ? 0 : S.marioFist.material.opacity;
    const stuck = S.marioScene === "fight" && S.fight.state === "stuck";
    mFist += ((stuck ? 1 : glow > 0.05 ? Math.min(1, glow / 0.6) : 0) - mFist) * Math.min(1, dt * 12);
    if (mFist > 0.001 && b.ShoulderR_025) {
      const e = mFist, R = b.ShoulderR_025, a = b.ArmR_026, el = b.ElbowR_027;
      R.rotation.x += (r.ShoulderR_025.x + 1.5 - R.rotation.x) * e;
      R.rotation.y += (r.ShoulderR_025.y - 0.05 - R.rotation.y) * e;
      R.rotation.z += (r.ShoulderR_025.z - R.rotation.z) * e;
      if (a) a.rotation.set(a.rotation.x + (r.ArmR_026.x - a.rotation.x) * e, a.rotation.y + (r.ArmR_026.y - a.rotation.y) * e, a.rotation.z + (r.ArmR_026.z - a.rotation.z) * e);
      if (el) el.rotation.z += (r.ElbowR_027.z - el.rotation.z) * e;
    }
    if (intro) {
      const { hunch, inspect, wipe, recoil, warn } = intro;
      set("Spine1_09", 0.09 * m + 0.52 * hunch - 0.19 * recoil + 0.17 * warn, 0, 0);
      set("Spine2_010", 0.24 * wipe, 0, 0);
      set("Head_011", 0.18 * wipe, 0, -0.37 * inspect + 0.12 * recoil);
      set("LegL_03", 0, 0, -legSwing - 0.46 * hunch);
      set("LegR_06", 0, 0, -legSwing - 0.22 * hunch);
      set("KneeL_04", 0, 0, kneeL + 0.62 * hunch);
      set("KneeR_07", 0, 0, -kneeR - 0.43 * hunch);
      set("ShoulderR_025", 0.67 * inspect + 0.7 * recoil + 1.15 * warn, -clav, 0);
      set("ArmR_026", -armSwing - 0.55 * inspect, -hang + 0.24 * inspect + 0.55 * warn, 0);
      set("ElbowR_027", 0, 0, elbowR + 0.91 * inspect - 0.29 * recoil);
      set("ShoulderL_017", -0.76 * wipe + 0.34 * recoil, clav, 0);
      set("ArmL_018", armSwing - 0.62 * wipe, hang - 0.32 * wipe, 0);
      set("ElbowL_019", 0, 0, -elbowL - 0.95 * wipe);
    } else {
      set("Spine2_010", 0, 0, 0);
      set("Head_011", 0, 0, 0);
    }
    // the glow sits on that fist (it used to float at a fixed spot on his left side)
    if (b.HandR_028) {
      b.HandR_028.updateWorldMatrix(true, false);
      S.marioFist.position.copy(mario.worldToLocal(b.HandR_028.getWorldPosition(_fistAt)));
    }
  }
  const _fistAt = new THREE.Vector3();

  const INTRO = { inspect: 2.6, turn: 5.2, run: 7.65, duration: 10.2 };
  const introCaption = t => t < INTRO.inspect ? "לואיג׳י: מריו! אתה בסדר? תגיד משהו!"
    : t < INTRO.turn ? "מריו: היד שלי לא שומעת בקולי… תתרחק!"
    : t < INTRO.run ? "מריו: אני לא מכיר אותך! אל תתקרב!"
    : "לואיג׳י: מריו, חכה! אני אמצא דרך לעזור לך!";

  function resetIntroPose() {
    luigiFoot.rotation.x = 0;
    mario.model.standIn.rotation.x = 0;
    S.marioFist.material.color.setHex(0xffa040);
    S.marioFist.material.opacity = 0;
    S.marioFist.scale.setScalar(1);
    footMat.opacity = 0.7;
    mFist = mMove = mPhase = 0;
    mPrev = null;
  }

  function endIntro() {
    resetIntroPose();
    S.marioScene = "away";
    mario.visible = false;
  }

  function playIntro(ctx, hs, hl) {
    let lastT = 0;
    const height = terrainH(3, 2.5);
    const face = worldPos(3, 2.5, height);
    const portrait = ctx.viewAspect() < 1;
    const started = ctx.scene("swamp-curse", {
      score: "curse", heading: "כוכב 3 · ביצת הדיו", text: introCaption(0), caption: introCaption,
      color: "violet", duration: INTRO.duration, pauseWorld: true,
      start() {
        ctx.facePlayer(face);
        footMat.opacity = 0;
        S.marioFist.material.color.setHex(0xb050ff);
      },
      progress(k) {
        const t = k * INTRO.duration;
        const stumble = 1 - smooth(0, 0.8, t);
        const hunch = smooth(0.15, 0.8, t) * (1 - smooth(4.25, 5.6, t));
        const inspect = smooth(0.8, 2.45, t) * (1 - smooth(4.5, 5.6, t));
        const wipe = (0.7 + 0.3 * Math.sin(t * 11)) * smooth(2.5, 2.95, t) * (1 - smooth(3.75, 4.25, t));
        const recoil = Math.sin(Math.PI * smooth(5.05, 6.7, t));
        const warn = smooth(5.8, 6.55, t) * (1 - smooth(7.1, 7.78, t));
        const run = smooth(INTRO.run, INTRO.duration, t);
        const s = 3 + 1.15 * stumble + 19 * run, l = 2.5 * (1 - smooth(0, 0.27, run));
        const turn = smooth(7.1, 7.85, t);
        const forward = worldPos(s + 1, l, 0).sub(worldPos(s, l, 0));
        const lookAtBrother = worldPos(hs, hl, 0).sub(worldPos(s, l, 0));
        const up = dirAt(s, l);
        const turnYaw = Math.atan2(up.dot(lookAtBrother.clone().cross(forward)), lookAtBrother.dot(forward));
        placeAt(mario, s, l, terrainH(s, l) + 0.53 * stumble - 0.2 * hunch,
          hs, hl);
        mario.rotateY(turnYaw * turn + 0.11 * recoil * Math.sin(t * 15));

        const paint = smooth(1.7, 5.5, t);
        tintMario(0.28 + 2.72 * paint);
        poseMario(t - lastT, { hunch, inspect, wipe, recoil, warn });
        S.marioFist.scale.setScalar(0.57 + 0.25 * inspect);
        S.marioFist.material.opacity = 0.68 * (1 - paint);
        luigiFoot.rotation.x = -0.19 * recoil;
        footMat.opacity = 0.7 * smooth(INTRO.run, INTRO.duration - 0.5, t);

        if (lastT < 0.84 && t >= 0.84) {
          ctx.Audio.effect("step", { pos: face, surface: "mud", mass: 1, force: 0.9 });
          Dust.land(face, dirAt(3, 2.5), "mud", 9, 1.2);
        }
        if (lastT < 4.3 && t >= 4.3) ctx.cue("tension");
        lastT = t;
      },
      frame(_k, t, reduced) {
        const head = mario.getWorldPosition(new V3()).addScaledVector(dirAt(3, 2.5), 1.31);
        if (t < INTRO.turn) {
          const close = t >= INTRO.inspect;
          const push = reduced ? 0 : smooth(close ? INTRO.inspect : 0, close ? INTRO.turn : INTRO.inspect, t);
          if (close) head.addScaledVector(dirAt(3, 2.5), -0.27);
          return { ...ctx.subjectFrame(head, (close ? 2.65 : 4.7) - 0.48 * push, 0.42, close ? 0.65 : 1.45), cut: true };
        }
        const running = t >= INTRO.run;
        const look = running ? worldPos(6, 0.8, 1.28) : head.lerp(ctx.P.pos, portrait ? 0.38 : 0.46);
        if (!running) look.addScaledVector(dirAt(3, 2.5), 0.42);
        const pos = running ? worldPos(-4.8, -2.5, 2.75)
          : worldPos(portrait ? -4.2 : 0.2, portrait ? -5.5 : -4.2, 2.15);
        return { pos, look, cut: true };
      },
      finish() {
        endIntro();
        ctx.teleport(ctx.P.pos, worldPos(15, 0, 0).sub(ctx.P.pos));
      }
    });
    if (!started) endIntro();
    return started;
  }

  function arrival(ctx) {
    const { s, l } = coordsAt(ctx.P.pos);
    return S.marioScene === "intro" && playIntro(ctx, s, l);
  }

  function updateMarioScenes(dt, P, ctx, hs, hl) {
    S.sceneT += dt;
    const t = S.sceneT;
    if (S.marioScene === "intro") {
      playIntro(ctx, hs, hl);
      return;
    } else if (S.marioScene === "away") {
      if (hs > 66 && !S.bridgeBroken) { S.marioScene = "bridge"; S.sceneT = 0; mario.visible = true; }
    } else if (S.marioScene === "bridge") {           // across the river he smashes the bridge
      const bk = LAYOUT.heroBank;
      placeAt(mario, bk.s, bk.l - Math.min(2, t), 0, LAYOUT.bridge.s, LAYOUT.bridge.l1);
      S.marioFist.material.opacity = t > 0.6 && t < 1.6 ? 0.8 : 0;
      if (t > 1.6 && !S.bridgeBroken) {
        S.bridgeBroken = true; bridgeSolid.gone = true; S.bridgeMesh.visible = false;
        ctx.Audio.boom(); ctx.shake(0.25);
        ctx.Particles.spawn(worldPos(LAYOUT.bridge.s, 26, 0.5), 0x8a6a40, 30, 5);
        GameFx.debris(worldPos(LAYOUT.bridge.s, 26, 0.8), 0x8a6a40, 16, 6, 1.2);
        ctx.toast("מריו ריסק את הגשר!", 2200);
        ctx.hint("זה אגרוף העוצמה שלו… הוא לא מזהה אותך.\nתמשיך לעקוב אחריו, לואיג׳י.", 6000);
        ctx.scene("bridge-break", {
          score: "danger", heading: "הגשר קרס", text: "מצאו דרך אחרת לעבור",
          color: "violet", duration: 1.3,
          frame: () => ({ pos: worldPos(bk.s - 6, bk.l - 5, 4), look: worldPos(bk.s, bk.l - 2, 1) })
        });
      }
      if (t > 3.6) { mario.visible = false; S.marioScene = "waiting"; }
    } else if (S.marioScene === "waiting") {
      if (S.ferry.state === "arrived" && hs > raftSolid.s1 && ctx.grounded) {
        S.marioScene = "fight"; S.fight.state = "prowl"; S.fight.t = 0;
        S.mistClearingAt = S.t;
        mario.visible = true; split("fight"); ctx.toast("מריו!", 1800);
        ctx.scene("swamp-standoff", {
          score: "danger", heading: "תחת הכישוף", text: "משכו אותו אל אחד העצים",
          color: "violet", duration: 1.3, pauseWorld: true,
          frame: () => ctx.subjectFrame(worldPos(S.fight.s, S.fight.l, terrainH(S.fight.s, S.fight.l) + 1.1))
        });
        ctx.hint("עמדו לפני גזע עץ. כשמריו מסתער, קפצו הצידה!\nתפסו פטרייה זוהרת מהערוגה בעזרת הלשון של יושי ותנו אותה למריו.", 9000); }
    }
    const f = S.fight;
    tintMario(S.rescued ? 0 : Math.max(0, 3 - f.cured) + (f.cured === 1 ? (mario.scale.x - 1) / (GIANT_SCALE - 1) : 0));
  }

  // ---- the fight: dodge in front of a trunk, feed him mushrooms while his fist is stuck ----
  function beginCharge(f, giant) {
    const d = Math.hypot(f.ts - f.s, f.tl - f.l) || 1;
    f.state = "dash"; f.t = 0;
    f.ds = (f.ts - f.s) / d; f.dl = (f.tl - f.l) / d;
    f.left = d + 0.8;
    const endS = f.s + f.ds * f.left, endL = f.l + f.dl * f.left;
    f.trunk = LAYOUT.trunks.find(t => Math.hypot(t.s - endS, t.l - endL) < 2.9);
    if (giant && f.trunk) {
      // Stop his body short of the bark so only the giant fist reaches the trunk.
      const along = (f.trunk.s - f.s) * f.ds + (f.trunk.l - f.l) * f.dl;
      f.left = Math.max(0, Math.min(f.left, along - 4.3));
    }
  }
  function updateFight(dt, ctx, hs, hl, hh) {
    const f = S.fight;
    if (S.marioScene !== "fight") return;
    f.t += dt;
    const A = LAYOUT.arena;
    const giant = f.cured > 0;
    const charge = giant ? GIANT_CHARGE : CHARGE;
    const ground = terrainH(f.s, f.l);
    if (f.state === "fallen") {
      const fall = smooth(0, FALL_TIME, f.t);
      f.s = f.fallFrom.s + (f.fallTo.s - f.fallFrom.s) * fall;
      f.l = f.fallFrom.l + (f.fallTo.l - f.fallFrom.l) * fall;
      placeAt(mario, f.s, f.l, terrainH(f.s, f.l) + 0.12 * fall, f.trunk.s, f.trunk.l);
      mario.rotateX(-Math.PI / 2 * fall);
      if (f.t >= FALL_TIME && f.t - dt < FALL_TIME) {
        const at = worldPos(f.s, f.l, terrainH(f.s, f.l));
        ctx.Audio.effect("land", { pos: at, force: 0.8, surface: "mud" }); ctx.shake(0.12);
        ctx.Particles.spawn(at, 0x7b528c, 12, 2);
      }
      if (f.t >= FALL_TIME + DOWN_TIME) {
        f.state = "rising"; f.t -= FALL_TIME + DOWN_TIME;
        f.riseFrom = { s: f.s, l: f.l };
        S.marioFist.material.color.setHex(0xcb60ff);
        ctx.Audio.tone(90, 1.3, "sawtooth", 0.15, 230);
        ctx.toast("הדיו נלחם בחזרה!", 2200);
      }
    } else if (f.state === "rising") {
      const up = smooth(0, 0.85, f.t), growth = smooth(0.32, RISE_TIME - 0.25, f.t);
      const clear = smooth(0.5, 1.65, f.t);
      f.s = f.riseFrom.s + (A.s - f.riseFrom.s) * clear;
      f.l = f.riseFrom.l + (A.l - f.riseFrom.l) * clear;
      mario.scale.setScalar(1 + (GIANT_SCALE - 1) * growth);
      const riseGround = terrainH(f.s, f.l);
      placeAt(mario, f.s, f.l, riseGround + 0.12 * (1 - up), f.trunk.s, f.trunk.l);
      mario.rotateX(-Math.PI / 2 * (1 - up));
      mario.rotateY(Math.PI * smooth(0.85, 1.65, f.t));
      if (f.t >= RISE_TIME) {
        f.state = "prowl"; f.t = 0;
        const at = worldPos(f.s, f.l, riseGround + 0.3);
        ctx.Audio.effect("stomp", { pos: at, force: 1.2 }); ctx.shake(0.24);
        ctx.Particles.spawn(at, 0xbc63ff, 32, 6);
      }
    } else if (f.state === "prowl") {
      const a = S.t * 0.6, ts = A.s + Math.cos(a) * (giant ? 2.6 : 5), tl = A.l + Math.sin(a) * (giant ? 2.4 : 6);
      f.s += (ts - f.s) * Math.min(1, dt * 1.5); f.l += (tl - f.l) * Math.min(1, dt * 1.5);
      placeAt(mario, f.s, f.l, terrainH(f.s, f.l), hs, hl);
      if (f.t >= charge.prowl) { f.state = "windup"; f.t = 0; ctx.Audio.tone(giant ? 100 : 140, 0.6, "sawtooth", 0.12, 260); }
    } else if (f.state === "windup") {                 // his fist glows; he locks onto where Luigi stands
      f.ts = hs; f.tl = hl;
      placeAt(mario, f.s, f.l, ground, f.ts, f.tl);
      S.marioFist.material.opacity = 0.3 + 0.6 * Math.min(1, f.t / charge.windup);
      if (f.t >= charge.windup) beginCharge(f, giant);
    } else if (f.state === "dash") {
      const step = Math.min(f.left, charge.speed * dt); f.left -= step;
      f.s += f.ds * step; f.l += f.dl * step;
      placeAt(mario, f.s, f.l, terrainH(f.s, f.l), f.s + f.ds, f.l + f.dl);
      if (Math.hypot(hs - f.s, hl - f.l) < charge.hit && hh - terrainH(hs, hl) < charge.hitHeight) {
        ctx.hurt(GameShared.projectTangent(localPos(hs, hl, 0).sub(localPos(f.s, f.l, 0)), dirAt(hs, hl)));
        f.state = "stumble"; f.t = 0; S.marioFist.material.opacity = 0;
      } else if (f.left <= 0) {
        const trunk = f.trunk;
        S.marioFist.material.opacity = 0;
        if (trunk) {                                   // the fist goes into the trunk and stays there
          f.state = "stuck"; f.t = 0; f.trunk = trunk;
          ctx.Audio.effect("wall", { pos: worldPos(trunk.s, trunk.l, 1.2), force: 1.3, surface: "wood" }); ctx.shake(0.3);
          ctx.Particles.spawn(worldPos(trunk.s, trunk.l, 1.2), 0x8a6a40, 24, 4);
          once("stuck", ctx, S.holding ? "האגרוף שלו נתקע! מהר, תנו לו את הפטרייה!" : "האגרוף שלו נתקע! תפסו פטרייה זוהרת מהערוגה בעזרת הלשון של יושי.");
        } else { f.state = "stumble"; f.t = 0; once("noTrunk", ctx, "הוא פספס והמשיך הלאה.\nעמדו ממש מול גזע וקפצו הצידה כשהוא מסתער."); }
      }
    } else if (f.state === "stuck") {
      placeAt(mario, f.s, f.l, terrainH(f.s, f.l), f.trunk.s, f.trunk.l);
      mario.position.addScaledVector(mario.position.clone().normalize(), Math.sin(f.t * 30) * 0.03);
      if (S.holding && Math.hypot(hs - f.s, hl - f.l) < (giant ? 3.3 : 2.6)) feedMario(ctx);
      else if (f.t >= charge.stuck) { f.state = "prowl"; f.t = 0; }
    } else if (f.state === "stumble") {
      if (f.t > 1.0) { f.state = "prowl"; f.t = 0; }
    } else if (f.state === "cured") {
      placeAt(mario, f.s, f.l, ground, hs, hl);
      if (f.t > 1.2) { f.state = "prowl"; f.t = 0; }
    } else if (f.state === "shrinking") {
      mario.scale.setScalar(1 + (GIANT_SCALE - 1) * (1 - smooth(0, SHRINK_TIME, f.t)));
      placeAt(mario, f.s, f.l, ground, hs, hl);
      if (f.t >= SHRINK_TIME) startRescue(ctx);
    }
  }
  function feedMario(ctx) {
    const f = S.fight;
    S.holding = false; S.held.visible = false;
    f.cured++; f.t = 0;
    Crew.event("beat");
    ctx.Audio.collect(); ctx.Particles.spawn(worldPos(f.s, f.l, 1.4), 0x60ffd0, 30, 4);
    ctx.cue("heal");
    if (f.cured === 1) {
      f.state = "fallen";
      f.fallFrom = { s: f.s, l: f.l };
      const ds = LAYOUT.arena.s - f.trunk.s, dl = LAYOUT.arena.l - f.trunk.l;
      const recoil = Math.max(2.5, Math.hypot(f.s - f.trunk.s, f.l - f.trunk.l)) / Math.hypot(ds, dl);
      f.fallTo = { s: f.trunk.s + ds * recoil, l: f.trunk.l + dl * recoil };
      ctx.hint("");
      ctx.toast("הפטרייה הפילה אותו!", 2500);
    } else if (f.cured === 2) {
      f.state = "cured";
      ctx.toast("כמעט! כבר רואים שוב את הכובע האדום שלו!", 2000);
    } else {
      f.state = "shrinking";
    }
  }
  function startRescue(ctx) {
    Crew.event("won");
    S.rescued = true; S.rescueT = 0; S.rescueCount++; S.fight.state = "done"; S.marioScene = "rescued";
    env.P.painted = false;
    split("rescue");
    if (!ctx.scene("spell-lifted", {
      score: "reunion", heading: "הכישוף מתפוגג", text: "מריו מזהה את אחיו",
      color: "green", flash: true, duration: 2.1, slow: [0.5, 0.35],
      frame: k => {
        const f = S.fight;
        const hero = worldPos(f.s, f.l, terrainH(f.s, f.l) + 1.15);
        const riderHead = ctx.P.pos.clone().addScaledVector(ctx.P.up, 1.9);
        const look = hero.clone().lerp(riderHead, 0.5);
        const up = look.clone().sub(center).normalize();
        const side = worldPos(f.s - 1, f.l - 1, terrainH(f.s, f.l)).sub(hero).projectOnPlane(up).normalize();
        side.applyAxisAngle(up, 0.30 * (k - 0.5));
        const radius = Math.max(5.5, hero.distanceTo(riderHead) * Math.max(1.7, 1.2 / ctx.viewAspect()));
        return { pos: look.clone().addScaledVector(side, radius).addScaledVector(up, 1.8), look };
      }
    })) ctx.Audio.victory();
    else Characters.cheer();
    ctx.toast("מריו: ״לואיג׳י! ומה אתה עושה על יושי?!״", 3000);
    ctx.hint("מריו מזהה את אחיו ולוקח את ידו.\nהשער פתוח!", 7000);
    ctx.revealGate(false);
  }

  // ---- the ink squid: it puffs up, then spits ink on the stone ahead of the dinosaur ----
  function updateSquid(dt, P, ctx, hs, hl, hh) {
    const q = S.squid;
    for (let i = 0; i < S.inked.length; i++) {
      if (S.inked[i] > 0) { S.inked[i] -= dt; if (S.inked[i] <= 0) { stoneSolids[i].gone = false; } }
      S.stoneMeshes[i].ink.material.opacity = S.inked[i] > 0 ? 0.92 : 0;
      S.stoneMeshes[i].top.position.y = -0.4 - (S.inked[i] > 0 ? 0.5 : 0);
    }
    if (q.dead) { q.t += dt; squid.scale.setScalar(Math.max(0.01, 1 - q.t * 2)); if (q.t > 0.5) squid.visible = false; return; }
    q.t += dt;
    const bob = 1.0 + Math.sin(S.t * 2) * 0.3;
    placeAt(squid, LAYOUT.squid.s, LAYOUT.squid.l, bob, hs, hl);
    const near = hs > 40 && hs < 64;
    if (q.state === "idle") {
      squid.body.scale.setScalar(1);
      if (near && q.t > 2.2) {
        // the next stone ahead of the dinosaur
        const i = LAYOUT.stones.findIndex(st => st.s > hs + 1.5);
        if (i >= 0 && S.inked[i] <= 0) { q.state = "puff"; q.t = 0; q.target = i; }
      }
    } else if (q.state === "puff") {                     // the warning: it swells and the stone darkens
      squid.body.scale.setScalar(1 + 0.35 * Math.sin(q.t / 0.8 * Math.PI / 2));
      S.stoneMeshes[q.target].ink.material.opacity = 0.25 * Math.abs(Math.sin(q.t * 12));
      if (q.t > 0.8) { q.state = "spit"; q.t = 0; S.inkBlob.visible = true; ctx.Audio.tone(240, 0.2, "sine", 0.12, 120); }
    } else if (q.state === "spit") {
      const st = LAYOUT.stones[q.target], k = Math.min(1, q.t / 0.5);
      S.inkBlob.position.copy(localPos(LAYOUT.squid.s, LAYOUT.squid.l, bob + 1.2)).lerp(localPos(st.s, st.l, 0.4), k).addScaledVector(localPos(st.s, st.l, 0).normalize(), Math.sin(k * Math.PI) * 2.5);
      if (k >= 1) {
        S.inkBlob.visible = false; q.state = "idle"; q.t = 0;
        S.inked[q.target] = 3.5; stoneSolids[q.target].gone = true;
        ctx.Particles.spawn(worldPos(st.s, st.l, 0.4), 0x2a2040, 16, 3);
        once("ink", ctx, "הדיונון כיסה את האבן בדיו והיא שקעה!\nחכו שהיא תצוף שוב או תפסו את הדיונון בלשון של יושי.");
      }
    }
  }

  // ---- piranha plants: the stem bends back before the bite ----
  function updatePiranhas(dt, P, ctx, hs, hl, hh) {
    LAYOUT.piranhas.forEach((pp, i) => {
      const st = S.piranha[i], pl = piranhas[i];
      if (st.dead) { st.t += dt; pl.g.scale.setScalar(Math.max(0.01, 1 - st.t * 2)); if (st.t > 0.5) pl.g.visible = false; return; }
      st.t += dt;
      const d = Math.hypot(hs - pp.s, hl - pp.l);
      const base = terrainH(pp.s, pp.l);
      placeAt(pl.g, pp.s, pp.l, base, hs, hl);
      if (st.state === "idle") {
        pl.stem.rotation.x = Math.sin(S.t * 2 + i) * 0.12;
        if (d < 4.6 && hh - base < 2.5) { st.state = "bend"; st.t = 0; once("piranha", ctx, "הגבעול מתכופף לאחור… הצמח עומד לנשוך! התרחקו."); }
      } else if (st.state === "bend") {                    // the telegraph
        pl.stem.rotation.x = -0.75 * smooth(0, 0.7, st.t);
        if (st.t > 0.7) { st.state = "bite"; st.t = 0; st.bs = hs; st.bl = hl; ctx.Audio.tone(500, 0.12, "square", 0.12); }
      } else if (st.state === "bite") {
        pl.stem.rotation.x = -0.75 + 2.1 * smooth(0, 0.18, st.t);
        if (st.t > 0.18 && !st.hit) {
          st.hit = true;
          if (d < 2.6 && hh - base < 2) ctx.hurt(GameShared.projectTangent(localPos(hs, hl, 0).sub(localPos(pp.s, pp.l, 0)), dirAt(hs, hl)), "sting");
          else once("piranhaMiss", ctx, "הוא פספס והראש שלו נתקע באדמה! עכשיו תפסו אותו בלשון של יושי.");
        }
        if (st.t > 0.3) { st.state = "stuck"; st.t = 0; st.hit = false; }
      } else if (st.state === "stuck") {
        pl.stem.rotation.x = 1.35;
        if (pl.dazed) pl.dazed.visible = st.t > 0.1 && st.t < 1.5;
        if (st.t > 1.6) { st.state = "idle"; st.t = 0; }
      }
    });
  }

  // ---- the tongue (the punch button while riding) ----
  const TONGUE = 8.5;   // long enough to reach the levers across the pond from its bank
  function mouth(P) { const up = P.up; return P.pos.clone().addScaledVector(up, 1.45).sub(center); }
  function aim(P, dir, up) {
    if (!S.mounted) return dir;
    const m = mouth(P);
    let best = null, bestD = TONGUE + 0.5;
    const consider = (local, ok) => {
      if (!ok) return;
      const d = local.distanceTo(m); if (d >= bestD) return;
      const to = GameShared.projectTangent(local.clone().sub(m), up);
      if (to.dot(dir) < 0.3) return;
      best = to; bestD = d;
    };
    for (const c of coins) if (!c.taken) consider(localPos(c.s, c.l, c.h + 1), true);
    S.huts.forEach((h, i) => consider(localPos(LAYOUT.leverS, LAYOUT.huts[i].l, 1.4), S.hutState[i] === "closed"));
    S.bedShrooms.forEach(b => consider(localPos(b.s, b.l, terrainH(b.s, b.l) + 0.6), !b.taken && !S.holding));
    consider(localPos(LAYOUT.squid.s, LAYOUT.squid.l, 1.4), !S.squid.dead);
    LAYOUT.piranhas.forEach((pp, i) => consider(localPos(pp.s, pp.l, 0.6), !S.piranha[i].dead));
    return best || dir;
  }
  function punchHit(P, fwd, up) {
    if (!S.mounted) return 0;
    const cands = targets(P, fwd);
    if (cands.length && isFinite(cands[0].d)) { cands[0].go(); return 1; }
    return 0;
  }
  // what the tongue can grab along fwd, the closest first (d: distance from the mouth)
  function targets(P, fwd) {
    const ctx = env, m = mouth(P);
    // everything within reach along the tongue: the closest thing it touches is what it grabs
    let lastP = null;
    const reach = (local, r) => {
      lastP = local;
      const v = local.clone().sub(m), along = v.dot(fwd);
      if (along < 0 || along > TONGUE) return Infinity;
      const off = v.clone().addScaledVector(fwd, -along).length();
      return off < (r || 1.4) ? along : Infinity;
    };
    const cands = [], push = cands.push.bind(cands);
    cands.push = (c) => { c.p = lastP; return push(c); };   // each one keeps where it is (p), for the tongue to aim at
    for (const c of coins) if (!c.taken) cands.push({ d: reach(localPos(c.s, c.l, c.h + 1), 2.6), go: () => takeCoin(c, ctx) });
    S.huts.forEach((h, i) => { if (S.hutState[i] === "closed") cands.push({ d: reach(localPos(LAYOUT.leverS, LAYOUT.huts[i].l, 1.4), 1.6), go: () => pullLever(i, ctx) }); });
    S.bedShrooms.forEach(b => { if (!b.taken && !S.holding) cands.push({ d: reach(localPos(b.s, b.l, terrainH(b.s, b.l) + 0.6), 1.6), go: () => pickShroom(b, ctx) }); });
    if (!S.squid.dead) cands.push({ d: reach(localPos(LAYOUT.squid.s, LAYOUT.squid.l, 1.4), 1.8), go: () => { S.squid.dead = true; S.squid.t = 0; Crew.event("beat"); if (!ctx.cue("pop")) ctx.Audio.collect(); ctx.toast("גלופ! יושי בלע את הדיונון.", 1500); } });
    LAYOUT.piranhas.forEach((pp, i) => {
      const st = S.piranha[i]; if (st.dead) return;
      cands.push({ d: reach(localPos(pp.s, pp.l, 0.6), 1.8), go: () => {
        if (st.state === "stuck") { st.dead = true; st.t = 0; Crew.event("beat"); if (!ctx.cue("pop")) ctx.Audio.collect(); ctx.Particles.spawn(worldPos(pp.s, pp.l, 0.6), 0x3a9a3a, 16, 3); }
        else { ctx.Audio.tone(900, 0.08, "square", 0.1); once("piranhaTongue", ctx, "חכו עד שהוא ינסה לנשוך ויפספס."); }
      } });
    });
    const f = S.fight;
    if (S.holding && f.state === "stuck") cands.push({ d: reach(localPos(f.s, f.l, terrainH(f.s, f.l) + 1.2), 1.8), go: () => feedMario(ctx) });
    cands.sort((a, b) => a.d - b.d);
    return cands;
  }
  function takeCoin(c, ctx) {
    c.taken = true; c.holder.visible = false; S.coins++;
    if (S.lick) S.lick.carry = true;           // the coin rides back into the mouth on the tip
    env.P.coins = (env.P.coins || 0) + 1;
    ctx.Audio.collect();
    ctx.Particles.spawn(worldPos(c.s, c.l, c.h + 1), 0xffd84a, 8, 2.5);
    if (env.P.coins % 10 === 0 && env.P.health < 3) { env.P.health++; ctx.cue("heart"); ctx.toast("10 מטבעות החזירו לכם לב!", 1600); }
    env.refreshHud && env.refreshHud();
  }
  function pullLever(i, ctx) {
    const h = S.huts[i];
    h.stick.rotation.z = 0.9;
    ctx.Audio.effect("lever", { pos: worldPos(LAYOUT.leverS, LAYOUT.huts[i].l, 1) });
    if (h.real) {
      S.hutState[i] = "open"; S.toadFree = true; S.toadT = 0; Crew.event("freed");
      if (!ctx.scene("true-hut", {
        score: "solve", heading: "ההשתקפות הובילה לבקתה האמיתית", text: "הבקתה נפתחת",
        color: "green", duration: 1.25,
        frame: () => ctx.subjectFrame(worldPos(LAYOUT.hutS + 1, LAYOUT.huts[i].l, 1.5), 5.4, 1.5, -1.8)
      })) ctx.Audio.gate();
      ctx.toast("הדלת נפתחת!", 1800);
      split("toad");
    } else {                                    // a painted fake: the paint runs off and the trunk is bare
      S.hutState[i] = "fake"; S.wrongHuts++; Crew.event("wrong");
      if (!ctx.cue("wrong")) ctx.Audio.tone(300, 0.3, "sawtooth", 0.1, 120);
      ctx.Particles.spawn(worldPos(LAYOUT.hutS + 1.2, LAYOUT.huts[i].l, 2.5), 0x9a40ff, 26, 4);
      h.g.children.forEach(c => { if (c.position.z > 2) c.visible = false; });
      ctx.toast("הבקתה הזאת עשויה מצבע!", 1800);
      hutHelp.miss(ctx);                          // Toad heard it, from the real hut (issue #154)
    }
  }
  function pickShroom(b, ctx) {
    b.taken = true; b.t = 0; b.g.visible = false; S.holding = true; S.held.visible = true;
    ctx.Audio.collect();
    once("held", ctx, "יושי מחזיק פטרייה זוהרת. חכו שהאגרוף של מריו ייתקע ואז תנו לו אותה.");
  }

  // ---- mounting, Toad, the ferry ----
  function updateMount(P, ctx, hs, hl) {
    if (S.mounted) return;
    placeAt(yoshiNpc, LAYOUT.yoshi.s, LAYOUT.yoshi.l, terrainH(LAYOUT.yoshi.s, LAYOUT.yoshi.l), hs, hl);
    yoshiNpc.position.addScaledVector(yoshiNpc.position.clone().normalize(), Math.abs(Math.sin(S.t * 3)) * 0.12);
    if (Math.hypot(hs - LAYOUT.yoshi.s, hl - LAYOUT.yoshi.l) < 2.2) {
      S.mounted = true; yoshiNpc.visible = false;
      if (!ctx.celebrateAbility("רכיבה על יושי", "green", 0x9df4cb)) ctx.Audio.victory();
      split("yoshi");
      ctx.toast("לואיג׳י יכול לרכוב על יושי!", 2400);
      ctx.hint(ctx.isTouch ? "קפצו, לחצו שוב על קפיצה והחזיקו כדי לרחף.\nכפתור האגרוף מפעיל את הלשון של יושי. אפשר לתפוס איתה מטבעות ולהפעיל ידיות."
        : "קפצו עם מקש הרווח. לחצו שוב באוויר והחזיקו כדי לרחף.\nJ או F מפעילים את הלשון של יושי, שתופסת מטבעות ומפעילה ידיות.", 9000);
    }
  }
  function updateToad(dt, ctx, hs, hl) {
    if (!S.toadFree) return;
    S.toadT += dt;
    const rh = LAYOUT.huts[LAYOUT.realHut];
    if (S.toadT < 2.5) { toad.visible = true; const k = smooth(0, 2.5, S.toadT); const s = LAYOUT.hutS - 0.6 - 2.4 * k; placeAt(toad, s, rh.l, terrainH(s, rh.l), hs, hl); }
    else if (!S.toadSpoke) {
      S.toadSpoke = true;
      ctx.toast("טואד: ״סוף סוף! כמעט נהייתי פטרייה סגולה!״", 2400);
      const lines = [
        { who: "toad", text: "אני מכיר את הפטריות האלה! פטרייה זוהרת יכולה להוריד את הצבע ממריו.", obj: () => toad },
        { who: "toad", text: "יש ערוגה בצד השני של הביצה. נצטרך עשרה מטבעות כדי להגיע אליה ברפסודה.", obj: () => toad }
      ];
      const reminder = () => ctx.hint("אספו 10 מטבעות מהביצה כדי להפליג אל ערוגת הפטריות.", 10000);
      if (!ctx.talk || !ctx.talk("toad-plan", {
        heading: "ביצת הדיו", text: "טואד יודע איך לעזור למריו", color: "green", lines,
        finish: reminder
      })) ctx.hint("טואד: ״" + lines[0].text + "\n" + lines[1].text + "״", 10000);
    } else if (S.toadT > 3 && S.ferry.state === "dock") { placeAt(toad, fe.s0 - 3, 3, 0.3, hs, hl); }   // he waits for you at the ferry dock
    else if (S.ferry.state === "arrived" && FX.mates && S.toadSpoke) toadInFight(dt, hs, hl);
  }
  // across the lake the mushroom friend gets off the raft and stays with the brother and the dinosaur
  // through the fight: behind them when he is afraid, aside when the painted hero charges (js/mates.js)
  const MATE_BOX = [150.8, 178, -11, 11];
  function toadInFight(dt, hs, hl) {
    const f = S.fight, A = S.toadAt || (S.toadAt = { s: S.ferry.s - 1, l: 1.8 }), hero = { s: hs, l: hl };
    const there = mario.visible && S.marioScene !== "away" && S.marioScene !== "waiting", foe = there ? f : { s: hs + 5, l: hl };
    const o = { box: MATE_BOX, avoid: LAYOUT.trunks.map(t => [t.s, t.l, 1.9]).concat([Mates.lens(coordsAt)]) };
    if (there) o.avoid.push([f.s, f.l, 1.6 + 1.4 * mario.scale.x]);
    if (f.state === "windup" || f.state === "dash") {
      const on = f.state === "dash", d = Math.hypot(hs - f.s, hl - f.l) || 1;
      o.charge = { s: f.s, l: f.l, ds: on ? f.ds : (hs - f.s) / d, dl: on ? f.dl : (hl - f.l) / d, on };
    }
    if (S.mounted) o.seat = { h: 0.95, out: 0.42 };
    Mates.watch(env.P, hero, [["toad", A]]);
    const r = Mates.company("toad", toad, A, hero, foe, dt, o);
    S.toadBusy = r.on;
    const deck = inFoot(raftSolid, A.s, A.l) ? raftSolid.top : -9;
    placeAt(toad, A.s, A.l, Math.max(deck, terrainH(A.s, A.l)), r.fs, r.fl);
  }
  // who is there and what the painted hero does (js/crew.js)
  const FIGHT_DOES = { prowl: "idle", windup: "snort", dash: "charge", stuck: "stuck", rising: "roar" };
  // The brother and the dinosaur are the player's own here (self): what happens shows on their arms,
  // heads and faces, all the way from the landing.
  function crew() {
    if (!toad || !env || S.marioScene === "intro") return null;
    const P = env.P, f = S.fight, on = S.marioScene === "fight", members = [], c = coordsAt(P.pos);
    const speed = _c1.copy(P.vel).addScaledVector(P.up, -P.vel.dot(P.up)).length(), hands = !(P.punchT > 0) && !(P.charge > 0);
    if (S.mounted) members.push({ who: "luigi", obj: riderSeat, self: true, view: "rider" }, { who: "yoshi", obj: riderDino, self: true, speed, hands });
    else {
      members.push({ who: "luigi", obj: luigiFoot, self: true, speed, hands });
      if (yoshiNpc.visible) members.push({ who: "yoshi", obj: yoshiNpc });
    }
    if (toad.visible && S.toadSpoke) members.push({ who: "toad", obj: toad, mate: true, busy: S.toadAt ? S.toadBusy : false });
    let foe = mario.visible ? mario.getWorldPosition(_c2).addScaledVector(dirAt(f.s, f.l), 1.1 * mario.scale.x) : worldPos(LAYOUT.gate.s, 0, 1.5), state = "calm", open = false;
    if (on) { state = FIGHT_DOES[f.state] || "calm"; open = f.state === "stuck"; }
    else {                                               // the squid on the lake, the plants on the way
      const q = S.squid;
      if (!q.dead && c.s > 40 && c.s < 64) { foe = worldPos(LAYOUT.squid.s, LAYOUT.squid.l, 1.5); if (q.state === "puff" || q.state === "spit") state = "aim"; }
      LAYOUT.piranhas.forEach((pp, i) => {
        const st = S.piranha[i]; if (st.dead || st.state === "idle" || Math.hypot(c.s - pp.s, c.l - pp.l) > 7) return;
        foe = worldPos(pp.s, pp.l, 1); state = st.state === "bend" ? "snort" : st.state === "bite" ? "charge" : "stuck"; open = state === "stuck";
      });
    }
    return { foe, state, open, freed: f.cured || (S.toadFree ? 1 : 0), members };
  }
  const _c1 = new V3(), _c2 = new V3();
  function placeRaft() {
    const s = S.ferry.s;
    put(S.raft, s, fe.l, 0);
    raftSolid.s0 = s - fe.halfLength; raftSolid.s1 = s + fe.halfLength;
  }
  function updateFerry(dt, P, ctx, hs, hl, hh) {
    const F = S.ferry;
    const onRaft = ctx.grounded && inFoot(raftSolid, hs, hl) && Math.abs(hh - raftSolid.top) < 0.1;
    if (F.state === "dock" && onRaft && hs > F.s - 1) {
      if (S.toadFree && (F.paid || S.coins >= fe.fare)) {
        F.state = "crossing";
        if (!F.paid) {
          F.paid = true;
          P.coins -= fe.fare;
          env.refreshHud && env.refreshHud();
        }
        ctx.toast("הרפסודה יוצאת לדרך!", 1800); ctx.Audio.gate();
        if (S.toadSpoke) { toad.visible = true; }
      } else if (!F.warned || F.warned < S.t - 4) {
        F.warned = S.t;
        ctx.hint(S.toadFree ? "ההפלגה עולה 10 מטבעות מהביצה. אספתם " + S.coins + "." : "הרפסודה לא זזה. אולי מישהו בבקתות יודע להפעיל אותה.", 4000);
      }
    }
    if (F.state === "crossing") {
      const prev = F.s;
      F.s = Math.min(fe.s1, F.s + 3.6 * dt);
      placeRaft();
      if (onRaft) P.pos.copy(worldPos(hs + (F.s - prev), hl, raftSolid.top));
      if (S.toadSpoke) placeAt(toad, F.s - 1.0, 1.8, fe.deckY, F.s + 3, fe.l);
      if (F.s >= fe.s1) { F.state = "arrived"; ctx.toast("הגענו לערוגת הפטריות!", 1600); }
    }
  }
  function updateBed(dt, ctx) {
    for (const b of S.bedShrooms) if (b.taken) { b.t += dt; if (b.t > 6) { b.taken = false; b.g.visible = true; } }
  }

  // ---- tongue drawing, the rider, hints, checkpoints ----
  function updateTongue(P) {
    if (!S.mounted || P.punchT <= 0) { tongue.set(0); S.lick = null; tongueCoin.visible = false; return; }
    if (!S.lick) {
      // it reaches as far as the thing it will grab, not through it, and points straight at it
      // even while the body is still turning toward it
      const t = targets(P, P.punchDir)[0], hit = t && isFinite(t.d);
      S.lick = { len: hit ? Math.min(TONGUE, Math.max(1.2, t.d - 0.2)) : TONGUE, carry: false,
        at: hit ? t.p.clone().add(center) : mouth(P).add(center).addScaledVector(P.punchDir, TONGUE) };
    }
    tongue.set(S.lick.len * Characters.tongueReach(1 - P.punchT / P.punchDuration));
    if (tongue.g.visible) { rider.updateMatrixWorld(true); tongue.g.lookAt(S.lick.at); }
    tongueCoin.visible = S.lick.carry;
  }
  function once(key, ctx, text, ms) { if (!S.hints[key]) { S.hints[key] = true; ctx.hint(text, ms || 6000); } }
  // The friends help only when the player is stuck (issue #154, js/companion-hints.js):
  // Yoshi at the first paint pool, Toad calling from inside the real hut
  const onYoshi = () => rider;
  const poolHelp = CompanionHints.ladder("pool", {
    pace: 0.6,                                    // a control he was shown when he mounted, not a riddle: sooner
    steps: [
      { who: "dino", obj: onYoshi, text: "יוש־יוש! (יושי מנפנף ברגליים באוויר, כאילו הוא מרחף)" },
      { hint: ctx => (ctx.isTouch ? "קפצו, לחצו שוב על קפיצה באוויר והחזיקו את הכפתור." : "קפצו עם מקש הרווח, לחצו עליו שוב באוויר והחזיקו אותו.") +
          "\nכך יושי מרחף מעל בריכת הצבע עד הצד השני." }
    ],
    praise: { who: "dino", obj: onYoshi, text: "יוש־יושי! (הוא מקפץ משמחה)" }
  });
  const toadWindow = () => S.huts && S.huts[LAYOUT.realHut].win;
  const hutHelp = CompanionHints.ladder("huts", {
    steps: [
      { who: "toad", obj: toadWindow, text: "הצילו! אני כלוא באחת הבקתות! השתיים האחרות רק מצוירות." },
      { who: "toad", obj: toadWindow, text: "הסתכלו במים! רק האור שבחלון הבקתה שלי משתקף בהם." },
      { hint: "הסתכלו על המים: רק האור של הבקתה האמיתית משתקף בבריכה.\nמשכו את הידית שלה בלשון של יושי." }
    ]
  });
  function updateHelp(dt, ctx, s, hh) {
    poolHelp.update(dt, ctx, S.mounted && s > 22 && s < 41, s > 41 && hh > -0.5);
    hutHelp.update(dt, ctx, s > 86 && s < 104, S.toadFree);
  }
  function updateHints(P, ctx, s, l) {
    const h = (k, cond, text, ms) => { if (cond) once(k, ctx, text, ms); };
    h("land", S.marioScene === "away" && s < 6, "עכשיו אתם משחקים בתור לואיג׳י. עקבו אחרי העקבות הסגולים של מריו.", 8000);
    h("yoshi", s > 4 && !S.mounted, "מישהו מרחרח את העקבות של מריו… גשו אל יושי!");
    h("roots", S.mounted && s > 12 && s < 25, "יש מטבעות מאחורי השורשים החלולים! תפסו אותם בלשון של יושי.");
    h("pond", s > 86 && s < 93, "מעבר לבריכה יש שלוש בקתות, ולכל אחת ידית על הגדה.\nאיזו מהן אמיתית?", 8000);
    h("roots2", S.toadFree && s > 103 && s < 110, "תפסו את המטבעות בין השורשים בלשון של יושי. להפלגה צריך 10.");
  }
  function split(name) { if (S.splits.some(x => x.name === name)) return; const prev = S.splits.length ? S.splits[S.splits.length - 1].t : 0; S.splits.push({ name, t: S.t, seg: S.t - prev }); }
  function checkpointUpdate(P, ctx, s, l, hh) {
    if (!ctx.grounded) return;
    const cps = LAYOUT.checkpoints;
    for (let i = cps.length - 1; i > S.cp; i--) if (s >= cps[i].s && s < cps[i].s + 20 && Math.abs(l) < 10 && hh > -0.5) {
      if (cps[i].name === "bed" && S.ferry.state !== "arrived") continue;
      S.cp = i; split(cps[i].name); break;
    }
  }
  function respawn(P, hooks, hurtRestore) {
    const cp = LAYOUT.checkpoints[S.cp];
    if (cp.s < fe.s0 && S.ferry.state !== "dock") {
      Object.assign(S.ferry, { state: "dock", s: fe.s0 });
      placeRaft();
    }
    const pos = worldPos(cp.s, cp.l, terrainH(cp.s, cp.l) + 0.05);
    hooks.teleport(pos, GameShared.projectTangent(T, pos.clone().sub(center).normalize()));
    if (hurtRestore) hooks.restoreHealth();
    hooks.fade();
  }
  function updateNight() {
    const night = (GameShared.sky && GameShared.sky.night) || 0;
    if (glowMat) glowMat.emissiveIntensity = 0.45 + 1.1 * night;
    floraGlow.value = 0.3 + 0.9 * night; floraTime.value = liquidTime.value = S.t;
    if (S.reflection) S.reflection.material.opacity = 0.4 + 0.25 * Math.sin(S.t * 2) + 0.2 * night;
  }

  function update(dt, ctx) {
    const P = ctx.P;
    S.t += dt;
    const at = coordsAt(P.pos), c = view(at), hh = heightAt(P.pos);
    updateNight();
    updateMount(P, ctx, c.s, c.l);
    updateMarioScenes(dt, P, ctx, c.s, c.l);
    updateMist();
    updateSquid(dt, P, ctx, c.s, c.l, hh);
    updatePiranhas(dt, P, ctx, c.s, c.l, hh);
    updateToad(dt, ctx, c.s, c.l);
    updateFerry(dt, P, ctx, c.s, c.l, hh);
    updateBed(dt, ctx);
    updateFight(dt, ctx, c.s, c.l, hh);
    updateTongue(P);
    for (const co of coins) if (!co.taken) co.spin.rotation.y += dt * 3;
    // walking over a coin takes it too
    for (const co of coins) if (!co.taken && Math.hypot(c.s - co.s, c.l - co.l) < 1.2 && Math.abs(hh - co.h - 0.6) < 1.6) takeCoin(co, ctx);
    S.held.visible = S.holding;
    if (S.rescued) { S.rescueT += dt; if (S.rescueT < 6) placeAt(mario, S.fight.s, S.fight.l, terrainH(S.fight.s, S.fight.l), c.s, c.l); }
    if (S.marioScene !== "intro") poseMario(dt);
    updateHints(P, ctx, c.s, c.l);
    updateHelp(dt, ctx, c.s, hh);
    checkpointUpdate(P, ctx, c.s, c.l, hh);
    if ((poolDepth(at.s, at.l) > .05 && hh < -.75) || hh < LAYOUT.fallRespawn) {
      if (!S.fell && S.mounted && c.s > 22 && c.s < 41) poolHelp.miss(ctx);   // Yoshi saw the fall
      S.fell = true;
      ctx.die("water", -.7);
    } else S.fell = false;
  }

  const view = Roam.view(LAYOUT.edgeL);
  function constrain(P, curH) {
    const c = coordsAt(P.pos);
    Roam.fence(P, c, LAYOUT.edgeL, curH, worldPos, B);
  }

  // ---- camera ----
  function cameraFloor(pos) {
    const u = _c.copy(pos).sub(center);
    const h = u.length() - R; u.normalize();
    const c = coordsOf(u);
    let f = Math.max(land.height(u, c.s, c.l), -0.7);           // the paint surface counts as the floor for the camera
    for (const o of solids) { if (o.gone || o.top > 20 || h < o.bottom - 0.3 || !inFoot(o, c.s, c.l)) continue; if (o.top > f) f = o.top; }
    return { floor: f, h };
  }
  function cameraHint() { return null; }
  function cameraFocus(P) {
    const f = S.fight;
    if (S.marioScene === "fight" && f.cured > 0 && f.state !== "fallen") {
      const c = coordsAt(P.pos), d = Math.hypot(c.s - f.s, c.l - f.l);
      if (d < 20) return { point: worldPos(f.s, f.l, terrainH(f.s, f.l) + 0.46 * MARIO_HEIGHT * mario.scale.x), weight: 0.8 * (1 - smooth(12, 20, d)) };
    }
    if (S.toadFree) return null;
    const c = coordsAt(P.pos);
    if (c.s < 86 || c.s > 99 || Math.abs(c.l) > 14) return null;      // the pond: huts and reflections together
    return { point: worldPos(98, 0, 1), weight: 0.6 * smooth(86, 89, c.s) };
  }
  function cameraShot(P) {
    if (S.marioScene === "bridge" && S.sceneT < 3) {
      const c = coordsAt(P.pos);
      return { pos: worldPos(c.s - 4, c.l - 3, heightAt(P.pos) + 3.5), look: worldPos(LAYOUT.bridge.s, 27, 1), kind: "bridge" };
    }
    const f = S.fight;
    if (f.state === "fallen" || f.state === "rising") {
      const c = coordsAt(P.pos);
      if (Math.hypot(c.s - f.s, c.l - f.l) < 16) {
        const k = (mario.scale.x - 1) / (GIANT_SCALE - 1);
        // View him from inside the clearing, with the struck trunk behind him.
        const ds = LAYOUT.arena.s - f.trunk.s, dl = LAYOUT.arena.l - f.trunk.l;
        const length = Math.hypot(ds, dl), s = ds / length, l = dl / length;
        const y = terrainH(f.s, f.l), back = (5.0 + 7.5 * k) * Math.max(1, 0.95 / env.viewAspect());
        const side = (f.trunk.s < LAYOUT.arena.s ? -1 : 1) * (2.2 + 3.6 * k);
        return { pos: worldPos(f.s + s * back - l * side, f.l + l * back + s * side, y + 3.6 + 2.2 * k),
          look: worldPos(f.s, f.l, y + 0.85 + 4.25 * k), kind: "swamp-giant" };
      }
    }
    if (S.rescued && S.rescueT < 4 && Math.hypot(coordsAt(P.pos).s - S.fight.s, coordsAt(P.pos).l - S.fight.l) < 15) {
      return { pos: worldPos(f.s - 5, f.l - 3, terrainH(f.s, f.l) + 2.6), look: worldPos(f.s, f.l, terrainH(f.s, f.l) + 1.2), kind: "rescue" };
    }
    return null;
  }
  function dayAxis() { const a = dirAt(90, 0), b = dirAt(91, 0); return { up: a, forward: b.sub(a) }; }

  // the player's look while on this star: Luigi on foot, then Luigi on the dinosaur
  function avatar() { return group ? (S.mounted ? rider : luigiFoot) : null; }
  function abilities() { return S.mounted ? { flutter: true, tongue: true } : { flutter: false, tongue: false }; }

  function objective() {
    if (S.rescued) return "היכנסו לשער";
    if (S.marioScene === "fight") {
      const f = S.fight;
      if (f.state === "fallen") return "מריו על הקרקע (1/3)";
      if (f.state === "rising") return "מריו גדל!";
      if (f.state === "shrinking") return "הכישוף נשבר";
      return "תנו למריו פטריות (" + f.cured + "/3)";
    }
    if (S.ferry.state !== "dock") return "חצו אל ערוגת הפטריות";
    if (S.toadFree) return "מטבעות להפלגה (" + S.coins + "/10)";
    if (!S.mounted) return "עקבו אחרי מריו";
    return "עקבו אחרי העקבות הסגולים";
  }
  function hudText() { const n = (env && env.P && env.P.coins) || 0; return "🦖 " + objective() + (n ? "   🪙 " + n : ""); }

  const debug = {
    get state() { return S; }, layout: LAYOUT,
    treeColliders() { const out = []; for (const b of treeGrid.values()) out.push(...b); return out; }, treeAt,
    coordsOf: (p) => coordsAt(p), worldPos, dirAt, query, terrainH, biome: () => bio,
    get mounted() { return S.mounted; }, mount() { S.mounted = true; yoshiNpc.visible = false; },
    get coins() { return S.coins; }, get rescued() { return S.rescued; }, get rescueCount() { return S.rescueCount; },
    get gateOpen() { return !!(planet && planet.gate && planet.gate.holder.visible); },
    get checkpoint() { return LAYOUT.checkpoints[S.cp].name; }, get splits() { return S.splits; },
    get fight() { return Object.assign({}, S.fight); }, get ferry() { return Object.assign({}, S.ferry); },
    get squid() { return Object.assign({}, S.squid); }, get inked() { return S.inked.slice(); }, get piranha() { return S.piranha.map(p => Object.assign({}, p)); },
    get huts() { return S.hutState.slice(); }, get toadFree() { return S.toadFree; }, get holding() { return S.holding; },
    get bridgeBroken() { return S.bridgeBroken; },
    skipIntro: endIntro,
    models: () => ({ yoshi: rider, toad, mario, squid, piranha: piranhas[0] && piranhas[0].g, yoshiNpc, luigiFoot })
  };

  function surfaceAt(pos) {
    const { s, l } = coordsAt(pos);
    if (distOnBridge(s, l) || inFoot(raftSolid, s, l)) return "wood";
    if (LAYOUT.stones.some(p => Math.hypot(s - p.s, l - p.l) < 1.3)) return "rock";
    return "mud";
  }
  function distOnBridge(s, l) {
    const b = LAYOUT.bridge;
    return Math.abs(s - b.s) < 2.5 && l >= b.l0 && l <= b.l1;
  }

  function attach(e) { env = e; reset(); }

  return {
    cells: { near: 17 },                       // the haze hides what a detailed tree adds further off
    configure, landH: dir => { const c = coordsOf(dir); return land.height(dir, c.s, c.l); }, shapeGround, smoothGround, wantsSmooth, exitDir, build, biome: () => bio, attach, reset, arrival, update, query, surfaceAt, drift, constrain,
    punchHit, aim, scripted() {}, objective, hudText, debug, colliders, cameraHint, cameraFloor, cameraShot, cameraFocus, dayAxis,
    avatar, abilities, fogDensity,
    crew,
    edge: LAYOUT.edgeL,                                    // from here on he roams, off the route (js/roam.js)
    folk: () => toad ? [[toad, 0.42, 1.2, 0.25]] : null,          // who stands in the hero's way (js/folk.js)
    respawn: (P, hooks, restoreHealth) => respawn(P, hooks, restoreHealth),
    isLocked: () => false,
    get layout() { return LAYOUT; }
  };
})();
