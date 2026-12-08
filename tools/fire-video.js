"use strict";
// A short video of Bowser's fire on the Furnace Moon (issue #94): the breath and the fire rain from behind
// the hero, then the breath again from the side.
//   node tools/fire-video.js [query]   -> docs/video/bowser-fire.mp4   (frames in tools/out/fire-video/)
// The game is stepped by hand, 1/30 s per frame, so the video plays at the game's own speed.
// The hero cannot be hurt (and does not blink) so the camera stays still.
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const H = require("./harness");
const query = process.argv[2] || "";
const DIR = path.join(H.OUT, "fire-video");
(async () => {
  fs.rmSync(DIR, { recursive: true, force: true }); fs.mkdirSync(DIR, { recursive: true });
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
    const A = f.layout.arena, Bw = f.state.bowser;
    window.__v = { hs: A.s - 10, hl: A.l + 3, side: false };
    Object.assign(Bw, { s: A.s, l: A.l });
    const a = f.worldPos(window.__v.hs, window.__v.hl, 0), t = f.worldPos(A.s, A.l, 0);
    d.camDir.copy(t.sub(a)).normalize(); d.P.face.copy(d.camDir); d.setCam(0.28, 10);
    window.__v.frame = (n) => {          // n game steps of 1/60 s, the hero held still and unharmed
      for (let i = 0; i < n; i++) {
        d.setInvuln(9); Bw.s = A.s; Bw.l = A.l;
        d.place(window.__v.hs, window.__v.hl, f.terrainH(window.__v.hs, window.__v.hl) + 0.05); d.step(1);
      }
      player.visible = true;
      if (window.__v.side) {
        const aim = window.__v.aim, m = 5.5;
        d.camera.position.copy(f.worldPos(A.s + Math.cos(aim) * m + Math.cos(aim + 1.57) * 13, A.l + Math.sin(aim) * m + Math.sin(aim + 1.57) * 13, f.terrainH(A.s, A.l) + 3.2));
        d.camera.up.copy(f.dirAt(A.s, A.l));
        d.camera.lookAt(f.worldPos(A.s + Math.cos(aim) * m, A.l + Math.sin(aim) * m, f.terrainH(A.s, A.l) + 1.8));
      }
    };
    // he waits, idle, while the camera settles
    for (let i = 0; i < 90; i++) { Bw.t = 0; window.__v.frame(1); }
  });
  let n = 0;
  const shoot = async (steps) => {
    await ev(s => window.__v.frame(s), steps);
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    await page.screenshot({ path: path.join(DIR, String(n++).padStart(4, "0") + ".png") });
  };
  const until = async (test, max) => { for (let i = 0; i < max && !(await ev(test)); i++) await shoot(2); };
  // 1. the breath, from behind the hero (the sweep is aimed away from him so he stays in view)
  await shoot(2); for (let i = 0; i < 10; i++) await ev(() => { window.__dbg.FurnaceMoon.debug.state.bowser.t = 0; }), await shoot(2);
  await ev(() => window.__dbg.FurnaceMoon.debug.setBowser("inhale"));
  await until(() => window.__dbg.FurnaceMoon.debug.bowser.state !== "inhale", 60);
  await until(() => { const B = window.__dbg.FurnaceMoon.debug.state.bowser; if (B.state === "breath") { const a = Math.atan2(window.__v.hl - B.l, window.__v.hs - B.s); B.fireFrom = a - 1.25; B.fireTo = a + 0.35; } return B.state !== "breath"; }, 90);
  for (let i = 0; i < 12; i++) { await ev(() => { window.__dbg.FurnaceMoon.debug.state.bowser.t = 0; }); await shoot(2); }
  // 2. the fire rain
  await ev(() => { const B = window.__dbg.FurnaceMoon.debug.state.bowser; B.state = "idle"; B.attack = 3; B.t = 99; });
  await until(() => window.__dbg.FurnaceMoon.debug.bowser.state === "rain", 30);
  await until(() => window.__dbg.FurnaceMoon.debug.bowser.state !== "rain", 120);
  for (let i = 0; i < 12; i++) { await ev(() => { window.__dbg.FurnaceMoon.debug.state.bowser.t = 0; }); await shoot(2); }
  // 3. the breath from the side
  await ev(() => { const f = window.__dbg.FurnaceMoon.debug, B = f.state.bowser; window.__v.side = true; window.__v.aim = Math.atan2(window.__v.hl - B.l, window.__v.hs - B.s) - 0.42; f.setBowser("inhale"); });
  await until(() => window.__dbg.FurnaceMoon.debug.bowser.state !== "inhale", 60);
  await until(() => { const B = window.__dbg.FurnaceMoon.debug.state.bowser; if (B.state === "breath") { const a = window.__v.aim; B.fireFrom = a - 0.3; B.fireTo = a + 0.3; } return B.state !== "breath"; }, 90);
  for (let i = 0; i < 15; i++) { await ev(() => { window.__dbg.FurnaceMoon.debug.state.bowser.t = 0; }); await shoot(2); }
  console.log("frames", n, "errors", h.errors);
  await h.close();
  const out = path.join(__dirname, "..", "docs", "video", "bowser-fire.mp4");
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", "30", "-i", path.join(DIR, "%04d.png"),
    "-vf", "scale=960:-2", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "24", "-movflags", "+faststart", out]);
  console.log("->", path.relative(path.join(__dirname, ".."), out), (fs.statSync(out).size / 1024).toFixed(0) + " KB");
})();
