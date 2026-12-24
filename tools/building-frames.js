"use strict";
// The structures of the game from close by (issue #173, js/buildings.js): each one framed by its own
// camera in the level itself, beside the hero's size, with the triangles it holds.
//   node tools/building-frames.js [label] [star 0..4]   -> docs/frames/buildings/<label>-star<n>.jpg   (star 0 is the Home Star)
//   QUERY="?fx=-buildings" node tools/building-frames.js before      the same frames without the detail
const path = require("path"), fs = require("fs"), H = require("./harness"), sharp = require("sharp");
const LABEL = process.argv[2] || "now", ONLY = process.argv[3], QUERY = process.env.QUERY || "", W = 960, HT = 600;
const LV = [null, "WindGardens", "BasaltMines", "InkSwamp", "FurnaceMoon"];
// name: [target s, l, height above the ground there], [camera's distance back along the route, to the right, up]
const VIEWS = {
  0: { house: [[0, -5.6, 2.2], [3.2, 8.6, 1.6]], porch: [[0, -4.2, 1.4], [-2.4, 4.2, 0.6]], side: [[0, -5.6, 2.2], [-7.5, 2.5, 2]], village: [[0, -4, 1.5], [6, 17, 5]], trees: [[-10, -9, 2.5], [6, 12, 2]], star: [[0, 0, 0], [6, 40, 16]] },
  1: { windmill: [[139.5, 0, 14], [44, -24, 6]], door: [[137, -4, 4], [13, -11, 2]], bridge: [[82, 0, 1], [16, -9, 5]], rope: [[74, 2, 1], [5, -5, 1.4]], island: null },
  2: { portal: [[57, 0, 3.4], [13, -4, 1.5]], tunnel: [[72, 0, 2.6], [11, 1, 0.6]], wall: [[30, 0, 3.5], [13, 4, 1]], pad: null, shrine: null },
  3: { roots: [[18, 6, 1.4], [6.5, -7, 2]], stones: [[50, 1, 0], [9, -4, 3.4]], bridge: [[72, 25.5, 0.6], [9, -7, 3.6]], huts: [[103, 0, 4], [13, 3, 1]], hut: [[103, 8, 2.4], [7.5, -1.5, 0.6]], dock: [[121, 0, 0.5], [7, -5, 3]], trunk: [[163, 6, 2.5], [8, -5, 1]] },
  4: { citadel: [[147, 0, 7], [36, -9, 3]], gate: [[142, 0, 4], [13, 5, 1]], bridge: [[21, 0, 0.5], [9, 5, 3.4]], bridges: [[30, 0, 0], [24, 9, 11]], pillar: [[77, 0, 5], [15, 7, 1]], shrine: [[56, 7, 1.2], [6, -4, 2]] }
};
(async () => {
  fs.mkdirSync(path.join(H.ROOT, "docs/frames/buildings"), { recursive: true });
  const stars = (ONLY !== undefined ? [+ONLY] : [0, 1, 2, 3, 4]);
  await Promise.all(stars.map(async (i) => {
    const h = await H.open({ query: QUERY, play: i !== 0, viewport: { width: W, height: HT } }), names = [], tiles = [];
    await h.page.addStyleTag({ content: "body>*:not(canvas){visibility:hidden!important}" });
    if (i === 0) {
      await h.page.evaluate(() => document.querySelector("#playBtn").click());
      await h.page.waitForFunction(() => window.__dbg.state === "STORY");
      await h.page.evaluate(() => { const d = window.__dbg; d.pause = true; for (let k = 0; k < 60 * 12 && d.story.t < 6; k++) { if (d.Story.waiting) d.Story.next(); d.step(1); } });
    } else await h.page.evaluate(i => {
      const d = window.__dbg; if (d.active !== d.planets[i - 1]) window.goToStar(i - 1); d.step(60); d.setInvuln(1e6);
      for (let k = 0; k < 120 && Drama.locked; k++) { d.step(20); Drama.dismiss(); }
      d.DayCycle.setMoment("noon"); d.step(2);
    }, i);
    for (const name of Object.keys(VIEWS[i])) {
      let v = VIEWS[i][name];
      const r = await h.page.evaluate(([i, name, v, lv]) => {
        const d = window.__dbg, V3 = THREE.Vector3; let at, from, up, p = null;
        if (i === 0) {
          const D = d.Story.debug;                             // here a spot is x, z and a height, and the camera stands x, z and a height from it
          at = D.surf(v[0][0], v[0][1], v[0][2]); from = D.surf(v[0][0] + v[1][0], v[0][1] + v[1][1], v[0][2] + v[1][2]); up = at.clone().sub(D.C).normalize();
        } else {
          const G = d[lv].debug, L = d[lv].layout; p = d.planets[i - 1];
          if (!v) v = name === "island" ? null : name === "pad" ? [[L.pad.s, L.pad.l, 0.6], [6, -5, 4]] : [[L.shrine.s, L.shrine.l, 1.2], [6, -4, 2]];
          if (!v) { const o = scene.getObjectByName("wind-garden-island-1"); at = o.getWorldPosition(new V3()); up = at.clone().sub(p.center).normalize(); from = at.clone().addScaledVector(new V3(1, 0, 0).cross(up).normalize(), 32).addScaledVector(up, 5); }
          else {
            const over = (s, l) => Math.max(-0.5, G.terrainH(s, l));
            at = G.worldPos(v[0][0], v[0][1], over(v[0][0], v[0][1]) + v[0][2]);
            const s = v[0][0] - v[1][0], l = v[0][1] + v[1][1]; from = G.worldPos(s, l, over(s, l) + 1 + v[1][2]);
            up = at.clone().sub(p.center).normalize();
            d.place(Math.max(0, s - 6), l, over(Math.max(0, s - 6), l) + 0.3); d.step(3); d.DayCycle.setMoment("noon"); d.step(1);
          }
        }
        const was = camera.fov; camera.position.copy(from); camera.up.copy(up); camera.lookAt(at); camera.updateMatrixWorld();
        if (p && p.cells) for (let k = 0; k < 8; k++) p.cells.update(camera.position, true);
        renderer.render(scene, camera); camera.fov = was;
        const png = renderer.domElement.toDataURL("image/jpeg", 0.92);
        return { png, calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
      }, [i, name, v, LV[i]]);
      names.push(`${name} ${r.calls}/${r.tris}`); tiles.push(await sharp(Buffer.from(r.png.split(",")[1], "base64")).resize(640, 400).toBuffer());
    }
    let built = 0; if (i) built = await h.page.evaluate(i => { let n = 0; window.__dbg.planets[i - 1].group.traverse(o => { if (o.isMesh && o.userData.noMerge && o.name) n += o.geometry.attributes.position.count / 3; }); return n; }, i);
    const cols = 3, rows = Math.ceil(tiles.length / cols), out = path.join(H.ROOT, `docs/frames/buildings/${LABEL}-star${i}.jpg`);
    await sharp({ create: { width: 640 * cols, height: 400 * rows, channels: 3, background: "#101018" } }).composite(tiles.map((input, k) => ({ input, left: (k % cols) * 640, top: Math.floor(k / cols) * 400 }))).jpeg({ quality: 82 }).toFile(out);
    console.log(`star ${i}: ${names.join("  ")}${built ? `  detail on the whole star: ${built} triangles` : ""}`);
    if (h.errors.length) console.log(h.errors.slice(0, 3));
    await h.close();
  }));
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
