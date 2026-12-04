"use strict";
// Rehearse the same keyboard/touch input handlers used in the game.
// node tools/combat-check.js [--shots]
const H = require("./harness");
(async () => {
  const h = await H.open({ play: false, query: "?fx=-drama&q=medium", viewport: { width: 900, height: 500 } });
  const { page } = h, c = H.checker("power punch motion and fire uppercut");
  try {
    await page.evaluate(() => { window.goToStar(1); window.__dbg.pause = true; });
    await page.waitForFunction(() => window.__dbg.ready);
    await page.evaluate(() => {
      const d = window.__dbg;
      window.combatQA = {
        key: (type, repeat = false) => window.dispatchEvent(new KeyboardEvent(type, { code: "KeyJ", key: "j", repeat, bubbles: true })),
        tap() { this.key("keydown"); d.step(1); this.key("keyup"); d.step(1); },
        stage(i, fire = 0) {
          window.goToStar(i); d.P.punchT = 0; d.P.punchHit = false;
          d.P.hasPower = true;
          if (i === 3) d.FurnaceMoon.debug.state.shieldT = fire;
          d.place(i === 3 ? 5 : 12, 0, 0.05); d.step(4);
        }
      };
    });
    const normal = await page.evaluate(() => {
      const d = window.__dbg, q = window.combatQA;
      q.stage(1); q.tap();
      const frames = [];
      for (let i = 0; i < 26; i++) {
        if (d.P.punchT > 0) frames.push({ t: d.P.punchDuration - d.P.punchT, ...d.punchVisual });
        d.step(1);
      }
      const nearest = t => frames.reduce((a,b) => Math.abs(a.t-t) < Math.abs(b.t-t) ? a : b);
      return { load: nearest(.035), hit: nearest(.114), recover: nearest(.27), finite: frames.every(f => Number.isFinite(f.elbowFlex)) };
    });
    c.ok("normal punch folds, extends near contact without locking, then refolds", normal.finite && normal.load.elbowFlex > .65 && normal.hit.elbowFlex > .07 && normal.hit.elbowFlex < .45 && normal.recover.elbowFlex > normal.hit.elbowFlex + .30 && normal.hit.clavReach > normal.load.clavReach, normal);
    let r = await page.evaluate(() => {
      const d = window.__dbg, q = window.combatQA;
      q.stage(1); q.key("keydown");
      d.step(19); q.key("keydown", true); d.step(19);
      const charge = { ...d.punchVisual, t: d.P.punchT, q: d.P.charge };
      return charge;
    });
    c.ok("charged hold leans back without firing a quick punch", r.pitch < -0.40 && r.t <= 0 && r.q >= 0.5 && r.streaks, r);
    c.ok("charge moves the mass back over an asymmetrically compressed stance", r.shift < -0.22 && r.rearKnee > r.leadKnee + 0.35 && r.elbowFlex > 1.35, r);
    if (process.argv.includes("--shots")) await h.shot("combat-charged-lean");
    r = await page.evaluate(() => {
      const d = window.__dbg, q = window.combatQA;
      q.key("keyup"); d.step(9);
      const value = { style: d.P.punchStyle, power: d.P.punchPower, hit: d.P.punchHit, ...d.punchVisual };
      d.step(40); q.tap(); value.tap = d.P.punchStyle; value.tapPower = d.P.punchPower;
      return value;
    });
    c.ok("release drives one long forward power strike with directional streaks", r.style === "power" && r.power && r.hit && r.pitch > 0.1 && r.streaks, r);
    c.ok("strike transfers mass forward and keeps the off arm in counterbalance", r.shift > 0.12 && r.leadKnee > r.rearKnee + 0.22 && r.guard < -0.7 && r.elbowFlex > .08 && r.elbowFlex < .55, r);
    c.ok("quick tap with the glove stays normal", r.tap === "normal" && !r.tapPower, r);
    r = await page.evaluate(() => {
      const d = window.__dbg, q = window.combatQA, bm = d.BasaltMines.debug;
      q.stage(1); d.place(30.6, 0, 0.05); d.step(5);
      Dust.clear(); const particles = Particles.pool.length;
      q.key("keydown"); d.step(35); const during = Dust.count;
      q.key("keyup"); d.step(2); const beforeContact = Dust.count;
      d.step(15); const afterContact = Dust.count;
      const broken = bm.breakables.find(b => b.kind === "wall").gone;
      return { during, beforeContact, afterContact, broken, addedPixelBursts: Particles.pool.length - particles };
    });
    c.ok("actual basalt wall contact breaks it and releases dust only at impact", r.during === 0 && r.beforeContact === 0 && r.afterContact >= 8 && r.broken && r.addedPixelBursts <= 0, r);
    r = await page.evaluate(() => {
      const d = window.__dbg, q = window.combatQA;
      q.stage(3, 15); q.tap();
      const before = d.P.punchT; d.step(20);
      const single = { style: d.P.punchStyle, t: d.P.punchT, power: d.P.punchPower };
      q.stage(3, 0); q.tap(); d.step(4); q.tap();
      return { before, single, withoutFire: d.P.punchStyle };
    });
    c.ok("an ordinary fire tap is recognized after the combo window", r.before <= 0 && r.single.style === "normal" && r.single.t > 0 && !r.single.power, r);
    c.ok("two taps cannot trigger the Fire Uppercut without fire guard", r.withoutFire !== "uppercut", r);
    r = await page.evaluate(() => {
      const d = window.__dbg, q = window.combatQA;
      q.stage(3, 15); Dust.clear(); q.tap(); d.step(4); q.tap();
      d.step(4); const crouch = d.punchVisual;
      let maxSpin = 0, maxLift = -1, brakingPose = false, contacts = 0, prior = false, minJumps = d.P.airJumps, minContactFlex = Infinity;
      for (let i = 0; i < 51; i++) {
        d.step(1); const v = d.punchVisual;
        maxSpin = Math.max(maxSpin, v.spin); maxLift = Math.max(maxLift, v.height);
        const elapsed = d.P.punchDuration - d.P.punchT;
        if (d.P.punchT > 0 && elapsed >= .25 && elapsed <= .32) minContactFlex = Math.min(minContactFlex, v.elbowFlex);
        if (v.spin > 12.5 && v.leadKnee > .35 && v.height < .20) brakingPose = true;
        if (d.P.punchHit && !prior) contacts++;
        prior = d.P.punchHit; minJumps = Math.min(minJumps, d.P.airJumps);
      }
      return { crouch, maxSpin, maxLift, brakingPose, contacts, minJumps, minContactFlex, missDust: Dust.count, style: d.P.punchStyle, end: d.punchVisual.spin };
    });
    c.ok("fire double tap winds down, rises through 720 degrees, then resets the rig", r.style === "uppercut" && r.crouch.height < -0.17 && r.maxSpin > 12.50 && r.maxLift > 0.75 && r.end === 0, r);
    c.ok("uppercut coiling is asymmetric and brakes into a compressed recovery", r.crouch.rearKnee > r.crouch.leadKnee + .18 && r.brakingPose, r);
    c.ok("uppercut keeps the elbow bent through contact", r.crouch.elbowFlex > .9 && r.minContactFlex > .45 && r.minContactFlex < 1.05, r);
    c.ok("one uppercut resolves contact once; whiff makes no dust and doesn't spend a jump", r.contacts === 1 && r.minJumps === 1 && r.missDust === 0, r);
    r = await page.evaluate(() => {
      const d = window.__dbg, q = window.combatQA;
      q.stage(3, 15); q.key("keydown"); d.step(38); q.key("keyup"); d.step(3);
      return { style: d.P.punchStyle, power: d.P.punchPower };
    });
    c.ok("fire guard doesn't steal a long hold/release", r.style === "power" && r.power, r);
    r = await page.evaluate(() => {
      const d = window.__dbg, q = window.combatQA, f = d.FurnaceMoon.debug;
      q.stage(3, 15); f.giveDeflect();
      const s = 7.1, l = 0, ph = f.terrainH(s, l);
      f.state.balls.push({ s, l, ds: 0, dl: 0, speed: 0, kind: "paint", back: false, t: 0, ps: s, pl: l, ph });
      Dust.clear(); const before = Particles.pool.length;
      q.tap(); d.step(4); q.tap(); d.step(20);
      return { back: f.balls.some(b => b.back), dust: Dust.count, extraPixels: Particles.pool.length - before };
    });
    c.ok("fire uppercut deflects a paint ball with impact dust, not pixels", r.back && r.dust >= 8 && r.extraPixels <= 0, r);
    r = await page.evaluate(() => {
      const d = window.__dbg, q = window.combatQA;
      q.stage(3, 15);
      const target = document.getElementById("punchBtn");
      const send = (type, id = 5) => {
        const touch = new Touch({ target, identifier: id, clientX: 860, clientY: 455 });
        target.dispatchEvent(new TouchEvent(type, { changedTouches: [touch], bubbles: true, cancelable: true }));
      };
      send("touchstart"); d.step(1); send("touchend"); d.step(5);
      send("touchstart"); d.step(1); send("touchend"); d.step(1);
      return d.P.punchStyle;
    });
    c.ok("the same double tap works through the touch button", r === "uppercut", r);
    c.ok("no browser errors", h.errors.length === 0, h.errors);
    process.exitCode = c.report() ? 1 : 0;
  } finally { await h.close(); }
})().catch(err => { console.error(err); process.exit(1); });
