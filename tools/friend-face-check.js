"use strict";
// The faces of the friends built in code: the brother and the young villain (issue #172).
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
      Characters.speaker(null); Characters.gesture(g, []); run(60);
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
    return a.every((x, i) => x === F.mesh.geometry.attributes.position.array[i]);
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
  c.ok("no page errors", !h.errors.length && !off.errors.length, h.errors.concat(off.errors));
  const failed = c.report();
  await Promise.all([h.close(), off.close()]);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
