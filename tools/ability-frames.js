"use strict";
// Frames and cost of the ability coins on Wind Gardens (issue #114).
//   node tools/ability-frames.js <label>
// Each view puts the hero somewhere on star 1, the camera behind him looking at a point, renders
// at noon and records draw calls and triangles. Writes tools/out/ability-<label>-<view>.png,
// tools/out/ability-<label>.json, and with sharp a contact sheet docs/frames/ability/<label>.jpg.
// The views of the zones work before the change too (the points are fixed here), so the numbers
// compare like with like.
const fs = require("fs");
const path = require("path");
const H = require("./harness");

const label = process.argv[2] || "now";
// hero at (s, l), looking at (ts, tl); back: the camera's distance behind him; up: its height
const VIEWS = [
  { name: "landing-oasis", s: 0, l: 0, ts: -22, tl: -55, back: 6, up: 3 },
  { name: "landing-falls", s: 0, l: 0, ts: 20, tl: 55, back: 6, up: 3 },
  { name: "landing-hills", s: 0, l: 0, ts: -42, tl: 64, back: 6, up: 3 },
  { name: "oasis", s: -6, l: -30, ts: -22, tl: -55, back: 7, up: 3.5 },
  { name: "falls", s: 26, l: 30, ts: 22, tl: 62, back: 7, up: 3.5 },
  { name: "hills", s: -24, l: 36, ts: -42, tl: 64, back: 7, up: 3.5 },
  { name: "bridge", s: 68, l: 0, ts: 80, tl: 0, back: 6, up: 3 }
];

(async () => {
  let sharp = null;
  try { sharp = require("sharp"); } catch (e) { /* optional */ }
  const h = await H.open({ query: "?q=low", viewport: { width: 960, height: 540 } });
  const out = { label, views: [] };
  try {
    for (const v of VIEWS) {
      const r = await h.page.evaluate(v => {
        const d = window.__dbg, W = d.WindGardens.debug;
        d.WindGardens.reset();
        d.place(v.s, v.l, W.terrainH(v.s, v.l) + 0.3); d.step(30);
        d.DayCycle.setMoment("noon");
        hintOff();
        const at = W.worldPos(v.s, v.l, W.terrainH(v.s, v.l) + 1.2);
        const target = W.worldPos(v.ts, v.tl, W.terrainH(v.ts, v.tl) + 2);
        const up = at.clone().sub(d.active.center).normalize();
        const fwd = target.clone().sub(at); fwd.addScaledVector(up, -fwd.dot(up)).normalize();
        camera.position.copy(at).addScaledVector(fwd, -v.back).addScaledVector(up, v.up);
        camera.up.copy(up); camera.lookAt(target);
        camera.updateMatrixWorld(true);
        renderer.render(scene, camera);
        const info = renderer.info.render;
        return { calls: info.calls, triangles: info.triangles };
      }, v);
      const file = await h.shot("ability-" + label + "-" + v.name);
      out.views.push({ name: v.name, ...r, file });
      console.log(v.name.padEnd(14), "draw calls", r.calls, "triangles", r.triangles);
    }
    // --zones: each zone as the player finds it (its coins, the column of light) and once its big
    // coin shows; the hills opened by both combos
    if (process.argv.includes("--zones")) for (const zi of [0, 1, 2]) for (const stage of ["coins", "big"]) {
      const r = await h.page.evaluate(([zi, stage]) => {
        const d = window.__dbg, W = d.WindGardens.debug, z = W.layout.zones[zi];
        d.grant(false);
        if (zi === 2) { GameShared.gifts.ember = GameShared.gifts.cyclone = true; }
        d.WindGardens.reset();
        const st = W.zones[zi];
        if (stage === "big") { st.taken = st.taken.map(() => true); st.got = 5; st.big = "shown"; st.grow = 1; }
        const from = stage === "big" ? z.coins[2] : z.coins[0], to = stage === "big" ? z.big : z.coins[2];
        // stand a little short of the coin, on the side away from where he looks
        const ds = to[0] - from[0], dl = to[1] - from[1], n = Math.hypot(ds, dl);
        const hs = from[0] - ds / n * 3, hl = from[1] - dl / n * 3;
        d.place(hs, hl, W.terrainH(hs, hl) + 0.3); d.step(30);
        if (stage === "big") { st.taken = st.taken.map(() => true); st.got = 5; st.big = "shown"; st.grow = 1; }
        d.DayCycle.setMoment("noon"); hintOff();
        const at = W.worldPos(hs, hl, W.terrainH(hs, hl) + 1.2), target = W.worldPos(to[0], to[1], W.terrainH(to[0], to[1]) + 2.5);
        const up = at.clone().sub(d.active.center).normalize();
        const fwd = target.clone().sub(at); fwd.addScaledVector(up, -fwd.dot(up)).normalize();
        camera.position.copy(at).addScaledVector(fwd, -6.5).addScaledVector(up, 3);
        camera.up.copy(up); camera.lookAt(target); camera.updateMatrixWorld(true);
        renderer.render(scene, camera);
        return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
      }, [zi, stage]);
      const name = ["oasis", "falls", "hills"][zi] + "-" + stage;
      const file = await h.shot("ability-" + label + "-zone-" + name);
      out.views.push({ name: "zone-" + name, ...r, file });
      console.log(("zone " + name).padEnd(14), "draw calls", r.calls, "triangles", r.triangles);
    }
    if (h.errors.length) console.log("page errors:", h.errors);
  } finally {
    await h.close();
  }
  fs.writeFileSync(path.join(__dirname, "out", "ability-" + label + ".json"), JSON.stringify(out, null, 1));
  if (sharp) {
    const dir = path.join(__dirname, "..", "docs", "frames", "ability");
    fs.mkdirSync(dir, { recursive: true });
    const W = 480, Hh = 270, cols = 2, rows = Math.ceil(out.views.length / cols);
    const tiles = await Promise.all(out.views.map(async (v, i) => ({
      input: await sharp(v.file).resize(W, Hh).toBuffer(), left: (i % cols) * W, top: Math.floor(i / cols) * Hh
    })));
    await sharp({ create: { width: W * cols, height: Hh * rows, channels: 3, background: "#111" } })
      .composite(tiles).jpeg({ quality: 78 }).toFile(path.join(dir, label + ".jpg"));
    console.log("sheet:", path.join("docs/frames/ability", label + ".jpg"));
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
