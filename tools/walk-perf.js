"use strict";
// Draw calls and triangles on each star after the hero walks for two seconds (issue #34:
// footprints and sound must not cost frames). Budget: 350 calls, 350k triangles.
//   node tools/walk-perf.js
// Headless SwiftShader: compare the counts before and after a change, not the frame times.
const H = require("./harness");
const SPOTS = [[0, "wind", 2, 0], [1, "mines", 60, 0], [2, "swamp", 4, 0], [3, "furnace", 46, 0]];
(async () => {
  const h = await H.open();
  const out = await h.page.evaluate((spots) => {
    const d = window.__dbg, res = {};
    for (const [i, name, s, l] of spots) {
      window.goToStar(i); d.step(200);
      const L = [d.WindGardens, d.BasaltMines, d.InkSwamp, d.FurnaceMoon][i];
      d.place(s, l, 0.4); d.step(40);
      d.keys.KeyW = true; d.step(120); d.keys.KeyW = false; d.step(2);
      updatePlanetDetail(); renderer.render(scene, camera);
      res[name] = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
    }
    return res;
  }, SPOTS);
  for (const k in out) console.log(k.padEnd(10), String(out[k].calls).padStart(5), "calls", (out[k].tris / 1000).toFixed(1).padStart(7) + "k tris");
  await h.close();
})();
