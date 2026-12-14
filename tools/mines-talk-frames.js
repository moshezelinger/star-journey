"use strict";
// Frames of the talks on star 2 (issue #155): every line of the landing, the spur wall, the
// junction, the lever (and the arrow turning when he throws it), the dig at his elbow and the talk after the release, as the player sees it (the scene's own camera,
// the bubble typed out).
//   node tools/mines-talk-frames.js [label] [--query "?models=code"]
//     -> tools/out/mtalk-<label>-<scene>-<line>.png and docs/frames/mines-talk/<label>.jpg
const path = require("path");
const fs = require("fs");
const H = require("./harness");

const args = process.argv.slice(2);
const qi = args.indexOf("--query");
const QUERY = qi >= 0 ? args.splice(qi, 2)[1] : "";
const LABEL = args[0] || "now";

(async () => {
  let sharp = null;
  try { sharp = require("sharp"); } catch (e) { /* contact sheet needs sharp */ }
  const h = await H.open({ query: QUERY, autoTalk: false });
  const files = [];
  const frame = () => h.page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  // run until a talk starts, then shoot each line once typed, and go on with Next
  async function scene(name, setup) {
    await h.page.evaluate(setup);
    for (let n = 0; n < 14; n++) {
      const on = await h.page.evaluate(() => {
        const d = window.__dbg;
        for (let i = 0; i < 60 * 12 && !Drama.talking; i++) d.step(1);
        if (!Drama.talking) return false;
        d.step(45); Dialogue.finish(); d.step(2);   // the scene cuts to its own shot after its first moments
        return true;
      });
      if (!on) break;
      await frame();
      files.push(await h.shot(`mtalk-${LABEL}-${name}-${n}`));
      // the carries at the dig (lines 2 to 4): the lift, the side steps, the rock set down
      for (const [k, steps] of (name === "dig" && n >= 2 && n <= 4 ? [["b", 70], ["c", 70], ["d", 90]] : [])) {
        await h.page.evaluate(m => { for (let i = 0; i < m; i++) window.__dbg.step(1); }, steps);
        await frame();
        files.push(await h.shot(`mtalk-${LABEL}-${name}-${n}${k}`));
      }
      const more = await h.page.evaluate(() => { Story.voice.stop(); Drama.advance(); window.__dbg.step(2); return Drama.talking; });
      if (!more) break;
    }
  }
  try {
    await scene("landing", () => { const d = window.__dbg; d.goTo(1); d.step(20); d.BasaltMines.reset(); d.place(0, 0, 0.05); });
    await scene("wall", () => { const d = window.__dbg, bm = d.BasaltMines.debug; d.P.hasPower = true; d.place(bm.layout.spur.wallS - 7, 0, 0.05); });
    await scene("junction", () => { const d = window.__dbg, bm = d.BasaltMines.debug; bm.luigiReady(); d.place(103, 0, 9.05, true); });
    await scene("switch", () => { const d = window.__dbg, bm = d.BasaltMines.debug, L = bm.layout; d.place(L.luigi.s - 0.8, L.luigi.l + 0.6, 9.05); });
    // the throw after the talk at the lever: the arrow turns from the dead end to the straight line
    for (const t of [0.3, 0.9, 1.3, 2.2]) {
      await h.page.evaluate(t => { const d = window.__dbg, bm = d.BasaltMines.debug;
        for (let i = 0; i < 60 * 4 && bm.state.pullT < t; i++) d.step(1); hint("", 1); }, t);
      await frame();
      files.push(await h.shot(`mtalk-${LABEL}-throw-${t}`));
    }
    await scene("dig", () => {
      const d = window.__dbg, bm = d.BasaltMines.debug;
      for (let i = 0; i < 60 * 4 && Drama.locked; i++) d.step(1);       // the pull after the talk at the lever
      bm.state.switchStraight = true;
      d.place(109.9, 0, 9.05, true); d.step(10); d.powerPunch(); d.step(24);
      d.place(104, 7, 9.05);
      for (let i = 0; i < 60 * 14 && !bm.rescued; i++) d.step(1);
    });
    await scene("freed", () => { for (let i = 0; i < 60 * 40 && !Drama.talking; i++) window.__dbg.step(1); });
    if (h.errors.length) console.log("page errors:", h.errors);
    console.log(files.length, "frames");
    if (sharp && files.length) {
      const W = 480, Hh = 270, cols = 4, rows = Math.ceil(files.length / cols);
      const tiles = await Promise.all(files.map(async (f, i) => ({
        input: await sharp(f).resize(W, Hh).toBuffer(), left: (i % cols) * W, top: Math.floor(i / cols) * Hh
      })));
      const dir = path.join(H.ROOT, "docs", "frames", "mines-talk");
      fs.mkdirSync(dir, { recursive: true });
      await sharp({ create: { width: W * cols, height: Hh * rows, channels: 3, background: "#000" } })
        .composite(tiles).jpeg({ quality: 70 }).toFile(path.join(dir, LABEL + ".jpg"));
      console.log("sheet:", path.join("docs", "frames", "mines-talk", LABEL + ".jpg"));
    }
  } finally { await h.close(); }
})();
