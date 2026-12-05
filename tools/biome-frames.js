"use strict";
// Frames of the land around the route: deserts, mountains, plains, streams and lakes on the three
// green stars and the volcano on the Furnace Moon (docs/biomes.md). Ground views from the route
// (ahead, left, right, behind) with draw calls and triangles, and views of each whole star from
// space, lit from the camera's side.
//   node tools/biome-frames.js [label] [--query "?fx=-biomes"]
//     -> tools/out/biomes-<label>-*.png, docs/frames/biomes/<label>-ground-starN.jpg,
//        docs/frames/biomes/<label>-space.jpg and the counts as JSON on stdout
// Headless SwiftShader: compare the counts and the look, not the frame times.
const path = require("path");
const fs = require("fs");
const H = require("./harness");

const args = process.argv.slice(2);
const qi = args.indexOf("--query");
const QUERY = qi >= 0 ? args.splice(qi, 2)[1] : "";
const oi = args.indexOf("--only");                     // --only 2,4: just these stars (no contact sheets)
const ONLY = oi >= 0 ? args.splice(oi, 2)[1].split(",").map(Number) : null;
const LABEL = args[0] || "now";
const LV = ["WindGardens", "BasaltMines", "InkSwamp", "FurnaceMoon"];
// [s, l, look, fight]: look is fwd (+s), left (-l), right (+l) or back (-s)
const VIEWS = [
  [[0, 0, "fwd"], [0, 0, "left"], [0, 0, "right"], [0, 0, "back"], [36, 0, "left"], [36, 0, "right"], [88, 0, "right"], [128, -3, "left"],
    [20, 36, "right"], [-22, -40, "left"]],                      // off the route: the lake under the foothills, the oasis
  [[0, 0, "fwd"], [0, 0, "left"], [0, 0, "right"], [0, 0, "back"], [101, 0, "left"], [101, 0, "right"], [140, 0, "fwd"], [165, 0, "back"]],
  [[0, 0, "fwd"], [0, 0, "left"], [0, 0, "right"], [0, 0, "back"], [108, 0, "left"], [108, 0, "right"], [150, 0, "fwd"], [176, 0, "fwd"]],
  [[0, 0, "fwd"], [0, 0, "left"], [0, 0, "right"], [50, 0, "left"], [62, 0, "fwd"], [88, 0, "fwd", true], [103, 0, "left", true], [103, 0, "back", true]]
];
const SPACE = ["landing", "left", "right", "back"];

(async () => {
  let sharp = null;
  try { sharp = require("sharp"); } catch (e) { /* contact sheets need sharp */ }
  const h = await H.open({ query: QUERY });
  const counts = {}, files = {};
  try {
    for (let i = 0; i < 4; i++) {
      if (ONLY && !ONLY.includes(i + 1)) continue;
      for (const [s, l, look, fight] of VIEWS[i]) {
        const res = await h.page.evaluate(([i, s, l, look, fight, lvName]) => {
          const d = window.__dbg, L = d[lvName].debug;
          if (d.active !== d.planets[i] || fight || (lvName === "FurnaceMoon" && L.state.bowser.state !== "off")) { window.goToStar(i); d.step(120); }
          if (fight) { L.skipToBowser(); d.setInvuln(99); }
          const base = L.floorAt ? L.floorAt(s, l, 12) : (L.terrainH ? L.terrainH(s, l) : 0);
          d.place(s, l, Math.max(0, base || 0) + 0.2);
          // no story scene or cue card over the view: let each one start, then skip it
          for (let k = 0; k < 40 && (d.story.playing || Drama.locked); k++) { d.step(20); if (d.story.playing) d.skipStory(); Drama.dismiss(); }
          d.place(s, l, Math.max(0, base || 0) + 0.2);
          d.DayCycle.setMoment("noon");
          const p0 = L.worldPos(s, l, 0);
          const to = { fwd: [1, 0], back: [-1, 0], left: [0, -1], right: [0, 1] }[look];
          const dir = L.worldPos(s + to[0], l + to[1], 0).sub(p0).normalize();
          for (let k = 0; k < (fight ? 150 : 45); k++) { camDir.copy(dir); d.step(1); }
          camDir.copy(dir);
          hint("", 1);
          updatePlanetDetail(); renderer.render(scene, camera);
          return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
        }, [i, s, l, look, !!fight, LV[i]]);
        await h.page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
        const name = `biomes-${LABEL}-star${i + 1}-s${s}-${look}${fight ? "-fight" : ""}`;
        files[name] = await h.shot(name);
        counts[name.replace(`biomes-${LABEL}-`, "")] = res;
      }
    }
    // each whole star from 2.7 radii, lit from behind the camera, its detail shown
    for (let i = 0; i < 4; i++) {
      if (ONLY && !ONLY.includes(i + 1)) continue;
      for (const tag of SPACE) {
        const png = await h.page.evaluate(([i, tag, lvName]) => {
          const d = window.__dbg, p = d.planets[i], L = d[lvName].debug, R = p.radius;
          if (d.active !== p) { window.goToStar(i); d.step(120); }
          const at = (s, l) => L.worldPos(s, l, 0).sub(p.center).normalize();
          const up0 = at(0, 0), ahead = at(R * Math.PI / 2, 0), right = at(0, R * Math.PI / 2 * 0.999);
          const dir = { landing: up0.clone().multiplyScalar(0.8).addScaledVector(ahead, 0.6),
            left: right.clone().multiplyScalar(-0.85).addScaledVector(up0, 0.5),
            right: right.clone().multiplyScalar(0.85).addScaledVector(up0, 0.5),
            back: up0.clone().multiplyScalar(-0.8).addScaledVector(ahead, -0.6) }[tag].normalize();
          camera.position.copy(p.center).addScaledVector(dir, R * 2.7);
          camera.up.copy(ahead.clone().addScaledVector(dir, -ahead.dot(dir)).normalize());
          if (tag === "back") camera.up.negate();
          camera.lookAt(p.center);
          p.detail.visible = true;
          const sunAt = camera.position.clone().addScaledVector(camera.up, R * 1.5).add(camera.position.clone().sub(p.center).cross(camera.up).setLength(R));
          DayCycle.apply(camera, p.center.clone().addScaledVector(dir, R), p.center, 1, sunAt, false);
          renderer.render(scene, camera);
          return renderer.domElement.toDataURL("image/png");
        }, [i, tag, LV[i]]);
        const name = `biomes-${LABEL}-space-star${i + 1}-${tag}`;
        const f = path.join(H.OUT, name + ".png");
        fs.writeFileSync(f, Buffer.from(png.split(",")[1], "base64"));
        files[name] = f;
      }
    }
    if (h.errors.length) console.log("page errors:", h.errors);
  } finally { await h.close(); }
  console.log(JSON.stringify(counts, null, 1));
  if (!sharp) { console.log("install sharp in tools/ for the contact sheets"); return; }
  if (ONLY) return;
  const dir = path.join(H.ROOT, "docs", "frames", "biomes");
  fs.mkdirSync(dir, { recursive: true });
  const sheet = async (names, cols, w, hh, out) => {
    const rows = Math.ceil(names.length / cols);
    const tiles = await Promise.all(names.map(async (n, k) => ({ input: await sharp(files[n]).resize(w, hh, { fit: "cover" }).toBuffer(), left: (k % cols) * w, top: Math.floor(k / cols) * hh })));
    await sharp({ create: { width: w * cols, height: hh * rows, channels: 3, background: "#000" } }).composite(tiles).jpeg({ quality: 80 }).toFile(out);
    console.log("wrote", path.relative(H.ROOT, out));
  };
  for (let i = 0; i < 4; i++) {
    const names = Object.keys(files).filter(n => n.startsWith(`biomes-${LABEL}-star${i + 1}-`));
    await sheet(names, 4, 480, 270, path.join(dir, `${LABEL}-ground-star${i + 1}.jpg`));
  }
  await sheet(Object.keys(files).filter(n => n.includes("-space-")), 4, 360, 360, path.join(dir, `${LABEL}-space.jpg`));
})().catch(e => { console.error(e); process.exitCode = 1; });
