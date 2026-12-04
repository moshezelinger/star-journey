"use strict";
// The fight's slow motion as the player sees it (issue #90): the goomba knockout on star 1,
// from the tap to the hand-back, in the real game view with the bands and the HUD.
//   node tools/slowmo-frames.js [label] [--post]   -> tools/out/slowmo/<label>-NN.png and a sheet
// --post: the full combo on the straw training post beside the crate instead of the goomba.
// Stepped at 1/60 s of real time; the slow motion scales the game's own time.
const H = require("./harness");
const fs = require("fs");
const path = require("path");
const post = process.argv.includes("--post");
const label = process.argv.slice(2).find(a => !a.startsWith("--")) || "current";
(async () => {
  const h = await H.open({ play: false, query: "?fx=-drama&q=medium", viewport: { width: 960, height: 540 } });
  const dir = path.join(H.OUT, "slowmo");
  fs.mkdirSync(dir, { recursive: true });
  try {
    const p = h.page;
    await p.evaluate(() => { window.goToStar(0); window.__dbg.pause = true; });
    await p.waitForFunction(() => window.__dbg.ready);
    await p.evaluate(post => {
      const d = window.__dbg, wg = d.WindGardens.debug;
      d.WindGardens.reset(); d.health = 3; hint("", 1);
      const gp = wg.enemies.goomba.pos.clone().add(d.active.center), cc = wg.coordsOf(gp);
      if (post) d.place(24.4, -5, 0.05); else d.place(cc.s - 2.2, cc.l, 0.3);
      d.step(40);
      if (post) wg.enemies.goomba.dead = true;      // keep the goomba out of the post's frames
      for (const id of ["hint", "toast", "controlsHint"]) { const el = document.getElementById(id); if (el) el.style.visibility = "hidden"; }
      window.slowKey = type => window.dispatchEvent(new KeyboardEvent(type, { code: "KeyJ", key: "j", bubbles: true }));
    }, post);
    // frame numbers (1/60 s each) to keep, and taps along the way: the combo goes on in the slow motion
    // (on the post every blow lands: the cross at 6, the hook at 24, the kick at 46)
    const keep = new Set(post ? [2, 7, 14, 22, 25, 30, 40, 47, 50, 60, 75, 90, 110, 140] : [0, 6, 8, 10, 14, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
    const taps = new Set(post ? [0, 12, 34] : [0, 24, 50]);
    const files = [];
    for (let i = 0; i <= Math.max(...keep); i++) {
      if (taps.has(i)) await p.evaluate(() => { window.slowKey("keydown"); window.__dbg.step(1); window.slowKey("keyup"); });
      else await p.evaluate(() => window.__dbg.step(1));
      if (!keep.has(i)) continue;
      const info = await p.evaluate(() => { const d = window.__dbg, s = d.SlowMo.debug; return `${(s.scale).toFixed(2)}x ${d.P.punchT > 0 ? d.P.punchStyle : ""}`; });
      await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      const f = path.join(dir, `${label}-${String(i).padStart(3, "0")}.png`);
      await p.screenshot({ path: f });
      files.push([f, `${(i / 60).toFixed(2)} s  ${info}`]);
    }
    let sharp = null; try { sharp = require("sharp"); } catch (e) {}
    if (sharp) {
      const W = 480, Hh = 270, cols = 4, rows = Math.ceil(files.length / cols);
      const tiles = await Promise.all(files.map(async ([f, txt], k) => ({
        input: await sharp(f).resize(W, Hh).composite([{ input: Buffer.from(`<svg width="${W}" height="20"><rect width="${W}" height="20" fill="black"/><text x="6" y="14" font-size="13" fill="white" font-family="sans-serif">${txt}</text></svg>`), top: 0, left: 0 }]).png().toBuffer(),
        left: (k % cols) * W, top: Math.floor(k / cols) * Hh })));
      const sheet = path.join(dir, label + "-sheet.jpg");
      await sharp({ create: { width: cols * W, height: rows * Hh, channels: 3, background: "#000" } }).composite(tiles).jpeg({ quality: 80 }).toFile(sheet);
      console.log("sheet:", sheet);
    }
    console.log("frames:", files.length, "browser errors:", h.errors);
    if (h.errors.length) process.exitCode = 1;
  } finally { await h.close(); }
})().catch(e => { console.error(e); process.exit(1); });
