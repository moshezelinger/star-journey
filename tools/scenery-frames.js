"use strict";
// Frames of the scenery (issue #173): trees, buildings, ground, water and sky of the four stars and
// the Home Star, from fixed viewpoints on the route and off it, with draw calls and triangles.
//   node tools/scenery-frames.js [label] [--query "?fx=-flora"] [--only 1,3] [--moment noon|golden|night]
//     -> tools/out/scenery-<label>-*.png, docs/frames/scenery/<label>-starN.jpg (4 per row) and the
//        counts as JSON in tools/out/scenery-<label>.json
//   node tools/scenery-frames.js --compare before after     prints both counts side by side
// Headless SwiftShader: compare the look and the counts, not the frame times.
const path = require("path");
const fs = require("fs");
const H = require("./harness");

const args = process.argv.slice(2);
const flag = (name, d) => { const i = args.indexOf("--" + name); return i >= 0 ? args.splice(i, 2)[1] : d; };
if (args[0] === "--compare") {
  const read = l => JSON.parse(fs.readFileSync(path.join(H.OUT, "scenery-" + l + ".json"), "utf8"));
  const a = read(args[1]), b = read(args[2]);
  for (const k of Object.keys(b)) {
    const x = a[k], y = b[k];
    console.log(k.padEnd(26) + (x ? String(x.calls).padStart(6) : "     -") + " -> " + String(y.calls).padEnd(6) +
      (x ? x.tris.toLocaleString("en").padStart(9) : "        -") + " -> " + y.tris.toLocaleString("en"));
  }
  process.exit(0);
}
const QUERY = flag("query", ""), ONLY = flag("only", null), MOMENT = flag("moment", "noon");
const LABEL = args[0] || "now", only = ONLY && ONLY.split(",").map(Number);
const LV = ["WindGardens", "BasaltMines", "InkSwamp", "FurnaceMoon"];
// [name, s, l, look, pitch]: look is a heading in degrees from +s (forward), positive to the right
const VIEWS = [
  [["landing", 0, 0, 0], ["trees", 14, -16, -50], ["meadow-right", 34, 6, 70], ["bridge", 66, 0, 0], ["mill-front", 125.5, -9, 25], ["mill-side", 122, 26, -55, 0.2], ["behind", -8, 0, 180], ["desert", 5, -70, -90]],
  [["landing", 0, 0, 0], ["jungle", 12, 18, 60], ["spur", 26, 0, 0], ["valley", 43, 0, 0], ["mine-mouth", 53, 0, 0], ["tunnel", 70, 0, 0], ["junction", 101, 0, 0], ["exit", 152, 0, 0]],
  [["landing", 0, 0, 0], ["roots", 12, 0, 0], ["lake", 41, 0, 0], ["grove", 66, 0, 0], ["pond", 90, 0, 0], ["ferry", 121, 4, 0], ["arena", 147, 9, 10], ["side", 20, 20, 70]],
  [["landing", 0, 0, 0], ["left", 0, 0, -80], ["slope", 8, 8, -60], ["bridges", 14, 5, -15], ["shore", 47, 0, 0], ["fight-side", 88, 0, -70], ["citadel", 126, 3, -5], ["right", 50, 0, 80]]
];

// one star in its own browser page, so the four run side by side
async function shootStar(i, counts, files) {
  const h = await H.open({ query: QUERY, viewport: { width: 960, height: 540 } });   // the sheets are 640 wide
  try {
    for (const [name, s, l, deg, pitch] of VIEWS[i]) {
      const res = await h.page.evaluate(([i, s, l, deg, pitch, lvName, moment]) => {
        const d = window.__dbg, L = d[lvName].debug;
        if (d.active !== d.planets[i]) { window.goToStar(i); d.step(120); }
        const base = L.floorAt ? L.floorAt(s, l, 12) : (L.terrainH ? L.terrainH(s, l) : 0), y = Math.max(0, base || 0) + 0.2;
        d.setInvuln(99);
        d.place(s, l, y);
        for (let k = 0; k < 40 && (d.story.playing || Drama.locked); k++) { d.step(20); if (d.story.playing) d.skipStory(); Drama.dismiss(); }
        d.setCam(pitch || 0.3, 9.15);
        d.place(s, l, y);
        d.DayCycle.setMoment(moment === "golden" ? -80 : moment);
        const p0 = L.worldPos(s, l, 0), a = deg * Math.PI / 180;
        const dir = L.worldPos(s + Math.cos(a), l + Math.sin(a), 0).sub(p0).normalize();
        for (let k = 0; k < 45; k++) { camDir.copy(dir); d.step(1); }
        camDir.copy(dir);
        hint("", 1); toast("", 1);
        updatePlanetDetail(); renderer.render(scene, camera);
        return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
      }, [i, s, l, deg, pitch || 0, LV[i], MOMENT]);
      await h.page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      const key = `star${i + 1}-${name}`;
      files[key] = await h.shot(`scenery-${LABEL}-${key}`);
      counts[key] = res;
    }
    if (h.errors.length) console.log("page errors:", h.errors);
  } finally { await h.close(); }
}

(async () => {
  let sharp = null;
  try { sharp = require("sharp"); } catch (e) { /* contact sheets need sharp */ }
  const counts = {}, files = {}, stars = [0, 1, 2, 3].filter(i => !only || only.includes(i + 1));
  await Promise.all(stars.map(i => shootStar(i, counts, files)));
  // burnt: the share of the lower half of the picture where a channel reached its maximum
  if (sharp) for (const k of Object.keys(files)) {
    const { data, info } = await sharp(files[k]).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    let burnt = 0, n = 0;
    for (let p = Math.floor(info.height / 2) * info.width * 3; p < data.length; p += 3, n++) if (data[p] > 253 || data[p + 1] > 253 || data[p + 2] > 253) burnt++;
    counts[k].burnt = +(100 * burnt / n).toFixed(1);
  }
  fs.writeFileSync(path.join(H.OUT, "scenery-" + LABEL + ".json"), JSON.stringify(counts, null, 1));
  for (const k of Object.keys(counts).sort()) console.log(k.padEnd(26) + String(counts[k].calls).padStart(4) + " calls " + counts[k].tris.toLocaleString("en").padStart(9) + " triangles" + (counts[k].burnt === undefined ? "" : String(counts[k].burnt).padStart(7) + "% burnt"));
  if (!sharp) { console.log("install sharp in tools/ for the contact sheets"); return; }
  const dir = path.join(H.ROOT, "docs", "frames", "scenery");
  fs.mkdirSync(dir, { recursive: true });
  for (let i = 0; i < 4; i++) {
    const names = Object.keys(files).filter(n => n.startsWith(`star${i + 1}-`));
    if (!names.length) continue;
    const w = 640, hh = 360, cols = 2;
    const tiles = await Promise.all(names.map(async (n, k) => ({ input: await sharp(files[n]).resize(w, hh).toBuffer(), left: (k % cols) * w, top: Math.floor(k / cols) * hh })));
    const out = path.join(dir, `${LABEL}-star${i + 1}.jpg`);
    await sharp({ create: { width: w * cols, height: hh * Math.ceil(names.length / cols), channels: 3, background: "#000" } }).composite(tiles).jpeg({ quality: 78 }).toFile(out);
    console.log("wrote", path.relative(H.ROOT, out));
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
