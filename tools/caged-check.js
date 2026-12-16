"use strict";
// The end of the Furnace Moon (issue #149). The acceptance test, written in the issue before the code:
// 1. after the winning dash the world runs at under half speed while he flies to the lava, and the
//    camera keeps him in view (under 30 degrees off its centre);
// 2. he lands in the lava of the chasm;
// 3. in "bowser-shrinks" he gets smaller step by step: at least 3 different sizes between 0.9 and 0.5
//    over more than 1.5 s, and in the end his model stands under half its own height;
// 4. no fire: his glow and the flame in his mouth are out;
// 5. every line of "bowser-small" and of "thanks" shows in a bubble and stays until Next
//    (300 frames without a press do not move it on);
// 6. after "bowser-caged" he is inside his cage (between its floor and its top, near its axis),
//    the cage hangs over the chasm (between its rims, at least 3 above the lava), the chain shows;
// 7. he stays in the cage for the whole talk, and then the road home and the victory come;
// 8. no page errors.
//   node tools/caged-check.js            -> checks only
//   node tools/caged-check.js --shots    -> also writes tools/out/caged-*.png
const H = require("./harness");

(async () => {
  const shots = process.argv.includes("--shots");
  const h = await H.open({ autoTalk: false });
  const { page } = h;
  const c = H.checker("caged");
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const shot = async (name) => { if (shots) await h.shot("caged-" + name); };
  try {
    // helpers in the page: his height in his own frame, where he is in his cage, a line read like a player
    await ev(() => {
      const d = window.__dbg, f = d.FurnaceMoon.debug;
      window.__cg = {
        height() {
          const b = f.models().bowser, q = b.quaternion.clone(), p = b.position.clone(), par = b.parent;
          b.quaternion.identity(); b.position.set(0, 0, 0); par.remove(b); b.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(b);
          par.add(b); b.quaternion.copy(q); b.position.copy(p); b.updateMatrixWorld(true);
          return box.max.y - box.min.y;
        },
        inCage() {
          const g = f.hang, b = f.models().bowser;
          g.cage.updateMatrixWorld(true);
          const at = g.cage.worldToLocal(b.getWorldPosition(new THREE.Vector3()));
          const cw = g.cage.getWorldPosition(new THREE.Vector3()), cc = f.coordsOf(cw);
          const above = cw.distanceTo(active.center) - active.radius - g.lava;
          return { radial: +Math.hypot(at.x, at.z).toFixed(2), y: +at.y.toFixed(2), r: g.r, top: g.top, floor: g.floor, s: +cc.s.toFixed(2), above: +above.toFixed(2),
            chasm: [f.layout.chasm.s0, f.layout.chasm.s1], chain: g.chain.visible && g.chainLen > 3, chainLen: +(g.chainLen || 0).toFixed(2), visible: b.visible,
            inside: Math.hypot(at.x, at.z) < g.r - 0.2 && at.y >= g.floor - 0.05 && at.y < g.top };
        },
        angle(point) { return camera.getWorldDirection(new THREE.Vector3()).angleTo(point.sub(camera.position)) * 180 / Math.PI; }
      };
    });
    // the last round, a dash into him while he pants: the 720 kick
    await page.waitForFunction(() => { const d = window.__dbg; return d && d.FurnaceMoon; }, null, { timeout: 60000 });
    let r = await ev(() => {
      const d = window.__dbg, f = d.FurnaceMoon.debug, models = f.models();
      goToStar(3); d.step(375);
      f.skipToJrFight(); f.state.jr.phase = "gone"; models.jr.visible = false; models.bowser.visible = true;
      f.state.caged = true; f.state.final = true; f.state.shieldT = 15;
      f.state.bowser.s = f.layout.arena.s; f.setBowser("recover");
      d.place(f.state.bowser.s - 2, 0, 1); d.P.dashT = .3; d.step(1);
      return { beaten: f.beaten, id: Drama.id, h0: __cg.height() };
    });
    c.ok("the dash starts the kick scene", r.beaten && r.id === "boss-falls", r);
    const h0 = r.h0;
    await page.waitForFunction(() => { const b = window.__dbg.FurnaceMoon.debug.models().bowser; return b.model && b.model.ready; }, null, { timeout: 60000 });
    const H0 = await ev(() => __cg.height());

    // 1, 2: the fall in slow motion, seen; then the lava
    r = await ev(() => {
      const d = window.__dbg, f = d.FurnaceMoon.debug, b = f.models().bowser;
      let n = 0, flying = 0, slowMax = 0, angleMax = 0;
      while (Drama.lastCue !== "bossFall" && n < 900) {
        d.step(1); n++;
        const k = f.state.kick;
        const K = f.kickTimes;
        if (k && k.hit && k.real > K.impact + 0.5 && k.real < K.plunge) {       // in the air, on his way (after the hit's own shot)
          flying++; slowMax = Math.max(slowMax, Drama.timeScale());
          angleMax = Math.max(angleMax, __cg.angle(b.getWorldPosition(new THREE.Vector3()).addScaledVector(b.position.clone().normalize(), 1.5)));
        }
      }
      d.step(10);
      const feet = b.getWorldPosition(new THREE.Vector3()), cc = f.coordsOf(feet);
      return { flying, slowMax: +slowMax.toFixed(2), angleMax: +angleMax.toFixed(1), s: +cc.s.toFixed(1), chasm: f.layout.chasm,
        below: +(feet.distanceTo(active.center) - active.radius).toFixed(2), lava: f.hang.lava, scene: Drama.id };
    });
    c.ok("his flight to the lava runs in slow motion (under half speed), the camera on him (under 30 degrees)",
      r.flying > 60 && r.slowMax < 0.5 && r.angleMax < 30, r);
    c.ok("he falls into the lava of the chasm", r.s > r.chasm.s0 && r.s < r.chasm.s1 && r.below < r.lava + 0.5, r);
    await shot("splash");

    // 3, 4: he comes up and shrinks, step by step, without his fire
    r = await ev(() => {
      const d = window.__dbg, f = d.FurnaceMoon.debug, b = f.models().bowser;
      let n = 0;
      while (Drama.id !== "bowser-shrinks" && n < 400) { d.step(1); n++; }
      const started = Drama.id === "bowser-shrinks";
      const sizes = [], seen = {};
      let t95 = null, t50 = null, frames = 0;
      while (f.fate && f.fate.phase === "shrink" && frames < 900) {
        d.step(1); frames++;
        const k = b.scale.y;
        if (b.visible) { sizes.push(+k.toFixed(2)); if (k < 0.9 && k > 0.5) seen[k.toFixed(2)] = 1; }
        if (t95 === null && b.visible && k < 0.95) t95 = frames / 60;
        if (t50 === null && b.visible && k < 0.5) t50 = frames / 60;
      }
      return { started, between: Object.keys(seen).length, over: t95 !== null && t50 !== null ? +(t50 - t95).toFixed(2) : null,
        last: b.scale.y, height: __cg.height(), glow: f.hang.glow, mouth: f.hang.mouth, phase: f.fate && f.fate.phase, id: Drama.id };
    });
    r.ratio = +(r.height / H0).toFixed(2);
    c.ok("he comes up out of the lava in a scene of his own", r.started, r);
    c.ok("he shrinks step by step: 3+ sizes between 0.9 and 0.5, over more than 1.5 s", r.between >= 3 && r.over > 1.5, r);
    c.ok("in the end he stands under half his own height", r.ratio < 0.5 && H0 > 1, { ratio: r.ratio, before: +H0.toFixed(2), after: +r.height.toFixed(2), h0 });
    c.ok("no fire: his glow and the flame in his mouth are out", r.glow < 0.01 && r.mouth < 0.01, r);
    await shot("small");

    // 5: a line stays until Next; the lines of a talk, read like a player
    const readTalk = async (id, measure) => {
      const lines = [];
      for (let n = 0; n < 20; n++) {
        const st = await ev(() => ({ id: Drama.id, line: Dialogue.debug.line }));
        if (st.id !== id || !st.line) break;
        const held = await ev(() => { const a = Dialogue.debug.line.text; window.__dbg.step(300); return { same: Dialogue.debug.line && Dialogue.debug.line.text === a, id: Drama.id, next: document.getElementById("storyNext").classList.contains("on") }; });
        const m = measure ? await ev(measure) : null;
        const line = await ev(() => ({ who: Dialogue.debug.line.who, text: Dialogue.debug.line.text, rect: Dialogue.debug.rect() }));
        lines.push({ who: line.who, text: line.text, held: held.same && held.id === id && held.next, onScreen: !!line.rect && line.rect.width > 20, m });
        if (shots) await shot(id + "-" + n);
        await ev(() => { Drama.advance(); window.__dbg.step(2); });
      }
      return lines;
    };
    let ok = await ev(() => { const d = window.__dbg; let i = 0; while (Drama.id !== "bowser-small" && i < 200) { d.step(1); i++; } return Drama.id === "bowser-small"; });
    let lines = await readTalk("bowser-small", () => ({ small: window.__dbg.FurnaceMoon.debug.models().bowser.scale.y }));
    c.ok("small Bowser talks: 2 lines in his small voice, each held until Next", ok && lines.length === 2 && lines.every(l => l.who === "bowserSmall" && l.held && l.onScreen), lines);

    // 6: his own cage drops on him and hangs over the chasm
    r = await ev(() => {
      const d = window.__dbg, f = d.FurnaceMoon.debug;
      let i = 0; while (Drama.id !== "bowser-caged" && i < 200) { d.step(1); i++; }
      const scene = Drama.id;
      i = 0; while (f.fate && f.fate.phase === "cage" && i < 900) { d.step(1); i++; }
      return { scene, phase: f.fate && f.fate.phase, ...__cg.inCage() };
    });
    c.ok("the cage scene plays", r.scene === "bowser-caged" && r.phase === "hung", r);
    c.ok("he is inside his cage", r.inside && r.visible, r);
    c.ok("the cage hangs on its chain over the chasm, 3+ above the lava", r.s > r.chasm[0] && r.s < r.chasm[1] && r.above >= 3 && r.chain, r);
    await shot("hung");

    // the young villain slips, the hero reaches out (#127)
    ok = await ev(() => { const d = window.__dbg; let i = 0; while (Drama.id !== "at-the-edge" && i < 200) { d.step(1); i++; } return Drama.id === "at-the-edge"; });
    lines = await readTalk("at-the-edge");
    c.ok("then the young villain slips at the edge (2 lines, as before)", ok && lines.length === 2 && lines.every(l => l.held), lines.map(l => l.text));
    r = await ev(() => {
      const d = window.__dbg, f = d.FurnaceMoon.debug, E = f.layout.edge;
      for (let i = 0; i < 200 && Drama.locked; i++) d.step(1);
      d.place(E.s - 2, 0, f.terrainH(E.s - 2, 0) + 0.05); d.step(3);
      d.P.face.copy(f.worldPos(E.s, 0, 0).sub(d.P.pos)).normalize(); d.camDir.copy(d.P.face);
      d.punch(); d.step(2);
      for (let i = 0; i < 60 * 4 && Drama.id !== "thanks"; i++) d.step(1);
      return { saved: f.saved, id: Drama.id };
    });
    c.ok("the hero reaches out and they talk", r.saved && r.id === "thanks", r);

    // 5, 7: the talk, with him in his cage all along
    lines = await readTalk("thanks", () => __cg.inCage());
    const whos = lines.map(l => l.who);
    c.ok("the talk: 13 lines, each in a bubble and held until Next", lines.length === 13 && lines.every(l => l.held && l.onScreen), lines.map(l => [l.who, l.text, l.held]));
    c.ok("all three speak in their own voices: Bowser 6, Junior 5, Mario 2",
      whos.filter(w => w === "bowserSmall").length === 6 && whos.filter(w => w === "jr").length === 5 && whos.filter(w => w === "hero").length === 2, whos);
    c.ok("father and son discuss a way out and agree not to pursue the friends",
      lines.some(l => l.who === "jr" && l.text.includes("איך תצא מהכלוב")) &&
      lines.some(l => l.who === "bowserSmall" && l.text.includes("השומרים שלי במצודה")) &&
      lines.some(l => l.who === "jr" && l.text.includes("מבטיח שלא תרדוף")) &&
      lines.some(l => l.who === "bowserSmall" && l.text.includes("מבטיח!")), lines.map(l => [l.who, l.text]));
    c.ok("he stays in his cage over the chasm for the whole talk", lines.every(l => l.m.inside && l.m.visible && l.m.above >= 3), lines.map(l => [l.m.radial, l.m.y, l.m.above]));
    r = await ev(() => { const d = window.__dbg, f = d.FurnaceMoon.debug; for (let i = 0; i < 60 * 8 && d.state === "PLAYING"; i++) d.step(1); return { won: f.won, state: d.state, inside: __cg.inCage().inside }; });
    c.ok("then the road home and the victory, as before", r.won && r.state !== "PLAYING" && r.inside, r);
    c.ok("no page errors", h.errors.length === 0, h.errors);
  } finally {
    const failed = c.report();
    await h.close();
    process.exit(failed ? 1 : 0);
  }
})().catch(e => { console.error(e); process.exit(1); });
