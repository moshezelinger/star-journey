"use strict";

/* ============================================================
   Sound effects built in code (issue #34). No sound files: every sound is
   synthesised with Web Audio from a few building blocks (a pitched thump, a
   filtered noise burst, a crackle of tiny grains, inharmonic metal partials).

   The chain: each voice -> distance low-pass -> stereo pan -> gain -> bus
   bus -> compressor -> the game's master gain (index.html, the Sound button)
   bus -> reverb send -> convolver (an impulse response made in code) -> compressor

   - Size: `size` 1 is the hero. A bigger body sounds lower, longer and louder
     (pitch ~ size^-0.5, loudness ~ size^0.75), and from size 2 a sub thump and a
     rumble join in. The mushroom friend is about 0.7, the big ape 2.2, Bowser 3.5.
   - Place: a sound with `pos` (world position) is quieter and duller with distance
     from the hero and panned by the camera's right. Without `pos` it plays centred.
   - Space: each star sets its reverb (open meadow, cave, swamp forest, crater); the
     level's acoustics(pos) hook can make one place wetter (inside the mine).
   - Loops (rolling stones, the cart, fire breath, the charged fist) are held:
     the level calls hold(key, kind, opts) every frame while the thing sounds, and
     the loop fades out by itself a moment after the calls stop.
   - Budget: at most MAX_VOICES one-shots at once (a phone stays fine); the rest are
     dropped, quietest first. `log` keeps the last events for tools/sound-check.js.
   ============================================================ */
const Sfx = (() => {
  const V3 = THREE.Vector3;
  let ctx = null, bus = null, comp = null, verb = null, send = null, out = null;
  let BUF = {};                       // noise buffers made once: white, pink, brown, crackle
  const MAX_VOICES = 32;
  let voices = 0;
  let clock = 0;                      // game time (tick), for rate limits that also hold in tests
  const lastAt = {};
  const log = [];
  let seq = 0;                        // a running number for each logged event (the log drops its oldest)
  const listener = { pos: new V3(), right: new V3(1, 0, 0), set: false };
  let space = "open", wetBase = 0.12, wetNow = 0.12, muted = false;
  const SPACES = {
    open:   { len: 0.9, decay: 4.2, wet: 0.10, damp: 0.55 },
    cave:   { len: 2.6, decay: 2.2, wet: 0.30, damp: 0.35 },
    forest: { len: 1.3, decay: 3.4, wet: 0.14, damp: 0.6 },
    crater: { len: 1.9, decay: 2.8, wet: 0.18, damp: 0.45 }
  };
  const useVerb = () => !(typeof QUALITY !== "undefined" && QUALITY.name === "low");

  // ---------- setup ----------
  function init(audioCtx, destination) {
    if (ctx || !audioCtx) return;
    ctx = audioCtx;
    out = destination;
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 8; comp.ratio.value = 4;
    comp.attack.value = 0.004; comp.release.value = 0.22;
    comp.connect(out);
    bus = ctx.createGain(); bus.gain.value = 1; bus.connect(comp);
    makeBuffers();
    if (useVerb()) {
      verb = ctx.createConvolver();
      send = ctx.createGain(); send.gain.value = wetNow;
      bus.connect(send); send.connect(verb); verb.connect(comp);
      setSpace(space, true);
    }
  }
  function makeBuffers() {
    const sr = ctx.sampleRate, n = Math.floor(sr * 2);
    const white = ctx.createBuffer(1, n, sr), pink = ctx.createBuffer(1, n, sr), brown = ctx.createBuffer(1, n, sr), crackle = ctx.createBuffer(1, n, sr);
    const w = white.getChannelData(0), p = pink.getChannelData(0), b = brown.getChannelData(0), c = crackle.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, br = 0;
    for (let i = 0; i < n; i++) {
      const x = Math.random() * 2 - 1;
      w[i] = x;
      // pink noise (Paul Kellet's filter)
      b0 = 0.99886 * b0 + x * 0.0555179; b1 = 0.99332 * b1 + x * 0.0750759; b2 = 0.969 * b2 + x * 0.153852;
      b3 = 0.8665 * b3 + x * 0.3104856; b4 = 0.55 * b4 + x * 0.5329522; b5 = -0.7616 * b5 - x * 0.016898;
      p[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + x * 0.5362) * 0.11; b6 = x * 0.115926;
      br = (br + 0.02 * x) / 1.02; b[i] = br * 3.5;
    }
    // crackle: sparse grains of different sizes (fire, gravel, debris)
    for (let i = 0; i < n;) {
      const len = 8 + Math.floor(Math.random() * 60), a = Math.pow(Math.random(), 2) * (Math.random() < 0.5 ? -1 : 1);
      for (let k = 0; k < len && i + k < n; k++) c[i + k] = a * (Math.random() * 2 - 1) * Math.exp(-k / (len * 0.3));
      i += len + Math.floor(Math.random() * sr * 0.012);
    }
    BUF = { white, pink, brown, crackle };
  }
  // a room made in code: decaying stereo noise, duller as it fades
  function impulse(o) {
    const sr = ctx.sampleRate, n = Math.floor(sr * o.len), buf = ctx.createBuffer(2, n, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr, k = Math.exp(-t * o.decay);
        const a = 1 - o.damp * Math.min(1, t / o.len) - 0.05;          // the low-pass closes over time
        lp += (Math.random() * 2 - 1 - lp) * Math.max(0.04, a);
        d[i] = lp * k * (t < 0.012 ? t / 0.012 : 1);
      }
    }
    return buf;
  }
  const irCache = {};
  function setSpace(name, force) {
    if (!SPACES[name]) name = "open";
    if (name === space && !force) return;
    space = name; wetBase = SPACES[name].wet;
    if (!ctx || !verb) return;
    const key = name + "@" + ctx.sampleRate;            // a convolver takes only buffers at its own rate
    verb.buffer = irCache[key] || (irCache[key] = impulse(SPACES[name]));
    if (force && send) { wetNow = wetBase; send.gain.value = wetNow; }   // no easing (the sound board)
  }
  // wetness for this spot (the level's acoustics(pos).wet), eased
  function setWet(w) {
    const target = w === undefined || w === null ? wetBase : w;
    wetNow += (target - wetNow) * 0.08;
    if (send) send.gain.setTargetAtTime(wetNow, ctx.currentTime, 0.1);
  }
  function listen(pos, right) { listener.pos.copy(pos); listener.right.copy(right); listener.set = true; }

  // ---------- placing a voice ----------
  const _d = new V3();
  function spatial(pos, size) {
    if (!pos || !listener.set) return { gain: 1, pan: 0, lp: 0, d: 0 };
    _d.subVectors(pos, listener.pos);
    const d = _d.length(), ref = 7 * Math.sqrt(Math.max(0.3, size || 1));
    const gain = 1 / (1 + (d / ref) * (d / ref) * 0.6);
    const pan = d > 0.01 ? clamp(_d.dot(listener.right) / d, -1, 1) * clamp(d / 5, 0, 1) * 0.75 : 0;
    const lp = d > 10 ? clamp(16000 * Math.exp(-(d - 10) / 30), 700, 16000) : 0;
    return { gain, pan, lp, d };
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // a voice: what the recipe connects into, already placed and counted
  function voice(dur, o, vol, must) {
    const sp = spatial(o.pos, o.size);
    const g = vol * sp.gain;
    if (g < 0.004 || muted) return null;
    if (voices >= MAX_VOICES && !(must || o.must)) return null;
    voices++;
    const t = ctx.currentTime + 0.005 + (o.delay || 0);
    const input = ctx.createGain(); input.gain.value = g;
    let node = input;
    if (sp.lp) { const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = sp.lp; node.connect(f); node = f; }
    if (sp.pan && ctx.createStereoPanner) { const pn = ctx.createStereoPanner(); pn.pan.value = sp.pan; node.connect(pn); node = pn; }
    node.connect(bus);
    setTimeout(() => { voices = Math.max(0, voices - 1); try { input.disconnect(); } catch (e) {} }, (dur + (o.delay || 0) + 0.3) * 1000);
    return { t, in: input, g };
  }

  // ---------- building blocks ----------
  function env(param, t, peak, attack, dur, curve) {
    param.setValueAtTime(0.0001, t);
    param.linearRampToValueAtTime(peak, t + attack);
    param.setTargetAtTime(0.0001, t + attack, Math.max(0.005, (dur - attack) / (curve || 4)));
  }
  function noise(v, t, kind, dur, gain, ftype, f0, f1, q, attack, rate) {
    const src = ctx.createBufferSource(); src.buffer = BUF[kind || "white"]; src.loop = true;
    if (rate) src.playbackRate.value = rate;
    const f = ctx.createBiquadFilter(); f.type = ftype || "bandpass"; f.Q.value = q === undefined ? 1 : q;
    f.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.9);
    const g = ctx.createGain(); env(g.gain, t, gain, attack || 0.002, dur);
    src.connect(f); f.connect(g); g.connect(v.in);
    src.start(t, Math.random() * 1.8); src.stop(t + dur + 0.2);
    return f;
  }
  function tone(v, t, type, f0, f1, dur, gain, attack) {
    const o = ctx.createOscillator(); o.type = type || "sine";
    o.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur * 0.8);
    const g = ctx.createGain(); env(g.gain, t, gain, attack || 0.003, dur);
    o.connect(g); g.connect(v.in);
    o.start(t); o.stop(t + dur + 0.2);
    return o;
  }
  // the low body of any impact: a sine whose pitch drops fast
  const thump = (v, t, f0, f1, dur, gain) => tone(v, t, "sine", f0, f1, dur, gain, 0.002);
  // a very short bright tick: the front edge of an impact
  const click = (v, t, f, gain, dur) => noise(v, t, "white", dur || 0.012, gain, "bandpass", f, f, 1.2, 0.0008);
  // metal: inharmonic partials, the higher ones die first
  function ring(v, t, f0, ratios, dur, gain) {
    ratios.forEach((r, i) => tone(v, t, "sine", f0 * r, f0 * r * 0.995, dur / (1 + i * 0.6), gain / (1 + i * 0.7), 0.001));
  }
  const crackle = (v, t, dur, gain, f, q) => noise(v, t, "crackle", dur, gain, "bandpass", f || 2500, f || 2500, q || 0.8, 0.004);
  // falling bits after a break: a few short knocks at random moments, quieter and closer together
  function debris(v, t, n, spread, f, gain) {
    for (let i = 0; i < n; i++) {
      const dt = spread * Math.pow(Math.random(), 0.7), ff = f * (0.6 + Math.random() * 0.9);
      click(v, t + dt, ff, gain * (1 - 0.6 * dt / spread) * (0.5 + Math.random() * 0.5), 0.01 + Math.random() * 0.03);
    }
  }

  // ---------- the recipes ----------
  // o: { pos, size (1 = hero), vol (0..1+), surface, speed, ... }
  const R = {};
  function sizeOf(o) { return Math.max(0.3, o.size || 1); }

  // a footstep: heel thump + the surface's own sound; bigger feet are lower, longer and louder
  R.step = (o) => {
    const s = sizeOf(o), p = 1 / Math.sqrt(s), L = Math.pow(s, 0.75), k = clamp(o.vol === undefined ? 1 : o.vol, 0, 2);
    const dur = 0.16 * Math.pow(s, 0.45);
    const v = voice(dur + (s > 1.8 ? 0.5 : 0.1), o, 0.5 * clamp(L, 0.3, 3.2) * k); if (!v) return;
    const t = v.t, surf = o.surface || "dirt";
    // soft ground swallows the heel: full on rock and wood, much less in mud and water
    const hard = { rock: 1, wood: 1, dirt: 0.8, grass: 0.6, ash: 0.5, mud: 0.4, water: 0.35 }[surf] || 0.8;
    thump(v, t, 120 * p, 55 * p, dur * 0.7, (s > 1.5 ? 0.55 : 0.32) * (s > 1.5 ? Math.max(0.7, hard) : hard));
    const sv = { in: ctx.createGain() }; sv.in.gain.value = 2.2; sv.in.connect(v.in);       // the ground's own layer, louder than the heel
    switch (surf) {
      case "grass":
        noise(sv, t, "white", dur * 1.1, 0.16, "bandpass", 3200 * Math.sqrt(p), 4200 * Math.sqrt(p), 0.7, 0.012);
        crackle(sv, t + 0.01, dur * 0.8, 0.12, 5200, 1);
        break;
      case "wood":
        tone(sv, t, "triangle", 210 * p, 190 * p, dur * 0.6, 0.18); tone(sv, t, "sine", 340 * p, 330 * p, dur * 0.45, 0.12);
        noise(sv, t, "white", dur * 0.5, 0.12, "bandpass", 720 * p, 700 * p, 6, 0.002);              // the hollow box under the planks
        click(sv, t, 1800, 0.2);
        break;
      case "rock":
        click(sv, t, 4200 * Math.sqrt(p), 0.6, 0.008);                                               // hard and short
        click(sv, t + 0.003, 2600 * Math.sqrt(p), 0.3, 0.01);
        crackle(sv, t + 0.01, dur * 0.35, 0.2, 5000, 1.2);
        break;
      case "mud": {
        noise(sv, t, "pink", dur, 0.25, "lowpass", 700 * p, 400 * p, 0.7, 0.01);
        noise(sv, t + 0.03, "white", dur * 0.9, 0.16, "bandpass", 380 * p, 1000 * p, 7, 0.02);           // the squelch
        noise(sv, t + dur * 0.9, "white", dur * 0.5, 0.08, "bandpass", 650 * p, 1100 * p, 9, 0.01);        // lifting out
        break;
      }
      case "ash":
        noise(sv, t, "pink", dur * 1.5, 0.25, "bandpass", 1100 * Math.sqrt(p), 800 * Math.sqrt(p), 0.9, 0.03);   // soft powder, slow
        crackle(sv, t + 0.02, dur * 1.4, 0.8, 1900, 0.9);
        break;
      case "water":
        noise(sv, t, "white", dur * 1.4, 0.3, "bandpass", 450 * p, 1300 * p, 2.2, 0.01);                // the slosh
        tone(sv, t + 0.05, "sine", 650 * p, 1500 * p, 0.06, 0.18, 0.004);                             // a bubble
        tone(sv, t + 0.11, "sine", 900 * p, 1900 * p, 0.05, 0.1, 0.004);
        break;
      default:            // dirt
        noise(sv, t, "pink", dur * 0.8, 0.3, "bandpass", 1500 * Math.sqrt(p), 1000 * Math.sqrt(p), 1, 0.005);
        crackle(sv, t + 0.005, dur * 0.7, 0.45, 2400, 1);
    }
    if (s >= 1.8) {       // a heavy body: the ground answers
      thump(v, t, 58, 32, 0.45 * Math.sqrt(s), 0.6);
      noise(v, t, "brown", 0.5 * Math.sqrt(s), 0.35, "lowpass", 260, 120, 0.7, 0.01);
      debris(v, t + 0.05, Math.round(2 * s), 0.35, 2200, 0.05);
    }
  };

  // jump: an air whoosh off the ground, a scuff of the surface, and a small rising lift
  R.jump = (o) => {
    const v = voice(0.35, o, 0.42 * (o.vol || 1)); if (!v) return;
    const t = v.t, hi = o.second ? 1.5 : 1;
    noise(v, t, "pink", 0.24, 0.3, "bandpass", 500 * hi, 2300 * hi, 1.3, 0.035);
    tone(v, t, "triangle", 300 * hi, 620 * hi, 0.14, 0.06, 0.01);
    if (o.second) { tone(v, t + 0.04, "sine", 1760, 2350, 0.18, 0.04); tone(v, t + 0.08, "sine", 2640, 2640, 0.2, 0.03); }
    else if (o.surface) R.step(Object.assign({}, o, { vol: 0.5 }));
  };
  // landing: harder and lower the faster the fall (o.speed, units/s straight down)
  R.land = (o) => {
    const k = clamp(((o.speed || 6) - 3) / 15, 0, 1), s = sizeOf(o);
    R.step(Object.assign({}, o, { vol: 0.7 + 0.9 * k }));
    R.step(Object.assign({}, o, { vol: 0.4 + 0.6 * k, delay: 0.022 }));
    const v = voice(0.6, o, (0.15 + 0.55 * k) * Math.pow(s, 0.6)); if (!v) return;
    const t = v.t;
    thump(v, t, 95 - 30 * k, 38, 0.18 + 0.25 * k, 0.6);
    noise(v, t, "pink", 0.12, 0.12, "bandpass", 1100, 700, 0.8, 0.01);            // clothes and body
    if (k > 0.45) { noise(v, t, "brown", 0.4, 0.4 * k, "lowpass", 300, 120, 0.7, 0.005); debris(v, t + 0.03, 5, 0.3, 2400, 0.06 * k); }
  };
  // the hero is hit: a body impact, a short "oof" voice and a falling two-note cue (a heart lost)
  R.hurt = (o) => {
    const v = voice(0.7, o, 0.55 * (o.vol || 1), true); if (!v) return;
    const t = v.t, heavy = clamp(o.power || 0, 0, 1);
    click(v, t, 2200, 0.35, 0.018);
    thump(v, t, 180, 60, 0.16 + 0.15 * heavy, 0.7);
    noise(v, t, "pink", 0.1, 0.25, "lowpass", 2400, 600, 0.7, 0.002);
    if (heavy) { thump(v, t, 70, 30, 0.45, 0.6 * heavy); crackle(v, t, 0.3, 0.2 * heavy, 1800, 0.8); }
    // the voice: a buzzy source through two mouth formants, pitch falling (an "oof")
    const src = ctx.createOscillator(); src.type = "sawtooth";
    src.frequency.setValueAtTime(330, t + 0.02); src.frequency.exponentialRampToValueAtTime(190, t + 0.24);
    const vib = ctx.createOscillator(), vg = ctx.createGain(); vib.frequency.value = 26; vg.gain.value = 9; vib.connect(vg); vg.connect(src.frequency);
    const g = ctx.createGain(); env(g.gain, t + 0.02, 0.22, 0.02, 0.24);
    [[650, 5, 1], [1100, 7, 0.6], [2500, 8, 0.25]].forEach(([f, q, a]) => {
      const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = f; bp.Q.value = q;
      const ga = ctx.createGain(); ga.gain.value = a; src.connect(bp); bp.connect(ga); ga.connect(g);
    });
    g.connect(v.in); src.start(t + 0.02); vib.start(t + 0.02); src.stop(t + 0.35); vib.stop(t + 0.35);
    tone(v, t + 0.12, "triangle", 660, 660, 0.14, 0.07); tone(v, t + 0.24, "triangle", 440, 430, 0.26, 0.07);
  };
  // something hard met something: o.vol from the speed, o.surface for its colour
  R.bump = (o) => {
    const s = sizeOf(o), p = 1 / Math.sqrt(s);
    const v = voice(0.3, o, 0.35 * clamp(o.vol || 1, 0, 1.5) * Math.pow(s, 0.6)); if (!v) return;
    const t = v.t;
    thump(v, t, 140 * p, 70 * p, 0.14, 0.55); click(v, t, 1800, 0.2, 0.015);
    noise(v, t, "pink", 0.08, 0.15, "bandpass", 900, 600, 1, 0.003);
  };
  R.thud = (o) => {           // the old plain noise burst (Audio.noise), kept for the levels that still ask for it
    const dur = o.dur || 0.15, v = voice(dur, o, 0.45 * (o.vol || 1)); if (!v) return;
    noise(v, v.t, "white", dur, 0.35, "lowpass", 900, 500, 0.7, 0.002); thump(v, v.t, 110, 60, dur, 0.3);
  };
  R.punch = (o) => {           // the swing: a short swish
    const v = voice(0.2, o, 0.55 * (o.vol || 1)); if (!v) return;
    noise(v, v.t, "pink", 0.12, 0.9, "bandpass", 1300, 4200, 1.2, 0.02);
  };
  R.powerPunch = (o) => {      // let go of a charged fist: a deep whoosh with a crackle of fire
    const v = voice(0.5, o, 0.55); if (!v) return;
    const t = v.t;
    noise(v, t, "pink", 0.32, 0.4, "bandpass", 300, 2600, 1.2, 0.03);
    crackle(v, t + 0.02, 0.3, 0.25, 2200, 0.7);
    thump(v, t, 110, 45, 0.25, 0.45);
  };
  R.hit = (o) => {             // a punch lands on a creature or a bad guy
    const s = sizeOf(o), p = 1 / Math.sqrt(s);
    const v = voice(0.5, o, 0.5 * (o.vol || 1)); if (!v) return;
    const t = v.t;
    click(v, t, 2600, 0.4, 0.02);
    thump(v, t, 200 * p, 70 * p, 0.2, 0.7);
    noise(v, t, "pink", 0.14, 0.3, "lowpass", 3000, 500, 0.7, 0.002);
    tone(v, t + 0.01, "triangle", 880, 990, 0.12, 0.05);                         // a bright "got it"
  };
  // rock: a sharp crack, a crunch and the pieces falling
  R.rockBreak = (o) => {
    const s = sizeOf(o), p = 1 / Math.sqrt(s);
    const v = voice(0.9, o, 0.55 * Math.pow(s, 0.5) * (o.vol || 1)); if (!v) return;
    const t = v.t;
    click(v, t, 3200, 0.5, 0.01);
    noise(v, t + 0.005, "white", 0.2, 0.35, "bandpass", 1600 * p, 900 * p, 1.4, 0.003);
    thump(v, t, 110 * p, 45 * p, 0.3, 0.55);
    crackle(v, t + 0.02, 0.35, 0.3, 2800, 0.8);
    debris(v, t + 0.08, 10, 0.55, 2600 * Math.sqrt(p), 0.12);
  };
  // a quick punch on cracked rock: it bounces with a stony clink
  R.rockClink = (o) => {
    const v = voice(0.4, o, 0.4); if (!v) return;
    click(v, v.t, 3000, 0.35, 0.01); ring(v, v.t, 1250, [1, 2.7, 4.1], 0.22, 0.12); thump(v, v.t, 150, 90, 0.1, 0.35);
  };
  // metal: o.f the size of the part (lower = bigger)
  R.clang = (o) => {
    const f = o.f || 520, v = voice(1.4, o, 0.4 * (o.vol || 1)); if (!v) return;
    click(v, v.t, 3500, 0.35, 0.008); ring(v, v.t, f, [1, 2.32, 3.86, 5.21, 6.9], 1.2, 0.22); thump(v, v.t, 160, 90, 0.12, 0.3);
  };
  // wood: a crate or a plank breaking, hollow knocks and splinters
  R.woodBreak = (o) => {
    const v = voice(0.8, o, 0.55 * (o.vol || 1)); if (!v) return;
    const t = v.t;
    click(v, t, 2600, 0.45, 0.012);
    tone(v, t, "triangle", 260, 200, 0.18, 0.25); tone(v, t + 0.015, "triangle", 410, 360, 0.14, 0.16);
    noise(v, t, "pink", 0.25, 0.3, "bandpass", 1200, 700, 1.2, 0.003);
    debris(v, t + 0.06, 9, 0.5, 1700, 0.12);
  };
  // something big sweeping through the air (a windmill blade, a tail)
  R.swoosh = (o) => {
    const s = sizeOf(o), dur = 0.35 * Math.sqrt(s);
    const v = voice(dur, o, 0.35 * (o.vol || 1)); if (!v) return;
    const f = noise(v, v.t, "pink", dur, 0.4, "bandpass", 180, 180, 1.4, dur * 0.45);
    f.frequency.setValueAtTime(180, v.t); f.frequency.linearRampToValueAtTime(620 / Math.sqrt(s / 2), v.t + dur * 0.45); f.frequency.linearRampToValueAtTime(200, v.t + dur);
  };
  // a lever: a ratchet of clicks, then the clunk at the end of its travel
  R.lever = (o) => {
    const v = voice(0.8, o, 0.5 * (o.vol || 1)); if (!v) return;
    const t = v.t, wood = o.surface === "wood";
    for (let i = 0; i < 4; i++) click(v, t + i * 0.035, wood ? 1600 : 2600 + i * 200, 0.18, 0.01);
    thump(v, t + 0.16, wood ? 150 : 130, 80, 0.16, 0.6);
    if (wood) { tone(v, t + 0.16, "triangle", 230, 210, 0.16, 0.2); noise(v, t + 0.16, "pink", 0.1, 0.12, "bandpass", 700, 500, 1.5, 0.003); }
    else ring(v, t + 0.16, 380, [1, 2.6, 4.3], 0.6, 0.18);
  };
  // the brake on the windmill shaft: a wooden clunk and a long squeal while the blades slow
  R.brake = (o) => {
    R.lever(Object.assign({}, o, { surface: "wood" }));
    const v = voice(1.8, o, 0.22); if (!v) return;
    const t = v.t + 0.15;
    const sq = tone(v, t, "sawtooth", 930, 610, 1.5, 0.08, 0.1);
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 7; lg.gain.value = 18; lfo.connect(lg); lg.connect(sq.frequency); lfo.start(t); lfo.stop(t + 1.7);
    noise(v, t, "white", 1.4, 0.06, "bandpass", 3000, 2000, 6, 0.08);
  };
  R.creak = (o) => {           // wood under strain (the mill, a bridge)
    const v = voice(0.9, o, 0.4 * (o.vol || 1)); if (!v) return;
    const t = v.t, src = ctx.createOscillator(); src.type = "sawtooth";
    const f0 = 38 + Math.random() * 20;
    src.frequency.setValueAtTime(f0, t); src.frequency.linearRampToValueAtTime(f0 * 2.1, t + 0.35); src.frequency.linearRampToValueAtTime(f0 * 1.2, t + 0.7);
    const g = ctx.createGain(); env(g.gain, t, 0.9, 0.12, 0.75, 2);
    [[520, 6, 1], [1250, 8, 0.6]].forEach(([fr, q, a]) => { const b = biq("bandpass", fr, q), ga = ctx.createGain(); ga.gain.value = a; src.connect(b); b.connect(ga); ga.connect(g); });
    g.connect(v.in); src.start(t); src.stop(t + 0.9);
  };
  // the coin: a small bell with a bright second strike and a sparkle (original, not a known jingle)
  R.coin = (o) => {
    const v = voice(0.8, o, 0.4); if (!v) return;
    const t = v.t;
    ring(v, t, 1568, [1, 2.76, 5.4], 0.5, 0.16);
    ring(v, t + 0.065, 2349, [1, 2.76], 0.55, 0.14);
    noise(v, t + 0.06, "white", 0.25, 0.05, "highpass", 7000, 9000, 0.7, 0.01);
  };
  R.spring = (o) => {
    const v = voice(0.7, o, 0.45); if (!v) return;
    const t = v.t, o1 = tone(v, t, "sine", 190, 820, 0.42, 0.2, 0.005);
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 13; lg.gain.value = 40; lfo.connect(lg); lg.connect(o1.frequency); lfo.start(t); lfo.stop(t + 0.6);
    ring(v, t, 450, [1, 2.69], 0.5, 0.08); thump(v, t, 130, 70, 0.1, 0.3);
  };
  R.launch = (o) => {
    const v = voice(1.6, o, 0.45); if (!v) return;
    const t = v.t;
    noise(v, t, "pink", 1.3, 0.35, "bandpass", 180, 2400, 1, 0.15);
    noise(v, t, "brown", 1.0, 0.4, "lowpass", 200, 600, 0.8, 0.05);
    tone(v, t, "sawtooth", 110, 520, 1.1, 0.04, 0.2);
  };
  R.click = (o) => {
    const v = voice(0.1, o || {}, 0.3, true); if (!v) return;
    tone(v, v.t, "sine", 1900, 1700, 0.03, 0.18, 0.001); tone(v, v.t, "triangle", 950, 900, 0.06, 0.1, 0.001);
  };
  // a door, a gate, a success: a rising chord of bells
  R.gate = (o) => {
    const v = voice(1.6, o || {}, 0.4, true); if (!v) return;
    [523, 659, 784, 1047].forEach((f, i) => ring(v, v.t + i * 0.07, f, [1, 2.76], 0.9, 0.1));
    noise(v, v.t, "white", 1.0, 0.03, "highpass", 6000, 9000, 0.7, 0.3);
  };
  R.chime = (o) => {           // the old victory notes, as bells
    const v = voice(1.6, o || {}, 0.45, true); if (!v) return;
    [523, 659, 784, 1047, 1319].forEach((f, i) => ring(v, v.t + i * 0.13, f, [1, 2.0, 3.0], 0.9, 0.12));
  };
  // a big creature's roar: a rough voice through a throat (formants), rising then falling
  R.roar = (o) => {
    const s = sizeOf(o), p = 1 / Math.sqrt(s / 3.5), dur = 1.25 * Math.sqrt(s / 3.5);
    const v = voice(dur + 0.4, o, 0.6 * (o.vol || 1)); if (!v) return;
    const t = v.t;
    const src = ctx.createOscillator(); src.type = "sawtooth";
    src.frequency.setValueAtTime(70 * p, t); src.frequency.linearRampToValueAtTime(118 * p, t + dur * 0.3); src.frequency.exponentialRampToValueAtTime(62 * p, t + dur);
    const jit = ctx.createBufferSource(); jit.buffer = BUF.brown; jit.loop = true; const jg = ctx.createGain(); jg.gain.value = 18 * p; jit.connect(jg); jg.connect(src.frequency);
    const g = ctx.createGain(); env(g.gain, t, 0.5, 0.12, dur, 3);
    const am = ctx.createGain(); am.gain.value = 0.7; const lfo = ctx.createOscillator(); lfo.frequency.value = 31; const lg = ctx.createGain(); lg.gain.value = 0.3; lfo.connect(lg); lg.connect(am.gain);
    [[380 * p, 3, 1], [850 * p, 4, 0.7], [1900, 5, 0.25]].forEach(([f, q, a]) => {
      const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = f; bp.Q.value = q;
      const ga = ctx.createGain(); ga.gain.value = a; src.connect(bp); bp.connect(ga); ga.connect(am);
    });
    am.connect(g); g.connect(v.in);
    src.start(t); jit.start(t); lfo.start(t); src.stop(t + dur + 0.2); jit.stop(t + dur + 0.2); lfo.stop(t + dur + 0.2);
    noise(v, t, "pink", dur, 0.3, "bandpass", 700, 400, 0.8, 0.1);              // the breath
    thump(v, t, 60, 40, dur * 0.8, 0.25);
  };
  // a big beast snorts and paws the ground before it charges
  R.snort = (o) => {
    const s = sizeOf(o), p = 1 / Math.sqrt(s / 3.5);
    const v = voice(1.2, o, 0.5 * (o.vol || 1)); if (!v) return;
    const t = v.t;
    for (let i = 0; i < 2; i++) {
      noise(v, t + i * 0.32, "pink", 0.22, 0.5, "bandpass", 900 * p, 400 * p, 2.5, 0.01);       // air out through the nose
      tone(v, t + i * 0.32, "sawtooth", 80 * p, 60 * p, 0.2, 0.06, 0.01);
    }
    for (let i = 0; i < 3; i++) { click(v, t + 0.15 + i * 0.25, 1500, 0.15, 0.03); noise(v, t + 0.15 + i * 0.25, "pink", 0.12, 0.15, "bandpass", 1600, 900, 1, 0.005); }   // pawing
  };
  // a deep breath in before the fire: a hiss that rises
  R.inhale = (o) => {
    const v = voice(1.1, o, 0.45 * (o.vol || 1)); if (!v) return;
    const f = noise(v, v.t, "pink", 1.0, 0.45, "bandpass", 300, 1500, 1.5, 0.8);
    tone(v, v.t, "sawtooth", 55, 75, 1.0, 0.05, 0.8);
    crackle(v, v.t + 0.5, 0.5, 0.15, 3000, 1);
  };
  // a burst of flame: a whoomph that opens and closes, with crackle
  R.fire = (o) => {
    const s = sizeOf(o);
    const v = voice(0.9, o, 0.5 * Math.pow(s, 0.3) * (o.vol || 1)); if (!v) return;
    const t = v.t;
    const f = noise(v, t, "pink", 0.6, 0.55, "lowpass", 300, 300, 0.9, 0.04);
    f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(2600, t + 0.12); f.frequency.exponentialRampToValueAtTime(700, t + 0.55);
    crackle(v, t + 0.03, 0.7, 0.35, 2400, 0.7);
    thump(v, t, 75, 40, 0.3, 0.35);
  };
  // an explosion or a heavy crash
  R.boom = (o) => {
    const s = sizeOf(o);
    const v = voice(1.6, o, 0.65 * Math.pow(s / 2, 0.3) * (o.vol || 1), o.must); if (!v) return;
    const t = v.t;
    thump(v, t, 64, 28, 0.9, 0.8);
    const f = noise(v, t, "brown", 1.2, 0.8, "lowpass", 1400, 160, 0.7, 0.004);
    noise(v, t, "white", 0.15, 0.25, "bandpass", 2200, 900, 0.9, 0.002);
    crackle(v, t + 0.04, 0.6, 0.3, 1900, 0.8);
    debris(v, t + 0.25, 9, 0.9, 2200, 0.08);
  };
  // the young villain's or a beast's hit landing on a big boss
  R.bossHit = (o) => {
    const v = voice(0.8, o || {}, 0.55, true); if (!v) return;
    const t = v.t;
    click(v, t, 2800, 0.45, 0.015); thump(v, t, 180, 55, 0.35, 0.8);
    noise(v, t, "pink", 0.25, 0.35, "lowpass", 3500, 400, 0.7, 0.002);
    ring(v, t + 0.02, 660, [1, 1.5, 2.0], 0.4, 0.1);
  };
  // a falling fireball: a whistle that drops, then the hit (R.fire + R.boom small)
  R.whistle = (o) => {
    const dur = o.dur || 1;
    const v = voice(dur + 0.1, o, 0.22 * (o.vol || 1)); if (!v) return;
    const t = v.t;
    tone(v, t, "sine", 1500, 420, dur, 0.18, dur * 0.6);
    noise(v, t, "pink", dur, 0.25, "bandpass", 2400, 700, 3, dur * 0.7);
  };
  // a jet of lava out of a crack: hiss and gurgle
  R.geyser = (o) => {
    const v = voice(0.9, o, 0.5 * (o.vol || 1)); if (!v) return;
    const t = v.t;
    noise(v, t, "white", 0.7, 0.35, "highpass", 2400, 1400, 0.7, 0.03);
    const f = noise(v, t, "brown", 0.6, 0.6, "lowpass", 500, 260, 4, 0.02);
    crackle(v, t + 0.05, 0.5, 0.2, 1400, 1);
    thump(v, t, 90, 45, 0.25, 0.35);
  };
  // a crack running through the ground
  R.crack = (o) => {
    const v = voice(0.8, o, 0.5 * (o.vol || 1)); if (!v) return;
    const t = v.t;
    for (let i = 0; i < 5; i++) click(v, t + i * 0.04 + Math.random() * 0.02, 1500 + Math.random() * 1500, 0.3 - i * 0.04, 0.02);
    noise(v, t, "brown", 0.6, 0.5, "lowpass", 380, 120, 0.8, 0.01);
    crackle(v, t, 0.5, 0.25, 1800, 0.9);
  };
  // little creature noises
  R.chirp = (o) => {           // a monkey's squeak, a beetle's click: o.f its pitch
    const f = o.f || 1000, v = voice(0.4, o, 0.25 * (o.vol || 1)); if (!v) return;
    tone(v, v.t, "triangle", f, f * 1.45, 0.08, 0.2, 0.005);
    tone(v, v.t + 0.09, "triangle", f * 1.1, f * 1.6, 0.09, 0.16, 0.005);
  };
  R.alert = (o) => {           // a creature saw the hero
    const f = o.f || 300, v = voice(0.5, o, 0.35 * (o.vol || 1)); if (!v) return;
    const t = v.t, s = tone(v, t, "sawtooth", f, f * 0.8, 0.3, 0.12, 0.01);
    const lp = ctx.createBiquadFilter();
    noise(v, t, "pink", 0.25, 0.15, "bandpass", f * 3, f * 2, 3, 0.01);
    click(v, t, 2400, 0.12);
  };
  R.windup = (o) => {          // a fist or a blow gathering strength: a rising hum
    const v = voice(0.8, o, 0.35 * (o.vol || 1)); if (!v) return;
    tone(v, v.t, "sawtooth", 110, 260, 0.6, 0.08, 0.3); tone(v, v.t, "triangle", 220, 520, 0.6, 0.06, 0.3);
    noise(v, v.t, "pink", 0.6, 0.12, "bandpass", 400, 1600, 2, 0.4);
  };
  R.spit = (o) => {            // a blob of ink leaves a mouth
    const v = voice(0.4, o, 0.4 * (o.vol || 1)); if (!v) return;
    tone(v, v.t, "sine", 260, 110, 0.18, 0.3, 0.004);
    noise(v, v.t, "white", 0.15, 0.2, "bandpass", 700, 2000, 4, 0.005);
  };
  R.chomp = (o) => {           // jaws snapping shut
    const v = voice(0.3, o, 0.45 * (o.vol || 1)); if (!v) return;
    click(v, v.t, 1800, 0.4, 0.015); thump(v, v.t, 170, 90, 0.1, 0.5);
    noise(v, v.t + 0.01, "pink", 0.08, 0.2, "bandpass", 900, 600, 1.4, 0.002);
  };
  R.tongue = (o) => {          // the dinosaur's tongue: a wet flick
    const v = voice(0.3, o, 0.35); if (!v) return;
    noise(v, v.t, "white", 0.12, 0.3, "bandpass", 900, 3200, 5, 0.005); tone(v, v.t, "sine", 500, 1100, 0.1, 0.12, 0.005);
  };
  R.flutter = (o) => {         // the dinosaur hovering: quick beats
    const v = voice(0.6, o, 0.5); if (!v) return;
    for (let i = 0; i < 8; i++) noise(v, v.t + i * 0.06, "pink", 0.05, 0.25 * (1 - i / 10), "bandpass", 700 + i * 60, 900 + i * 60, 1.4, 0.004);
    tone(v, v.t, "triangle", 420, 640, 0.4, 0.05, 0.05);
  };
  R.dash = (o) => {
    const v = voice(0.6, o, 0.5); if (!v) return;
    const t = v.t;
    noise(v, t, "pink", 0.45, 0.45, "bandpass", 250, 3200, 1.1, 0.02);
    crackle(v, t, 0.4, 0.3, 2600, 0.7);
    thump(v, t, 90, 50, 0.18, 0.4);
  };
  R.splash = (o) => {          // into lava, paint or water
    const s = sizeOf(o), lava = o.surface === "lava";
    const v = voice(1.0, o, 0.55 * Math.pow(s, 0.5)); if (!v) return;
    const t = v.t;
    thump(v, t, 120, 50, 0.25, 0.5);
    noise(v, t, "white", 0.5, 0.4, "bandpass", 600, 2500, 1.2, 0.01);
    noise(v, t + 0.08, "white", 0.4, 0.2, "bandpass", 1800, 900, 3, 0.02);
    if (lava) { noise(v, t, "white", 0.9, 0.25, "highpass", 3000, 1800, 0.7, 0.05); crackle(v, t, 0.8, 0.25, 2000, 0.8); }
  };

  // ---------- one-shots ----------
  // play(name, o): o.pos (world position) places it; o.size, o.vol, o.surface shape it.
  // o.gap: the same name (or o.key) waits this many seconds of game time before sounding again.
  function play(name, o) {
    o = o || {};
    const key = o.key || name;
    if (o.gap && lastAt[key] !== undefined && clock - lastAt[key] < o.gap) return false;
    lastAt[key] = clock;
    const sp = spatial(o.pos, o.size);
    log.push({ n: ++seq, name, t: +clock.toFixed(3), size: o.size || 1, vol: o.vol === undefined ? 1 : o.vol, surface: o.surface || null, gain: +sp.gain.toFixed(3), d: +sp.d.toFixed(1), speed: o.speed === undefined ? null : +o.speed.toFixed(2), power: o.power || 0 });
    if (log.length > 400) log.splice(0, 100);
    if (!ctx || !R[name]) return true;
    try { R[name](o); } catch (e) { /* an old browser without a node type: stay silent */ }
    return true;
  }

  // ---------- held loops ----------
  // hold(key, kind, o) every frame while it sounds; o.level 0..1 is how strong (speed, fire), o.pos places it
  const loops = new Map();
  const LOOPS = {
    // a stone rolling on rock: a low rumble with bumps, faster with speed
    roll(L) {
      const src = srcLoop("brown"), lp = biq("lowpass", 340, 0.9), am = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
      lfo.type = "triangle"; lfo.frequency.value = 6; lg.gain.value = 0.45; am.gain.value = 0.6;
      src.connect(lp); lp.connect(am); lfo.connect(lg); lg.connect(am.gain); am.connect(L.g);
      const grit = srcLoop("crackle", 0.5), bp = biq("bandpass", 2200, 0.9), gg = ctx.createGain(); gg.gain.value = 0.35;
      grit.connect(bp); bp.connect(gg); gg.connect(L.g);
      lfo.start();
      L.nodes = [src, lfo, grit];
      L.set = (o) => { const r = o.level === undefined ? 1 : o.level; lfo.frequency.setTargetAtTime(3 + 6 * r, ctx.currentTime, 0.1); lp.frequency.setTargetAtTime(200 + 260 * r * Math.pow(o.size || 1, -0.5), ctx.currentTime, 0.1); };
      L.vol = 0.9;
    },
    // a cart on rails: rumble, a faint metal squeal, and the click of each rail joint (in tick)
    cart(L) {
      const src = srcLoop("brown"), lp = biq("lowpass", 240, 0.8); src.connect(lp); lp.connect(L.g);
      const sq = ctx.createOscillator(), sg = ctx.createGain(), sb = biq("bandpass", 2100, 12); sq.type = "sawtooth"; sq.frequency.value = 2100; sg.gain.value = 0.0;
      const wob = ctx.createOscillator(), wg = ctx.createGain(); wob.frequency.value = 0.7; wg.gain.value = 60; wob.connect(wg); wg.connect(sq.frequency);
      sq.connect(sb); sb.connect(sg); sg.connect(L.g); sq.start(); wob.start();
      L.nodes = [src, sq, wob];
      L.set = (o) => { const r = o.level || 0; lp.frequency.setTargetAtTime(150 + 260 * r, ctx.currentTime, 0.1); sg.gain.setTargetAtTime(0.05 * r * (0.5 + 0.5 * Math.sin(clock * 1.3)), ctx.currentTime, 0.2); };
      L.vol = 1.1;
    },
    // a jet of fire: a roaring hiss that flickers
    breath(L) {
      const src = srcLoop("pink"), bp = biq("bandpass", 900, 0.6), am = ctx.createGain(), lfo = ctx.createBufferSource();
      lfo.buffer = BUF.brown; lfo.loop = true; lfo.playbackRate.value = 0.05; const lg = ctx.createGain(); lg.gain.value = 1.2; am.gain.value = 0.7;
      src.connect(bp); bp.connect(am); lfo.connect(lg); lg.connect(am.gain); am.connect(L.g);
      const low = srcLoop("brown"), lp = biq("lowpass", 160, 1); low.connect(lp); lp.connect(L.g);
      const cr = srcLoop("crackle"), cb = biq("bandpass", 2600, 0.8), cg = ctx.createGain(); cg.gain.value = 0.6; cr.connect(cb); cb.connect(cg); cg.connect(L.g);
      lfo.start();
      L.nodes = [src, lfo, low, cr];
      L.set = (o) => { bp.frequency.setTargetAtTime(600 + 900 * (o.level === undefined ? 1 : o.level), ctx.currentTime, 0.08); };
      L.vol = 0.8;
    },
    // a fist charging: two humming voices rising with the charge, a shimmer when it is full
    charge(L) {
      const a = ctx.createOscillator(), b = ctx.createOscillator(), lp = biq("lowpass", 600, 2), trem = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
      a.type = "sawtooth"; b.type = "triangle"; a.frequency.value = 110; b.frequency.value = 220.8; lfo.frequency.value = 9; lg.gain.value = 0; trem.gain.value = 0.8;
      a.connect(lp); b.connect(lp); lp.connect(trem); lfo.connect(lg); lg.connect(trem.gain); trem.connect(L.g);
      a.start(); b.start(); lfo.start();
      L.nodes = [a, b, lfo];
      L.set = (o) => {
        const k = clamp(o.level || 0, 0, 1), now = ctx.currentTime;
        a.frequency.setTargetAtTime(90 + 90 * k, now, 0.05); b.frequency.setTargetAtTime(181 + 180 * k, now, 0.05);
        lp.frequency.setTargetAtTime(400 + 2200 * k, now, 0.05); lg.gain.setTargetAtTime(k >= 1 ? 0.35 : 0, now, 0.05); lfo.frequency.setTargetAtTime(k >= 1 ? 14 : 6, now, 0.1);
      };
      L.vol = 0.16;
    },
    // wind: a broad hiss that swells in gusts, with a faint whistle on top (o.level: how strong)
    wind(L) {
      const src = srcLoop("pink"), bp = biq("bandpass", 450, 0.6), am = ctx.createGain(), gust = ctx.createBufferSource(), gg = ctx.createGain();
      gust.buffer = BUF.brown; gust.loop = true; gust.playbackRate.value = 0.015; gg.gain.value = 0.9; am.gain.value = 0.6;
      src.connect(bp); bp.connect(am); gust.connect(gg); gg.connect(am.gain); am.connect(L.g);
      const wh = srcLoop("white"), wb = biq("bandpass", 1700, 14), wg = ctx.createGain(); wg.gain.value = 0.25; wh.connect(wb); wb.connect(wg); wg.connect(am);
      gust.start();
      L.nodes = [src, gust, wh];
      L.set = (o) => { const r = clamp(o.level === undefined ? 0.5 : o.level, 0, 1.5), now = ctx.currentTime; bp.frequency.setTargetAtTime(320 + 380 * r, now, 0.5); wb.frequency.setTargetAtTime(1300 + 900 * r, now, 0.5); };
      L.vol = 0.9;
    },
    // a low steady rumble (lava, a running shockwave)
    rumble(L) {
      const src = srcLoop("brown"), lp = biq("lowpass", 180, 0.8); src.connect(lp); lp.connect(L.g);
      const bub = srcLoop("crackle", 0.3), bb = biq("bandpass", 500, 2), bg = ctx.createGain(); bg.gain.value = 0.6; bub.connect(bb); bb.connect(bg); bg.connect(L.g);
      L.nodes = [src, bub];
      L.set = (o) => { lp.frequency.setTargetAtTime(120 + 200 * (o.level === undefined ? 0.5 : o.level), ctx.currentTime, 0.1); };
      L.vol = 0.9;
    }
  };
  function srcLoop(kind, rate) { const s = ctx.createBufferSource(); s.buffer = BUF[kind]; s.loop = true; if (rate) s.playbackRate.value = rate; s.start(ctx.currentTime, Math.random() * 1.8); return s; }
  function biq(type, f, q) { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }

  function hold(key, kind, o) {
    o = o || {};
    let L = loops.get(key);
    if (!L) { L = { key, kind, seen: false, quiet: 0, level: 0, g: null, pan: null, lp: null, dist: 0 }; loops.set(key, L); }
    L.seen = true; L.o = o;
    if (kind === "cart") L.clickEvery = 1.4;               // world units between rail joints
    const sp = spatial(o.pos, o.size);
    L.level = (o.vol === undefined ? 1 : o.vol) * sp.gain;
    L.d = sp.d;
    if (!ctx || !LOOPS[kind] || muted) return;
    if (!L.g && L.level > 0.003) {
      L.g = ctx.createGain(); L.g.gain.value = 0.0001;
      L.lp = biq("lowpass", 16000, 0.7);
      L.pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      L.g.connect(L.lp); if (L.pan) { L.lp.connect(L.pan); L.pan.connect(bus); } else L.lp.connect(bus);
      try { LOOPS[kind](L); } catch (e) { L.nodes = []; }
    }
    if (!L.g) return;
    const now = ctx.currentTime;
    L.g.gain.setTargetAtTime(Math.max(0.0001, L.level * L.vol), now, 0.06);
    L.lp.frequency.setTargetAtTime(sp.lp || 16000, now, 0.1);
    if (L.pan) L.pan.pan.setTargetAtTime(sp.pan, now, 0.05);
    if (L.set) L.set(o);
  }
  function stopLoop(L) {
    if (L.g) {
      const now = ctx.currentTime;
      L.g.gain.setTargetAtTime(0.0001, now, 0.08);
      const nodes = L.nodes || [], g = L.g;
      setTimeout(() => { nodes.forEach(n => { try { n.stop(); } catch (e) {} }); try { g.disconnect(); } catch (e) {} }, 600);
    }
    loops.delete(L.key);
  }

  // ---------- once per frame (game time) ----------
  // dt of the game frame; loops not held since the last tick fade out
  function tick(dt) {
    clock += dt;
    for (const L of Array.from(loops.values())) {
      if (!L.seen) { L.level = 0; L.quiet += dt; if (L.quiet > 0.12) { stopLoop(L); continue; } if (L.g) L.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.06); }
      else {
        L.quiet = 0;
        // a cart: the click of each rail joint, two wheels apart
        if (L.clickEvery && L.o && L.o.speed > 0.5) {
          L.travel = (L.travel || 0) + L.o.speed * dt;
          if (L.travel > L.clickEvery) { L.travel -= L.clickEvery; railClick(L.o); }
        }
        if (L.kind === "roll" && L.o && Math.random() < dt * 5) play("pebble", { pos: L.o.pos, vol: 0.4 * (L.o.vol || 1), key: "pebble-" + L.key, gap: 0.08 });
      }
      L.seen = false;
    }
  }
  function railClick(o) {
    play("rail", { pos: o.pos, vol: o.vol, key: "rail" });
    play("rail", { pos: o.pos, vol: (o.vol || 1) * 0.8, delay: 0.09, key: "rail2" });
  }
  // the world around: a drop in the mine, a frog in the swamp, a bubble of lava bursting
  R.drip = (o) => {
    const v = voice(0.4, o, 0.3 * (o.vol || 1)); if (!v) return;
    const f = 1400 + Math.random() * 900;
    tone(v, v.t, "sine", f, f * 0.55, 0.06, 0.4, 0.001); tone(v, v.t + 0.05, "sine", f * 1.4, f * 1.1, 0.04, 0.12, 0.001);
  };
  R.croak = (o) => {
    const v = voice(0.6, o, 0.3 * (o.vol || 1)); if (!v) return;
    const t = v.t, n = 2 + Math.floor(Math.random() * 2), f = 110 + Math.random() * 50;
    for (let i = 0; i < n; i++) {
      const src = ctx.createOscillator(); src.type = "sawtooth"; src.frequency.setValueAtTime(f, t + i * 0.16); src.frequency.linearRampToValueAtTime(f * 0.8, t + i * 0.16 + 0.12);
      const am = ctx.createGain(); env(am.gain, t + i * 0.16, 0.5, 0.01, 0.12, 3);
      const b = biq("bandpass", 600, 3); src.connect(b); b.connect(am); am.connect(v.in); src.start(t + i * 0.16); src.stop(t + i * 0.16 + 0.2);
    }
  };
  R.pop = (o) => {
    const v = voice(0.5, o, 0.4 * (o.vol || 1)); if (!v) return;
    tone(v, v.t, "sine", 180, 90, 0.12, 0.4, 0.003); crackle(v, v.t + 0.02, 0.3, 0.3, 1600, 1); noise(v, v.t, "white", 0.25, 0.08, "highpass", 3000, 2000, 0.7, 0.02);
  };
  R.rail = (o) => { const v = voice(0.2, o, 0.4 * (o.vol || 1)); if (!v) return; click(v, v.t, 2300, 0.4, 0.01); ring(v, v.t, 820, [1, 2.4], 0.12, 0.08); thump(v, v.t, 140, 90, 0.07, 0.3); };
  R.pebble = (o) => { const v = voice(0.15, o, 0.5 * (o.vol || 1)); if (!v) return; click(v, v.t, 1800 + Math.random() * 2500, 0.9, 0.012 + Math.random() * 0.02); };
  // silence every held loop (menu, victory, a planet change)
  function hush() { for (const L of Array.from(loops.values())) stopLoop(L); }

  // ---------- render one recipe without a speaker (tools/sound-check.js, tools/soundboard.html) ----------
  // Builds a second chain on an OfflineAudioContext, plays the recipe into it, puts the live chain
  // back and resolves with { peak, rms, len (s above -60 dB), data (the left channel) }.
  function render(name, o, secs) {
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OAC || !R[name]) return Promise.resolve(null);
    const saved = [ctx, out, comp, bus, verb, send, BUF, voices, muted, listener.set];
    const sr = (ctx && ctx.sampleRate) || 44100;
    const off = new OAC(2, Math.ceil(sr * (secs || 2)), sr);
    ctx = null; init(off, off.destination);
    voices = 0; muted = false; listener.set = false;
    try { R[name](Object.assign({}, o || {}, { pos: undefined })); } catch (e) { console.error("sfx render", name, e); }
    [ctx, out, comp, bus, verb, send, BUF, voices, muted, listener.set] = saved;
    return off.startRendering().then(buf => {
      let peak = 0, sum = 0, last = 0;
      const L = buf.getChannelData(0), Rr = buf.getChannelData(1);
      for (let i = 0; i < L.length; i++) {
        const a = Math.max(Math.abs(L[i]), Math.abs(Rr[i]));
        if (a > peak) peak = a;
        sum += L[i] * L[i];
        if (a > 0.001) last = i;
      }
      return { peak: +peak.toFixed(4), rms: +Math.sqrt(sum / L.length).toFixed(5), len: +(last / sr).toFixed(3), data: L, rate: sr };
    });
  }

  // the Sound button: nothing is synthesised while the sound is off (the log still runs)
  function mute(v) { muted = !!v; if (muted) hush(); }

  return {
    init, setSpace, setWet, listen, play, hold, tick, hush, spatial, mute, render,
    get ctx() { return ctx; }, get log() { return log; }, get seq() { return seq; }, get voices() { return voices; }, get clock() { return clock; },
    get space() { return space; }, get wet() { return wetNow; },
    loops() { const r = {}; for (const [k, L] of loops) r[k] = +L.level.toFixed(3); return r; },
    recipes: R, SPACES
  };
})();
