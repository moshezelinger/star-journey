// The hero's legs through a running jump (issue #133), seen from the side: running, take-off,
// rising, the double jump, falling, the landing and running on. Usage: node jump-legs-frames.js <label>
const H = require('./harness');
const label = process.argv[2] || 'now';
(async () => {
  const h = await H.open({ play: false, query: '?q=low&fx=-drama', viewport: { width: 420, height: 420 } });
  try {
    await h.page.evaluate(() => { goToStar(0); __dbg.pause = true; });
    await h.page.waitForFunction(() => __dbg.ready);
    await h.page.evaluate(() => { __dbg.place(10, 0, .3); __dbg.step(30); DayCycle.setMoment('morning'); __dbg.keys.KeyW = true; __dbg.step(24); });
    const plan = [['1-run', 3], ['2-takeoff', 3, 'jump'], ['3-rising', 8], ['4-apex', 10], ['5-double', 6, 'jump'], ['6-fall', 22], ['7-land', 0, 'land'], ['8-run-on', 14]];
    for (const [name, frames, act] of plan) {
      const info = await h.page.evaluate(({ frames, act }) => {
        const d = __dbg;
        if (act === 'jump') d.jump();
        if (act === 'land') { let n = 0; while (!d.P.grounded && n++ < 200) d.step(1); d.step(2); }
        else d.step(frames);
        const up = P.up, f = P.face.clone().normalize(), s = new THREE.Vector3().crossVectors(up, f);
        const aim = P.pos.clone().addScaledVector(up, .6);
        camera.position.copy(aim).addScaledVector(s, -3.0).addScaledVector(f, .3);
        camera.up.copy(up); camera.lookAt(aim);
        DayCycle.apply(camera, P.pos, d.active.center);
        renderer.render(scene, camera);
        return { grounded: P.grounded, vUp: +P.vel.dot(up).toFixed(2), calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
      }, { frames, act });
      await h.shot('jump-legs-' + label + '-' + name);
      console.log(name, info);
    }
    if (h.errors.length) throw new Error(h.errors.join('\n'));
  } finally { await h.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
