"use strict";
// Frames of Yoshi's tongue on the Ink Swamp (star 3): the rider faces a low coin five steps
// ahead (or, with --root, one behind a hollow root) and sticks out the tongue. Each frame is a 2x2 sheet: profile, three-quarter
// front, a close-up of the snout, and the player's own camera.
//
//   node tools/tongue-frames.js [label] [--root] [--code]
//   --code: the dinosaur built in code instead of the installed model
// Output: tools/out/tongue-frames/<label>/tongue-NN.png and a contact sheet sheet.png
const H = require("./harness");
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const label = process.argv.slice(2).find(a => !a.startsWith("--")) || "current";
const SIZE = 720;

(async () => {
  const h = await H.open({ play: false, query: "?fx=-drama&q=medium" + (process.argv.includes("--code") ? "&models=code" : ""), viewport: { width: SIZE, height: SIZE } });
  const dir = path.join(H.OUT, "tongue-frames", label);
  fs.mkdirSync(dir, { recursive: true });
  for (const f of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir, f));
  try {
    const p = h.page;
    await p.evaluate(() => { window.goToStar(3); });
    await p.waitForFunction(() => window.__dbg.ready);
    await p.evaluate(o => { window.__root = o; }, process.argv.includes("--root"));
    const info = await p.evaluate(() => {
      const d = window.__dbg; d.goTo(2); d.step(30);
      const sw = d.InkSwamp.debug;
      sw.skipIntro();
      for (let i = 0; i < 120 && Drama.locked; i++) d.step(1);
      d.place(5.5, -3, 0.2); d.keys.KeyW = true; d.step(40); d.keys.KeyW = false;
      for (let i = 0; i < 110 && Drama.locked; i++) d.step(1);
      const L = sw.layout, root = L.roots[1];
      // default: a low coin in the open (s 108, l 3.5) five steps ahead; --root: the coin behind a hollow root
      const ROOT = window.__root, s0 = ROOT ? root.s : 108, l0 = ROOT ? 3.2 : -1.5, l1 = ROOT ? 9.1 : 3.5;
      d.place(s0, l0, 0.2); d.step(10);
      const a = sw.worldPos(s0, l0, 0.2), b = sw.worldPos(s0, l1, 0.2);
      d.P.face.copy(b.sub(a)).normalize(); d.camDir.copy(d.P.face); d.step(4);
      window.__dbg.pause = true;
      hint("", 1);
      for (const id of ["hud", "hint", "toast", "stickBase", "jumpBtn", "punchBtn"]) {
        const el = document.getElementById(id); if (el) el.style.visibility = "hidden";
      }
      const up = d.P.up.clone(), face = d.P.face.clone().normalize();
      const right = new THREE.Vector3().crossVectors(face, up).normalize();
      window.tongueFrame = () => {
        const cam = camera, W = renderer.domElement.clientWidth, Hh = renderer.domElement.clientHeight, w = W / 2, hh = Hh / 2;
        const head = d.P.pos.clone().addScaledVector(up, 1.2).addScaledVector(face, 2.4);
        const snout = d.P.pos.clone().addScaledVector(up, 1.2).addScaledVector(face, 0.9);
        const fov = cam.fov, aspect = cam.aspect, cp = cam.position.clone(), cu = cam.up.clone(), cq = cam.quaternion.clone();
        cam.aspect = w / hh;
        renderer.setScissorTest(true);
        const views = [
          [0, hh, () => cam.position.copy(head).addScaledVector(right, -6.5).addScaledVector(up, 0.5), head, 50],
          [w, hh, () => cam.position.copy(head).addScaledVector(face, 4.5).addScaledVector(right, -3).addScaledVector(up, 1.2), head, 50],
          [0, 0, () => cam.position.copy(snout).addScaledVector(right, -2.4).addScaledVector(face, 0.4).addScaledVector(up, 0.2), snout, 40],
          [w, 0, () => { cam.position.copy(cp); }, null, fov]
        ];
        updatePlanetDetail();
        for (const [x, y, place, target, f] of views) {
          place(); cam.fov = f;
          if (target) { cam.up.copy(up); cam.lookAt(target); } else { cam.up.copy(cu); cam.quaternion.copy(cq); }
          cam.updateProjectionMatrix();
          renderer.setViewport(x, y, w, hh); renderer.setScissor(x, y, w, hh);
          renderer.render(scene, cam);
        }
        const png = renderer.domElement.toDataURL("image/png");
        renderer.setScissorTest(false); renderer.setViewport(0, 0, W, Hh);
        cam.position.copy(cp); cam.up.copy(cu); cam.quaternion.copy(cq);
        cam.fov = fov; cam.aspect = aspect; cam.updateProjectionMatrix();
        return png;
      };
      return { mounted: sw.mounted, coins: sw.coins };
    });
    let n = 0;
    async function frame(note) {
      const png = await p.evaluate(() => window.tongueFrame());
      const t = await p.evaluate(() => ({ punchT: window.__dbg.P.punchT, coins: window.__dbg.InkSwamp.debug.coins }));
      const txt = `${label}  ${note || ""}  punchT ${(t.punchT * 1000).toFixed(0)} ms  coins ${t.coins}`;
      const raw = path.join(dir, "_raw.png");
      fs.writeFileSync(raw, Buffer.from(png.split(",")[1], "base64"));
      const out = path.join(dir, `tongue-${String(n++).padStart(2, "0")}.png`);
      try { execFileSync("python3", ["-I", "-c", `
import sys
from PIL import Image, ImageDraw
im=Image.open(sys.argv[1]).convert('RGB'); im=im.resize((720,720))
d=ImageDraw.Draw(im)
d.rectangle((0,0,720,18),fill=(0,0,0)); d.text((6,4),sys.argv[3],fill=(255,255,255))
d.line((360,0,360,720),fill=(0,0,0),width=2); d.line((0,360,720,360),fill=(0,0,0),width=2)
im.save(sys.argv[2])`, raw, out, txt], { stdio: "pipe" }); }
      catch (e) { fs.copyFileSync(raw, out); }
      fs.unlinkSync(raw);
    }
    await frame("idle");
    await p.evaluate(() => window.__dbg.punch());
    for (let i = 0; i < 16; i++) { await p.evaluate(() => window.__dbg.step(1, 1 / 40)); await frame(); }
    // a contact sheet of the strike
    try { execFileSync("python3", ["-I", "-c", `
import sys, glob
from PIL import Image
fs=sorted(glob.glob(sys.argv[1]+'/tongue-*.png'))
ims=[Image.open(f).resize((360,360)) for f in fs]
cols=6; rows=(len(ims)+cols-1)//cols
s=Image.new('RGB',(cols*360,rows*360))
for i,im in enumerate(ims): s.paste(im,((i%cols)*360,(i//cols)*360))
s.save(sys.argv[1]+'/sheet.png')`, dir], { stdio: "pipe" }); } catch (e) {}
    console.log("setup:", info, "frames:", n, "dir:", dir, "browser errors:", h.errors);
    if (h.errors.length) process.exitCode = 1;
  } finally { await h.close(); }
})().catch(e => { console.error(e); process.exit(1); });
