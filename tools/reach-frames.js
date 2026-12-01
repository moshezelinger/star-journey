"use strict";
// Reach of the grain (issue #35): on a computer (QUALITY high, grainReach 2.5) the grain and its
// shades last further from the camera than on a phone (medium and low, grainReach 1, as before).
//   node tools/reach-frames.js   -> tools/out/reach-*.png, docs/frames/grain-reach.jpg
// On each star, the player's view is rendered with the old reach (TUNE.grain.reach set so the
// product is 1) and with the computer's reach. Checks: equal draw calls and triangles, a clear
// change on the terrain beyond the hero (the upper part of the terrain-only view), and the far
// view from high above (120 up, 90 back), printed for the record. A phone tier must keep reach 1.
// SwiftShader renders on the CPU: the times printed compare the two rows only.
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");
const H = require("./harness");

const VIEWS = [
  { name: "wind", level: "WindGardens", s: 4, l: 2 },
  { name: "basalt", level: "BasaltMines", s: 54, l: 1 },
  { name: "ink", level: "InkSwamp", s: 66, l: 7 },
  { name: "furnace", level: "FurnaceMoon", s: 13, l: 4 }
];

async function capture(h) {
  const out = [];
  for (const [index, view] of VIEWS.entries()) {
    const frame = await h.page.evaluate(({ index, view }) => {
      const d = window.__dbg;
      d.goTo(index);
      const level = d[view.level].debug, { s, l } = view;
      const base = level.worldPos(s, l, 0);
      const ground = level.query(base, 0).radius - d.active.radius;
      d.place(s, l, ground + 0.1);
      d.step(30);
      d.DayCycle.setMoment("morning");
      updatePlanetDetail();
      DayCycle.apply(camera, P.pos, d.active.center);
      updateHeroShadow();
      const gl = renderer.getContext();
      const keep = TUNE.grain.reach;
      const image = () => {
        renderer.render(scene, camera);
        const { calls, triangles } = renderer.info.render;
        return { calls, triangles, png: renderer.domElement.toDataURL().split(",")[1] };
      };
      const time = () => {
        const times = [];
        for (let i = 0; i < 15; i++) { const t0 = performance.now(); renderer.render(scene, camera); gl.finish(); times.push(performance.now() - t0); }
        return times.sort((a, b) => a - b)[7];
      };
      const shots = {};
      const both = (kind, fn) => {
        TUNE.grain.reach = 1 / QUALITY.grainReach; shots[kind + "Old"] = fn();
        TUNE.grain.reach = keep; shots[kind + "New"] = fn();
      };
      both("game", () => Object.assign(image(), { ms: time() }));
      // the terrain alone, from the player's camera, then from high above
      const terrain = new Set([d.active.group.children[0]]);
      d.active.detail.traverse(o => { if (o.isMesh && o.material.vertexColors && o.material.polygonOffset) terrain.add(o); });
      const hidden = [];
      scene.traverseVisible(o => { if ((o.isMesh || o.isPoints || o.isLine) && !terrain.has(o)) { hidden.push(o); o.visible = false; } });
      both("terrain", image);
      const target = level.worldPos(s, l, ground);
      const up = target.clone().sub(d.active.center).normalize();
      const along = level.worldPos(s + 3, l, 0).sub(base).normalize();
      const oldPosition = camera.position.clone(), oldRotation = camera.quaternion.clone(), oldUp = camera.up.clone();
      camera.up.copy(up);
      camera.position.copy(target).addScaledVector(up, 120).addScaledVector(along, -90);
      camera.lookAt(target);
      both("far", image);
      for (const o of hidden) o.visible = true;
      camera.position.copy(oldPosition); camera.quaternion.copy(oldRotation); camera.up.copy(oldUp);
      TUNE.grain.reach = keep;
      return shots;
    }, { index, view });
    for (const [kind, data] of Object.entries(frame)) {
      data.filename = path.join(H.OUT, `reach-${view.name}-${kind}.png`);
      fs.writeFileSync(data.filename, Buffer.from(data.png, "base64"));
      delete data.png;
    }
    out.push(frame);
  }
  return out;
}

// share of colour channels that changed on the ground, in rows [from, to) of the image (fractions of its height)
async function changed(a, b, from, to) {
  const ia = sharp(a), meta = await ia.metadata();
  const pa = await ia.raw().toBuffer(), pb = await sharp(b).raw().toBuffer();
  const row = meta.width * meta.channels, r0 = Math.floor(meta.height * from), r1 = Math.floor(meta.height * to);
  // skip the background (the colour of the top-left corner in the old image): sky, not ground
  const ch = meta.channels, bg = [pa[0], pa[1], pa[2]];
  let n = 0, total = 0;
  for (let p = r0 * row; p < r1 * row; p += ch) {
    if (Math.abs(pa[p] - bg[0]) < 4 && Math.abs(pa[p + 1] - bg[1]) < 4 && Math.abs(pa[p + 2] - bg[2]) < 4) continue;
    for (let c = 0; c < 3; c++) { total++; if (Math.abs(pa[p + c] - pb[p + c]) > 2) n++; }
  }
  return total ? n / total : 0;
}

(async () => {
  const check = H.checker("Grain reach");
  const h = await H.open();
  let shots;
  try {
    const tier = await h.page.evaluate(() => ({ name: QUALITY.name, reach: QUALITY.grainReach }));
    check.ok("a computer gets the long reach", tier.name === "high" && tier.reach > 1, tier);
    shots = await capture(h);
    if (h.errors.length) throw new Error(h.errors.join("\n"));
  } finally { await h.close(); }

  for (const [i, view] of VIEWS.entries()) {
    const f = shots[i];
    check.ok(`${view.name}: draw counts match`, f.gameOld.calls === f.gameNew.calls && f.gameOld.triangles === f.gameNew.triangles,
      { calls: f.gameNew.calls, triangles: f.gameNew.triangles });
    // the upper half of the terrain view is the ground beyond the hero, up to the horizon
    const beyond = await changed(f.terrainOld.filename, f.terrainNew.filename, 0, 0.5);
    check.ok(`${view.name}: grain shows beyond the hero`, beyond > 0.1, (beyond * 100).toFixed(1) + "% of channels changed");
    const far = await changed(f.farOld.filename, f.farNew.filename, 0, 1);
    console.log(`${view.name}: from high above ${(far * 100).toFixed(1)}% changed; player's view ${f.gameOld.ms.toFixed(1)} ms old reach, ${f.gameNew.ms.toFixed(1)} ms new`);
  }

  for (const q of ["medium", "low"]) {
    const p = await H.open({ query: "?q=" + q, play: false });
    try {
      const r = await p.page.evaluate(() => ({ tier: QUALITY.grainReach, uniform: Grain.reach.value }));
      check.ok(`a phone (${q}) keeps the old reach`, r.tier === 1 && r.uniform === 1, r);
    } finally { await p.close(); }
  }

  // sheet: the player's view on each star, old reach on the left, the computer's on the right
  const w = 640, hgt = 360, tiles = [];
  for (const [r] of VIEWS.entries()) {
    tiles.push({ input: await sharp(shots[r].gameOld.filename).resize(w, hgt).toBuffer(), left: 0, top: r * hgt });
    tiles.push({ input: await sharp(shots[r].gameNew.filename).resize(w, hgt).toBuffer(), left: w, top: r * hgt });
  }
  const sheet = path.join(H.ROOT, "docs", "frames", "grain-reach.jpg");
  await sharp({ create: { width: w * 2, height: hgt * VIEWS.length, channels: 3, background: "#000" } }).composite(tiles).jpeg({ quality: 82 }).toFile(sheet);
  console.log("wrote", path.relative(H.ROOT, sheet));
  process.exitCode = check.report() ? 1 : 0;
})().catch(error => { console.error(error); process.exitCode = 1; });
