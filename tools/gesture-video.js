"use strict";
// A video of the gestures and behaviour (issue #92), captured from the game frame by frame at its
// real pace: the opening, the flight out of star 2 with the young villain's ambush (through the
// game's camera, then again from a camera close to the hero), and the homecoming. The game runs on Playwright's fake clock; each video frame moves it on 1/30 s
// (two of the game's own frames) and takes a screenshot, so a slow software renderer does not
// slow the film down. Next is pressed 0.8 s after each line has been typed and read.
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
  let n = 0, waitT = 0;
  // one video frame: Next when the scene has waited 0.8 s, then 1/30 s of the game, then a picture
  const frame = async () => {
    const waiting = await ev(() => window.__dbg.state === "STORY" && window.__dbg.Story.waiting);
    waitT = waiting ? waitT + 1 / FPS : 0;
    if (waitT > 0.8) { await ev(() => window.__dbg.Story.next()); waitT = 0; }
    await page.clock.runFor(1000 / FPS);
    await page.screenshot({ path: path.join(dir, String(n++).padStart(5, "0") + ".jpg"), type: "jpeg", quality: 92 });
  };
  const film = async (until, most) => {
    const start = n;
    while (n - start < (quick ? 12 * FPS : most * FPS) && !(await ev(until))) await frame();
  };
  const hold = async (s) => { for (let i = 0; i < s * FPS; i++) await frame(); };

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
  await ev(() => {
    const label = document.createElement("div");
    label.id = "videoLabel";
    label.dir = "rtl";
    label.textContent = "אותה טיסה ממצלמה קרובה (לא המצלמה של המשחק)";
    label.style.cssText = "position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:99;padding:6px 14px;border-radius:8px;background:rgba(0,0,0,.6);color:#fff;font:600 18px sans-serif";
    document.body.appendChild(label);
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
    window.__closeCamOff = () => { renderer.render = render; label.remove(); };
  });
  await launch();
  await film(() => window.__dbg.state !== "PLANET_TRANSITION", 40);
  await hold(0.5);
  await ev(() => window.__closeCamOff());
  console.log("close flight ends at frame", n);

  // 3. the homecoming, from the win to the last goodbye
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
