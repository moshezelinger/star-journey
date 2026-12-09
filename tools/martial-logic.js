"use strict";
// Measures the tactical and kinematic logic of the two five-move combos (issue #114):
//   node tools/martial-logic.js [label]      -> a table, and tools/out/martial-logic-<label>.json
// Per strike, from the game itself (Wind Gardens, on the path, the hero facing +s):
//   - the kinetic chain: when the pelvis (the rig's yaw), the chest (pelvis + spine) and the
//     striking limb (its speed relative to the hero) reach their peak speed, and the limb's speed
//     at the contact as a share of its peak (a blow lands at speed, not after it slowed down)
//   - the target: where the limb meets it, in the hero's starting frame (ahead, aside, height)
//     and its level (legs under 0.35, body to 0.62, high above)
// Per combo: how long the body rests in the neutral pose between the first and the last blow
// (a fighter never returns to a square stance mid-combination), how far the hero travels, and
// the stance at the end of each move (which foot is ahead).
const fs = require("fs");
const path = require("path");
const H = require("./harness");

const label = process.argv[2] || "now";

// The plan for each combo (issue #114): the level each blow aims at, in order.
const PLAN = { ember: ["body", "high", "body", "high", "high"], cyclone: ["high", "high", "high", "body"] };
// what every blow must meet (martial-check asserts it): at speed, the chain in order, on the line
const RULES = { speed: .75, reach: .3, aside: .25, straight: .5 };

async function measure(page) {
  return page.evaluate(() => {
      const d = __dbg, W = d.WindGardens.debug, res = {};
      d.grant();
      const V = THREE.Vector3;
      for (const [name, code] of [["ember", "KeyX"], ["cyclone", "KeyC"]]) {
        d.place(-6, 0, W.terrainH(-6, 0) + .2); d.step(30); hintOff();
        const start = d.P.pos.clone(), up = d.P.up.clone(), fwd = d.P.face.clone(), side = new V().crossVectors(up, fwd);
        const local = p => { const v = p.clone().sub(start); return { f: v.dot(fwd), s: v.dot(side), h: v.dot(up) }; };
        document.body.dispatchEvent(new KeyboardEvent("keydown", { code, bubbles: true }));
        d.step(1);
        const frames = [];
        let t = 0;
        const bones = player.userData.bones, tmp = new V();
        for (let i = 0; martial && i < 600; i++) {
          const m = martial, c = Array.from(martialPose);
          const limbs = {};
          for (const n of ["HandR_028", "HandL_020", "FootR_08", "FootL_05"]) { bones[n].getWorldPosition(tmp); limbs[n] = tmp.clone().sub(d.P.pos); }
          const joints = {};
          for (const n of ["LegR_06", "LegL_03", "ArmR_026", "ArmL_018"]) { bones[n].getWorldPosition(tmp); joints[n] = tmp.clone().sub(d.P.pos); }
          frames.push({ t, move: m.move.name, index: m.index, mt: m.time, hit: m.hit, limb: m.move.limb, contact: m.move.contact, joints,
            pelvis: c[3], chest: c[3] + c[6], neutral: Math.max(...c.slice(0, 7).map(Math.abs)), limbs, pos: local(d.P.pos),
            feet: { L: local(bones.FootL_05.getWorldPosition(new V())), R: local(bones.FootR_08.getWorldPosition(new V())) } });
          d.step(1); t += 1 / 60;
        }
        // per move
        const moves = [];
        for (const nm of [...new Set(frames.map(f => f.move))]) {
          const fr = frames.filter(f => f.move === nm), limb = fr[0].limb, dt = 1 / 60;
          const speed = (arr, key) => arr.map((f, k) => k ? Math.abs(key(f) - key(arr[k - 1])) / dt : 0);
          const pel = speed(fr, f => f.pelvis), che = speed(fr, f => f.chest);
          // peaks after the blend from the previous move (0.1 s) and up to the contact
          const win = (arr, lim) => arr.map((v, k) => fr[k].mt >= (fr[0].index ? .1 : 0) - 1e-6 && fr[k].mt <= lim + 1e-6 ? v : -1);
          const peakAt = (arr, lim = fr[fr.length - 1].mt) => { const w = win(arr, lim); return fr[w.indexOf(Math.max(...w))].mt; };
          const lim = fr[0].contact ?? fr[fr.length - 1].mt;
          const m = { move: nm, frames: fr.length, pelvisPeak: +peakAt(pel, lim).toFixed(3), chestPeak: +peakAt(che, lim).toFixed(3) };
          if (limb) {
            const ls = fr.map((f, k) => k ? f.limbs[limb].distanceTo(fr[k - 1].limbs[limb]) / dt : 0);
            const hitK = fr.findIndex(f => f.hit);
            const peak = Math.max(...win(ls, lim + 1 / 60));
            m.limb = limb; m.contact = fr[0].contact;
            m.limbPeak = +peakAt(ls, lim + 1 / 60).toFixed(3);
            m.speedAtContact = hitK > 0 ? +(ls[hitK - 1] / peak).toFixed(2) : null;
            // the order of the chain: pelvis, then chest, then limb, all before the contact
            m.chain = m.pelvisPeak <= m.chestPeak + 1e-6 && m.chestPeak <= m.limbPeak + 1e-6 && m.limbPeak <= m.contact + 1 / 60 + 1e-6;
            if (hitK > 0) {
              const f = fr[hitK - 1];
              // where the blow lands, in the starting frame: the hero's own position then plus the limb
              const heroAt = start.clone().addScaledVector(fwd, f.pos.f).addScaledVector(side, f.pos.s).addScaledVector(up, f.pos.h);
              const at = local(heroAt.clone().add(f.limbs[limb]));
              m.target = { ahead: +at.f.toFixed(2), aside: +at.s.toFixed(2), height: +at.h.toFixed(2) };
              // how far ahead of the hero himself, at that moment: the reach of the blow
              m.reach = +(at.f - f.pos.f).toFixed(2);
              // a fist that travels straight: over the last 0.1 s before the contact, how far it moves
              // aside (and up or down) for each unit it moves ahead (a slap swings across)
              if (limb.startsWith("Hand")) {
                const k0 = Math.max(0, hitK - 1 - 6), f0 = fr[k0];
                const p0 = local(start.clone().addScaledVector(fwd, f0.pos.f).addScaledVector(side, f0.pos.s).addScaledVector(up, f0.pos.h).add(f0.limbs[limb]));
                const dA = at.f - p0.f, dS = at.s - p0.s, dH = at.h - p0.h;
                m.straight = +(Math.hypot(dS, dH) / Math.max(1e-3, Math.abs(dA))).toFixed(2);
                m.drive = +dA.toFixed(2);
              }
              const hipName = limb.startsWith("FootR") ? "LegR_06" : limb.startsWith("FootL") ? "LegL_03" : limb.startsWith("HandR") ? "ArmR_026" : "ArmL_018";
              const hip = local(heroAt.clone().add(f.joints[hipName]));
              m.root = { ahead: +(hip.f - f.pos.f).toFixed(2), aside: +hip.s.toFixed(2), height: +hip.h.toFixed(2) };
              m.level = at.h < .35 ? "legs" : at.h < .62 ? "body" : "high";
            }
          }
          const last = fr[fr.length - 1];
          m.endFeet = { L: +last.feet.L.f.toFixed(2), R: +last.feet.R.f.toFixed(2) };
          m.endNeutral = +last.neutral.toFixed(3);
          moves.push(m);
        }
        // from the first blow to the last one (the settle after it is the end of the combo)
        const lastMove = frames[frames.length - 1].move;
        const firstHit = frames.findIndex(f => f.hit), lastHit = frames.findIndex(f => f.hit && f.move === lastMove);
        const between = frames.slice(firstHit, Math.max(firstHit, lastHit));
        res[name] = {
          seconds: +(frames.length / 60).toFixed(2),
          neutralSeconds: +(between.filter(f => f.neutral < .06).length / 60).toFixed(2),
          neutralAt: [...new Set(between.filter(f => f.neutral < .06).map(f => f.move + "@" + f.mt.toFixed(2)))].slice(0, 8),
          travel: +frames[frames.length - 1].pos.f.toFixed(2), drift: +frames[frames.length - 1].pos.s.toFixed(2),
          moves
        };
      }
      return res;
  });
}

// every failure of the rules, as text
function judge(out) {
  const bad = [];
  for (const [name, r] of Object.entries(out)) {
    if (r.neutralSeconds > 0) bad.push(name + ": rests in the square stance " + r.neutralSeconds + " s");
    const strikes = r.moves.filter(m => m.limb);
    strikes.forEach((m, i) => {
      if (!(m.speedAtContact >= RULES.speed)) bad.push(m.move + ": limb at " + m.speedAtContact + " of its peak speed");
      if (!m.chain) bad.push(m.move + ": chain out of order " + [m.pelvisPeak, m.chestPeak, m.limbPeak, m.contact].join("/"));
      if (!(m.reach >= RULES.reach) || Math.abs(m.target.aside) > RULES.aside) bad.push(m.move + ": off the line " + JSON.stringify(m.target) + " reach " + m.reach);
      if (PLAN[name] && m.level !== PLAN[name][i]) bad.push(m.move + ": " + m.level + ", planned " + PLAN[name][i]);
      if (m.straight !== undefined && !(m.straight <= RULES.straight && m.drive > 0)) bad.push(m.move + ": the fist swings across (" + m.straight + " aside per unit ahead, " + m.drive + " ahead)");
    });
  }
  return bad;
}

module.exports = { measure, judge, PLAN, RULES };
if (require.main !== module) return;

(async () => {
  const h = await H.open({ query: "?q=low&fx=-slowmo" });
  let out;
  try {
    out = await measure(h.page);
  } finally {
    await h.close();
  }
  fs.mkdirSync(path.join(__dirname, "out"), { recursive: true });
  fs.writeFileSync(path.join(__dirname, "out", "martial-logic-" + label + ".json"), JSON.stringify(out, null, 1));
  for (const [name, r] of Object.entries(out)) {
    console.log(`\n${name}: ${r.seconds} s, at rest in the square stance ${r.neutralSeconds} s between blows, travel ${r.travel} ahead, ${r.drift} aside`);
    console.log("move".padEnd(20), "pelvis chest  limb  contact  v@hit  chain  target(ahead,aside,height) reach level  end feet L/R ahead");
    for (const m of r.moves) {
      console.log(m.move.padEnd(20), String(m.pelvisPeak).padEnd(6), String(m.chestPeak).padEnd(6), String(m.limbPeak ?? "-").padEnd(5),
        String(m.contact ?? "-").padEnd(8), String(m.speedAtContact ?? "-").padEnd(6), String(m.chain ?? "-").padEnd(6),
        (m.target ? [m.target.ahead, m.target.aside, m.target.height].join(", ") : "-").padEnd(27), String(m.reach ?? "-").padEnd(5), (m.level || "-").padEnd(6), m.endFeet.L + "/" + m.endFeet.R);
    }
  }
  const bad = judge(out);
  console.log("\n" + (bad.length ? bad.join("\n") : "every blow meets the rules (speed, chain, line, level) and no rest in the square stance"));
})().catch(e => { console.error(e); process.exitCode = 1; });
