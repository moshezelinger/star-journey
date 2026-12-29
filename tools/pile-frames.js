"use strict";
// Frames of the big ape's release on star 2, round 3 (issue #155): buried in the pile with the
// giant boulder at its foot, the cart's hit and the rocks sliding off, the throws, the dig talk
// (the hero and the brother lift the rocks off his elbow), the frame going up under the sagging
// roof, and the talk after it. Each moment through the camera the player sees (the scene's shot,
// else the level's) and, with --side, also from a fixed view down the chamber; with draw calls
// and triangles.
//   node tools/pile-frames.js [label] [--side] [--query "?models=code"]
//     -> tools/out/pile-<label>-*.png, docs/frames/pile/<label>.jpg and the counts as JSON
// Headless SwiftShader: compare counts and look only.
const path = require("path");
const fs = require("fs");
const H = require("./harness");

const args = process.argv.slice(2);
const qi = args.indexOf("--query");
const QUERY = qi >= 0 ? args.splice(qi, 2)[1] : "";
const SIDE = args.includes("--side");
const LABEL = args.filter(a => !a.startsWith("--"))[0] || "now";

(async () => {
  let sharp = null;
  try { sharp = require("sharp"); } catch (e) { /* contact sheet needs sharp */ }
  const h = await H.open({ query: QUERY, autoTalk: false });
  const files = [], counts = {};
  const raf = () => h.page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  // shoot the moment: the player's camera (or a fixed one), render, count, save
  async function shoot(name, view) {
    const res = await h.page.evaluate((view) => {
      const d = window.__dbg, bm = d.BasaltMines.debug, L = bm.layout, S = bm.state, f = bm.floorH(L.dk.s);
      hint("", 1);
      let shot = Drama.shot || d.BasaltMines.cameraShot(d.P);
      if (view === "pin") shot = { pos: bm.worldPos(123.2, 2.6, f + 3.2), look: bm.worldPos(128.4, -2.6, f + 1.0) };
      if (view === "side") shot = { pos: bm.worldPos(131.0, 5.4, f + 3.4), look: bm.worldPos(127.8, -3.2, f + 1.2) };
      if (view === "front") shot = { pos: bm.worldPos(128.4, 6.2, f + 2.2), look: bm.worldPos(128.4, -2.0, f + 1.8) };
      if (shot) {
        d.camera.position.copy(shot.pos);
        d.camera.up.copy(shot.pos).sub(d.active.center).normalize();
        d.camera.lookAt(shot.look);
        d.camera.updateMatrixWorld(true);
      }
      updatePlanetDetail(); renderer.render(scene, camera);
      return { scene: Drama.id, t: +S.rescueT.toFixed(2), boulder: bm.boulder.state, calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
    }, view || null);
    await raf();
    const f = `pile-${LABEL}-${name}`;
    await h.page.screenshot({ path: path.join(H.OUT, f + ".png") });
    files.push(path.join(H.OUT, f + ".png"));
    counts[name] = res;
  }
  const until = (t) => h.page.evaluate((t) => { const d = window.__dbg, S = d.BasaltMines.debug.state; for (let i = 0; i < 60 * 20 && S.rescueT < t && !Drama.talking; i++) d.step(1); return S.rescueT; }, t);
  try {
    const T = await h.page.evaluate(() => {
      const d = window.__dbg, bm = d.BasaltMines.debug;
      d.goTo(1); d.step(20);
      bm.heard = true; d.BasaltMines.reset();
      bm.luigiReady && bm.luigiReady();
      d.P.hasPower = true;
      bm.state.switchStraight = true;
      d.place(126.0, 2.4, bm.floorH(126) + 0.05); d.step(30);
      return bm.times;
    });
    await shoot("0-pin", "pin");
    if (SIDE) await shoot("0-pin-side", "side");
    await h.page.evaluate(() => {
      const d = window.__dbg, bm = d.BasaltMines.debug;
      d.place(109.9, 0, 9.05, true); d.step(10); d.powerPunch(); d.step(24);
      d.place(104, 7, 9.05);
      for (let i = 0; i < 60 * 14 && !bm.rescued; i++) d.step(1);
      Drama.skip && Drama.skip();
    });
    for (const [n, t] of [["1-crash", 0.15], ["2-slide", 0.6], ["3-free", 1.2], ["4-reach", T.throw + 0.2], ["5-lift", T.throw + 0.4], ["6-throw", T.throw + 0.6]]) {
      await until(t); await shoot(n); if (SIDE) await shoot(n + "-side", "side");
    }
    // the dig talk: each line once said, and a moment later (the rock in the hands, then tossed)
    await until(T.dig + 1);
    for (let n = 0; n < 6; n++) {
      const on = await h.page.evaluate(() => { const d = window.__dbg; for (let i = 0; i < 120 && !Drama.talking; i++) d.step(1); if (!Drama.talking) return false; Dialogue.finish(); d.step(50); return true; });
      if (!on) break;
      await shoot("7-dig-" + n + "a");
      await h.page.evaluate(() => window.__dbg.step(40));
      await shoot("7-dig-" + n + "b");
      if (SIDE) await shoot("7-dig-" + n + "-side", "side");
      const more = await h.page.evaluate(() => { Story.voice.stop(); Drama.advance(); window.__dbg.step(2); return Drama.talking; });
      if (!more) break;
    }
    for (const [n, u] of [["8-stand", 0.6], ["9-a-carry", 3.2], ["10-a-swing", 3.9], ["11-a-tap", 4.4], ["12-b-carry", 5.1], ["13-b-swing", 5.6],
      ["14-cap-lift", 7.5], ["15-cap-on", 8.4], ["16-stake", T.stake - T.dig + 0.95]]) {
      await until(T.dig + u); await shoot(n); if (SIDE) await shoot(n + "-side", "front");
    }
    const on = await h.page.evaluate(() => { const d = window.__dbg; for (let i = 0; i < 200 && !Drama.talking; i++) d.step(1); if (!Drama.talking) return false; Dialogue.finish(); d.step(50); return true; });
    if (on) await shoot("17-freed");
    await h.page.evaluate(() => { const d = window.__dbg; for (let k = 0; k < 24 && Drama.talking; k++) { Story.voice.stop(); Drama.advance(); d.step(3); } });
    await until(T.talk + 1.2); await shoot("18-walk");
    await until(T.strike + 0.5); await shoot("19-strike");
    const info = await h.page.evaluate(() => { const bm = window.__dbg.BasaltMines.debug; return { pile: bm.pile, beams: bm.beams, boulder: bm.boulder }; });
    if (h.errors.length) console.log("page errors:", h.errors);
    console.log(JSON.stringify(counts));
    console.log(JSON.stringify(info));
    if (sharp && files.length) {
      const W = 480, Hh = 270, cols = 4, rows = Math.ceil(files.length / cols);
      const tiles = await Promise.all(files.map(async (f, i) => ({
        input: await sharp(f).resize(W, Hh).toBuffer(), left: (i % cols) * W, top: Math.floor(i / cols) * Hh
      })));
      const dir = path.join(H.ROOT, "docs", "frames", "pile");
      fs.mkdirSync(dir, { recursive: true });
      await sharp({ create: { width: W * cols, height: Hh * rows, channels: 3, background: "#000" } })
        .composite(tiles).jpeg({ quality: 70 }).toFile(path.join(dir, LABEL + ".jpg"));
      console.log("sheet:", path.join("docs", "frames", "pile", LABEL + ".jpg"));
    }
  } finally { await h.close(); }
})();
