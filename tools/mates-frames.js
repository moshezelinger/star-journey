"use strict";
// The friends with the hero on star 4 (issue #174, js/mates.js), one sheet: the clap of hands with each
// friend out of his cage, from the side, and four moments of the fight from the player's own camera:
// quiet, the last heart, running, and a hand on the hero after a wound.
// Prints draw calls and triangles. Writes docs/frames/mates-<label>.jpg.
//   node tools/mates-frames.js <label>
const H = require("./harness"), path = require("path"), sharp = require("sharp");
const label = process.argv[2] || "now", W = 640, HH = 360;

(async () => {
  const h = await H.open({ query: "?q=high", viewport: { width: W, height: HH } });
  const { page } = h, ev = (fn, arg) => page.evaluate(fn, arg), tiles = [];
  try {
    await ev(() => { goToStar(3); __dbg.step(30); });
    await page.waitForFunction(() => { const m = __dbg.FurnaceMoon.debug.models(); return ["dk", "yoshi", "toad", "bowser"].every(k => m[k].model && m[k].model.ready); }, null, { timeout: 60000 });
    await ev(() => {
      const d = __dbg, f = d.FurnaceMoon.debug, V = THREE.Vector3; Object.assign(window, { d, f, V });
      f.skipToBowser(); d.place(100, 0, f.terrainH(100, 0) + 0.05);
      for (let i = 0; i < 900 && !f.state.caged; i++) d.step(1);
      for (let i = 0; i < 300 && Drama.locked; i++) d.step(1);
      window.go = (n, st) => { for (let i = 0; i < n; i++) { if (st && !Drama.locked) f.setBowser(st); d.step(1); Characters.speaker(Dialogue.speaker); Characters.update(1 / 60); } };
      window.shot = () => { P.invuln = 0; player.visible = true; renderer.render(scene, camera); const i = renderer.info.render; return [renderer.domElement.toDataURL("image/png"), i.calls, i.triangles]; };
      window.free = who => { const i = f.layout.cages.findIndex(c => c.who === who), c = f.layout.cages[i], ds = c.s - 103, D = Math.hypot(ds, c.l), s = c.s - ds / D * 2.6, l = c.l - c.l / D * 2.6; f.setBowser("dazed"); d.setInvuln(9); d.place(s, l, f.terrainH(s, l) + 0.05); go(5, "dazed"); f.free(i); };
    });
    const add = async (r, text) => { console.log(text.padEnd(28), JSON.stringify({ calls: r[1], triangles: r[2] })); tiles.push({ text, png: Buffer.from(r[0].split(",")[1], "base64") }); };
    for (const who of ["dk", "luigi", "toad", "yoshi"]) {
      const r = await ev(who => {
        free(who); for (let i = 0; i < 400 && !(Mates.meeting && Mates.meeting.t > 0.5); i++) { d.setInvuln(9); go(1, "dazed"); }
        const a = f.models()[who].getWorldPosition(new V()), m = a.clone().add(P.pos).multiplyScalar(0.5).addScaledVector(P.up, 1), side = new V().crossVectors(P.up, a.sub(P.pos).normalize()).normalize();
        camera.position.copy(m).addScaledVector(side, 3.4).addScaledVector(P.up, 0.4); camera.up.copy(P.up); camera.lookAt(m); camera.updateMatrixWorld();
        const s = shot(); for (let i = 0; i < 60; i++) { d.setInvuln(9); go(1, "dazed"); } return s;
      }, who);
      await add(r, "out of the cage: " + who);
    }
    await ev(() => { for (let i = 0; i < 60 * 20 && !(f.delivered && f.slabsUp === 3 && !Drama.locked); i++) { d.setInvuln(2); if (!f.final) f.setBowser("dazed"); d.step(1); } });
    for (const [text, run] of [
      ["quiet", () => { d.place(92, 0, f.terrainH(92, 0) + 0.05); P.health = 3; d.camDir.copy(f.worldPos(103, 0, 0).sub(f.worldPos(92, 0, 0)).normalize()); for (let i = 0; i < 5; i++) { d.setInvuln(2); go(50, "idle"); } }],
      ["the last heart, he crouches", () => { P.health = 1; for (let k = 0; k < 4; k++) { f.setBowser("crouch"); for (let i = 0; i < 50; i++) { d.setInvuln(2); go(1); } } }],
      ["running", () => { P.health = 3; d.setInvuln(9); d.keys.KeyA = true; go(70, "idle"); d.keys.KeyA = false; }],
      ["after a wound", () => { go(200, "idle"); d.setInvuln(0); P.health = 3; hurtWind(P.face.clone().negate(), "impact"); for (let i = 0; i < 500 && !(Mates.meeting && Mates.meeting.t > 0.8); i++) go(1, "idle"); }]
    ]) { await ev(run); await add(await ev(() => shot()), text); }
    const cols = 4, rows = Math.ceil(tiles.length / cols), comp = [];
    tiles.forEach((t, i) => { const left = (i % cols) * (W + 6), top = Math.floor(i / cols) * (HH + 26);
      comp.push({ input: t.png, left, top: top + 22 }, { input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="22"><text x="6" y="16" font-family="sans-serif" font-size="14" fill="#fff">${t.text}</text></svg>`), left, top }); });
    const out = path.join(__dirname, "..", "docs", "frames", "mates-" + label + ".jpg");
    const big = await sharp({ create: { width: cols * (W + 6), height: rows * (HH + 26), channels: 3, background: "#111" } }).composite(comp).png().toBuffer();
    await sharp(big).resize(1900).jpeg({ quality: 82 }).toFile(out);
    console.log("sheet", out, h.errors.slice(0, 2));
  } finally { await h.close(); }
})();
