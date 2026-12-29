"use strict";
// The big ape's rescue on star 2, filmed from the running game at its real pace (issues #155, #169):
// from the punch that frees the cart to the big ape at the launch pad, every shot as the player
// sees it. The game runs live on Playwright's fake clock (its own frame loop: the level, the talks,
// the poses, the camera), so what the paused frame tools skip shows here.
//   node tools/rescue-film.js <label> [--video] [--from t] [--to t] [--every s] [--day noon|night|...] [--jobs 3]
//     -> docs/frames/rescue-film/<label>.jpg (a contact sheet, one picture every --every seconds, 0.8)
//        tools/out/rescue-film-<label>/*.jpg and log.json (where everyone and every rock is, each frame)
//        --video: docs/video/rescue-<label>.mp4 (30 frames a second, silent)
//        --from, --to: only this part of the film, in film seconds; --day: the time of day (else as a new
//        journey starts, at night); --jobs: how many browsers share the pictures (each plays the whole film;
//        a video comes from one: two games never breathe and shake alike, and he would tremble between them)
const fs = require("fs");
const path = require("path");
const { execFileSync, spawn } = require("child_process");
const H = require("./harness");

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf("--" + name); return i >= 0 ? Number(args.splice(i, 2)[1]) : def; };
const FROM = opt("from", 0), TO = opt("to", 1e9), EVERY = opt("every", 0.8);
const JOBS = opt("jobs", args.includes("--video") ? 1 : 3), JOB = opt("job", -1);          // --job k: this process draws every JOBS-th picture, from the k-th
const di = args.indexOf("--day"), DAY = di >= 0 ? args.splice(di, 2)[1] : null;
const VIDEO = args.includes("--video");
const LABEL = args.filter(a => !a.startsWith("--"))[0] || "now";
// a picture every 32 ms: exactly two of the game's own frames (its clock ticks every 16), or the motion
// stutters between two frames and three
const FPS = 31.25, W = 960, HGT = 540;
const dir = path.join(H.OUT, "rescue-film-" + LABEL);

// where everything is now (read in the page)
const LOOK = () => {
  const d = window.__dbg, bm = d.BasaltMines.debug, S = bm.state, V = THREE.Vector3;
  const at = o => { const c = bm.coordsOf(o.getWorldPosition(new V())); return [+c.s.toFixed(3), +c.l.toFixed(3), +(o.getWorldPosition(new V()).distanceTo(d.active.center) - d.active.radius - bm.floorH(c.s)).toFixed(3)]; };
  const cam = d.camera, screen = o => { const p = o.getWorldPosition(new V()).addScaledVector(d.P.up, 1.2).project(cam); return [+p.x.toFixed(2), +p.y.toFixed(2), p.z < 1 ? 1 : 0]; };
  return {
    scene: Drama.id, line: S.digTalk === "on" ? S.digLine : null, t: +S.rescueT.toFixed(3), dkState: S.dk.state,
    dk: at(bm.models().dk), luigi: at(bm.luigiG), hero: at(player), onScreen: { luigi: screen(bm.luigiG), hero: screen(player), dk: screen(bm.models().dk) },
    rocks: S.rocks.map(k => [k.state, +k.s.toFixed(3), +k.l.toFixed(3), +(k.h - bm.floorH(k.s)).toFixed(3), +k.roll.toFixed(2)]),
    boulder: [S.boulder.state, +S.boulder.s.toFixed(3), +S.boulder.l.toFixed(3), +S.boulder.h.toFixed(3)]
  };
};

async function play() {
  const h = await H.open({ clock: true, autoTalk: false, viewport: { width: W, height: HGT } });
  const { page } = h, log = [], tiles = [], cost = [];
  const ev = (fn, arg) => page.evaluate(fn, arg);
  try {
    // the junction, the talks before it heard, the switch straight: the hero breaks the block
    await ev((day) => {
      const d = window.__dbg, bm = d.BasaltMines.debug, S = bm.state;
      Object.defineProperty(window, "speechSynthesis", { configurable: true, value: null });
      d.goTo(1); d.step(20); d.BasaltMines.reset(); bm.luigiReady && bm.luigiReady();
      Object.assign(S.talked, { landing: true, wall: true, junction: true, switch: true });
      if (day) d.DayCycle.setMoment(day);
      d.P.hasPower = true; S.switchStraight = true;
      d.place(109.9, 0, 9.05, true); d.step(10); d.powerPunch(); d.step(4);
    }, DAY);
    await page.clock.pauseAt(await ev(() => Date.now() + 15000));     // far enough ahead for a busy machine
    // the game runs every frame, but only the frames that are shot are drawn (the rest just move
    // the matrices the poses read): software rendering is the slow part
    await ev(() => {
      const draw = renderer.render;
      window.__draw = false;
      renderer.render = function (sc, cam) { if (window.__draw || sc !== scene) draw.call(this, sc, cam); else { sc.updateMatrixWorld(); cam.updateMatrixWorld(); } };
      FriendView.render = () => {};
      window.__dbg.pause = false;
    });
    let n = 0, shot = 0, waitT = 0, nextTile = FROM, after = 0;
    for (; n < 240 * FPS && n / FPS < TO; n++) {
      // Next, 0.8 s after a line was typed and read
      const ready = await ev(() => Drama.talking && document.getElementById("storyNext") && document.getElementById("storyNext").classList.contains("on"));
      waitT = ready ? waitT + 1 / FPS : 0;
      if (waitT > 0.8) { await ev(() => Drama.advance()); waitT = 0; }
      const ft = n / FPS, tile = ft >= nextTile, pic = ft >= FROM && (VIDEO || tile), mine = pic && shot % JOBS === Math.max(0, JOB);
      await ev(on => { window.__draw = on; }, mine);
      await page.clock.runFor(32);
      const st = await ev(LOOK);
      log.push(Object.assign({ ft: +ft.toFixed(3) }, st));
      if (pic) {
        const f = path.join(dir, String(shot++).padStart(5, "0") + ".jpg");
        if (mine) { await page.screenshot({ path: f, type: "jpeg", quality: 90 }); cost.push(await ev(() => [renderer.info.render.calls, renderer.info.render.triangles])); }
        if (tile) { tiles.push({ f, ft, st }); nextTile += EVERY; }
      }
      if (st.dkState === "waiting" || (st.dkState === "walk" && (after += 1 / FPS) > 3)) break;
    }
    if (JOB <= 0) fs.writeFileSync(path.join(dir, "log.json"), JSON.stringify(log));
    if (JOB <= 0) fs.writeFileSync(path.join(dir, "tiles.json"), JSON.stringify(tiles));
    if (h.errors.length) console.log("page errors:", h.errors.slice(0, 5));
    // the pictures this process drew: the most draw calls and triangles in one frame (budget: 350 and 350 thousand)
    if (cost.length) console.log("most in a frame:", Math.max(...cost.map(x => x[0])), "draw calls,", Math.round(Math.max(...cost.map(x => x[1])) / 1000) + "k triangles");
    if (JOB <= 0) console.log(LABEL + ":", n, "frames,", (n / FPS).toFixed(1), "s,", tiles.length, "tiles");
  } finally { await h.close(); }
}

(async () => {
  if (JOB >= 0) { await play(); return; }
  let sharp = null;
  try { sharp = require("sharp"); } catch (e) { /* the contact sheet needs sharp */ }
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  await Promise.all(Array.from({ length: JOBS }, (_, k) => new Promise((ok, no) => {
    spawn(process.execPath, [__filename, ...process.argv.slice(2), "--job", String(k)], { stdio: "inherit" }).on("exit", c => c ? no(new Error("job " + k + " ended with " + c)) : ok());
  })));
  const tiles = JSON.parse(fs.readFileSync(path.join(dir, "tiles.json"), "utf8"));
  if (sharp && tiles.length) {
    const TW = 384, TH = 216, cols = 6, rows = Math.ceil(tiles.length / cols);
    const label = (t) => Buffer.from(`<svg width="${TW}" height="22"><rect width="100%" height="100%" fill="#000" opacity="0.6"/><text x="6" y="16" font-family="sans-serif" font-size="14" fill="#fff">${t.ft.toFixed(1)}s  ${t.st.scene || "play"}${t.st.line === null ? "" : " line " + t.st.line}  R=${t.st.t.toFixed(2)}</text></svg>`);
    const out = [];
    for (let i = 0; i < tiles.length; i++) {
      out.push({ input: await sharp(tiles[i].f).resize(TW, TH).toBuffer(), left: (i % cols) * TW, top: Math.floor(i / cols) * TH });
      out.push({ input: label(tiles[i]), left: (i % cols) * TW, top: Math.floor(i / cols) * TH });
    }
    const docs = path.join(H.ROOT, "docs", "frames", "rescue-film");
    fs.mkdirSync(docs, { recursive: true });
    await sharp({ create: { width: TW * cols, height: TH * rows, channels: 3, background: "#000" } }).composite(out).jpeg({ quality: 66 }).toFile(path.join(docs, LABEL + ".jpg"));
    console.log("sheet:", path.join("docs", "frames", "rescue-film", LABEL + ".jpg"));
  }
  if (VIDEO) {
    const mp4 = path.join(H.ROOT, "docs", "video", "rescue-" + LABEL + ".mp4");
    fs.mkdirSync(path.dirname(mp4), { recursive: true });
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", path.join(dir, "%05d.jpg"),
      "-c:v", "libx264", "-preset", "slow", "-crf", "27", "-pix_fmt", "yuv420p", "-movflags", "+faststart", mp4]);
    console.log("video:", path.relative(H.ROOT, mp4), (fs.statSync(mp4).size / 1e6).toFixed(1), "MB");
  }
})();
