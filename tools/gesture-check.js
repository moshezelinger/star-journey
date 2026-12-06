"use strict";
// Gestures and behaviour in the story scenes and the flights between stars (issue #92).
// The acceptance test written before the code, in the issue:
// - every line's speaker moves out of his rest pose (an arm or the body) within a second of his line;
// - when a friend speaks, at least two listeners turn their heads toward him;
// - as the young villain comes down the friends start and look up at him; in the whirl of paint
//   they hold their arms before their faces;
// - a friend flung into space moves his arms all along the way, not one fixed pose;
// - the brother's and the young villain's mouths move while each says a line, and stay shut otherwise;
// - at home the brothers give each other a high five (close, face to face, right hands meeting), then step back;
// - at the end of the homecoming everyone waves;
// - between stars the hero's pose changes along the way: a fist up at the launch, a fist ahead
//   in the middle, feet down and arms out before the landing; he flinches when the paint hits;
//   on the new star he looks around and raises a fist, then stands and walks as usual (moving ends it at once).
//   node tools/gesture-check.js            -> checks only
//   node tools/gesture-check.js --shots    -> also writes tools/out/gesture-*.png
const H = require("./harness");

(async () => {
  const shots = process.argv.includes("--shots");
  const h = await H.open({ play: false });
  const { page } = h;
  const c = H.checker("gestures");
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const frames = (n) => ev(n => new Promise(r => { let i = 0; const f = () => (++i >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n || 2);
  const shot = async (name) => { await frames(2); if (shots) await h.shot("gesture-" + name); };
  // step the scene to real second t (pressing Next whenever it waits: a reader who reads at once),
  // then let the characters' own clock run a few frames so the arms reach their gestures
  const atReal = async (t, settle) => {
    await ev(t => { const d = window.__dbg; for (let i = 0; i < 60 * 90 && d.Story.debug.real < t && d.state === "STORY"; i++) { if (d.Story.waiting) d.Story.next(); d.step(1); } }, t);
    await frames(settle || 24);
  };
  const atScript = async (t, settle) => {
    await ev(t => { const d = window.__dbg; for (let i = 0; i < 60 * 90 && d.Story.debug.t < t && d.state === "STORY"; i++) { if (d.Story.waiting) d.Story.next(); d.step(1); } }, t);
    await frames(settle || 24);
  };
  // the parts a character moves: its arms (code characters and rigged models) and its body pivot
  const pose = () => ev(() => {
    const S = window.__dbg.Story.debug, out = {};
    const under = (o, top) => { for (let p = o; p; p = p.parent) if (p === top) return true; return false; };
    const showing = (o) => { for (let p = o; p; p = p.parent) { if (!p.visible) return false; if (p.isScene) return true; } return false; };
    for (const who of ["brother", "ape", "dino", "toad", "jr"]) {
      const rigs = Characters.rigs().filter(r => under(r.root, S.cast[who]) && showing(r.probe));
      const arms = [];
      for (const r of rigs) if (r.walk) for (const A of r.walk.arms) if (A) arms.push([A.rotation.x, A.rotation.z]);
      const b = S.bodies[who];
      const head = rigs.map(r => r.head).find(x => x);
      let look = null;
      if (head) { head.updateWorldMatrix(true, false); const f = new THREE.Vector3(0, 0, 1).transformDirection(head.matrixWorld); const p = new THREE.Vector3(); head.getWorldPosition(p); look = { f: f.toArray(), p: p.toArray() }; }
      out[who] = { arms, body: [b.position.y, b.rotation.x, b.rotation.y, b.rotation.z], look, startle: rigs.reduce((m, r) => Math.max(m, r.startleE || 0), 0), visible: S.cast[who].visible,
        flung: ((S.plan && S.plan[who]) || []).some(([n]) => n === "flail") };   // in the air (the scene's own plan: a held check lets the drive lapse)
    }
    return out;
  });
  // the hero's hands and head in his own frame (x left, y up, z forward), and his rig's turn
  const heroPose = () => ev(() => {
    const b = player.userData.bones; player.updateMatrixWorld(true);
    const W = n => { const v = new THREE.Vector3(); player.worldToLocal(b[n].getWorldPosition(v)); return v.toArray().map(x => +x.toFixed(3)); };
    return { hR: W("HandR_028"), hL: W("HandL_020"), head: W("Head_011"), sR: W("ArmR_026"), kneeL: +(b.KneeL_04.rotation.z - player.userData.restRot.KneeL_04.z).toFixed(2),
      lay: +playerRig.rotation.x.toFixed(2), turn: +playerRig.rotation.y.toFixed(2), lift: +playerRig.position.y.toFixed(2),
      gesture: P.gesture ? (Array.isArray(P.gesture) ? P.gesture : [P.gesture]).filter(g => g.k > 0.05).map(g => g.name + ":" + g.k.toFixed(2)) : [] };
  });
  // (a character not yet on screen at the rest snapshot, the young villain, is measured from zero)
  const armMove = (a, b) => { let m = 0; for (let i = 0; i < a.arms.length; i++) { const r = b.arms[i] || [0, 0]; m = Math.max(m, Math.abs(a.arms[i][0] - r[0]), Math.abs(a.arms[i][1] - r[1])); } return m; };
  const bodyMove = (a, b) => Math.max(...a.body.map((v, i) => Math.abs(v - b.body[i])));
  // the angle between where a head looks and a point (degrees)
  const angleTo = (look, p) => { if (!look) return null; const d = [p[0] - look.p[0], p[1] - look.p[1], p[2] - look.p[2]], n = Math.hypot(...d);
    return Math.acos(Math.max(-1, Math.min(1, (d[0] * look.f[0] + d[1] * look.f[1] + d[2] * look.f[2]) / n))) * 180 / Math.PI; };
  const headOf = (who) => ev(who => { const S = window.__dbg.Story.debug, p = new THREE.Vector3(); S.cast[who].getWorldPosition(p); return p.addScaledVector(S.UP, window.__dbg.Dialogue.VOICES[who].head * 0.85).toArray(); }, who);
  // the most a part moves over n frames of the characters' own clock (the scene held still)
  // (scene: also step the scene a frame each time, for the body pivots, which move on the scene clock)
  const sway = async (who, n, scene) => {
    let lo = null, hi = null;
    for (let i = 0; i < n; i++) {
      const p = (await pose())[who], v = p.arms.flat().concat(p.body);
      lo = lo ? lo.map((x, j) => Math.min(x, v[j])) : v.slice(); hi = hi ? hi.map((x, j) => Math.max(x, v[j])) : v.slice();
      if (scene) await ev(() => { const d = window.__dbg; if (d.state === "STORY") { if (d.Story.waiting) d.Story.next(); d.step(2); } });
      await frames(3);
    }
    return Math.max(...hi.map((x, j) => x - lo[j]));
  };

  await page.waitForFunction(() => window.__dbg && window.__dbg.state === "MENU");
  await ev(() => { Object.defineProperty(window, "speechSynthesis", { configurable: true, value: null }); });
  await page.click("#playBtn");
  await page.waitForFunction(() => window.__dbg.state === "STORY");
  await ev(() => { window.__dbg.pause = true; });
  try { await page.waitForFunction(() => window.__dbg.ready, null, { timeout: 20000 }); } catch (e) { h.errors.push("hero GLB did not report ready"); }

  // ---- the opening ----
  const lines = await ev(() => window.__dbg.Story.debug.LINES);
  await atReal(3.5);
  const rest = await pose(), heroRest = await heroPose();
  c.ok("before the first line the friends stand in their rest pose (no gesture)", Object.values(rest).every(p => Math.abs(p.body[0]) < 0.01 && Math.abs(p.body[1]) < 0.01), rest);

  // every line's speaker moves out of his rest pose within a second of his line
  const moved = {};
  const speakerMoved = async (kind, at, who) => {
    if (who === "hero") {
      const hp = await heroPose();
      const d = Math.max(...hp.hR.map((v, i) => Math.abs(v - heroRest.hR[i])), ...hp.hL.map((v, i) => Math.abs(v - heroRest.hL[i])));
      moved[kind + " " + at + " hero"] = { hand: +d.toFixed(2), gesture: hp.gesture };
      return d > 0.12;
    }
    const p = (await pose())[who], a = armMove(p, rest[who]), b = bodyMove(p, rest[who]), s = await sway(who, 6);
    moved[kind + " " + at + " " + who] = { arm: +a.toFixed(2), body: +b.toFixed(3), sway: +s.toFixed(3) };
    return a > 0.3 || b > 0.04 || s > 0.04;
  };
  // each listener who can see the speaker: [name, angle from his look to the speaker's head
  // before the line, the smallest angle in the samples taken during it]
  const listeners = (who, before, samples) => {
    const rows = [];
    for (const k in before) if (k !== who && before[k].look) {
      let a1 = Infinity;
      for (const [now, target] of samples) if (now[k] && now[k].look && now[k].visible && !now[k].flung) a1 = Math.min(a1, angleTo(now[k].look, target));
      if (a1 < Infinity) rows.push([k, +angleTo(before[k].look, samples[0][1]).toFixed(1), +a1.toFixed(1)]);
    }
    return rows;
  };
  // the mouths (the brother, the young villain): every frame of the scene, how open each is and
  // whether he is the one saying a line
  await ev(() => {
    const mouth = Characters.mouth, S = window.__dbg.Story.debug, log = window.__mouths = [];
    const rigOf = o => Characters.rigs().find(r => { if (!r.mouth) return false; for (let p = r.root; p; p = p.parent) if (p === o) return true; return false; });
    Characters.mouth = function (obj, open, dt) {
      mouth.apply(this, arguments);
      for (const who of ["brother", "jr"]) if (obj === S.cast[who]) {
        const r = rigOf(obj), sp = Dialogue.speaking;
        if (r) log.push([+S.real.toFixed(3), who, +r.mouthO.toFixed(3), r.mouth.visible, !!(sp && sp.obj === obj)]);
      }
    };
  });
  const listen = {};
  let introMoved = true;
  for (const [at, who] of lines.intro) {
    if (who !== "hero" && who !== "toad" && who !== "ape" && who !== "brother" && who !== "dino" && who !== "jr") continue;
    // the listeners' heads just before the line, and a second into it
    // (sampled half a second and a second into the line, the nearer of the two: the big ape
    // is flung 0.7 s after his line starts, and a head that is still turning counts at 1 s)
    let before = null;
    const samples = [];
    if (who !== "hero") { await atReal(at - 0.15, 4); before = await pose(); await atReal(at + 0.5); samples.push([await pose(), await headOf(who)]); }
    await atReal(at + 1.0);
    if (who !== "hero") samples.push([await pose(), await headOf(who)]);
    if (!(await speakerMoved("intro", at, who))) introMoved = false;
    if (who !== "hero" && before) listen["intro " + at + " " + who] = listeners(who, before, samples);
    if (at === 5.5) await shot("1-lantern");
    if (at === 10.5) {
      await shot("2-best-star");
      // the mushroom friend's model has a skeleton of its own (js/models.js): he jumps with both arms up
      await atReal(12.3);
      const tp = (await pose()).toad;
      c.ok("the mushroom friend's arms move (the skeleton built for his model): both up as he jumps for joy",
        tp.arms.length === 2 && tp.arms.every(([x]) => x < -2) && armMove(tp, rest.toad) > 2, { arms: tp.arms.map(a => a.map(v => +v.toFixed(2))), rest: rest.toad.arms });
      await shot("2b-toad-up");
    }
    if (at === 20.3) await shot("4-too-happy");
  }
  c.ok("the opening: every line's speaker moves out of his rest pose within a second of his line", introMoved, moved);
  // the mouth moves while its owner says a line (opens wide and shuts again, several times) and
  // stays shut, hidden, the rest of the time (others speaking, or after his line)
  const mouths = await ev(() => window.__mouths), mouthOf = {};
  for (const who of ["brother", "jr"]) {
    const rows = mouths.filter(r => r[1] === who), talk = rows.filter(r => r[4]);
    const ends = talk.map(r => r[0]), quiet = rows.filter(r => !r[4] && !ends.some(t => Math.abs(r[0] - t) < 0.4));
    let opens = 0, up = false;
    for (const [, , o] of talk) { if (!up && o > 0.6) { opens++; up = true; } else if (up && o < 0.25) up = false; }
    mouthOf[who] = { talkFrames: talk.length, opens, maxTalk: Math.max(...talk.map(r => r[2])), minTalk: Math.min(...talk.map(r => r[2])),
      quietFrames: quiet.length, maxQuiet: Math.max(0, ...quiet.map(r => r[2])), shownQuiet: quiet.filter(r => r[3]).length };
  }
  c.ok("the brother's and the young villain's mouths open and shut while each says his lines, and stay shut otherwise",
    Object.values(mouthOf).every(m => m.talkFrames > 20 && m.opens >= 4 && m.maxTalk > 0.8 && m.minTalk < 0.2 && m.quietFrames > 60 && m.maxQuiet < 0.06 && m.shownQuiet === 0), mouthOf);
  const turnedToward = (rows) => rows.filter(([, a0, a1]) => a1 < a0 - 8 || a1 < 15).length;
  const lookRows = Object.entries(listen).filter(([, rows]) => rows.length >= 2);
  c.ok("the opening: when a friend speaks (and two or more can see him), at least two listeners turn their heads to him",
    lookRows.length >= 2 && lookRows.every(([, rows]) => turnedToward(rows) >= 2), listen);

  // the young villain comes down: everyone starts, then looks up at him
  await ev(() => { const d = window.__dbg; d.Story.skip(true); });
  await ev(() => { window.__dbg.state === "PLAYING" && window.goToMenu(); });
  await page.click("#playBtn");
  await page.waitForFunction(() => window.__dbg.state === "STORY");
  await ev(() => { window.__dbg.pause = true; });
  await atScript(8.7, 4);
  const pre = await pose();
  await atScript(9.08, 3);
  const start = await pose();
  c.ok("as the young villain comes down, the friends start (arms up before their faces)", ["brother", "ape", "dino"].filter(k => start[k].startle > 0.5).length >= 3,
    Object.fromEntries(Object.entries(start).map(([k, v]) => [k, +v.startle.toFixed(2)])));
  await atScript(10.6, 40);
  const up = await pose(), jrHead = await headOf("jr");
  const upRows = ["brother", "ape", "dino"].map(k => [k, +angleTo(pre[k].look, jrHead).toFixed(1), +angleTo(up[k].look, jrHead).toFixed(1)]);
  c.ok("then they turn round and look up at him while he hovers over the house (two or more heads turn toward him)", turnedToward(upRows) >= 2, upRows);
  c.ok("the mushroom friend turns his whole body toward him", Math.abs(up.toad.body[2]) > 0.6, { turn: +up.toad.body[2].toFixed(2) });
  await shot("3-villain");
  // the whirl of paint: arms before the faces
  await atScript(14.2, 30);
  const whirl = await pose();
  const guard = ["brother", "ape", "dino", "toad"].map(k => [k, +whirl[k].startle.toFixed(2), +armMove(whirl[k], rest[k]).toFixed(2)]);
  c.ok("in the whirl of paint the friends hold their arms before their faces", guard.every(([, s, a]) => s > 0.8 && a > 0.6) && whirl.toad.body[1] < -0.1,
    { guard, toadLean: +whirl.toad.body[1].toFixed(2) });
  await shot("5-whirl");
  // flung: the dinosaur's arms move all along the way
  await atScript(16.1, 6);
  const fl = await sway("dino", 10), flApe = await (async () => { await atScript(16.4, 6); return sway("ape", 10); })();
  c.ok("a friend flung into space moves his arms all the way (not one fixed pose)", fl > 0.5 && flApe > 0.5, { dino: +fl.toFixed(2), ape: +flApe.toFixed(2) });
  await shot("6-flung");
  // the brothers meet in the air for a moment, reaching for each other, then drift apart
  const meetAt = async (t) => { await atScript(t, 6); return ev(() => { const S = window.__dbg.Story.debug, a = new THREE.Vector3(), b = new THREE.Vector3();
    S.cast.brother.getWorldPosition(a); player.getWorldPosition(b);
    return { d: +a.distanceTo(b).toFixed(2), visible: S.cast.brother.visible, brother: (S.plan.brother || []).map(([n, k]) => n + ":" + k.toFixed(2)), hero: (S.plan.hero || []).map(([n, k]) => n + ":" + k.toFixed(2)) }; }); };
  const met = await meetAt(18.0), hm = await heroPose(), bm = (await pose()).brother;
  c.ok("the brothers meet in the air: the brother flies beside the hero, both reaching out (his right hand, the brother's free one)",
    met.visible && met.d < 3 && hm.hR[0] < -0.35 && bm.arms.some(([, z]) => Math.abs(z) > 0.7), Object.assign(met, { hR: hm.hR, brotherArms: bm.arms.map(a => a.map(v => +v.toFixed(2))) }));
  await shot("6b-brothers");
  const apart = await meetAt(19.3);
  c.ok("then they drift apart (the brother gone, or far away)", !apart.visible || apart.d > 6, apart);
  // the hero's flight down to Wind Gardens: a fist ahead, lying forward
  await atScript(19.5, 4);
  const hf = await heroPose();
  c.ok("the hero flies down to Wind Gardens lying forward with a fist ahead", hf.lay > 0.7 && hf.hR[2] > hf.head[2], hf);
  await shot("7-hero-flies");
  // on star 1 (the opening watched to its end) he arrives as on every star: a look around and a
  // fist; then play goes on clean
  await ev(() => { const d = window.__dbg; for (let i = 0; i < 60 * 90 && d.state === "STORY"; i++) { if (d.Story.waiting) d.Story.next(); d.step(1); } d.step(20); });
  const arrive1 = await heroPose();
  c.ok("when play starts on star 1 he looks around (upright, his rig not turned)", arrive1.gesture.some(g => g.startsWith("look")) && Math.abs(arrive1.lay) < 0.05 && Math.abs(arrive1.turn) < 0.05, arrive1);
  await ev(() => window.__dbg.step(120));
  const playPose = await heroPose();
  c.ok("then he carries no gesture: standing upright, rig not turned", playPose.gesture.length === 0 && Math.abs(playPose.lay) < 0.05 && Math.abs(playPose.turn) < 0.05, playPose);

  // ---- the homecoming ----
  await ev(() => { window.goToStar(3); window.__dbg.step(30); finishJourney(); const d = window.__dbg; for (let i = 0; i < 60 * 4 && d.state === "VICTORY"; i++) d.step(1); });
  await page.waitForFunction(() => window.__dbg.state === "STORY" && window.__dbg.story.kind === "ending", null, { timeout: 15000 });
  await ev(() => { window.__dbg.pause = true; });
  let endMoved = true;
  const endListen = {};
  // the high five at home: the brothers, face to face and close, right hands up and meeting (the
  // hero jumps to it); the bodies, the hands and how each faces the other, in world units
  const fiveAt = async (t) => { await atReal(t, 4); return ev(() => {
    const S = window.__dbg.Story.debug, V = THREE.Vector3, bro = S.bodies.brother;
    const rig = Characters.rigs().find(r => { for (let p = r.root; p; p = p.parent) if (p === S.cast.brother) return true; return false; });
    const hand = new V(); player.userData.bones.HandR_028.getWorldPosition(hand);
    const arm = rig.walk.arms.filter(A => A).sort((a, b) => a.rotation.x - b.rotation.x)[0], root = arm.getWorldPosition(new V());
    let end = root.clone(), far = 0;                               // the brother's hand: the end of his raised arm
    arm.updateWorldMatrix(true, true);
    arm.traverse(o => { if (!o.isMesh) return; o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox;
      const p = o.localToWorld(new V((bb.min.x + bb.max.x) / 2, bb.min.y, (bb.min.z + bb.max.z) / 2)); if (p.distanceTo(root) > far) { far = p.distanceTo(root); end = p; } });
    const hb = playerRig.getWorldPosition(new V()), bb = bro.getWorldPosition(new V());
    const up = S.UP, ground = player.getWorldPosition(new V()), r2 = v => +v.toFixed(2);
    const inHero = playerRig.worldToLocal(bb.clone()).normalize(), inBro = bro.worldToLocal(hb.clone()).normalize();
    return { bodies: r2(hb.distanceTo(bb)), hands: r2(hand.distanceTo(end)), faceHero: r2(inHero.z), faceBro: r2(inBro.z), broArm: r2(arm.rotation.x),
      heroHand: r2(hand.clone().sub(ground).dot(up)), jump: r2(hb.clone().sub(ground).dot(up)),
      plan: [...(S.plan.hero || []), ...(S.plan.brother || [])].filter(([n]) => n === "five").length };
  }); };
  let fived = false;
  for (const [at, who] of lines.ending) {
    let before = null;
    const samples = [];
    if (!fived && at > 20.5) {
      fived = true;
      const rest5 = await fiveAt(18.7), slap = await fiveAt(19.97);
      c.ok("the high five at home: the brothers face each other close by, right hands up and meeting, the hero jumping to it",
        slap.plan === 2 && slap.bodies < 1 && slap.bodies < rest5.bodies - 0.5 && slap.faceHero > 0.9 && slap.faceBro > 0.9 && slap.hands < 0.3 && slap.broArm < -1.8 && slap.jump > 0.15 && slap.heroHand > 1.2,
        { before: rest5, slap });
      await shot("12a-high-five");
      const after = await fiveAt(21.3);
      c.ok("after the high five they step back (bodies apart again, no gesture left)", after.plan === 0 && after.bodies > 1.4, after);
    }
    if (who !== "hero") { await atReal(at - 0.15, 4); before = await pose(); await atReal(at + 0.5); samples.push([await pose(), await headOf(who)]); }
    await atReal(at + 1.0);
    if (who !== "hero") samples.push([await pose(), await headOf(who)]);
    if (!(await speakerMoved("ending", at, who))) endMoved = false;
    if (who !== "hero" && before && at > 16) endListen["ending " + at + " " + who] = listeners(who, before, samples);
    if (at === 4.5) await shot("8-follow-the-rainbow");
    if (at === 24.6) await shot("9-can-i-stay");
    if (at === 21.5) {
      // "Banana party!": the big ape beats his chest, both fists up before it, in turn
      const p = (await pose()).ape, beat = await sway("ape", 8);
      c.ok("\"Banana party!\": the big ape beats his chest (both arms up before it, moving)", p.arms.length >= 2 && p.arms.every(([x]) => x < -1.2) && beat > 0.25,
        { arms: p.arms.map(a => a.map(v => +v.toFixed(2))), beat: +beat.toFixed(2) });
      await shot("12-banana-party");
    }
    if (at === 27.7) {
      const hw = await heroPose();
      const gap = (p) => Math.hypot(p.hR[0] - p.hL[0], p.hR[1] - p.hL[1], p.hR[2] - p.hL[2]);
      c.ok("\"Welcome home\": the hero turns toward the young villain with open arms (hands farther apart than at rest)", Math.abs(hw.turn) > 0.3 && gap(hw) > gap(heroRest) + 0.2,
        { turn: hw.turn, gap: +gap(hw).toFixed(2), restGap: +gap(heroRest).toFixed(2) });
      await shot("10-welcome-home");
    }
  }
  c.ok("the homecoming: every line's speaker moves out of his rest pose within a second of his line", endMoved, Object.fromEntries(Object.entries(moved).filter(([k]) => k.startsWith("ending"))));
  const endRows = Object.entries(endListen).filter(([, rows]) => rows.length >= 2);
  c.ok("the homecoming, at home: when a friend speaks, at least two listeners turn their heads to him", endRows.length >= 2 && endRows.every(([, rows]) => turnedToward(rows) >= 2), endListen);
  // everyone waves goodbye as the camera pulls away
  await atReal(34, 30);
  const bye = await pose(), heroBye = await heroPose();
  const waving = {};
  for (const k of ["brother", "ape", "dino", "toad", "jr"]) waving[k] = +(await sway(k, 8)).toFixed(2);
  c.ok("at the end of the homecoming everyone waves: arms up and moving, the hero's hand over his head",
    ["brother", "ape", "dino", "toad", "jr"].every(k => armMove(bye[k], rest[k]) > 1 && waving[k] > 0.25) && heroBye.hR[1] > heroBye.head[1],
    { waving, arms: Object.fromEntries(["brother", "ape", "dino", "toad", "jr"].map(k => [k, +armMove(bye[k], rest[k]).toFixed(2)])), heroHand: heroBye.hR, heroHead: heroBye.head });
  await shot("11-goodbye");

  // ---- the flights between stars ----
  const flight = await ev(() => {
    const step = 1 / 60, out = { samples: [] };
    const bones = () => { const b = player.userData.bones; player.updateMatrixWorld(true);
      const W = n => { const v = new THREE.Vector3(); player.worldToLocal(b[n].getWorldPosition(v)); return v.toArray().map(x => +x.toFixed(2)); };
      return { hR: W("HandR_028"), hL: W("HandL_020"), head: W("Head_011"), sR: W("ArmR_026"), lay: +playerRig.rotation.x.toFixed(2),
        knee: +(b.KneeL_04.rotation.z - player.userData.restRot.KneeL_04.z).toFixed(2) }; };
    window.goToMenu(); __dbg.goTo(0);
    P.painted = false;
    P.pos.copy(active.center).addScaledVector(active.exitDir, active.radius + 1);
    startTransition(1);
    const tr = transition, next = planets[1];
    let launch = null, mid = null, near = null;
    for (let f = 1; transition && f < 60 * 60; f++) {
      updateTransition(step);
      if (!transition) break;
      const d = P.pos.distanceTo(next.center) / next.radius;
      if (!launch && tr.t >= 0.45) launch = bones();
      if (!mid && tr.t / tr.dur >= 0.5) mid = bones();
      if (!near && d < 1.2) near = bones();
    }
    out.launch = launch; out.mid = mid; out.near = near;
    // after the landing: he looks around (the arrival scene), raises a fist, then plays as usual;
    // the head's turn is measured against its turn once the arrival is over
    const headQ = () => { player.updateMatrixWorld(true); return player.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(player.userData.bones.Head_011.getWorldQuaternion(new THREE.Quaternion())); };
    const now = () => Object.assign(bones(), { gesture: (P.gesture || []).filter(g => g.k > 0.05).map(g => g.name + ":" + g.k.toFixed(2)), scene: Drama.id, t: P.act ? +P.act.t.toFixed(2) : null });
    let lookQ = null, lookYaw = 0;
    for (let i = 0; i < 150; i++) {
      __dbg.step(1);
      if (P.act && P.act.t >= 0.28 && P.act.t < 0.7) { const q = headQ(); if (!lookQ) { out.look = now(); lookQ = []; } lookQ.push(q); }
      if (P.act && P.act.t >= 1.25 && !out.fist) out.fist = now();
    }
    out.after = Object.assign(bones(), { gesture: !!P.gesture, state: __dbg.state });
    const q0 = headQ();
    out.look.yaw = +Math.max(...lookQ.map(q => q.angleTo(q0))).toFixed(2);
    // the arrival again, now outside a scene: a step forward ends it at once
    P.act = arrivalAct(); P.act.t = 0.3; __dbg.step(2);
    const before = !!P.gesture;
    keys["KeyW"] = true; __dbg.step(2); keys["KeyW"] = false;
    out.cancel = { before, after: !!P.gesture, act: P.act };
    // the ambush on the flight out of star 2: the paint hits and he flinches
    __dbg.goTo(1);
    P.painted = false;
    P.pos.copy(active.center).addScaledVector(active.exitDir, active.radius + 1);
    startTransition(2);
    const ta = transition;
    for (let f = 1; transition && f < 60 * 60; f++) {
      updateTransition(step);
      if (!transition) break;
      if (ta.ambush && ta.ambush.hitT !== undefined && ta.t - ta.ambush.hitT >= 0.4 && !out.flinch) {
        out.flinch = Object.assign(bones(), { gesture: P.gesture.filter(g => g.k > 0.05).map(g => g.name + ":" + g.k.toFixed(2)) });
      }
      // then he wipes the paint off his face: the hand before it, going from side to side
      const since = ta.ambush && ta.ambush.hitT !== undefined ? ta.t - ta.ambush.hitT : -1;
      if (since >= 1.8 && !out.wipe) out.wipe = Object.assign(bones(), { gesture: P.gesture.filter(g => g.k > 0.05).map(g => g.name + ":" + g.k.toFixed(2)) });
      if (since >= 1.8 && !out.wipeHands) out.wipeHands = [];
      if (out.wipeHands && since < 2.45) out.wipeHands.push(bones().hR[0]);
      if (since >= 2.45) break;
    }
    return out;
  });
  const { launch, mid, near, after, flinch } = flight;
  c.ok("the launch: a fist up over his head", launch && launch.hR[1] > launch.head[1], launch);
  c.ok("in the middle of the flight he lies forward with a fist ahead", mid && mid.lay > 0.7 && mid.hR[2] > mid.head[2], mid);
  c.ok("near the next star his feet come down and his arms go out (upright, knees bent)", near && near.lay < 0.25 && near.knee > 0.4 && Math.abs(near.hR[0] - near.hL[0]) > 0.6, near);
  c.ok("his pose changes along the flight (not frozen)", launch && mid && near && launch.hR.join() !== mid.hR.join() && mid.hR.join() !== near.hR.join(), { launch: launch && launch.hR, mid: mid && mid.hR, near: near && near.hR });
  const { look, fist, cancel } = flight;
  c.ok("on landing on a new star he looks around (the head turns to the side) in the arrival scene", look && look.scene === "arrival" && look.gesture.some(g => g.startsWith("look")) && look.yaw > 0.4, look);
  c.ok("then he raises a fist over his head", fist && fist.gesture.some(g => g.startsWith("fist")) && fist.hR[1] > fist.head[1], fist);
  c.ok("after the arrival he stands and walks as usual (no gesture, upright)", after.state === "PLAYING" && !after.gesture && Math.abs(after.lay) < 0.05, after);
  c.ok("moving ends the arrival's gesture at once", cancel.before && !cancel.after && cancel.act === null, cancel);
  c.ok("in the young villain's ambush he flinches when the paint hits (hands before his face)", flinch && flinch.gesture.some(g => g.startsWith("cower")) && flinch.hR[1] > flinch.sR[1] - 0.15 && flinch.hR[2] > flinch.sR[2], flinch);
  const { wipe, wipeHands } = flight, gap3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const sweep = wipeHands && wipeHands.length ? Math.max(...wipeHands) - Math.min(...wipeHands) : 0;
  c.ok("then he wipes the paint off his face (the right hand before it, going from side to side)",
    wipe && wipe.gesture.some(g => g.startsWith("wipe")) && gap3(wipe.hR, wipe.head) < 0.45 && wipe.hR[2] > wipe.head[2] - 0.05 && sweep > 0.08,
    wipe && { hR: wipe.hR, head: wipe.head, gap: +gap3(wipe.hR, wipe.head).toFixed(2), sweep: +sweep.toFixed(2), gesture: wipe.gesture });

  // ---- the short scenes inside the levels ----
  // in the middle of each scene: the hero's act (his hand up) and, where there is one, the freed
  // friend's gesture (the big ape beats his chest, turned to the hero); after it nothing is left
  const sceneNow = (friendKey) => ev((friendKey) => {
    const d = window.__dbg, b = player.userData.bones, V = THREE.Vector3; player.updateMatrixWorld(true);
    const W = n => player.worldToLocal(b[n].getWorldPosition(new V())).toArray().map(x => +x.toFixed(2));
    const o = friendKey && eval("(" + friendKey + ")")();
    let friend = null;
    if (o) {
      const show = x => { for (let p = x; p; p = p.parent) { if (!p.visible) return false; if (p.isScene) return true; } return false; };
      const rig = Characters.rigs().find(r => r.walk && r.walk.arms.length && show(r.probe) && (() => { for (let p = r.root; p; p = p.parent) if (p === o) return true; return false; })());
      const at = o.getWorldPosition(new V()), up = at.clone().sub(d.active.center).normalize();
      const fwd = new V(0, 0, 1).transformDirection(o.matrixWorld), to = P.pos.clone().sub(at);
      to.addScaledVector(up, -to.dot(up)).normalize(); fwd.addScaledVector(up, -fwd.dot(up)).normalize();
      friend = { gest: rig && rig.gest ? rig.gest.map(g => g.name).join() : null, arms: rig ? rig.walk.arms.map(A => A && +A.rotation.x.toFixed(2)) : [], facing: +fwd.dot(to).toFixed(2) };
    }
    return { scene: Drama.id, act: P.act && P.act.scene, gesture: (P.gesture || []).filter(g => g.k > 0.05).map(g => g.name), hR: W("HandR_028"), head: W("Head_011"), friend };
  }, friendKey ? friendKey.toString() : null);
  const inScene = async (setup, id, friendKey) => {
    await ev(([setup, id]) => { eval("(" + setup + ")")(); const d = window.__dbg;
      for (let i = 0; i < 60 * 25 && Drama.id !== id; i++) { d.setInvuln(2); d.step(1); }
      d.step(Math.round(Drama.id === id ? 45 : 0)); }, [setup.toString(), id]);
    await frames(24);
    return sceneNow(friendKey);
  };
  const afterScene = (friendKey) => ev(async (fk) => { const d = window.__dbg; for (let i = 0; i < 120; i++) d.step(1); await new Promise(r => { let i = 0; const f = () => (++i >= 6 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); });
    const o = fk && eval("(" + fk + ")")();
    const rigs = o ? Characters.rigs().filter(r => { for (let p = r.root; p; p = p.parent) if (p === o) return true; return false; }) : [];
    return { scene: Drama.id, act: P.act && P.act.scene, gesture: !!P.gesture, friendGest: rigs.some(r => r.gest) }; }, friendKey ? friendKey.toString() : null);
  const levelScenes = {};
  await ev(() => { window.goToMenu(); window.__dbg.goTo(0); window.__dbg.step(20); });
  levelScenes.brother = await inScene(() => { const d = window.__dbg, wg = d.WindGardens.debug; d.WindGardens.reset(); d.health = 3;
    const lp = wg.coordsOf(wg.leverPos()); d.place(lp.s - 1.9, lp.l, 0.3); d.step(30); d.setInvuln(99); wg.setBladeAngle(Math.PI - 0.13); d.punch(); d.step(120);
    const b = wg.coordsOf(wg.bladeBase()); d.place(b.s - 1.5, b.l, 0.3); d.step(60); }, "brother-found");
  await shot("13-brother-found");
  levelScenes.brotherAfter = await afterScene();
  const mineApe = () => window.__dbg.BasaltMines.debug.models().dk;
  levelScenes.mine = await inScene(() => { const d = window.__dbg; d.goTo(1); d.step(20); const bm = d.BasaltMines.debug;
    d.BasaltMines.reset(); d.P.hasPower = true; d.health = 3; d.setInvuln(0); bm.luigiReady(); bm.setSwitch(true);
    d.place(109.9, 0, 9.05, true); d.step(10); d.powerPunch(); d.step(24); d.place(104, 7, 9.05); d.step(1); }, "mine-rescue", mineApe);
  await shot("14-ape-free");
  levelScenes.mineAfter = await afterScene(mineApe);
  const cageApe = () => window.__dbg.FurnaceMoon.debug.models().dk;
  levelScenes.cage = await inScene(() => { const d = window.__dbg; window.goToStar(3); d.step(30); const f = d.FurnaceMoon.debug;
    d.FurnaceMoon.reset(); f.skipToBowser(); d.place(86, 0, 0.2);
    for (let i = 0; i < 60 * 16 && !(f.state.capture && f.state.capture.i === 1 && Drama.id === "boss-capture"); i++) d.step(1);
    Drama.dismiss(); d.step(200);
    const cg = f.layout.cages[1]; d.health = 3;
    const bw0 = f.bowser, toS = bw0.s - cg.s, toL = bw0.l - cg.l, n = Math.hypot(toS, toL) || 1, ps = cg.s + toS / n * 2.6, pl = cg.l + toL / n * 2.6;
    for (let k = 0; k < 600 && f.bowser.state !== "idle"; k++) { d.setInvuln(2); d.step(1); }
    f.setBowser("snort"); let cracked = false;
    for (let k = 0; k < 60 * 6 && !cracked; k++) { d.setInvuln(2); if (f.bowser.state === "snort") d.place(ps, pl, f.terrainH(ps, pl) + 0.05); else if (f.bowser.state === "charge") d.place(ps - toL / n * 4, pl + toS / n * 4, 0.3); d.step(1); cracked = f.cages[1] === "cracked"; }
    const ns = cg.s + toS / n * 2.2, nl = cg.l + toL / n * 2.2; d.place(ns, nl, f.terrainH(ns, nl) + 0.05); d.step(2);
    d.P.face.copy(f.worldPos(cg.s, cg.l, 0).sub(f.worldPos(ns, nl, 0))).normalize(); d.camDir.copy(d.P.face);
    d.powerPunch(); }, "cage-dk", cageApe);
  await shot("15-cage-ape");
  levelScenes.cageAfter = await afterScene(cageApe);
  const { brother: sb, mine: sm, cage: sc } = levelScenes, handUp = x => x.hR[1] > x.head[1];
  const drums = x => x.friend && x.friend.gest === "drum" && x.friend.arms.filter(a => a !== null).every(a => a < -1.2) && x.friend.facing > 0.7;
  c.ok("star 1, the brother found: the hero waves back to him (his act in the scene, the hand over his head)", sb.scene === "brother-found" && sb.act === "brother-found" && sb.gesture.includes("wave") && handUp(sb), sb);
  c.ok("star 2, the big ape free: he turns to the hero and beats his chest, the hero raises both arms", sm.scene === "mine-rescue" && sm.gesture.includes("up") && handUp(sm) && drums(sm), sm);
  c.ok("star 4, a cage bursts: the freed ape beats his chest turned to the hero, the hero raises a fist", sc.scene === "cage-dk" && sc.gesture.includes("fist") && handUp(sc) && drums(sc), sc);
  c.ok("after each of these scenes the hero and the friend carry no gesture", [levelScenes.brotherAfter, levelScenes.mineAfter, levelScenes.cageAfter].every(a => !a.scene && !a.act && !a.gesture && !a.friendGest),
    { brother: levelScenes.brotherAfter, mine: levelScenes.mineAfter, cage: levelScenes.cageAfter });

  c.ok("no page errors", h.errors.length === 0, h.errors);
  const failed = c.report();
  await h.close();
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
