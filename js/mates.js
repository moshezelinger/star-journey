"use strict";

/* ============================================================
   The friends come to the hero (issue #174). js/crew.js says what a friend feels and does on his
   spot; this file moves him between spots and brings two characters together.

   - At his side: a friend who is free and has nothing to do stands with the hero, each on his own
     side (SLOT). How far forward says how he feels: afraid, he drops back behind the hero; full of
     hope, he steps up level with him. He does not follow every step: he lets the hero go a little
     way, then runs after him.
   - Out of harm's way: he walks round what the level lists (the villain, a ring of fire, a cage, the
     camera), and the level calls him aside when a blow comes.
   - Hands: MEET. five: a clap of the hands; care: a hand on the hero's shoulder after a wound. The
     friend's palm goes to the place (Characters.touch), the hero's own hand goes to the friend's palm
     (P.meet, heroMeet in index.html), and the hero looks at him.

   Everything here is in the level's own flat coordinates (s along the route, l across it).
   No meshes. Switch: ?fx=-mates. Check: node tools/mates-check.js.
   ============================================================ */
const Mates = (() => {
  const V3 = THREE.Vector3;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  // side: to the hero's left when he faces the villain; ahead: toward the villain; bold: how much
  // fear and hope move him back and forward; near: how close he stands for the hands to meet; run: his
  // speed; palm: how high over the hero's feet the hands meet
  const WHO = {
    luigi: { side: 2.0, ahead: -0.5, bold: 1.2, near: 1.06, run: 7.2, palm: 1.14 },
    toad:  { side: -1.7, ahead: -0.9, bold: 1.8, near: 0.96, run: 6.4, palm: 0.8 },
    yoshi: { side: -3.4, ahead: 0.2, bold: 1.5, near: 1.08, run: 8, palm: 0.98 },
    dk:    { side: 3.9, ahead: 0.5, bold: 0.6, near: 1.5, run: 7, palm: 1.05 }
  };
  const FAR = 1.7;                      // the hero may go this far from a friend's place before he follows
  const state = new Map();              // his name -> { v, goal, on, meet }
  const of = k => { let m = state.get(k); if (!m) state.set(k, m = { vs: 0, vl: 0, going: false, meet: null }); return m; };

  // where he wants to stand: hero and foe in level coordinates, feel: Crew.feels(k)
  function place(k, hero, foe, feel) {
    const W = WHO[k] || WHO.luigi;
    let fs = foe.s - hero.s, fl = foe.l - hero.l;
    const d = Math.hypot(fs, fl) || 1; fs /= d; fl /= d;
    const mood = feel ? clamp(feel.hope - feel.fear, -0.7, 0.7) : 0;
    // the more afraid, the closer to the hero's back
    const ahead = W.ahead + W.bold * mood, side = W.side * (1 + 0.35 * Math.min(0, mood));
    return { s: hero.s + fs * ahead - fl * side, l: hero.l + fl * ahead + fs * side };
  }

  // one step of friend k from a = { s, l } toward goal. o: { avoid: [[s, l, r], ...], speed, keep (how
  // far off counts as there), others: [{ s, l, r }] }. Returns { on (he is moving), fs, fl (where he faces) }.
  function step(k, a, goal, dt, o) {
    const m = of(k), W = WHO[k] || WHO.luigi, top = o.speed || W.run;
    let gs = goal.s, gl = goal.l;
    // a goal inside something to keep away from moves to its rim
    for (const [s, l, r] of o.avoid || []) {
      const d = Math.hypot(gs - s, gl - l);
      if (d < r) { const u = d > 0.01 ? 1 / d : 0; gs = s + (u ? (gs - s) * u : 1) * r; gl = l + (gl - l) * u * r; }
    }
    if (o.box) { gs = clamp(gs, o.box[0], o.box[1]); gl = clamp(gl, o.box[2], o.box[3]); }
    let ds = gs - a.s, dl = gl - a.l;
    const d = Math.hypot(ds, dl);
    // while the hero runs he is let go a little way; once he stands, a friend settles into his own place
    const moved = m.gs === undefined ? 9 : Math.hypot(gs - m.gs, gl - m.gl); m.gs = gs; m.gl = gl;
    m.rest = moved < 1.2 * dt ? (m.rest || 0) + dt : 0;
    const far = o.keep !== undefined ? o.keep : m.rest > 0.35 ? 0.4 : FAR;
    if (!m.going && d > far) m.going = true;
    if (m.going && d < 0.12) m.going = false;
    let vs = 0, vl = 0;
    if (m.going) { const v = Math.min(top, d * 4.5) / d; vs = ds * v; vl = dl * v; }
    // round what stands between: the part of the step that goes into it turns along its rim
    for (const [s, l, r] of (o.avoid || []).concat((o.others || []).map(q => [q.s, q.l, q.r]))) {
      const es = a.s - s, el = a.l - l, e = Math.hypot(es, el) || 0.01, ns = es / e, nl = el / e;
      if (e < r) { const out = Math.min(top, (r - e) * 6); if (vs * ns + vl * nl < out) { const b = out - (vs * ns + vl * nl); vs += ns * b; vl += nl * b; } }
      else if (e < r + 1.4) {
        const into = -(vs * ns + vl * nl);
        if (into > 0) {
          const near = 1 - (e - r) / 1.4, along = vs * -nl + vl * ns, way = Math.abs(along) > 0.05 ? Math.sign(along) : 1;
          vs += ns * into * near - nl * way * into * near * 0.8; vl += nl * into * near + ns * way * into * near * 0.8;
        }
      }
    }
    const ease = Math.min(1, dt * 7);
    m.vs += (vs - m.vs) * ease; m.vl += (vl - m.vl) * ease;
    // his own weight does not carry him into it
    for (const [s, l, r] of o.avoid || []) {
      const es = a.s - s, el = a.l - l, e = Math.hypot(es, el) || 0.01, b = (m.vs * es + m.vl * el) / e;
      if (e < r + 0.15 && b < 0) { m.vs -= b * es / e; m.vl -= b * el / e; }
    }
    const v = Math.hypot(m.vs, m.vl);
    if (v > 0.03) { a.s += m.vs * dt; a.l += m.vl * dt; }
    if (o.box) { a.s = clamp(a.s, o.box[0], o.box[1]); a.l = clamp(a.l, o.box[2], o.box[3]); }
    m.speed = v;
    // he turns into his way, and keeps facing it when he stops (js/crew.js turns him from there)
    if (m.h === undefined) m.h = Math.atan2(dl, ds);
    if (v > 0.5) { const by = Math.atan2(m.vl, m.vs) - m.h; m.h += Math.atan2(Math.sin(by), Math.cos(by)) * Math.min(1, dt * 9); }
    return { on: v > 0.7, fs: a.s + 2 * Math.cos(m.h), fl: a.l + 2 * Math.sin(m.h), there: d < 0.3 };
  }

  // ---- one friend, one frame ----
  const dist = (p, q) => Math.hypot(p.s - q.s, p.l - q.l);
  // beside the hero, at arm's length, on the side he comes from
  const beside = (a, hero, near) => { const d = dist(a, hero) || 1; return { s: hero.s + (a.s - hero.s) / d * near, l: hero.l + (a.l - hero.l) / d * near }; };
  // the hero was hit (his hearts went down since the last frame): the nearest of the friends at his
  // side, near = [[name, { s, l }], ...], will come to him
  let hearts = 3, care = null;
  function watch(P, hero, near) {
    if (P.health < hearts && P.health > 0 && near.length) care = { who: near.reduce((x, y) => dist(x[1], hero) <= dist(y[1], hero) ? x : y)[0], t: 0, on: false };
    hearts = P.health;
  }
  // he runs to the hero and they clap hands. S: { t (seconds since he may), met }, kept by the level.
  // null: it is over (or the hero is too far, or it took too long)
  function greet(k, obj, a, hero, S, dt, o) {
    if (S.met === "done" || !FX.mates) return null;
    const W = WHO[k], d = dist(a, hero);
    if (Drama.locked && !now) return step(k, a, a, dt, {});                               // a scene or a talk first
    S.t = (S.t || 0) + dt;
    if (S.met === "clap") { if (!now || now.who !== k) { S.met = "done"; return null; } }
    else if (S.t > 3 || d > 14) { S.met = "done"; return null; }
    const r = step(k, a, beside(a, hero, W.near), dt, Object.assign({ keep: 0.05, speed: 8.5 }, o));
    if (S.met !== "clap" && Math.abs(d - W.near) < 0.3 && begin("five", k, obj)) S.met = "clap";
    return r;
  }
  // at the hero's side. o: { avoid (the hero not in it), box, charge: { s, l (where it starts), ds, dl (its
  // way), on (it is running) }, stay (he keeps his place), seat (the hero rides: { h, out }, where a hand
  // reaches him) }
  function company(k, obj, a, hero, foe, dt, o) {
    const W = WHO[k];
    if (care && care.who === k) {                         // to the hero who was hit: a hand on him
      care.t += dt;
      if (care.on ? !now : care.t > 3.5) care = null;
      else {
        const near = W.near + (o.seat ? o.seat.out - 0.3 : -0.18), r = step(k, a, beside(a, hero, near), dt, { keep: 0.05, speed: 9, avoid: o.avoid, box: o.box });      // closer than for a clap
        if (!care.on && Math.abs(dist(a, hero) - near) < 0.3 && begin("care", k, obj, o.seat)) care.on = true;
        return r;
      }
    }
    if (Drama.locked) return step(k, a, a, dt, {});       // a talk: he stays out of its pictures
    let goal = place(k, hero, foe, Crew.feels(k)), speed, keep;
    const c = o.charge, m = of(k);
    if (o.stay) goal = a;
    if (c) {                                              // a charge comes his way: aside, out of its line
      const rs = a.s - c.s, rl = a.l - c.l, along = rs * c.ds + rl * c.dl, off = rl * c.ds - rs * c.dl, sg = off < 0 ? -1 : 1;
      if (along > -1 && Math.abs(off) < 3.6) {
        goal = { s: a.s - c.dl * sg * (4 - Math.abs(off)), l: a.l + c.ds * sg * (4 - Math.abs(off)) }; speed = 9.5; keep = 0.1;
        if (c.on && !m.dodged && Math.abs(off) < 2.8) { m.dodged = true; Crew.event("dodge", k); }
      }
    } else m.dodged = false;
    return step(k, a, goal, dt, { speed, keep, box: o.box, avoid: (o.avoid || []).concat([[hero.s, hero.l, 1.1]]) });
  }
  // the camera, so nobody stands before it: [s, l, r] through the level's own coordinates
  const lens = coords => { if (!api.eye) return [0, 0, 0]; const c = coords(api.eye.position); return [c.s, c.l, 1.7]; };

  // ---- hands ----
  // far: he gives up when the hero is farther than this; s: how long the whole thing takes;
  // touch, let: when the hands meet and when they part
  const MEET = {
    five: { s: 1.05, touch: 0.42, let: 0.6, move: "five" },
    care: { s: 1.7, touch: 0.35, let: 1.25, move: "pat" }
  };
  let now = null;                       // the meeting going on: { kind, who, obj, t, hit }
  let onTouch = null;                   // the game's own spark and sound: (kind, point)
  const _h = new V3(), _p = new V3(), _to = new V3(), _hand = new V3(), _look = new V3();
  function begin(kind, who, obj, seat) {
    if (!FX.mates || now || Drama.locked) return false;
    now = { kind, who, obj, seat, t: 0, hit: false };
    if (typeof Crew !== "undefined") Crew.event(kind, who);
    return true;
  }
  function stop() { if (now) { Characters.touch(now.obj, null); now = null; } look.k = 0; }
  // the hero looks at a friend who greets him, for a moment
  const look = { obj: null, t: 0, k: 0 };
  function lookAt(obj, secs) { if (!FX.mates) return; look.obj = obj; look.t = secs; }
  const head = (o, out) => (Characters.headAt(o, out) || o.getWorldPosition(out));

  // after the friends were placed, before the hero is posed: P.meet = { hand, w, look, lookW, turn }
  function update(dt, P, busy, on) {
    P.meet = null;
    if (!FX.mates || !on) { if (now) stop(); return; }
    look.t = Math.max(0, look.t - dt);
    look.k += ((look.t > 0 ? 1 : 0) - look.k) * Math.min(1, dt * 6);
    if (now) {
      const M = MEET[now.kind], W = WHO[now.who] || WHO.luigi, t = now.t += dt;
      now.obj.getWorldPosition(_p);
      const gap = _p.distanceTo(P.pos);
      if (t >= M.s || gap > W.near + 1.5 || !now.obj.visible) { stop(); }
      else {
        const k = smooth(M.touch - 0.2, M.touch, t) * (1 - smooth(M.let, M.let + 0.25, t));
        _to.copy(_p).sub(P.pos); _to.addScaledVector(P.up, -_to.dot(P.up)).normalize();       // from the hero to him
        if (now.kind === "five") _h.copy(P.pos).addScaledVector(P.up, W.palm).addScaledVector(_to, 0.42);
        else if (now.seat) _h.copy(P.pos).addScaledVector(P.up, Math.min(now.seat.h, W.palm + 0.1)).addScaledVector(_to, now.seat.out);     // his knee, up on the dinosaur
        else _h.copy(P.pos).addScaledVector(P.up, Math.min(1.08, W.palm)).addScaledVector(_to, 0.2);   // his shoulder
        Characters.touch(now.obj, { to: _h, k });
        const palm = Characters.palm(now.obj, _hand);
        P.meet = { hand: now.kind === "five" && palm ? _hand : null, w: k, toward: _to, look: head(now.obj, _look), lookW: smooth(0, 0.25, t) * (1 - smooth(M.s - 0.3, M.s, t)), turn: 1, nod: now.kind === "care" ? smooth(0.6, 0.8, t) * (1 - smooth(1.2, 1.5, t)) : 0, kind: now.kind };
        if (!now.hit && t >= M.touch) { now.hit = true; if (onTouch) onTouch(now.kind, palm || _h); }
        return;
      }
    }
    if (look.k > 0.02 && look.obj && !busy) P.meet = { hand: null, w: 0, toward: null, look: head(look.obj, _look), lookW: look.k, turn: 0, nod: 0 };
  }
  function clear() { stop(); state.clear(); look.obj = null; look.t = 0; care = null; hearts = 3; }
  const api = { eye: null, WHO, MEET, place, step, greet, company, watch, lens, begin, stop, lookAt, update, clear, set onTouch(f) { onTouch = f; },
    get meeting() { return now ? { kind: now.kind, who: now.who, t: now.t, hit: now.hit } : null; }, speed: k => (state.get(k) || {}).speed || 0, get care() { return care && care.who; } };
  return api;
})();
