"use strict";
// A video of the end of the Furnace Moon (issue #149): from the winning dash to the road home.
// The game is stepped 2 frames per video frame (30 fps); each talk line stays on screen ~2.5 s.
//   node tools/caged-video.js   -> docs/video/bowser-caged.mp4
const H = require("./harness");
const fs = require("fs"), path = require("path");
const { execFileSync } = require("child_process");
const DIR = path.join(__dirname, "out", "caged-video");
(async () => {
  fs.rmSync(DIR, { recursive: true, force: true }); fs.mkdirSync(DIR, { recursive: true });
  const h = await H.open({ autoTalk: false, viewport: { width: 960, height: 540 } });
  const { page } = h; let n = 0;
  const ev = (fn, a) => page.evaluate(fn, a);
  const frame = async () => { await page.screenshot({ path: path.join(DIR, String(n++).padStart(5, "0") + ".jpg"), type: "jpeg", quality: 82 }); };
  try {
    await page.waitForFunction(() => window.__dbg && window.__dbg.FurnaceMoon, null, { timeout: 60000 });
    await ev(() => { goToStar(3); window.__dbg.step(30); });
    await page.waitForFunction(() => { const b = window.__dbg.FurnaceMoon.debug.models().bowser; return b.model && b.model.ready; }, null, { timeout: 60000 });
    await ev(() => {
      const d = window.__dbg, f = d.FurnaceMoon.debug, m = f.models();
      d.step(345); f.skipToJrFight(); f.state.jr.phase = "gone"; m.jr.visible = false; m.bowser.visible = true;
      f.state.caged = true; f.state.final = true; f.state.shieldT = 15;
      f.state.bowser.s = f.layout.arena.s; f.setBowser("recover");
      d.place(f.state.bowser.s - 2, 0, 1); d.P.dashT = .3; d.step(1);
    });
    let lineT = 0, rescued = false;
    for (let i = 0; i < 60 * 30 * 2; i++) {
      const st = await ev(() => { window.__dbg.step(2); const f = window.__dbg.FurnaceMoon.debug;
        return { talk: Drama.talking, id: Drama.id, state: window.__dbg.state, hanging: f.hanging, saved: f.saved, locked: Drama.locked }; });
      await frame();
      if (st.state !== "PLAYING") break;
      if (st.talk) { lineT++; if (lineT > 75) { await ev(() => { Dialogue.finish(); Drama.advance(); }); lineT = 0; } } else lineT = 0;
      if (st.hanging && !st.saved && !st.locked && !rescued) {
        rescued = true;
        await ev(() => { const d = window.__dbg, f = d.FurnaceMoon.debug, E = f.layout.edge;
          d.place(E.s - 2, 0, f.terrainH(E.s - 2, 0) + 0.05); d.step(3);
          d.P.face.copy(f.worldPos(E.s, 0, 0).sub(d.P.pos)).normalize(); d.camDir.copy(d.P.face); d.punch(); });
      }
    }
  } finally { await h.close(); }
  const out = path.join(__dirname, "..", "docs", "video", "bowser-caged.mp4");
  fs.mkdirSync(path.dirname(out), { recursive: true });
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", "30", "-i", path.join(DIR, "%05d.jpg"), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "26", "-movflags", "+faststart", out]);
  console.log(n, "frames ->", out);
})().catch(e => { console.error(e); process.exit(1); });
