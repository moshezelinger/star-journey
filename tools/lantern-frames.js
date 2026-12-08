"use strict";
// Luigi's lantern on stars 2 and 3 (issue #123): frames and measurements.
//   node tools/lantern-frames.js [label]   -> tools/out/lantern-<label>-*.png, docs/frames/lantern-<label>.jpg
// Star 2: he runs ahead along the route, hops (the level never makes him jump, so the tool lifts
// him on an arc and lets the walk cycle see it) and waits by the switch in the dark mine.
// Star 3 (he is the player): walking, in the air, in the middle of a punch (the lantern on the
// belt), after the punch (back in the hand) and riding the dinosaur (on the belt).
// For each frame: the gap between the lantern's handle and the left hand (or the belt), and the
// frame's draw calls and triangles. Fails (exit code 1) when the lantern leaves the hand while
// walking or jumping, is hidden, or is not on the belt in the middle of a punch.
const path = require("path");
const H = require("./harness");

const label = process.argv[2] || "now";

(async () => {
  let sharp = null;
  try { sharp = require("sharp"); } catch (e) { /* optional */ }
  const h = await H.open({ query: "?q=low", viewport: { width: 640, height: 480 } });
  const rows = [], files = [];
  // the shot's setup runs in the page; it returns the brother (a group) and where to look from
  const shoot = async (name, fn, arg) => {
    const r = await h.page.evaluate(([src, arg]) => {
      const d = window.__dbg, V = THREE.Vector3;
      const tick = (n) => { for (let i = 0; i < n; i++) { d.step(1); updateAvatar(); updatePlanetDetail(); Characters.update(1 / 60); } };
      if (window.__charUpdate) Characters.update = window.__charUpdate;
      const setup = eval("(" + src + ")");
      const s = setup(d, tick, arg);
      const obj = s.obj;
      // the brother's own parts: find the lantern (the group with the glass) and the left hand
      let lantern = null;
      obj.traverse(o => { if (!lantern && o.isMesh && o.geometry && o.geometry.type === "CylinderGeometry" && o.material.emissive && o.parent && o.parent.parent) lantern = o.parent; });
      if (!lantern) return { missing: true };
      let vis = true;
      for (let p = lantern; p; p = p.parent) if (!p.visible) vis = false;
      obj.updateMatrixWorld(true);
      const lw = lantern.getWorldPosition(new V());
      // the left hand: the brother's left elbow joint, the grip point (js/characters.js)
      const c = s.c;
      let gap = null, belt = null;
      if (c) {
        const k = c.root.getWorldScale(new V()).x;
        const hand = c.handAt(new V()), bp = c.beltAt(new V());
        gap = +(hand.distanceTo(lw) / k).toFixed(3);
        belt = +(bp.distanceTo(lw) / k).toFixed(3);
      }
      // the follow camera's frame (what the budget counts), then a fixed camera on him
      renderer.render(scene, camera);
      const frame = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
      const wp = obj.getWorldPosition(new V()), up = wp.clone().sub(d.active.center).normalize();
      const q = obj.getWorldQuaternion(new THREE.Quaternion());
      const front = new V(0, 0, 1).applyQuaternion(q); front.addScaledVector(up, -front.dot(up)).normalize();
      const side = new V().crossVectors(up, front).normalize();
      const v = s.view || [3.2, 1.2, 0.9];
      camera.up.copy(up);
      camera.position.copy(wp).addScaledVector(front, v[0]).addScaledVector(up, v[1]).addScaledVector(side, -v[2] * v[0]);
      camera.lookAt(wp.clone().addScaledVector(up, 0.85));
      if (typeof hint === "function") hint("", 1);
      player.visible = !!s.hero;
      // hold the pose for the screenshot: the page's own frames would ease it back to standing
      window.__charUpdate = Characters.update; Characters.update = () => {};
      return { gap, belt, beltK: c && c.lanternAt ? +c.lanternAt().toFixed(2) : null, visible: vis, frame };
    }, [fn.toString(), arg]);
    if (!r.missing) {
      await h.page.evaluate(() => new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res))));
      files.push(await h.shot("lantern-" + label + "-" + name));
      await h.page.evaluate(() => { player.visible = true; Characters.update = window.__charUpdate; });
    }
    rows.push(Object.assign({ name }, r));
  };

  // the brother's character record (Characters keeps it private): found through the group
  await h.page.evaluate(() => {
    window.__bro = (g) => {
      return Characters.rigs().find(c => c.root === g) || null;
    };
  });

  try {
  // ---- star 2 ----
  const star2 = (d, tick, a) => {
    const L = d.BasaltMines; d.goTo(1); L.reset();
    d.place(a.at[0], a.at[1], a.at[2]); tick(30);
    const st = L.debug.state;
    const g = L.debug.models().luigi;
    if (a.mode === "run") { st.luigi.state = "run"; st.luigi.t = 0; st.luigi.s = 4; tick(a.n); }
    if (a.mode === "switch") { L.debug.luigiReady(); tick(a.n); }
    if (a.mode === "hop") {
      st.luigi.state = "exit"; tick(20);
      // a hop on an arc, without stepping the level (it would put him back on the ground)
      const base = g.position.clone(), up = g.position.clone().normalize();
      for (let i = 0; i <= a.n; i++) {
        const t = i / 60, y = Math.max(0, 7 * t - 0.5 * 18 * t * t);
        g.position.copy(base).addScaledVector(up, y); Characters.update(1 / 60);
      }
    }
    return { obj: g, c: window.__bro(g), view: a.view };
  };
  await shoot("2-run", star2, { at: [3, 0, 0.3], mode: "run", n: 50, view: [3.4, 1.1, 0.9] });
  await shoot("2-hop", star2, { at: [150, 0, 0.3], mode: "hop", n: 10, view: [3.4, 1.1, 0.9] });
  await shoot("2-mine", star2, { at: [108, -3, 9.3], mode: "switch", n: 60, view: [3.2, 1.0, 0.6], hero: true });

  // ---- star 3 ----
  const star3 = (d, tick, a) => {
    const L = d.InkSwamp; d.goTo(2); L.reset(); L.debug.skipIntro();
    d.place(a.at[0], a.at[1], a.at[2]); tick(60);
    if (a.mount) { L.debug.mount(); tick(30); }
    if (a.walk) { d.keys.KeyW = true; tick(a.walk); }
    if (a.jump) { d.jump(); tick(a.jump); }
    if (a.punch) { d.punch(); tick(a.punch); }
    if (a.after) tick(a.after);
    d.keys.KeyW = false;
    const g = L.debug.models().luigiFoot;
    const obj = a.mount ? L.debug.models().yoshi : g;
    let bro = null;
    obj.traverse(o => { const r = !bro && window.__bro(o); if (r && r.handAt) bro = o; });
    return { obj, c: bro && window.__bro(bro), view: a.view, hero: true };
  };
  await shoot("3-walk", star3, { at: [12, 0, 0.3], walk: 40, view: [3.4, 1.1, 0.9] });
  await shoot("3-jump", star3, { at: [12, 0, 0.3], walk: 20, jump: 12, view: [3.4, 1.1, 0.9] });
  await shoot("3-punch", star3, { at: [12, 0, 0.3], punch: 12, view: [3.0, 1.1, 0.9] });
  await shoot("3-after", star3, { at: [12, 0, 0.3], punch: 12, after: 70, view: [3.0, 1.1, 0.9] });
  await shoot("3-ride", star3, { at: [30, 0, 0.3], mount: true, after: 60, view: [3.0, 1.5, 1.4] });
  } finally {
    if (h.errors.length) console.log("page errors:", h.errors);
    await h.close();
  }
  console.log("frame     hand gap  belt gap  beltK  visible  calls  tris");
  let fail = [];
  for (const r of rows) {
    if (r.missing) { console.log(r.name.padEnd(10) + "no lantern"); fail.push(r.name + ": no lantern"); continue; }
    console.log(r.name.padEnd(10) + String(r.gap).padStart(8) + String(r.belt).padStart(10) + String(r.beltK).padStart(7) +
      String(r.visible).padStart(9) + String(r.frame.calls).padStart(7) + String(Math.round(r.frame.tris / 1000) + "k").padStart(6));
    if (!r.visible) fail.push(r.name + ": hidden");
    const onBelt = r.name === "3-punch" || r.name === "3-ride";
    if (onBelt ? !(r.belt < 0.05) : !(r.gap < 0.12)) fail.push(r.name + (onBelt ? ": not on the belt" : ": not in the hand"));
  }
  require("fs").writeFileSync(path.join(H.OUT, "lantern-" + label + ".json"), JSON.stringify(rows, null, 1));
  if (sharp && files.length) {
    const w = 320, hh = 240, cols = 4, rowsN = Math.ceil(files.length / cols);
    const tiles = await Promise.all(files.map(async (f, i) => ({ input: await sharp(f).resize(w, hh).toBuffer(), left: (i % cols) * w, top: (i / cols | 0) * hh })));
    const out = path.join(H.ROOT, "docs", "frames", "lantern-" + label + ".jpg");
    await sharp({ create: { width: w * cols, height: hh * rowsN, channels: 3, background: "#000" } }).composite(tiles).jpeg({ quality: 84 }).toFile(out);
    console.log("wrote", path.relative(H.ROOT, out));
  }
  if (fail.length) { console.log("FAIL:", fail.join("; ")); process.exitCode = 1; } else console.log("lantern-frames: ok");
})().catch(e => { console.error(e); process.exitCode = 1; });
