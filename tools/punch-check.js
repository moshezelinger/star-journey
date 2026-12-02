"use strict";
// The hero's punch as a fighting-game blow (issue #62): the whole body throws the fist, a blow that
// lands shows a flash and a ring and holds the game still for a moment (the hit-stop), a swing at
// the air shows only the arc, and the FX switch turns the effect off.
//   node tools/punch-check.js
// Story scenes are off (?fx=-drama): this checks the punch, not the cut-scenes.
const H = require("./harness");

(async () => {
  const c = H.checker("punch-check");
  const h = await H.open({ query: "?fx=-drama" });
  const ev = (fn, arg) => h.page.evaluate(fn, arg);

  // the pose: measured in the hero's own frame (forward, to his left, up), standing on open ground
  let r = await ev(() => {
    const d = window.__dbg, P = d.P, b = player.userData.bones, rest = player.userData.restRot, V = THREE.Vector3;
    window.goToStar(0); d.step(60); d.place(4, 0, 0.3); d.step(60);
    const rel = (o) => { player.updateMatrixWorld(true); const w = o.getWorldPosition(new V()).sub(P.pos), f = P.face.clone().normalize(), r = new V().crossVectors(P.up, f).normalize();
      return { fwd: +w.dot(f).toFixed(2), left: +w.dot(r).toFixed(2), up: +w.dot(P.up).toFixed(2) }; };
    const at = (k, power) => { d.posePunch(k, power); return { R: rel(b.HandR_028), L: rel(b.HandL_020), chest: +(b.Spine2_010.rotation.x - rest.Spine2_010.x).toFixed(2) }; };
    const out = { rest: at(null), wind: at(0.1), reach: at(0.32), power: at(0.32, true), back: at(0.98) };
    d.posePunch(null);
    return out;
  });
  c.ok("wind-up: the right fist goes back behind the shoulder and the chest coils the other way", r.wind.R.fwd < -0.1 && r.wind.chest < -0.2, r.wind);
  c.ok("full reach: the right fist straight out in front, at shoulder height, on the body's middle line",
    r.reach.R.fwd > 0.4 && Math.abs(r.reach.R.left) < 0.1 && r.reach.R.up > 0.7, r.reach.R);
  c.ok("full reach: the chest has turned into the blow and the left fist guards the chin",
    r.reach.chest > 0.4 && r.reach.L.fwd > 0.1 && r.reach.L.up > 0.65 && Math.abs(r.reach.L.left) < 0.15, { chest: r.reach.chest, L: r.reach.L });
  c.ok("a power punch turns harder", r.power.chest > r.reach.chest + 0.1, { normal: r.reach.chest, power: r.power.chest });
  c.ok("at the end the arm is almost back where the walk left it", Math.abs(r.back.R.fwd - r.rest.R.fwd) < 0.08 && Math.abs(r.back.R.up - r.rest.R.up) < 0.08, { rest: r.rest.R, back: r.back.R });

  // star 1: a punch at the crate lands (flash, ring, the hit-stop, the camera kick); one at the air only swings
  r = await ev(() => {
    const d = window.__dbg, s = () => GameFx.stats().spawned;
    d.WindGardens.reset(); d.step(2);
    d.place(4, 0, 0.3); d.step(40);
    const a = s(); d.punch(); d.step(10); const air = s();
    const missStop = d.hitStop;
    d.step(30);
    d.place(19.2, 0, 0.3); d.step(40);
    const b = s(); d.punch(); d.step(8); const hit = s();
    return { swing: air.swoosh - a.swoosh, missFlash: air.flash - a.flash, missStop,
      flash: hit.flash - b.flash, ring: hit.ring - b.ring, stop: +d.hitStop.toFixed(3), kick: +d.camKick.toFixed(3), shown: GameFx.stats().impact, meshes: GameFx.stats().meshes };
  });
  c.ok("a punch at the air: the arc, no flash, no hit-stop", r.swing === 1 && r.missFlash === 0 && r.missStop === 0, r);
  c.ok("a punch on the crate: a flash and a ring, drawn now", r.flash === 1 && r.ring === 1 && r.shown, r);
  c.ok("a punch on the crate: the hit-stop is set and the camera is pushed along the blow", r.stop > 0.03 && r.kick > 0.05, r);
  c.ok("the effect is one object", r.meshes.filter(n => n === "fx impact").length === 1, r.meshes);

  // the real loop: after a power punch lands, the game nearly holds still for ~0.13 s of frames,
  // while the sparks keep their own clock; then the game runs at full speed again
  r = await ev(async () => {
    const d = window.__dbg;
    d.WindGardens.reset(); d.step(2);
    d.place(19.2, 0, 0.3); d.step(40);
    d.P.hasPower = true;
    const c0 = GameFx.stats().impactClock;
    window.__frameLog = [];
    d.powerPunch(); d.pause = false;
    for (let i = 0; i < 400 && !(window.__frameLog.some(f => f.held) && window.__frameLog.slice(-3).every(f => !f.held)); i++) await new Promise(r => requestAnimationFrame(r));
    d.pause = true;
    const log = window.__frameLog; window.__frameLog = null;
    const held = log.filter(f => f.held), after = log.slice(log.lastIndexOf(held[held.length - 1]) + 1);
    return { frames: log.length, held: held.length, heldReal: +held.reduce((a, f) => a + f.dt, 0).toFixed(3), heldGame: +held.reduce((a, f) => a + f.gameDt, 0).toFixed(4),
      afterRatio: after.length ? +(after.reduce((a, f) => a + f.gameDt, 0) / after.reduce((a, f) => a + f.dt, 0)).toFixed(2) : null,
      sparks: +(GameFx.stats().impactClock - c0).toFixed(3) };
  });
  c.ok("real loop: a landed power punch holds the game for about 0.13 s, at under a twentieth of the speed",
    r.held > 0 && r.heldReal >= 0.1 && r.heldReal < 0.2 && r.heldGame < r.heldReal * 0.05, r);
  c.ok("real loop: after the hit-stop the game runs at full speed again", r.afterRatio === 1, r);
  c.ok("real loop: the sparks keep the wall clock through the hit-stop", r.sparks >= r.heldReal, r);
  if (h.errors.length) c.ok("no page errors", false, h.errors.slice(0, 3));
  await h.close();

  // the FX switch: no effect, no hit-stop
  const g = await H.open({ query: "?fx=-drama,-impact,-hitstop" });
  r = await g.page.evaluate(() => {
    const d = window.__dbg; window.goToStar(0); d.step(60);
    d.place(19.2, 0, 0.3); d.step(40); d.punch(); d.step(8);
    return { spawned: GameFx.stats().spawned, stop: d.hitStop, meshes: GameFx.stats().meshes };
  });
  c.ok("?fx=-impact,-hitstop: no sparks, no hit-stop", r.spawned.flash === 0 && r.spawned.swoosh === 0 && r.stop === 0 && !r.meshes.includes("fx impact"), r);
  await g.close();
  process.exit(c.report() ? 1 : 0);
})();
