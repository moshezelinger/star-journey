"use strict";
// The friends take part in the fight with Bowser (issue #174, js/crew.js):
// - each time he winds up, and each time something happens, every friend there changes his pose within
//   0.6 s, measured on the parts that are drawn (his place, his head, his arms);
// - the same thing twice in a row brings a different move, and no more than two friends do the same
//   move at once;
// - what they feel follows the fight: more afraid on the last heart than on three, more hopeful with
//   each friend freed;
// - while he winds up their heads point at him, when the hero is hurt at the hero;
// - a real charge into a cage, a real power punch and a real wound reach them (not only event());
// - a caged friend stays inside the bars, and nothing piles up while a scene stops the world;
// - the close-up: a wound, a cracked cage and a first wind-up open it, the same wind-up again does not,
//   nor a friend the player already sees well; it lies inside the screen, under the hearts and the
//   messages and clear of the buttons, on a computer and on a phone either way; it draws the friend and
//   one disc and nothing else, and leaves nothing behind;
// - the draw calls are the same with and without; with ?fx=-crew they stand as before; no page errors.
//   node tools/crew-check.js
const H = require("./harness");

const enter = async h => {
  await h.page.evaluate(() => { window.__dbg.goTo(3); window.__dbg.step(10); });
  await h.page.waitForFunction(() => { const m = window.__dbg.FurnaceMoon.debug.models(); return ["dk", "yoshi", "toad", "bowser"].every(k => m[k].model && m[k].model.ready); }, null, { timeout: 60000 });
  await h.page.evaluate(() => {
    const d = window.__dbg, f = d.FurnaceMoon.debug; f.skipToBowser();
    d.place(100, 0, f.terrainH(100, 0) + 0.05);
    for (let i = 0; i < 900 && !f.state.caged; i++) d.step(1);
    for (let i = 0; i < 300 && Drama.locked; i++) d.step(1);
    window.WHO = ["luigi", "dk", "yoshi", "toad"];
    window.models = f.models(); for (const k of WHO) for (let p = models[k]; p; p = p.parent) p.visible = true;   // a star shows with its first drawn frame
    window.go = n => { for (let i = 0; i < n; i++) { d.step(1); Characters.speaker(Dialogue.speaker); Characters.update(1 / 60); } };
    window.calm = n => { for (let i = 0; i < n; i += 30) { f.setBowser("idle"); d.P.invuln = 0; go(30); } };
    // the character that is drawn for a friend: the installed model's, or the one built in code
    window.live = who => Characters.rigs().find(c => { let at = null; for (let p = c.root; p; p = p.parent) if (p === models[who]) at = p; if (!at) return false; for (let p = c.probe; p && p !== at.parent; p = p.parent) if (!p.visible) return false; return true; });
    window.pose = who => { const c = live(who), o = models[who], q = x => x.quaternion.clone(); return { p: o.position.clone(), parts: [q(o)].concat([c.head].concat(c.walk.arms).filter(Boolean).map(q)), s: o.scale.y }; };
    window.apart = (a, b) => Math.max(a.p.distanceTo(b.p) * 2.5, Math.abs(a.s - b.s) * 2.5, ...a.parts.map((x, i) => x.angleTo(b.parts[i])));
  });
};

(async () => {
  const t0 = Date.now();
  const hs = await Promise.all(["", "", "?fx=-crew"].map(query => H.open({ viewport: { width: 320, height: 200 }, query })));
  const [h, real, off] = hs, c = H.checker("the friends in the fight");
  await Promise.all(hs.map(enter));
  const events = h.page.evaluate(() => {
    const d = window.__dbg, f = d.FurnaceMoon.debug, out = { late: [], least: 9, n: 0, gaze: {}, out: 0, paused: 0 };
    const V = THREE.Vector3;
    d.P.health = 3; d.place(98, -3, f.terrainH(98, -3) + 0.05); calm(60);
    // how far a head points from what it should look at, about the friend's own up
    const off = (who, at) => {
      const cc = live(who), up = new V(0, 1, 0).applyQuaternion(models[who].getWorldQuaternion(new THREE.Quaternion()));
      cc.head.updateWorldMatrix(true, false);
      const fw = new V(0, 0, 1).applyQuaternion(cc.head.getWorldQuaternion(new THREE.Quaternion())), to = at.clone().sub(cc.head.getWorldPosition(new V()));
      return fw.addScaledVector(up, -fw.dot(up)).angleTo(to.addScaledVector(up, -to.dot(up)));
    };
    const cageOf = who => f.layout.cages.find(x => x.who === who);
    const inside = () => { for (const who of WHO) { const g = cageOf(who), at = f.coordsOf(models[who].getWorldPosition(new V())); out.out = Math.max(out.out, Math.hypot(at.s - g.s, at.l - g.l)); } };
    const see = (name, run) => {
      calm(210);
      const was = {}, most = {}; for (const w of WHO) { was[w] = pose(w); most[w] = 0; }
      run();
      for (let i = 0; i < 36; i++) { go(1); inside(); for (const w of WHO) most[w] = Math.max(most[w], apart(was[w], pose(w))); }
      for (const w of WHO) { out.n++; if (most[w] < out.least) { out.least = most[w]; out.weak = name + " " + w; } if (most[w] < 0.25) out.late.push([name, w, +most[w].toFixed(2)]); }
    };
    const foe = () => models.bowser.getWorldPosition(new V()), hero = () => d.P.pos.clone();
    for (const s of Object.keys(Crew.TELLS)) if (Crew.TELLS[s].say) see(s, () => {
      f.setBowser(s === "rain" || s === "fissure" ? "roar" : s);
      if (s === "rain" || s === "fissure") { f.state.hazard = { kind: s, spots: [], end: 2.2, a: 0, reach: 9 }; f.setBowser(s); }
    });
    for (const e of ["hurt", "fall", "crack", "freed", "won", "safe", "open"]) see(e, () => Crew.event(e, "dk"));
    // where they look
    // (the timid one may turn his back on purpose: the move "turn"; then he is asked again)
    for (let i = 0; i < 8 && Object.keys(out.gaze).length < 4; i++) {
      calm(180); f.setBowser("inhale"); go(40);
      for (const w of WHO) if (!out.gaze[w] && Crew.feels(w).move !== "turn") out.gaze[w] = [off(w, foe())];
    }
    calm(180); Crew.event("hurt"); go(40); f.setBowser("idle"); for (const w of WHO) out.gaze[w].push(off(w, hero()));
    // the same thing many times: the moves from the log
    out.again = 0; out.crowd = 0; const last = {};
    for (const e of ["hurt", "snort", "crack", "freed"]) for (let i = 0; i < 9; i++) {
      const n = Crew.log.length, t = Crew.log.length ? Crew.log[Crew.log.length - 1].t : 0;
      f.setBowser("idle"); go(3);
      if (e === "snort") f.setBowser("snort"); else Crew.event(e, "dk");
      go(33);
      const now = Crew.log.filter(x => x.t > t && (x.why === e || x.why === "tell:" + e)), count = {};
      for (const x of now) { if (e !== "crack" && e !== "freed" || x.who !== "dk") { if (last[e + x.who] === x.move) out.again++; last[e + x.who] = x.move; } count[x.move] = (count[x.move] || 0) + 1; }
      out.crowd = Math.max(out.crowd, ...Object.values(count)); out.heard = (out.heard || 0) + now.length;
    }
    // a scene has stopped the world: they go on, and nothing piles up
    const paused = d.FurnaceMoon.crew(d.P);
    for (let i = 0; i < 900; i++) { Crew.update(1 / 60, paused, d.P, true); Characters.update(1 / 60); }
    for (const who of WHO) { const g = cageOf(who), at = models[who].getWorldPosition(new V()).distanceTo(f.worldPos(g.s, g.l, f.terrainH(g.s, g.l) + 0.25)); out.paused = Math.max(out.paused, at); }
    // the time it takes
    const stage = d.FurnaceMoon.crew(d.P), t1 = performance.now(); for (let i = 0; i < 2000; i++) Crew.update(1 / 60, stage, d.P, false); out.ms = (performance.now() - t1) / 2000;
    return out;
  });
  const feelings = real.page.evaluate(() => {
    const d = window.__dbg, f = d.FurnaceMoon.debug, out = { fear: {}, hope: {} };
    const settle = () => { calm(600); };
    d.P.health = 3; settle(); for (const w of WHO) { const s = Crew.feels(w); out.fear[w] = [s.fear]; out.hope[w] = [s.hope]; }
    d.P.health = 1; settle(); for (const w of WHO) out.fear[w].push(Crew.feels(w).fear);
    d.P.health = 3;
    // the hero is really hurt
    const seen = why => Crew.log.filter(x => x.why === why).length;
    let n = seen("hurt"); d.P.invuln = 0; const hp = d.P.health;
    d.place(f.state.bowser.s - 1, f.state.bowser.l, f.terrainH(f.state.bowser.s - 1, 0) + 0.05); f.setBowser("charge"); Object.assign(f.state.bowser, { ds: -1, dl: 0, left: 4, speed: 8 });
    for (let i = 0; i < 200 && d.P.health === hp; i++) d.step(1);
    go(60); out.hurt = [hp - d.P.health, seen("hurt") - n];
    for (let i = 0; i < 400 && Drama.locked; i++) d.step(1);
    // Bowser really runs into two cages, and the hero really breaks them
    d.P.hasPower = true; out.cages = [];
    for (const i of [0, 1]) {
      const cg = f.layout.cages[i], ds = cg.s - f.layout.arena.s, dl = cg.l, L = Math.hypot(ds, dl); n = [seen("crack"), seen("freed"), seen("stand")];
      d.P.health = 3; f.setBowser("idle"); d.place(f.layout.arena.s, -cg.l * 1.6, 1); d.P.invuln = 99; go(2);
      Object.assign(f.state.bowser, { s: f.layout.arena.s, l: 0, ds: ds / L, dl: dl / L, left: L + 4, speed: 9 }); f.setBowser("charge");
      for (let k = 0; k < 200 && f.cages[i] === "locked"; k++) d.step(1);
      go(40); d.place(cg.s - 2, cg.l, f.terrainH(cg.s, cg.l) + 0.05); f.setBowser("dazed"); d.step(20);
      for (let k = 0; k < 90; k++) { f.setBowser("dazed"); d.P.charge = 1; Characters.update(1 / 60); d.step(1); }
      const s = Crew.feels(cg.who), brace = s && s.move;
      d.P.charge = 0; d.P.punchPower = true; d.FurnaceMoon.punchHit(d.P, d.P.face, d.P.up); go(50);
      out.cages.push([f.cages[i], seen("crack") - n[0], seen("freed") - n[1], brace]);
      for (let k = 0; k < 400 && Drama.locked; k++) d.step(1);
    }
    settle(); for (const w of WHO) out.hope[w].push(Crew.feels(w).hope);
    // the fight is over: they are handed back to the level
    const o = models.yoshi; f.state.hanging = true; const stage = d.FurnaceMoon.crew(d.P); f.state.hanging = false; Crew.update(1 / 60, stage, d.P, false);
    out.after = [Crew.count, o.scale.y, Characters.rigs().filter(x => x.act).length];
    return out;
  });
  const still = off.page.evaluate(() => {
    const d = window.__dbg, f = d.FurnaceMoon.debug, out = { most: 0, count: 0 }, V = THREE.Vector3;
    calm(120); f.setBowser("snort"); Crew.event("hurt"); go(30); out.count = Crew.count;
    for (const cg of f.layout.cages) out.most = Math.max(out.most, models[cg.who].getWorldPosition(new V()).distanceTo(f.worldPos(cg.s, cg.l, f.terrainH(cg.s, cg.l) + 0.25)));
    return out;
  });
  const [e, r, o] = await Promise.all([events, feelings, still]);
  // the close-up picture, on three screens
  const views = [];
  for (const [w, hgt] of [[960, 540], [390, 844], [740, 360]]) {
    await real.page.setViewportSize({ width: w, height: hgt });
    views.push(await real.page.evaluate(() => {
      const d = window.__dbg, f = d.FurnaceMoon.debug, out = {}, who = "toad";
      for (let i = 0; i < 400 && Drama.locked; i++) d.step(1);
      d.P.health = 3; f.state.final = false; const quiet = () => { for (let i = 0; i < 20; i++) { f.setBowser("idle"); d.P.invuln = 9; go(30); } };
      const draw = () => { renderer.render(scene, camera); const plain = renderer.info.render.calls; FriendView.render(0.3); return plain; };
      const shut = () => { for (let i = 0; i < 12; i++) FriendView.render(0.3); };
      Crew.clear(); d.place(88, 0, f.terrainH(88, 0) + 0.05); quiet(); shut();
      // what opens it
      f.setBowser("snort"); go(30); out.tell = FriendView.on; shut(); quiet();
      f.setBowser("snort"); go(30); out.again = FriendView.on; shut(); quiet();
      Crew.event("crack", who); go(8); out.crack = FriendView.on; shut(); quiet();
      Crew.event("hurt"); go(25); out.hurt = FriendView.on; out.obj = !!FriendView.obj;
      // what it draws: him and the disc
      let own = 0; const layer = new THREE.Layers(); layer.set(7); FriendView.obj.traverse(m => { if (m.isMesh && m.layers.test(layer)) { for (let p = m; p; p = p.parent) if (!p.visible) return; own++; } });
      let all = 0; scene.traverse(m => { if (m.isMesh && m.layers.test(layer)) { for (let p = m; p; p = p.parent) if (!p.visible) return; all++; } });
      const before = draw(); out.calls = [FriendView.calls, own, all];
      // where it lies
      const box = FriendView.box(), hit = id => { const e = document.getElementById(id); if (!e) return false; const s = getComputedStyle(e), q = e.getBoundingClientRect(); if (s.visibility === "hidden" || s.display === "none" || +s.opacity === 0 || !q.width) return false; return q.left < box.x + box.size / 2 && q.right > box.x - box.size / 2 && q.top < box.y + box.size / 2 && q.bottom > box.y - box.size / 2; };
      toast("בדיקה: הודעה באורך של שורה אחת", 60000); const free = ["hearts", "toast", "hint", "guidanceGoal", "jumpBtn", "punchBtn", "planetName"].filter(id => { const b = FriendView.box(); Object.assign(box, b); return hit(id); });
      out.over = free; out.inside = box.x - box.size / 2 >= 0 && box.y - box.size / 2 >= 0 && box.x + box.size / 2 <= innerWidth && box.y + box.size / 2 <= innerHeight; out.size = Math.round(box.size);
      shut(); let left = 0; scene.traverse(m => { if (m.isMesh && m.layers.test(layer)) left++; }); out.left = [FriendView.on, left, draw() - before];
      // a friend he already sees well
      const at = models[who].getWorldPosition(new THREE.Vector3()); camera.position.copy(at).addScaledVector(f.dirAt(111, -9), 1).addScaledVector(f.dirAt(105, -9), 3); camera.lookAt(at); camera.updateMatrixWorld(); out.seen = FriendView.seen(models[who], who);
      return out;
    }));
  }
  const cost = await Promise.all([h, off].map(x => x.page.evaluate(() => {
    const f = window.__dbg.FurnaceMoon.debug; f.setBowser("idle"); go(2);
    camera.up.copy(f.dirAt(86, 0)); camera.position.copy(f.worldPos(84, 0, 9)); camera.lookAt(f.worldPos(103, 0, 1)); camera.updateMatrixWorld();
    // only the friends: the rest of the scene has its own clock on each page
    const n = [0, 0]; for (const w of WHO) models[w].traverse(m => { if (!m.isMesh) return; for (let p = m; p; p = p.parent) if (!p.visible) return; n[0]++; n[1] += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; }); return n;
  })));
  const every = (g, f) => Object.values(g).every(f), short = g => Object.fromEntries(Object.entries(g).map(([k, v]) => [k, v.map(x => +x.toFixed(2))]));
  c.ok("every friend changes his pose within 0.6 s of each thing that happens (" + e.n + " times)", !e.late.length, e.late.length ? e.late : "the least change " + e.least.toFixed(2) + ", " + e.weak);
  c.ok("the same thing twice in a row: a different move", e.again === 0 && e.heard >= 130, { same: e.again, moves: e.heard });
  c.ok("no more than two friends in the same move at once", e.crowd <= 2, e.crowd);
  c.ok("they are more afraid on the last heart than on three", every(r.fear, v => v[1] > v[0] + 0.1), short(r.fear));
  c.ok("they are more hopeful once two friends are free", every(r.hope, v => v[1] > v[0] + 0.15), short(r.hope));
  c.ok("their heads point at Bowser while he winds up, at the hero when he is hurt", every(e.gaze, v => v[0] < 0.7 && v[1] < 0.7), short(e.gaze));
  c.ok("a real wound reaches all four", r.hurt[0] > 0 && r.hurt[1] === 4, r.hurt);
  c.ok("a real charge into a cage and a real power punch reach them", r.cages.every(x => x[0] === "open" && x[1] === 4 && x[2] === 4), r.cages);
  c.ok("the friend in a cracked cage braces while the hero draws his fist at it", r.cages.every(x => x[3] === "brace"));
  c.ok("a caged friend stays inside the bars", e.out < 0.3, +e.out.toFixed(2));
  c.ok("nothing piles up while a scene stops the world", e.paused < 0.9, +e.paused.toFixed(2));
  c.ok("handed back when the fight is over", r.after[0] === 0 && r.after[1] === 1 && r.after[2] === 0, r.after);
  c.ok("a first wind-up, a cracked cage and a wound open the close-up; the same wind-up again does not", views.every(v => v.tell && !v.again && v.crack === "toad" && v.hurt), views.map(v => [v.tell, v.again, v.crack, v.hurt]));
  c.ok("not for a friend the player already sees well", views.every(v => v.seen));
  c.ok("the close-up lies inside the screen, clear of the hearts, the messages and the buttons", views.every(v => v.inside && !v.over.length && v.size >= 84), views.map(v => [v.size, v.over]));
  c.ok("the close-up draws the friend and one disc, and leaves nothing behind", views.every(v => v.calls[0] <= v.calls[1] + 1 && v.calls[1] === v.calls[2] && !v.left[0] && v.left[1] === 0), views.map(v => [v.calls, v.left]));
  c.ok("no meshes and no triangles of its own", cost[0].join() === cost[1].join(), cost);
  c.ok("it is cheap", e.ms < 0.4, e.ms.toFixed(3) + " ms a frame");
  c.ok("?fx=-crew: they stand as before", o.count === 0 && o.most < 0.01, o);
  c.ok("no page errors", hs.every(x => !x.errors.length), hs.flatMap(x => x.errors).slice(0, 3));
  const failed = c.report();
  console.log(((Date.now() - t0) / 1000).toFixed(0) + " s");
  await Promise.all(hs.map(x => x.close()));
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
