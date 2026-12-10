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
  // the first two formants of each vowel (Hz, a grown man's voice; scaled by the voice's formant)
  const VOWELS = { a: [730, 1090], e: [530, 1840], i: [300, 2250], o: [570, 840], u: [320, 870], y: [300, 2100] };
  const SCHWA = [500, 1500];
  const HISS = "szcxfhj";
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
  function blip(v, ch, n, k, mood) {
    blips++;
    const A = audio;
    if (!A || !A.ctx || !A.on) return;
    voice(A.ctx, A.master, A.ctx.currentTime + 0.004, v, ch, n, k, mood);
  }
  // one letter in voice v, on any audio context (the game's, or an offline one for the checks)
  function voice(ctx, dest, t, v, ch, n, k, mood) {
    const c = ch.toLowerCase(), dur = clamp(0.9 / v.cps, 0.035, 0.1), vol = v.vol;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.connect(dest);
    if (HISS.includes(c)) {                          // s, z, f, h...: a short hiss
      const src = ctx.createBufferSource(); src.buffer = noise(ctx);
      const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 4200 * v.formant; bp.Q.value = 1.1;
      src.connect(bp); bp.connect(out);
      out.gain.exponentialRampToValueAtTime(vol * 0.45, t + 0.008);
      out.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.7);
      src.start(t, Math.random() * 0.15); src.stop(t + dur);
      return;
    }
    const vowel = VOWELS[c], fm = vowel || SCHWA, d = vowel ? dur : dur * 0.65;
    const f = v.f0 * contour(k, mood) * (1 + v.bounce * (n % 2 ? 0.5 : -0.5) + (Math.random() - 0.5) * v.bounce * 0.5);
    const o = ctx.createOscillator(); o.type = v.wave;
    o.frequency.setValueAtTime(f, t);
    if (v.glide) o.frequency.exponentialRampToValueAtTime(f * (1 + v.glide), t + d);
    if (v.vib) {
      const lfo = ctx.createOscillator(), lg = ctx.createGain();
      lfo.frequency.value = 7.5; lg.gain.value = f * v.vib;
      lfo.connect(lg); lg.connect(o.frequency); lfo.start(t); lfo.stop(t + d + 0.02);
    }
    // the vowel's colour: two band filters, plus a little of the plain buzz
    for (const [fq, g] of [[fm[0], 1], [fm[1], 0.6]]) {
      const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = fq * v.formant; bp.Q.value = 5;
      const bg = ctx.createGain(); bg.gain.value = g * 2.2;
      o.connect(bp); bp.connect(bg); bg.connect(out);
    }
    const dry = ctx.createGain(); dry.gain.value = 0.18; o.connect(dry); dry.connect(out);
    if (v.grit) {                                    // a rough growl under the voice
      const src = ctx.createBufferSource(); src.buffer = noise(ctx);
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 520;
      const gg = ctx.createGain(); gg.gain.value = v.grit * 1.6;
      src.connect(lp); lp.connect(gg); gg.connect(out);
      src.start(t, Math.random() * 0.15); src.stop(t + d + 0.02);
    }
    out.gain.exponentialRampToValueAtTime(vowel ? vol : vol * 0.6, t + 0.01);
    out.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.start(t); o.stop(t + d + 0.02);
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
      mood: /\?\W*$/.test(text) ? "?" : /!\W*$/.test(text) ? "!" : ".", w: 0, h: 0, x: null, y: null };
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
    debug: {
      get blips() { return blips; },
      get line() { return cur ? { who: cur.who, name: cur.v.name, text: cur.text, shown: cur.text.slice(0, cur.i), done: cur.done } : null; },
      rect() { return cur ? cur.box.getBoundingClientRect().toJSON() : null; },
      say, render
    }
  };
})();
