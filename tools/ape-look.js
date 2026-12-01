"use strict";
// Frames of the big ape's installed model in each scene: star 2 holding the beam, being
// rescued, walking out; star 4 in the cage; and cheering. Front and side views.
//   node tools/ape-look.js [label]   -> tools/out/ape-<label>-*.png, docs/frames/ape-<label>.jpg
const path = require("path");
const H = require("./harness");
const label = process.argv[2] || "now";
const query = process.argv.includes("code") ? "?models=code" : "";

const SHOTS = [
  { name: "holding", star: 1, lv: "BasaltMines", at: [125, 0, 9.3], run: "" },
  { name: "rescue", star: 1, lv: "BasaltMines", at: [125, 0, 9.3], run: "rescue" },
  { name: "walk", star: 1, lv: "BasaltMines", at: [125, 0, 9.3], run: "walk" },
  { name: "cage", star: 3, lv: "FurnaceMoon", at: [93, 4, 0.3], run: "" },
  { name: "cheer", star: 3, lv: "FurnaceMoon", at: [93, 4, 0.3], run: "cheer" }
];

(async () => {
  let sharp = null; try { sharp = require("sharp"); } catch (e) { /* optional */ }
  const h = await H.open({ query, viewport: { width: 480, height: 480 } });
  const files = [];
  for (const sh of SHOTS) for (const view of ["front", "side"]) {
    const r = await h.page.evaluate(([sh, view]) => {
      const d = window.__dbg, L = d[sh.lv];
      d.goTo(sh.star); L.reset();
      d.place(sh.at[0], sh.at[1], sh.at[2]); d.step(60);
      const S = L.debug.state;
      if (sh.run === "rescue") { S.rescued = true; S.rescueT = 0; d.step(Math.round(60 * 2.9)); }
      if (sh.run === "walk") { S.rescued = true; S.rescueT = 0; d.step(60 * 6); }
      if (sh.run === "cheer") { Characters.cheer(); d.step(40); }
      updateAvatar();
      const obj = L.debug.models().dk;
      if (!obj) return { missing: true };
      const V = THREE.Vector3;
      obj.updateMatrixWorld(true);
      const wp = obj.getWorldPosition(new V());
      const up = wp.clone().sub(d.active.center).normalize();
      const q = obj.getWorldQuaternion(new THREE.Quaternion());
      const front = new V(0, 0, 1).applyQuaternion(q); front.addScaledVector(up, -front.dot(up)).normalize();
      const side = new V().crossVectors(up, front).normalize();
      const dir = view === "front" ? front.clone().addScaledVector(side, 0.25).normalize() : side;
      camera.up.copy(up);
      camera.position.copy(wp).addScaledVector(dir, 7).addScaledVector(up, 2.2);
      camera.lookAt(wp.clone().addScaledVector(up, 1.7));
      player.visible = false;
      if (typeof hint === "function") hint("", 1);
      return { ok: true };
    }, [sh, view]);
    if (r.missing) { console.log(sh.name, "missing"); continue; }
    await h.page.evaluate(() => new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res))));
    files.push(await h.shot("ape-" + label + "-" + sh.name + "-" + view));
    await h.page.evaluate(() => { player.visible = true; });
  }
  if (h.errors.length) console.log("page errors:", h.errors);
  await h.close();
  if (!sharp) return;
  const w = 300, cols = 5, rows = Math.ceil(files.length / cols);
  const tiles = await Promise.all(files.map(async (f, i) => ({ input: await sharp(f).resize(w, w).toBuffer(), left: (i % cols) * w, top: (i / cols | 0) * w })));
  const out = path.join(H.ROOT, "docs", "frames", "ape-" + label + ".jpg");
  await sharp({ create: { width: w * cols, height: w * rows, channels: 3, background: "#000" } }).composite(tiles).jpeg({ quality: 84 }).toFile(out);
  console.log("wrote", path.relative(H.ROOT, out));
})();
