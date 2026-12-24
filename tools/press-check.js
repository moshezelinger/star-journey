/* The hero lays his hands on what he keeps walking into (js/press.js, issue #172).
     node tools/press-check.js                  about half a minute
     node tools/press-check.js --sheet <label>  also writes docs/frames/press-<label>.jpg
   He walks with the real input into a crate, the brake stand, a boulder, a cracked wall and the shrine:
   are his wrists at the surface, does he lean, does he let go when he turns, strikes or jumps, and does a
   run along the wall leave his arms alone. */
const path = require("path");
const H = require("./harness");
const at = process.argv.indexOf("--sheet"), label = at >= 0 ? process.argv[at + 1] : null;

(async () => {
  const c = H.checker("hands on what stops him");
  const h = await H.open({ viewport: { width: 800, height: 450 }, query: "?q=high" }), p = h.page, tiles = [];
  await p.evaluate(() => {
    const d = window.d = __dbg, V = THREE.Vector3;
    window.enter = (star, lv) => {
      goToStar(star); window.L = d[lv].debug;
      if (star === 1) { d.step(5); L.state.talked.landing = L.state.talked.wall = true; }
      for (let i = 0; i < 400 && (Drama.locked || i < 30); i++) d.step(1);
    };
    window.go = (dir, n) => { for (let f = 0; f < n; f++) { camDir.copy(dir).addScaledVector(P.up, -dir.dot(P.up)).normalize(); keys.KeyW = true; d.step(1); } keys.KeyW = false; };
    // walk from (s, l) toward (ts, tl)
    window.walk = (s, l, ts, tl, n) => {
      const h = L.terrainH(s, l); for (let i = 0; i < 400 && Drama.locked; i++) d.step(1); P.health = 3; P.invuln = 99;      // no goomba in the middle of it
      d.place(s, l, h + 0.05); d.step(2);
      const t = window.way = L.worldPos(ts, tl, h).sub(L.worldPos(s, l, h)).normalize(); P.face.copy(t); go(t, n);
    };
    const bone = (n, o) => player.userData.bones[n].getWorldPosition(o);
    window.handsNow = () => {
      player.updateMatrixWorld(true);
      const lv = levelOf(active), feet = P.pos.distanceTo(active.center) - active.radius, out = { w: +Press.w.toFixed(2), high: Press.high, reach: [], gap: [] };
      for (const n of ["HandR_028", "HandL_020"]) {
        const q = bone(n, new V()); out.reach.push(+Math.min(q.distanceTo(Press.at[0]), q.distanceTo(Press.at[1])).toFixed(3));
        // from his wrist on, into the thing: how far is its surface
        let k = -0.1; for (; k < 0.5; k += 0.01) if (lv.query(q.clone().addScaledVector(Press.n, -k), feet + Press.high - 0.65).blocked) break;
        out.gap.push(+k.toFixed(2));
      }
      const hd = bone("Head_011", new V()).sub(P.pos); out.lean = +(-hd.dot(Press.n) - 0).toFixed(2);
      return out;
    };
    window.side = left => {
      const m = P.pos.clone().addScaledVector(P.up, 0.75), r = new V().crossVectors(way, P.up).normalize();
      camera.position.copy(m).addScaledVector(r, left ? -2.3 : 2.3).addScaledVector(way, -0.9).addScaledVector(P.up, 0.35); camera.up.copy(P.up); camera.lookAt(m); camera.updateMatrixWorld();
      updatePlanetDetail(); player.visible = true; renderer.render(scene, camera); renderer.render(scene, camera);
      return renderer.domElement.toDataURL("image/png").split(",")[1];
    };
  });
  const things = [
    ["star 1, the crate", 0, "WindGardens", () => { const x = L.layout.crate; walk(x.s - 2, x.l, x.s, x.l, 45); }],
    ["star 1, the brake", 0, "WindGardens", () => { const x = L.layout.lever; walk(x.s - 1.6, x.l, x.s, x.l, 45); }],
    ["star 2, a boulder", 1, "BasaltMines", () => { const x = L.layout.boulders[0]; walk(x.s - 2.6, x.l, x.s, x.l, 45); }],
    ["star 2, the cracked wall", 1, "BasaltMines", () => { const x = L.layout.spur.wallS; walk(x - 2, -1.2, x, -1.2, 50); }],
    ["star 4, the shrine", 3, "FurnaceMoon", () => { const x = L.layout.shrine; walk(x.s - 2.6, x.l, x.s, x.l, 45); }]
  ];
  let was = -1;
  for (const [name, star, lv, run] of things) {
    if (star !== was) { await p.evaluate(([a, b]) => enter(a, b), [star, lv]); was = star; }
    await p.evaluate(run);
    const r = await p.evaluate(() => handsNow());
    c.ok(name + ": both wrists at its surface", r.w > 0.85 && r.reach.every(x => x < 0.09) && r.gap.every(x => x > 0 && x < 0.2), r);
    if (label) tiles.push(await p.evaluate(() => side(false)));
  }
  await p.evaluate(([a, b]) => enter(a, b), [0, "WindGardens"]);
  let r = await p.evaluate(() => {
    const x = L.layout.crate, to = n => { L.resetCrate(); walk(x.s - 2, x.l, x.s, x.l, 45); const w = Press.w; n(); return [+w.toFixed(2), +Press.w.toFixed(2)]; };
    const back = to(() => go(way.clone().negate(), 16)), still = to(() => d.step(16));
    const punch = to(() => { d.punch(); go(way, 5); }), gone = L.crateGone, again = to(() => {})[0];
    const jump = to(() => { d.jump ? d.jump() : (keys.Space = true); go(way, 12); keys.Space = false; });
    return { back, still, punch, gone, again, jump };
  });
  c.ok("he lets go when he turns back, stops, jumps or strikes (at once: before the fist lands), and leans again after", r.back[0] > 0.9 && r.back[1] < 0.12 && r.still[0] > 0.9 && r.still[1] < 0.12 && r.jump[0] > 0.9 && r.jump[1] < 0.35 && r.punch[0] > 0.9 && r.punch[1] < 0.12 && !r.gone && r.again > 0.9, r);
  r = await p.evaluate(() => {
    L.resetCrate(); const x = L.layout.crate; let most = 0; walk(x.s - 1.35, x.l - 0.9, x.s - 1.35 + 1, x.l - 0.9 + 1.1, 1);
    for (let i = 0; i < 24; i++) { go(way, 1); most = Math.max(most, Press.w); }
    walk(4, 0, 5, 0, 30); return { most: +most.toFixed(2), open: Press.w };
  });
  c.ok("a run along it, and a run in the open, leave his arms alone", r.most < 0.05 && r.open === 0, r);
  // his blow at the brake is a pull: both hands on the bar while the lever goes over, then they let go
  r = await p.evaluate(() => {
    const x = L.layout.lever, k = L.state.blades, out = []; for (const [ds, dl] of [[-1.5, 0], [1.5, 0], [0.2, -1.5]]) {
      k.state = "spin"; k.w = 0.6; L.state.pull = null; walk(x.s + ds, x.l + dl, x.s, x.l, 1); d.step(40); P.pos.copy(L.worldPos(x.s + ds, x.l + dl, L.terrainH(x.s + ds, x.l + dl) + 0.03)); P.vel.set(0, 0, 0); P.face.copy(way); d.step(2);
      d.punch(); let best = 9, seen = 0; for (let i = 0; i < 70; i++) { d.step(1); const Q = L.state.pull; if (!Q || Q.t < 0.3 || Q.t > 0.5) continue; seen++; player.updateMatrixWorld(true); const g = L.brakeAt(), m = Math.max(...["HandR_028", "HandL_020"].map(n => { const q = player.userData.bones[n].getWorldPosition(new THREE.Vector3()); return Math.min(q.distanceTo(g[0]), q.distanceTo(g[1])); })); best = Math.min(best, m); }
      out.push({ far: +best.toFixed(3), seen, braked: k.state !== "spin", after: !L.state.pull });
    }
    return out;
  });
  c.ok("his blow at the brake: both hands on its bar, the lever goes over, and he lets go", r.every(x => x.seen > 5 && x.far < 0.2 && x.braked && x.after), r);
  // the crate is heavy: it starts slowly, slides straight, keeps on the ground, stops with him, and takes him along
  r = await p.evaluate(() => {
    L.resetCrate(); const x = L.crate, s0 = x.s, me = () => L.coordsOf(P.pos.clone().sub(active.center).normalize());
    walk(x.s - 1.6, 0.1, x.s, 0.1, 40); const early = x.v; go(way, 90); const fast = x.v, w = Press.w, load = Press.load, s1 = x.s, gap = x.s - 0.9 - me().s;
    d.step(30); const still = x.v; go(way, 700); const end = [x.s, x.l], stood = L.query(L.worldPos(x.s, x.l, 0.1), 0.1).blocked;
    P.pos.copy(L.worldPos(x.s - 1.7, x.l, 0.1)); P.vel.set(0, 0, 0); P.face.copy(way); d.step(2); d.punch(); d.step(20);
    return { early, fast, w, load, moved: s1 - s0, gap, still, end, stood, broken: L.crateGone };
  });
  c.ok("the crate is heavy: a slow start, then a slow walk behind it", r.moved > 0.4 && r.moved < 2 && r.early < r.fast && r.fast > 0.5 && r.fast < 1 && r.load > 0.5 && r.gap > 0.15 && r.gap < 0.45, r);
  c.ok("it stops with him, stays inside its ground, and still breaks where it stands", r.still === 0 && r.end[0] <= 30.5 && Math.abs(r.end[1]) < 0.01 && r.stood && r.broken, r);
  c.ok("no script errors", !h.errors.length, h.errors.slice(0, 3));
  await h.close();
  if (label) {
    const sharp = require("sharp"), out = path.join(__dirname, "../docs/frames/press-" + label + ".jpg");
    const parts = await Promise.all(tiles.map(async (t, i) => ({ input: await sharp(Buffer.from(t, "base64")).resize(640, 360).toBuffer(), left: (i % 2) * 640, top: (i >> 1) * 360 })));
    await sharp({ create: { width: 1280, height: 360 * Math.ceil(tiles.length / 2), channels: 3, background: "#000" } }).composite(parts).jpeg({ quality: 82 }).toFile(out);
    console.log("sheet:", out);
  }
  c.report();
})();
