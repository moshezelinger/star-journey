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
    c.ok("normal punch lands a closed, palm-down fist with the hips and chest turned in", normal.hit.fist > 1.5 && normal.hit.palmDown > .7 && normal.hit.hipYaw > .08 && normal.hit.chestYaw > normal.hit.hipYaw, normal.hit);
    let r = await page.evaluate(() => {
      const d = window.__dbg, q = window.combatQA;
      q.stage(1); q.key("keydown");
      d.step(19); q.key("keydown", true); d.step(19);
      const charge = { ...d.punchVisual, t: d.P.punchT, q: d.P.charge };
      return charge;
    });
    // issue #85: the load is a turn about the body's axis, not a lean back
    c.ok("charged hold coils pelvis and further the chest about the body axis, without firing", r.t <= 0 && r.q >= 0.5 && r.streaks && Math.abs(r.pitch) < .05 && r.hipYaw < -.45 && r.chestYaw < r.hipYaw - .4, r);
    c.ok("charge lowers the mass over a bent rear leg with the fist closed and cocked back", r.height < -.1 && r.rearBend > r.leadBend + 0.25 && r.weightFront < .45 && r.fist > 1.5 && r.fistReach < -.1 && r.elbowFlex > 1.6 && r.rearToeDown < .25 && r.leadToeDown < .25, r);
    if (process.argv.includes("--shots")) await h.shot("combat-charged-lean");
    const chain = await page.evaluate(() => {
      // time of each joint's peak speed through the release, sampled at 240 Hz
      const d = window.__dbg, q = window.combatQA, f = [], w = new THREE.Vector3();
      q.key("keyup");
      for (let i = 0; i < 34; i++) {
        d.step(1, 1 / 240);
        player.userData.bones.HandR_028.getWorldPosition(w);
        f.push({ t: d.P.punchDuration - d.P.punchT, wrist: player.worldToLocal(w.clone()), ...d.punchVisual });
      }
      d.step(30);
      const peak = get => { let best = 0, at = 0; for (let i = 2; i < f.length; i++) { const v = get(f[i], f[i - 2]) / (f[i].t - f[i - 2].t); if (v > best) { best = v; at = f[i].t; } } return +at.toFixed(4); };
      const of = k => peak((a, b) => Math.abs(a[k] - b[k]));
      return { hip: of("hipYaw"), chest: of("chestYaw"), shoulder: of("clavReach"), elbow: of("elbowFlex"), wrist: peak((a, b) => a.wrist.distanceTo(b.wrist)), style: d.P.punchStyle };
    });
    c.ok("release runs proximal to distal: hips, then chest and shoulder, then elbow, the fist fastest just before contact", chain.hip + .015 < chain.chest && chain.hip + .015 < chain.shoulder && chain.chest < chain.elbow && chain.shoulder < chain.elbow && chain.wrist > .075 && chain.wrist < .114, chain);
    r = await page.evaluate(() => {
      const d = window.__dbg, q = window.combatQA;
      q.stage(1); q.key("keydown"); d.step(36);
      q.key("keyup"); d.step(8);
      const value = { style: d.P.punchStyle, power: d.P.punchPower, hit: d.P.punchHit, ...d.punchVisual };
      d.step(40); value.end = d.punchVisual; q.tap(); value.tap = d.P.punchStyle; value.tapPower = d.P.punchPower;
      return value;
    });
    c.ok("release drives one long forward power strike with directional streaks", r.style === "power" && r.power && r.hit && r.streaks && r.hipYaw > .15 && r.chestYaw > .35, r);
    c.ok("contact: weight forward, rear heel up and turned in, elbow nearly straight, fist palm-down, guard up", r.weightFront > .55 && r.leadBend > r.rearBend + 0.15 && r.rearToeDown > .5 && r.rearToeIn > .1 && r.leadToeDown < .25 && r.elbowFlex > .08 && r.elbowFlex < .4 && r.palmDown > .85 && r.fist > 1.5 && r.guardFist > 1.5 && r.guardFlex > 1 && r.guardHigh > -.12, r);
    c.ok("recovery returns the body and the open hand to the start pose", Math.abs(r.end.hipYaw) < .02 && Math.abs(r.end.chestYaw) < .02 && Math.abs(r.end.height) < .01 && r.end.fist < .05 && Math.abs(r.end.elbowFlex - .5) < .05, r.end);
    c.ok("quick tap with the glove stays normal", r.tap === "normal" && !r.tapPower, r);
    r = await page.evaluate(() => {
      const d = window.__dbg, q = window.combatQA, bm = d.BasaltMines.debug;
      q.stage(1); d.place(30.6, 0, 0.05); d.step(5);
      Dust.clear(); const particles = Particles.pool.length;
      q.key("keydown"); d.step(35); const during = Dust.count;
      q.key("keyup"); d.step(2); const beforeContact = Dust.count;
      d.step(15); const afterContact = Dust.count;
      const wall = bm.spurWall;
      return { during, beforeContact, afterContact, layers: wall.broken, gone: wall.gone, addedPixelBursts: Particles.pool.length - particles };
    });
    // the wall has three layers (#79): one contact peels one layer and the wall still stands
    c.ok("actual basalt wall contact peels one layer and releases dust only at impact", r.during === 0 && r.beforeContact === 0 && r.afterContact >= 8 && r.layers === 1 && !r.gone && r.addedPixelBursts <= 0, r);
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
