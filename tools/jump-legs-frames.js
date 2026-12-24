// Issue #133: side view of the hero's legs while running, taking off, at the top of the jump,
// falling and just after landing, at full running speed on star 1.
//   node tools/jump-legs-frames.js <label>   -> tools/out/jump-legs-<label>-<moment>.png
const H = require("./harness");
const label = process.argv[2] || "now";
(async () => {
  const h = await H.open({ play: false, query: "?q=low&fx=-drama", viewport: { width: 480, height: 480 } });
  try {
    await h.page.evaluate(() => { goToStar(0); __dbg.pause = true; });
    await h.page.waitForFunction(() => __dbg.ready);
    await h.page.evaluate(() => { __dbg.place(10, 0, .3); __dbg.step(35); DayCycle.setMoment("morning"); __dbg.keys.KeyW = true; });
    // each moment: step until the test holds (or `max` frames), then frame from the hero's side
    const moments = [
      ["run", "f > 44", false],
      ["takeoff", "f > 5", true],
      ["apex", "P.vel.dot(P.up) < 0", false],
      ["fall", "P.vel.dot(P.up) < -.6 * P.jump", false],
      ["land", "P.grounded && ++g > 5", false]
    ];
    for (const [name, until, jump] of moments) {
      const out = await h.page.evaluate(({ until, jump }) => {
        if (jump) __dbg.jump();
        const test = new Function("f", "g", "P", "return " + until);
        let f = 0;
        const g = { v: 0 };
        const P = __dbg.P;
        while (f < 300) { __dbg.step(1); f++; if (until.indexOf("++g") >= 0 ? (P.grounded && ++g.v > 5) : test(f, 0, P)) break; }
        const up = P.up, fw = P.face.clone().normalize(), s = new THREE.Vector3().crossVectors(up, fw);
        const aim = P.pos.clone().addScaledVector(up, .75);
        camera.position.copy(aim).addScaledVector(s, 3.1).addScaledVector(fw, .5).addScaledVector(up, .2);
        camera.up.copy(up); camera.lookAt(aim);
        DayCycle.apply(camera, P.pos, __dbg.active.center);
        renderer.render(scene, camera);
        return { frames: f, grounded: P.grounded, vUp: +P.vel.dot(up).toFixed(1), calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
      }, { until, jump });
      await h.shot("jump-legs-" + label + "-" + name);
      console.log(name, JSON.stringify(out));
    }
    if (h.errors.length) throw new Error(h.errors.join("\n"));
  } finally { await h.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
