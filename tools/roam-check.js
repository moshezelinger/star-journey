"use strict";
// Free roaming (issue #175): the hero walks anywhere on a star.
//   node tools/roam-check.js [--only 1,3]
// Each star in its own page, side by side:
//   1. from the edge of the old belt he walks far out to both sides, and nothing unseen stops him
//   2. at points spread over the whole star his feet stand on the ground as it is drawn
//   3. lava, ink and the canyon far from the route send him back to the checkpoint
//   4. dropped anywhere, he can walk away: no spot holds him
//   5. inside the old belt the ground is the same with and without roaming (?fx=-roam), where the
//      old wall still holds
//   6. star 1: the canyon stays a ring; star 4: the paint wall is drawn wherever it stops him
//   7. the budget holds off the route too: 350 draw calls and 350k triangles
//   8. a walk beside the route starts no scene and takes no checkpoint
const H = require("./harness");
const i0 = process.argv.indexOf("--only"), only = i0 > 0 ? process.argv[i0 + 1].split(",").map(Number) : [1, 2, 3, 4];
const LV = ["WindGardens", "BasaltMines", "InkSwamp", "FurnaceMoon"];
const EDGE = [100, 46, 40, 28];
// where to set out from (s along the route), and what kills far from the route: [s, l]
const START = [[4, 30, 48, 140], [4, 20, 60, 120], [6, 20, 70, 110], [6, 14, 52, 62]];
const DEADLY = [[[97, 180], [97, -260]], [], [[33, 90], [53, -120], [136, 100]], [[30, -48], [30, -95], [135, -90]]];

// the heights of the ground inside the belt, as the hero's feet find it
const beltHeights = ([name, edge, i]) => {
  const d = window.__dbg, L = d[name], out = [];
  window.goToStar(i); d.step(30);
  for (let s = -20; s <= 190; s += 1.7) for (let l = -edge + 1; l < edge; l += edge / 23) out.push(L.debug.terrainH(s, l));
  return out;
};

async function star(i, c) {
  const name = LV[i], edge = EDGE[i], h = await H.open({ viewport: { width: 640, height: 360 } });
  const ev = (fn, arg) => h.page.evaluate(fn, arg);
  await ev(() => { window.freeHero = () => { for (let k = 0; k < 120 && Drama.locked; k++) { window.__dbg.step(20); Drama.dismiss(); } }; });   // the scene of a landing, to its end
  try {
    const belt = await ev(beltHeights, [name, edge, i]);

    // 1. out to both sides
    let r = await ev(([name, edge, starts]) => {
      const d = window.__dbg, L = d[name], P = d.P, out = [];
      d.setInvuln(1e6); d.place(2, 0, 0.5); d.step(30); freeHero();
      for (const s0 of starts) for (const side of [-1, 1]) {
        const at = () => L.debug.coordsOf(P.pos);
        d.place(s0, side * (edge - 3), (L.debug.terrainH(s0, side * (edge - 3)) || 0) + 0.4);
        d.step(25); P.vel.set(0, 0, 0);
        d.keys.KeyW = true;
        let stuck = 0, far = 0, unseen = null, last = at().l * side, was = last, turn = 0;
        for (let k = 0; k < 1100 && far < edge + 45; k++) {
          if (Drama.locked) { freeHero(); stuck = 0; }           // a scene of the story on the way out of the belt
          const c = at(), p0 = L.debug.worldPos(c.s, c.l, 0);
          // straight out; for a moment after being stopped, slantwise and with a jump, as a player does
          const dir = L.debug.worldPos(c.s + (turn > 0 ? 0.9 * (Math.floor(turn / 40) % 2 ? 1 : -1) : 0), c.l + side, 0).sub(p0).normalize();
          camDir.copy(dir);
          if (turn > 0 && P.grounded && turn % 20 === 0) { d.keys.Space = true; } else d.keys.Space = false;
          d.step(1); if (turn > 0) { turn--; stuck = 0; }
          const now = at().l * side;
          if (Math.abs(now - was) > 3) { last = now; stuck = 0; turn = 0; }      // the lava sent him back to where he was last safe
          was = now;
          if (Math.abs(at().s - s0) > 40) break;
          if (now > last + 0.02) { stuck = 0; last = Math.max(last, now); } else if (++stuck > 15) {
            turn = 80; stuck = 0;
            // what stopped him: a trunk or a stone, a steep rise, or nothing one can see
            const u = P.pos.clone().sub(d.active.center).normalize(), hh = P.pos.distanceTo(d.active.center) - d.active.radius;
            const a = at(); let seen = false, rise = 0;
            for (let step = 0.1; step < 1.5; step += 0.1) {
              const ahead = L.debug.worldPos(a.s, a.l + side * step, hh);
              rise = Math.max(rise, L.landH(ahead.clone().sub(d.active.center).normalize()) - L.landH(u));
              seen = seen || L.query(ahead, hh).blocked || rise > 0.6;
            }
            if (!seen) unseen = [+a.s.toFixed(1), +a.l.toFixed(1), +rise.toFixed(2)];
          }
          far = Math.max(far, now);
        }
        d.keys.KeyW = false; d.keys.Space = false;
        out.push({ s: s0, side, far: +far.toFixed(1), unseen });
      }
      return out;
    }, [name, edge, START[i]]);
    c.ok(`${name}: from the old edge he walks far out on both sides (at least three walks of four on each side)`,
      [-1, 1].every(side => r.filter(w => w.side === side && w.far > edge + 40).length >= START[i].length - 1), r.map(w => `s ${w.s} ${w.side > 0 ? "right" : "left"}: ${w.far}`).join(", "));
    c.ok(`${name}: nothing unseen stops him`, r.every(w => !w.unseen), r.filter(w => w.unseen));

    // a trunk or a rock in his way: he slides round it (walks at six of them, a little off their middle)
    r = await ev(([name, edge]) => {
      const d = window.__dbg, L = d[name], P = d.P, p = d.active, out = [], coords = L.debug.coordsOf, all = [];
      const near = (c, l) => Math.abs(c.s - 60) < 60 && Math.abs(c.l) > edge + 6 && Math.abs(c.l) < edge + 70;
      p.cells.things(() => {});                                                     // what grows is decided when it is asked for
      for (const cell of p.cells.cells) for (const t of cell.trunks || []) { const c = coords(t.d.clone().multiplyScalar(p.radius).add(p.center)); if (near(c)) all.push({ t, c }); }
      for (let k = 0; k < all.length && out.length < 6; k += Math.max(1, Math.floor(all.length / 25))) {
        const { t, c } = all[k], from = L.debug.worldPos(c.s - t.r - 2, c.l + 0.25 * t.r, 0), a = coords(from), g = L.debug.terrainH(a.s, a.l), over = L.debug.terrainH(c.s + t.r + 2, c.l);
        const alone = !all.some(o => o.t !== t && Math.hypot(o.c.s - c.s, o.c.l - c.l) < o.t.r + t.r + 2.5);
        if (!alone || Math.abs(g - over) > 0.8 || t.top < g + 2) continue;
        d.place(a.s, a.l, g + 0.3); d.step(15); P.vel.set(0, 0, 0); d.keys.KeyW = true;
        let n = 0; for (; n < 260 && coords(P.pos).s < c.s + t.r + 0.5; n++) { const q = coords(P.pos); camDir.copy(L.debug.worldPos(q.s + 1, q.l, 0).sub(L.debug.worldPos(q.s, q.l, 0)).normalize()); d.step(1); }
        d.keys.KeyW = false; out.push({ s: +c.s.toFixed(1), l: +c.l.toFixed(1), r: +t.r.toFixed(2), steps: n });
      }
      return out;
    }, [name, edge]);
    c.ok(`${name}: a trunk or a rock in his way, he goes round it`, r.length > 0 && r.filter(w => w.steps < 260).length >= r.length - 1, r);

    // 2. the ground under his feet against the ground that is drawn
    r = await ev(([name, i, edge]) => {
      const d = window.__dbg, L = d[name], p = d.planets[i], R = p.radius, bio = L.biome && L.biome();
      const meshes = [];
      p.group.traverse(o => { if (o.isMesh && !o.userData.piece && (o === p.body || o.name === "strip" || o.name === "canyon" || o.name === "trench" || /volcano$/.test(o.name))) meshes.push(o); });
      p.group.updateMatrixWorld(true);
      const ray = new THREE.Raycaster(), u = new THREE.Vector3(), N = 420, off = [];
      let worst = 0, n = 0, waded = 0;
      for (let k = 0; k < N; k++) {
        const z = 1 - 2 * (k + 0.5) / N, rr = Math.sqrt(1 - z * z), a = k * 2.399963;
        u.set(rr * Math.cos(a), z, rr * Math.sin(a));
        const cc = L.debug.coordsOf(p.center.clone().addScaledVector(u, R));
        if (Math.abs(cc.l) < edge && cc.s > -10 && cc.s < 190) continue;     // the belt: part 5
        ray.set(p.center.clone().addScaledVector(u, R + 120), u.clone().negate());
        let top = -Infinity;
        for (const m of meshes) { const hit = ray.intersectObject(m)[0]; if (hit) top = Math.max(top, hit.point.distanceTo(p.center) - R); }
        const water = bio && bio.waterAt(cc.s, cc.l), feet = L.landH(u);
        n++;
        if (water && feet > top + 0.02) { waded++; if (feet > water.level - 0.5) off.push(["water", +cc.s.toFixed(1), +cc.l.toFixed(1)]); continue; }
        let gap = Math.abs(feet - top);
        if (gap > 0.12) {        // on a cliff a hand's width aside is a big step in height: his feet lie between the ground around
          let lo = top, hi = top;
          for (const [a, b] of [[0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]]) { const y = L.landH(L.debug.dirAt(cc.s + a / Math.max(0.2, Math.cos(cc.l / R)), cc.l + b)); lo = Math.min(lo, y); hi = Math.max(hi, y); }
          gap = Math.max(0, lo - top, top - hi) + (hi - lo > 0.6 ? 0 : gap);
        }
        worst = Math.max(worst, gap);
        if (gap > 0.12) off.push([+cc.s.toFixed(1), +cc.l.toFixed(1), +feet.toFixed(2), +top.toFixed(2)]);
      }
      return { n, waded, worst: +worst.toFixed(3), off: off.length, first: off.slice(0, 8), meshes: meshes.length };
    }, [name, i, edge]);
    c.ok(`${name}: over the whole star his feet stand on the ground as drawn (${r.n} points)`, r.n > 250 && r.off <= r.n * 0.01 && r.worst < 0.6, r);

    // no holes: nowhere is the ground far below all the land around it (a crack at the edge of a fine mesh)
    r = await ev(([name, i]) => {
      const d = window.__dbg, L = d[name], G = L.debug, p = d.planets[i], R = p.radius, u = new THREE.Vector3(), v = new THREE.Vector3(), holes = [], N = 26000;
      const e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
      for (let k = 0; k < N; k++) {
        const z = 1 - 2 * (k + 0.5) / N, rr = Math.sqrt(1 - z * z), a = k * 2.399963;
        u.set(rr * Math.cos(a), z, rr * Math.sin(a));
        const h = L.landH(u), c = G.coordsOf(v.copy(u).multiplyScalar(R).add(p.center));
        if (h > G.terrainH(c.s, c.l) - 0.6) continue;
        e1.set(0.3, 0.5, 0.8).cross(u).normalize(); e2.crossVectors(u, e1);
        let low = Infinity;
        for (let q = 0; q < 16; q++) {
          const t = q * Math.PI / 4, w = (q < 8 ? 4.6 : 2.3) / R;
          const cc = G.coordsOf(v.copy(u).addScaledVector(e1, Math.cos(t) * w).addScaledVector(e2, Math.sin(t) * w).normalize().multiplyScalar(R).add(p.center));
          low = Math.min(low, G.terrainH(cc.s, cc.l));
        }
        if (h < low - 0.4) holes.push([+c.s.toFixed(1), +c.l.toFixed(1), +h.toFixed(2), +low.toFixed(2)]);
      }
      return { holes: holes.length, first: holes.slice(0, 8) };
    }, [name, i]);
    c.ok(`${name}: no crack in the ground, at 26,000 points over the star`, r.holes === 0, r);

    // 3. what kills near the route kills far from it
    r = await ev(([name, spots]) => {
      const d = window.__dbg, L = d[name], P = d.P, out = [];
      d.setInvuln(0);
      for (const [s, l] of spots) {
        d.health = 3; P.invuln = 0;
        d.place(2, 0, 0.5); d.step(30); freeHero(); P.invuln = 0;
        d.place(s, l, 0.5); P.vel.set(0, 0, 0);
        let back = -1;
        for (let k = 0; k < 700 && back < 0; k++) { d.step(1); if (Math.abs(L.debug.coordsOf(P.pos).l) < 30) back = k; }
        out.push({ s, l, back });
      }
      d.health = 3;
      return out;
    }, [name, DEADLY[i]]);
    if (DEADLY[i].length) c.ok(`${name}: ${["the canyon", "", "the ink", "the lava"][i]} far from the route sends him back`, r.every(x => x.back > 0), r);

    // 4. no spot holds him
    r = await ev(([name, i]) => {
      const d = window.__dbg, L = d[name], P = d.P, p = d.planets[i], held = [], N = 44;
      d.setInvuln(1e6);
      let n = 0;
      for (let k = 0; k < N; k++) {
        const z = 1 - 2 * (k + 0.5) / N, rr = Math.sqrt(1 - z * z), a = k * 2.399963 + 0.7;
        const u = new THREE.Vector3(rr * Math.cos(a), z, rr * Math.sin(a)), c = L.debug.coordsOf(p.center.clone().addScaledVector(u, p.radius));
        if (Math.abs(c.l) < 30 && c.s > -10 && c.s < 190) continue;
        const h0 = L.landH(u) + 0.4;
        n++;
        let best = 0;
        for (const way of [0, 1, 2, 3]) {
          d.health = 3; P.invuln = 1e6;
          d.place(c.s, c.l, h0); d.step(12); P.vel.set(0, 0, 0);
          const from = P.pos.clone(), f = L.debug.worldPos(c.s + 1, c.l, 0).sub(L.debug.worldPos(c.s, c.l, 0)).normalize().applyAxisAngle(u, way * Math.PI / 2);
          d.keys.KeyW = true;
          for (let t = 0; t < 70; t++) { camDir.copy(f); d.keys.Space = t % 30 === 10; d.step(1); }
          d.keys.KeyW = false; d.keys.Space = false; d.step(1);
          best = Math.max(best, P.pos.distanceTo(from));
          if (best > 5) break;
        }
        if (best < 3) held.push([+c.s.toFixed(1), +c.l.toFixed(1), +best.toFixed(1)]);
      }
      return { n, held };
    }, [name, i]);
    c.ok(`${name}: dropped at ${r.n} places over the star, he walks away from every one`, r.held.length === 0 && r.n > 20, r.held);

    // 6. the rings
    if (i === 0) {
      r = await ev(() => { const W = window.__dbg.WindGardens; let top = -99; for (let l = -325; l <= 325; l += 0.5) top = Math.max(top, W.debug.terrainH(100, l)); return +top.toFixed(1); });
      c.ok("WindGardens: the canyon stays a deep ring, only the bridge crosses it", r < -20, r);
    }
    if (i === 3) {
      r = await ev(() => {
        const d = window.__dbg, F = d.FurnaceMoon, p = d.planets[3]; let wall = null, open = [];
        p.group.traverse(o => { if (o.name === "paint wall") wall = o; });
        if (!wall) return { wall: false };
        const ray = new THREE.Raycaster(); p.group.updateMatrixWorld(true);
        for (let l = -140; l <= 140; l += 7) {        // looking along the ground at chest height, across the wall
          const u = F.debug.worldPos(81, l, 0).sub(p.center).normalize(), g = Math.max(0, F.landH(u)) + 1.2;
          const a = F.debug.worldPos(78, l, g), b = F.debug.worldPos(84, l, g);
          ray.set(a, b.clone().sub(a).normalize());
          if (!ray.intersectObject(wall).length) open.push(l);
        }
        return { wall: true, open };
      });
      c.ok("FurnaceMoon: the paint wall is drawn wherever it stops him", r.wall && !r.open.length, r);
    }

    // 7. the budget off the route
    r = await ev(([name, i]) => {
      const d = window.__dbg, L = d[name], P = d.P, p = d.planets[i], out = [], N = 14;
      for (let k = 0; k < N; k++) {
        const z = 1 - 2 * (k + 0.5) / N, rr = Math.sqrt(1 - z * z), a = k * 2.399963 + 0.3;
        const u = new THREE.Vector3(rr * Math.cos(a), z, rr * Math.sin(a)), c = L.debug.coordsOf(p.center.clone().addScaledVector(u, p.radius));
        P.invuln = 1e6; d.place(c.s, c.l, L.landH(u) + 0.3); d.step(6);
        const f = L.debug.worldPos(c.s + 1, c.l, 0).sub(L.debug.worldPos(c.s, c.l, 0)).normalize();
        for (const way of [0, 1, 2, 3]) {
          camDir.copy(f).applyAxisAngle(u, way * Math.PI / 2); d.step(14);
          for (let q = 0; q < 4; q++) updatePlanetDetail();
          renderer.render(scene, camera);
          out.push([renderer.info.render.calls, renderer.info.render.triangles, +c.s.toFixed(0), +c.l.toFixed(0)]);
        }
      }
      const by = k => out.slice().sort((x, y) => y[k] - x[k])[0];
      return { calls: by(0), tris: by(1), mean: [Math.round(out.reduce((s, x) => s + x[0], 0) / out.length), Math.round(out.reduce((s, x) => s + x[1], 0) / out.length)] };
    }, [name, i]);
    c.ok(`${name}: off the route at most 350 draw calls and 350k triangles`, r.calls[0] <= 350 && r.tris[1] <= 350000, r);

    // 8. nothing starts from far away
    r = await ev(([name, edge, i]) => {
      const d = window.__dbg, L = d[name], P = d.P;
      window.goToStar(i); d.step(60); P.invuln = 1e6;
      freeHero();
      const cp = L.debug.checkpoint, before = JSON.stringify([cp, L.debug.splits]);
      d.place(2, 0, 0.4); d.step(20);
      let started = null;
      for (let s = 2; s < 190 && !started; s += 6) {
        P.invuln = 1e6;
        const l = edge + 12, u = L.debug.worldPos(s, l, 0).sub(d.active.center).normalize();
        d.place(s, l, Math.max(0.2, L.landH(u) + 0.2)); d.step(4);
        if (Drama.locked) started = s;
      }
      return { same: JSON.stringify([L.debug.checkpoint, L.debug.splits]) === before, before, after: L.debug.checkpoint, started };
    }, [name, edge, i]);
    c.ok(`${name}: passing beside the route starts no scene and takes no checkpoint`, r.same && r.started === null, r);
    c.ok(`${name}: no page errors`, h.errors.length === 0, h.errors);
    return belt;
  } finally { await h.close(); }
}

(async () => {
  const c = H.checker("roaming"), stars = only.map(k => k - 1);
  // 5. the old belt: a page with the wall, for all the stars
  const old = (async () => {
    const h = await H.open({ query: "?fx=-roam", viewport: { width: 640, height: 360 } }), out = {};
    for (const i of stars) {
      out[i] = await h.page.evaluate(beltHeights, [LV[i], EDGE[i], i]);
      const l = await h.page.evaluate(([name, edge]) => {
        const d = window.__dbg, L = d[name], P = d.P; P.invuln = 1e6;
        d.place(6, edge - 3, L.debug.terrainH(6, edge - 3) + 0.4); d.keys.KeyW = true;
        for (let k = 0; k < 200; k++) { const q = L.debug.coordsOf(P.pos); camDir.copy(L.debug.worldPos(q.s, q.l + 1, 0).sub(L.debug.worldPos(q.s, q.l, 0)).normalize()); d.step(1); }
        d.keys.KeyW = false;
        return L.debug.coordsOf(P.pos).l;
      }, [LV[i], EDGE[i]]);
      c.ok(`${LV[i]}: ?fx=-roam brings the old wall back`, l <= EDGE[i] + 0.5, +l.toFixed(1));
    }
    await h.close();
    return out;
  })();
  // two pages at a time: four together open too slowly on a busy machine
  const now = [], queue = stars.map((i, k) => [i, k]);
  await Promise.all([0, 1].map(async () => { while (queue.length) { const [i, k] = queue.shift(); now[k] = await star(i, c); } }));
  const was = await old;
  stars.forEach((i, k) => {
    let worst = 0, moved = 0;
    was[i].forEach((v, n) => { const g = Math.abs(v - now[k][n]); if (g > 1e-6) moved++; worst = Math.max(worst, g); });
    // on star 1 the dunes and hills near the old wall are part of the mesh the hero stands on in both
    c.ok(`${LV[i]}: inside the old belt the ground is the same with and without roaming (${was[i].length} points)`, was[i].length > 1000 && worst < 0.01, { worst, moved });
  });
  process.exit(c.report() ? 1 : 0);
})();
