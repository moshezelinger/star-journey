"use strict";
// The space backdrop (js/cosmos.js) in the places a player sees it: the opening screen, star 1 at night
// and in the morning, the night at the landing on stars 2 to 4, and each flight between the stars. Records
// draw calls and triangles for each frame, so a change can be compared with the numbers before it.
//   node tools/sky-frames.js [label]   -> tools/out/sky-<label>-*.png, docs/frames/sky-<label>.jpg
// Rendered headless with SwiftShader: colours and framing are right, speed is not that of a real GPU.
const path = require("path");
const H = require("./harness");

const label = process.argv[2] || "now";
const FLIGHTS = [[0, 0.3], [1, 0.25], [2, 0.35]];   // [from star, share of the flight]

(async () => {
  let sharp = null;
  try { sharp = require("sharp"); } catch (e) {}
  const h = await H.open({ play: false });
  const page = h.page, files = [], rows = [];
  const measure = () => page.evaluate(() => {
    renderer.render(scene, camera);
    return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
  });
  const settle = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  async function frame(name) {
    await settle();
    const m = await measure();
    files.push({ name, file: await h.shot("sky-" + label + "-" + name) });
    rows.push(Object.assign({ name }, m));
  }

  // 1. the opening screen
  await page.waitForTimeout(1500);
  await frame("menu");

  // 2. star 1 at night, looking up past the hero
  await page.click("#playBtn");
  await page.waitForFunction(() => window.__dbg && window.__dbg.state === "PLAYING", null, { timeout: 15000 });
  try { await page.waitForFunction(() => window.__dbg.ready, null, { timeout: 20000 }); } catch (e) {}
  await page.evaluate(() => { window.__dbg.pause = true; hint("", 1); });
  await page.evaluate(() => { const d = window.__dbg; d.place(0, 0, 0.3); d.step(40); d.setCam(0.12, 12); d.step(30); d.DayCycle.setMoment("night"); });
  await frame("star1-night");
  await page.evaluate(() => { window.__dbg.DayCycle.setMoment("morning"); window.__dbg.setCam(0.38, 9.15); window.__dbg.step(30); });
  await frame("star1-morning");

  // 3. night at the landing on stars 2 to 4, the camera tilted up a little to show the sky
  for (const i of [1, 2, 3]) {
    await page.evaluate(i => { const d = window.__dbg; d.goTo(i); d.step(40); d.setCam(0.18, 12); d.step(40); d.DayCycle.setMoment("night"); hint("", 1); }, i);
    await frame("star" + (i + 1) + "-night");
  }

  // 4. the middle of each flight
  for (const [from, k] of FLIGHTS) {
    await page.evaluate(([from, k]) => {
      const d = window.__dbg; d.goTo(from); d.step(5);
      startTransition(from + 1);
      const tr = transition; if (tr.ambush) tr.ambush = null;
      for (let t = 0; t < tr.dur * k; t += 1 / 30) updateTransition(1 / 30);
      hint("", 1);
    }, [from, k]);
    await frame("flight" + (from + 1) + "-" + (from + 2));
    await page.evaluate(from => { window.__dbg.goTo(from); }, from);
  }
  await page.evaluate(() => { window.__dbg.goTo(0); });

  console.log("frame".padEnd(18) + "calls".padStart(8) + "tris".padStart(10));
  for (const r of rows) console.log(r.name.padEnd(18) + String(r.calls).padStart(8) + ((r.tris / 1000).toFixed(1) + "k").padStart(10));
  if (h.errors.length) console.log("page errors:", h.errors);
  await h.close();
  if (!sharp) return;
  const w = 640, hh = 360, cols = 3, rowsN = Math.ceil(files.length / cols);
  const tiles = await Promise.all(files.map(async (f, i) => ({ input: await sharp(f.file).resize(w, hh).toBuffer(), left: (i % cols) * w, top: (i / cols | 0) * hh })));
  const out = path.join(H.ROOT, "docs", "frames", "sky-" + label + ".jpg");
  await sharp({ create: { width: w * cols, height: hh * rowsN, channels: 3, background: "#000" } }).composite(tiles).jpeg({ quality: 80 }).toFile(out);
  console.log("wrote", path.relative(H.ROOT, out));
})();
