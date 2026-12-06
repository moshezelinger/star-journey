"use strict";
// A video of the gestures and behaviour (issue #92), captured from the game frame by frame at its
// real pace: the opening, the flight out of star 2 with the young villain's ambush (through the
// game's camera, then again from a camera close to the hero), the short scenes inside the levels
// (star 1: the brother found; star 2: the big ape freed; star 4: a cage bursts; at half speed,
// labelled on screen), and the homecoming. The game runs on Playwright's fake clock; each video
// frame moves it on 1/30 s (two of the game's own frames; one at half speed) and takes a
// screenshot, so a slow software renderer does not slow the film down. Next is pressed 0.8 s
// after each line has been typed and read.
//   node tools/gesture-video.js [--quick]   -> docs/video/gestures.mp4 (--quick: the first 12 s of each part)
// No sound: the headless browser plays none, so the film is silent.
const H = require("./harness");
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const FPS = 30, W = 960, HGT = 540;
const quick = process.argv.includes("--quick");
const dir = path.join(H.OUT, "gesture-video");
const out = path.join(H.ROOT, "docs", "video", "gestures.mp4");

(async () => {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const h = await H.open({ play: false, clock: true, viewport: { width: W, height: HGT } });
  const { page } = h;
  const ev = (fn, arg) => page.evaluate(fn, arg);
  let n = 0, waitT = 0, slow = 1;
  // one video frame: Next when the scene has waited 0.8 s, then 1/30 s of the game, then a picture
  const frame = async () => {
    const waiting = await ev(() => window.__dbg.state === "STORY" && window.__dbg.Story.waiting);
    waitT = waiting ? waitT + 1 / FPS : 0;
    if (waitT > 0.8) { await ev(() => window.__dbg.Story.next()); waitT = 0; }
    await page.clock.runFor(1000 / FPS / slow);
    await page.screenshot({ path: path.join(dir, String(n++).padStart(5, "0") + ".jpg"), type: "jpeg", quality: 92 });
  };
  const film = async (until, most, arg) => {
    const start = n;
    while (n - start < (quick ? 12 * FPS : most * FPS) && !(await ev(until, arg))) await frame();
  };
  const hold = async (s) => { for (let i = 0; i < s * FPS; i++) await frame(); };
  // a caption at the top of the picture, in Hebrew (empty: none)
  const label = (text) => ev(text => {
    let l = document.getElementById("videoLabel");
    if (!l) {
      l = document.createElement("div"); l.id = "videoLabel"; l.dir = "rtl";
      l.style.cssText = "position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:99;padding:6px 14px;border-radius:8px;background:rgba(0,0,0,.6);color:#fff;font:600 18px sans-serif";
      document.body.appendChild(l);
    }
    l.textContent = text; l.style.display = text ? "" : "none";
  }, text);

  await page.waitForFunction(() => window.__dbg && window.__dbg.state === "MENU", null, { timeout: 30000 });
  try { await page.waitForFunction(() => window.__dbg.ready, null, { timeout: 20000 }); } catch (e) { h.errors.push("hero GLB did not report ready"); }
  // (no voice in the headless browser: the lines are typed with their beeps, as with Sound on and no speech)
  await ev(() => { Object.defineProperty(window, "speechSynthesis", { configurable: true, value: null }); });
  await page.clock.pauseAt(await ev(() => Date.now() + 1000));

  // 1. the opening, from Play to the hero standing on Wind Gardens
  await page.click("#playBtn");
  await film(() => window.__dbg.state !== "STORY", 120);
  await hold(1.5);
  console.log("opening ends at frame", n);

  // 2. the flight out of star 2: the launch, the young villain's ambush, the landing on star 3,
  // first through the game's own camera, then again from a camera close to the hero (labelled
  // on screen: the game's camera is too far to see his arms)
  const launch = () => ev(() => {
    __dbg.goTo(1);
    P.painted = false;
    P.pos.copy(active.center).addScaledVector(active.exitDir, active.radius + 1);
    startTransition(2);
  });
  await launch();
  await film(() => window.__dbg.state !== "PLANET_TRANSITION", 40);
  await hold(1.5);
  console.log("flight ends at frame", n);
  await label("אותה טיסה ממצלמה קרובה (לא המצלמה של המשחק)");
  await ev(() => {
    // the close camera is set just for the picture and put back, so the game's flight camera
    // goes on from where it was
    const render = renderer.render, V = THREE.Vector3, keep = { p: new V(), q: new THREE.Quaternion(), u: new V() };
    renderer.render = function (sc, cam) {
      if (state !== S.TRANSITION) return render.call(this, sc, cam);
      keep.p.copy(cam.position); keep.q.copy(cam.quaternion); keep.u.copy(cam.up);
      player.updateMatrixWorld(true);
      cam.position.copy(player.localToWorld(new V(-1.7, 1.3, 2.7)));
      cam.up.set(0, 1, 0).transformDirection(player.matrixWorld);
      cam.lookAt(player.localToWorld(new V(0, 0.8, 0.3)));
      render.call(this, sc, cam);
      cam.position.copy(keep.p); cam.quaternion.copy(keep.q); cam.up.copy(keep.u);
    };
    window.__closeCamOff = () => { renderer.render = render; };
  });
  await launch();
  await film(() => window.__dbg.state !== "PLANET_TRANSITION", 40);
  await hold(0.5);
  await ev(() => window.__closeCamOff());
  await label("");
  console.log("close flight ends at frame", n);

  // 3. the short scenes inside the levels: each set up with the game's debug steps until it
  // starts, then filmed at half speed, and a second after it. Through the scene's own camera,
  // except where close is given: a camera before the hero, labelled (the brother found: the
  // game's shot is wide, the hero's wave too small to see)
  const scene = async (text, id, setup, close) => {
    await ev(() => typeof Dialogue !== "undefined" && Dialogue.clear());     // (a line left over from a cut opening)
    await ev(setup);
    await label(text);
    if (close) await ev(() => {
      const render = renderer.render, V = THREE.Vector3, keep = { p: new V(), q: new THREE.Quaternion(), u: new V() };
      renderer.render = function (sc, cam) {
        if (state !== S.PLAYING) return render.call(this, sc, cam);
        keep.p.copy(cam.position); keep.q.copy(cam.quaternion); keep.u.copy(cam.up);
        player.updateMatrixWorld(true);
        cam.position.copy(player.localToWorld(new V(1.2, 1.4, 3.2)));
        cam.up.set(0, 1, 0).transformDirection(player.matrixWorld);
        cam.lookAt(player.localToWorld(new V(-0.4, 1.0, 0)));
        render.call(this, sc, cam);
        cam.position.copy(keep.p); cam.quaternion.copy(keep.q); cam.up.copy(keep.u);
      };
      window.__closeCamOff = () => { renderer.render = render; };
    });
    slow = 2;
    await film(id => !(Drama.id || "").startsWith(id), 5, id);
    await hold(1);
    slow = 1;
    if (close) await ev(() => window.__closeCamOff());
    await label("");
  };
  await scene("כוכב 1: האח נמצא, והגיבור מנפנף לו (הילוך איטי, מצלמה קרובה שאינה של המשחק)", "brother-found", () => {
    const d = window.__dbg; d.goTo(0); d.step(20); const wg = d.WindGardens.debug; d.WindGardens.reset(); d.health = 3;
    const lp = wg.coordsOf(wg.leverPos()); d.place(lp.s - 1.9, lp.l, 0.3); d.step(30); d.setInvuln(99); wg.setBladeAngle(Math.PI - 0.13); d.punch(); d.step(120);
    const b = wg.coordsOf(wg.bladeBase()); d.place(b.s - 1.5, b.l, 0.3); d.step(60);
    for (let i = 0; i < 60 * 8 && Drama.id !== "brother-found"; i++) d.step(1);
  }, true);
  await scene("כוכב 2: הקוף הגדול משתחרר ומתופף על החזה (הילוך איטי)", "mine-rescue", () => {
    const d = window.__dbg; d.goTo(1); d.step(20); const bm = d.BasaltMines.debug;
    d.BasaltMines.reset(); d.P.hasPower = true; d.health = 3; d.setInvuln(0); bm.luigiReady(); bm.setSwitch(true);
    d.place(109.9, 0, 9.05, true); d.step(10); d.powerPunch(); d.step(24); d.place(104, 7, 9.05); d.step(1);
    for (let i = 0; i < 60 * 25 && Drama.id !== "mine-rescue"; i++) { d.setInvuln(2); d.step(1); }
  });
  await scene("כוכב 4: כלוב נשבר, והקוף הגדול פונה לגיבור ומתופף (הילוך איטי)", "cage-", () => {
    const d = window.__dbg; window.goToStar(3); d.step(30); const f = d.FurnaceMoon.debug;
    ui.fade.style.transition = "none"; ui.fade.classList.remove("on"); void ui.fade.offsetWidth; ui.fade.style.transition = "";   // (no black fade: the clock is held)
    d.FurnaceMoon.reset(); f.skipToBowser(); d.place(86, 0, 0.2);
    for (let i = 0; i < 60 * 16 && !(f.state.capture && f.state.capture.i === 1 && Drama.id === "boss-capture"); i++) d.step(1);
    Drama.dismiss(); d.step(200);
    const L = f.layout, cg = L.cages[1]; d.health = 3;
    const bw0 = f.bowser, toS = bw0.s - cg.s, toL = bw0.l - cg.l, n = Math.hypot(toS, toL) || 1;
    const ps = cg.s + toS / n * 2.6, pl = cg.l + toL / n * 2.6;
    for (let k = 0; k < 600 && f.bowser.state !== "idle"; k++) { d.setInvuln(2); d.step(1); }
    f.setBowser("snort"); let cracked = false;
    for (let k = 0; k < 60 * 6 && !cracked; k++) { d.setInvuln(2); if (f.bowser.state === "snort") d.place(ps, pl, f.terrainH(ps, pl) + 0.05); else if (f.bowser.state === "charge") d.place(ps - toL / n * 4, pl + toS / n * 4, 0.3); d.step(1); cracked = f.cages[1] === "cracked"; }
    const ns = cg.s + toS / n * 2.2, nl = cg.l + toL / n * 2.2; d.place(ns, nl, f.terrainH(ns, nl) + 0.05); d.step(2);
    d.P.face.copy(f.worldPos(cg.s, cg.l, 0).sub(f.worldPos(ns, nl, 0))).normalize(); d.camDir.copy(d.P.face);
    d.powerPunch(); for (let k = 0; k < 60 && !(Drama.id || "").startsWith("cage-"); k++) { d.setInvuln(2); d.step(1); }
  });
  console.log("level scenes end at frame", n);

  // 4. the homecoming, from the win to the last goodbye
  await ev(() => { window.goToStar(3); finishJourney(); });
  await film(() => window.__dbg.state === "STORY", 10);
  await film(() => window.__dbg.state !== "STORY", 120);
  await hold(1);
  console.log("homecoming ends at frame", n);

  if (h.errors.length) console.log("page errors:", h.errors);
  await h.close();
  fs.mkdirSync(path.dirname(out), { recursive: true });
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", path.join(dir, "%05d.jpg"),
    "-c:v", "libx264", "-preset", "slow", "-crf", "26", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out]);
  console.log("wrote", path.relative(H.ROOT, out), n, "frames,", (n / FPS).toFixed(1), "s,", (fs.statSync(out).size / 1e6).toFixed(1), "MB");
})();
