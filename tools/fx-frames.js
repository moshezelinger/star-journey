"use strict";
// Frames of the visual side of issue #34: footprints behind the hero, Bowser's fire rain (the marks
// and a falling fireball), his fissure stomp (the lava jets along the crack) and the red edge of a hit.
//   node tools/fx-frames.js   -> tools/out/fx-*.png and docs/frames/sound-and-attacks.jpg
const path = require("path");
const H = require("./harness");
(async () => {
  let sharp = null;
  try { sharp = require("sharp"); } catch (e) {}
  const h = await H.open();
  const shots = [];
  const shot = async (name) => { shots.push(await h.shot("fx-" + name)); };
  // footprints on the dirt path of star 1, seen from behind and above
  await h.page.evaluate(() => {
    const d = window.__dbg; d.DayCycle.setMoment("morning");
    d.place(4, 0, 0.3); d.step(30); d.keys.KeyW = true; d.step(70); d.keys.KeyW = false; d.step(4);
    d.P.face.negate(); d.camDir.copy(d.P.face); d.setCam(0.75, 7); d.step(25);
  });
  await shot("prints");
  // star 4: Bowser in the crater with the cages
  const setup = () => h.page.evaluate(() => {
    const d = window.__dbg; window.goToStar(3); d.step(200); updatePlanetDetail();
    const f = d.FurnaceMoon.debug; f.skipToBowser(); d.place(86, 0, 0.2);
    for (let i = 0; i < 60 * 10 && f.cages.some(x => x === "none"); i++) { d.setInvuln(2); d.step(1); }
    d.step(120);
  });
  await setup();
  await h.page.evaluate(() => {
    const d = window.__dbg, f = d.FurnaceMoon.debug, A = f.layout.arena;
    for (let i = 0; i < 900 && f.bowser.state !== "idle"; i++) { d.setInvuln(2); d.step(1); }
    d.place(A.s - 9, 3, 0.3); d.step(2); d.setCam(0.55, 11);
    f.setBowser("rear");
    for (let i = 0; i < 95; i++) { d.setInvuln(2); d.step(1); }
    d.setInvuln(0.001); d.step(1);                       // an invulnerable hero blinks: show him for the frame
  });
  await shot("rain-marks");
  await h.page.evaluate(() => { const d = window.__dbg; for (let i = 0; i < 22; i++) { d.setInvuln(2); d.step(1); } d.setInvuln(0.001); d.step(1); });
  await shot("rain-fall");
  await h.page.evaluate(() => {
    const d = window.__dbg, f = d.FurnaceMoon.debug, A = f.layout.arena;
    for (let i = 0; i < 900 && f.bowser.state !== "idle"; i++) { d.setInvuln(2); d.step(1); }
    d.place(A.s - 13, 5, 0.3); d.step(2); d.setCam(0.5, 12);
    f.setBowser("stomp");
    for (let i = 0; i < 95; i++) { d.setInvuln(2); d.step(1); }
    d.setInvuln(0.001); d.step(1);
  });
  await shot("quake");
  // a hit: the screen edges flash red
  await h.page.evaluate(() => {
    const d = window.__dbg; d.setInvuln(0); d.health = 3; hurtWind(new THREE.Vector3(1, 0, 0), 1);
    clearTimeout(hitTimer); document.getElementById("hitFlash").classList.add("on");   // hold the flash for the frame (it fades in half a second)
  });
  await shot("hit");
  console.log(shots.join("\n"));
  if (sharp) {
    const W = 640, Hh = 360, cols = 3, rows = Math.ceil(shots.length / cols);
    const tiles = await Promise.all(shots.map(f => sharp(f).resize(W, Hh).toBuffer()));
    const out = path.join(__dirname, "..", "docs", "frames", "sound-and-attacks.jpg");
    await sharp({ create: { width: W * cols, height: Hh * rows, channels: 3, background: "#111" } })
      .composite(tiles.map((b, i) => ({ input: b, left: (i % cols) * W, top: Math.floor(i / cols) * Hh })))
      .jpeg({ quality: 82 }).toFile(out);
    console.log(out);
  }
  if (h.errors.length) console.log("errors", h.errors);
  await h.close();
})();
