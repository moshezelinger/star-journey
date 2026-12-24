"use strict";

/* ============================================================
   The friends are part of what happens (issue #174). While the hero fights, each friend who is
   there feels it: fear rises when the villain winds up and when the hero is hurt, hope when the
   hero does well and when another friend is free. What he feels gives him a stance; what happens
   gives him a move of his own (arms, body, face), in his own time.

   A level says who is there and what the villain is doing (crew(), read every frame):
     { foe: V3 (his head), state: a key of TELLS or anything else, wave: V3 + r (a shock wave) | null,
       members: [{ who, obj, caged, cracked, busy }] }
   and Crew.event(name, who) says what happened: hurt, fall, crack, freed, won (EVENTS).
   The arms, heads and faces are moved by js/characters.js (Characters.act); the whole body is
   moved here, over the place the level gave him, and taken back before the next step (before).

   When it is something big and the player cannot see a friend well, a round picture shows one of
   them close up (js/friend-view.js).

   No meshes. Switch: ?fx=-crew. Check: node tools/crew-check.js. Frames: node tools/crew-frames.js.
   ============================================================ */
const Crew = (() => {
  const V3 = THREE.Vector3;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const sin = Math.sin, PI = Math.PI;

  // Who he is: how long before he reacts, how fast fear and hope take him, what he does with his
  // hands while he is afraid or eager, and how much of the body moves he shows (the ape is heavy)
  const NATURE = {
    luigi: { delay: 0.16, fear: 1.15, hope: 0.9, base: 0.3,  afraid: "clutch", eager: "ready", body: 1 },
    dk:    { delay: 0.26, fear: 0.6,  hope: 1,   base: 0.1,  afraid: "grip",   eager: "pound", body: 0.6 },
    yoshi: { delay: 0.1,  fear: 0.9,  hope: 1.2, base: 0.15, afraid: "clutch", eager: "ready", body: 1.1 },
    toad:  { delay: 0.13, fear: 1.3,  hope: 1.1, base: 0.35, afraid: "clutch", eager: "ready", body: 1.3 },
    // the young villain, on the other side: what is bad for the hero is good for him (rival)
    jr:    { delay: 0.12, fear: 1,    hope: 1.1, base: 0.1,  afraid: "clutch", eager: "ready", body: 1.2, rival: true }
  };

  // One performance each: s seconds, arms (a gesture of js/characters.js), face, and the body over
  // t seconds: y up, z forward, rx leans forward, rz sideways, ry turns, sy squashes. eye: where
  // he looks while it lasts (hero, foe), else whatever matters now.
  const hop = (t, f, h) => Math.abs(sin(t * f)) * h, shake = (t, a) => a * sin(t * 31);
  const once = (t, len) => t < len ? sin(t / len * PI) : 0;               // one rise and fall
  const MOVES = {
    // afraid of what is coming
    clutch:  { s: 1.6, arms: "clutch", face: "worry",    body: t => ({ rx: -0.06, rz: shake(t, 0.018), sy: 0.96 }) },
    warn:    { s: 1.7, arms: "warn",   face: "fear",     body: t => ({ y: hop(t, 9, 0.12), rx: 0.08 }) },
    point:   { s: 1.3, arms: "point",  face: "fear",     body: t => ({ rx: 0.12, z: 0.08 }), eye: "foe" },
    shield:  { s: 1.6, arms: "shield", face: "strain",   body: t => ({ rx: -0.16, sy: 0.93, rz: shake(t, 0.012) }) },
    duck:    { s: 1.5, arms: "cower",  face: "fear",     body: t => ({ sy: 0.8, rx: 0.1, rz: shake(t, 0.025) }) },
    turn:    { s: 1.5, arms: "shield", face: "fear",     body: t => ({ ry: 2.1, sy: 0.88, rx: 0.12, rz: shake(t, 0.02) }) },     // he cannot watch
    startle: { s: 0.9, arms: "flail",  face: "surprise", body: t => ({ y: 0.42 * once(t, 0.42), rx: -0.18, sy: 1 + 0.08 * once(t, 0.42) }) },
    lookup:  { s: 1.6, arms: "shield", face: "surprise", body: t => ({ rx: -0.1, z: -0.1, sy: 0.97 }), eye: "sky" },
    dance:   { s: 1.5, arms: "flail",  face: "fear",     body: t => ({ y: hop(t, 11, 0.16), rz: 0.1 * sin(t * 11) }), eye: "ground" },   // the ground is hot
    // the hero is hurt
    reach:   { s: 1.8, arms: "reach",  face: "fear",     body: t => ({ rx: 0.2, z: 0.14 }), eye: "hero" },
    wince:   { s: 1.3, arms: "shield", face: "strain",   body: t => ({ rx: -0.12, sy: 0.92, ry: 0.5 }), eye: "hero" },
    palm:    { s: 1.7, arms: "palm",   face: "worry",    body: t => ({ rx: 0.1, sy: 0.97, rz: 0.04 * sin(t * 5) }), eye: "hero" },
    droop:   { s: 1.8, arms: "droop",  face: "worry",    body: t => ({ rx: 0.16, sy: 0.95 }), eye: "hero" },
    // angry
    rattle:  { s: 1.5, arms: "grip",   face: "anger",    body: t => ({ z: 0.1 * sin(t * 19), rx: 0.1 + 0.08 * sin(t * 19) }) },
    slam:    { s: 1.4, arms: "slam",   face: "anger",    body: t => { const u = (t % 0.7) / 0.7; return { rx: u < 0.55 ? -0.14 : 0.24, y: 0.1 * once(u, 0.55), sy: u > 0.55 && u < 0.75 ? 0.92 : 1 }; } },
    fists:   { s: 1.4, arms: "fist",   face: "anger",    body: t => ({ rx: 0.14, y: hop(t, 8, 0.07), rz: 0.05 * sin(t * 15) }) },
    roar:    { s: 1.3, arms: "wide",   face: "anger",    body: t => ({ rx: -0.16, sy: 1.05, rz: shake(t, 0.02) }), eye: "foe" },
    // it went well
    pump:    { s: 1.2, arms: "pump",   face: "joy",      body: t => ({ y: 0.1 * once(t, 0.4), rx: 0.1, sy: 1 - 0.05 * once(t, 0.7) }) },
    jab:     { s: 1.5, arms: "jab",    face: "focus",    body: t => ({ rx: 0.1, ry: 0.22 * sin(t * 9), y: hop(t, 9, 0.05) }), eye: "foe" },   // he fights along
    clap:    { s: 1.6, arms: "clap",   face: "joy",      body: t => ({ y: hop(t, 7, 0.08), rz: 0.04 * sin(t * 7) }) },
    hooray:  { s: 1.5, arms: "up",     face: "joy",      body: t => ({ y: hop(t, 8.5, 0.34), sy: 1 + 0.05 * sin(t * 17) }) },
    spin:    { s: 1.1, arms: "up",     face: "joy",      body: t => ({ y: 0.4 * once(t, 0.8), ry: 2 * PI * smooth(0, 0.8, t) }), whole: true },
    relief:  { s: 1.7, arms: "relief", face: "joy",      body: t => ({ y: 0, rx: -0.08 * smooth(0, 0.5, t) + 0.16 * smooth(0.5, 1, t), sy: 1.04 - 0.09 * smooth(0.45, 1, t) }) },   // a breath in, and out
    pound:   { s: 1.6, arms: "pound",  face: "joy",      body: t => ({ rx: -0.1, y: hop(t, 11, 0.04), sy: 1.03 }) },
    urge:    { s: 1.5, arms: "point",  face: "focus",    body: t => ({ rx: 0.14, y: hop(t, 10, 0.14) }), eye: "foe" },                       // now! go!
    // the young villain
    gloat:   { s: 1.5, arms: "belly",  face: "joy",      body: t => ({ y: hop(t, 10, 0.1), rx: -0.16 + 0.08 * sin(t * 20) }), eye: "hero" },         // he laughs and holds his belly
    stamp:   { s: 1.3, arms: "fist",   face: "anger",    body: t => ({ y: hop(t, 12, 0.18), rz: 0.08 * sin(t * 12), rx: 0.12 }), eye: "hero" },     // it is not fair
    // with the hero
    hello:   { s: 1.8, arms: "wave",   face: "joy",      body: t => ({ y: hop(t, 5.5, 0.06), rz: 0.05 * sin(t * 5.5) }), eye: "hero" },
    plead:   { s: 1.8, arms: "grip",   face: "worry",    body: t => ({ rx: 0.12, z: 0.1 }), eye: "hero" },
    // free, at the hero's side (js/mates.js): a clap of the hands, a hand on his shoulder, over the
    // wave or the fire with a jump, out of the way of a charge
    five:    { s: 1.05, arms: "five",  face: "joy",      body: t => ({ y: 0.16 * once(t - 0.12, 0.42), rx: 0.1 * smooth(0.2, 0.42, t) }), eye: "hero" },
    pat:     { s: 1.7, arms: "pat",    face: "worry",    body: t => ({ rx: 0.1 }), eye: "hero" },
    leap:    { s: 0.8, arms: "up",     face: "surprise", body: t => ({ y: 1.55 * once(t, 0.64), sy: t > 0.64 ? 0.88 : 1.05 }), full: true },
    dodge:   { s: 0.8, arms: "flail",  face: "fear",     body: t => ({ y: 0.3 * once(t, 0.4), rz: 0.12 * sin(t * 12), rx: 0.12 }), full: true },
    // his own cage was hit, or a shock wave went under him
    thrown:  { s: 1.2, arms: "flail",  face: "surprise", body: t => ({ y: 0.5 * once(t, 0.45), z: -0.22 * smooth(0, 0.2, t), rz: 0.3 * sin(t * 9) * Math.exp(-2.5 * t), rx: -0.2 * once(t, 0.7) }) },
    bounced: { s: 0.9, arms: "flail",  face: "surprise", body: t => ({ y: 0.6 * once(t, 0.5), sy: t > 0.5 && t < 0.75 ? 0.86 : 1.04, rz: 0.1 * sin(t * 8) }) },
    brace:   { s: 0.8, arms: "shield", face: "strain",   body: t => ({ z: -0.2, rx: -0.14, sy: 0.93, rz: shake(t, 0.015) }), eye: "hero", hold: true }
  };

  // What the villain is about to do, and how each of them takes it. threat: how much it frightens.
  const TELLS = {
    snort:   { threat: 0.65, say: { luigi: ["warn", "clutch", "point"], dk: ["rattle", "fists", "roar"], yoshi: ["warn", "startle", "clutch"], toad: ["duck", "startle", "turn"] } },
    charge:  { threat: 1 },
    inhale:  { threat: 0.65, say: { luigi: ["shield", "point", "warn"], dk: ["roar", "shield", "rattle"], yoshi: ["shield", "startle", "warn"], toad: ["turn", "duck", "shield"] } },
    breath:  { threat: 1 },
    crouch:  { threat: 0.5, say: { luigi: ["clutch", "warn", "duck"], dk: ["fists", "slam", "rattle"], yoshi: ["duck", "warn", "startle"], toad: ["startle", "duck", "clutch"] } },
    jump:    { threat: 0.9 },
    // the young villain points his brush at them (stars 1 and 2)
    aim:     { threat: 0.6, say: { luigi: ["shield", "point", "clutch"], dk: ["roar", "fists", "slam"], yoshi: ["startle", "shield", "warn"], toad: ["duck", "shield", "turn"] } },
    rain:    { threat: 0.8, say: { luigi: ["lookup", "warn", "duck"], dk: ["lookup", "roar", "fists"], yoshi: ["lookup", "duck", "startle"], toad: ["duck", "lookup", "turn"] } },
    fissure: { threat: 0.8, say: { luigi: ["dance", "warn", "point"], dk: ["slam", "dance", "fists"], yoshi: ["dance", "startle", "warn"], toad: ["dance", "startle", "duck"] } },
    // the hero climbs the ladder on the windmill's blade to him (star 1)
    climb:   { threat: 0.5, say: { luigi: ["warn", "clutch", "reach"], dk: ["reach", "rattle", "warn"], yoshi: ["warn", "reach", "startle"], toad: ["warn", "clutch", "startle"] } },
    roar:    { threat: 0.7, say: { luigi: ["duck", "clutch", "shield"], dk: ["roar", "rattle", "fists"], yoshi: ["startle", "clutch", "duck"], toad: ["turn", "duck", "startle"] } }
  };
  // What happened: fear and hope it brings at once, how it weighs against what they are doing, and
  // the moves. own: when it happened to him himself.
  const EVENTS = {
    hurt:  { fear: 0.4,  hope: -0.25, rank: 3, say: { luigi: ["reach", "wince", "palm"], dk: ["slam", "reach", "rattle"], yoshi: ["reach", "droop", "wince"], toad: ["wince", "startle", "droop"], jr: ["gloat", "hooray", "spin"] } },
    fall:  { fear: 0.6,  hope: -0.4,  rank: 4, say: { luigi: ["reach", "palm", "droop"], dk: ["reach", "slam", "droop"], yoshi: ["droop", "reach", "palm"], toad: ["droop", "turn", "wince"], jr: ["gloat", "spin", "hooray"] } },
    safe:  { fear: -0.2, hope: 0.12,  rank: 1, say: { luigi: ["relief", "pump", "clap"], dk: ["pound", "pump", "relief"], yoshi: ["pump", "hooray", "relief"], toad: ["relief", "hooray", "pump"] } },
    crack: { fear: -0.25, hope: 0.3,  rank: 3, own: ["thrown"], say: { luigi: ["pump", "clap", "hooray"], dk: ["pound", "hooray", "pump"], yoshi: ["hooray", "spin", "clap"], toad: ["spin", "hooray", "clap"] } },
    open:  { fear: -0.1, hope: 0.1,   rank: 2, say: { luigi: ["urge", "jab", "pump"], dk: ["jab", "urge", "pound"], yoshi: ["urge", "jab", "hooray"], toad: ["urge", "hooray", "jab"] } },
    freed: { fear: -0.3, hope: 0.35,  rank: 4, own: ["hooray"], say: { luigi: ["clap", "hooray", "pump"], dk: ["pound", "hooray", "clap"], yoshi: ["spin", "hooray", "clap"], toad: ["hooray", "spin", "clap"] } },
    beat:  { fear: -0.5, hope: 0.4,   rank: 4, say: { luigi: ["hooray", "pump", "relief"], dk: ["pound", "pump", "hooray"], yoshi: ["spin", "hooray", "pump"], toad: ["hooray", "relief", "clap"] } },   // a smaller enemy is down
    wrong: { fear: 0.12, hope: -0.15, rank: 2, say: { luigi: ["palm", "droop", "warn"], dk: ["palm", "slam", "droop"], yoshi: ["droop", "palm", "warn"], toad: ["droop", "palm", "turn"] } },   // a try that failed at a puzzle
    won:   { fear: -1,   hope: 1,     rank: 5, say: { luigi: ["hooray", "pump", "clap"], dk: ["pound", "hooray", "roar"], yoshi: ["spin", "hooray", "clap"], toad: ["hooray", "spin", "clap"] } },
    jolt:  { fear: 0.12, hope: 0,     rank: 3, own: ["bounced"], say: {} },
    five:  { fear: -0.25, hope: 0.3,  rank: 5, own: ["five"], say: {} },
    care:  { fear: -0.1, hope: 0.1,   rank: 4, own: ["pat"], say: {} },
    leap:  { fear: 0.1,  hope: 0,     rank: 4, own: ["leap"], say: {} },
    dodge: { fear: 0.2,  hope: 0,     rank: 3, own: ["dodge"], say: {} },
    visit: { fear: -0.1, hope: 0.1,   rank: 1, own: true, say: { luigi: ["hello", "plead", "reach"], dk: ["plead", "reach", "hello"], yoshi: ["hello", "plead", "reach"], toad: ["hello", "plead", "reach"] } },
    // the young villain: the hero got away from his paint; it came back at him; he was punched
    missed: { fear: 0.08, hope: -0.08, rank: 2, own: ["stamp", "fists", "pump"], say: {} },
    stung: { fear: 0.45, hope: -0.3,  rank: 5, own: ["thrown"], say: {} },
    stand: { fear: 0,    hope: 0.1,   rank: 3, own: ["brace"], say: {} }
  };
  // The one the player moves himself (self, star 3: the brother and the dinosaur under him): what
  // happens happens to him, so he does not reach out to the hero. Only his arms, his head and his face
  // answer; where he stands and how he turns stay with the player.
  const SELF = {
    tell:  { luigi: ["shield", "clutch", "warn"], yoshi: ["shield", "startle", "clutch"] },
    hurt:  { luigi: ["startle", "palm", "wince"], yoshi: ["startle", "droop", "wince"] },
    fall:  { luigi: ["palm", "droop", "startle"], yoshi: ["droop", "wince", "startle"] },
    safe:  { luigi: ["relief", "pump", "clap"], yoshi: ["hooray", "pump", "relief"] },
    open:  { luigi: ["urge", "jab", "pump"], yoshi: ["jab", "hooray", "pump"] }
  };
  const SELF_SAFE = 8;                   // seconds between two sighs of relief of his

  // The close-up (js/friend-view.js): one friend's face when something big happens and the player
  // cannot see him well: far, or out of the picture. For each: the colour of the feeling, how long,
  // and how long since the last one. A villain's wind-up shows only the first time he does it.
  const CLOSE = { hurt: ["hurt", 1.9, 4], crack: ["joy", 1.7, 2.5], open: ["joy", 1.4, 6], stung: ["joy", 1.5, 3], beat: ["joy", 1.4, 6], safe: ["joy", 1.4, 14], wrong: ["fear", 1.5, 3], tell: ["fear", 1.6, 3] };
  let shownAt = -99, shownTells = {}, close = null;
  const states = new Map();             // obj -> what he feels and does
  let state = null, stateT = 0, hurtSince = false, waveWas = 0, log = [], time = 0;

  function enter(m) {
    const n = NATURE[m.who] || NATURE.luigi;
    const s = { who: m.who, obj: m.obj, self: !!m.self, n, fear: n.base, hope: 0.25, move: null, t: 0, rank: 0, queue: [], last: {}, yaw: 0, visited: -99, sighed: -99, run: 0,
      base: { p: new V3(), q: new THREE.Quaternion(), s: m.obj.scale.clone() }, put: { p: new V3(NaN), q: new THREE.Quaternion(), on: false }, eye: new V3(), eyeFor: "", afraid: 0, eager: 0, k: 0, seed: states.size * 1.7,
      act: { layers: [], gaze: new V3(), gazeK: 0, face: null, faceK: 0, gait: { afraid: 0, eager: 0 } } };
    states.set(m.obj, s);
    return s;
  }
  function leave(s) {
    takeBack(s);
    if (typeof Characters !== "undefined") Characters.act(s.obj, null);
    states.delete(s.obj);
  }
  // his place as the level gave it: if nobody has placed him since the last frame, take our move back
  function takeBack(s) {
    const o = s.obj;
    if (s.put.on && o.position.equals(s.put.p) && o.quaternion.equals(s.put.q)) { o.position.copy(s.base.p); o.quaternion.copy(s.base.q); }
    if (s.put.on) o.scale.copy(s.base.s);
    s.put.on = false;
  }
  // before the game's step: the level finds everyone where it left him
  function before() { for (const s of states.values()) takeBack(s); }

  // something happened: each of them hears of it, and answers after his own delay
  function event(name, who) {
    const E = EVENTS[name];
    if (!E || !FX.crew || !states.size) return;
    if (name === "hurt" || name === "fall") hurtSince = true;
    closeUp(name, who);
    for (const s of states.values()) {
      const mine = s.who === who;
      if (E.own === true || !Object.keys(E.say).length) { if (!mine) continue; }
      const list = mine && Array.isArray(E.own) ? E.own : (s.self && SELF[name] || E.say)[s.who];
      if (s.self && name === "safe") { if (time - s.sighed < SELF_SAFE) continue; s.sighed = time; }
      if (list) tell(s, name, list, E.rank, E, mine && Array.isArray(E.own) ? 0 : undefined);
    }
  }
  function tell(s, name, list, rank, E, delay) {
    s.queue = s.queue.filter(q => q.rank > rank);                          // the newer thing replaces the one still waiting
    s.queue.push({ name, list, rank, E, at: time + (delay !== undefined ? delay : s.n.delay + 0.14 * Math.random()) });
  }
  // a move he did not do last time this happened, and that two others are not doing right now
  function pick(s, name, list) {
    let free = list.filter(m => m !== s.last[name]);
    if (!free.length) free = list;
    const crowd = m => { let n = 0; for (const o of states.values()) if (o !== s && o.move === m && o.t < 1.2) n++; return n; };
    const loose = free.filter(m => crowd(m) < 1), open = loose.length ? loose : free.filter(m => crowd(m) < 2);
    const from = open.length ? open : free;
    return s.last[name] = from[Math.floor(Math.random() * from.length)];
  }

  const _to = new V3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _up = new V3(), _fw = new V3(), _sky = new V3();
  // stage: what the level's crew() says; P: the hero; paused: a scene has stopped the world
  function update(dt, stage, P, paused) {
    if (!FX.crew || !stage || !stage.members.length || !P) { if (states.size) clear(); return; }
    time += dt;
    for (const s of [...states.values()]) if (!stage.members.some(m => m.obj === s.obj)) leave(s);
    for (const m of stage.members) if (!states.has(m.obj)) enter(m);

    if (Drama.talking) { close = null; FriendView.hide(); }                     // a talk shows its speakers by itself
    if (close && time >= close.at) { openClose(P, stage); close = null; }
    // the villain changed what he is doing
    if (stage.state !== state) {
      const was = TELLS[state], now = TELLS[stage.state];
      if (now && now.say) { closeUp("tell", null, stage.state); hurtSince = false; for (const s of states.values()) {
        const list = s.self ? SELF.tell[s.who] : now.say[s.who] || (!s.n.rival && now.say.luigi);
        if (list) tell(s, "tell:" + stage.state, list, 1);
      } }
      else if (!now && was && !hurtSince && state !== "roar" && stage.state !== "dazed") event("safe");
      if (stage.open && !now) event("open");
      state = stage.state; stateT = 0;
    }
    stateT += dt;
    const threat = TELLS[state] ? TELLS[state].threat : 0;

    for (const m of stage.members) {
      const s = states.get(m.obj), n = s.n, o = m.obj, foe = m.foe || stage.foe;
      takeBack(s);
      s.base.p.copy(o.position); s.base.q.copy(o.quaternion);

      // the shock wave goes under his feet; the hero stops by his cage, or draws his fist at it
      if (stage.wave) { const d = stage.waveAt(m); const lead = m.caged ? 0 : 0.26 * (stage.wave.speed || 0); if (waveWas + lead < d && stage.wave.r + lead >= d) event(m.caged ? "jolt" : "leap", m.who); }
      const near = _to.copy(P.pos).sub(o.getWorldPosition(_up)).length();
      if (m.caged && m.cracked && near < 4 && P.charge > 0.12) { if (s.move !== "brace" && !s.queue.some(q => q.name === "stand")) event("stand", m.who); }
      else if (!m.busy && !m.self && !n.rival && near < 4.6 && threat < 0.3 && time - s.visited > 9 && !paused) { s.visited = time; event("visit", m.who); Mates.lookAt(o, 1.8); }

      // what he feels: it moves toward what the moment is worth
      const hearts = clamp((3 - P.health) / 2, 0, 1);
      // a rival worries with every blow he took (stage.pain, 0..1) and cheers up with every heart the hero lost
      const fear = n.rival ? clamp(n.base + 0.55 * (stage.pain || 0), 0, 1) : clamp(n.base + 0.3 * hearts + 0.42 * threat * n.fear, 0, 1), hope = n.rival ? clamp(0.4 + 0.4 * hearts - 0.35 * (stage.pain || 0), 0, 1) : clamp(0.25 + 0.16 * (stage.freed || 0) - 0.2 * hearts + (stage.open ? 0.25 : 0), 0, 1);
      const up = 1 - Math.exp(-dt * 2.2), down = 1 - Math.exp(-dt * 0.55);
      s.fear += (fear - s.fear) * (fear > s.fear ? up : down);
      s.hope += (hope - s.hope) * (hope > s.hope ? up : down);

      // what he does about it
      const Q = s.queue[0];
      if (Q && time >= Q.at) {
        s.queue.shift();
        if (!s.move || Q.rank >= s.rank || s.t > MOVES[s.move].s * 0.6) {
          const side = n.rival && Q.E && !Array.isArray(Q.E.own) ? -1 : 1;             // the hero's bad moment is a rival's good one
          if (Q.E) { s.fear = clamp(s.fear + side * Q.E.fear * (Q.E.fear > 0 ? n.fear : 1), 0, 1); s.hope = clamp(s.hope + side * Q.E.hope * (Q.E.hope > 0 ? n.hope : 1), 0, 1); }
          s.from = s.k > 0.05 && s.move ? { move: s.move, t: s.t, k: s.k } : null;
          s.move = pick(s, Q.name, Q.list); s.t = 0; s.k = 0; s.rank = Q.rank; s.why = Q.name;
          log.push({ t: +time.toFixed(2), who: s.who, why: Q.name, move: s.move }); if (log.length > 80) log.shift();
        }
      }
      let M = s.move && MOVES[s.move];
      if (M) {
        s.t += dt;
        // a scene that shows the hero stopped the world: he holds what he does until it runs again;
        // behind the fist that is about to break his cage, as long as it is drawn
        if (paused || (M.hold && P.charge > 0)) s.t = Math.min(s.t, M.s * 0.55);
        if (s.t >= M.s) { s.move = null; M = null; s.rank = 0; s.k = 0; }
        else s.k = smooth(0, 0.16, s.t) * (1 - smooth(M.s - 0.32, M.s, s.t));
      }
      if (s.from) { s.from.t += dt; s.from.k = Math.max(0, s.from.k - dt / 0.16); if (s.from.k <= 0) s.from = null; }
      // under the move, a stance: afraid or eager, or just shifting his weight
      const want = m.busy && !m.mate ? 0.35 : 1;
      s.afraid += (want * smooth(0.4, 0.7, s.fear) - s.afraid) * Math.min(1, dt * 4);
      s.eager += (want * smooth(0.5, 0.8, s.hope) * (1 - smooth(0.45, 0.7, s.fear)) - s.eager) * Math.min(1, dt * 4);

      // where he looks: his move says, else the villain when he is up to something, else the hero,
      // with a glance at the villain now and then
      let eye = M && M.eye || (M && EVENTS[s.why] && s.why !== "crack" && s.why !== "freed" ? "hero" : threat > 0.3 ? "foe" : sin(time * 0.7 + s.seed) > 0.72 ? "foe" : "hero");
      if (eye === "sky") { _sky.copy(P.pos).addScaledVector(P.up, 9 - 5 * smooth(0.6, 1.3, s.t)); s.eye.copy(_sky); }
      else if (eye === "ground") s.eye.copy(foe).add(P.pos).multiplyScalar(0.5).addScaledVector(P.up, -1.5);
      else s.eye.copy(eye === "foe" ? foe : P.pos).addScaledVector(P.up, eye === "foe" ? 0 : 1);
      s.eyeFor = eye;
      const A = s.act;
      if (m.self) {                                                            // the player's own: a gesture over his walk, less of it while he runs
        s.run += ((m.speed || 0) / 6 - s.run) * Math.min(1, dt * 6);
        const still = 1 - 0.75 * clamp(s.run, 0, 1), free = m.hands === false ? 0 : 1;
        A.layers.length = 0;
        if (s.afraid > 0.01) A.layers.push({ name: n.afraid, k: s.afraid * 0.7 * still * free });
        if (s.from && MOVES[s.from.move].arms) A.layers.push({ name: MOVES[s.from.move].arms, k: s.from.k * free, t: s.from.t });
        if (M && M.arms) A.layers.push({ name: M.arms, k: s.k * free, t: s.t });
        A.gazeK = 0; A.gait.afraid = 0.6 * s.afraid; A.gait.eager = 0.6 * s.eager;
        A.face = M ? M.face : s.afraid > 0.3 ? "worry" : s.eager > 0.3 ? "joy" : null;
        A.faceK = M ? s.k : Math.max(s.afraid, s.eager * 0.7);
        Characters.act(o, A);
        continue;
      }

      // the body turns after the eyes, unless he is walking or at his work
      o.parent.updateWorldMatrix(true, false);
      _to.copy(s.eye); o.parent.worldToLocal(_to).sub(s.base.p).applyQuaternion(_q.copy(s.base.q).invert());
      let turn = m.busy ? 0 : Math.atan2(_to.x, _to.z);
      let by = turn - s.yaw; by = Math.atan2(sin(by), Math.cos(by));       // the short way round
      s.yaw += by * Math.min(1, dt * (threat > 0.3 || s.rank > 2 ? 6 : 3.2));
      s.yaw = Math.atan2(sin(s.yaw), Math.cos(s.yaw));

      // the whole body
      const B = { y: 0, z: 0, rx: 0, rz: 0, ry: 0, sy: 1 };
      const add = (b, k) => { for (const key in b) B[key] += (key === "sy" ? b[key] - 1 : b[key]) * k; };
      const calm = Math.max(0, 1 - s.afraid - s.eager) * (m.busy ? 0 : 1);
      add({ rz: 0.022 * sin(time * 1.3 + s.seed), y: 0 }, calm);
      add({ rx: -0.05, rz: shake(time + s.seed, 0.012), sy: 0.95 }, s.afraid);
      add({ y: hop(time + s.seed, 6.5, 0.05), rx: 0.05 }, s.eager);
      const size = n.body * (m.busy ? 0.4 : 1);
      if (s.from) add(MOVES[s.from.move].body(s.from.t), s.from.k * (MOVES[s.from.move].full ? 1 : size));
      if (M) { const b = M.body(s.t); if (M.whole) { B.ry += b.ry; b.ry = 0; } add(b, M.full ? 1 : s.k * size); }
      if (m.caged) B.z = clamp(B.z, -0.25, 0.16);                            // inside the bars
      else if (near < 1.6) B.z = Math.min(B.z, Math.max(0, near - 1.05 * Math.max(1, s.base.s.x)));      // no step into the hero
      _up.set(0, 1, 0).applyQuaternion(s.base.q);
      _q.setFromAxisAngle(_fw.set(0, 1, 0), s.yaw + B.ry);
      o.quaternion.copy(s.base.q).multiply(_q).multiply(_q.setFromEuler(_e.set(B.rx, 0, B.rz)));
      _fw.set(sin(s.yaw), 0, Math.cos(s.yaw)).applyQuaternion(s.base.q);
      o.position.copy(s.base.p).addScaledVector(_up, Math.max(0, B.y)).addScaledVector(_fw, B.z);
      const wide = 1 + (1 - B.sy) * 0.5;
      o.scale.set(s.base.s.x * wide, s.base.s.y * B.sy, s.base.s.z * wide);
      s.put.p.copy(o.position); s.put.q.copy(o.quaternion); s.put.on = true;

      // the arms, the head and the face (js/characters.js)
      A.layers.length = 0;
      if (s.afraid > 0.01) A.layers.push({ name: n.afraid, k: s.afraid * 0.85 });
      if (s.eager > 0.01) A.layers.push({ name: n.eager, k: s.eager * 0.7 });
      if (s.from && MOVES[s.from.move].arms) A.layers.push({ name: MOVES[s.from.move].arms, k: s.from.k, t: s.from.t });
      if (M && M.arms) A.layers.push({ name: M.arms, k: s.k * (m.busy ? 0.6 : 1), t: s.t });
      A.gaze.copy(s.eye); A.gazeK = 1;
      A.gait.afraid = s.afraid; A.gait.eager = s.eager;                       // and his walk
      A.face = M ? M.face : s.afraid > 0.3 ? "worry" : s.eager > 0.3 ? "joy" : null;
      A.faceK = M ? s.k : Math.max(s.afraid, s.eager * 0.7);
      Characters.act(o, A);
    }
    waveWas = stage.wave ? stage.wave.r : 0;
  }
  function closeUp(name, who, tell) {
    const C = CLOSE[name];
    if (!C || time - shownAt < C[2]) return;
    if (tell) { if (shownTells[tell]) return; shownTells[tell] = true; }
    close = { name, who, at: time + (name === "crack" ? 0.05 : 0.3), tone: C[0], s: C[1] };
  }
  const _c1 = new V3(), foeOf = (stage, s) => { const m = stage.members.find(x => x.obj === s.obj); return m && m.foe || stage.foe; };
  function openClose(P, stage) {
    // whoever it happened to, else the brother (he has a face that moves) or another one by turns
    const all = [...states.values()], mine = all.find(s => s.who === close.who), by = all.filter(s => !(s.n.rival && close.name !== "hurt" && close.name !== "stung") && (s.self ? FriendView.away(s.obj) : !FriendView.seen(s.obj, s.who)));      // one the player does not already see well; his own character runs with his back to him
    const s = mine || (Math.random() < 0.5 && by.find(s => s.who === "luigi")) || by[Math.floor(Math.random() * by.length)];
    if (!s || (mine && !s.self && FriendView.seen(s.obj, s.who))) return;
    const tone = s.move && MOVES[s.move].face === "anger" ? "anger" : close.tone;
    if (FriendView.show(s.obj, s.who, tone, close.s, s.self ? null : close.name === "tell" ? foeOf(stage, s) : _c1.copy(P.pos),
      { scale: s.base.s.y, up: s.self ? P.up : null, size: (stage.members.find(x => x.obj === s.obj) || s).view })) shownAt = time;
  }
  function clear() { for (const s of [...states.values()]) leave(s); state = null; waveWas = 0; hurtSince = false; close = null; shownTells = {}; FriendView.hide(); Mates.clear(); }

  return { update, before, event, clear, MOVES, TELLS, EVENTS, NATURE,
    // QA: what each of them feels and does now, and what they did lately
    feels: who => { for (const s of states.values()) if (s.who === who) return { fear: s.fear, hope: s.hope, move: s.move, t: s.t, k: s.k, eye: s.eyeFor, yaw: s.yaw, afraid: s.afraid, eager: s.eager }; return null; },
    get log() { return log.slice(); }, get count() { return states.size; } };
})();
