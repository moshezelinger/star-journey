"use strict";
// Frames of the 720 kick that ends the fight on star 4 (js/furnace-moon.js, KICK).
// Sets up the last round, dashes into Bowser while he pants, and takes a frame at each moment
// of the sequence (real seconds since the dash). Writes tools/out/kick720-*.png and a contact
// sheet docs/frames/kick720-sheet.jpg. Prints draw calls and triangles at each frame.
//   node tools/kick720-frames.js [--sheet]
const H = require("./harness");
const path = require("path");
const sharp = require("sharp");

const TIMES = [0.3, 0.8, 1.15, 1.35, 1.55, 1.75, 2.3, 3.0, 3.5, 3.62, 3.9, 4.3, 5.3, 5.6, 6.2];

(async () => {
  const h = await H.open({ query: "?q=high", viewport: { width: 960, height: 540 }, play: false });
  const files = [];
  try {
    await h.page.evaluate(() => {
      startGame(false); window.__dbg.pause = true;
      const d = window.__dbg, f = d.FurnaceMoon.debug, models = f.models();
      goToStar(3);
      d.step(375);
      f.skipToJrFight();
      f.state.jr.phase = "gone";
      models.jr.visible = false;
      models.bowser.visible = true;
      f.state.caged = true; f.state.final = true; f.state.shieldT = 15;
      f.state.bowser.s = f.layout.arena.s;
      f.setBowser("recover");
      d.place(f.state.bowser.s - 2.6, 0, 1.2);
      d.P.dashT = .3;
      d.step(1);
      window.__kt = 0;
    });
    for (const t of TIMES) {
      const r = await h.page.evaluate(target => {
        const dt = 1 / 60;
        while (window.__kt < target - 1e-6) {
          updatePlayFrame(dt, dt * Drama.timeScale());
          Particles.update(dt * Drama.timeScale()); Dust.update(dt * Drama.timeScale()); GameFx.update(dt * Drama.timeScale());
          window.__kt += dt;
        }
        renderer.render(scene, camera);
        const { calls, triangles } = renderer.info.render;
        return { scene: Drama.id, scale: +Drama.timeScale().toFixed(2), calls, triangles, cine: !!window.__dbg.P.cine };
      }, t);
      const name = "kick720-" + t.toFixed(2).replace(".", "_");
      files.push(await h.shot(name));
      console.log(t.toFixed(2) + "s", JSON.stringify(r));
    }
    if (process.argv.includes("--sheet")) {
      const W = 480, Hh = 270, cols = 4, rows = Math.ceil(files.length / cols);
      const tiles = await Promise.all(files.map(f => sharp(f).resize(W, Hh).toBuffer()));
      const out = path.join(__dirname, "..", "docs", "frames", "kick720-sheet.jpg");
      await sharp({ create: { width: W * cols, height: Hh * rows, channels: 3, background: "#000" } })
        .composite(tiles.map((input, i) => ({ input, left: (i % cols) * W, top: Math.floor(i / cols) * Hh })))
        .jpeg({ quality: 82 }).toFile(out);
      console.log("sheet", out);
    }
    if (h.errors.length) console.log("errors", h.errors);
  } finally { await h.close(); }
})();
