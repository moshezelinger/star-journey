/* The hero's body stops at walls and slides along them (js/walls.js, issue #172).  node tools/wall-check.js
   On every star he runs, with the real input, into walls found by a seeded search of the play belt (solids,
   trunks, cliffs, everything query() calls blocked): how near the wall comes to his axis, how far a diagonal
   run carries him along it, whether he can always leave, and the same with ?fx=-walls (the old behaviour). */
const H = require("./harness");
const STARS = [[0, "WindGardens"], [1, "BasaltMines"], [2, "InkSwamp"], [3, "FurnaceMoon"]];

function run([star, lv, want]) {
  const d = __dbg, V = THREE.Vector3, L = d[lv], W = L.debug.worldPos, T = L.debug.terrainH;
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  d.goTo(star); if (lv === "InkSwamp") L.debug.skipIntro(); d.step(20);
  const h = p => p.distanceTo(active.center) - active.radius, up = () => P.pos.clone().sub(active.center).normalize();
  const hit = (p, q) => L.query(q, h(p)).blocked;
  const ring = (n, far) => {                 // distance to the wall round him: [nearest, its direction]
    const u = up(), a = new V(u.y, u.z, u.x).cross(u).normalize(), b = new V().crossVectors(u, a); let best = far, dir = null;
    for (let i = 0; i < n; i++) { const t = i / n * 6.28319, q = a.clone().multiplyScalar(Math.cos(t)).addScaledVector(b, Math.sin(t));
      for (let k = 0; k <= best; k += 0.01) if (hit(P.pos, P.pos.clone().addScaledVector(q, k))) { if (k < best) { best = k; dir = q; } break; } }
    return [best, dir];
  };
  const go = (dir, n) => { for (let f = 0; f < n; f++) { camDir.copy(dir).addScaledVector(P.up, -dir.dot(P.up)).normalize(); keys.KeyW = true; d.step(1); } keys.KeyW = false; };
  const out = { near: [], along: [], leave: [], air: 0 };
  for (let tries = 0; tries < 9000 && out.near.length < want; tries++) {
    const s = rnd() * 110, l = (rnd() - 0.5) * 16, hh = T(s, l), at = W(s, l, hh + 0.05), a = rnd() * 6.283;
    const q = L.query(at, hh + 0.05); if (q.blocked || Math.abs(q.radius - active.radius - hh) > 0.05) continue;
    const u = at.clone().sub(active.center).normalize(), t = GameShared.projectTangent(W(s + Math.cos(a), l + Math.sin(a), hh).sub(at), u).normalize();
    let far = 9; for (let k = 0.1; k < 2; k += 0.05) if (hit(at, at.clone().addScaledVector(t, k))) { far = k; break; }
    if (far < 0.9 || far > 2) continue;
    P.pos.copy(at); P.vel.set(0, 0, 0); P.grounded = true; P.health = 3; P.up.copy(u); P.face.copy(t);
    go(t, 45);
    if (Drama.locked || P.pos.distanceTo(at) > 2.5 || !P.grounded) { d.step(30); continue; }     // a scene, a ledge he stepped up, a slide off to the side
    const [near, dir] = ring(48, 0.6); if (!dir) continue;
    // a diagonal run from here, half into the wall and half along it
    const from = P.pos.clone(), side = new V().crossVectors(up(), dir).normalize();
    if (hit(P.pos, P.pos.clone().addScaledVector(side, 1.2)) || hit(P.pos, P.pos.clone().addScaledVector(side, 0.6))) side.negate();
    go(dir.clone().add(side).normalize(), 30);
    const along = P.pos.distanceTo(from), after = ring(48, 0.6)[0];
    P.pos.copy(from); P.vel.set(0, 0, 0); d.step(2); const p1 = P.pos.clone(); go(dir.clone().negate(), 30);
    if (Drama.locked) continue;
    out.near.push(Math.min(near, after)); out.along.push(along); out.leave.push(P.pos.distanceTo(p1));
  }
  return out;
}

// star 2: the rock, the timber and the crates stop him where they are drawn (rays from him to what is drawn, at
// three heights), and he still runs into each alcove from every place on the track near it
function mine() {
  const d = __dbg, V = THREE.Vector3, L = d.BasaltMines, b = L.debug; let seed = 5; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  goToStar(1); d.step(20); const g = b.models().dk.parent; g.updateMatrixWorld(true);
  const seen = []; g.traverse(o => { let q = o, ok = o.isMesh && !o.material.transparent; for (; q && q !== g; q = q.parent) if (!q.visible || q === b.models().luigi) ok = false; if (ok) seen.push(o); });
  const rc = new THREE.Raycaster(), off = []; rc.far = 3;
  for (let i = 0; i < 20000 && off.length < 45; i++) {
    const s = 44 + rnd() * 60, l = (rnd() - 0.5) * 18, f = b.floorH(s), at = b.worldPos(s, l, f + 0.05); if (Math.abs(b.terrainH(s, l) - f) > 0.3 || L.query(at, f + 0.05).blocked) continue;
    const u = at.clone().sub(active.center).normalize(), a = rnd() * 6.283, t = GameShared.projectTangent(b.worldPos(s + Math.cos(a), l + Math.sin(a), f).sub(at), u).normalize(), hit = (p, v, k) => L.query(p.clone().addScaledVector(v, k), f + 0.05).blocked;
    let far = 0; for (let k = 0.3; k < 1.5 && !far; k += 0.03) if (hit(at, t, k)) far = k; if (!far) continue;
    const w = at.clone().addScaledVector(t, far - 0.2), side = new V().crossVectors(u, t), n = new V();       // straight at it
    for (let j = 0; j < 24; j++) { const v = t.clone().multiplyScalar(Math.cos(j * 0.2618)).addScaledVector(side, Math.sin(j * 0.2618)); if (hit(w, v, 0.3)) n.add(v); }
    if (!n.lengthSq() || n.normalize().dot(t) < 0.8) continue;
    let solid = 9; for (let k = 0; k < 0.6; k += 0.02) if (hit(w, n, k)) { solid = k; break; } if (solid > 0.5) continue;
    let near = 9; for (const h of [0.25, 0.55, 0.9]) { rc.set(w.clone().addScaledVector(u, h).addScaledVector(n, -0.6), n); const x = rc.intersectObjects(seen, false)[0]; if (x) near = Math.min(near, x.distance - 0.6); }
    off.push([+Math.abs(near - solid).toFixed(2), +s.toFixed(1), +l.toFixed(1)]);
  }
  const ways = []; for (const A of b.layout.alcoves) for (let ds = -4; ds <= 4; ds += 2) {
    d.setInvuln(99); d.place(A.s + ds, 0, b.floorH(A.s + ds) + 0.05); P.vel.set(0, 0, 0); P.grounded = true; let n = 0;
    for (; n < 120 && b.coordsOf(P.pos).l * A.side < 5.6; n++) { const to = b.worldPos(A.s, 6.4 * A.side, b.floorH(A.s)).sub(P.pos); camDir.copy(to).addScaledVector(P.up, -to.dot(P.up)).normalize(); keys.KeyW = true; d.step(1); }
    keys.KeyW = false; ways.push(n);
  }
  return { off: off.sort((x, y) => x[0] - y[0]), ways };
}

(async () => {
  const c = H.checker("walls");
  const all = async q => {
    const h = await H.open({ viewport: { width: 320, height: 240 }, query: q }), r = {};
    for (const [star, lv] of STARS) r[star + 1] = await h.page.evaluate(run, [star, lv, 16]);
    const m = q ? null : await h.page.evaluate(mine), errors = h.errors.slice(); await h.close(); return { r, m, errors };
  };
  const [now, was] = await Promise.all([all(""), all("?fx=-walls")]);
  const sorted = a => a.slice().sort((x, y) => x - y), mid = a => +sorted(a)[a.length >> 1].toFixed(2), low = a => +sorted(a)[0].toFixed(2);
  const show = (x, f, k) => Object.fromEntries(Object.entries(x.r).map(([n, v]) => [n, f(v[k])]));
  const every = f => Object.values(now.r).every(f);
  c.ok("walls were met on every star", every(v => v.near.length >= 8), show(now, a => a.length, "near"));
  c.ok("his axis stays his own width away from them (nearest; middle value)", every(v => low(v.near) >= 0.15 && mid(v.near) >= 0.2), { nearest: show(now, low, "near"), middle: show(now, mid, "near") });
  c.ok("without it the wall came to his axis (the check sees it)", Object.values(was.r).every(v => mid(v.near) < 0.12), show(was, mid, "near"));
  c.ok("a diagonal run slides along the wall, in half a second (middle value)", every(v => mid(v.along) > 0.8), { now: show(now, mid, "along"), before: show(was, mid, "along") });
  c.ok("he can always walk away (least, in half a second)", every(v => low(v.leave) > 0.5), { now: show(now, low, "leave"), before: show(was, low, "leave") });
  const m = now.m, k = m.off.filter(x => x[0] <= 0.15).length / m.off.length;
  c.ok("in the mines he stops where the rock, the timber and the crates are drawn", m.off.length >= 40 && k > 0.85 && m.off[m.off.length - 1][0] < 0.45, { places: m.off.length, within015: +k.toFixed(2), "most, at": m.off.slice(-3) });
  c.ok("and runs into each alcove from any place on the track near it (frames)", m.ways.length === 20 && Math.max(...m.ways) < 75, m.ways);
  c.ok("no page errors", !now.errors.length && !was.errors.length, now.errors.concat(was.errors));
  process.exit(c.report() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
