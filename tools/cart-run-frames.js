"use strict";
// Frames of the cart's run on star 2 (issue #155): Luigi pulling the switch (the tongue and the
// arrow), the boulder on the big ape's legs, the camera riding behind the cart, the cut to the
// chamber, the crash and the ape pulling his legs free, each through the camera the player sees
// (the scene's shot, else the level's), with draw calls and triangles.
//   node tools/cart-run-frames.js [label] [--query "?models=code"]
//     -> tools/out/cartrun-<label>-*.png, docs/frames/cart-run/<label>.jpg and the counts as JSON
// Headless SwiftShader: compare counts and look only.
const path = require("path");
const fs = require("fs");
const H = require("./harness");

const args = process.argv.slice(2);
const qi = args.indexOf("--query");
const QUERY = qi >= 0 ? args.splice(qi, 2)[1] : "";
const LABEL = args[0] || "now";
// [what, until]: "pull" waits for the switch's clock, "pin" looks before the cart, "cart" waits for
// the cart to pass an s, "rescue" for the rescue clock
const MOMENTS = [["pull", 0.5], ["pull", 1.05], ["pull", 1.4], ["pull", 1.9], ["pin", 0], ["cart", 108.5], ["cart", 113],
  ["cart", 118], ["cart", 124.4], ["rescue", 0.12], ["rescue", 0.6], ["rescue", 1.2]];

(async () => {
  let sharp = null;
  try { sharp = require("sharp"); } catch (e) { /* contact sheet needs sharp */ }
  const h = await H.open({ query: QUERY });
  const counts = {}, files = [];
  try {
    await h.page.evaluate(() => {
      const d = window.__dbg, bm = d.BasaltMines.debug;
      window.__dbg.autoTalk = true;
      d.goTo(1); d.step(20);
      bm.heard = true;
      d.BasaltMines.reset();
      bm.luigiReady && bm.luigiReady();
      d.P.hasPower = true;
      const L = bm.layout;
      d.place(L.luigi.s - 0.8, L.luigi.l + 0.6, 9.05); d.step(1);   // he throws the switch: straight
    });
    for (const [what, until] of MOMENTS) {
      const res = await h.page.evaluate(([what, until]) => {
        const d = window.__dbg, bm = d.BasaltMines.debug, L = bm.layout, S = bm.state;
        if (what === "pull") for (let i = 0; i < 600 && S.pullT < until; i++) d.step(1);
        if (what === "pin") {
          for (let i = 0; i < 600 && Drama.locked; i++) d.step(1);
          d.place(109.9, 0, 9.05, true); d.step(10);
        }
        if (what === "cart") {
          if (bm.cart.state === "parked") { d.powerPunch(); d.step(2); }
          for (let i = 0; i < 900 && bm.cart.s < until && !bm.rescued; i++) d.step(1);
        }
        if (what === "rescue") for (let i = 0; i < 900 && S.rescueT < until; i++) d.step(1);
        hint("", 1);
        const f = bm.floorH(L.dk.s);
        const shot = what === "pin" ? { pos: bm.worldPos(128.2, 6.4, f + 3.4), look: bm.worldPos(126.6, -1.6, f + 1.5), kind: "pin" }
          : Drama.shot || d.BasaltMines.cameraShot(d.P);
        if (shot) {
          d.camera.position.copy(shot.pos);
          d.camera.up.copy(shot.pos).sub(d.active.center).normalize();
          d.camera.lookAt(shot.look);
          d.camera.updateMatrixWorld(true);
        }
        updatePlanetDetail(); renderer.render(scene, camera);
        return { what, until, scene: Drama.id, shot: shot && shot.kind, cart: +bm.cart.s.toFixed(1), rescueT: +S.rescueT.toFixed(2),
          pullT: +S.pullT.toFixed(2), boulder: bm.boulder.state, calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
      }, [what, until]);
      const f = `cartrun-${LABEL}-${what}-${String(until).replace(".", "_")}`;
      await h.page.evaluate(() => new Promise(r => requestAnimationFrame(() => r())));
      files.push(await h.page.screenshot({ path: path.join(H.OUT, f + ".png") }).then(() => path.join(H.OUT, f + ".png")));
      counts[`${what}-${until}`] = res;
    }
    if (h.errors.length) console.log("page errors:", h.errors);
    console.log(JSON.stringify(counts, null, 1));
    if (sharp) {
      const W = 640, Hh = 360, cols = 2, rows = Math.ceil(files.length / cols);
      const tiles = await Promise.all(files.map(async (f, i) => ({
        input: await sharp(f).resize(W, Hh).toBuffer(), left: (i % cols) * W, top: Math.floor(i / cols) * Hh
      })));
      const dir = path.join(H.ROOT, "docs", "frames", "cart-run");
      fs.mkdirSync(dir, { recursive: true });
      await sharp({ create: { width: W * cols, height: Hh * rows, channels: 3, background: "#000" } })
        .composite(tiles).jpeg({ quality: 72 }).toFile(path.join(dir, LABEL + ".jpg"));
      console.log("sheet:", path.join("docs", "frames", "cart-run", LABEL + ".jpg"));
    }
  } finally { await h.close(); }
})();
