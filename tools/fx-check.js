"use strict";
// The visual effects of js/effects.js (issue #34): each one appears where it belongs, goes away in
// time, is absent where it does not belong, and costs one draw call.
//   node tools/fx-check.js
// Story scenes are off (?fx=-drama): this checks the effects, not the cut-scenes.
const H = require("./harness");

(async () => {
  const c = H.checker("fx-check");
  const h = await H.open({ query: "?fx=-drama" });
  const ev = (fn, arg) => h.page.evaluate(fn, arg);

  // star 1: dust while running, a bigger puff on a sharp stop, none standing; the footprints have their colours
  let r = await ev(() => {
    const d = window.__dbg, n = () => Dust.count;
    window.goToStar(0); d.step(60);
    d.place(4, 0, 0.3); d.step(30);
    const a = n(); d.keys.KeyW = true; d.step(60);
    const running = n() - a, during = Dust.visible;
    const b = n(); d.keys.KeyW = false; d.step(10);
    const stop = n() - b;
    d.step(130);
    const fp = scene.getObjectByName("Player footprints");
    const colors = fp && fp.instanceColor ? Array.from(fp.instanceColor.array.slice(0, fp.count * 3)) : [];
    return { running, during, stop, after: Dust.visible, printColours: colors.length, printLit: colors.some(x => x > 0.05) };
  });
  c.ok("star 1: running throws dust from the steps, and it settles once he stands", r.running > 0 && r.during && !r.after, r);
  c.ok("a sharp stop throws one bigger puff", r.stop >= 14, r.stop);
  c.ok("the footprints carry the colour of the ground (their colour buffer was empty)", r.printColours > 0 && r.printLit, r);

  // star 1: wind streaks in the windy stretch only; the crate's debris falls, stays above ground and goes away
  r = await ev(() => {
    const d = window.__dbg, s = () => GameFx.stats();
    d.place(90, 0, 0.8); d.step(20);
    // the wind follows the real clock (js/wind-gardens.js), so its strength now is unknown: four seconds, a low bar
    const a = s().spawned.streaks; d.step(240); const windy = s().spawned.streaks - a, shown = s().streaks;
    d.place(10, 0, 0.3); d.step(120);
    const b = s().spawned.streaks; d.step(120); const calm = s().spawned.streaks - b;
    d.place(19.2, 0, 0.3); d.step(30); d.punch(); d.step(10);
    const flying = s().debris;
    let low = Infinity; for (let i = 0; i < 90; i++) { d.step(1); low = Math.min(low, s().debrisLow); }
    d.step(120);
    return { windy, shown, calm, flying, low: +low.toFixed(2), after: s().debris };
  });
  c.ok("star 1: wind streaks fly in the windy stretch, none where it is calm", r.windy >= 3 && r.calm === 0, r);
  c.ok("the crate breaks into chunks that stay above the ground and go away", r.flying >= 10 && r.low > -0.35 && r.after === 0, r);

  // star 3: ripples in the mud from steps and landings; fireflies only at night
  r = await ev(() => {
    const d = window.__dbg, s = () => GameFx.stats();
    window.goToStar(2); d.step(200); updatePlanetDetail();
    d.DayCycle.setMoment("morning"); DayCycle.apply(camera, d.P.pos, d.active.center); d.step(2);
    const day = s().fireflies;
    const a = s().spawned.ripples;
    d.place(4, 0, 4); for (let i = 0; i < 120 && !d.P.grounded; i++) d.step(1);
    const landing = s().spawned.ripples - a;
    d.keys.KeyW = true; d.step(40); d.keys.KeyW = false;
    const walking = s().spawned.ripples - a - landing;
    d.DayCycle.setMoment("night"); DayCycle.apply(camera, d.P.pos, d.active.center); d.step(2); updatePlanetDetail();
    return { day, landing, walking, night: s().fireflies };
  });
  c.ok("star 3: a landing in the mud spreads three rings, each step one more", r.landing === 3 && r.walking >= 3, r);
  c.ok("star 3: fireflies at night, none by day", r.night && !r.day, r);

  // star 1 has no ripples (its ground is not mud) and no fireflies or embers
  r = await ev(() => {
    const d = window.__dbg, s = () => GameFx.stats();
    window.goToStar(0); d.step(60); updatePlanetDetail();
    const a = s().spawned.ripples; d.place(4, 0, 3); d.step(60); d.keys.KeyW = true; d.step(40); d.keys.KeyW = false;
    return { ripples: s().spawned.ripples - a, fireflies: s().fireflies, embers: s().embers };
  });
  c.ok("star 1: no ripples, fireflies or embers", r.ripples === 0 && !r.fireflies && !r.embers, r);

  // star 4: embers over the lava; Bowser glows while he breathes fire and stops after; the dash ribbon
  r = await ev(() => {
    const d = window.__dbg, s = () => GameFx.stats(), f = d.FurnaceMoon.debug;
    window.goToStar(3); d.step(200); updatePlanetDetail();
    const embers = s().embers;
    // the dash: a ribbon while it runs, gone soon after the landing
    f.state.hasDash = true;
    d.place(60, 0, f.floorAt(60, 0, 2) + 0.1); d.step(20);
    d.keys.KeyW = true; d.jump(); d.step(12); d.jump(); d.step(10); d.jump(); d.step(6);
    const dashing = s().trail;
    d.keys.KeyW = false; for (let i = 0; i < 120 && !d.P.grounded; i++) d.step(1); d.step(40);
    const trailAfter = s().trail;
    // the fight: his own fire lights him
    f.skipToBowser(); d.place(86, 0, 0.2);
    for (let i = 0; i < 60 * 10 && f.cages.some(x => x === "none"); i++) { d.setInvuln(2); d.step(1); }
    for (let i = 0; i < 900 && f.bowser.state !== "idle"; i++) { d.setInvuln(2); d.step(1); }
    const before = f.state.glow || 0;
    f.setBowser("inhale");
    for (let i = 0; i < 80; i++) { d.setInvuln(2); d.step(1); }
    const breathing = f.state.glow, mats = (f.state.glowMats || []).length;
    const fire = { pieces: s().flame, mesh: s().meshes.includes("fx flame"), glow: s().meshes.includes("fx flame glow"), balls: f.state.flames.filter(m => m.visible).length };
    for (let i = 0; i < 900 && f.bowser.state !== "idle"; i++) { d.setInvuln(2); d.step(1); }
    for (let i = 0; i < 120; i++) { d.setInvuln(2); d.step(1); }
    fire.after = s().flame; fire.meshAfter = s().meshes.includes("fx flame"); fire.glowAfter = s().meshes.includes("fx flame glow");
    // the fire rain: each fireball leaves a trail of fire and smoke, gone after the rain
    for (let i = 0; i < 900 && f.bowser.state !== "idle"; i++) { d.setInvuln(2); d.step(1); }
    f.state.bowser.attack = 3; f.state.bowser.t = 99;                    // ATTACKS[3] is "rain"
    for (let i = 0; i < 200 && !(f.bowser.state === "rain" && f.bowser.t > 0.9); i++) { d.setInvuln(2); d.step(1); }
    fire.trail = s().fireballs;
    for (let i = 0; i < 900 && f.bowser.state !== "idle"; i++) { d.setInvuln(2); d.step(1); }
    for (let i = 0; i < 90; i++) { d.setInvuln(2); f.state.bowser.t = 0; d.step(1); }
    fire.trailAfter = s().fireballs;
    return { fire, embers, dashing, trailAfter, before: +before.toFixed(2), breathing: +breathing.toFixed(2), after: +(f.state.glow || 0).toFixed(3), mats };
  });
  c.ok("star 4: embers rise over the lava", r.embers, r);
  c.ok("star 4: the dash leaves a ribbon, gone after the landing", r.dashing && !r.trailAfter, r);
  c.ok("star 4: his fire is one stream of flame pieces (not the old balls) that lights the ground, gone after the breath",
    r.fire.pieces > 40 && r.fire.mesh && r.fire.glow && !r.fire.glowAfter && r.fire.balls === 0 && r.fire.after === 0 && !r.fire.meshAfter, r.fire);
  c.ok("star 4: the fireballs of the fire rain leave a trail of fire and smoke, gone after", r.fire.trail > 40 && r.fire.trailAfter === 0, r.fire);
  c.ok("star 4: Bowser glows while he breathes fire, and stops after", r.before < 0.05 && r.breathing > 0.6 && r.after < 0.05 && r.mats > 0, r);

  // one draw call each: every effect is a single object with one material and no children
  r = await ev(() => {
    const out = {};
    scene.traverse(o => { if (o.name === "Footstep dust" || o.name?.startsWith("fx ")) out[o.name] = { children: o.children.length, groups: o.geometry.groups.length, multi: Array.isArray(o.material) }; });
    return out;
  });
  const objs = Object.values(r);
  c.ok("every effect is one object, one material, one draw call (" + Object.keys(r).length + " effects)", objs.length >= 7 && objs.every(o => o.children === 0 && o.groups <= 1 && !o.multi), r);

  // a switch turns an effect off (index.html?fx=-dust ...)
  r = await ev(() => {
    const d = window.__dbg; FX.dust = false;
    window.goToStar(0); d.step(60); d.place(4, 0, 0.3); d.step(20);
    const a = Dust.count; d.keys.KeyW = true; d.step(40); d.keys.KeyW = false;
    const n = Dust.count - a; FX.dust = true; return n;
  });
  c.ok("the FX switch turns an effect off", r === 0, r);

  c.ok("no page errors", h.errors.length === 0, h.errors);
  const failed = c.report();
  await h.close();
  process.exit(failed ? 1 : 0);
})();
