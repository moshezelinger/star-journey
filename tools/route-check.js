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

  // The bridge gust ticks on the real clock (js/wind-gardens.js windAt), not on d.step's simulated
  // dt: ctx.t is clock.elapsedTime, which only gets read into a fresh windAt() call from inside
  // updatePlayFrame -- so a d.step() is what pulls a current timestamp in, even while dbgPause
  // skips the rAF loop's own call to it. No keys are held here, so the single step per poll leaves
  // Mario standing (bar whatever small passive wind drift already applies at rest).
  async function waitForGust(s, cond, maxMs) {
    const start = Date.now();
    while (Date.now() - start < (maxMs || 12000)) {
      const g = await ev((s) => { window.__dbg.step(1); return window.__dbg.WindGardens.debug.gustAt(s); }, s);
      if (cond(g)) return g;
      await page.waitForTimeout(150);
    }
    return null;
  }

  // ---------- the three gaps: a continuous run, like a real crossing ----------
  // The stepping-stone planks between gaps 1-3 are short (the hard jumps are back to back),
  // so a bot that gets re-placed at each gap independently lands short of the takeoff plank
  // and falls into the previous gap's void before it ever jumps (a test bug, not a game one:
  // in play the running speed a landing keeps carries straight into the next jump, since
  // vTan only eases toward a new target at 0.28/frame grounded -- see index.html's movement
  // update). So this crosses all three in one run, holding forward the whole way and only
  // pausing (no keys) right at an edge to wait out a gust, same as a real player would.
  let r;
  {
    await ev(() => {
      const d = window.__dbg;
      d.WindGardens.reset();
      d.place(76.5, 0, 0.8, false); d.step(30);
      d.keys.KeyW = true;
    });
    const L = await ev(() => window.__dbg.WindGardens.debug.layout);
    r = { done: false };
    for (let gi = 0; gi < L.gaps.length && !r.done; gi++) {
      const gap = L.gaps[gi], mid = (gap.s0 + gap.s1) / 2, toPlank = L.planks[gi + 1];
      // halts a few units short of the edge, not right on it: a dead stop needs room to build
      // running speed back up before the takeoff (the stepping stones are sized for exactly this).
      const approach = await ev(([edge]) => {
        const d = window.__dbg, wg = d.WindGardens.debug;
        let fell = false;
        for (let i = 0; i < 600; i++) {
          d.step(1);
          const c = wg.coordsOf(d.P.pos);
          const h = d.P.pos.distanceTo(d.active.center) - d.active.radius;
          if (h < -5) { fell = true; break; }
          if (c.s >= edge - 3 && d.P.grounded) break;
        }
        d.keys.KeyW = false;
        return { fell };
      }, [gap.s0]);
      if (approach.fell) { r = { fell: true, atGap: gi, phase: "approach" }; break; }
      const g = await waitForGust(mid, g => g <= 0.05, 12000);
      if (g === null) { r = { timedOut: true, atGap: gi }; break; }
      // gap 2 (the wide lateral swing) and gap 3 (the longest) need a slightly later second
      // jump for the extra hang time; see tools/wind-gap-check.js for the sweep that picked these
      const tJumpThresh = gi === 2 ? 0.5 : gi === 1 ? 0.45 : 0.4;
      const cross = await ev(([gi, tJumpThresh]) => {
        const d = window.__dbg, wg = d.WindGardens.debug, L = wg.layout;
        const gap = L.gaps[gi], toPlank = L.planks[gi + 1], edge = gap.s0;
        d.keys.KeyW = true;
        let jumped = false, second = false, tJump = 0, fell = false, landed = null;
        for (let i = 0; i < 60 * 5; i++) {
          const c0 = wg.coordsOf(d.P.pos);
          // steer toward the landing plank's lateral centre: a player aiming an analog stick,
          // approximated here with bang-bang strafing since the test only has digital keys
          const dl = toPlank.l - c0.l;
          d.keys.KeyD = dl > 0.15; d.keys.KeyA = dl < -0.15;
          const past = c0.s >= edge - 0.25;
          if (!jumped && past) { d.jump(); jumped = true; tJump = 0; }
          if (jumped) tJump += 1 / 60;
          if (jumped && !second && tJump > tJumpThresh) { d.jump(); second = true; }
          d.step(1);
          const c1 = wg.coordsOf(d.P.pos);
          const h = d.P.pos.distanceTo(d.active.center) - d.active.radius;
          if (h < -5) { fell = true; break; }
          if (jumped && tJump > 0.2 && d.P.grounded) { landed = { s: c1.s, l: c1.l, h }; break; }
        }
        return { fell, landed };
      }, [gi, tJumpThresh]);
      if (cross.fell || !cross.landed) { r = { fell: true, atGap: gi, cross }; break; }
      const onPlank = cross.landed.s >= toPlank.s0 && cross.landed.s <= toPlank.s1 &&
        Math.abs(cross.landed.l - toPlank.l) <= L.bridgeHalf + 0.1 && Math.abs(cross.landed.h - L.plankTop) < 0.2;
      if (!onPlank) { r = { missed: true, atGap: gi, landed: cross.landed, toPlank }; break; }
      if (gi === L.gaps.length - 1) r = { done: true, landed: cross.landed };
    }
    await ev(() => { const d = window.__dbg; d.keys.KeyW = false; d.keys.KeyA = false; d.keys.KeyD = false; });
  }
  c.ok("the three gaps: a continuous double-jump crossing lands on the far plank each time, waiting out gusts", r.done, r);

  // ---------- the gust actually matters: the same jump, mistimed into a strong gust, can miss ----------
  // Gap 1 climbs from l=0 to l=+3.2, so only a gust blowing toward -l (sign -1) opposes it -- the
  // other half of the cycle would just blow the jump further onto the target plank. The bot still
  // steers at the target the whole way (same as a player correcting), so this isn't a guaranteed
  // miss every time (tools/wind-gap-check.js: well under half land anyway) -- across 3 attempts,
  // one going astray is effectively certain, and that's the claim: the gust can beat even a
  // steered, well-timed jump, which is what makes waiting for the calm window worth doing.
  const L0 = await ev(() => window.__dbg.WindGardens.debug.layout);
  const gap0 = L0.gaps[0], from0 = L0.planks[0], mid0 = (gap0.s0 + gap0.s1) / 2;
  async function opposingGust(maxMs) {
    const start = Date.now();
    while (Date.now() - start < (maxMs || 20000)) {
      const d = await ev((s) => {
        window.__dbg.step(1);
        const wg = window.__dbg.WindGardens.debug;
        return { g: wg.gustAt(s), sign: wg.gustSign };
      }, mid0);
      if (d.g > 2 && d.sign < 0) return d.g;
      await page.waitForTimeout(150);
    }
    return null;
  }
  async function jumpIntoGust() {
    await ev(([s, l]) => {
      const d = window.__dbg;
      d.WindGardens.reset();
      d.place(s, l, 0.8, false); d.step(40);
    }, [from0.s1 - 3, from0.l]);
    const g = await opposingGust(20000);
    if (g === null) return { timedOut: true };
    return ev(() => {
      const d = window.__dbg, wg = d.WindGardens.debug, L = wg.layout;
      const gap = L.gaps[0], toPlank = L.planks[1], edge = gap.s0;
      d.keys.KeyW = true;
      let jumped = false, second = false, tJump = 0, fell = false, landed = null;
      for (let i = 0; i < 60 * 5; i++) {
        const c0 = wg.coordsOf(d.P.pos);
        const dl = toPlank.l - c0.l;
        d.keys.KeyD = dl > 0.15; d.keys.KeyA = dl < -0.15;
        const past = c0.s >= edge - 0.25;
        if (!jumped && past) { d.jump(); jumped = true; tJump = 0; }
        if (jumped) tJump += 1 / 60;
        if (jumped && !second && tJump > 0.4) { d.jump(); second = true; }
        d.step(1);
        const c1 = wg.coordsOf(d.P.pos);
        const h = d.P.pos.distanceTo(d.active.center) - d.active.radius;
        if (h < -5) { fell = true; break; }
        if (jumped && tJump > 0.2 && d.P.grounded) { landed = { s: c1.s, l: c1.l, h }; break; }
      }
      d.keys.KeyW = false; d.keys.KeyA = false; d.keys.KeyD = false;
      return { fell, landed };
    });
  }
  let gustMiss = null;
  for (let attempt = 0; attempt < 3 && !gustMiss; attempt++) {
    r = await jumpIntoGust();
    if (r.fell || !r.landed || Math.abs(r.landed.l - 3.2) > 2.9) gustMiss = r;
  }
  c.ok("the same double jump, taken straight into a strong gust, is blown off course at least once in 3 tries", !!gustMiss, gustMiss || r);

  // falling sends Mario back to the bridge checkpoint without health loss
  r = await ev(() => {
    const d = window.__dbg, wg = d.WindGardens.debug;
    d.WindGardens.reset(); d.health = 3;
    const mid = (wg.layout.gaps[0].s0 + wg.layout.gaps[0].s1) / 2;
    d.place(76, 0, 0.8); d.step(30);          // reach the bridge checkpoint
    d.place(mid, 0, 0.8); d.step(200);        // drop into the first gap
    const c = wg.coordsOf(d.P.pos);
    return { s: c.s, cp: wg.checkpoint, health: d.health };
  });
  c.ok("fall respawns at the bridge checkpoint with full health", r.cp === "bridge" && Math.abs(r.s - 74) < 2 && r.health === 3, r);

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
      d.place(lp.s - 1.9, lp.l, 0.3); d.step(30);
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
  if (shots) { await ev(() => window.__dbg.step(5)); await frame(); await h.shot("route-climb-low"); await ev(() => window.__dbg.step(45)); await frame(); await h.shot("route-climb-mid"); }
  r = await ev(() => {
    const d = window.__dbg, wg = d.WindGardens.debug;
    let peak = 0; for (let i = 0; i < 60 * 3; i++) { d.step(1); }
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
    return d.state;
  });
  c.ok("gate launches to the next planet", r === "PLANET_TRANSITION", r);
  // the launch plays in real time; afterwards the follow camera must start next to Mario
  await page.evaluate(() => { window.__dbg.pause = false; });
  await page.waitForFunction(() => window.__dbg.state === "PLAYING", null, { timeout: 60000 });
  r = await ev(() => { const d = window.__dbg; d.pause = true; d.step(30); return { planet: d.active.name, dist: d.cam.dist, floor: d.camFloor }; });
  c.ok("camera follows Mario on the next planet", r.dist < 11 && r.floor.h > r.floor.floor, r);

  if (h.errors.length) c.ok("no page errors", false, h.errors.join(" | "));
  const failed = c.report();
  await h.close();
  process.exit(failed ? 1 : 0);
})();
