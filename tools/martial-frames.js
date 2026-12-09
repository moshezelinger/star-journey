"use strict";
// The two five-move combos for review (issue #114): a sheet of the ten moves at their moment of
// impact with a Hebrew label, and a GIF of each combo at half speed. On Wind Gardens, where they
// are earned, the camera beside the hero as in martial-check --shots.
//   node tools/martial-frames.js <label>
//     -> docs/frames/martial/<label>-sheet.png, <label>-ember.gif, <label>-cyclone.gif
// It also prints, at the high roundhouse's impact, how high the kicking shoe is against the head
// and how far the support foot has turned.
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const H = require("./harness");

const label = process.argv[2] || "now";
// --post: in front of the straw training post on Wind Gardens, so every blow lands and the whole
// combination runs in slow motion after the first one (issue #114); the GIF shows it at its pace
const POST = process.argv.includes("--post");
const OUT = path.join(__dirname, "out", "martial-" + label);
const DOCS = path.join(__dirname, "..", "docs", "frames", "martial");
const NAMES = {
  "Reverse punch": "אגרוף נגדי", "High roundhouse": "בעיטה סיבובית גבוהה", "Turning back kick": "בעיטה אחורית בסיבוב",
  "Jump switch kick": "בעיטה בקפיצה עם החלפת רגל", "Rising punch": "אגרוף עולה",
  "Tornado kick": "בעיטת טורנדו", "Rising crescent": "בעיטת חצי סהר עולה",
  "Aerial corkscrew": "סיבוב בורג באוויר", "Recovery cross": "אגרוף ישר בסיום"
};
const SIZE = 300;

(async () => {
  fs.rmSync(OUT, { recursive: true, force: true });   // no frames left from an earlier run in the GIF
  fs.mkdirSync(OUT, { recursive: true });
  fs.mkdirSync(DOCS, { recursive: true });
  const h = await H.open({ query: "?q=low", viewport: { width: 640, height: 480 } });
  const clip = { x: 320 - SIZE / 2, y: 240 - SIZE / 2, width: SIZE, height: SIZE };
  const contacts = [], measures = {};
  try {
    const { page } = h;
    await page.evaluate(() => {
      const d = __dbg, W = d.WindGardens.debug;
      d.grant();
      // on the path (no tree within 5 units of it), the overlays hidden: only the 3D view
      window.mfStage = post => {
        d.WindGardens.reset(); W.enemies.goomba.dead = true;
        if (post) d.place(24.4, -5, W.terrainH(24.4, -5) + .05); else d.place(-6, 0, W.terrainH(-6, 0) + .2);
        d.step(30); hintOff(); d.DayCycle.setMoment("noon"); d.SlowMo.clear();
      };
      const css = document.createElement("style");
      css.textContent = "body > *:not(canvas) { visibility: hidden !important; }";
      document.head.appendChild(css);
      window.mfKey = code => document.body.dispatchEvent(new KeyboardEvent("keydown", { code, bubbles: true }));
      // the camera beside the hero, as in martial-check --shots; renders the frame
      window.mfShot = () => {
        const at = P.pos.clone().addScaledVector(P.up, .64);
        camera.position.copy(at).addScaledVector(P.face, 2.3)
          .addScaledVector(new THREE.Vector3().crossVectors(P.up, P.face), 3.6).addScaledVector(P.up, .67);
        camera.up.copy(P.up); camera.lookAt(at); camera.updateMatrixWorld(true);
        renderer.render(scene, camera);
      };
      // in the hero's own frame: height over his feet's ground, and sideways (+ his left)
      window.mfLocal = name => {
        const b = player.userData.bones[name], v = new THREE.Vector3();
        player.updateMatrixWorld(true); b.getWorldPosition(v);
        return player.worldToLocal(v);
      };
    });
    for (const [name, code] of [["ember", "KeyX"], ["cyclone", "KeyC"]]) {
      await page.evaluate(([code, post]) => { mfStage(post); mfKey(code); __dbg.step(1); }, [code, POST]);
      const seen = new Set();
      const sway = [];
      let frame = 0, gifFrames = 0, startYaw = null;
      for (let i = 0; i < 1500; i++) {
        const s = await page.evaluate(() => {
          if (!martial) return null;
          const m = martial, out = { move: m.move.name, time: m.time, hit: m.hit, limb: m.move.limb };
          if (m.move.name === "High roundhouse") {
            const foot = mfLocal("FootR_08"), head = mfLocal("Head_011"), support = player.userData.bones.FootL_05;
            const toe = new THREE.Vector3(0, -1, 0).transformDirection(support.matrixWorld);
            out.round = { foot: foot.y, head: head.y, toeYaw: Math.atan2(toe.dot(new THREE.Vector3().crossVectors(P.up, P.face)), toe.dot(P.face)) };
          }
          if (m.move.name === "Ginga feint") out.hips = mfLocal("LegL_03").add(mfLocal("LegR_06")).multiplyScalar(.5).x;
          return out;
        });
        if (!s) break;
        if (s.round && !measures.roundStart) measures.roundStart = s.round.toeYaw;
        if (s.hips !== undefined) sway.push(s.hips);
        const featured = s.limb ? s.hit : s.time >= .24;
        if (featured && !seen.has(s.move)) {
          seen.add(s.move);
          await page.evaluate(() => mfShot());
          const file = path.join(OUT, name + "-contact-" + seen.size + ".png");
          await page.screenshot({ path: file, clip });
          contacts.push({ combo: name, move: s.move, file });
          if (s.round) measures.roundhouse = { footOverHead: +(s.round.foot - s.round.head).toFixed(3), foot: +s.round.foot.toFixed(3), head: +s.round.head.toFixed(3), supportTurn: +(s.round.toeYaw - measures.roundStart).toFixed(2) };
        }
        if (i % (POST ? 4 : 2) === 0) {   // --post: real time, the slow motion as the player sees it
          await page.evaluate(() => mfShot());
          await page.screenshot({ path: path.join(OUT, name + "-gif-" + String(gifFrames++).padStart(3, "0") + ".png"), clip });
        }
        await page.evaluate(() => __dbg.step(1));
        frame++;
      }
      if (name === "cyclone" && sway.length) {
        // the sides it rocks to: each stretch past 0.08 to one side counts once
        const sides = [];
        for (const x of sway) if (Math.abs(x) > .08 && Math.sign(x) !== sides[sides.length - 1]) sides.push(Math.sign(x));
        measures.ginga = { left: +Math.max(...sway).toFixed(3), right: +Math.min(...sway).toFixed(3), sides: sides.length, frames: sway.length };
      }
      console.log(name, "frames", frame, "gif frames", gifFrames, "moves", [...seen].join(", "));
    }
    if (h.errors.length) console.log("page errors:", h.errors);
  } finally {
    await h.close();
  }
  console.log("measures", JSON.stringify(measures));
  fs.writeFileSync(path.join(OUT, "measures.json"), JSON.stringify(measures, null, 1));

  // the sheet: a plain page with the ten frames and their Hebrew names
  const h2 = await H.open({ play: false, viewport: { width: 5 * 310 + 20, height: 2 * 350 + 90 } });
  try {
    const cells = contacts.map((c, k) => `<figure><img src="data:image/png;base64,${fs.readFileSync(c.file).toString("base64")}"><figcaption>${k % 5 + 1}. ${NAMES[c.move] || c.move}</figcaption></figure>`);
    await h2.page.setContent(`<!doctype html><html dir="rtl"><head><meta charset="utf-8"><style>
      body{margin:0;background:#1b1f2a;color:#fff;font-family:"DejaVu Sans",sans-serif;padding:10px}
      h1{font-size:20px;margin:4px 0 10px;text-align:center} h2{font-size:16px;margin:6px 0;color:#ffd794}
      .row{display:flex;gap:10px} figure{margin:0;width:300px} img{width:300px;height:300px;display:block;border-radius:6px}
      figcaption{text-align:center;font-size:14px;padding:4px 0}</style></head><body>
      <h1>הקומבואים ברגע הפגיעה (${label})</h1>
      <h2>גחלת (X)</h2><div class="row">${cells.slice(0, 5).join("")}</div>
      <h2>ציקלון (C)</h2><div class="row">${cells.slice(5).join("")}</div></body></html>`);
    await h2.page.screenshot({ path: path.join(DOCS, label + "-sheet.png"), fullPage: true });
  } finally {
    await h2.close();
  }
  // the GIFs at half speed: a frame every 2 game steps (1/30 s of play), shown for 1/15 s
  execFileSync("python3", ["-I", "-c", `
import glob, sys
from PIL import Image
out, src = sys.argv[1], sys.argv[2]
for name in ("ember", "cyclone"):
    files = sorted(glob.glob(src + "/" + name + "-gif-*.png"))
    rgb = [Image.open(f).convert("RGB") for f in files]
    # one palette for the whole GIF, from a strip of every fourth frame, so colours do not flicker
    strip = Image.new("RGB", (rgb[0].width * len(rgb[::4]), rgb[0].height))
    for k, im in enumerate(rgb[::4]): strip.paste(im, (k * im.width, 0))
    pal = strip.quantize(colors=96, method=Image.Quantize.MEDIANCUT)
    frames = [im.quantize(palette=pal, dither=Image.Dither.NONE) for im in rgb]
    frames[0].save(out + "-" + name + ".gif", save_all=True, append_images=frames[1:], duration=67, loop=0, optimize=True)
`, path.join(DOCS, label), OUT]);
  console.log("wrote", path.join("docs/frames/martial", label + "-sheet.png"), "and two GIFs");
})().catch(e => { console.error(e); process.exitCode = 1; });
