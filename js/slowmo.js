"use strict";

/* The fight in slow motion (issue #90). When the hero's blow lands on an
   opponent, the levels call ctx.strike(at, knockout) and this module slows
   the game clock for a moment:

   - a blow that does not drop the opponent: a short hit-stop (about 0.15 s);
   - a knockout: the impact freezes for a beat, the fight runs at a sixth of its
     speed for about a second, the camera cuts to a low angle beside the two
     fighters and turns slowly around them, black bands close in at the top and
     the bottom of the screen, and the music steps back. Then time and camera
     catch up smoothly. The player keeps control the whole time, so the combo
     can carry on inside the slow motion.

   It only answers questions: index.html multiplies the game's dt by
   timeScale(), takes shot() as a camera shot and plays the sounds. No meshes:
   the bands are two DOM strips. `?fx=-slowmo` turns all of it off; with
   prefers-reduced-motion the camera stays put and the slow part is short. */
const SlowMo = (() => {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  // seconds of real time: [freeze, slow until, back to full speed by], and the two speeds
  const KO = { freeze: 0.08, hold: 1.0, end: 1.35, frozen: 0.02, slow: 0.16 };
  const KO_REDUCED = { freeze: 0.05, hold: 0.35, end: 0.55, frozen: 0.05, slow: 0.25 };
  const BEAT = { freeze: 0.07, hold: 0.07, end: 0.15, frozen: 0.05, slow: 0.05 };
  // every move of the two combos (issue #114, Moshe 9.12.2026): the game runs at about a third of
  // its speed around the impact, whether or not the blow meets anyone; no camera cut, no bands
  const ATTACK = { freeze: 0, hold: 0.24, end: 0.40, frozen: 0.33, slow: 0.33 };
  const ORBIT = 0.55;            // radians the camera turns around the fighters during a knockout
  const smooth = (a, b, t) => THREE.MathUtils.smoothstep(t, a, b);

  let bars = null;
  let cur = null;                // { t, plan, knockout, cam: { focus, dir, side, up } | null }
  let count = 0, lastKnockout = false, attacks = 0;

  function ensureBars() {
    if (bars || typeof document === "undefined") return bars;
    bars = document.createElement("div");
    bars.id = "fightBars";
    bars.setAttribute("aria-hidden", "true");
    bars.innerHTML = "<i></i><i></i>";
    document.body.appendChild(bars);
    return bars;
  }

  // at: the opponent (world); hero, up, dir: where the hero stands, his up and the blow's direction;
  // camPos: where the camera is now (the cut stays on that side of the fight)
  function strike(at, knockout, hero, up, dir, camPos) {
    if (!FX.slowmo) return false;
    count++; lastKnockout = knockout;
    const plan = knockout ? (reduced.matches ? KO_REDUCED : KO) : BEAT;
    if (cur && cur.knockout && !knockout) return true;      // a lighter blow inside a knockout changes nothing
    let cam = cur && cur.cam;
    if (knockout && !reduced.matches && !cam) {
      const fwd = at.clone().sub(hero); fwd.addScaledVector(up, -fwd.dot(up));
      if (fwd.lengthSq() < 0.04) fwd.copy(dir);
      fwd.normalize();
      const side = new THREE.Vector3().crossVectors(up, fwd).normalize();     // the hero's left
      // between the two fighters, at the hero's chest (the opponent's point may be its feet or its back)
      const gap = at.clone().sub(hero); gap.addScaledVector(up, -gap.dot(up));
      const focus = hero.clone().addScaledVector(gap, 0.5).addScaledVector(up, 0.65);
      // stay on the side the camera is already on: the cut does not jump across the line
      const sign = camPos && camPos.clone().sub(focus).dot(side) > 0 ? 1 : -1;
      cam = { focus, fwd, side: side.multiplyScalar(sign), up: up.clone(), sign, t: 0 };
    }
    // a second knockout restarts the clock but keeps the camera and the bands where they are
    cur = { t: 0, since: cur && cur.knockout ? cur.since : 0, plan, knockout, cam };
    if (knockout) ensureBars();
    return true;
  }

  // the impact of a combo move is near: slow the game down for a moment (a knockout's slow motion,
  // or a blow that is already slowing, is left as it is)
  function attack() {
    if (!FX.slowmo) return false;
    attacks++;
    if (cur && (cur.knockout || cur.plan !== ATTACK)) return true;
    cur = { t: 0, since: 0, plan: ATTACK, knockout: false, cam: null };
    return true;
  }

  function tick(dt) {
    if (!cur) return;
    cur.t += dt; cur.since += dt;
    if (cur.cam) cur.cam.t += dt;
    if (cur.t >= cur.plan.end) clear();
    else paintBars();
  }

  function timeScale() {
    if (!cur) return 1;
    const { t, plan } = cur;
    if (t < plan.freeze) return plan.frozen;
    if (t < plan.hold) return plan.slow;
    return plan.slow + (1 - plan.slow) * smooth(plan.hold, plan.end, t);
  }

  // A low camera beside the two fighters, turning slowly around them (null outside a knockout).
  function shot() {
    if (!cur || !cur.cam || cur.t >= cur.plan.hold) return null;
    const c = cur.cam, k = smooth(0, cur.plan.hold, c.t);
    const turn = ORBIT * k * c.sign;
    const across = c.side.clone().applyAxisAngle(c.up, turn);
    const along = c.fwd.clone().applyAxisAngle(c.up, turn);
    const dist = 3.7 - 0.6 * k;                 // and a little closer as it turns
    const pos = c.focus.clone().addScaledVector(across, dist).addScaledVector(along, -0.4).addScaledVector(c.up, 0.3);
    return { pos, look: c.focus.clone().addScaledVector(c.up, 0.05), kind: "combat" };
  }

  // the bands: in with the knockout's freeze, out as time catches up
  function paintBars() {
    if (!bars) return;
    const k = cur && cur.knockout ? smooth(0, 0.12, cur.since) * (1 - smooth(cur.plan.hold, cur.plan.end, cur.t)) : 0;
    bars.style.setProperty("--fight-bars", k.toFixed(3));
  }

  function clear() {
    cur = null;
    if (bars) bars.style.setProperty("--fight-bars", "0");
  }

  return {
    strike, attack, tick, timeScale, shot, clear,
    get active() { return !!cur; },
    get knockout() { return !!(cur && cur.knockout); },
    get ducking() { return !!(cur && cur.knockout); },
    get debug() { return { count, attacks, lastKnockout, t: cur ? cur.t : -1, scale: timeScale(), bars: bars ? +bars.style.getPropertyValue("--fight-bars") || 0 : 0 }; }
  };
})();
