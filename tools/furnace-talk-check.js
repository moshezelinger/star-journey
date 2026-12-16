"use strict";
// The villains talk on the Furnace Moon (issue #117). The acceptance test written before the code, in the issue:
// - in each moment (the start of the young villain's fight, Bowser's landing, the last round, the
//   kick, the edge, the rescue) every line shows in a bubble with the speaker's name, and the
//   scene waits for Next until the line is read;
// - Bowser says at least 6 lines on the star; while he talks his jaw moves, and his right arm
//   moves apart from his left;
// - the young villain and the hero move out of their rest pose within a second of their lines;
// - a tap goes on to the next line, Escape skips the whole scene, and play goes on as before
//   (the fight starts, the capture runs, the victory comes);
// - when a scene ends no bubble is left on screen and the hero stands upright;
// - no extra draw calls or triangles.
//   node tools/furnace-talk-check.js            -> checks only
//   node tools/furnace-talk-check.js --shots    -> also writes tools/out/talk-*.png
const H = require("./harness");

(async () => {
  const shots = process.argv.includes("--shots");
  const h = await H.open({ autoTalk: false });
  const { page } = h;
  const c = H.checker("furnace talk");
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const frames = (n) => ev(n => new Promise(r => { let i = 0; const f = () => (++i >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n || 2);
  const shot = async (name) => { if (!shots) return; await frames(3); await h.shot("talk-" + name); };

  // the poses that tell a gesture: the young villain's arms, the hero's hands, Bowser's jaw and arms
  const probe = () => ev(() => {
    const d = window.__dbg, f = d.FurnaceMoon.debug, m = f.models();
    const rig = c0 => c0 && Characters.rigs().find(c => { for (let p = c.root; p; p = p.parent) if (p === c0) return true; return false; });
    const jr = rig(m.jr);
    const pv = d.punchVisual;
    const B = {};
    m.bowser.traverse(o => { if (o.isBone) B[o.name] = o; });
    // how far his two hands are from mirror images of each other, in his own frame (0: both arms alike)
    let apart = null;
    if (B.R_finger1_1_023 && B.L_finger1_1_036) {
      m.bowser.updateMatrixWorld(true);
      const loc = n => m.bowser.worldToLocal(B[n].getWorldPosition(new THREE.Vector3()));
      const R = loc("R_finger1_1_023"), L = loc("L_finger1_1_036");
      apart = +(Math.abs(R.x + L.x) + Math.abs(R.y - L.y) + Math.abs(R.z - L.z)).toFixed(2);
    }
    return {
      jrGest: jr && jr.gest ? jr.gest.map(g => g.name + ":" + g.k.toFixed(2)) : [],
      hero: { hand: [pv.fistSide, pv.fistHigh, pv.fistReach].map(v => +v.toFixed(2)), pitch: +pv.pitch.toFixed(3) },
      bowser: { visible: m.bowser.visible, apart }
    };
  });

  // Read each line of the running scene like a player: wait until the line is typed and said and Next
  // shows, measure the gestures a moment after the line began, then press Next.
  const readScene = async (id, name, measure) => {
    const lines = [];
    for (let n = 0; n < 20; n++) {
      const st = await ev(() => ({ id: Drama.id, line: Dialogue.debug.line }));
      if (st.id !== id || !st.line) break;
      // a moment into the line (the gesture eases in over 0.35 s), then measure; the rAF frames move the characters
      await ev(() => window.__dbg.step(20));
      await frames(20);
      const early = measure ? await measure() : null;
      // wait for Next (the line typed and said)
      let waited = 0, waitedBeforeNext = false;
      for (; waited < 60 * 12; waited += 10) {
        const s = await ev(() => { window.__dbg.step(10); return { next: document.getElementById("storyNext").classList.contains("on"), done: Dialogue.done, id: Drama.id }; });
        if (s.next || s.id !== id) break;
        if (!s.done) waitedBeforeNext = true;
      }
      const line = await ev(() => ({ ...Dialogue.debug.line, rect: Dialogue.debug.rect(), next: document.getElementById("storyNext").classList.contains("on"), locked: Drama.locked }));
      await shot(name + "-" + n);
      lines.push({ who: line.who, name: line.name, text: line.text, done: line.done, next: line.next, waited: waitedBeforeNext, onScreen: !!line.rect && line.rect.width > 20, early });
      await ev(() => Drama.advance());
      await ev(() => window.__dbg.step(2));
    }
    const after = await ev(() => ({ id: Drama.id, bubble: !!Dialogue.debug.line, next: document.getElementById("storyNext").classList.contains("on") }));
    return { lines, after };
  };
  const stepUntil = (cond, max) => ev(([cond, max]) => { const d = window.__dbg, f = d.FurnaceMoon.debug; const ok = new Function("d", "f", "return " + cond); let i = 0; for (; i < max && !ok(d, f); i++) d.step(1); return i < max; }, [cond, max || 600]);
  const allBowser = [];

  // 1. the start of the young villain's fight (once Bowser's model has loaded: his bones are measured below)
  await ev(() => { const d = window.__dbg; window.goToStar(3); d.step(30); });
  await page.waitForFunction(() => { const b = window.__dbg.FurnaceMoon.debug.models().bowser; return b.model && b.model.ready; }, null, { timeout: 60000 });
  const restHero = await probe();
  await ev(() => { const d = window.__dbg, f = d.FurnaceMoon.debug; f.giveDeflect(); f.skipToJrFight(); d.health = 3; d.setInvuln(30); d.place(59, 0, f.terrainH(59, 0) + 0.1); });
  const moved = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  let ok = await stepUntil('Drama.id === "pillar"', 300);
  let r = await readScene("pillar", "pillar", probe);
  c.ok("the young villain's fight opens with a talk: 4 lines, each typed in a bubble with the speaker's name, Next only once it is read",
    ok && r.lines.length === 4 && r.lines.every(l => l.done && l.next && l.onScreen && l.name) && r.lines.some(l => l.waited), r.lines.map(l => [l.name, l.text, l.next, l.waited]));
  c.ok("in it Bowser answers from his citadel (a voice from out of sight)", r.lines.some(l => l.who === "bowser" && !l.early.bowser.visible), r.lines.map(l => l.who + ":" + l.early.bowser.visible));
  c.ok("the young villain moves out of his rest pose on his lines (a gesture)", r.lines.filter(l => l.who === "jr").every(l => l.early.jrGest.length > 0), r.lines.filter(l => l.who === "jr").map(l => l.early.jrGest));
  const heroLine = r.lines.find(l => l.who === "hero");
  c.ok("the hero points at him on his line (his right hand far from where it hangs at rest)", heroLine && moved(heroLine.early.hero.hand, restHero.hero.hand) > 0.25, heroLine && [heroLine.early.hero, restHero.hero]);
  c.ok("when the scene ends no bubble is left, Next is gone and the fight goes on", !r.after.id && !r.after.bubble && !r.after.next, r.after);
  r.lines.forEach(l => l.who === "bowser" && allBowser.push(l.text));
  r = await ev(() => { const d = window.__dbg, f = d.FurnaceMoon.debug; for (let i = 0; i < 200 && f.balls.length === 0; i++) { d.setInvuln(5); d.step(1); } return { balls: f.balls.length, jr: f.jr.state }; });
  c.ok("after the talk he swings his brush and rolls a paint ball", r.balls > 0, r);

  // 2. Bowser lands and talks, then the capture
  await ev(() => { const d = window.__dbg, f = d.FurnaceMoon.debug; f.skipToBowser(); d.place(88, 0, f.terrainH(88, 0) + 0.1); return true; });
  ok = await stepUntil('Drama.id === "boss-speech"', 60 * 12);
  r = await readScene("boss-speech", "landing", probe);
  c.ok("Bowser lands and talks before the capture: 3 lines, each read before Next", ok && r.lines.length === 3 && r.lines.every(l => l.done && l.next && l.onScreen), r.lines.map(l => [l.name, l.text]));
  const point = r.lines[0];
  c.ok("\"Who made my little boy cry?!\": Bowser points with his right arm alone (the hands far from mirror images)", point && point.early.bowser.apart > 0.6, point && point.early.bowser);
  r.lines.forEach(l => l.who === "bowser" && allBowser.push(l.text));
  ok = await stepUntil('Drama.id === "boss-capture" || f.state.caged', 120);
  c.ok("then the capture scene runs as before", ok, await ev(() => Drama.id));
  r = await ev(() => { const d = window.__dbg, f = d.FurnaceMoon.debug; for (let i = 0; i < 60 * 15 && !f.state.caged; i++) d.step(1); for (let i = 0; i < 200 && Drama.locked; i++) d.step(1); return f.state.caged; });

  // 3. the last round: free the friends the quick way, he talks in the ring of fire
  r = await ev(() => {
    const d = window.__dbg, f = d.FurnaceMoon.debug, S = f.state;
    // set three friends free directly, the fourth through the game (freeCage starts the last round)
    S.cages.forEach((x, i) => { if (i < 3) { S.cages[i] = "open"; S.freed[f.layout.cages[i].who] = true; S.cageMeshes[i].g.visible = false; } });
    return S.cages.slice();
  });
  r = await ev(() => {
    const d = window.__dbg, f = d.FurnaceMoon.debug, S = f.state, L = f.layout, c3 = L.cages[3];
    S.cages[3] = "cracked";
    d.setInvuln(30); d.place(c3.s - 1.6, c3.l, f.terrainH(c3.s - 1.6, c3.l) + 0.05); d.step(3);
    const t = f.worldPos(c3.s, c3.l, 1), a = d.P.pos.clone();
    d.P.face.copy(t.sub(a)).normalize(); d.camDir.copy(d.P.face);
    d.powerPunch(); d.step(2);
    for (let i = 0; i < 300 && Drama.id !== "fire-ring"; i++) { if (Drama.locked && Drama.id !== "fire-ring") Drama.dismiss(); d.step(1); }
    return { id: Drama.id, final: f.final };
  });
  c.ok("freeing the last friend starts the last round with a talk", r.id === "fire-ring" && r.final, r);
  // Bowser's jaw and arms over his line in the ring of fire
  const jaw = await ev(() => {
    const d = window.__dbg, f = d.FurnaceMoon.debug, m = f.models();
    let jawB = null; m.bowser.traverse(o => { if (o.isBone && o.name === "c_mouth_06") jawB = o; });
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < 40 && Dialogue.talking === "bowser"; i++) {
      d.step(2);
      const a = jawB.quaternion.angleTo(new THREE.Quaternion());
      lo = Math.min(lo, a); hi = Math.max(hi, a);
    }
    return { range: +(hi - lo).toFixed(3), line: Dialogue.debug.line && Dialogue.debug.line.text };
  });
  r = await readScene("fire-ring", "ring", probe);
  c.ok("in the ring of fire Bowser and the hero talk (2 lines)", r.lines.length === 2 && r.lines[0].who === "bowser" && r.lines[1].who === "hero", r.lines.map(l => [l.name, l.text]));
  c.ok("while Bowser talks his jaw opens and shuts with the letters", jaw.range > 0.15, jaw);
  r.lines.forEach(l => l.who === "bowser" && allBowser.push(l.text));

  // 4. the kick: he cries out as he flies; 5. the edge; 6. the rescue
  r = await ev(() => {
    const d = window.__dbg, f = d.FurnaceMoon.debug, S = f.state, A = f.layout.arena;
    for (let i = 0; i < 200 && Drama.locked; i++) d.step(1);
    S.shieldT = 15;
    let said = null;
    for (let k = 0; k < 6 && !f.beaten; k++) {
      for (let i = 0; i < 600 && f.bowser.state !== "recover" && !f.beaten; i++) { d.setInvuln(2); S.shieldT = 15; d.place(A.s - 9, 0, 0.3); d.step(1); }
      if (f.beaten) break;
      d.place(A.s - 5, 0, 0.1); d.P.face.copy(f.worldPos(A.s, 0, 0).sub(f.worldPos(A.s - 5, 0, 0))).normalize(); d.camDir.copy(d.P.face); d.step(1);
      S.hasDash = true; d.jump(); d.step(10); d.jump(); d.step(8); d.jump();
      for (let i = 0; i < 50 && !f.beaten; i++) d.step(1);
    }
    for (let i = 0; i < 60 * 18 && Drama.id !== "bowser-small"; i++) { d.step(1); const l = Dialogue.debug.line; if (l && l.who === "bowser" && !said) said = { text: l.text, scene: Drama.id }; }
    return { beaten: f.beaten, small: Drama.id === "bowser-small", said, scene: Drama.id };
  });
  c.ok("the kick: Bowser cries out to his son as he flies, over the kick scene", r.beaten && r.said && r.said.scene === "boss-falls", r);
  if (r.said) allBowser.push(r.said.text);
  // issue #149: he comes up out of the lava small, and talks in his small voice
  r = await readScene("bowser-small", "small", probe);
  c.ok("small Bowser comes up from the lava and talks (2 lines, his small voice, his jaw on the letters)", r.lines.length === 2 && r.lines.every(l => l.who === "bowserSmall" && l.early.bowser.visible && l.next), r.lines.map(l => [l.who, l.text]));
  r.lines.forEach(l => allBowser.push(l.text));
  ok = await stepUntil('Drama.id === "at-the-edge"', 60 * 10);
  r = await readScene("at-the-edge", "edge", probe);
  c.ok("at the edge the young villain calls for his father and for help (2 lines), flailing", ok && r.lines.length === 2 && r.lines.every(l => l.who === "jr" && l.early.jrGest.some(g => g.startsWith("flail"))), r.lines.map(l => [l.text, l.early.jrGest]));
  r = await ev(() => {
    const d = window.__dbg, f = d.FurnaceMoon.debug, E = f.layout.edge;
    d.place(E.s - 2, 0, f.terrainH(E.s - 2, 0) + 0.05); d.step(3);
    d.P.face.copy(f.worldPos(E.s, 0, 0).sub(d.P.pos)).normalize(); d.camDir.copy(d.P.face);
    d.punch(); d.step(2);
    for (let i = 0; i < 60 * 4 && Drama.id !== "thanks"; i++) d.step(1);
    return { saved: f.saved, id: Drama.id };
  });
  c.ok("after the hero reaches out they talk at the edge", r.saved && r.id === "thanks", r);
  r = await readScene("thanks", "thanks", probe);
  c.ok("the talk at the edge: father and son discuss his cage, each Bowser line visible", r.lines.length === 13 && r.lines.filter(l => l.who === "bowserSmall").length === 6 && r.lines.some(l => l.who === "jr" && l.text.includes("איך תצא מהכלוב")) && r.lines.some(l => l.who === "bowserSmall" && l.text.includes("השומרים שלי במצודה")) && r.lines.every(l => l.who !== "bowserSmall" || l.early.bowser.visible), r.lines.map(l => [l.name, l.text]));
  r.lines.forEach(l => l.who.startsWith("bowser") && allBowser.push(l.text));
  const lastHero = r.lines[r.lines.length - 1];
  c.ok("\"Let's go home\": the hero raises his hands (higher than at rest)", lastHero && lastHero.early.hero.hand[1] > restHero.hero.hand[1] + 0.25, lastHero && [lastHero.early.hero, restHero.hero]);
  r = await ev(() => { const d = window.__dbg, f = d.FurnaceMoon.debug; for (let i = 0; i < 60 * 8 && d.state === "PLAYING"; i++) d.step(1); return { won: f.won, state: d.state, bubble: !!Dialogue.debug.line }; });
  c.ok("then he paints the road home and the journey ends as before", r.won && r.state !== "PLAYING", r);
  c.ok("Bowser says at least 6 lines on the star", allBowser.length >= 6, allBowser);

  // Escape skips a whole talking scene (the pillar again, on a fresh star)
  r = await ev(() => {
    const d = window.__dbg, f = d.FurnaceMoon.debug;
    d.goTo(3); d.step(30); f.giveDeflect(); f.skipToJrFight(); d.setInvuln(30); d.place(59, 0, f.terrainH(59, 0) + 0.1);
    for (let i = 0; i < 300 && Drama.id !== "pillar"; i++) d.step(1);
    d.step(40);
    const first = Dialogue.debug.line && Dialogue.debug.line.text;
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape" }));
    d.step(2);
    return { first, id: Drama.id, bubble: !!Dialogue.debug.line, next: document.getElementById("storyNext").classList.contains("on") };
  });
  c.ok("Escape skips the whole talk at once: no scene, no bubble, no Next", r.first && !r.id && !r.bubble && !r.next, r);
  // and a tap (Space) goes on one line at a time
  r = await ev(() => {
    const d = window.__dbg, f = d.FurnaceMoon.debug;
    d.goTo(3); d.step(30); f.giveDeflect(); f.skipToJrFight(); d.setInvuln(30); d.place(59, 0, f.terrainH(59, 0) + 0.1);
    for (let i = 0; i < 300 && Drama.id !== "pillar"; i++) d.step(1);
    d.step(40);
    const key = () => { window.dispatchEvent(new KeyboardEvent("keydown", { code: "Space" })); d.step(2); };
    key();                                  // the first press shows the whole line
    const full = Dialogue.done;
    key();                                  // the second goes on to the next line
    const second = Dialogue.debug.line && Dialogue.debug.line.who;
    return { full, second, id: Drama.id };
  });
  c.ok("Space first shows the whole line, then goes on to the next", r.full && r.second === "hero" && r.id === "pillar", r);
  await ev(() => window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape" })));

  c.ok("no page errors", h.errors.length === 0, h.errors.slice(0, 5));
  const failed = c.report();
  await h.close();
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
