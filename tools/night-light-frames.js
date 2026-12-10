"use strict";
// The night lights of star 1 (issue #156, rounds 2 and 3): the lantern on the balcony, its light
// on what is around it, the edge markers and the light they throw on the ground. Fixed cameras at night, rendered straight from the canvas (no HUD), with
// draw calls and triangles per view.
//   node tools/night-light-frames.js [label] [--lit]
//     -> tools/out/night-<label>-*.png, docs/frames/night-light/<label>.jpg, counts as JSON
//   --lit: the lantern caught in its long flash (else: the moment between flashes as well)
const path = require("path");
const fs = require("fs");
const H = require("./harness");

const LABEL = process.argv[2] || "now";
// [name, camera (s, l, h), look (s, l, h), lamp: "on" | "off"]
const VIEWS = [
  ["landing", [-6, 0, 2.6], [129.5, 7.5, 30], "on"],
  ["bridge", [70, 2, 2.2], [92, 0, 0.5], "on"],
  ["mill", [118, -6, 2.4], [134, 7.5, 20], "on"],
  ["balcony", [128, 16, 22], [134.5, 7.5, 20.5], "on"],
  ["balcony-dark", [128, 16, 22], [134.5, 7.5, 20.5], "off"],
  ["trench", [50, -5, 2.4], [57, 0, 0], "on"]
];

(async () => {
  const sharp = require("sharp");
  const h = await H.open();
  const counts = {}, files = [];
  try {
    for (const [name, from, to, lamp] of VIEWS) {
      const res = await h.page.evaluate(([from, to, lamp]) => {
        const d = window.__dbg, W = d.WindGardens, L = W.debug;
        W.reset();
        d.place(0, 0, 0.3); d.step(20);
        d.DayCycle.setMoment("night");
        // the lamp clock: 0.5 s is inside the long flash, 1.2 s between the flashes
        const S = L.state, want = lamp === "on" ? 0.5 : 1.2;
        S.lampT = want - 30 / 60; d.step(30);
        updatePlanetDetail();
        const cam = d.camera;
        cam.position.copy(L.worldPos(from[0], from[1], from[2]));
        cam.up.copy(cam.position.clone().sub(d.active.center).normalize());
        cam.lookAt(L.worldPos(to[0], to[1], to[2]));
        cam.updateMatrixWorld(true);
        DayCycle.apply(cam, d.P.pos, d.active.center);
        renderer.render(scene, cam);
        const info = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
        return Object.assign(info, { png: renderer.domElement.toDataURL("image/png") });
      }, [from, to, lamp]);
      const f = path.join(H.OUT, `night-${LABEL}-${name}.png`);
      fs.writeFileSync(f, Buffer.from(res.png.split(",")[1], "base64"));
      files.push(f);
      counts[name] = { calls: res.calls, tris: res.tris };
    }
    if (h.errors.length) console.log("page errors:", h.errors);
    console.log(JSON.stringify(counts));
    const dir = path.join(H.ROOT, "docs", "frames", "night-light");
    fs.mkdirSync(dir, { recursive: true });
    const Wd = 640, Hh = 360, cols = 3, rows = Math.ceil(files.length / cols);
    const tiles = await Promise.all(files.map(f => sharp(f).resize(Wd, Hh).toBuffer()));
    const out = path.join(dir, LABEL + ".jpg");
    await sharp({ create: { width: Wd * cols, height: Hh * rows, channels: 3, background: "#000" } })
      .composite(tiles.map((input, k) => ({ input, left: (k % cols) * Wd, top: Math.floor(k / cols) * Hh })))
      .jpeg({ quality: 80 }).toFile(out);
    console.log("sheet:", out);
  } finally { await h.close(); }
})();
