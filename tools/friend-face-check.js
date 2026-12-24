"use strict";
// The faces of the friends built in code: the brother and the young villain (issue #172), and the
// face of the mushroom friend's model (issue #174): the same feelings on the file's own points.
// - every feeling moves the brows and the mouth away from rest, and from every other feeling;
// - the mouth stays on the skin: no vertex leaves the face by more than when it was built;
// - in a talk on star 2 the brother wears the face his line names (mood) while he speaks, his mouth
//   moves only while the line is typed, and when the hero speaks he is quiet;
// - a gesture brings its face with no word (cower: fear, up: joy); a change is eased;
// - nothing is written to the mesh while the face stays the same; one draw call each and no more;
// - with ?fx=-face they keep the face they were built with; no page errors.
//   node tools/friend-face-check.js
const H = require("./harness");

(async () => {
  const [h, off] = await Promise.all(["", "?fx=-face"].map(query => H.open({ viewport: { width: 320, height: 240 }, query, autoTalk: false, levelTalks: true })));
  const c = H.checker("the friends' faces");
  const r = await h.page.evaluate(() => {
    const d = window.__dbg, V = THREE.Vector3, out = { far: {}, near: {}, off: {}, step: {}, idle: {}, gest: {}, extra: {} };
    d.goTo(3); d.step(20);
    const m = d.FurnaceMoon.debug.models();
    const run = n => { for (let i = 0; i < n; i++) Characters.update(1 / 60); };
    for (const who of ["luigi", "jr"]) {
      const g = m[who], F = Characters.faceOf(g); for (let p = g; p; p = p.parent) p.visible = true;
      const arr = F.mesh.geometry.attributes.position.array, S = F.spec.skin;
      // how far the lips stand off the skin's ball, along z
      const lips = () => { let o = 0; for (const q of F.ranges) if (q.tag === "lips") for (let i = q.from * 3; i < q.to * 3; i += 3) { const a = (arr[i] - S.c[0]) / S.r[0], b = (arr[i + 1] - S.c[1]) / S.r[1]; o = Math.max(o, arr[i + 2] - S.c[2] - S.r[2] * Math.sqrt(Math.max(0.05, 1 - a * a - b * b))); } return o; };
      Characters.speaker(null); Characters.gesture(g, []); Characters.act(g, null); run(60);      // (what he feels of the fight himself is js/crew.js, tools/crew-check.js)
      const built = lips(), pics = {};
      out.off[who] = [+built.toFixed(3), 0];
      for (const n in Characters.FACES) { Characters.speaker({ obj: g, feel: n, talking: false }); run(60); pics[n] = arr.slice(); out.off[who][1] = Math.max(out.off[who][1], +lips().toFixed(3)); }
      const dist = (a, b) => { let w = 0; for (let i = 0; i < a.length; i++) w = Math.max(w, Math.abs(a[i] - b[i])); return w; };
      out.far[who] = Math.min(...Object.keys(pics).filter(n => n !== "rest").map(n => dist(pics[n], pics.rest)));
      out.near[who] = { n: 9 };
      for (const a in pics) for (const b in pics) if (a < b) { const n = dist(pics[a], pics[b]); if (n < out.near[who].n) out.near[who] = { n: +n.toFixed(4), a, b }; }
      Characters.speaker(null); run(60);
      let most = 0, was = arr.slice(); Characters.gesture(g, "cower", 1);
      for (let i = 0; i < 40; i++) { run(1); most = Math.max(most, dist(arr, was)); was = arr.slice(); }
      out.step[who] = +most.toFixed(3); out.gest[who] = [F.name]; Characters.gesture(g, "up", 1); run(40); out.gest[who].push(F.name); Characters.gesture(g, []); run(60); out.gest[who].push(F.name);
      const n0 = F.drawnN; run(300); out.idle[who] = F.drawnN - n0;
      let k = 0; g.traverse(o => { if (o === F.mesh) k++; }); out.extra[who] = [k, F.mesh.geometry.attributes.position.count / 3];
    }
    return out;
  });
  // the mushroom friend: his smile closes and turns over, his eyes tilt, and he is himself again
  const toad = await h.page.evaluate(() => {
    const d = window.__dbg, out = {}; const g = d.FurnaceMoon.debug.models().toad, F = Characters.faceOf(g); if (!F) return null;
    for (let p = g; p; p = p.parent) p.visible = true;
    const arr = F.mesh.geometry.attributes.position.array, run = n => { for (let i = 0; i < n; i++) Characters.update(1 / 60); };
    const dist = (a, b) => { let w = 0; for (let i = 0; i < a.length; i++) w = Math.max(w, Math.abs(a[i] - b[i])); return w; };
    // the points at the middle and at the corners of his mouth; the tops of his eyes against their middles
    const built = F.mesh.geometry.attributes.position.array.slice();
    for (let j = 0; j < F.skin.length; j += 6) for (let q = 0; q < 3; q++) built[F.skin[j] * 3 + q] = F.skin[j + 1 + q];
    for (const e of F.eyes) for (let j = 0; j < e.at.length; j += 4) for (let q = 0; q < 3; q++) built[e.at[j] * 3 + q] = e.at[j + 1 + q];
    const [mx, my, w] = F.spec.mouth, mid = [], end = [];
    for (let j = 0; j < F.skin.length; j += 6) { const x = F.skin[j + 1], y = F.skin[j + 2]; if (F.skin[j + 5] || F.skin[j + 3] < 0.12) continue; if (Math.abs(x - mx) < 0.012 && Math.abs(y - my) < 0.036) mid.push(F.skin[j]); if (Math.abs(Math.abs(x - mx) - w) < 0.012 && Math.abs(y - my - F.spec.smile) < 0.02) end.push(F.skin[j]); }
    const mouth = () => { const ys = mid.map(i => arr[i * 3 + 1]), top = Math.max(...ys), low = Math.min(...ys), e = end.reduce((s, i) => s + arr[i * 3 + 1], 0) / end.length; return { open: +(top - low).toFixed(3), corners: +(e - (top + low) / 2).toFixed(3) }; };
    const lean = () => F.eyes.map(e => { let a = null; for (let j = 0; j < e.at.length; j += 4) if (!a || e.at[j + 2] > a[1]) a = [e.at[j], e.at[j + 2]]; let b = null; for (let j = 0; j < e.at.length; j += 4) if (!b || e.at[j + 2] < b[1]) b = [e.at[j], e.at[j + 2]]; return +(-e.side * (arr[a[0] * 3] - arr[b[0] * 3])).toFixed(3); });      // + the tops lean in
    Characters.speaker(null); Characters.gesture(g, []); Characters.act(g, null); run(60);
    const wear = n => { Characters.speaker({ obj: g, feel: n, talking: false }); run(60); for (const b of [0, 1]) { let i = 0; while (F.eyeG.scale.y < 0.5 && i++ < 30) run(1); } };
    const pics = {}; out.mouth = {}; out.lean = {};
    for (const n in Characters.FACES) { wear(n); pics[n] = arr.slice(); out.mouth[n] = mouth(); out.lean[n] = lean(); }
    out.near = { n: 9 }; for (const a in pics) for (const b in pics) if (a < b) { const n = dist(pics[a], pics[b]); if (n < out.near.n) out.near = { n: +n.toFixed(4), a, b }; }
    out.rest = +dist(pics.rest, built).toFixed(4);
    Characters.speaker(null); run(90); let most = 0, was = arr.slice(), eyes = new Set(F.eyes.flatMap(e => e.at.filter((_, i) => i % 4 === 0)));
    Characters.gesture(g, "cower", 1);
    for (let i = 0; i < 40; i++) { run(1); let m = 0; for (let j = 0; j < F.skin.length; j += 6) for (let q = 0; q < 3; q++) m = Math.max(m, Math.abs(arr[F.skin[j] * 3 + q] - was[F.skin[j] * 3 + q])); most = Math.max(most, m); was = arr.slice(); }
    out.step = +most.toFixed(3); out.gest = [F.name]; Characters.gesture(g, []); run(90); out.gest.push(F.name);
    let writes = 0, wide = 0, blinks = 0, shut = false; for (let i = 0; i < 300; i++) { const n0 = F.drawnN; run(1); const s = F.eyeG.scale.y < 0.5; if (s && !shut) blinks++; shut = s; if (F.drawnN > n0) { writes++; if (F.eyeG.scale.y > 0.99 && F.drawn.lid > 0.99) wide++; } }
    out.idle = [writes, wide, blinks]; out.back = +dist(arr, built).toFixed(4);
    return out;
  });
  // the landing talk on star 2, line by line at its real pace
  const lines = await h.page.evaluate(() => {
    const d = window.__dbg, out = []; d.goTo(1); d.step(20); d.BasaltMines.reset(); d.noLevelTalks = false; d.place(0, 0, 0.05);
    for (let i = 0; i < 900 && !Drama.talking; i++) d.step(1);
    // the characters move in the drawn frame, not in the stepped one
    const go = n => { for (let i = 0; i < n; i++) { d.step(1); Characters.speaker(Dialogue.speaker); Characters.update(1 / 60); } };
    const F = Characters.faceOf(d.BasaltMines.debug.models().luigi);
    for (let p = d.BasaltMines.debug.models().luigi; p; p = p.parent) p.visible = true;     // a star shows with its first drawn frame
    for (let n = 0; n < 12 && Drama.talking; n++) {
      go(30); const who = Dialogue.talking, feel = Dialogue.speaker && Dialogue.speaker.feel; let lo = 9, hi = 0;
      for (let i = 0; i < 40; i++) { go(1); if (!Dialogue.talking) break; lo = Math.min(lo, F.now.open); hi = Math.max(hi, F.now.open); }
      const face = F.name; Dialogue.finish(); go(50);
      let a = 9, b = 0; for (let i = 0; i < 20; i++) { go(1); a = Math.min(a, F.now.open); b = Math.max(b, F.now.open); }
      out.push({ who, feel, face, talks: +(hi - lo).toFixed(2), after: +(b - a).toFixed(2) });
      Story.voice.stop(); Drama.advance(); go(2);
    }
    return out;
  });
  const same = await off.page.evaluate(() => {
    const d = window.__dbg; d.goTo(3); d.step(20); const g = d.FurnaceMoon.debug.models().jr; for (let p = g; p; p = p.parent) p.visible = true;
    const F = Characters.faceOf(g), a = F.mesh.geometry.attributes.position.array.slice(); Characters.gesture(g, "cower", 1); for (let i = 0; i < 60; i++) Characters.update(1 / 60);
    return a.every((x, i) => x === F.mesh.geometry.attributes.position.array[i]) && !Characters.faceOf(d.FurnaceMoon.debug.models().toad);
  });
  const both = f => ["luigi", "jr"].every(f), his = lines.filter(l => l.who === "brother"), named = his.filter(l => l.feel);
  c.ok("every feeling leaves the resting face", both(w => r.far[w] > 0.008), r.far);
  c.ok("no two feelings look the same", both(w => r.near[w].n > 0.004), r.near);
  c.ok("the mouth stays on the skin (as built, the most in any feeling)", both(w => r.off[w][1] < r.off[w][0] + 0.03), r.off);
  c.ok("a gesture brings its face, and it goes with it", both(w => r.gest[w].join() === "fear,joy,rest"), r.gest);
  c.ok("a change is eased (largest step of a point in a frame)", both(w => r.step[w] < 0.03), r.step);
  c.ok("in the talk on star 2 the brother's face is the one his line names", named.length > 1 && named.every(l => l.face === l.feel), lines.map(l => [l.who, l.feel, l.face]));
  c.ok("his mouth moves while he speaks, and stops with the line", his.length > 2 && his.every(l => l.talks > 0.15 && l.after < 0.05), his.map(l => [l.talks, l.after]));
  c.ok("it is still while the hero speaks", lines.filter(l => l.who === "hero").every(l => l.talks < 0.05), lines.filter(l => l.who === "hero").map(l => l.talks));
  c.ok("nothing is written while the face rests (5 seconds)", both(w => r.idle[w] <= 1), r.idle);
  c.ok("one mesh each (triangles)", both(w => r.extra[w][0] === 1 && r.extra[w][1] < 500), r.extra);
  c.ok("without it they keep the face they were built with", same);
  if (!toad) c.ok("the mushroom friend has a face", false);
  else {
    const M = toad.mouth;
    c.ok("the mushroom friend at rest is the file as it is (the furthest point)", toad.rest < 0.002 && toad.back < 0.03, [toad.rest, toad.back]);
    c.ok("worried, his mouth closes and turns over; afraid, it stays open", M.rest.corners > 0.02 && M.worry.corners < -0.005 && M.worry.open < M.rest.open * 0.55 && M.fear.corners < -0.005 && M.fear.open > M.worry.open * 1.5, M);
    c.ok("his eyes: the tops lean in when he is worried, out when he is angry", toad.lean.worry.every((x, i) => x > toad.lean.rest[i] + 0.01) && toad.lean.anger.every((x, i) => x < toad.lean.rest[i] - 0.01), toad.lean);
    c.ok("no two of his feelings look the same", toad.near.n > 0.004, toad.near);
    c.ok("a gesture brings his face, and it goes with it", toad.gest.join() === "fear,rest", toad.gest);
    c.ok("his change is eased (largest step of a point in a frame)", toad.step < 0.03, toad.step);
    c.ok("at rest his points are written only for a blink (5 seconds)", toad.idle[0] <= 11 * (toad.idle[2] + 1) && toad.idle[1] <= toad.idle[2] + 1, toad.idle);
  }
  c.ok("no page errors", !h.errors.length && !off.errors.length, h.errors.concat(off.errors));
  const failed = c.report();
  await Promise.all([h.close(), off.close()]);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
