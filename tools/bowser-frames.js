"use strict";
// Frames of Bowser's poses on the Furnace Moon (star 4), for a look check:
//   node tools/bowser-frames.js   -> tools/out/bowser-poses.png (one sheet) and tools/out/bowser-<pose>.png
// His model has a skeleton but no animation clips; js/furnace-moon.js (poseBowser) turns its bones.
// The camera is set by hand in front of him, and the hint and toast boxes are hidden.
const H = require("./harness");
const path = require("path");
const sharp = require("sharp");
const POSES = [
  // name, state, frames to step after setting it, extra setup, camera side (0 front, 1 his left side)
  ["idle", "idle", 30, "", 0],
  ["walk", "idle", 14, "walk", 1],
  ["roar", "roar", 22, "", 0],
  ["snort", "snort", 20, "", 1],
  ["charge", "charge", 10, "charge", 1],
  ["fire", "breath", 25, "", 0],
  ["stomp", "fissure", 31, "fissure", 1],
  ["jump", "jump", 18, "", 0],
  ["pant", "recover", 30, "", 1]
];
(async () => {
  const h = await H.open(); const { page } = h;
  const ev = (fn, a) => page.evaluate(fn, a);
  await ev(() => {
    const d = window.__dbg, f = d.FurnaceMoon.debug;
    window.goToStar(3); d.step(200); f.skipToBowser(); d.place(86, 0, 0.2);
    for (let i = 0; i < 1300 && f.bowser.state !== "idle"; i++) { d.setInvuln(2); d.step(1); }
    document.head.insertAdjacentHTML("beforeend", "<style>#hint,#toast{display:none!important}</style>");
  });
  const bufs = [];
  for (const [name, state, frames, extra, side] of POSES) {
    await ev(([state, frames, extra, side]) => {
      const d = window.__dbg, f = d.FurnaceMoon.debug, Bw = f.state.bowser, A = f.layout.arena, b = f.models().bowser;
      d.place(A.s - 9, 9, 0.3); d.setInvuln(9);
      Object.assign(Bw, { s: A.s, l: A.l, ds: 1, dl: 0, left: 99 }); f.setBowser("idle"); d.step(40);
      if (extra === "walk") { Bw.s = A.s - 6; d.step(1); }
      if (extra === "charge") Object.assign(Bw, { s: A.s - 14, l: A.l });
      f.state.flames.forEach(m => { m.visible = false; }); GameFx.flameClear();     // a fire breath cut short leaves its flames behind
      f.setBowser(state);
      if (extra === "charge") Object.assign(Bw, { ds: 1, dl: 0, left: 99 });
      if (extra === "fissure") f.state.hazard = { kind: "fissure", spots: [], end: 9, a: 0, reach: 8 };
      for (let i = 0; i < frames; i++) { d.setInvuln(9); d.step(1); }
      d.pause = true;
      b.updateMatrixWorld(true);
      const at = (x, y, z) => b.localToWorld(new THREE.Vector3(x, y, z));
      const y = b.inner.position.y;                             // he is in the air in the jump
      d.camera.position.copy(at(side * 7.5, 2.6 + y, side ? 0.8 : 7.5));
      d.camera.up.copy(at(0, 1, 0).sub(at(0, 0, 0)).normalize());
      d.camera.lookAt(at(0, 2 + y, 0));
    }, [state, frames, extra, side]);
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    const file = await h.shot("bowser-" + name);
    bufs.push(await sharp(file).extract({ left: 340, top: 0, width: 600, height: 720 }).resize(300, 360).toBuffer());
  }
  const cols = 5, rows = Math.ceil(bufs.length / cols);
  await sharp({ create: { width: 300 * cols, height: 360 * rows, channels: 3, background: "#000" } })
    .composite(bufs.map((b, i) => ({ input: b, left: (i % cols) * 300, top: Math.floor(i / cols) * 360 })))
    .png().toFile(path.join(H.OUT, "bowser-poses.png"));
  console.log("poses", POSES.map(p => p[0]).join(", "), "-> tools/out/bowser-poses.png");
  console.log("errors", h.errors); await h.close();
})();
