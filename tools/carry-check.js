"use strict";
// The carry at the dig on star 2 (the big ape's elbow, issue #155): the hero and the brother lift
// each heavy rock together, one on each side. No part of either body may go into the rock but the
// hands (Moshe, 16.12.2026: the brother went into it; measured here, his head 0.45 deep).
//   node tools/carry-check.js [--frames label]
//     --frames: also shoots the carries as the player sees them (the scene's own camera)
//     -> tools/out/carry-<label>-<line>-<t>.png and docs/frames/carry/<label>.jpg
// The game runs live (its own frame loop: the level, the talk, the poses, the render), the lines
// go on with Next once each carry is done; after every frame, through the try, the big rock and
// the second one, it measures how deep each body's vertices are inside the held rock's mesh, the
// hands left out (GRIP in js/basalt-mines.js), and where the brother's hands are from the rock's
// surface. (Stepping the game from a script skips parts of the frame, the poses among them, and
// hid the bug: the brother's lean added up frame by frame and folded him into the rock.)
const path = require("path");
const fs = require("fs");
const H = require("./harness");
const fi = process.argv.indexOf("--frames");
const LABEL = fi >= 0 ? process.argv[fi + 1] || "now" : null;
// [line, game seconds into it]: the try, the big rock lifted, carried and set down, the second one
const SHOTS = [[2, 2.0], [3, 1.6], [3, 3.2], [3, 4.6], [4, 1.8], [4, 2.8]];
const DEPTH = 0.05;            // the most a vertex of the body may sink into the rock (its faces are flat)
(async () => {
  const h = await H.open({ autoTalk: false });
  const { page } = h, c = H.checker("the carry at the dig (star 2)");
  try {
    const r = await page.evaluate(() => {
      const d = window.__dbg, bm = d.BasaltMines.debug, S = bm.state;
      d.goTo(1); d.step(20); d.BasaltMines.reset(); bm.luigiReady && bm.luigiReady();
      Object.assign(S.talked || {}, { landing: true, wall: true, junction: true });   // only the release here
      d.P.hasPower = true; S.switchStraight = true;
      d.place(109.9, 0, 9.05, true); d.step(10); d.powerPunch(); d.step(24);
      d.place(104, 7, 9.05);
      for (let i = 0; i < 60 * 14 && !bm.rescued; i++) d.step(1);
      for (let i = 0; i < 60 * 30 && !(Drama.talking && S.digTalk === "on"); i++) d.step(1);
      if (S.digTalk !== "on") return { started: false };
      const M = new THREE.Matrix4(), inv = new THREE.Matrix4(), v = new THREE.Vector3(), w = new THREE.Vector3();
      const radius = [0.62, 0.45];
      // depth of a world point inside the rock's mesh (a dodecahedron of radius 1.5 under the
      // instance's scale, its faces 0.93 of that from the middle), in the rock's units
      const depth = (p, r) => (0.93 - w.copy(p).applyMatrix4(inv).length() / 1.5) * r;
      function measure() {
        const ri = S.rocks[7].state === "held" ? 7 : S.rocks[6].state === "held" ? 6 : -1;
        if (ri < 0 || !S.holdAt) return null;
        const r = radius[ri - 6], pile = S.pileMesh, lg = bm.luigiG;
        pile.updateMatrixWorld(true); lg.updateMatrixWorld(true); playerRig.updateMatrixWorld(true);
        pile.getMatrixAt(ri, M); M.premultiply(pile.matrixWorld); inv.copy(M).invert();
        const out = { rock: ri, w: S.holdAt.w, brother: 0, hero: 0, hands: [] };
        lg.traverse(o => {
          if (!o.isMesh || !o.visible || !o.geometry?.attributes.position) return;
          const p = o.geometry.attributes.position;
          o.geometry.computeBoundingBox();
          // a forearm with its hand (the elbow's part): the hand is its far end
          const bb = o.geometry.boundingBox, fore = bb.min.y > -0.38 && bb.min.y < -0.33 && bb.max.y < 0.1 && bb.max.x - bb.min.x < 0.2;
          let gap = 9;
          for (let k = 0; k < p.count; k++) {
            v.fromBufferAttribute(p, k);
            const hand = fore && v.y < -0.27;
            v.applyMatrix4(o.matrixWorld);
            const dep = depth(v, r);
            if (hand) gap = Math.min(gap, -dep);
            if (hand || S.holdAt.brother.some(t => t.distanceTo(v) < 0.14)) continue;
            if (dep > out.brother) { out.brother = dep; out.brotherPart = [bb.min.y, bb.max.y].map(x => +x.toFixed(2)).join(".."); }
          }
          if (fore) out.hands.push(gap);
        });
        playerRig.traverse(o => {
          if (!o.isMesh || !o.visible || !o.geometry?.attributes.position) return;
          const p = o.geometry.attributes.position;
          const si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight;
          for (let k = 0; k < p.count; k++) {
            if (si) {                    // the gloves and their fingers close round the rock: left out
              let bi = 0, bw = -1;
              for (let j = 0; j < 4; j++) if (sw.array[k * 4 + j] > bw) { bw = sw.array[k * 4 + j]; bi = si.array[k * 4 + j]; }
              if (/Hand|Finger|Thumb/.test(o.skeleton.bones[bi].name)) continue;
            }
            v.fromBufferAttribute(p, k); if (o.isSkinnedMesh) o.boneTransform(k, v);
            v.applyMatrix4(o.matrixWorld);
            if (!si && S.holdAt.hero.some(t => t.distanceTo(v) < 0.2)) continue;   // a code model's glove
            out.hero = Math.max(out.hero, depth(v, r));
          }
        });
        return out;
      }
      const worst = { brother: { d: 0 }, hero: { d: 0 } }, hands = { min: 9, max: -9 };
      const R = window.__carry = { done: false, samples: 0, held: 0, lines: [], worst, hands, frames: 0 };
      let line = S.digLine, lineT = 0, last = performance.now();
      const LINE_T = 6.5;            // game seconds per line: every carry is down by then
      const sample = () => requestAnimationFrame(() => setTimeout(() => {
        const now = performance.now(); lineT += Math.min((now - last) / 1000, 0.05); last = now; R.frames++;
        if (!Drama.talking || S.digTalk !== "on" || R.frames > 60 * 120) { R.done = true; return; }
        if (S.digLine !== line) { line = S.digLine; lineT = 0; }
        R.line = line; R.t = lineT;
        const m = measure();
        if (m) {
          // held: both hands on it (the grip at full weight); else the hands are going to it or off it
          const held = m.w > 0.99, W = held ? worst : (R.moving = R.moving || { brother: { d: 0 }, hero: { d: 0 } });
          R.samples++; if (held) R.held++; if (!R.lines.includes(line)) R.lines.push(line);
          for (const who of ["brother", "hero"]) if (m[who] > W[who].d) W[who] = { d: +m[who].toFixed(3), line, t: +lineT.toFixed(2), rock: m.rock, part: m[who + "Part"] };
          if (held) for (const g of m.hands) { hands.min = Math.min(hands.min, +g.toFixed(3)); hands.max = Math.max(hands.max, +g.toFixed(3)); }
        }
        if (lineT > LINE_T || (line < 2 && lineT > 0.3)) { Story.voice && Story.voice.stop(); Dialogue.finish(); Drama.advance(); lineT = 0; }
        if (!R.hold) sample();
        else R.resume = sample;                        // a frame is being shot: wait for it
      }, 0));
      d.pause = false;
      sample();
      return { started: true };
    });
    if (r.started && LABEL) {                          // shoot each moment as the game reaches it
      const files = [];
      for (const [line, t] of SHOTS) {
        const ok = await page.waitForFunction(([line, t]) => { const R = window.__carry; if (R.done || R.line > line) return "gone";
          if (R.line === line && R.t >= t) { R.hold = true; window.__dbg.pause = true; return "here"; } return false; }, [line, t], { timeout: 10 * 60 * 1000, polling: 100 });
        if ((await ok.jsonValue()) !== "here") continue;
        await page.evaluate(() => new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res))));
        files.push(await h.shot(`carry-${LABEL}-${line}-${String(t).replace(".", "_")}`));
        await page.evaluate(() => { const R = window.__carry; R.hold = false; window.__dbg.pause = false; if (R.resume) { const f = R.resume; R.resume = null; f(); } });
      }
      let sharp = null;
      try { sharp = require("sharp"); } catch (e) { /* the contact sheet needs sharp */ }
      if (sharp && files.length) {
        const W = 640, Hh = 360, rows = Math.ceil(files.length / 2);
        const tiles = await Promise.all(files.map(async (f, i) => ({ input: await sharp(f).resize(W, Hh).toBuffer(), left: (i % 2) * W, top: Math.floor(i / 2) * Hh })));
        const dir = path.join(H.ROOT, "docs", "frames", "carry");
        fs.mkdirSync(dir, { recursive: true });
        await sharp({ create: { width: W * 2, height: Hh * rows, channels: 3, background: "#000" } }).composite(tiles).jpeg({ quality: 72 }).toFile(path.join(dir, LABEL + ".jpg"));
        console.log("sheet:", path.join("docs", "frames", "carry", LABEL + ".jpg"));
      }
    }
    if (r.started) {
      await page.waitForFunction(() => window.__carry.done, null, { timeout: 15 * 60 * 1000, polling: 500 });
      Object.assign(r, await page.evaluate(() => { window.__dbg.pause = true; const R = window.__carry; return { samples: R.samples, held: R.held, moving: R.moving, lines: R.lines, worst: R.worst, hands: R.hands, frames: R.frames }; }));
    }
    c.ok("the dig talk starts and both rocks are carried", r.started && [2, 3, 4].every(l => r.lines.includes(l)) && r.held > 30, { lines: r.lines, samples: r.samples, held: r.held, frames: r.frames });
    c.ok("while they hold it: the brother's body stays outside the rock (hands left out)", r.worst && r.worst.brother.d <= DEPTH, r.worst && r.worst.brother);
    c.ok("while they hold it: the hero's body stays outside the rock (the gloves left out)", r.worst && r.worst.hero.d <= DEPTH, r.worst && r.worst.hero);
    c.ok("while they hold it: the brother's hands are on the rock, not sunk in it, not far from it", r.hands && r.hands.min > -0.08 && r.hands.max < 0.2, r.hands);
    // the moment the hands go to the rock or come off it (a fifth of a second): the arm on its way and
    // the lantern still in his hand may pass its edge, never a body into it
    const mv = r.moving || { brother: { d: 0 }, hero: { d: 0 } };
    c.ok("as the hands go to the rock or off it: nothing deeper than its edge", mv.brother.d <= 0.15 && mv.hero.d <= 0.15, mv);
    if (h.errors.length) c.ok("no page errors", false, h.errors.slice(0, 3));
  } finally {
    const failed = c.report();
    await h.close();
    process.exit(failed ? 1 : 0);
  }
})();
