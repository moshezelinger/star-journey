"use strict";
// The short scenes at the big moments (js/drama.js, issue #33), played in full.
//   node tools/drama-check.js            -> checks only
//   node tools/drama-check.js --shots    -> also writes tools/out/drama-*.png (the middle of each scene)
// Each moment is reached through the level's own code (a debug shortcut puts the level just before it),
// then the scene is watched frame by frame: it runs, it plays notes, it holds the hero still and keeps him
// safe, the camera looks at what it shows, and control comes back at its end.
const H = require("./harness");

(async () => {
  const shots = process.argv.includes("--shots");
  const h = await H.open({ scenes: true });
  const { page } = h;
  const c = H.checker("drama");
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const frame = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));

  // in the page: watch a scene that has just been cued. mid = where in the scene to look (0..1 of its length)
  await ev(() => {
    window.__watch = (name, mid) => {
      const d = window.__dbg, D = d.Drama, V3 = THREE.Vector3;
      const r = { name };
      for (let i = 0; i < 60 * 12 && D.active !== name; i++) d.step(1);
      r.ran = D.active === name;
      if (!r.ran) { r.scenes = D.stats.scenes.slice(-6); return r; }
      r.tune = D.tune;
      // locked: pushing forward does not move him along the ground (a fall to the ground does not count);
      // safe: a hit does not cost a heart
      const p0 = d.P.pos.clone(), hp0 = d.health;
      d.keys.KeyW = true; d.step(12); d.keys.KeyW = false;
      const mv = d.P.pos.clone().sub(p0), up = d.P.pos.clone().sub(d.active.center).normalize();
      r.moved = +mv.addScaledVector(up, -mv.dot(up)).length().toFixed(2);
      d.setInvuln(0); d.hurt(); r.hurt = d.health < hp0; d.health = hp0;
      // the middle of the scene: where the camera looks against where its subject is
      const want = (mid === undefined ? 0.5 : mid);
      for (let i = 0; i < 60 * 12 && D.active === name && D.time < window.__sceneLen * want; i++) d.step(1);
      r.t = +D.time.toFixed(2);
      const tgt = D.lookTarget(), cam = d.camera, fw = cam.getWorldDirection(new V3());
      if (tgt) r.aim = +(Math.acos(Math.min(1, fw.dot(tgt.clone().sub(cam.position).normalize()))) * 180 / Math.PI).toFixed(1);
      r.shot = d.camShot.kind;
      r.bars = document.querySelector("#cine").classList.contains("bars");
      r.played = D.stats.played.slice(-3);
      r.notes = D.stats.notes;
      return r;
    };
    // the rest of the scene and the scenes queued after it; then control is back
    window.__finish = () => {
      const d = window.__dbg, D = d.Drama;
      // until there has been no scene for a second and a half (a gate that opens right after a scene gets its own)
      // and at the moment it hands back: which way the follow camera faces, against what the scene showed
      let quiet = 0, facing;
      for (let i = 0; i < 60 * 30 && quiet < 90; i++) {
        d.step(1); quiet = D.active ? 0 : quiet + 1;
        if (quiet === 1 && facing === undefined) {
          const hp = D.handoff();
          if (hp) { const to = GameShared.projectTangent(hp.clone().sub(d.P.pos), d.P.up); facing = +(Math.acos(Math.min(1, to.dot(GameShared.projectTangent(d.camDir.clone(), d.P.up)))) * 180 / Math.PI).toFixed(1); }
          else facing = null;
        }
      }
      const r = { over: !D.active, locked: D.locked(), facing };
      const p0 = d.P.pos.clone();
      d.keys.KeyW = true; d.step(20); d.keys.KeyW = false;
      r.moves = +d.P.pos.distanceTo(p0).toFixed(2);
      r.shot = d.camShot.kind; r.w = +d.camShot.w.toFixed(2);
      return r;
    };
  });
  const run = async (label, name, setup, mid, check) => {
    await ev(setup);
    await ev(([n]) => { window.__sceneLen = { arrive: 2.1, gate: 3.9, solve: 2.2, lose: 2.4, villain: 2.4, evilHero: 3.8, bossIntro: 2.6, heroCured: 3.4,
      apeRescue: 5.3, jrFlee: 3.2, bossArrive: 4.6, friendFree: 1.7, bossRage: 2.0, bossDown: 3.6, jrHang: 2.6 }[n] || 2; }, [name]);
    const r = await ev(([n, m]) => window.__watch(n, m), [name, mid]);
    if (shots && r.ran) { await frame(); await h.shot("drama-" + label); }
    const ok = r.ran && r.notes > 0 && (!r.tune || r.played.includes(r.tune)) && r.moved < 0.3 && !r.hurt;
    c.ok(label + ": the scene runs, plays its tune, holds the hero still and safe", ok, r);
    if (check) check(r);
    return r;
  };
  const aimOk = (label, r, max) => c.ok(label + ": the camera looks at what the scene shows (< " + (max || 20) + " deg)", r.aim !== undefined && r.aim < (max || 20), { aim: r.aim, t: r.t, shot: r.shot });
  const finish = async (label) => { const f = await ev(() => window.__finish()); c.ok(label + ": control comes back after it", f.over && !f.locked && f.moves > 0.5 && f.w < 0.05, f); return f; };

  // ---------- landing on a star ----------
  let r = await run("arrive", "arrive", () => {
    window.goToStar(0);
    window.__title = { title: document.querySelector("#cineTitle").classList.contains("show"), text: document.querySelector("#cineTitle").textContent };
  }, 0.3, (r) => {
    aimOk("arrive", r);
  });
  r = await ev(() => Object.assign(window.__title, { dist: +window.__dbg.cam.dist.toFixed(1) }));
  c.ok("arrive: the star's title shows, the camera starts high above", r.title && /Star 1 of 4/.test(r.text) && /Wind Gardens/.test(r.text) && r.dist > 12, r);
  await finish("arrive");
  r = await ev(() => ({ dist: +window.__dbg.cam.dist.toFixed(1) }));
  c.ok("arrive: it ends at the follow camera behind the hero", r.dist < 11, r);

  // ---------- star 1: the hero goes down ----------
  await run("lose", "lose", () => {
    const d = window.__dbg; d.goTo(0); d.Drama.reset(); d.WindGardens.reset(); d.step(5);
    d.place(30, 0, 0.2); d.step(20); d.health = 1; d.setInvuln(0); d.hurt();
    d.step(40);                                                    // the knock-back of the hit settles
  }, 0.6, () => {});
  r = await ev(() => ({ tint: +getComputedStyle(document.querySelector("#cineTint")).opacity, health: window.__dbg.health }));
  c.ok("lose: red edges, and he stays down until the scene ends", r.tint > 0.3 && r.health === 0, r);
  await finish("lose");
  r = await ev(() => { const d = window.__dbg; return { health: d.health, s: +d.WindGardens.debug.coordsOf(d.P.pos).s.toFixed(1) }; });
  c.ok("lose: then back at the flag with three hearts", r.health === 3 && Math.abs(r.s) < 3, r);

  // ---------- skipping a scene, and the shorter fall (#44) ----------
  r = await ev(() => {
    const d = window.__dbg, D = d.Drama, lbl = () => document.querySelector("#cineSkip").classList.contains("show");
    const out = {};
    // a second fall on the same star: the short version, then back at the flag
    d.place(30, 0, 0.2); d.step(20); d.health = 1; d.setInvuln(0); d.hurt();
    let n = 0; while (D.active === "lose" && n < 600) { d.step(1); n++; }
    out.second = { secs: +(n / 60).toFixed(2), health: d.health, s: +d.WindGardens.debug.coordsOf(d.P.pos).s.toFixed(1) };
    // a press 0.2 s in does not skip; the label is not there yet (after the half second in which he is still safe once a scene ends)
    d.place(30, 0, 0.2); d.step(40); d.health = 1; d.setInvuln(0); d.hurt();
    d.step(12); out.labelEarly = lbl(); d.jump(); d.step(1); out.earlyActive = D.active;
    // a press after 0.5 s skips, and what must happen at its end still happens (back at the flag)
    d.step(30); out.labelLate = lbl(); d.jump(); d.step(1);
    out.lateActive = D.active; out.after = { health: d.health, s: +d.WindGardens.debug.coordsOf(d.P.pos).s.toFixed(1) }; out.labelAfter = lbl();
    // a scene waiting in the queue still plays after a skip
    d.step(60);
    const pt = d.P.pos.clone().add(d.P.face.clone().multiplyScalar(8));
    D.cue("solve", { at: pt }); D.cue("solve", { at: pt });
    d.step(40); d.jump(); d.step(1);
    out.queued = { active: D.active, t: +D.time.toFixed(2) };
    for (let i = 0; i < 300 && D.active; i++) d.step(1);
    return out;
  });
  c.ok("skip: the second fall on a star is short (1.3 s) and ends at the flag", Math.abs(r.second.secs - 1.32) < 0.15 && r.second.health === 3 && Math.abs(r.second.s) < 3, r.second);
  c.ok("skip: a press 0.2 s into a scene does not skip it, and there is no label yet", r.earlyActive === "lose" && !r.labelEarly, r);
  c.ok("skip: a press after 0.5 s skips it, and he is back at the flag with three hearts", r.labelLate && r.lateActive === null && !r.labelAfter && r.after.health === 3 && Math.abs(r.after.s) < 3, r);
  c.ok("skip: the scene waiting in the queue still plays", r.queued.active === "solve" && r.queued.t < 0.1, r.queued);

  // ---------- star 1: the windmill puzzle, the rescue and the gate ----------
  await run("solve-blade", "solve", () => {
    const d = window.__dbg, wg = d.WindGardens.debug, L = wg.layout;
    d.WindGardens.reset(); d.health = 3;
    const lp = wg.leverPos(), u = lp.clone().sub(d.active.center).normalize();
    const c0 = wg.coordsOf(lp);
    d.place(c0.s - 1.6, c0.l, 0.2); d.step(5);
    d.P.face.copy(GameShared.projectTangent(lp.clone().sub(d.P.pos), u)); d.camDir.copy(d.P.face);
    d.setInvuln(99); wg.setBladeAngle(Math.PI - 0.13); d.punch();
  }, 0.5, (r) => aimOk("solve-blade", r));
  await finish("solve-blade");
  // the real way to the gate: up the ladder blade, the rescue on the balcony (its own tune), then the gate opens
  r = await ev(() => {
    const d = window.__dbg, wg = d.WindGardens.debug, D = d.Drama;
    d.setInvuln(0); d.place(wg.coordsOf(wg.bladeBase()).s, wg.coordsOf(wg.bladeBase()).l, 0.2);
    for (let i = 0; i < 60 * 6 && !wg.state.rescued; i++) d.step(1);
    return { rescued: wg.state.rescued, tune: D.stats.played.slice(-1)[0] };
  });
  c.ok("rescue: the brother's tune (the lantern signal answered)", r.rescued && r.tune === "reunion", r);
  r = await run("gate-1", "gate", () => {}, 0.35, (r) => aimOk("gate-1", r));
  const fg = await finish("gate-1");
  r = await ev(() => { const g = window.__dbg.planets[0].gate; return { ring: g.ring.scale.x, beam: g.holder.children[2].scale.y }; });
  r.facing = fg.facing;
  c.ok("gate-1: the hand-back turns the camera to the gate (< 10 deg), ring and beam at full size", r.facing < 10 && r.ring === 1 && r.beam === 1, r);

  // ---------- the flight from star 2 to star 3: launch, the ambush, the spell, the landing, the painted hero ----------
  r = await ev(async () => {
    const d = window.__dbg, D = d.Drama;
    d.goTo(1); D.reset(); d.step(5);
    const n0 = D.stats.scenes.length;
    d.planets[1].gate.holder.visible = true; d.step(2);
    for (let i = 0; i < 60 * 8 && D.active; i++) d.step(1);
    const L = d.BasaltMines.debug.layout;
    d.place(L.gate.s, L.gate.l, d.BasaltMines.debug.floorH(L.gate.s) + 0.2); d.step(20);
    d.pause = false;                                  // the flight runs in real time
    const t0 = performance.now();
    await new Promise(res => { const w = () => (d.state === "PLAYING" && d.active.name === "Ink Swamp") || performance.now() - t0 > 60000 ? res() : setTimeout(w, 50); w(); });
    await new Promise(res => setTimeout(res, 300));
    d.pause = true;
    return { planet: d.active.name, scenes: D.stats.scenes.slice(n0), painted: d.painted };
  });
  const fl = ["gate", "launch", "villain", "spell", "approach", "arrive"];
  c.ok("the flight: gate, launch, villain, spell, the next star's tune in the air, the landing", fl.every(n => r.scenes.includes(n)) && r.painted, r);
  r = await run("evil-hero", "evilHero", () => {}, 0.25, (r) => aimOk("evil-hero", r));
  await finish("evil-hero");

  // ---------- star 3: the real hut, the fight, the hero cured ----------
  r = await run("solve-hut", "solve", () => {
    const d = window.__dbg, sw = d.InkSwamp.debug, L = sw.layout, l = L.huts[L.realHut].l;
    sw.mount(); d.place(92.6, l, 0.2); d.step(5);                   // the tongue pulls the real hut's lever from the bank
    const a = sw.worldPos(92.6, l, 0.2), b = sw.worldPos(L.leverS, l, 0.2); d.P.face.copy(b.sub(a)).normalize(); d.punch();
  }, 0.6, (r) => aimOk("solve-hut", r));
  await finish("solve-hut");
  r = await run("boss-intro-hero", "bossIntro", () => {
    const d = window.__dbg, sw = d.InkSwamp.debug;
    sw.state.ferry.state = "arrived"; sw.state.marioScene = "waiting";
    d.place(152, 0, 0.3); d.step(2);
  }, 0.75, (r) => aimOk("boss-intro-hero", r));
  await finish("boss-intro-hero");
  r = await run("hero-cured", "heroCured", () => {
    const d = window.__dbg, sw = d.InkSwamp.debug, f = sw.state.fight, tr = sw.layout.trunks[0];
    f.state = "stuck"; f.t = 0; f.trunk = tr; f.s = tr.s + 2.4; f.l = tr.l; f.cured = 2; sw.state.holding = true;    // his fist in the trunk
    d.place(f.s + 1.4, f.l + 0.6, 0.3); d.step(2);
  }, 0.5, (r) => aimOk("hero-cured", r, 25));
  r = await finish("hero-cured");
  r = await ev(() => { const d = window.__dbg; return { painted: d.painted, gate: d.InkSwamp.debug.gateOpen, scenes: d.Drama.stats.scenes.slice(-3) }; });
  c.ok("hero-cured: the paint is gone, and the gate's scene follows", !r.painted && r.gate && r.scenes.includes("gate"), r);

  // ---------- star 2: the big ape and the young villain at the pad ----------
  r = await run("ape-rescue", "apeRescue", () => {
    const d = window.__dbg, bm = d.BasaltMines.debug, L = bm.layout;
    d.goTo(1); d.Drama.reset(); d.BasaltMines.reset(); d.P.hasPower = true; d.step(5);
    d.place(116, 0, bm.floorH(116) + 0.05); d.step(10);
    bm.setSwitch(true); const cart = bm.state.cart; cart.state = "rolling"; cart.u = 0; cart.s = L.cartStop - 0.4; cart.v = 3;
  }, 0.3, (r) => aimOk("ape-rescue", r));
  await finish("ape-rescue");
  r = await ev(() => { const bm = window.__dbg.BasaltMines.debug; return { rubble: bm.state.rubbleMesh.visible === false, dk: bm.state.dk.state, played: window.__dbg.Drama.stats.played.slice(-4) }; });
  c.ok("ape-rescue: he clears the rubble and joins, with his own tune", r.rubble && r.dk !== "holding" && r.played.includes("reunion_ape"), r);
  r = await run("villain-pad", "villain", () => {
    const d = window.__dbg, bm = d.BasaltMines.debug;
    bm.state.dk.state = "walk"; d.place(156, 0, bm.floorH(156) + 0.05); d.step(2);
  }, 0.5, (r) => c.ok("villain-pad: the level films him, the friends turn to him", r.shot === "villain", r));
  await finish("villain-pad");

  // ---------- star 4: the young villain, his father, the cages, the end ----------
  r = await run("boss-intro-jr", "bossIntro", () => {
    const d = window.__dbg, f = d.FurnaceMoon.debug;
    d.goTo(3); d.Drama.reset(); d.FurnaceMoon.reset(); d.step(5);
    f.giveDeflect(); f.skipToJrFight();
    d.place(60, 0, f.terrainH(60, 0) + 0.1); d.step(2);
  }, 0.75, (r) => aimOk("boss-intro-jr", r));
  await finish("boss-intro-jr");
  r = await run("jr-flee", "jrFlee", () => {
    const d = window.__dbg, f = d.FurnaceMoon.debug, J = f.state.jr, Ld = f.layout.jrLand;
    J.hp = 1; J.state = "blind"; J.t = 1; J.s = Ld.s; J.l = Ld.l; J.h = f.terrainH(Ld.s, Ld.l);
    d.place(Ld.s - 1.5, Ld.l, f.terrainH(Ld.s - 1.5, Ld.l) + 0.05); d.step(1);
    d.P.face.copy(f.worldPos(Ld.s, Ld.l, 0).sub(f.worldPos(Ld.s - 1.5, Ld.l, 0))).normalize(); d.camDir.copy(d.P.face);
    d.punch();
  }, 0.3, (r) => aimOk("jr-flee", r));
  r = await run("boss-arrive", "bossArrive", () => {}, 0.55, (r) => aimOk("boss-arrive", r, 25));
  await finish("boss-arrive");
  r = await ev(() => window.__dbg.FurnaceMoon.debug.cages);
  c.ok("boss-arrive: the friends are in the cages after it", r.every(x => x === "locked"), r);
  r = await run("friend-free", "friendFree", () => {
    const d = window.__dbg, f = d.FurnaceMoon.debug, cg = f.layout.cages[0];
    f.state.cages[0] = "cracked"; f.setBowser("dazed");
    d.place(cg.s - 2, cg.l, f.terrainH(cg.s - 2, cg.l) + 0.05); d.step(1);
    d.P.face.copy(f.worldPos(cg.s, cg.l, 0).sub(f.worldPos(cg.s - 2, cg.l, 0))).normalize(); d.camDir.copy(d.P.face);
    d.powerPunch();
  }, 0.5, (r) => aimOk("friend-free", r));
  await finish("friend-free");
  r = await run("boss-rage", "bossRage", () => {
    const d = window.__dbg, f = d.FurnaceMoon.debug, L = f.layout;
    // free the other three the same way
    for (const i of [1, 2, 3]) {
      const cg = L.cages[i];
      f.state.cages[i] = "cracked"; f.setBowser("dazed"); d.Drama.fast = true;
      d.place(cg.s - 2, cg.l, f.terrainH(cg.s - 2, cg.l) + 0.05); d.step(1);
      d.P.face.copy(f.worldPos(cg.s, cg.l, 0).sub(f.worldPos(cg.s - 2, cg.l, 0))).normalize(); d.camDir.copy(d.P.face);
      if (i === 3) d.Drama.fast = false;
      d.powerPunch(); d.step(30);
    }
  }, 0.5, (r) => aimOk("boss-rage", r));
  await finish("boss-rage");
  r = await run("boss-down", "bossDown", () => {
    const d = window.__dbg, f = d.FurnaceMoon.debug, B = f.state.bowser;
    f.setBowser("recover"); B.t = 0;
    d.place(B.s - 2.2, B.l, f.terrainH(B.s - 2.2, B.l) + 0.5); d.P.dashT = 0.3; d.P.dashed = true; d.step(1);
  }, 0.4, (r) => aimOk("boss-down", r, 25));
  r = await run("jr-hang", "jrHang", () => {}, 0.5, (r) => aimOk("jr-hang", r));
  await finish("jr-hang");
  r = await ev(() => {
    const d = window.__dbg, f = d.FurnaceMoon.debug, E = f.layout.edge;
    d.place(E.s - 2, 0, f.terrainH(E.s - 2, 0) + 0.05); d.step(3);
    d.P.face.copy(f.worldPos(E.s, 0, 0).sub(f.worldPos(E.s - 2, 0, 0))).normalize(); d.camDir.copy(d.P.face);
    d.punch(); d.step(25);
    for (let i = 0; i < 60 * 8 && d.state === "PLAYING"; i++) d.step(1);
    return { saved: f.saved, state: d.state, played: d.Drama.stats.played.slice(-3) };
  });
  c.ok("the end: reaching out, the road home and the finale tune", r.saved && r.state === "VICTORY" && r.played.includes("finale"), r);

  // ---------- the songs dip under a tune ----------
  r = await ev(() => { const D = window.__dbg.Drama; D.jingle("gate"); return { duck: D.duck() }; });
  c.ok("the songs and the arpeggio dip while a tune plays", r.duck < 0.5, r);

  // ---------- budget: the busiest scenes stay inside 350 draw calls and 350 thousand triangles ----------
  // (the screen layer is HTML; the effects are the particles the game already has)
  r = await ev(() => {
    const d = window.__dbg, out = {};
    const measure = (k) => { renderer.render(scene, camera); out[k] = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles }; };
    window.startGame(); d.pause = true; d.Drama.reset(); d.goTo(0); d.step(5); d.place(145, 0, 0.2); d.step(20);
    measure("star1-before");
    d.planets[0].gate.holder.visible = true; d.step(60); measure("gate-scene");
    return out;
  });
  c.ok("budget: the gate scene stays inside 350 calls and 350 thousand triangles", r["gate-scene"].calls <= 350 && r["gate-scene"].tris <= 350000, r);

  // ---------- slow motion at the big impacts (#45), in the real game loop ----------
  r = await ev(async () => {
    const d = window.__dbg, D = d.Drama, F = d.FurnaceMoon.debug;
    const none = D.timeScale();
    d.goTo(3); D.reset(); d.step(5);
    D.cue("bossDown", { who: F.models().bowser });
    const until = (t) => new Promise(res => { const w = () => (!D.active || D.time >= t) ? res() : requestAnimationFrame(w); w(); });
    const mark = () => ({ game: F.state.t, scene: D.time });
    d.pause = false;
    await until(0.12); const a = mark(); const minScale = D.timeScale();
    await until(0.62); const b = mark();
    await until(1.1); const c2 = mark();
    await until(1.6); const e = mark();
    d.pause = true;
    const rate = (p, q) => +((q.game - p.game) / Math.max(1e-6, q.scene - p.scene)).toFixed(2);
    return { none, minScale: +minScale.toFixed(2), during: rate(a, b), after: rate(c2, e), active: D.active };
  });
  c.ok("slow motion: no scene, time runs at 1", r.none === 1, r);
  c.ok("slow motion: Bowser beaten, the game runs at a quarter while the scene's clock runs on", r.during <= 0.35 && r.minScale <= 0.3, r);
  c.ok("slow motion: then back to full speed", Math.abs(r.after - 1) < 0.1, r);
  await ev(() => { const d = window.__dbg; for (let i = 0; i < 600 && d.Drama.active; i++) d.step(1); });

  c.ok("no page errors", h.errors.length === 0, h.errors.slice(0, 5));
  const failed = c.report();
  await h.close();

  // ---------- ?fx=-drama: the old behaviour ----------
  const h2 = await H.open({ query: "?fx=-drama", scenes: true });
  const c2 = H.checker("drama off (?fx=-drama)");
  r = await h2.page.evaluate(() => {
    const d = window.__dbg;
    d.place(30, 0, 0.2); d.step(20); d.health = 1; d.setInvuln(0); d.hurt(); d.step(1);
    const lose = { health: d.health, s: +d.WindGardens.debug.coordsOf(d.P.pos).s.toFixed(1) };
    d.place(145, 0, 0.2); d.step(5); d.planets[0].gate.holder.visible = true; d.step(5);
    return { lose, scenes: d.Drama.stats.scenes.length, active: d.Drama.active, shot: d.camShot.kind };
  });
  c2.ok("no scenes, and going down returns to the flag at once", r.scenes === 0 && !r.active && r.lose.health === 3 && Math.abs(r.lose.s) < 3, r);
  c2.ok("no page errors", h2.errors.length === 0, h2.errors.slice(0, 5));
  const failed2 = c2.report();
  await h2.close();
  process.exit(failed + failed2 ? 1 : 0);
})();
