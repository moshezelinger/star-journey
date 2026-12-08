"use strict";
// Route regression for Wind Gardens (issues #3, #4). Drives the game through window.__dbg.step,
// so it checks game logic, not feel. Re-run after every change:
//   node tools/route-check.js            -> checks only
//   node tools/route-check.js --shots    -> also writes tools/out/route-*.png (climb and rescue framing)
const H = require("./harness");

const STEP = 1 / 60;

(async () => {
  const shots = process.argv.includes("--shots");
  const h = await H.open();
  const { page } = h;
  const c = H.checker("route");
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const frame = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));

  // ---------- the bridge: three wind passages (issue #134) ----------
  // Each gap has its own gust on the level's own clock (S.gustT, advanced by d.step), so every run
  // here is exact and repeatable. The bot in the page:
  //   stand(i, back)  stands 3 units before the takeoff edge of passage i, on its plank
  //   go(i, back)     runs to the edge, jumps at it and again 0.42 s later, and reports where it came down
  //   good(i, back)   a player who reads the flag: passage 1 runs as the calm begins, passages 2
  //                   and 3 as the gust toward where he goes begins (island side, or his way)
  //   wrong(i, back)  the middle of the gust that hurts: passage 1 any gust, passage 2 the gust away
  //                   from the island, passage 3 the gust against him
  //   calmMid(i, back) the middle of the calm that leads into the gust against him (passage 3: too
  //                   wide without a gust; the calm before the helpful gust is a good moment)
  await ev(() => {
    const d = window.__dbg, W = d.WindGardens.debug, L = W.layout;
    const want = (i, back) => i === 0 ? 0 : i === 1 ? Math.sign((L.gaps[1].l1 - L.gaps[1].l0) * (back ? -1 : 1)) : (back ? -1 : 1);
    const height = () => d.P.pos.distanceTo(d.active.center) - d.active.radius;
    window.__bb = {
      edge: (i, back) => back ? L.gaps[i].s1 : L.gaps[i].s0,
      from: (i, back) => L.planks[back ? i + 1 : i], to: (i, back) => L.planks[back ? i : i + 1],
      stand(i, back) {
        d.keys.KeyW = d.keys.KeyA = d.keys.KeyD = false;
        d.WindGardens.reset();
        d.place(this.edge(i, back) + (back ? 3 : -3), this.from(i, back).l, 0.8, back); d.step(20);
      },
      good(i, back) { const p = W.gustPhase(i); return i === 0 ? p.calm && p.ph - p.on < 0.2 : !p.calm && p.sign === want(i, back) && p.ph < 0.25; },
      wrong(i, back) { const p = W.gustPhase(i); return p.mid && (i === 0 || p.sign === -want(i, back)) && Math.abs(p.ph - p.on / 2) < 0.1; },
      calmMid(i, back) { const p = W.gustPhase(i); return p.calm && p.sign === want(i, back) && Math.abs(p.ph - (p.on + p.cyc) / 2) < 0.05; },
      wait(pred, max) { for (let k = 0; k < (max || 60 * 20); k++) { if (pred()) return true; d.step(1); } return false; },
      go(i, back) {
        const edge = this.edge(i, back), to = this.to(i, back);
        d.keys.KeyW = true;
        let jumped = false, t = 0, out = { result: "air" };
        const ph = W.gustPhase(i);
        for (let k = 0; k < 60 * 6; k++) {
          const c = W.coordsOf(d.P.pos);
          if (!jumped && (back ? c.s <= edge + 0.25 : c.s >= edge - 0.25)) { d.jump(); jumped = true; }
          if (jumped) t += 1 / 60;
          if (jumped && t > 0.42 && t <= 0.42 + 1 / 60 + 1e-9) d.jump();
          d.step(1);
          if (height() < -5) { out = { result: "fell" }; break; }
          if (jumped && t > 0.2 && d.P.grounded) {
            const cc = W.coordsOf(d.P.pos);
            const onTo = cc.s >= to.s0 - 0.01 && cc.s <= to.s1 + 0.01 && Math.abs(cc.l - to.l) <= L.bridgeHalf + 0.05 &&
              Math.abs(height() - L.plankTop) < 0.2;   // on top of the plank, not caught under it
            out = { result: onTo ? "landed" : "missed", s: +cc.s.toFixed(2), l: +cc.l.toFixed(2) };
            break;
          }
        }
        d.keys.KeyW = false; d.step(30);
        out.gust = { k: +ph.k.toFixed(2), sign: ph.sign, calm: ph.calm };
        return out;
      },
      // a lone attempt: stand, wait until pred, run and jump
      attempt(i, back, kind) {
        this.stand(i, back);
        const ok = this.wait(() => kind === "good" ? this.good(i, back) : kind === "wrong" ? this.wrong(i, back) : this.calmMid(i, back));
        return ok ? this.go(i, back) : { result: "never-waited" };
      },
      rng(seed) { let x = seed; return () => (x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296; }
    };
  });
  let r;
  const PASSES = [0, 1, 2];
  for (const back of [false, true]) for (const i of PASSES) {
    const r = await ev(([i, back]) => window.__bb.attempt(i, back, "good"), [i, back]);
    c.ok(`passage ${i + 1} ${back ? "backward" : "forward"}: jumping in the right moment lands on the next plank`, r.result === "landed", r);
  }
  for (const back of [false, true]) for (const i of PASSES) {
    const r = await ev(([i, back]) => window.__bb.attempt(i, back, "wrong"), [i, back]);
    c.ok(`passage ${i + 1} ${back ? "backward" : "forward"}: jumping in the middle of the gust that hurts falls`, r.result === "fell" || r.result === "missed", r);
  }
  for (const back of [false, true]) {
    const r = await ev(([back]) => window.__bb.attempt(2, back, "calm"), [back]);
    c.ok(`passage 3 ${back ? "backward" : "forward"}: in the calm the gap is too wide, the jump falls short`, r.result === "fell" || r.result === "missed", r);
  }

  // a failed jump does not move him on: after the fall he is back on the plank he jumped from
  // (forward: at the flag before the passage), never past the gap
  r = await ev(() => {
    const d = window.__dbg, W = d.WindGardens.debug, L = W.layout, bb = window.__bb, out = [];
    for (let i = 0; i < 3; i++) {
      bb.stand(i, false);
      // reach the checkpoint of this plank first, as a player walking here would
      const from = L.planks[i]; d.place(from.s0 + 1.2, from.l, 0.8); d.step(30); d.place(bb.edge(i, false) - 3, from.l, 0.8); d.step(20);
      bb.wait(() => bb.wrong(i, false));
      const res = bb.go(i, false).result;
      d.step(240);
      const c = W.coordsOf(d.P.pos), h = d.P.pos.distanceTo(d.active.center) - d.active.radius;
      out.push({ passage: i + 1, res, s: +c.s.toFixed(2), behind: c.s < L.gaps[i].s0 && c.s >= from.s0 - 1 && h > 0, cp: W.checkpoint });
    }
    return out;
  });
  c.ok("a failed jump leaves the hero behind: back on the plank before the passage, at its flag", r.every(x => x.res !== "landed" && x.behind), r);

  // a whole crossing in one run, each way, waiting at every edge for the right moment
  for (const back of [false, true]) {
    const r = await ev(([back]) => {
      const d = window.__dbg, W = d.WindGardens.debug, L = W.layout, bb = window.__bb, log = [];
      d.WindGardens.reset();
      const start = back ? L.planks[3] : L.planks[0];
      d.place(back ? start.s1 - 1 : start.s0 + 1, start.l, 0.8, back); d.step(20);
      for (let k = 0; k < 3; k++) {
        const i = back ? 2 - k : k, edge = bb.edge(i, back);
        // walk to 3 units before the edge (or stay, if already closer after the landing)
        d.keys.KeyW = true;
        for (let n = 0; n < 600 && (back ? W.coordsOf(d.P.pos).s > edge + 3 : W.coordsOf(d.P.pos).s < edge - 3); n++) d.step(1);
        d.keys.KeyW = false; d.step(20);
        if (!bb.wait(() => bb.good(i, back))) return { log, done: false };
        const r = bb.go(i, back); log.push(r);
        if (r.result !== "landed") return { log, done: false, at: i + 1 };
      }
      return { log, done: true, cp: W.checkpoint };
    }, [back]);
    c.ok(`one run across the whole bridge ${back ? "backward" : "forward"}, each jump timed to the wind, lands every time`, r.done, r);
  }

  // jumping at random moments, both ways. Per passage and direction: the share of takeoff moments
  // that land, over two cycles in steps of 0.1 s (the exact odds of a random jump), and 20 seeded
  // tries; then 20 whole crossings each way, seeded, jumping at a random moment at every edge.
  // The way back must be as hard as the way there (Moshe, 8.12.2026).
  r = await ev(() => {
    const d = window.__dbg, W = d.WindGardens.debug, bb = window.__bb, rnd = bb.rng(134), out = { share: {}, tries: {}, whole: {} };
    for (const back of [false, true]) {
      const dir = back ? "back" : "fwd";
      out.share[dir] = []; out.tries[dir] = [];
      for (let i = 0; i < 3; i++) {
        const cyc = TUNE.wind["pass" + (i + 1) + "Cycle"];
        let landed = 0, n = 0;
        for (let T0 = 0; T0 < 2 * cyc - 1e-6; T0 += 0.1) { bb.stand(i, back); W.gustT = T0; n++; if (bb.go(i, back).result === "landed") landed++; }
        out.share[dir].push(+(landed / n).toFixed(2));
        landed = 0;
        for (let k = 0; k < 20; k++) { bb.stand(i, back); W.gustT = rnd() * 60; if (bb.go(i, back).result === "landed") landed++; }
        out.tries[dir].push(landed);
      }
      let whole = 0;
      for (let n = 0; n < 20; n++) {
        let ok = true;
        for (let k = 0; k < 3 && ok; k++) {
          const i = back ? 2 - k : k;
          bb.stand(i, back);       // as if he walked there
          W.gustT = rnd() * 60;
          ok = bb.go(i, back).result === "landed";
        }
        if (ok) whole++;
      }
      out.whole[dir] = whole;
    }
    return out;
  });
  for (const dir of ["fwd", "back"]) {
    const way = dir === "fwd" ? "forward" : "backward";
    c.ok(`${way}: a jump at a random moment lands less than 30% of the time at each passage`, r.share[dir].every(x => x < 0.3), r.share[dir]);
    c.ok(`${way}: random timing fails most of 20 tries at each passage`, r.tries[dir].every(x => x < 10), r.tries[dir]);
    c.ok(`${way}: random timing fails most of 20 whole crossings`, r.whole[dir] < 10, r.whole[dir]);
  }
  const gapShare = Math.max(...[0, 1, 2].map(i => Math.abs(r.share.fwd[i] - r.share.back[i])));
  c.ok("the way back is as hard as the way there (random odds differ by at most 0.08 at each passage)", gapShare <= 0.08, r.share);

  // Only a double jump crosses (Moshe, 4.12.2026), in any wind: a single jump at every quarter
  // second of two cycles of each passage, both ways
  r = await ev(() => {
    const d = window.__dbg, W = d.WindGardens.debug, L = W.layout, bb = window.__bb, crossed = [];
    let tries = 0;
    for (const back of [false, true]) for (let i = 0; i < 3; i++) {
      const cyc = TUNE.wind["pass" + (i + 1) + "Cycle"], edge = bb.edge(i, back), to = bb.to(i, back);
      for (let T0 = 0; T0 < 2 * cyc; T0 += 0.25) {
        bb.stand(i, back); W.gustT = T0; tries++;
        d.keys.KeyW = true;
        let jumped = false, t = 0;
        for (let k = 0; k < 300; k++) {
          const c = W.coordsOf(d.P.pos);
          if (!jumped && (back ? c.s <= edge + 0.25 : c.s >= edge - 0.25)) { d.jump(); jumped = true; }
          if (jumped) t += 1 / 60;
          d.step(1);
          const h = d.P.pos.distanceTo(d.active.center) - d.active.radius;
          if (h < -5) break;
          if (jumped && t > 0.2 && d.P.grounded) {
            const s = W.coordsOf(d.P.pos).s;
            if (back ? s <= to.s1 : s >= to.s0) crossed.push({ i: i + 1, back, T0, s: +s.toFixed(2) });
            break;
          }
        }
        d.keys.KeyW = false;
      }
    }
    return { crossed, tries };
  });
  c.ok(`a single jump never crosses a gap, at any moment of its gust, both ways (${r.tries} tries)`, r.crossed.length === 0 && r.tries > 150, r.crossed);

  // falling: back to the bridge flag, or to the island before the passage, without health loss
  r = await ev(() => {
    const d = window.__dbg, W = d.WindGardens.debug, L = W.layout, out = [];
    for (const [cpName, standOn, fallIn] of [["bridge", 0, 0], ["island1", 1, 1], ["island2", 2, 2]]) {
      d.WindGardens.reset(); d.health = 3;
      if (standOn === 0) { d.place(76, 0, 0.8); d.step(30); }
      for (let k = 1; k <= standOn; k++) { const p = L.planks[k]; d.place(p.s0 + 2, p.l, 0.8); d.step(30); }
      const g = L.gaps[fallIn];
      d.place((g.s0 + g.s1) / 2, (g.l0 + g.l1) / 2, 0.8); d.step(240);
      const c = W.coordsOf(d.P.pos), cp = L.checkpoints.find(x => x.name === cpName);
      out.push({ cpName, cp: W.checkpoint, s: +c.s.toFixed(2), l: +c.l.toFixed(2), want: cp.s, h: +(d.P.pos.distanceTo(d.active.center) - d.active.radius).toFixed(2), health: d.health });
    }
    return out;
  });
  c.ok("a fall comes back to the last flag (before the bridge, island 1, island 2) with full health",
    r.every(x => x.cp === x.cpName && Math.abs(x.s - x.want) < 2 && x.h > 0 && x.health === 3), r);

  // ---------- punch targets ----------
  r = await ev(() => {
    const d = window.__dbg, wg = d.WindGardens.debug;
    d.WindGardens.reset(); d.place(19.2, 0, 0.3); d.step(30); d.punch(); d.step(40);
    return wg.crateGone;
  });
  c.ok("punch breaks the crate", r === true);

  r = await ev(() => {
    const d = window.__dbg, wg = d.WindGardens.debug;
    d.WindGardens.reset(); d.health = 3; d.setInvuln(0);
    const g = wg.enemies.goomba;
    const gp = g.pos.clone().add(d.active.center);
    // stand 4 units in front of it, facing it
    const c = wg.coordsOf(gp);
    d.place(c.s - 4, c.l, 0.3); d.step(20);
    d.punch(); d.step(40);
    return { dead: wg.enemies.goomba.dead, health: d.health };
  });
  c.ok("punch defeats the goomba", r.dead, r);

  r = await ev(() => {
    const d = window.__dbg, wg = d.WindGardens.debug;
    d.WindGardens.reset(); d.health = 3; d.setInvuln(0);
    const c0 = wg.coordsOf(wg.enemies.goomba.pos.clone().add(d.active.center));
    d.place(c0.s - 9, c0.l, 0.3); d.step(60 * 4);     // ignore it
    return { health: d.health };
  });
  c.ok("ignored goomba charges and hurts", r.health < 3, r);

  // koopa: standing still under the shadow costs a heart, sidestepping during the flash does not
  async function koopaRun(dodge) {
    return ev((dodge) => {
      const d = window.__dbg, wg = d.WindGardens.debug;
      d.WindGardens.reset(); d.health = 3; d.setInvuln(0);
      const c0 = wg.coordsOf(wg.enemies.koopa.anchor.clone().add(d.active.center));
      d.place(c0.s, c0.l + 3, 0.3); d.step(20);
      let dodged = false, state = "";
      for (let i = 0; i < 60 * 6; i++) {
        state = wg.enemies.koopa.state;
        if (dodge && state === "lock" && !dodged) { dodged = true; d.keys.KeyD = true; }
        if (dodged && state === "grounded") d.keys.KeyD = false;
        d.step(1);
        if (state === "grounded") break;
      }
      d.keys.KeyD = false;
      return { health: d.health, state };
    }, dodge);
  }
  r = await koopaRun(false);
  c.ok("koopa dive hurts when standing still", r.health < 3, r);
  r = await koopaRun(true);
  c.ok("sidestep during the shadow flash avoids the dive", r.health === 3, r);

  r = await ev(() => {
    const d = window.__dbg, wg = d.WindGardens.debug;
    const k = wg.enemies.koopa;   // grounded from the previous run
    const c0 = wg.coordsOf(k.pos.clone().add(d.active.center));
    const m = wg.coordsOf(d.P.pos);
    d.setInvuln(5);
    d.place(c0.s - 2.5, c0.l, 0.3); d.step(5);
    d.punch(); d.step(40);
    return { state: k.state, dead: k.dead };
  });
  c.ok("punch defeats the dazed koopa", r.dead, r);

  // ---------- windmill: wrong blade, right blade, climb, rescue once, gate ----------
  async function brakeAt(angle) {
    return ev((angle) => {
      const d = window.__dbg, wg = d.WindGardens.debug;
      const lp = wg.coordsOf(wg.leverPos());
      // from the windmill side, facing back: the canyon rim is 1.5 before the lever (issue #134)
      d.place(lp.s + 1.9, lp.l, 0.3, true); d.step(30);
      d.setInvuln(99);
      wg.setBladeAngle(angle);
      d.punch(); d.step(60 * 2);
      return wg.mill();
    }, angle);
  }
  await ev(() => { const d = window.__dbg; d.WindGardens.reset(); d.health = 3; });
  r = await brakeAt(Math.PI / 2 - 0.13);
  c.ok("wrong blade stops without the ladder", r.state === "stopped" && !r.climbReady, r);
  r = await ev(() => { window.__dbg.step(60 * 3); return window.__dbg.WindGardens.debug.mill(); });
  c.ok("brake slips after a wrong blade and the mill spins again", r.state === "spin", r);
  r = await brakeAt(Math.PI - 0.13);
  c.ok("right blade stops with the ladder down", r.state === "stopped" && r.climbReady, r);

  r = await ev(() => {
    const d = window.__dbg, wg = d.WindGardens.debug;
    const b = wg.coordsOf(wg.bladeBase());
    d.place(b.s - 1.5, b.l, 0.3); d.step(60);
    return { locked: d.WindGardens.isLocked(), shot: (wg.cameraShot(d.P) || {}).kind };
  });
  c.ok("walking to the ladder starts the climb", r.locked, r);
  c.ok("climb uses the fixed climb framing", r.shot === "climb", r);
  r = await ev(() => {
    const d = window.__dbg, level = d.WindGardens, wg = level.debug;
    const bones = player.userData.bones;
    const limbs = ["HandL_020", "HandR_028", "FootL_05", "FootR_08"];
    const previous = [];
    const planted = [0, 0, 0, 0], moving = [0, 0, 0, 0];
    let miss = 0, slip = 0, maxSwinging = 0;
    for (let f = 0; f < 48 && level.isLocked(); f++) {
      d.step(1);
      const climb = wg.state.climb;
      if (!climb || climb.weight < 1) continue;
      let swinging = 0;
      for (const [i, name] of limbs.entries()) {
        const target = new THREE.Vector3();
        const swing = level.climbContact(climb, i % 2 ? -1 : 1, i < 2, target);
        const actual = bones[name].getWorldPosition(new THREE.Vector3());
        if (swing > 0) { moving[i]++; swinging++; }
        else {
          planted[i]++;
          miss = Math.max(miss, actual.distanceTo(target));
          const last = previous[i];
          if (last && last.target.distanceToSquared(target) < 1e-8) slip = Math.max(slip, actual.distanceTo(last.actual));
        }
        previous[i] = swing > 0 ? null : { target, actual };
      }
      maxSwinging = Math.max(maxSwinging, swinging);
    }
    return { planted, moving, miss, slip, maxSwinging };
  });
  c.ok("the hands and feet hold their rung while the hero rises", r.planted.every(n => n > 0) && r.miss < 0.035 && r.slip < 0.025, r);
  c.ok("all four limbs release and reach, one at a time", r.moving.every(n => n > 0) && r.maxSwinging === 1, r);
  if (shots) { await ev(() => window.__dbg.step(5)); await frame(); await h.shot("route-climb-low"); await ev(() => window.__dbg.step(45)); await frame(); await h.shot("route-climb-mid"); }
  r = await ev(() => {
    const d = window.__dbg, wg = d.WindGardens.debug;
    for (let i = 0; d.WindGardens.isLocked() && i < 60 * 20; i++) d.step(1);
    return { rescued: wg.state.rescued, count: wg.rescueCount, shot: (wg.cameraShot(d.P) || {}).kind, cam: d.cam, floor: d.camFloor };
  });
  c.ok("climb ends in the rescue", r.rescued && r.count === 1, r);
  c.ok("rescue uses the balcony framing", r.shot === "rescue", r.shot);
  if (shots) { await ev(() => window.__dbg.step(30)); await frame(); await h.shot("route-rescue"); }
  r = await ev(() => {
    const d = window.__dbg, wg = d.WindGardens.debug;
    // jump around on the balcony: the rescue must not fire again
    for (let k = 0; k < 4; k++) { d.jump(); d.step(70); }
    d.step(60 * 4);
    return { count: wg.rescueCount, gate: wg.gateOpen, shot: (wg.cameraShot(d.P) || {}).kind };
  });
  c.ok("rescue happens once", r.count === 1, r);
  c.ok("gate opens after the rescue", r.gate, r);
  c.ok("camera handed back to the player after the rescue", !r.shot, r);
  if (shots) { await ev(() => window.__dbg.step(90)); await frame(); await h.shot("route-after-rescue"); }
  r = await ev(() => {
    const d = window.__dbg, wg = d.WindGardens.debug;
    const L = wg.layout;
    d.place(L.gate.s, L.gate.l, 0.2); d.step(20);
    return { state: d.state, label: document.getElementById("flightRoute").textContent };
  });
  c.ok("gate launches to Basalt Mines with the Hebrew flight label", r.state === "PLANET_TRANSITION" &&
    r.label === "טיסה מ־גני הרוח אל מכרות הבזלת", r);

  // Drive the same transition update as the animation loop on fixed steps so the
  // landing check does not depend on the rendering speed of the test machine.
  r = await ev(step => {
    const d = window.__dbg;
    const frames = transition ? Math.ceil(transition.dur / step) + 1 : 0;
    for (let i = 0; i < frames && transition; i++) { updateTransition(step); Drama.tick(step); }
    d.step(30);
    return { state: d.state, landed: d.active === d.planets[1], title: document.getElementById("planetTitle").textContent,
      dist: d.cam.dist, floor: d.camFloor };
  }, STEP);
  c.ok("the flight returns control on Basalt Mines with the Hebrew world title",
    r.state === "PLAYING" && r.landed && r.title === "מכרות הבזלת", r);
  c.ok("camera follows Mario on the next planet", r.dist < 11 && r.floor.h > r.floor.floor, r);

  if (h.errors.length) c.ok("no page errors", false, h.errors.join(" | "));
  const failed = c.report();
  await h.close();
  process.exit(failed ? 1 : 0);
})();
