"use strict";
// Frames of the hero's punch (issue #62): the pose at several moments of the blow, seen from the
// side and from the follow camera, plus the impact effect on the crate of star 1.
//   node tools/punch-frames.js [label]   -> tools/out/punch-<label>-*.png, docs/frames/punch-<label>.jpg
const path = require("path");
const H = require("./harness");
const label = process.argv[2] || "now";
const MOMENTS = [["rest", null], ["wind-up", 0.1], ["strike", 0.2], ["reach", 0.32], ["hold", 0.5], ["back", 0.8]];

(async () => {
  let sharp = null;
  try { sharp = require("sharp"); } catch (e) { /* optional */ }
  const h = await H.open({ query: "?fx=-drama", viewport: { width: 480, height: 480 } });
  const files = [];
  const view = (side) => h.page.evaluate((side) => {
    const d = window.__dbg, P = d.P, up = P.up, f = P.face.clone().normalize(), r = new THREE.Vector3().crossVectors(f, up).normalize();
    const at = P.pos.clone().addScaledVector(up, 1.0);
    const eye = side === "side" ? at.clone().addScaledVector(r, -2.6).addScaledVector(f, 0.5).addScaledVector(up, 0.2)
      : side === "front" ? at.clone().addScaledVector(f, 2.6).addScaledVector(r, -1.0).addScaledVector(up, 0.3)
      : at.clone().addScaledVector(f, -3.2).addScaledVector(r, 1.0).addScaledVector(up, 1.0);
    d.camera.position.copy(eye); d.camera.up.copy(up); d.camera.lookAt(at.addScaledVector(f, 0.4).addScaledVector(up, -0.3));
  }, side);
  await h.page.evaluate(() => { const d = window.__dbg; window.goToStar(0); d.step(60); d.place(4, 0, 0.3); d.step(60);
    for (const id of ["hud", "hint", "toast", "controlsHint"]) { const e = document.getElementById(id); if (e) e.style.visibility = "hidden"; } });
  for (const power of [false, true]) for (const side of ["side", "front", "back"]) for (const [name, k] of MOMENTS) {
    if (power && side !== "side") continue;
    await h.page.evaluate(([k, power]) => window.__dbg.posePunch(k, power), [k, power]);
    await view(side);
    await h.page.waitForTimeout(80);
    files.push(await h.shot(`punch-${label}-${power ? "power-" : ""}${side}-${name}`));
  }
  await h.close();
  // the impact on the crate of star 1, from the follow camera at the game's own proportions: a punch,
  // then a power punch (the crate comes back for it); and a swing at the air, seen from the side
  const IMPACT = [["hit", false, 8], ["hit-ring", false, 12], ["power", true, 8], ["power-ring", true, 13], ["miss-side", false, 7]];
  const g = await H.open({ query: "?fx=-drama", viewport: { width: 960, height: 540 } });
  await g.page.evaluate(() => { const d = window.__dbg; window.goToStar(0); d.step(60);
    for (const id of ["hud", "hint", "toast", "controlsHint"]) { const e = document.getElementById(id); if (e) e.style.visibility = "hidden"; } });
  const impactFiles = [];
  for (const [name, power, n] of IMPACT) {
    await g.page.evaluate(([name, power, n]) => {
      const d = window.__dbg; d.WindGardens.reset(); d.step(2);
      d.place(name === "miss-side" ? 4 : 19.2, 0, 0.3); d.step(40);
      d.P.hasPower = true;
      if (power) d.powerPunch(); else d.punch();
      d.step(n);
    }, [name, power, n]);
    if (name === "miss-side") await g.page.evaluate(() => { const d = window.__dbg, P = d.P, up = P.up, f = P.face.clone().normalize(), r = new THREE.Vector3().crossVectors(f, up).normalize();
      const at = P.pos.clone().addScaledVector(up, 0.8); d.camera.position.copy(at).addScaledVector(r, -3).addScaledVector(f, 0.6).addScaledVector(up, 0.3); d.camera.up.copy(up); d.camera.lookAt(at.addScaledVector(f, 0.4)); });
    await g.page.waitForTimeout(80);
    const f = await g.shot(`punch-${label}-impact-${name}`);
    impactFiles.push(f);
  }
  if (g.errors.length) console.log("errors:", g.errors.join("\n"));
  await g.close();
  files.push(...impactFiles);
  if (h.errors.length) console.log("errors:", h.errors.join("\n"));
  if (sharp) {
    const cols = MOMENTS.length, w = 240, rows = Math.ceil(files.length / cols);
    const tiles = await Promise.all(files.map(f => /impact/.test(f) ? sharp(f).extract({ left: 210, top: 0, width: 540, height: 540 }).resize(w, w).toBuffer() : sharp(f).resize(w, w).toBuffer()));
    const out = path.join(__dirname, "..", "docs", "frames", `punch-${label}.jpg`);
    await sharp({ create: { width: cols * w, height: rows * w, channels: 3, background: "#000" } })
      .composite(tiles.map((input, i) => ({ input, left: (i % cols) * w, top: Math.floor(i / cols) * w }))).jpeg({ quality: 82 }).toFile(out);
    console.log(out);
  }
})();
