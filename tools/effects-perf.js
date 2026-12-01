"use strict";
// Draw calls and triangles where the effects of js/effects.js are active (issue #34). Run it before and
// after a change and compare. Budget (docs/performance-rules.md): 350 calls, 350 thousand triangles.
//   node tools/effects-perf.js
// Headless SwiftShader: compare the counts, not the frame times.
const H = require("./harness");
(async () => {
  const h = await H.open({ query: "?fx=-drama" });
  const out = await h.page.evaluate(() => {
    const d = window.__dbg, res = {};
    const count = (name) => { updatePlanetDetail(); renderer.render(scene, camera); res[name] = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles }; };
    window.goToStar(0); d.step(60);
    d.place(4, 0, 0.3); d.step(20); d.keys.KeyW = true; d.step(40); count("star1 run"); d.keys.KeyW = false;
    d.place(90, 0, 0.8); d.step(120); count("star1 wind");
    d.place(19.2, 0, 0.3); d.step(20); d.punch(); d.step(14); count("star1 crate");
    window.goToStar(2); d.step(200); d.DayCycle.setMoment("night"); if (window.DayCycle) DayCycle.apply(camera, d.P.pos, d.active.center);
    d.place(10, 0, 3); for (let i = 0; i < 120 && !d.P.grounded; i++) d.step(1); d.keys.KeyW = true; d.step(20); d.keys.KeyW = false; count("star3 night");
    window.goToStar(3); d.step(200); d.DayCycle.setMoment("morning");
    const f = d.FurnaceMoon.debug, rl = f.layout.bridges[f.layout.realBridge].l;
    d.place(26, rl, 0.6); d.step(30); count("star4 lake");
    f.skipToBowser(); d.place(86, 0, 0.2);
    for (let i = 0; i < 60 * 10 && f.cages.some(x => x === "none"); i++) { d.setInvuln(2); d.step(1); }
    for (let i = 0; i < 900 && f.bowser.state !== "idle"; i++) { d.setInvuln(2); d.step(1); }
    d.place(f.layout.arena.s - 8, 6, 0.3); d.step(2); f.setBowser("inhale");
    for (let i = 0; i < 90; i++) { d.setInvuln(2); d.step(1); }
    count("star4 fire");
    return res;
  });
  for (const k in out) console.log(k.padEnd(12), String(out[k].calls).padStart(5), "calls", (out[k].tris / 1000).toFixed(1).padStart(7) + "k tris");
  await h.close();
})();
