"use strict";
/* Things that roll when they are pushed (issue #172): straw balls on star 1, round stones on 2 and 4,
   puffballs in the swamp. What the player feels is their weight.

   - A light one (mass below HEAVY) jumps away from his feet, rolls, knocks on a wall or on another one
     and comes to rest. A blow sends it flying.
   - A heavy one stops him. He has to lean on it with both hands (js/walls.js and js/press.js meet it as
     they meet a wall); it starts slowly, and once it rolls it rolls on a little after he stopped.
   - One that is lost (in the lava, the ink or a crevice, or far from its place) comes back to its place.

     Loose.step(dt, o)      once a step, after the hero's: o = { key (the star), lv (its level), center,
                            radius, gravity, P, up, r (his radius), press (Press while he leans, or null) }
     Loose.hit(at, h)       is a heavy one here, higher than a step above h (what stops him)
     Loose.strike(P, dir)   his fist lands: how many it hit

   One instanced mesh per star, drawn only near it. A thing at rest costs one distance a step.
   Switch: ?fx=-loose. Check: node tools/loose-check.js. */
const Loose = (() => {
  const V3 = THREE.Vector3, HEAVY = 2;
  // where they lie: [s, l, radius, mass], off the straight way
  const SETS = {
    wind: { color: 0xf2cc62, kind: null, at: [[9, 3.2, 0.32, 0.5], [10, 4.1, 0.27, 0.4], [18.5, -2.9, 0.32, 0.5], [13.5, -3.2, 0.62, 3]] },
    mines: { color: 0x6a6478, kind: "stone", at: [[8, 3.1, 0.28, 0.8], [9, 3.9, 0.33, 1], [15.5, -3.2, 0.28, 0.8], [13, 3.6, 0.62, 4]] },
    swamp: { color: 0xe6dcc8, kind: null, at: [[6, -3.6, 0.3, 0.35], [7, -4.4, 0.24, 0.3], [10, 3.4, 0.3, 0.35]] },
    furnace: { color: 0x85706c, kind: "stone", at: [[46, -6, 0.3, 0.8], [47, -6.9, 0.26, 0.7], [46.5, 6.4, 0.3, 0.8], [51, -6.6, 0.62, 4]] }
  };
  const ROLL = 1.6, DRAG = 0.55, BOUNCE = 0.42, KICK = 1.05, SPEED = 1.5, AWAY = 16;      // m/s² lost to the ground, and more by its speed; what a wall gives back; how a kick throws; a heavy one's speed at mass 1
  const stars = new Map();
  let now = null, scene = null;
  const _u = new V3(), _n = new V3(), _t = new V3(), _a = new V3(), _b = new V3(), _p = new V3(), _prev = new V3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new V3();
  const flat = (v, up) => v.addScaledVector(up, -v.dot(up));

  function init(s) { scene = s; }
  function build(key, o) {
    const set = SETS[key]; if (!set || !scene) return null;
    const geo = new THREE.IcosahedronGeometry(1, 1), pos = geo.attributes.position, seen = new Map();
    for (let i = 0; i < pos.count; i++) {                 // not a perfect ball: every corner a little in or out
      const k = [pos.getX(i), pos.getY(i), pos.getZ(i)].map(x => x.toFixed(3)).join();
      if (!seen.has(k)) seen.set(k, 0.93 + 0.1 * Math.abs(Math.sin(seen.size * 12.9898) * 43758.5453 % 1));
      const f = seen.get(k); pos.setXYZ(i, pos.getX(i) * f, pos.getY(i) * f, pos.getZ(i) * f);
    }
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color: set.color, roughness: 0.95, metalness: 0 });
    if (set.kind) Grain.surface(mat, set.kind);
    const mesh = new THREE.InstancedMesh(geo, mat, set.at.length);
    mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(mesh);
    const D = o.lv.debug, list = set.at.map(([s, l, r, m], i) => ({ i, r, m, heavy: m >= HEAVY, home: D.worldPos(s, l, D.terrainH(s, l) + r), pos: new V3(), vel: new V3(), q: new THREE.Quaternion(), rest: false, air: false, lost: 0, size: 1, cool: 0, push: 0 }));
    const S = { key, mesh, list, dirty: true };
    for (const b of list) back(b, S);
    return S;
  }
  function back(b, S) { b.pos.copy(b.home); b.vel.set(0, 0, 0); b.rest = true; b.air = b.far = false; b.lost = 0; b.size = 0.02; S.dirty = true; }
  function show(S) {
    for (const b of S.list) S.mesh.setMatrixAt(b.i, _m.compose(b.pos, b.q, _s.setScalar(b.r * b.size)));
    S.mesh.instanceMatrix.needsUpdate = true; S.dirty = false;
  }

  function hit(at, h) {
    if (!now || !FX.loose) return false;
    const o = now.o;
    for (const b of now.list) {
      if (!b.heavy || b.air) continue;
      _u.subVectors(b.pos, at); const u = _t.subVectors(at, o.center).normalize(), high = b.pos.distanceTo(o.center) - o.radius;
      if (high + b.r <= h + 0.65 || high - b.r > h + 1.6) continue;
      if (flat(_u, u).length() < b.r * 0.92) return true;
    }
    return false;
  }
  const knock = (b, v) => { if (v > 0.7 && b.cool <= 0) { b.cool = 0.12; Audio.effect("wall", { force: Math.min(1, v / 9) * (0.4 + 0.2 * b.m), pos: b.pos }); } };

  function strike(P, dir) {
    if (!now || !FX.loose) return 0;
    let n = 0;
    for (const b of now.list) {
      _u.subVectors(b.pos, P.pos); const up = _u.dot(P.up); flat(_u, P.up);
      const d = _u.length(); if (d > 1.15 + b.r || up > 1.6 || up < -0.4 || (d > 0.2 && _u.dot(dir) < 0.55 * d)) continue;
      b.rest = false; b.vel.addScaledVector(dir, 6.5 / Math.max(0.6, b.m)).addScaledVector(P.up, 3 / Math.max(0.6, b.m)); b.air = !b.heavy; knock(b, 6); n++;
      Dust.impact(_p.copy(b.pos).addScaledVector(dir, -b.r), P.up, dir, 0.4);
    }
    return n;
  }

  // the hero meets it: he kicks a light one along; a heavy one he pushes with his hands
  function meet(b, o, dt) {
    const P = o.P, room = o.r + b.r * 0.9;
    _n.subVectors(b.pos, P.pos); const high = _n.dot(o.up); flat(_n, o.up);
    const d = _n.length(); if (d > room + 0.4 || high > 1.6 + b.r || high < -b.r - 0.1) return;
    if (d > 1e-3) _n.multiplyScalar(1 / d); else _n.copy(P.face);
    if (b.heavy) {
      if (o.press && d < room + 0.3 && _n.dot(o.press.n) < -0.7) {
        _n.lerp(P.face, 0.6); flat(_n, o.up).normalize();                    // it goes where he pushes, not only away from him
        flat(_t.subVectors(P.pos, b.pos), o.up); P.pos.addScaledVector(_t.addScaledVector(P.face, -_t.dot(P.face)), -Math.min(1, dt * 3));      // and he keeps to the middle of it, or walks round it as he turns
        const want = SPEED * 2 / b.m, v = b.vel.dot(_n);
        b.push = 0.1; b.rest = false;
        if (v < want) b.vel.addScaledVector(_n, Math.min(want - v, dt * 9 / b.m));
        o.press.load += (0.35 + 0.65 * Math.min(1, v / want) - o.press.load) * Math.min(1, dt * 9);      // he keeps behind it
      }
      if (d < b.r * 0.8) { b.rest = false; b.vel.addScaledVector(_n, dt * 6); }        // he came down on it: it rolls from under him
      return;
    }
    if (d >= room) return;
    const v = P.vel.dot(_n) - b.vel.dot(_n);
    b.rest = false;
    if (v > 0) {
      b.vel.addScaledVector(_n, v * KICK + 0.4).addScaledVector(o.up, Math.min(2.2, v * 0.22 / Math.max(0.5, b.m)));
      P.vel.addScaledVector(_n, -v * 0.1 * b.m);
      if (v > 2) b.air = true;
      knock(b, v);
    }
    b.pos.addScaledVector(_n, Math.min(room - d, dt * 8));
  }

  function move(b, S, o, dt) {
    const L = o.lv; _u.subVectors(b.pos, o.center); let h = _u.length(); _u.multiplyScalar(1 / h); h -= o.radius + b.r;
    _prev.copy(b.pos);
    b.vel.addScaledVector(_u, -o.gravity * dt); b.pos.addScaledVector(b.vel, dt);
    const into = Walls.part({ pos: b.pos, prev: _prev, vel: b.vel, up: _u, dt, r: b.r * 0.9, hit: at => L.query(at, h).blocked });
    if (into) { b.vel.addScaledVector(Walls.n, into * BOUNCE); knock(b, into); }
    let q = L.query(b.pos, h);
    if (q.blocked) { const keep = _p.subVectors(b.pos, o.center).length(); b.pos.copy(o.center).addScaledVector(_p.subVectors(_prev, o.center).normalize(), keep); const v = b.vel.dot(_u); flat(b.vel, _u).multiplyScalar(-BOUNCE).addScaledVector(_u, v); q = L.query(b.pos, h); if (q.blocked) { b.lost += dt; } }
    const ground = q.void ? -99 : q.radius + b.r, r = b.pos.distanceTo(o.center);
    _u.subVectors(b.pos, o.center).multiplyScalar(1 / r);
    if (r <= ground || (!b.air && r - ground < 0.12)) {
      b.pos.copy(o.center).addScaledVector(_u, ground);
      const down = -b.vel.dot(_u);
      b.vel.addScaledVector(_u, down);
      if (b.air && down > 1.6) { b.vel.addScaledVector(_u, down * 0.35); knock(b, down * 0.7); } else b.air = false;
      // the slope under it, from the ground a little to each side
      _a.set(_u.y, _u.z, _u.x).cross(_u).normalize(); _b.crossVectors(_u, _a); let steep = 0;
      for (const w of [_a, _b]) {
        const g = L.query(_p.copy(b.pos).addScaledVector(w, 0.3), h), k = L.query(_p.copy(b.pos).addScaledVector(w, -0.3), h);
        if (g.blocked || k.blocked || g.void || k.void) continue;
        const e = clamp((g.radius - k.radius) / 0.6, -1, 1); steep = Math.max(steep, Math.abs(e)); if (Math.abs(e) > 0.09) b.vel.addScaledVector(w, -o.gravity * 0.6 * e * dt);
      }
      const v = b.vel.length();
      b.vel.multiplyScalar(v > 0 ? Math.max(0, v - (ROLL * (b.heavy ? 0.5 : 1) + DRAG * v) * dt) / v : 0);
      if (v < 0.06 && steep < 0.12 && !(b.push > 0)) { b.rest = true; b.vel.set(0, 0, 0); }
    } else b.air = true;
    _t.copy(b.vel); const v = flat(_t, _u).length();
    if (v > 0.01) b.q.premultiply(_q.setFromAxisAngle(_n.crossVectors(_u, _t).normalize(), v * dt / b.r));
    b.far = b.pos.distanceTo(b.home) > AWAY || r < b.home.distanceTo(o.center) - 3;
    if (b.far) b.lost += dt;
    S.dirty = true;
  }

  function step(dt, o) {
    if (!FX.loose || !o.lv) { if (now) { now.mesh.visible = false; now = null; } return; }
    if (!now || now.key !== o.key) {
      if (now) now.mesh.visible = false;
      if (!stars.has(o.key)) stars.set(o.key, build(o.key, o));
      now = stars.get(o.key); if (!now) return;
    }
    now.o = o; let near = false;
    for (const b of now.list) {
      const d = b.pos.distanceTo(o.P.pos); if (d < 70) near = true;
      b.cool -= dt; b.push -= dt; if (b.size < 1) { b.size = Math.min(1, b.size + dt * 3); now.dirty = true; }
      if (d < 2.5) meet(b, o, dt);
      if (b.rest && !b.far) continue;
      for (const c of now.list) if (c !== b) {              // one knocks on another
        _n.subVectors(c.pos, b.pos); const g = _n.length(), room = b.r + c.r; if (g >= room * 0.95 || g < 1e-3) continue;
        _n.multiplyScalar(1 / g); const v = b.vel.dot(_n) - c.vel.dot(_n); if (v <= 0) continue;
        const j = 1.4 * v / (1 / b.m + 1 / c.m); b.vel.addScaledVector(_n, -j / b.m); c.vel.addScaledVector(_n, j / c.m); c.rest = false; knock(b, v);
      }
      move(b, now, o, dt);
      if (b.lost > 1.2) { b.size = Math.max(0.02, b.size - dt * 6); if (b.size <= 0.02) back(b, now); }
    }
    now.mesh.visible = near;
    if (now.dirty && near) show(now);
  }
  function reset() { if (now) for (const b of now.list) { back(b, now); b.size = 1; } }
  return { init, step, hit, strike, reset, SETS, get list() { return now ? now.list : []; }, get mesh() { return now && now.mesh; } };
})();
