"use strict";
// Compare the terrain shader on and off in all four stars. `before` captures
// the same fixtures from an unmodified checkout for a pixel comparison.
const fs = require("fs");
const path = require("path");
const H = require("./harness");
const sharp = require("sharp");

const VIEWS = [
  { name: "wind", level: "WindGardens", s: 4, l: 2 },
  { name: "basalt", level: "BasaltMines", s: 54, l: 1 },
  { name: "ink", level: "InkSwamp", s: 66, l: 7 },
  { name: "furnace", level: "FurnaceMoon", s: 13, l: 4 }
];

async function capture(mode) {
  const h = await H.open({ query: mode === "off" ? "?fx=-grain" : "" });
  try {
    const frames = [];
    for (const [index, view] of VIEWS.entries()) {
      const frame = await h.page.evaluate(({ index, view }) => {
        const d = window.__dbg;
        d.goTo(index);
        const level = d[view.level].debug;
        const { s, l } = view;
        const base = level.worldPos(s, l, 0);
        const ground = level.query(base, 0).radius - d.active.radius;
        d.place(s, l, ground + 0.1);
        d.step(30);
        d.DayCycle.setMoment("morning");
        updatePlanetDetail();
        DayCycle.apply(camera, P.pos, d.active.center);
        updateHeroShadow();
        const image = () => {
          renderer.render(scene, camera);
          const { calls, triangles } = renderer.info.render;
          return { calls, triangles, png: renderer.domElement.toDataURL().split(",")[1] };
        };
        const game = image();

        // Isolate the terrain to compare pixels independently of animated objects.
        const terrain = new Set([d.active.group.children[0]]);
        d.active.detail.traverse(o => {
          if (o.isMesh && o.material.vertexColors && o.material.polygonOffset) terrain.add(o);
        });
        const hidden = [];
        scene.traverseVisible(o => {
          if ((o.isMesh || o.isPoints || o.isLine) && !terrain.has(o)) {
            hidden.push(o);
            o.visible = false;
          }
        });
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
        const near = fixedFrame(3, 4);
        // The far fade by distance is checked at a phone's reach (grainReach 1). A computer's
        // reach lasts further (tools/reach-frames.js); the pixel-size fade guards it from flicker.
        const keepReach = TUNE.grain.reach;
        TUNE.grain.reach = 1 / QUALITY.grainReach;
        const far = fixedFrame(120, 90);
        TUNE.grain.reach = keepReach;
        camera.position.copy(oldPosition);
        camera.quaternion.copy(oldRotation);
        camera.up.copy(oldUp);
        for (const o of hidden) o.visible = true;
        return { game, near, far };
      }, { index, view });
      for (const [kind, data] of Object.entries(frame)) {
        const filename = path.join(H.OUT, `grain-${mode}-${view.name}-${kind}.png`);
        const png = Buffer.from(data.png, "base64");
        fs.writeFileSync(filename, png);
        delete data.png;
        data.filename = filename;
      }
      frames.push(frame);
    }
    if (h.errors.length) throw new Error(h.errors.join("\n"));
    return frames;
  } finally {
    await h.close();
  }
}

async function pixelDiff(a, b) {
  const pixelsA = await sharp(a).raw().toBuffer();
  const pixelsB = await sharp(b).raw().toBuffer();
  let channels = 0;
  for (let i = 0; i < pixelsA.length; i++) if (pixelsA[i] !== pixelsB[i]) channels++;
  return channels / pixelsA.length;
}

(async () => {
  if (process.argv[2] === "before") {
    await capture("before");
    return;
  }
  const off = await capture("off");
  const on = await capture("on");
  const check = H.checker("Terrain grain");
  for (const [i, view] of VIEWS.entries()) {
    const { calls, triangles } = on[i].game;
    check.ok(`${view.name}: draw counts match`, off[i].game.calls === calls && off[i].game.triangles === triangles, { calls, triangles });
    const nearDiff = await pixelDiff(off[i].near.filename, on[i].near.filename);
    check.ok(`${view.name}: visible close up`, nearDiff > 0.1, (nearDiff * 100).toFixed(1) + "% of channels changed");
    const farDiff = await pixelDiff(off[i].far.filename, on[i].far.filename);
    check.ok(`${view.name}: fades out at a distance (phone reach)`, farDiff === 0, (farDiff * 100).toFixed(1) + "% of channels changed");
    const baseline = process.argv[2];
    if (baseline) {
      for (const kind of ["near", "far"]) {
        const filename = path.join(baseline, `grain-before-${view.name}-${kind}.png`);
        check.ok(`${view.name}: ${kind} matches the original with grain disabled`, await pixelDiff(filename, off[i][kind].filename) === 0);
      }
    }
  }
  process.exitCode = check.report() ? 1 : 0;
})().catch(error => { console.error(error); process.exitCode = 1; });
