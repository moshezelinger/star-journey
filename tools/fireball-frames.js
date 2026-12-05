"use strict";
// Frames of Bowser's fire rain on the Furnace Moon (star 4): the fireballs in flight, with their trail (issue #94).
//   node tools/fireball-frames.js [label] [query]   -> tools/out/fireball-<label>-<view>-<moment>.png and tools/out/fireball-<label>.png
//   node tools/fireball-frames.js before "?fx=-flame"    the old look (plain orange balls)
const path = require("path");
const sharp = require("sharp");
const H = require("./harness");
const label = process.argv[2] || "after", query = process.argv[3] || "";
const MOMENTS = [["rise", 0.8], ["fall", 1.2]];
const VIEWS = ["play", "side"];
(async () => {
  const h = await H.open({ query: (query || "?") + (query.includes("fx=") ? ",-drama" : (query ? "&" : "") + "fx=-drama") });
  const { page } = h;
  const ev = (fn, a) => page.evaluate(fn, a);
  await ev(() => {
    const d = window.__dbg, f = d.FurnaceMoon.debug;
    window.goToStar(3); d.step(200); updatePlanetDetail(); d.DayCycle.setMoment("dusk");
    f.skipToBowser(); d.place(86, 0, 0.2);
    for (let i = 0; i < 60 * 10 && f.cages.some(x => x === "none"); i++) { d.setInvuln(2); d.step(1); }
    for (let i = 0; i < 1300 && f.bowser.state !== "idle"; i++) { d.setInvuln(2); d.step(1); }
    document.head.insertAdjacentHTML("beforeend", "<style>#hint,#toast{display:none!important}</style>");
  });
  const sheet = [], stats = {};
  for (const view of VIEWS) for (const [moment, at] of MOMENTS) {
    const r = await ev(([view, at]) => {
      const d = window.__dbg, f = d.FurnaceMoon.debug, A = f.layout.arena, Bw = f.state.bowser;
      const hs = A.s - 10, hl = A.l + 3;
      Object.assign(Bw, { s: A.s, l: A.l, ds: 1, dl: 0, left: 99 }); f.setBowser("idle");
      if (view === "play") { const a = f.worldPos(hs, hl, 0), t = f.worldPos(A.s, A.l, 0); d.camDir.copy(t.sub(a)).normalize(); d.P.face.copy(d.camDir); d.setCam(0.3, 9); }
      for (let i = 0; i < 150 && (f.state.hazard || i < 120); i++) { d.setInvuln(9); Bw.t = 0; d.place(hs, hl, f.terrainH(hs, hl) + 0.05); d.step(1); }
      // the rain, started the way the fight starts it (js/furnace-moon.js startHazard), with Math.random fixed
      const rnd = Math.random; let seed = 7; Math.random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      Bw.attack = 3;                                    // ATTACKS[3] is "rain"
      Bw.state = "idle"; Bw.t = 99;
      for (let i = 0; i < 400; i++) {
        d.setInvuln(9); d.place(hs, hl, f.terrainH(hs, hl) + 0.05);
        if (Bw.state === "rain" && Bw.t >= at - 1 / 60 - 1e-6) break;
        d.step(1);
      }
      d.setInvuln(0.001); d.step(1);
      Math.random = rnd;
      if (view === "side") {
        const mid = f.worldPos(A.s - 5, A.l + 1.5, f.terrainH(A.s, A.l) + 5);
        const eye = f.worldPos(A.s - 5, A.l + 20, f.terrainH(A.s, A.l) + 4);
        d.camera.position.copy(eye); d.camera.up.copy(f.dirAt(A.s, A.l)); d.camera.lookAt(mid);
      }
      renderer.render(scene, camera);
      return { t: +Bw.t.toFixed(2), state: Bw.state, calls: renderer.info.render.calls, tris: renderer.info.render.triangles, pieces: GameFx.stats().fireballs };
    }, [view, at]);
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    const file = await h.shot("fireball-" + label + "-" + view + "-" + moment);
    stats[view + "-" + moment] = r;
    sheet.push(await sharp(file).resize(640, 360).toBuffer());
  }
  await sharp({ create: { width: 640 * 2, height: 360 * 2, channels: 3, background: "#000" } })
    .composite(sheet.map((b, i) => ({ input: b, left: (i % 2) * 640, top: Math.floor(i / 2) * 360 })))
    .png().toFile(path.join(H.OUT, "fireball-" + label + ".png"));
  for (const k in stats) console.log(k, JSON.stringify(stats[k]));
  console.log("-> tools/out/fireball-" + label + ".png", "errors", h.errors); await h.close();
})();
