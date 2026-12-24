"use strict";

/* ============================================================
   Speech bubbles with typed text and a voice for each character (issue #32).
   - say(who, text, obj): one comic bubble over obj's head, with the speaker's name. The line is
     typed letter by letter, with short stops at punctuation, and each letter plays a short sound
     in the speaker's voice, like the talking text boxes of many console games.
   - The voices are made here with WebAudio (no files, no server): a buzzing source shaped by two
     filters into the colour of the vowel being typed (a, e, i, o, u), a burst of noise for s, z,
     f, h and the like, and a pitch line that falls across a statement and rises at a question.
     Each character has his own height, tone, speed and way of moving the pitch.
   - One bubble at a time: a new line replaces the one before. clear() removes it.
   index.html calls attach({ Audio, camera }); js/story.js calls say, update and clear.
   ============================================================ */
const Dialogue = (() => {
  const V3 = THREE.Vector3;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // f0: base pitch (Hz); wave: the buzzing source; formant: how small the head sounds (higher = smaller);
  // cps: letters per second; bounce: up and down from letter to letter; glide: pitch slide inside a letter;
  // vib: wobble; grit: rough noise under the voice; head: how tall he stands (models.js heights), for the bubble; vol: loudness
  const VOICES = {
    hero:    { name: "מריו",         color: "#e0352b", f0: 205, wave: "sawtooth", formant: 1.0,  cps: 30, bounce: 0.16, glide: 0.06,  vib: 0,     grit: 0,    head: 1.55, vol: 0.33 },
    brother: { name: "לואיג׳י",         color: "#2f9e4a", f0: 238, wave: "sawtooth", formant: 1.06, cps: 27, bounce: 0.06, glide: 0,     vib: 0.035, grit: 0,    head: 1.8, vol: 0.33 },
    toad:    { name: "טואד",          color: "#2f6fd0", f0: 390, wave: "square",   formant: 1.45, cps: 34, bounce: 0.12, glide: 0.1,   vib: 0,     grit: 0,    head: 1.15, vol: 0.13 },
    dino:    { name: "יושי",         color: "#46b02f", f0: 540, wave: "triangle", formant: 1.6,  cps: 20, bounce: 0.14, glide: 0.38,  vib: 0,     grit: 0,    head: 1.7, vol: 0.3 },
    ape:     { name: "דונקי קונג",            color: "#8a4a1c", f0: 92,  wave: "sawtooth", formant: 0.74, cps: 22, bounce: 0.1,  glide: -0.14, vib: 0,     grit: 0.55, head: 3.2, vol: 0.30 },
    jr:      { name: "באוזר ג׳וניור", color: "#e9821a", f0: 168, wave: "square",   formant: 1.16, cps: 30, bounce: 0.07, glide: -0.12, vib: 0,     grit: 0.15, head: 1.5, vol: 0.26 },
    // star 4 (issue #117): deep, slow and rough, with the pitch dropping at the end of each sound
    bowser:  { name: "באוזר",        color: "#c8401c", f0: 68,  wave: "sawtooth", formant: 0.66, cps: 19, bounce: 0.12, glide: -0.2,  vib: 0.02,  grit: 0.85, head: 3.6, vol: 0.34 },
    // the same Bowser after the lava (issue #149): shrunk, his deep voice gone with his size; a stammer in the wobble.
    // head stays his full height: the bubble rides his model, whose scale brings it down with him
    bowserSmall: { name: "באוזר",    color: "#c8401c", f0: 158, wave: "sawtooth", formant: 1.0,  cps: 25, bounce: 0.2,  glide: 0.12,  vib: 0.06,  grit: 0.35, head: 3.6, vol: 0.3 }
  };
  // the first three formants of each vowel (Hz, a grown man's voice; scaled by the voice's formant)
  const VOWELS = { a: [730, 1090, 2440], e: [530, 1840, 2480], i: [300, 2250, 3010], o: [570, 840, 2410], u: [320, 870, 2240], y: [300, 2100, 2700] };
  const HISS = "szcxfhj";
  // Human, not robotic (Moshe 11.12): the lines are in Hebrew, and before this every Hebrew letter fell
  // to one neutral vowel, so every beep was the same. Each Hebrew letter now has its sound: the
  // vowel letters their vowel (א ה ע a, י i, ו o or u), the hissing ones a hiss (ש ס ז צ high,
  // ח כ low and breathy), and the other consonants the vowel that would follow them, varied along
  // the line the way syllables vary in speech.
  const HEB = { "א": "a", "ה": "a", "ע": "a", "י": "i" };
  const HEB_HISS = { "ש": 4200, "ס": 4400, "ז": 3600, "צ": 4800, "ץ": 4800, "ח": 1700, "כ": 1900, "ך": 1900 };
  const CYCLE = "aeoaiea";
  // what letter ch (the n-th sounded in the line) sounds like: { hiss: Hz } or { vowel: [F1, F2, F3], full: a vowel letter }
  function soundOf(ch, n) {
    const c = ch.toLowerCase();
    if (HISS.includes(c)) return { hiss: 4200 };
    if (HEB_HISS[c]) return { hiss: HEB_HISS[c] };
    if (VOWELS[c]) return { vowel: VOWELS[c], full: true };
    if (HEB[c]) return { vowel: VOWELS[HEB[c]], full: true };
    if (c === "ו") return { vowel: VOWELS[n % 2 ? "u" : "o"], full: true };
    return { vowel: VOWELS[CYCLE[(c.charCodeAt(0) + n) % CYCLE.length]], full: false };
  }
  // a stop after punctuation (seconds)
  const STOP = { ".": 0.16, "!": 0.16, "?": 0.16, ",": 0.09, ";": 0.09, ":": 0.09 };
  // Typing pace for young readers (issue #31, Moshe 1.12: "too fast, no time to read"): each voice
  // types at TYPE_PACE of its own speed, and a finished line stays up long enough to read it.
  const TYPE_PACE = 0.7;
  const holdFor = text => clamp(1.6 + text.length * 0.08, 2.6, 6);
  // seconds from say() until the whole line is typed (the same steps as type() below)
  function typeTime(who, text) {
    const v = VOICES[who];
    let t = 0.12;
    for (let i = 0; i < text.length; i++) { t += 1 / (v.cps * TYPE_PACE); if (STOP[text[i]] && i < text.length - 1) t += STOP[text[i]]; }
    return t;
  }

  let audio = null, camera = null, root = null, cur = null, noiseBuf = null, blips = 0;

  // ---------------- the voice ----------------
  function noise(ctx) {
    if (noiseBuf && noiseBuf.sampleRate === ctx.sampleRate) return noiseBuf;
    const len = Math.floor(ctx.sampleRate * 0.25);
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return noiseBuf;
  }
  // the pitch line of a sentence: a little higher when it shouts, falling across a statement, rising at the end of a question
  function contour(k, mood) {
    let m = 1.06 - 0.14 * k;
    if (mood === "?") m += 0.32 * clamp((k - 0.65) / 0.35, 0, 1);
    if (mood === "!") m *= 1.08;
    return m;
  }
  // the pitch moves up and down along the line in slow, uneven waves, the way speech does, not a
  // see-saw from letter to letter
  const drift = n => 0.55 * Math.sin(n * 0.9) + 0.45 * Math.sin(n * 0.37 + 1.3);
  function blip(v, ch, n, k, mood) {
    blips++;
    const A = audio;
    if (!A || !A.ctx || !A.on) return;
    voice(A.ctx, A.master, A.ctx.currentTime + 0.004, v, ch, n, k, mood);
  }
  // one letter in voice v, on any audio context (the game's, or an offline one for the checks).
  // Like a throat: a buzz with a soft start and end, a slight tremor in its pitch, a little breath
  // under it, and three broad resonances that colour it into the vowel
  function voice(ctx, dest, t, v, ch, n, k, mood) {
    const snd = soundOf(ch, n), dur = clamp(0.9 / v.cps, 0.035, 0.1), vol = v.vol;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.connect(dest);
    if (snd.hiss) {                                  // s, sh, z, ch...: a short hiss
      const src = ctx.createBufferSource(); src.buffer = noise(ctx);
      const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = snd.hiss * v.formant; bp.Q.value = snd.hiss < 2500 ? 0.8 : 1.1;
      src.connect(bp); bp.connect(out);
      out.gain.exponentialRampToValueAtTime(vol * (snd.hiss < 2500 ? 0.35 : 0.4), t + 0.012);
      out.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.75);
      src.start(t, Math.random() * 0.15); src.stop(t + dur);
      return;
    }
    const fm = snd.vowel, d = snd.full ? dur * 1.15 : dur * 0.8;
    const f = v.f0 * contour(k, mood) * (1 + v.bounce * 0.6 * drift(n) + (Math.random() - 0.5) * v.bounce * 0.15);
    const o = ctx.createOscillator(); o.type = v.wave;
    // a voice never holds one exact pitch: a few small random steps inside the letter, then its glide
    o.frequency.setValueAtTime(f, t);
    o.frequency.linearRampToValueAtTime(f * (1 + (Math.random() - 0.5) * 0.025), t + d * 0.45);
    o.frequency.exponentialRampToValueAtTime(f * (1 + (v.glide || 0) + (Math.random() - 0.5) * 0.02), t + d);
    const lfo = ctx.createOscillator(), lg = ctx.createGain();          // the tremor (wider for a wobbly voice)
    lfo.frequency.value = v.vib ? 7.5 : 5.2 + Math.random(); lg.gain.value = f * (v.vib || 0.008);
    lfo.connect(lg); lg.connect(o.frequency); lfo.start(t); lfo.stop(t + d + 0.03);
    // a throat softens the buzz: the higher partials fall away
    const tilt = ctx.createBiquadFilter(); tilt.type = "lowpass"; tilt.frequency.value = Math.min(5200, 2600 * v.formant); tilt.Q.value = 0.5;
    o.connect(tilt);
    // the vowel's colour: three broad band filters, plus a little of the softened buzz
    for (const [fq, g] of [[fm[0], 1], [fm[1], 0.65], [fm[2], 0.3]]) {
      const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = fq * v.formant; bp.Q.value = 3.2;
      const bg = ctx.createGain(); bg.gain.value = g * 2.4;
      tilt.connect(bp); bp.connect(bg); bg.connect(out);
    }
    const dry = ctx.createGain(); dry.gain.value = 0.12; tilt.connect(dry); dry.connect(out);
    // breath: a little air through the vowel's second resonance
    const air = ctx.createBufferSource(); air.buffer = noise(ctx);
    const ab = ctx.createBiquadFilter(); ab.type = "bandpass"; ab.frequency.value = fm[1] * v.formant; ab.Q.value = 1.5;
    const ag = ctx.createGain(); ag.gain.value = 0.22;
    air.connect(ab); ab.connect(ag); ag.connect(out);
    air.start(t, Math.random() * 0.15); air.stop(t + d + 0.02);
    if (v.grit) {                                    // a rough growl under the voice
      const src = ctx.createBufferSource(); src.buffer = noise(ctx);
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 520;
      const gg = ctx.createGain(); gg.gain.value = v.grit * 1.6;
      src.connect(lp); lp.connect(gg); gg.connect(out);
      src.start(t, Math.random() * 0.15); src.stop(t + d + 0.02);
    }
    // a soft start and a soft end, like a syllable, not a click
    out.gain.exponentialRampToValueAtTime(snd.full ? vol : vol * 0.65, t + Math.min(0.022, d * 0.3));
    out.gain.setValueAtTime(snd.full ? vol : vol * 0.65, t + d * 0.55);
    out.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.start(t); o.stop(t + d + 0.03);
  }

  // ---------------- the bubble ----------------
  function el(tag, cls, parent) { const e = document.createElement(tag); if (cls) e.className = cls; if (parent) parent.appendChild(e); return e; }
  function ensureRoot() {
    if (root) return;
    root = el("div", null, document.body);
    root.id = "speech";
  }
  // o.keep: the bubble stays when typed until release() (the story's Next button); o.quiet: no
  // typing beeps (the line is said aloud instead, js/story.js)
  function say(who, text, obj, o) {
    o = o || {};
    const v = VOICES[who];
    if (!v) return;
    ensureRoot();
    if (cur) drop(cur);
    const box = el("div", "say", root);
    box.style.setProperty("--c", v.color);
    const tag = el("div", "who", box); tag.textContent = v.name;
    const typed = el("span", "typed", box), rest = el("span", "rest", box);
    rest.textContent = text;                      // the whole line takes its place from the start, so the bubble does not grow while typing
    cur = { who, v, text, obj, box, typed, rest, i: 0, shown: 0, wait: 0.12, hold: 0, done: false, n: 0, keep: !!o.keep, quiet: !!o.quiet,
      feel: o.feel || null, mood: /\?\W*$/.test(text) ? "?" : /!\W*$/.test(text) ? "!" : ".", w: 0, h: 0, x: null, y: null };
    requestAnimationFrame(() => box.classList.add("on"));
  }
  function drop(c) {
    c.box.classList.remove("on");
    c.box.classList.add("off");
    setTimeout(() => c.box.remove(), 250);
  }
  function clear() { if (cur) { drop(cur); cur = null; } }
  // the whole line at once (Next pressed while it was still being typed)
  function finish() {
    const c = cur;
    if (!c || c.done) return;
    c.i = c.text.length; c.typed.textContent = c.text; c.rest.textContent = "";
    c.done = true; c.hold = c.keep ? Infinity : holdFor(c.text);
  }
  // a kept bubble may go now: it stays a moment, or until the next line takes its place.
  // With text: only if that line is still the one shown (a friend's hint, issue #154); now: it goes at once
  function release(text, now) {
    if (!cur || !cur.keep || (text != null && cur.text !== text)) return;
    if (now) { clear(); return; }
    cur.keep = false; cur.hold = cur.done ? 1.2 : holdFor(cur.text);
  }

  function type(c, dt) {
    if (c.done) { c.hold -= dt; if (c.hold <= 0) { drop(c); cur = null; } return; }
    if (c.wait > 0) { c.wait -= dt; return; }
    c.shown += dt * c.v.cps * TYPE_PACE;
    let changed = false;
    while (c.i < c.text.length && c.i < Math.floor(c.shown)) {
      const ch = c.text[c.i];
      c.i++; changed = true;
      if (/\p{L}/u.test(ch) && !c.quiet) blip(c.v, ch, c.n++, c.i / c.text.length, c.mood);
      const stop = STOP[ch];
      if (stop && c.i < c.text.length) { c.wait = stop; c.shown = c.i; break; }
    }
    if (changed) { c.typed.textContent = c.text.slice(0, c.i); c.rest.textContent = c.text.slice(c.i); }
    if (c.i >= c.text.length) { c.done = true; c.hold = c.keep ? Infinity : holdFor(c.text); }
  }

  const _p = new V3();
  function place(c) {
    const W = window.innerWidth, H = window.innerHeight, m = 10, tail = 16;
    if (!c.w) { c.w = c.box.offsetWidth; c.h = c.box.offsetHeight; }
    let ax = null, ay = null;
    if (c.obj && c.obj.visible && camera) {           // a speaker gone from sight: the bubble stays where it was
      camera.updateMatrixWorld();                   // the scene moved the camera and the speaker this frame, before the render
      c.obj.updateWorldMatrix(true, false);
      c.obj.localToWorld(_p.set(0, c.v.head + 0.25, 0));
      _p.project(camera);
      if (_p.z > -1 && _p.z < 1) { ax = (_p.x + 1) / 2 * W; ay = (1 - _p.y) / 2 * H; }
    }
    if (ax === null) { ax = c.x === null ? W / 2 : c.x + c.w / 2; ay = c.y === null ? H * 0.3 : c.y + c.h + tail; }
    const x = clamp(ax - c.w / 2, m, Math.max(m, W - m - c.w));
    const y = clamp(ay - c.h - tail, m + 14, Math.max(m + 14, H - m - c.h - 60));
    c.x = x; c.y = y;
    const tx = ax - x, onScreen = ax > 0 && ax < W && ay > 0 && ay < H;
    c.box.style.transform = "translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px)";
    c.box.style.setProperty("--tx", clamp(tx, 22, c.w - 22).toFixed(1) + "px");
    c.box.classList.toggle("notail", !onScreen || Math.abs(clamp(tx, 22, c.w - 22) - tx) > 40 || ay < y + c.h);
  }

  function update(dt) {
    if (!cur) return;
    type(cur, dt);
    if (cur) place(cur);
  }

  // the whole line in voice `who`, as the typing would play it (for the checks and for listening)
  function render(who, text, rate) {
    const v = VOICES[who], AC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    rate = rate || 44100;
    let t = 0.12, n = 0;
    const plan = [];
    for (let i = 0; i < text.length; i++) {
      t += 1 / (v.cps * TYPE_PACE);
      if (/\p{L}/u.test(text[i])) plan.push([t, text[i], n++, (i + 1) / text.length]);
      if (STOP[text[i]] && i < text.length - 1) t += STOP[text[i]];
    }
    const ctx = new AC(1, Math.ceil((t + 0.4) * rate), rate);
    const mood = /\?\W*$/.test(text) ? "?" : /!\W*$/.test(text) ? "!" : ".";
    for (const [at, ch, i, k] of plan) voice(ctx, ctx.destination, at, v, ch, i, k, mood);
    return ctx.startRendering().then(buf => buf.getChannelData(0));
  }

  return {
    attach(e) { audio = e.Audio; camera = e.camera; },
    say, update, clear, finish, release, VOICES, typeTime, holdFor, TYPE_PACE,
    get done() { return !!cur && cur.done; },
    // the speaker while his line is being typed (null once it is typed in full): Bowser's jaw moves with it
    get talking() { return cur && !cur.done ? cur.who : null; },
    // the same for the friends built in code (Characters.speaker): who, what his line feels, is he still talking
    get speaker() { return cur && cur.obj ? { obj: cur.obj, feel: cur.feel, talking: !cur.done } : null; },
    debug: {
      get blips() { return blips; },
      get line() { return cur ? { who: cur.who, name: cur.v.name, text: cur.text, shown: cur.text.slice(0, cur.i), done: cur.done } : null; },
      rect() { return cur ? cur.box.getBoundingClientRect().toJSON() : null; },
      say, render, soundOf
    }
  };
})();
