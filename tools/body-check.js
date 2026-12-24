"use strict";
// The hero's hands respect his head and his body (issue #172). The acceptance test, written before the
// code, in the issue:
// - in every gesture, at several moments, and half way between every two gestures: no glove or forearm
//   deeper than 0.02 in the head (he is 1.55 tall; it was 0.144 in fear), nor a glove in the torso;
// - worried, thinking and looking far, the glove really touches: within 0.04 of the head;
// - the hands do not jump: no more than 0.12 from one frame to the next as gestures come, go and cross;
// - in a squat (a heavy rock, fear) both shoes stay where they stand, neither one swings back;
// - no page errors.
// Measured on the drawn triangles (tools/body-measure.js), not on the shapes the game keeps.
//   node tools/body-check.js
const path = require("path");
const H = require("./harness");

(async () => {
  const h = await H.open({ viewport: { width: 320, height: 240 } });
  const c = H.checker("the hero's body");
  await h.page.addScriptTag({ path: path.join(__dirname, "body-measure.js") });
  const setup = () => h.page.evaluate(() => {
    const d = window.__dbg; d.goTo(0); d.place(20, 0, 0.3); d.step(60);
    P.vel.set(0, 0, 0); P.grounded = true;
    window.pose = (g, t) => { clock.elapsedTime = t || 0; clock.running = false; P.vel.set(0, 0, 0); P.grounded = true; P.gesture = g; poseHero(0, P.up); P.gesture = null; player.updateMatrixWorld(true); };
    window.at = n => player.worldToLocal(player.userData.bones[n].getWorldPosition(new THREE.Vector3()));
    window.inside = () => { const q = Body.posed(), o = {}; for (const s of ["L", "R"]) {
      o["hand" + s + " head"] = Body.depth(q.V["hand" + s], q.T.head).d; o["fore" + s + " head"] = Body.depth(q.V["fore" + s], q.T.head).d; o["hand" + s + " torso"] = Body.depth(q.V["hand" + s], q.T.torso).d; } return o; };
    return Object.keys(HERO_GESTURES);
  });
  const names = await setup();

  // 1. every gesture, over time
  const single = await h.page.evaluate(names => {
    const rows = {};
    for (const n of names) for (const t of [0, 0.31, 0.83, 1.7]) { pose({ name: n, k: 1 }, t); const o = inside(); for (const k in o) if (o[k] > ((rows[n] || {})[k] || 0)) (rows[n] ||= {})[k] = o[k]; }
    return rows;
  }, names);
  const over = (rows, what) => Object.entries(rows).flatMap(([n, o]) => Object.entries(o).filter(([k, v]) => k.endsWith(what) && v > 0.02).map(([k, v]) => n + ": " + k + " " + v));
  const most = (rows, what) => Math.max(0, ...Object.values(rows).flatMap(o => Object.entries(o).filter(([k]) => k.endsWith(what)).map(([, v]) => v)));
  c.ok("no glove or forearm in the head, in any gesture", !over(single, "head").length, over(single, "head").join(", ") || "deepest " + most(single, "head"));
  c.ok("no glove in the torso, in any gesture", !over(single, "torso").length, over(single, "torso").join(", ") || "deepest " + most(single, "torso"));

  // 2. half way between every two gestures (the scenes lay one over the other), and half way in from rest
  const cross = await h.page.evaluate(names => {
    const rows = {};
    for (const a of names) { pose({ name: a, k: 0.5 }, 0.4); rows["-> " + a] = inside(); for (const b of names) if (a !== b) { pose([{ name: a, k: 1 }, { name: b, k: 0.5 }], 0.4); rows[a + " -> " + b] = inside(); } }
    return rows;
  }, names);
  c.ok("nor half way between any two gestures (" + Object.keys(cross).length + " blends)", !over(cross, "head").length && !over(cross, "torso").length,
    over(cross, "head").concat(over(cross, "torso")).slice(0, 12).join(", ") || "deepest: head " + most(cross, "head") + ", torso " + most(cross, "torso"));

  // 3. the touch is a touch
  const touch = await h.page.evaluate(() => {
    const o = {};
    for (const [n, hands] of [["worry", ["handL", "handR"]], ["think", ["handR"]], ["shade", ["handR"]]]) { pose({ name: n, k: 1 }, 0.4); const q = Body.posed(); o[n] = hands.map(s => Body.gap(q.V[s], q.T.head)); }
    pose({ name: "think", k: 1 }, 0.4); const q = Body.posed(); o["think, on the belly"] = [Body.gap(q.V.handL, q.T.torso)];
    return o;
  });
  c.ok("worried, thinking, looking far: the glove touches him", Object.values(touch).flat().every(g => g < 0.04), touch);

  // 4. no jumps: each gesture in and out over 0.3 s, and crossing into every other, frame by frame
  const jumps = await h.page.evaluate(names => {
    const ease = x => x * x * (3 - 2 * x), F = 18, out = { most: 0, where: "" };
    const run = (label, list) => { let was = null; for (let i = 0; i <= F; i++) { pose(list(ease(i / F)), 0.4 + i / 60); const now = ["HandL_020", "HandR_028"].map(at); if (was) now.forEach((p, j) => { const d = p.distanceTo(was[j]); if (d > out.most) { out.most = +d.toFixed(3); out.where = label + " frame " + i; } }); was = now; } };
    for (const a of names) { run("-> " + a, k => [{ name: a, k }]); for (const b of names) if (a !== b) run(a + " -> " + b, k => [{ name: a, k: 1 }, { name: b, k }]); }
    return out;
  }, names);
  c.ok("the hands do not jump between frames (at most 0.12)", jumps.most <= 0.12, jumps);

  // 5. the shoes stay put in a squat
  const feet = await h.page.evaluate(() => {
    pose(null, 0); const stand = ["FootL_05", "FootR_08"].map(at), o = {};
    for (const n of Object.keys(HERO_GESTURES)) { const g = HERO_GESTURES[n](0); if (!g.squat) continue; pose({ name: n, k: 1 }, 0.4); o[n] = ["FootL_05", "FootR_08"].map((f, i) => +at(f).distanceTo(stand[i]).toFixed(3)); }
    return o;
  });
  c.ok("in a squat both shoes stay where they stand", Object.keys(feet).length >= 3 && Object.values(feet).flat().every(d => d < 0.02), feet);

  c.ok("no page errors", h.errors.length === 0, h.errors);
  const failed = c.report();
  await h.close();
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
