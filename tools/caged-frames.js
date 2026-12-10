"use strict";
// Frames of the end of the Furnace Moon (issue #149): the fall in slow motion, Bowser coming up out
// of the lava and shrinking, his two small lines, his cage dropping on him and hanging over the
// chasm, the young villain at the edge and the talk. Prints draw calls and triangles at each frame.
// Writes tools/out/caged-*.png and a contact sheet docs/frames/bowser-caged-sheet.jpg.
//   node tools/caged-frames.js [--sheet]
const H = require("./harness");
const path = require("path");
const sharp = require("sharp");

(async () => {
  const h = await H.open({ autoTalk: false, query: "?q=high", viewport: { width: 960, height: 540 } });
  const { page } = h;
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const files = [], cost = [];
  const snap = async (name) => {
    const r = await ev(() => { renderer.render(scene, camera); const { calls, triangles } = renderer.info.render; return { id: Drama.id, calls, triangles, line: Dialogue.debug.line && Dialogue.debug.line.text }; });
    files.push(await h.shot("caged-" + name));
    cost.push(r);
    console.log(name.padEnd(16), JSON.stringify(r));
  };
  const until = (cond, max) => ev(([cond, max]) => { const d = window.__dbg, f = d.FurnaceMoon.debug; const ok = new Function("d", "f", "return " + cond); let i = 0; for (; i < max && !ok(d, f); i++) d.step(1); return i < max; }, [cond, max || 900]);
  const next = () => ev(() => { window.__dbg.step(200); Drama.advance(); window.__dbg.step(2); });
  try {
    await page.waitForFunction(() => window.__dbg && window.__dbg.FurnaceMoon, null, { timeout: 60000 });
    await ev(() => { window.goToStar(3); window.__dbg.step(30); });
    await page.waitForFunction(() => { const b = window.__dbg.FurnaceMoon.debug.models().bowser; return b.model && b.model.ready; }, null, { timeout: 60000 });
    await ev(() => {
      const d = window.__dbg, f = d.FurnaceMoon.debug, models = f.models();
      d.step(345);
      f.skipToJrFight(); f.state.jr.phase = "gone"; models.jr.visible = false; models.bowser.visible = true;
      f.state.caged = true; f.state.final = true; f.state.shieldT = 15;
      f.state.bowser.s = f.layout.arena.s; f.setBowser("recover");
      d.place(f.state.bowser.s - 2, 0, 1); d.P.dashT = .3; d.step(1);
    });
    const K = await ev(() => window.__dbg.FurnaceMoon.debug.kickTimes);
    await until(`f.state.kick && f.state.kick.real > ${K.impact + 1.2}`); await snap("1-flight");
    await until(`f.state.kick && f.state.kick.real > ${K.plunge + 0.15}`); await snap("2-splash");
    await until(`f.fate && f.fate.t > 1.6`); await snap("3-rise");
    await until(`f.fate && f.fate.t > 3.5`); await snap("4-shrink");
    await until(`Drama.id === "bowser-small"`); await ev(() => window.__dbg.step(200)); await snap("5-small");
    await next(); await ev(() => window.__dbg.step(200)); await snap("6-sneeze");
    await ev(() => Drama.advance());
    await until(`f.fate && f.fate.phase === "cage" && f.fate.t > 0.3`); await snap("7-cage-high");
    await until(`f.fate && f.fate.t > 1.25`); await snap("8-slam");
    await until(`f.fate && f.fate.t > 2.6`); await snap("9-hoist");
    await until(`f.fate && f.fate.phase === "hung"`); await until(`Drama.id === "at-the-edge"`); await ev(() => window.__dbg.step(120)); await snap("10-edge");
    await next(); await next();
    await ev(() => {
      const d = window.__dbg, f = d.FurnaceMoon.debug, E = f.layout.edge;
      for (let i = 0; i < 200 && Drama.locked; i++) d.step(1);
      d.place(E.s - 2, 0, f.terrainH(E.s - 2, 0) + 0.05); d.step(3);
      d.P.face.copy(f.worldPos(E.s, 0, 0).sub(d.P.pos)).normalize(); d.camDir.copy(d.P.face);
      d.punch(); d.step(2);
    });
    await until(`Drama.id === "thanks"`);
    for (let i = 0; i < 9; i++) { await ev(() => window.__dbg.step(120)); await snap("11-talk-" + i); await next(); }
    await until(`d.state !== "PLAYING"`, 600);
    if (process.argv.includes("--sheet")) {
      const W = 480, Hh = 270, cols = 4, rows = Math.ceil(files.length / cols);
      const tiles = await Promise.all(files.map(f => sharp(f).resize(W, Hh).toBuffer()));
      const out = path.join(__dirname, "..", "docs", "frames", "bowser-caged-sheet.jpg");
      await sharp({ create: { width: W * cols, height: Hh * rows, channels: 3, background: "#000" } })
        .composite(tiles.map((input, i) => ({ input, left: (i % cols) * W, top: Math.floor(i / cols) * Hh })))
        .jpeg({ quality: 80 }).toFile(out);
      console.log("sheet", out);
    }
    console.log("max", JSON.stringify({ calls: Math.max(...cost.map(c => c.calls)), triangles: Math.max(...cost.map(c => c.triangles)) }));
    if (h.errors.length) console.log("errors", h.errors);
  } finally { await h.close(); }
})().catch(e => { console.error(e); process.exit(1); });
