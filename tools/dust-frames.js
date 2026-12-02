"use strict";
// Dust under the hero's feet: a landing from a jump and a few running steps, in daylight and at dusk.
//   node tools/dust-frames.js [label]   -> tools/out/dust-<label>-*.png, docs/frames/dust-<label>.jpg
// The sheet is a close crop around the feet. It also prints draw calls and triangles at the moment the dust is thickest.
const path = require("path");
const H = require("./harness");

const label = process.argv[2] || "now";
const SHOTS = [
  { name: "land-noon", moment: "noon", drop: 5, after: 9 },
  { name: "land-later", moment: "noon", drop: 5, after: 30 },
  { name: "run-noon", moment: "noon", run: 75 },
  { name: "land-dusk", moment: "dusk", drop: 5, after: 9 }
];

(async () => {
  let sharp = null;
  try { sharp = require("sharp"); } catch (e) { /* contact sheet is optional */ }
  const h = await H.open({ viewport: { width: 960, height: 540 } });
  const files = [];
  for (const s of SHOTS) {
    const info = await h.page.evaluate(s => {
      const d = window.__dbg;
      d.WindGardens.reset();
      d.DayCycle.setMoment(s.moment);
      d.setCam(0.3, 6.5);
      d.place(6, 1.5, 0.3); d.step(40);
      if (s.drop) {
        d.place(6, 1.5, s.drop); d.step(1);
        let n = 0; while (!d.P.grounded && n++ < 200) d.step(1);
        d.step(s.after);
      } else {
        d.keys.KeyW = true; d.step(s.run); d.keys.KeyW = false;
      }
      d.DayCycle.apply(d.camera);
      renderer.render(scene, d.camera);
      return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
    }, s);
    await h.page.evaluate(() => { hint("", 1); });
    await h.page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    const f = await h.shot("dust-" + label + "-" + s.name);
    files.push(f);
    console.log(s.name.padEnd(12), "calls", info.calls, "tris", info.tris);
  }
  if (h.errors.length) console.log("page errors:", h.errors);
  await h.close();
  if (!sharp) return;
  // a close look at the feet: the hero stands in the middle of the lower half
  const w = 480, ht = 270;
  const tiles = await Promise.all(files.map(async (f, i) => ({ input: await sharp(f).extract({ left: 240, top: 170, width: 480, height: 270 }).toBuffer(), left: (i % 2) * w, top: (i >> 1) * ht })));
  const out = path.join(H.ROOT, "docs", "frames", "dust-" + label + ".jpg");
  await sharp({ create: { width: w * 2, height: ht * 2, channels: 3, background: "#000" } }).composite(tiles).jpeg({ quality: 84 }).toFile(out);
  console.log("wrote", path.relative(H.ROOT, out));
})();
