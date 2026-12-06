"use strict";
// Frames of Bowser's fire breath on the Furnace Moon (star 4), for a look check, with draw calls and triangles:
//   node tools/flame-frames.js [label] [query]   -> tools/out/flame-<label>-<view>-<moment>.png and tools/out/flame-<label>.png (one sheet)
//   node tools/flame-frames.js before "?fx=-flame"    the old look (glowing balls), for comparison
// Two views: "play" (behind the hero, the game's own camera) and "side" (across the stream).
// Three moments of the breath: the fire leaving his mouth, at full length, and dying out.
// The sweep is fixed (fireFrom = fireTo) so every run shows the same frame.
const path = require("path");
const sharp = require("sharp");
const H = require("./harness");
const label = process.argv[2] || "after", query = process.argv[3] || "";
// a negative moment is that many seconds before the fire comes out (he breathes in for 1 s)
const MOMENTS = [["inhale", -0.15], ["leave", 0.12], ["full", 0.6], ["dying", 1.3]];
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
      const hs = A.s - 9, hl = A.l + 4;
      Object.assign(Bw, { s: A.s, l: A.l, ds: 1, dl: 0, left: 99 }); f.setBowser("idle");
      if (view === "play") { const a = f.worldPos(hs, hl, 0), t = f.worldPos(A.s, A.l, 0); d.camDir.copy(t.sub(a)).normalize(); d.P.face.copy(d.camDir); d.setCam(0.22, 7); }
      // the last fire dies out and the game camera settles; he stays idle (no new attack)
      for (let i = 0; i < 120; i++) { d.setInvuln(9); Bw.t = 0; d.place(hs, hl, f.terrainH(hs, hl) + 0.05); d.step(1); }
      f.setBowser("inhale"); Bw.t = at < 0 ? 0.5 : 0.999;
      // the stream points past the hero's left shoulder, across the camera's view
      const aim = Math.atan2(hl - A.l, hs - A.s) - 0.42;
      for (let i = 0; i < 400; i++) {
        d.setInvuln(9); d.place(hs, hl, f.terrainH(hs, hl) + 0.05);
        if (at < 0 && Bw.state === "inhale" && Bw.t >= 1 + at - 1 / 60 - 1e-6) break;
        if (Bw.state === "breath") { Bw.fireFrom = Bw.fireTo = aim; if (Bw.t >= at - 1 / 60 - 1e-6) break; }
        d.step(1);
      }
      d.setInvuln(0.001); d.step(1);          // the hero stops blinking (he is out of the stream's path)
      if (view === "side") {
        // across the stream: 13 units to its side, a little above the ground, looking at its middle
        const mid = f.worldPos(A.s + Math.cos(aim) * 5.5, A.l + Math.sin(aim) * 5.5, f.terrainH(A.s, A.l) + 1.6);
        const eye = f.worldPos(A.s + Math.cos(aim) * 5.5 + Math.cos(aim + Math.PI / 2) * 13, A.l + Math.sin(aim) * 5.5 + Math.sin(aim + Math.PI / 2) * 13, f.terrainH(A.s, A.l) + 3.2);
        d.camera.position.copy(eye);
        d.camera.up.copy(f.dirAt(A.s, A.l));
        d.camera.lookAt(mid);
      }
      renderer.render(scene, camera);
      return { t: +Bw.t.toFixed(2), state: Bw.state, calls: renderer.info.render.calls, tris: renderer.info.render.triangles,
        flame: typeof GameFx !== "undefined" ? GameFx.stats().flame : null };
    }, [view, at]);
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    const name = "flame-" + label + "-" + view + "-" + moment;
    const file = await h.shot(name);
    stats[view + "-" + moment] = r;
    sheet.push(await sharp(file).resize(640, 360).toBuffer());
  }
  await sharp({ create: { width: 640 * MOMENTS.length, height: 360 * 2, channels: 3, background: "#000" } })
    .composite(sheet.map((b, i) => ({ input: b, left: (i % MOMENTS.length) * 640, top: Math.floor(i / MOMENTS.length) * 360 })))
    .png().toFile(path.join(H.OUT, "flame-" + label + ".png"));
  console.log(JSON.stringify(stats, null, 1));
  console.log("-> tools/out/flame-" + label + ".png", "errors", h.errors); await h.close();
})();
