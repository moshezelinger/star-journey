"use strict";
// The hero's face shows what he feels (issue #172). The acceptance test, written in the issue:
// - at rest the repainted face is the model's own face (the mean difference under 2 in 255);
// - fear, worry, joy, strain and the others each look different from rest and from one another, on
//   the drawn face and not only in the numbers; in fear and worry the mouth turns down, he never
//   smiles there as he did before;
// - each gesture of a feeling brings its face; in play a blow, a long fall and a hit do too;
// - his mouth moves while his line is said, he blinks, and a change is eased, not a jump;
// - nothing is painted while the face stays the same or the camera is behind him;
// - no draw call and no triangle more than with ?fx=-face; no page errors.
//   node tools/face-check.js
const H = require("./harness");

(async () => {
  const [h, off] = await Promise.all([H.open({ viewport: { width: 320, height: 320 } }), H.open({ viewport: { width: 320, height: 320 }, query: "?fx=-face" })]);
  const c = H.checker("the hero's face");
  const start = page => page.evaluate(() => {
    const d = window.__dbg; d.goTo(0); d.place(20, 0, 0.3); d.step(60); d.DayCycle.setMoment("noon"); d.step(1);
    clock.running = false; P.vel.set(0, 0, 0); P.grounded = true;
    window.before = at => { camera.position.copy(player.localToWorld(new THREE.Vector3(...at))); camera.up.copy(P.up); camera.lookAt(player.localToWorld(new THREE.Vector3(0, 1.2, 0))); camera.updateMatrixWorld(true); };
    window.pose = (g, dt) => { P.vel.set(0, 0, 0); P.grounded = true; P.gesture = g; poseHero(dt || 0, P.up); P.gesture = null; player.updateMatrixWorld(true); };
    window.cost = () => { before([0, 1.3, 3]); pose(null); renderer.info.autoReset = true; renderer.render(scene, camera); return [renderer.info.render.calls, renderer.info.render.triangles]; };
    return cost();
  });
  const [costOn, costOff] = await Promise.all([start(h.page), start(off.page)]);
  const ready = await h.page.evaluate(() => HeroFace.ready);
  c.ok("the face is taken from the model's texture", ready);
  c.ok("no draw call and no triangle more", costOn[0] <= costOff[0] && costOn[1] <= costOff[1], { with: costOn, without: costOff });

  const r = await h.page.evaluate(offMap => {
    const out = {};
    const W = 160, rt = new THREE.WebGLRenderTarget(W, W), px = new Uint8Array(W * W * 4), cam = new THREE.PerspectiveCamera(20, 1, 0.05, 50), light = new THREE.PointLight(0xffffff, 1); scene.add(light);
    const look = () => { cam.up.copy(P.up); cam.position.copy(player.localToWorld(new THREE.Vector3(0.2, 1.15, 2))); cam.lookAt(player.localToWorld(new THREE.Vector3(0, 1.15, 0))); light.position.copy(cam.position); renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, W, W, px); renderer.setRenderTarget(null); return px.slice(); };
    const diff = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 60) n++; return n; };
    before([0, 1.3, 3]); pose(null);
    // each face on the drawn hero, against rest and against every other
    const rest = look(), pics = {};
    for (const n in HeroFace.FACES) { HeroFace.update(0, [[n, 1]]); pics[n] = look(); }
    out.fromRest = {}; out.closest = { n: 1e9 };
    for (const a in pics) { out.fromRest[a] = diff(pics[a], rest); for (const b in pics) if (a < b) { const n = diff(pics[a], pics[b]); if (n < out.closest.n) out.closest = { n, a, b }; } }
    // gestures bring faces
    out.gestures = {};
    for (const g of ["cower", "worry", "think", "shade", "heave", "lift", "up", "fist", "wave"]) { pose({ name: g, k: 1 }); const F = HeroFace.debug.now; out.gestures[g] = [+F.curve.toFixed(2), +F.brow.toFixed(2), +F.tilt.toFixed(2)]; }
    pose(null); const back = HeroFace.debug.now; out.back = back.curve === 1 && back.open === 0;
    // eased: the largest step of the mouth in one frame, on the way to fear
    let most = 0, was = HeroFace.debug.now; for (let i = 0; i < 40; i++) { pose({ name: "cower", k: 1 }, 1 / 60); const F = HeroFace.debug.now; most = Math.max(most, Math.abs(F.curve - was.curve)); was = F; } out.ease = +most.toFixed(2); out.arrived = +was.curve.toFixed(2);
    // painting only when needed
    pose(null); for (let i = 0; i < 60; i++) pose(null, 1 / 60);
    let blinks = 0, p0 = HeroFace.debug.paints, shut = false;
    for (let i = 0; i < 600; i++) { pose(null, 1 / 60); const s = HeroFace.debug.shown.lid > 0.9; if (s && !shut) blinks++; shut = s; }
    out.idle = { blinks, paints: HeroFace.debug.paints - p0 };
    before([0, 1.3, -3]); p0 = HeroFace.debug.paints; for (let i = 0; i < 60; i++) pose({ name: "cower", k: i / 60 }, 1 / 60); out.behind = HeroFace.debug.paints - p0;
    before([0, 1.3, 3]);
    // speaking
    Dialogue.say("hero", "אני בא איתך, אל תדאג, נגיע לשם יחד", null, { keep: true, quiet: true });
    let lo = 9, hi = 0; for (let i = 0; i < 40; i++) { pose(null, 1 / 60); const o = HeroFace.debug.shown.open; lo = Math.min(lo, o); hi = Math.max(hi, o); } out.talk = [+lo.toFixed(2), +hi.toFixed(2)];
    Dialogue.clear(); for (let i = 0; i < 40; i++) pose(null, 1 / 60); out.quiet = +HeroFace.debug.shown.open.toFixed(2);
    // in play: a blow, a long fall, a hit
    const feel = set => { set(); const f = heroFeelings(P.up, null).map(x => [x[0], +x[1].toFixed(2)]); P.punchT = 0; P.invuln = 0; P.grounded = true; P.vel.set(0, 0, 0); return f; };
    out.play = { blow: feel(() => { P.punchT = 0.2; }), jump: feel(() => { P.grounded = false; P.vel.copy(P.up).multiplyScalar(-11.5); }), fall: feel(() => { P.grounded = false; P.vel.copy(P.up).multiplyScalar(-20); }), hit: feel(() => { P.invuln = 1.6; }) };
    scene.remove(light);
    return out;
  });
  // the repainted face at rest against the model's own texture
  const texture = page => page.evaluate(() => { let m; playerRig.traverse(o => { if (o.isSkinnedMesh && o.material.name === "M_Mario_Eye") m = o.material; }); if (HeroFace.ready) HeroFace.debug.paint({}); const s = document.createElement("canvas"); s.width = s.height = 64; const x = s.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(m.map.image, 0, 0, 64, 64); return Array.from(x.getImageData(0, 0, 64, 64).data); });
  const [a, b] = await Promise.all([texture(h.page), texture(off.page)]);
  const mean = a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;
  c.ok("at rest it is the model's own face", mean < 2, "mean difference " + mean.toFixed(2) + " of 255");
  c.ok("every feeling shows on the drawn face", Object.values(r.fromRest).every(n => n > 120), r.fromRest);
  c.ok("no two feelings look the same", r.closest.n > 100, r.closest);
  const [cower, worry, up, fist, heave] = ["cower", "worry", "up", "fist", "heave"].map(n => r.gestures[n]);
  c.ok("afraid and worried he does not smile: the mouth turns down, the brows slant", cower[0] < -0.5 && worry[0] < -0.5 && cower[2] > 0.5 && worry[2] > 0.5, r.gestures);
  c.ok("glad he smiles wider, straining he knits his brows, and after a gesture his own face is back", up[0] > 1.2 && fist[0] > 1.2 && heave[2] < -0.3 && r.back, r.gestures);
  c.ok("a face comes in eased, within two thirds of a second", r.ease < 0.5 && r.arrived < -0.9, { "largest step": r.ease, arrived: r.arrived });
  c.ok("his mouth moves while his line is said, and rests after it", r.talk[1] - r.talk[0] > 0.25 && r.quiet < 0.02, { talk: r.talk, after: r.quiet });
  c.ok("he blinks a few times in ten seconds, and is painted only for that", r.idle.blinks >= 2 && r.idle.blinks <= 5 && r.idle.paints <= r.idle.blinks * 13, r.idle);
  c.ok("nothing is painted while the camera is behind him", r.behind === 0, r.behind);
  const top = l => l.filter(x => x[1] > 0).map(x => x[0]).join();
  c.ok("in play: a blow is anger, a long fall fear, a hit pain; coming down from a jump is nothing", top(r.play.blow) === "anger" && top(r.play.fall) === "fear" && top(r.play.hit) === "pain" && top(r.play.jump) === "", r.play);
  c.ok("no page errors", h.errors.length + off.errors.length === 0, h.errors.concat(off.errors));
  const failed = c.report();
  await Promise.all([h.close(), off.close()]);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
