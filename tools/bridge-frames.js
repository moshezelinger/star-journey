"use strict";
// Frames of the Wind Gardens bridge (issue #134): the three wind passages seen from where the
// player stands before each jump, by day and by night, with draw calls and triangles.
//   node tools/bridge-frames.js [label] [--query "?fx=-streaks"]
//     -> tools/out/bridge-<label>-*.png, docs/frames/bridge/<label>.jpg and the counts as JSON
// Each view is taken while the gust of the passage ahead blows (when the level has gusts), so the
// flags and streaks show what the player reads. Headless SwiftShader: compare counts and look only.
const path = require("path");
const fs = require("fs");
const H = require("./harness");

const args = process.argv.slice(2);
const qi = args.indexOf("--query");
const QUERY = qi >= 0 ? args.splice(qi, 2)[1] : "";
const LABEL = args[0] || "now";
// [name, s, l]: the hero stands a few units before a takeoff edge and looks along +s.
// Without the new layout (main), the same s values are used.
const VIEWS = [["entry", 73, 0], ["pass1", 74.5, 0], ["pass2", 85.5, 0], ["pass3", 100.5, 2], ["far", 118, 0]];
const MOMENTS = ["noon", "night"];

(async () => {
  let sharp = null;
  try { sharp = require("sharp"); } catch (e) { /* contact sheet needs sharp */ }
  const h = await H.open({ query: QUERY });
  const counts = {}, files = [];
  try {
    for (const m of MOMENTS) for (const [name, s0, l0] of VIEWS) {
      const res = await h.page.evaluate(([name, s0, l0, m]) => {
        const d = window.__dbg, W = d.WindGardens, L = W.debug;
        W.reset();
        const lay = L.layout;
        // with the passages: stand 3 units before the takeoff edge of passage i, on its plank
        let s = s0, l = l0, gi = -1;
        if (lay.gaps) {
          gi = { entry: -1, pass1: 0, pass2: 1, pass3: 2, far: -2 }[name];
          if (gi >= 0) { s = lay.gaps[gi].s0 - 3; l = lay.gaps[gi].l0; }
          if (gi === -2) { s = lay.planks[lay.planks.length - 1].s0 + 1.5; l = lay.planks[lay.planks.length - 1].l; }
          if (gi === -1) s = lay.planks[0].s0 - 2;
        }
        d.place(s, l, 0.8); d.step(30);
        d.DayCycle.setMoment(m);
        // let the gust of this passage blow (its helpful phase for passages 2 and 3), at most one cycle
        const blowing = () => { const p = L.gustPhase(gi); return p.sign > 0 && p.ph > 0.5 && p.ph < 0.9; };   // + 40 frames below: mid-gust
        if (gi >= 0 && L.gustPhase) for (let k = 0; k < 60 * 12 && !blowing(); k++) d.step(1);
        else d.step(30);
        const p0 = L.worldPos(s, l, 0), dir = L.worldPos(s + 1, l, 0).sub(p0).normalize();
        for (let k = 0; k < 40; k++) { camDir.copy(dir); d.step(1); }
        camDir.copy(dir);
        hint("", 1);
        updatePlanetDetail(); renderer.render(scene, camera);
        return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles, s: +s.toFixed(2), l, gust: L.gustPhase ? L.gustPhase(Math.max(0, gi)) : null };
      }, [name, s0, l0, m]);
      await h.page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      const f = `bridge-${LABEL}-${name}-${m}`;
      files.push(await h.shot(f));
      counts[`${name}-${m}`] = res;
    }
    if (h.errors.length) console.log("page errors:", h.errors);
    console.log(JSON.stringify(counts, null, 1));
    if (sharp) {
      const dir = path.join(H.ROOT, "docs", "frames", "bridge");
      fs.mkdirSync(dir, { recursive: true });
      const W = 640, Hh = 360, cols = VIEWS.length;
      const tiles = await Promise.all(files.map(f => sharp(f).resize(W, Hh).toBuffer()));
      const out = path.join(dir, LABEL + ".jpg");
      await sharp({ create: { width: W * cols, height: Hh * MOMENTS.length, channels: 3, background: "#000" } })
        .composite(tiles.map((input, k) => ({ input, left: (k % cols) * W, top: Math.floor(k / cols) * Hh })))
        .jpeg({ quality: 78 }).toFile(out);
      console.log("sheet:", out);
    }
  } finally { await h.close(); }
})();
