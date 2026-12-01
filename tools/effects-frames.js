"use strict";
// One frame per visual effect of js/effects.js (issue #34), for the issue and for Moshe.
//   node tools/effects-frames.js [name ...]   -> tools/out/effect-<name>.png and docs/frames/effects/<name>.jpg
// Names: dust, stop, ripples, embers, glow, debris, streaks, fireflies, trail. No name: all of them.
// Story scenes are off (?fx=-drama) so a frame is not covered by a cut-scene. Headless SwiftShader:
// colours and framing are right, anti-aliasing and speed are not those of a real GPU.
const fs = require("fs");
const path = require("path");
const H = require("./harness");

const OUT = path.join(__dirname, "..", "docs", "frames", "effects");
const SHOTS = {
  // running on the dirt path of star 1: puffs behind the feet, seen from the side
  async dust(page) {
    await page.evaluate(() => {
      const d = window.__dbg; window.goToStar(0); d.step(60); d.DayCycle.setMoment("morning");
      d.place(4, 0, 0.3); d.step(20);
      d.keys.KeyW = true; d.step(40); d.keys.KeyW = false;
      // turn the camera to face him; he runs away and to the right of it: a three-quarter view
      d.camDir.negate(); d.setCam(0.25, 6); d.keys.KeyS = true; d.keys.KeyD = true; d.step(28); d.keys.KeyS = d.keys.KeyD = false;
    });
  },
  // star 3: rings spreading in the mud from a landing and the steps after it
  async ripples(page) {
    await page.evaluate(() => {
      const d = window.__dbg; window.goToStar(2); d.step(200); d.DayCycle.setMoment("morning");
      updatePlanetDetail();
      d.place(4, 0, 4); for (let i = 0; i < 90 && !d.P.grounded; i++) d.step(1);   // a landing from a little height
      d.keys.KeyW = true; d.step(14); d.keys.KeyW = false; d.step(4);
      d.setCam(0.62, 6.5);
    });
  },
  // star 4: sparks rising from the lava lake, and the heat over it, at dusk so they show
  async embers(page) {
    await page.evaluate(() => {
      const d = window.__dbg; window.goToStar(3); d.step(200); updatePlanetDetail(); d.DayCycle.setMoment("night");
      const f = d.FurnaceMoon.debug, rl = f.layout.bridges[f.layout.realBridge].l;
      d.place(26, rl, 0.6); d.step(30);                                   // on the real bridge, in the middle of the lake
      d.camDir.applyAxisAngle(d.P.up, -1.1); d.setCam(0.3, 8); d.step(30);
    });
  },
  // star 4: Bowser blows fire and his own fire lights him orange (with the fire glow switched off for comparison: tools/out/effect-glow-off.png)
  async glow(page) {
    await page.evaluate(() => {
      const d = window.__dbg; window.goToStar(3); d.step(200); updatePlanetDetail(); d.DayCycle.setMoment("dusk");
      const f = d.FurnaceMoon.debug, A = f.layout.arena;
      f.skipToBowser(); d.place(86, 0, 0.2);
      for (let i = 0; i < 60 * 10 && f.cages.some(x => x === "none"); i++) { d.setInvuln(2); d.step(1); }
      for (let i = 0; i < 900 && f.bowser.state !== "idle"; i++) { d.setInvuln(2); d.step(1); }
      d.place(A.s - 8, 6, 0.3); d.step(2);
      f.setBowser("inhale");
      for (let i = 0; i < 60 + 30; i++) { d.setInvuln(2); d.step(1); }
      d.setInvuln(0.001); d.step(1); d.setCam(0.25, 6);
    });
  },
  // star 1: the crate breaks; the pieces fly, fall and bounce on the ground
  async debris(page) {
    await page.evaluate(() => {
      const d = window.__dbg; window.goToStar(0); d.step(60); d.DayCycle.setMoment("morning");
      d.place(19.2, 0, 0.3); d.step(30);
      d.punch(); d.step(16);
      d.camDir.applyAxisAngle(d.P.up, 0.7); d.setCam(0.3, 6.5); d.step(6);
    });
  },
  // star 1: lines of wind over the windy stretch before the bridge
  async streaks(page) {
    await page.evaluate(() => {
      const d = window.__dbg; window.goToStar(0); d.step(60); d.DayCycle.setMoment("dusk");
      d.place(70, 0, 0.3); d.step(20);
      d.camDir.applyAxisAngle(d.P.up, 1.3); d.setCam(0.2, 8);
      for (let i = 0; i < 90; i++) d.step(1);
    });
  },
  // star 3 at night: fireflies over the swamp
  async fireflies(page) {
    await page.evaluate(() => {
      const d = window.__dbg; window.goToStar(2); d.step(200); updatePlanetDetail();
      d.DayCycle.setMoment("night"); DayCycle.apply(camera, d.P.pos, d.active.center);   // the night value, as a drawn frame would set it
      d.place(10, 0, 0.4); d.step(30); d.setCam(0.3, 10); d.step(20);
    });
  },
  // star 4: the dash leaves a ribbon of fire behind the hero
  async trail(page) {
    await page.evaluate(() => {
      const d = window.__dbg; window.goToStar(3); d.step(200); updatePlanetDetail(); d.DayCycle.setMoment("dusk");
      const f = d.FurnaceMoon.debug; f.state.hasDash = true;
      d.place(60, 0, f.floorAt(60, 0, 2) + 0.1); d.step(20);
      d.setCam(0.45, 10); d.step(10);
      d.keys.KeyD = true; d.jump(); d.step(12); d.jump(); d.step(10); d.jump(); d.step(15);   // dash to the camera's right: seen from the side
      d.keys.KeyD = false;
    });
  },
  // a sharp stop from a run: one bigger puff thrown ahead
  async stop(page) {
    await page.evaluate(() => {
      const d = window.__dbg; window.goToStar(0); d.step(60); d.DayCycle.setMoment("morning");
      d.place(4, 0, 0.3); d.step(20);
      d.keys.KeyW = true; d.step(40); d.keys.KeyW = false;
      d.camDir.negate(); d.setCam(0.22, 5.5); d.keys.KeyS = true; d.step(24); d.keys.KeyS = false;
      d.step(8);                                                      // he stops: the puff goes ahead of him
    });
  }
};

(async () => {
  let sharp = null;
  try { sharp = require("sharp"); } catch (e) {}
  fs.mkdirSync(OUT, { recursive: true });
  const want = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SHOTS);
  const h = await H.open({ query: "?fx=-drama" });
  for (const name of want) {
    if (!SHOTS[name]) { console.log("no such frame:", name); continue; }
    await SHOTS[name](h.page);
    // hints and toasts off for the frame: the effect is the subject
    await h.page.evaluate(() => { updatePlanetDetail(); for (const id of ["hint", "toast"]) document.getElementById(id).style.visibility = "hidden"; });
    await h.page.waitForTimeout(120);
    const png = await h.shot("effect-" + name);
    if (sharp) await sharp(png).jpeg({ quality: 84 }).toFile(path.join(OUT, name + ".jpg"));
    const st = await h.page.evaluate(() => GameFx.stats());
    console.log(name.padEnd(10), png, JSON.stringify(st.meshes));
  }
  if (h.errors.length) console.log("errors", h.errors);
  await h.close();
})();
