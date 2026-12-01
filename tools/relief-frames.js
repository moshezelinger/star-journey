"use strict";
// Relief of the grain (issue #35): the same views with the relief on and off (?fx=-relief).
//   node tools/relief-frames.js   -> tools/out/relief-*.png, docs/frames/relief-before-after.jpg
// Checks, on each star: equal draw calls and triangles, a visible change on the close terrain,
// no change on the far terrain, and prints the median render time of the player's view.
// The tuning sliders (TUNE.grain): relief 0 must match ?fx=-relief exactly, and both sliders
// at 0 must match a game with no grain at all.
// The terrain views hide everything else, so the pixel comparison is free of animation.
// Headless SwiftShader renders on the CPU: per-pixel work shows in the time, but the numbers
// say nothing about a real GPU or a phone. Compare the two rows with each other only.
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

const QUERY = { off: "?fx=-relief", on: "", plain: "?fx=-grain,-sceneryGrain,-relief" };

async function capture(mode) {
  const h = await H.open({ query: QUERY[mode] });
  try {
    const out = [];
    for (const [index, view] of VIEWS.entries()) {
      const frame = await h.page.evaluate(({ index, view, mode }) => {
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
        const image = () => {
          renderer.render(scene, camera);
          const { calls, triangles } = renderer.info.render;
          return { calls, triangles, png: renderer.domElement.toDataURL().split(",")[1] };
        };
        const game = image();
        const times = [];
        for (let i = 0; i < 20; i++) { const t0 = performance.now(); renderer.render(scene, camera); gl.finish(); times.push(performance.now() - t0); }
        times.sort((a, b) => a - b);
        game.ms = times[10];
        // a low, close look along the route, with the scenery, for the eye
        const target = level.worldPos(s, l, ground);
        const up = target.clone().sub(d.active.center).normalize();
        const along = level.worldPos(s + 3, l, 0).sub(base).normalize();
        const oldPosition = camera.position.clone(), oldRotation = camera.quaternion.clone(), oldUp = camera.up.clone();
        camera.up.copy(up);
        const fixedFrame = (height, back) => {
          camera.position.copy(target).addScaledVector(up, height).addScaledVector(along, -back);
          camera.lookAt(target);
          return image();
        };
        const close = fixedFrame(2.2, 4.5);
        // the terrain alone, close and far, for the pixel comparison
        const terrain = new Set([d.active.group.children[0]]);
        d.active.detail.traverse(o => { if (o.isMesh && o.material.vertexColors && o.material.polygonOffset) terrain.add(o); });
        const hidden = [];
        scene.traverseVisible(o => { if ((o.isMesh || o.isPoints || o.isLine) && !terrain.has(o)) { hidden.push(o); o.visible = false; } });
        const near = fixedFrame(3, 4);
        let near0 = null, nearPlain = null;
        if (mode === "on") {            // the tuning sliders, set as a player would in the panel
          const keep = Object.assign({}, TUNE.grain);
          TUNE.grain.relief = 0; near0 = fixedFrame(3, 4);
          TUNE.grain.strength = 0; nearPlain = fixedFrame(3, 4);
          Object.assign(TUNE.grain, keep);
        }
        const far = fixedFrame(120, 90);
        for (const o of hidden) o.visible = true;
        camera.position.copy(oldPosition); camera.quaternion.copy(oldRotation); camera.up.copy(oldUp);
        const shots = { game, close, near, far };
        if (near0) Object.assign(shots, { near0, nearPlain });
        return shots;
      }, { index, view, mode });
      for (const [kind, data] of Object.entries(frame)) {
        data.filename = path.join(H.OUT, `relief-${mode}-${view.name}-${kind}.png`);
        fs.writeFileSync(data.filename, Buffer.from(data.png, "base64"));
        delete data.png;
      }
      out.push(frame);
    }
    if (h.errors.length) throw new Error(h.errors.join("\n"));
    return out;
  } finally {
    await h.close();
  }
}

async function changed(a, b, tolerance) {
  const pa = await sharp(a).raw().toBuffer(), pb = await sharp(b).raw().toBuffer();
  const t = tolerance === undefined ? 2 : tolerance;
  let n = 0;
  for (let i = 0; i < pa.length; i++) if (Math.abs(pa[i] - pb[i]) > t) n++;
  return n / pa.length;
}

(async () => {
  const off = await capture("off");
  const on = await capture("on");
  const plain = await capture("plain");
  const check = H.checker("Grain relief");
  for (const [i, view] of VIEWS.entries()) {
    const a = off[i].game, b = on[i].game;
    check.ok(`${view.name}: draw counts match`, a.calls === b.calls && a.triangles === b.triangles, { calls: b.calls, triangles: b.triangles });
    const near = await changed(off[i].near.filename, on[i].near.filename);
    check.ok(`${view.name}: relief shows on the close terrain`, near > 0.1, (near * 100).toFixed(1) + "% of channels changed");
    const far = await changed(off[i].far.filename, on[i].far.filename);
    check.ok(`${view.name}: far terrain unchanged`, far === 0, (far * 100).toFixed(2) + "% of channels changed");
    const zero = await changed(on[i].near0.filename, off[i].near.filename, 0);
    check.ok(`${view.name}: relief slider at 0 matches ?fx=-relief`, zero === 0, (zero * 100).toFixed(2) + "% of channels differ");
    const flat = await changed(on[i].nearPlain.filename, plain[i].near.filename, 0);
    check.ok(`${view.name}: both sliders at 0 match no grain`, flat === 0, (flat * 100).toFixed(2) + "% of channels differ");
    console.log(`${view.name}: player's view ${a.ms.toFixed(1)} ms without relief, ${b.ms.toFixed(1)} ms with`);
  }
  // sheet: a column without relief and one with it, the close look of each star
  const w = 640, hgt = 360, tiles = [];
  for (const [r] of VIEWS.entries()) {
    tiles.push({ input: await sharp(off[r].close.filename).resize(w, hgt).toBuffer(), left: 0, top: r * hgt });
    tiles.push({ input: await sharp(on[r].close.filename).resize(w, hgt).toBuffer(), left: w, top: r * hgt });
  }
  const sheet = path.join(H.ROOT, "docs", "frames", "relief-before-after.jpg");
  await sharp({ create: { width: w * 2, height: hgt * VIEWS.length, channels: 3, background: "#000" } }).composite(tiles).jpeg({ quality: 80 }).toFile(sheet);
  console.log("wrote", path.relative(H.ROOT, sheet));
  process.exitCode = check.report() ? 1 : 0;
})().catch(error => { console.error(error); process.exitCode = 1; });
