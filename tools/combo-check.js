"use strict";
// The combo and the fight's slow motion (issue #90), through the game's own key handlers.
//   node tools/combo-check.js
// Three taps: the cross, the lead hook, the rear roundhouse kick, each resolving once.
// A blow on an opponent: a short beat, or for a knockout the slow motion, the camera cut
// and the black bands, then everything back (time, camera, the controls' direction).
const H = require("./harness");
(async () => {
  const h = await H.open({ play: false, query: "?fx=-drama&q=medium", viewport: { width: 900, height: 500 } });
  const { page } = h, c = H.checker("combo and slow motion");
  try {
    await page.evaluate(() => { window.goToStar(0); window.__dbg.pause = true; });
    await page.waitForFunction(() => window.__dbg.ready);
    await page.evaluate(() => {
      const d = window.__dbg;
      window.comboQA = {
        key: type => window.dispatchEvent(new KeyboardEvent(type, { code: "KeyJ", key: "j", bubbles: true })),
        tap() { this.key("keydown"); d.step(1); this.key("keyup"); },
        // open ground on star 1 (no crate, no enemy and no training post within reach)
        stage(star = 0, power = false) {
          if (d.active !== d.planets[star]) window.goToStar(star);
          if (star === 0) d.WindGardens.reset();
          d.P.punchT = 0; d.P.hasPower = power; d.SlowMo.clear();
          d.place(star === 0 ? 6 : 12, star === 0 ? -6 : 0, 0.05); d.step(20);
        },
        // run n frames, noting each strike's style, its start and its contact time
        run(n, taps = {}) {
          const log = [];
          let last = null;
          for (let i = 0; i < n; i++) {
            if (taps[i]) this.tap(); else d.step(1);
            const P = d.P;
            if (P.punchT > 0) {
              const t = P.punchDuration - P.punchT;
              if (!last || last.style !== P.punchStyle || t < last.t) { last = { style: P.punchStyle, start: i, t, hitAt: null }; log.push(last); }
              last.t = t;
              if (P.punchHit && last.hitAt === null) last.hitAt = +t.toFixed(3);
            }
          }
          return log.map(s => ({ style: s.style, start: s.start, hitAt: s.hitAt }));
        },
        bones() {
          const b = player.userData.bones; player.updateMatrixWorld(true);
          const W = n => player.worldToLocal(b[n].getWorldPosition(new THREE.Vector3()));
          return { handL: W("HandL_020"), armL: W("ArmL_018"), footR: W("FootR_08"), footL: W("FootL_05"), hipR: W("LegR_06") };
        }
      };
    });

    let r = await page.evaluate(() => {
      const q = window.comboQA; q.stage(); return q.run(80, { 0: 1, 8: 1, 26: 1 });
    });
    c.ok("three taps chain the cross, the hook and the kick, each landing once", r.length === 3 && r.map(s => s.style).join() === "normal,hook,kick"
      && r.every(s => s.hitAt !== null), r);
    c.ok("each blow takes over only after the last one landed, at its contact time", r.length === 3 && r[0].hitAt < .13 && r[1].hitAt < .14 && r[2].hitAt < .19
      && r[1].start >= 9 && r[2].start >= r[1].start + 10, r);

    r = await page.evaluate(() => { const q = window.comboQA; q.stage(); return q.run(70, { 0: 1 }); });
    c.ok("a single tap stays the single cross", r.length === 1 && r[0].style === "normal", r);

    r = await page.evaluate(() => { const q = window.comboQA; q.stage(); return q.run(70, { 0: 1, 40: 1 }); });
    c.ok("a tap well after the cross starts a fresh cross", r.length === 2 && r.every(s => s.style === "normal"), r);

    r = await page.evaluate(() => { const q = window.comboQA; q.stage(); return q.run(70, { 0: 1, 25: 1 }); });
    c.ok("a tap just after the cross ends still continues the combo", r.length === 2 && r[1].style === "hook", r);

    r = await page.evaluate(() => { const q = window.comboQA; q.stage(); return q.run(110, { 0: 1, 8: 1, 26: 1, 40: 1, 50: 1 }); });
    c.ok("the kick closes the chain: taps during it do not start a fourth blow", r.length === 3 && r[2].style === "kick", r);

    // with the glove a tap fires on release; a hold still charges the power punch
    r = await page.evaluate(() => { const q = window.comboQA; q.stage(1, true); return q.run(80, { 0: 1, 8: 1, 26: 1 }); });
    c.ok("with the glove, three short taps chain the same combo", r.map(s => s.style).join() === "normal,hook,kick", r);
    r = await page.evaluate(() => {
      const d = window.__dbg, q = window.comboQA; q.stage(1, true);
      q.tap(); d.step(4); q.key("keydown"); d.step(36); q.key("keyup"); d.step(3);
      return { style: d.P.punchStyle, power: d.P.punchPower };
    });
    c.ok("a long hold during the cross still releases a power punch", r.style === "power" && r.power, r);

    // the shapes at contact
    r = await page.evaluate(() => {
      const d = window.__dbg, q = window.comboQA; q.stage();
      const at = {}, P = d.P;
      q.tap(); d.step(7); q.tap();
      for (let i = 0; i < 90; i++) {
        if (i === 12) q.tap(); else d.step(1);
        const t = P.punchDuration - P.punchT;
        if (P.punchT > 0 && P.punchStyle === "hook" && !at.hook && t >= .12) at.hook = { ...q.bones(), v: d.punchVisual };
        if (P.punchT > 0 && P.punchStyle === "kick" && !at.kick && t >= .17) at.kick = { ...q.bones(), v: d.punchVisual };
      }
      d.step(20); at.end = d.punchVisual;
      return JSON.parse(JSON.stringify(at));
    });
    const hk = r.hook, kk = r.kick;
    c.ok("hook: the left fist closed, ahead of its shoulder and across the line, the left shoulder driven forward", hk && hk.v.guardFist > 1.5
      && hk.handL.z > hk.armL.z + .15 && Math.abs(hk.handL.x) < .1 && hk.v.chestYaw < -.3, hk && { handL: hk.handL, armL: hk.armL, fist: hk.v.guardFist, chestYaw: hk.v.chestYaw });
    c.ok("kick: the right shoe at hip height well in front, the leg nearly straight, the standing shoe down", kk && kk.footR.y > .5 && kk.footR.z > .3
      && kk.v.rearBend < .6 && kk.footL.y < .25 && kk.v.hipYaw > .4, kk && { footR: kk.footR, footL: kk.footL, rearBend: kk.v.rearBend, hipYaw: kk.v.hipYaw });
    c.ok("after the kick the body is back at rest", Math.abs(r.end.hipYaw) < .02 && Math.abs(r.end.chestYaw) < .02 && Math.abs(r.end.height) < .01 && r.end.fist < .05, r.end);

    // a knockout: the goomba
    const ko = await page.evaluate(() => {
      const d = window.__dbg, q = window.comboQA, wg = d.WindGardens.debug;
      d.WindGardens.reset(); d.health = 3; d.setInvuln(5); d.SlowMo.clear();
      const gp = wg.enemies.goomba.pos.clone().add(d.active.center), cc = wg.coordsOf(gp);
      d.place(cc.s - 2.2, cc.l, 0.3); d.step(20);
      const camDir0 = d.camDir.clone(), before = d.SlowMo.debug.count;
      q.tap();
      let frames = 0;
      while (!wg.enemies.goomba.dead && frames++ < 30) d.step(1);
      const hit = { dead: wg.enemies.goomba.dead, count: d.SlowMo.debug.count - before, knockout: d.SlowMo.knockout };
      d.step(1); const freeze = d.SlowMo.debug.scale;
      // half a second of real time in: slow, the camera beside the fight, the bands closed in
      const t0 = d.P.punchT; d.step(30);
      const focus = d.P.pos.clone().lerp(gp, .5), toCam = d.camera.position.clone().sub(focus), up = d.P.up;
      toCam.addScaledVector(up, -toCam.dot(up));
      const dir = gp.clone().sub(d.P.pos); dir.addScaledVector(up, -dir.dot(up));
      const mid = { scale: d.SlowMo.debug.scale, bars: d.SlowMo.debug.bars, punchAdvance: t0 - d.P.punchT,
        sideAngle: +(toCam.angleTo(dir) * 180 / Math.PI).toFixed(1), camDist: +d.camera.position.distanceTo(focus).toFixed(2) };
      // a tap inside the slow motion carries the combo on
      q.tap(); d.step(40); const during = d.P.punchStyle;
      d.step(60);
      const after = { active: d.SlowMo.active, scale: d.SlowMo.debug.scale, bars: d.SlowMo.debug.bars,
        camDist: +d.camera.position.distanceTo(d.P.pos).toFixed(2), camDirTurn: +(d.camDir.angleTo(camDir0) * 180 / Math.PI).toFixed(1) };
      return { hit, freeze, mid, during, after };
    });
    c.ok("a knockout blow on the goomba starts the slow motion", ko.hit.dead && ko.hit.count === 1 && ko.hit.knockout && ko.freeze < .05, ko);
    c.ok("in the slow motion the fight runs slowly, the camera is beside it and close, the bands are in", ko.mid.scale < .2 && ko.mid.punchAdvance < .12
      && ko.mid.sideAngle > 45 && ko.mid.sideAngle < 135 && ko.mid.camDist < 5 && ko.mid.bars > .9, ko.mid);
    c.ok("the combo carries on inside the slow motion", ko.during === "hook" || ko.during === "kick", ko.during);
    c.ok("time, bands and camera come back within two seconds; the controls keep their direction", !ko.after.active && ko.after.scale === 1 && ko.after.bars === 0
      && ko.after.camDist > 7 && ko.after.camDirTurn < 5, ko.after);

    // no slow motion for a crate, or for a blow into the air
    r = await page.evaluate(() => {
      const d = window.__dbg, q = window.comboQA, wg = d.WindGardens.debug;
      d.WindGardens.reset(); d.SlowMo.clear();
      const before = d.SlowMo.debug.count;
      d.place(19.2, 0, 0.3); d.step(30); q.tap(); d.step(40);
      const crate = { gone: wg.crateGone, count: d.SlowMo.debug.count - before };
      q.stage(); q.run(80, { 0: 1, 8: 1, 26: 1 });
      return { crate, air: d.SlowMo.debug.count - before };
    });
    c.ok("a crate or a blow into the air does not slow the game", r.crate.gone && r.crate.count === 0 && r.air === 0, r);

    // the straw training post beside the crate takes the whole combo: a beat for the cross and the
    // hook, the knockout for the kick that closes the chain; then it stands upright, facing the path
    r = await page.evaluate(() => {
      const d = window.__dbg, q = window.comboQA, wg = d.WindGardens.debug;
      q.stage(); wg.enemies.goomba.dead = true;
      d.place(24.4, -5, 0.05); d.step(30);
      const post = wg.dummy, log = [];
      let hits = 0, maxTilt = 0;
      for (let i = 0; i < 70; i++) {
        if (i === 0 || i === 12 || i === 34) q.tap(); else d.step(1);
        maxTilt = Math.max(maxTilt, post.tilt.length());
        if (post.hits !== hits) { hits = post.hits; log.push({ style: d.P.punchStyle, knockout: d.SlowMo.knockout, shot: !!d.SlowMo.shot() }); }
      }
      let real = 0; while (d.SlowMo.active && real < 200) { d.step(1); real++; }
      d.step(240);
      return { log, finals: post.finals, maxTilt: +maxTilt.toFixed(2), tiltAfter: +post.tilt.length().toFixed(3), spinAfter: +Math.abs(Math.sin(post.spin / 2)).toFixed(3) };
    });
    c.ok("the training post takes the cross and the hook with a beat and the closing kick with the knockout, then stands again",
      r.log.map(x => x.style + (x.knockout ? "!" : "")).join() === "normal,hook,kick!" && r.log[2].shot && r.finals === 1
      && r.maxTilt > 0.15 && r.tiltAfter < 0.02 && r.spinAfter < 0.01, r);

    // a blow that does not drop the opponent: the beetle's armour, a short slow motion (issue #114), not the knockout
    r = await page.evaluate(() => {
      const d = window.__dbg, q = window.comboQA, bm = d.BasaltMines.debug;
      q.stage(1, false);
      const e = bm.state.beetle; e.state = "idle"; e.t = 0;
      d.place(e.s - 2, e.l, 0.05); d.step(2);
      const before = d.SlowMo.debug.count;
      q.tap(); let n = 0; while (d.SlowMo.debug.count === before && n++ < 30) d.step(1);
      const beat = { count: d.SlowMo.debug.count - before, knockout: d.SlowMo.knockout, dead: e.dead };
      let real = 0; while (d.SlowMo.active && real < 60) { d.step(1); real++; }
      return { ...beat, realFrames: real };
    });
    c.ok("a blow on the beetle's armour gives a short slow motion, not the knockout", r.count === 1 && !r.knockout && !r.dead && r.realFrames >= 15 && r.realFrames <= 30, r);

    // the switch and reduced motion
    r = await page.evaluate(() => {
      const d = window.__dbg, q = window.comboQA, wg = d.WindGardens.debug;
      FX.slowmo = false;
      if (d.active !== d.planets[0]) window.goToStar(0);
      d.WindGardens.reset(); d.setInvuln(5);
      const gp = wg.enemies.goomba.pos.clone().add(d.active.center), cc = wg.coordsOf(gp);
      d.place(cc.s - 2.2, cc.l, 0.3); d.step(20);
      const before = d.SlowMo.debug.count; q.tap(); d.step(30);
      const off = { dead: wg.enemies.goomba.dead, count: d.SlowMo.debug.count - before, active: d.SlowMo.active };
      FX.slowmo = true;
      return off;
    });
    c.ok("?fx=-slowmo: the knockout still happens, without slow motion", r.dead && r.count === 0 && !r.active, r);
    await page.emulateMedia({ reducedMotion: "reduce" });
    r = await page.evaluate(() => {
      const d = window.__dbg, q = window.comboQA, wg = d.WindGardens.debug;
      if (d.active !== d.planets[0]) window.goToStar(0);
      d.WindGardens.reset(); d.setInvuln(5);
      const gp = wg.enemies.goomba.pos.clone().add(d.active.center), cc = wg.coordsOf(gp);
      d.place(cc.s - 2.2, cc.l, 0.3); d.step(20);
      q.tap(); let n = 0; while (!d.SlowMo.active && n++ < 30) d.step(1);
      const shot = d.SlowMo.shot();
      let real = 0; while (d.SlowMo.active && real < 120) { d.step(1); real++; }
      return { shot: !!shot, realFrames: real };
    });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    c.ok("reduced motion: no camera move and a short slow part", !r.shot && r.realFrames > 10 && r.realFrames < 40, r);

    // the fire guard: a quick double tap is still the uppercut; a tap during a strike continues the combo
    r = await page.evaluate(() => {
      const d = window.__dbg, q = window.comboQA;
      window.goToStar(3); d.P.hasPower = true; d.FurnaceMoon.debug.state.shieldT = 30; d.P.punchT = 0;
      d.place(5, 0, 0.05); d.step(4);
      q.tap(); d.step(4); q.tap(); d.step(2);
      const upper = d.P.punchStyle;
      d.step(60);
      const log = q.run(90, { 0: 1, 30: 1 });
      return { upper, log };
    });
    c.ok("fire guard: the double tap is still the Fire Uppercut, and the combo still chains", r.upper === "uppercut" && r.log.length >= 2 && r.log[1].style === "hook", r);

    c.ok("no browser errors", h.errors.length === 0, h.errors);
    process.exitCode = c.report() ? 1 : 0;
  } finally { await h.close(); }
})().catch(err => { console.error(err); process.exit(1); });
