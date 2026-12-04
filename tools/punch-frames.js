"use strict";
// Frame-by-frame capture of the hero's punch from the real game, from four
// cameras at once: profile from the punching side, three-quarter front from
// the lead side, top view (shows hip and chest rotation), and a close-up of
// the fist. Each frame is one 2x2 sheet; a slow-motion GIF is built from them.
//
//   node tools/punch-frames.js [power|normal|uppercut|combo] [label] [--gif] [--quick] [--feet] [--luigi]
// combo: three taps, the cross, the hook and the kick (issue #90).
// --luigi: Luigi on foot on star 3 (the character built in code, js/characters.js strike).
// --quick keeps every fourth frame; --feet puts a low camera on the shoes instead of the fist.
//
// Output: tools/out/punch-frames/<label>/<style>-NNN.png (+ <style>.gif)
// The strike is stepped at 1/120 s so the GIF can be played at a quarter speed.
const H = require("./harness");
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const STYLES = ["power", "normal", "uppercut", "combo"];
const style = STYLES.find(s => process.argv.includes(s)) || "power";
const label = process.argv.slice(2).find(a => !a.startsWith("--") && !STYLES.includes(a)) || "current";
const SIZE = 720;

(async () => {
  const h = await H.open({ play: false, query: "?fx=-drama&q=medium", viewport: { width: SIZE, height: SIZE } });
  const dir = path.join(H.OUT, "punch-frames", label);
  fs.mkdirSync(dir, { recursive: true });
  for (const f of fs.readdirSync(dir)) if (f.startsWith(style)) fs.unlinkSync(path.join(dir, f));
  try {
    const p = h.page;
    const luigi = process.argv.includes("--luigi");
    const star = style === "uppercut" ? 3 : luigi ? 2 : 1;
    await p.evaluate(star => { window.goToStar(star); window.__dbg.pause = true; }, star);
    await p.waitForFunction(() => window.__dbg.ready);
    await p.evaluate(([star, luigi]) => {
      const d = window.__dbg;
      d.P.hasPower = true;
      if (star === 3) d.FurnaceMoon.debug.state.shieldT = 30;
      d.place(star === 3 ? 5 : star === 2 ? 8 : 12, 0, .05); d.step(20);
      hint("", 1);
      for (const id of ["hud", "hint", "toast", "stickBase", "jumpBtn", "punchBtn"]) {
        const el = document.getElementById(id); if (el) el.style.visibility = "hidden";
      }
      // Fix the frame of reference at the start so the cameras do not follow the lunge.
      const b = player.userData.bones, up = d.P.up.clone(), face = d.P.face.clone().normalize();
      const l = new THREE.Vector3(), r = new THREE.Vector3();
      b.ArmL_018.getWorldPosition(l); b.ArmR_026.getWorldPosition(r);
      const right = r.sub(l); right.addScaledVector(up, -right.dot(up)).normalize();
      if (luigi) right.negate();          // Luigi punches with the other hand (the mirrored cross)
      // The cameras follow the hero's position but keep the starting orientation.
      window.punchFrame = FEET => {
        const cam = camera, W = renderer.domElement.clientWidth, Hh = renderer.domElement.clientHeight, w = W / 2, hh = Hh / 2;
        const hand = new THREE.Vector3(); b.HandR_028.getWorldPosition(hand);
        if (luigi) hand.copy(d.P.pos).addScaledVector(up, 1.25).addScaledVector(face, .45).addScaledVector(right, .2);
        const feet = d.P.pos.clone().addScaledVector(up, .2);
        const aim = d.P.pos.clone().addScaledVector(up, .72).addScaledVector(face, .2);
        const fov = cam.fov, aspect = cam.aspect;
        cam.aspect = w / hh;
        renderer.setScissorTest(true);
        const views = [
          [0, hh, () => cam.position.copy(aim).addScaledVector(right, 2.6).addScaledVector(face, -.15).addScaledVector(up, .25), up, aim, 40],
          [w, hh, () => cam.position.copy(aim).addScaledVector(face, 2.1).addScaledVector(right, -1.5).addScaledVector(up, .45), up, aim, 40],
          [0, 0, () => cam.position.copy(aim).addScaledVector(up, 1.5).addScaledVector(face, -2.3).addScaledVector(right, .5), up, aim, 40],
          FEET ? [w, 0, () => cam.position.copy(feet).addScaledVector(right, 1.2).addScaledVector(face, .5).addScaledVector(up, .12), up, feet, 40]
            : [w, 0, () => cam.position.copy(hand).addScaledVector(face, .55).addScaledVector(right, .75).addScaledVector(up, .3), up, hand, 38]
        ];
        updatePlanetDetail();
        for (const [x, y, place, u, target, f] of views) {
          place(); cam.up.copy(u); cam.lookAt(target); cam.fov = f; cam.updateProjectionMatrix();
          renderer.setViewport(x, y, w, hh); renderer.setScissor(x, y, w, hh);
          renderer.render(scene, cam);
        }
        const png = renderer.domElement.toDataURL("image/png");   // before the game loop draws over it
        renderer.setScissorTest(false); renderer.setViewport(0, 0, W, Hh);
        cam.fov = fov; cam.aspect = aspect; cam.updateProjectionMatrix();
        return png;
      };
      window.punchKey = type => window.dispatchEvent(new KeyboardEvent(type, { code: "KeyJ", key: "j", bubbles: true }));
    }, [star, luigi]);
    let n = 0;
    const quick = process.argv.includes("--quick");
    let tick = 0;
    async function frame(note) {
      tick++;
      if (quick && note !== "idle" && !(tick % 4 === 0)) return;
      const png = await p.evaluate(f => window.punchFrame(f), process.argv.includes("--feet"));
      const t = await p.evaluate(() => { const d = window.__dbg; return { punchT: d.P.punchT, dur: d.P.punchDuration, charge: d.P.charge, hit: d.P.punchHit, style: d.P.punchStyle }; });
      const txt = label + "  " + (note || (t.punchT > 0 ? `${t.style} ${((t.dur - t.punchT) * 1000).toFixed(0)} ms${t.hit ? "  CONTACT" : ""}` : `charge ${(t.charge * 1000).toFixed(0)} ms`));
      const raw = path.join(dir, "_raw.png");
      fs.writeFileSync(raw, Buffer.from(png.split(",")[1], "base64"));
      const outPng = path.join(dir, `${style}-${String(n++).padStart(3, "0")}.png`);
      try { execFileSync("python3", ["-I", "-c", `
import sys
from PIL import Image, ImageDraw
im=Image.open(sys.argv[1]).convert('RGB'); im=im.resize((720,720))
d=ImageDraw.Draw(im)
d.rectangle((0,0,720,18),fill=(0,0,0)); d.text((6,4),sys.argv[3],fill=(255,255,255))
d.line((360,0,360,720),fill=(0,0,0),width=2); d.line((0,360,720,360),fill=(0,0,0),width=2)
for x,y,l in [(6,22,'profile'),(366,22,'3/4 front'),(6,364,'above, from behind'),(366,364,sys.argv[4])]: d.text((x,y),l,fill=(255,255,0))
im.save(sys.argv[2])`, raw, outPng, txt, process.argv.includes("--feet") ? "feet" : "fist"], { stdio: "pipe" }); }
      catch (e) { fs.copyFileSync(raw, outPng); }   // no Pillow: keep the frame without captions
    }
    await frame("idle");
    if (style === "power") {
      await p.evaluate(() => window.punchKey("keydown"));
      for (let i = 0; i < 12; i++) { await p.evaluate(() => window.__dbg.step(3)); await frame(); }
      for (let i = 0; i < 4; i++) await frame();         // hold on the full charge
      await p.evaluate(() => window.punchKey("keyup"));
    } else if (style === "normal") {
      await p.evaluate(() => { window.punchKey("keydown"); window.__dbg.step(1, 1 / 120); window.punchKey("keyup"); });
    } else if (style === "combo") {
      // the cross, then two taps while it runs: the hook and the kick take over in turn
      await p.evaluate(() => { window.punchKey("keydown"); window.__dbg.step(1, 1 / 120); window.punchKey("keyup"); });
      for (let i = 0; i < 112; i++) {
        if (i === 10 || i === 40) await p.evaluate(() => { window.punchKey("keydown"); window.__dbg.step(1, 1 / 120); window.punchKey("keyup"); });
        else await p.evaluate(() => window.__dbg.step(1, 1 / 120));
        await frame();
      }
    } else {
      await p.evaluate(() => { const d = window.__dbg, k = window.punchKey; k("keydown"); d.step(1); k("keyup"); d.step(4); k("keydown"); });
      await p.evaluate(() => window.punchKey("keyup"));
    }
    const steps = style === "uppercut" ? 92 : style === "combo" ? 0 : 48;
    for (let i = 0; i < steps; i++) { await p.evaluate(() => window.__dbg.step(1, 1 / 120)); await frame(); }
    for (let i = 0; i < 4; i++) { await p.evaluate(() => window.__dbg.step(6)); await frame(); }
    if (process.argv.includes("--gif")) {
      const gif = path.join(dir, style + ".gif");
      execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", "12", "-i", path.join(dir, style + "-%03d.png"),
        "-vf", "scale=560:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=bayer", gif]);
      console.log("GIF:", gif);
    }
    console.log("frames:", n, "dir:", dir, "browser errors:", h.errors);
    if (h.errors.length) process.exitCode = 1;
  } finally { await h.close(); }
})().catch(e => { console.error(e); process.exit(1); });
