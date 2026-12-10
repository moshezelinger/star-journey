"use strict";
// Frames of the big ape's release on star 2 (issue #155): the cart arriving, the beam set under
// the roof, the ape letting go, the rubble and the talk after it, as the player sees them
// (the level's own rescue shot) and from a wide side view of the chamber, with draw calls and triangles.
//   node tools/rescue-frames.js [label] [--query "?models=code"]
//     -> tools/out/rescue-<label>-*.png, docs/frames/rescue/<label>.jpg and the counts as JSON
// Headless SwiftShader: compare counts and look only.
const path = require("path");
const fs = require("fs");
const H = require("./harness");

const args = process.argv.slice(2);
const qi = args.indexOf("--query");
const QUERY = qi >= 0 ? args.splice(qi, 2)[1] : "";
const LABEL = args[0] || "now";
// rescue seconds to look at (the level's rescue clock, S.rescueT)
const TIMES = (args[1] || "0.3,1.2,2.2,3.2,4.2,5.2,6.4,8.4,10.5").split(",").map(Number);

(async () => {
  let sharp = null;
  try { sharp = require("sharp"); } catch (e) { /* contact sheet needs sharp */ }
  const h = await H.open({ query: QUERY });
  const counts = {}, files = [];
  try {
    const info = await h.page.evaluate(() => {
      const d = window.__dbg, bm = d.BasaltMines.debug;
      window.__dbg.autoTalk = true;
      d.goTo(1); d.step(20);
      d.BasaltMines.reset();
      bm.luigiReady && bm.luigiReady();
      Object.assign(bm.state.talked || {}, { landing: true, wall: true, junction: true });   // only the release here
      d.P.hasPower = true;
      // free the cart with the switch set straight
      bm.state.switchStraight = true;
      d.place(109.9, 0, 9.05, true); d.step(10); d.powerPunch(); d.step(24);
      d.place(104, 7, 9.05); d.step(1);
      for (let i = 0; i < 60 * 14 && !bm.rescued; i++) d.step(1);
      const L = bm.layout;
      return { rescued: bm.rescued, floorDK: bm.floorH(L.dk.s), floorCart: bm.floorH(L.cartStop), roof: L.slab.bottom };
    });
    console.log(JSON.stringify(info));
    for (const t of TIMES) {
      for (const view of ["shot", "wide"]) {
        const res = await h.page.evaluate(([t, view]) => {
          const d = window.__dbg, bm = d.BasaltMines.debug, L = bm.layout;
          for (let i = 0; i < 60 * 30 && bm.state.rescueT < t; i++) d.step(1);
          hint("", 1);
          const f = bm.floorH(L.dk.s);
          const shot = d.BasaltMines.cameraShot(d.P);
          if (view === "wide" || !shot) {
            d.camera.position.copy(bm.worldPos(130.4, 3.8, f + 4.6));
            d.camera.up.copy(d.camera.position).sub(d.active.center).normalize();
            d.camera.lookAt(bm.worldPos(127.8, -1.6, f + 1.9));
          } else {
            d.camera.position.copy(shot.pos);
            d.camera.up.copy(shot.pos).sub(d.active.center).normalize();
            d.camera.lookAt(shot.look);
          }
          d.camera.updateMatrixWorld(true);
          updatePlanetDetail(); renderer.render(scene, camera);
          return { t: +bm.state.rescueT.toFixed(2), calls: renderer.info.render.calls, tris: renderer.info.render.triangles, shot: shot && shot.kind };
        }, [t, view]);
        const f = `rescue-${LABEL}-${String(t).replace(".", "_")}-${view}`;
        await h.page.evaluate(() => new Promise(r => requestAnimationFrame(() => r())));
        files.push(await h.page.screenshot({ path: path.join(H.OUT, f + ".png") }).then(() => path.join(H.OUT, f + ".png")));
        counts[`${t}-${view}`] = res;
      }
    }
    if (h.errors.length) console.log("page errors:", h.errors);
    console.log(JSON.stringify(counts, null, 1));
    if (sharp) {
      const W = 640, Hh = 360, cols = 2, rows = Math.ceil(files.length / cols);
      const tiles = await Promise.all(files.map(async (f, i) => ({
        input: await sharp(f).resize(W, Hh).toBuffer(), left: (i % cols) * W, top: Math.floor(i / cols) * Hh
      })));
      const dir = path.join(H.ROOT, "docs", "frames", "rescue");
      fs.mkdirSync(dir, { recursive: true });
      await sharp({ create: { width: W * cols, height: Hh * rows, channels: 3, background: "#000" } })
        .composite(tiles).jpeg({ quality: 72 }).toFile(path.join(dir, LABEL + ".jpg"));
      console.log("sheet:", path.join("docs", "frames", "rescue", LABEL + ".jpg"));
    }
  } finally { await h.close(); }
})();
