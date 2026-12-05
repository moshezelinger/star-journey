"use strict";
// The hero's poses through the 720 kick (CINE and poseCine in index.html), close up, without the
// turn: each key of the pose clock from the side (top row) and from the front (bottom row).
// Writes docs/frames/kick720-poses.jpg.   node tools/kick720-pose.js [p1,p2,...]
const H = require("./harness");
const path = require("path");
const sharp = require("sharp");

const KEYS = (process.argv[2] || "0,0.35,0.5,0.62,0.75,1.0,1.1,1.25,1.45").split(",").map(Number);

(async () => {
  const h = await H.open({ query: "?q=high", viewport: { width: 400, height: 400 }, play: false });
  const tiles = [];
  try {
    await h.page.evaluate(() => {
      startGame(false); window.__dbg.pause = true; window.__dbg.step(5);
      renderer.setPixelRatio(1); renderer.setSize(400, 400); camera.aspect = 1; camera.fov = 40; camera.updateProjectionMatrix();
    });
    for (const view of ["side", "front"]) for (const p of KEYS) {
      const url = await h.page.evaluate(({ p, view }) => {
        const d = window.__dbg;
        d.P.cine = { pos: d.P.pos.clone(), up: d.P.up.clone(), face: d.P.face.clone(), pose: p, spin: 0 };
        // lift him off the ground in the air keys so the legs show
        const air = p > .6 && p < 1.42;
        d.P.cine.pos.addScaledVector(d.P.up, air ? .35 : 0);
        cineHero(0);
        const up = d.P.up, f = d.P.face.clone(), side = new THREE.Vector3().crossVectors(up, f).normalize();
        const at = d.P.cine.pos.clone().addScaledVector(up, .62);
        const dir = view === "side" ? side.clone().negate() : f.clone();       // from his right, or from the front
        camera.position.copy(at).addScaledVector(dir, 3.1).addScaledVector(up, .15);
        camera.up.copy(up); camera.lookAt(at);
        renderer.render(scene, camera);
        d.P.cine = null;
        return renderer.domElement.toDataURL("image/png");     // read in the same task as the render: the game's loop draws its own camera
      }, { p, view });
      const buf = await sharp(Buffer.from(url.split(",")[1], "base64")).extract({ left: 50, top: 20, width: 300, height: 360 }).toBuffer();
      tiles.push(await sharp(buf).resize(200, 240).composite([{ input: Buffer.from(`<svg width="200" height="24"><text x="6" y="18" font-size="16" fill="white" font-family="sans-serif">${view} p ${p}</text></svg>`), top: 0, left: 0 }]).toBuffer());
    }
    const cols = KEYS.length, out = path.join(__dirname, "..", "docs", "frames", "kick720-poses.jpg");
    await sharp({ create: { width: 200 * cols, height: 480, channels: 3, background: "#000" } })
      .composite(tiles.map((input, i) => ({ input, left: (i % cols) * 200, top: Math.floor(i / cols) * 240 }))).jpeg({ quality: 85 }).toFile(out);
    console.log("wrote", out);
    if (h.errors.length) console.log("errors", h.errors);
  } finally { await h.close(); }
})();
