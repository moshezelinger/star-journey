"use strict";
/* Drama: the big moments of the journey (issue #33).

   When something big happens (a puzzle solved, a gate opening, a flight to the next star, the
   hero going down, a villain showing up or losing), the game stops for a second or two: the
   camera turns to what happened, a short tune plays and the characters in the picture turn to
   look. Then control comes back, with the camera facing where to go next.

   Three parts, all in this file:
   1. Jingles: short tunes made in code with WebAudio (no files). Every tune here is original,
      written for this game, and none copies a tune from another game. The signature is the
      game's own lantern signal: one long note, then two short ones.
   2. The director: a scene is a few camera shots in a row, with timed cues (the tune, a flash,
      a title, the characters cheering). While a scene runs the hero does not move and cannot be
      hurt; the level itself keeps running, so the characters do what they already do.
   3. The screen layer: black bars top and bottom, a coloured flash, a coloured edge (tint) and a
      big star title. Plain HTML over the canvas: no draw calls.

   index.html calls Drama.cue(name, data) for its own moments (the flight, the landing, a gate
   that opens, the hero going down); the levels call env.drama(name, data) for theirs. With
   ?fx=-drama a cue plays the old single sound instead (FALLBACK) and nothing else changes. */
const Drama = (function () {
  const V3 = THREE.Vector3;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  let env = null;              // attach(): Audio, Characters, Particles, P, center(), theme(), camNow(), camDir(), shake, fade

  // ============================================================
  // 1. jingles
  // ============================================================
  // the key of each star: a tune played on a star is in that star's key
  const ROOT = { wind: 261.63, mines: 233.08, swamp: 207.65, furnace: 196.0 };
  // loudness of each instrument against the others
  const VOL = { lead: 0.2, flute: 0.2, bell: 0.1, pluck: 0.26, brass: 0.075, pad: 0.04, bass: 0.22, dark: 0.055,
    timp: 0.42, knock: 0.5, cym: 0.035, roll: 0.12, swoosh: 0.1, fall: 0.07 };
  const ch = (beat, semis, len, v) => semis.map(s => [beat, s, len, v]);
  // [beat, semitones above the root, length in beats, volume (1 if left out)]
  const SCORES = {
    // a puzzle solved: a rising run that opens into bells
    solve: { bpm: 168, parts: {
      pluck: [[0, 0, 0.5], [0.5, 4, 0.5], [1, 7, 0.5], [1.5, 11, 0.5]],
      lead: [[2, 12, 1.6]],
      bell: [[2, 19, 1], [2.33, 24, 1], [2.66, 28, 1.4]],
      bass: [[0, -12, 2], [2, -5, 1.6]] } },
    // something went wrong: two soft notes that sag
    fail: { bpm: 120, stinger: true, parts: { pluck: [[0, 3, 0.5, 0.8], [0.5, -1, 1, 0.8]], bass: [[0.5, -13, 1, 0.6]] } },
    // the gate opens: the lantern signal (long, short, short), its answer, and a bright landing
    gate: { bpm: 116, parts: {
      lead: [[0, 0, 1], [1, 7, 0.5], [1.5, 12, 0.5], [2, 9, 1], [3, 14, 0.5], [3.5, 16, 0.5], [4, 19, 2.6]],
      brass: ch(4, [0, 4, 7], 2.6, 0.8),
      pad: [...ch(0, [0, 4, 7], 2), ...ch(2, [5, 9, 12], 2)],
      bass: [[0, -12, 2], [2, -7, 2], [4, -12, 2.6]],
      bell: [[4, 24, 0.5], [4.25, 28, 0.5], [4.5, 31, 0.5], [4.75, 36, 1.5]],
      roll: [[3, -24, 1, 0.8]], timp: [[4, -24, 1]], cym: [[4, 0, 2.5]] } },
    // lift-off: notes climbing in fourths over a rising rush of air
    launch: { bpm: 176, parts: {
      swoosh: [[0, 0, 3]], lead: [[0, 0, 0.5], [0.5, 5, 0.5], [1, 10, 0.5], [1.5, 15, 0.5], [2, 20, 1.5]],
      bell: [[2, 24, 1.2], [2.5, 31, 1.2]], bass: [[0, -12, 2]] } },
    // landing on a star: the lantern signal, then a tail in the colour of that star
    arrive_wind: { root: ROOT.wind, bpm: 104, parts: {
      flute: [[0, 0, 1], [1, 7, 0.5], [1.5, 12, 0.5], [2, 11, 0.5], [2.5, 9, 0.5], [3, 4, 2]],
      pad: [...ch(0, [0, 4, 7], 2), ...ch(2, [-3, 0, 4], 3)],
      bell: [[3, 16, 1.5], [3.5, 21, 1.5]], bass: [[0, -12, 2], [2, -15, 3]] } },
    // (star 2's own song opens with three knocks on log drums: this tune ends before the landing, so they come in clear)
    arrive_mines: { root: ROOT.mines, bpm: 112, parts: {
      pluck: [[0, 0, 1], [1, 7, 0.5], [1.5, 12, 0.5], [2, 10, 0.25], [2.25, 12, 0.25], [2.5, 10, 0.5], [3, 7, 1.5]],
      bass: [[0, -12, 2], [2, -14, 2.5]] } },
    arrive_swamp: { root: ROOT.swamp, bpm: 92, parts: {
      dark: [[0, 0, 1], [1, 7, 0.5], [1.5, 12, 0.5], [2, 13, 0.5], [2.5, 12, 0.5], [3, 8, 2]],
      pad: [...ch(0, [0, 3, 7], 2.5), ...ch(2.5, [1, 5, 8], 2.5)],
      bell: [[3, 20, 1.6]], bass: [[0, -12, 2.5], [2.5, -11, 2.5]] } },
    arrive_furnace: { root: ROOT.furnace, bpm: 96, parts: {
      brass: [[0, 0, 1], [1, 7, 0.5], [1.5, 12, 0.5], [2, 15, 0.5], [2.5, 14, 0.5], [3, 10, 2]],
      timp: [[0, -12, 1], [3, -12, 1]], roll: [[2, -24, 1, 0.6]],
      bass: [[0, -12, 2], [2, -14, 1], [3, -17, 2]] } },
    // the hero is down: a line that tumbles and sinks, then two bell notes that say "again!"
    lose: { bpm: 104, parts: {
      lead: [[0, 12, 0.75], [0.75, 10, 0.25], [1, 7, 0.75], [1.75, 3, 0.25], [2, 2, 1.5]],
      pad: [...ch(0, [0, 3, 7], 2), ...ch(2, [-2, 2, 5], 1.5)],
      bass: [[0, -12, 2], [2, -14, 1.5]],
      bell: [[3.5, 12, 0.5], [4, 19, 1.2]] } },
    // the second fall and after (issue #44): only the line that sinks, quicker
    lose_short: { bpm: 140, parts: {
      lead: [[0, 12, 0.75], [0.75, 10, 0.25], [1, 7, 0.75], [1.75, 3, 0.25], [2, 2, 1]],
      bass: [[0, -12, 2], [2, -14, 1]] } },
    // the young villain shows up: a sneaky creep of semitones and a sharp stab
    villain: { bpm: 150, root: 196, parts: {
      pluck: [[0, 0, 0.25], [0.5, 1, 0.25], [1, 0, 0.25], [1.5, -1, 0.25], [2, 0, 0.25], [2.25, 1, 0.25], [2.5, 6, 0.5]],
      brass: ch(3, [0, 6, 10], 1, 0.9), bass: [[0, -12, 0.25], [1, -13, 0.25], [2, -12, 0.25], [3, -18, 1]], cym: [[3, 0, 1, 0.6]] } },
    // the paint spell: a diminished swirl with a wide wobble
    spell: { bpm: 84, root: ROOT.swamp, parts: {
      dark: [[0, 0, 0.5], [0.5, 3, 0.5], [1, 6, 0.5], [1.5, 9, 0.5], [2, 12, 0.5], [2.5, 9, 0.5], [3, 6, 0.5], [3.5, 3, 1.5]],
      pad: ch(0, [0, 6, 9], 5), swoosh: [[0, 0, 3, 0.6]], bass: [[0, -12, 5]] } },
    // a short evil sting (the painted hero smashes the bridge)
    sting: { bpm: 120, root: ROOT.swamp, stinger: true, parts: { dark: [[0, 0, 0.5], [0.5, 6, 1.5]], timp: [[0, -12, 1]] } },
    // Bowser arrives: a drum roll, a heavy chord, and a line that crawls down
    boss: { bpm: 84, root: 98, parts: {
      roll: [[0, -12, 1.2]], timp: [[1.2, -12, 1], [3.2, -12, 1]],
      brass: [...ch(1.2, [0, 3, 6, 10], 1.6), ...ch(3.2, [-1, 3, 6, 9], 1.8),
        [1.2, 12, 1], [2.2, 13, 0.5], [2.7, 12, 0.5], [3.2, 7, 0.5], [3.7, 6, 1.5]],
      bass: [[1.2, -12, 1], [2.2, -13, 1], [3.2, -17, 1], [4.2, -18, 1.4]], cym: [[1.2, 0, 2]] } },
    // his rage: a short furious swell
    rage: { bpm: 120, root: 98, parts: { roll: [[0, -12, 1]], brass: ch(1, [0, 1, 6, 12], 1.4), timp: [[1, -12, 1]], bass: [[1, -12, 1.4]] } },
    // a hit on a boss
    hit: { bpm: 160, stinger: true, parts: { brass: [[0, 7, 0.25, 0.8], [0.25, 12, 0.6, 0.8]], timp: [[0, -12, 0.5, 0.6]] } },
    // a boss is beaten: the impact, his fall, and a fanfare climbing out of it
    bossDown: { bpm: 126, parts: {
      timp: [[0, -12, 1]], cym: [[0, 0, 2]], fall: [[0, 12, 1.8]],
      lead: [[2, 0, 0.5], [2.5, 4, 0.5], [3, 7, 0.5], [3.5, 12, 1.2], [4.75, 11, 0.25], [5, 12, 2]],
      brass: [...ch(2, [0, 4, 7], 1.5, 0.7), ...ch(3.5, [-1, 2, 7], 1.25, 0.7), ...ch(5, [0, 4, 7], 2, 0.8)],
      bass: [[2, -12, 1.5], [3.5, -17, 1.25], [5, -12, 2]], bell: [[5, 24, 1], [5.5, 28, 1.5]] } },
    // the young villain hangs from the edge: two notes trembling against each other
    tension: { bpm: 100, root: ROOT.furnace, parts: {
      pad: ch(0, [0, 1], 3.5), bass: [[0, -12, 3.5]],
      pluck: [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3].map((b, i) => [b, i % 2 ? 13 : 12, 0.25, 0.5 + i * 0.04]) } },
    // a mushroom took some paint off: a short rise
    cure: { bpm: 180, stinger: true, parts: { bell: [[0, 0, 0.5], [0.5, 4, 0.5], [1, 7, 1]], pluck: [[0, 12, 0.5], [0.5, 16, 0.5], [1, 19, 1]] } },
    // together again: the lantern signal answered, warm and slow
    reunion: { bpm: 92, parts: {
      lead: [[0, 0, 1], [1, 7, 0.5], [1.5, 12, 0.5], [2, 16, 1], [3, 14, 0.5], [3.5, 12, 0.5], [4, 14, 2]],
      bell: [[0, 24, 1], [4, 26, 1.5]],
      pad: [...ch(0, [0, 4, 7], 2), ...ch(2, [-3, 0, 4], 2), ...ch(4, [-5, 2, 7], 2)],
      bass: [[0, -12, 2], [2, -15, 2], [4, -17, 2]] } },
    // the big ape joins: the same answer over the three knocks
    reunion_ape: { root: ROOT.mines, bpm: 100, parts: {
      pluck: [[0, 0, 1], [1, 7, 0.5], [1.5, 12, 0.5], [2, 16, 1], [3, 14, 0.5], [3.5, 12, 0.5], [4, 12, 2]],
      knock: [[0, -24, 0.5], [0.5, -24, 0.5], [1, -24, 0.5], [4, -24, 0.5], [4.5, -24, 0.5], [5, -24, 0.5]],
      brass: ch(4, [0, 4, 7], 2, 0.6), bass: [[0, -12, 2], [2, -15, 2], [4, -12, 2]] } },
    // a friend is free: a quick bright skip upward
    friend: { bpm: 170, parts: { pluck: [[0, 0, 0.25], [0.25, 4, 0.25], [0.5, 7, 0.25], [0.75, 12, 1]], bell: [[0.75, 24, 1.2]], bass: [[0, -12, 1.5]] } },
    // a new power: a run up the scale and a ringing trill
    power: { bpm: 168, parts: {
      lead: [[0, 0, 0.25], [0.25, 2, 0.25], [0.5, 4, 0.25], [0.75, 5, 0.25], [1, 7, 0.25], [1.25, 9, 0.25], [1.5, 11, 0.25], [1.75, 12, 1.5]],
      bell: [[1.75, 24, 0.25], [2, 26, 0.25], [2.25, 24, 0.25], [2.5, 26, 0.25], [2.75, 24, 1]],
      brass: ch(1.75, [0, 4, 7], 1.5, 0.6), bass: [[0, -12, 1.75], [1.75, -12, 1.5]] } },
    // the end of the journey: the lantern signal in full, and home
    finale: { bpm: 100, root: ROOT.wind, parts: {
      lead: [[0, 0, 1], [1, 7, 0.5], [1.5, 12, 0.5], [2, 16, 1], [3, 14, 0.5], [3.5, 12, 0.5], [4, 19, 1], [5, 17, 0.5], [5.5, 16, 0.5], [6, 24, 3]],
      brass: [...ch(4, [0, 4, 7], 2, 0.6), ...ch(6, [0, 4, 7, 12], 3, 0.7)],
      pad: [...ch(0, [0, 4, 7], 2), ...ch(2, [5, 9, 12], 2), ...ch(4, [0, 4, 7], 2), ...ch(6, [0, 4, 7], 3)],
      bass: [[0, -12, 2], [2, -7, 2], [4, -12, 1], [5, -5, 1], [6, -12, 3]],
      bell: [[6, 24, 0.5], [6.5, 28, 0.5], [7, 31, 0.5], [7.5, 36, 2]], timp: [[6, -24, 1]], cym: [[6, 0, 3]] } }
  };

  // ---- instruments ----
  let bus = null, noiseBuf = null;
  function output() {
    const A = env.Audio, c = A.ctx;
    if (!bus) {
      // a dry path and a soft echo, both into the game's master (so the Sound switch mutes them)
      bus = c.createGain();
      const dly = c.createDelay(1), fb = c.createGain(), wet = c.createGain(), lp = c.createBiquadFilter();
      dly.delayTime.value = 0.21; fb.gain.value = 0.3; wet.gain.value = 0.22; lp.type = "lowpass"; lp.frequency.value = 3200;
      bus.connect(A.master);
      bus.connect(dly); dly.connect(lp); lp.connect(fb); fb.connect(dly); lp.connect(wet); wet.connect(A.master);
    }
    return bus;
  }
  function amp(c, dest) { const g = c.createGain(); g.gain.value = 0; g.connect(dest); return g; }
  function osc(c, type, f, t, t1, dest, detune) {
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
    if (detune) o.detune.value = detune;
    o.connect(dest); o.start(t); o.stop(t1); return o;
  }
  // struck: a quick attack, then a fall to silence by t + len
  function perc(g, t, a, v, len) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(v, 0.0002), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + len); }
  // held: attack, hold to the end of the note, short release
  function held(g, t, a, v, dur, r) {
    v = Math.max(v, 0.0002);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a);
    g.gain.setValueAtTime(v, t + Math.max(a, dur - r)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + r);
  }
  function vibrato(c, o, t, t1, rate, depth) {
    const l = c.createOscillator(), lg = c.createGain();
    l.frequency.value = rate; lg.gain.value = depth; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t1);
  }
  function noise(c, dest, t, len, v, freq, type, toFreq) {
    if (!noiseBuf) {
      noiseBuf = c.createBuffer(1, Math.floor(c.sampleRate * 1.5), c.sampleRate);
      const a = noiseBuf.getChannelData(0);
      for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
    }
    const s = c.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const f = c.createBiquadFilter(); f.type = type || "lowpass"; f.frequency.setValueAtTime(freq || 800, t);
    if (toFreq) f.frequency.exponentialRampToValueAtTime(toFreq, t + len);
    const g = amp(c, dest);
    s.connect(f); f.connect(g); s.start(t); s.stop(t + len + 0.05);
    return g;
  }
  const VOICES = {
    lead(c, d, t, f, dur, v) {                 // a soft triangle with a late vibrato, and a quiet octave on top
      const g = amp(c, d); held(g, t, 0.015, v, dur, 0.09);
      const o = osc(c, "triangle", f, t, t + dur + 0.15, g);
      if (dur > 0.3) vibrato(c, o, t + 0.15, t + dur + 0.15, 5.5, f * 0.006);
      const g2 = amp(c, d); held(g2, t, 0.015, v * 0.18, dur, 0.09); osc(c, "sine", f * 2, t, t + dur + 0.15, g2);
    },
    flute(c, d, t, f, dur, v) {                // breathy: a sine with a little second harmonic and a wider vibrato
      const g = amp(c, d); held(g, t, 0.05, v, dur, 0.14);
      const o = osc(c, "sine", f, t, t + dur + 0.2, g);
      vibrato(c, o, t + 0.12, t + dur + 0.2, 5, f * 0.009);
      const g2 = amp(c, d); held(g2, t, 0.05, v * 0.15, dur, 0.14); osc(c, "sine", f * 2, t, t + dur + 0.2, g2);
      noise(c, d, t, Math.min(0.12, dur), v * 0.12, f * 2, "bandpass").gain.setValueAtTime(0.0001, t);
    },
    bell(c, d, t, f, dur, v) {                 // struck bell: inharmonic partials, a long ring
      const len = Math.max(0.6, dur * 1.6);
      [[1, 1], [2, 0.2], [2.76, 0.32], [5.4, 0.12]].forEach(([m, k]) => {
        const g = amp(c, d); perc(g, t, 0.004, v * k, len / Math.sqrt(m)); osc(c, "sine", f * m, t, t + len, g);
      });
    },
    pluck(c, d, t, f, dur, v) {                // wooden: a quick note with a knock on top
      const len = Math.min(0.55, 0.18 + dur * 0.5);
      const g = amp(c, d); perc(g, t, 0.004, v, len); osc(c, "sine", f, t, t + len, g);
      const g2 = amp(c, d); perc(g2, t, 0.002, v * 0.35, len * 0.35); osc(c, "sine", f * 4, t, t + len, g2);
    },
    brass(c, d, t, f, dur, v) {                // two sawtooths behind a filter that opens: fanfares and menace
      const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = 2;
      lp.frequency.setValueAtTime(f * 1.2, t); lp.frequency.exponentialRampToValueAtTime(f * 6, t + 0.06); lp.frequency.exponentialRampToValueAtTime(f * 3, t + 0.3);
      const g = amp(c, d); held(g, t, 0.03, v, dur, 0.12); lp.connect(g);
      osc(c, "sawtooth", f, t, t + dur + 0.2, lp); osc(c, "sawtooth", f, t, t + dur + 0.2, lp, 9);
    },
    pad(c, d, t, f, dur, v) {                  // slow chords under the tune
      const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = Math.min(2400, f * 4);
      const g = amp(c, d); held(g, t, Math.min(0.25, dur * 0.4), v, dur, 0.4); lp.connect(g);
      osc(c, "sawtooth", f, t, t + dur + 0.5, lp, -8); osc(c, "sawtooth", f, t, t + dur + 0.5, lp, 8);
    },
    bass(c, d, t, f, dur, v) { const g = amp(c, d); held(g, t, 0.01, v, dur, 0.1); osc(c, "triangle", f, t, t + dur + 0.15, g); },
    dark(c, d, t, f, dur, v) {                 // detuned squares with a wide wobble: the spell
      const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 900;
      const g = amp(c, d); held(g, t, 0.06, v, dur, 0.2); lp.connect(g);
      const a = osc(c, "square", f, t, t + dur + 0.3, lp, -14), b = osc(c, "square", f, t, t + dur + 0.3, lp, 14);
      vibrato(c, a, t, t + dur + 0.3, 6.5, f * 0.02); vibrato(c, b, t, t + dur + 0.3, 5.7, f * 0.02);
    },
    timp(c, d, t, f, dur, v) {                 // a kettle drum: a low thump that falls a little, with a skin of noise
      const g = amp(c, d); perc(g, t, 0.005, v, 0.9);
      const o = osc(c, "sine", f, t, t + 1, g); o.frequency.exponentialRampToValueAtTime(f * 0.8, t + 0.5);
      perc(noise(c, d, t, 0.25, v, 300, "lowpass"), t, 0.004, v * 0.5, 0.25);
    },
    knock(c, d, t, f, dur, v) {                // a log drum: the knocks in the mountain
      const g = amp(c, d); perc(g, t, 0.003, v, 0.28);
      const o = osc(c, "sine", 72, t, t + 0.3, g); o.frequency.exponentialRampToValueAtTime(46, t + 0.2);
      perc(noise(c, d, t, 0.04, v, 1400, "highpass"), t, 0.002, v * 0.25, 0.04);
    },
    cym(c, d, t, f, dur, v) { perc(noise(c, d, t, Math.max(0.6, dur), v, 6000, "highpass"), t, 0.004, v, Math.max(0.6, dur)); },
    roll(c, d, t, f, dur, v) {                 // a drum roll: soft hits that swell
      const n = Math.max(4, Math.floor(dur / 0.055));
      for (let k = 0; k < n; k++) perc(noise(c, d, t + k * 0.055, 0.09, v, 420, "lowpass"), t + k * 0.055, 0.003, v * (0.25 + 0.75 * k / n), 0.09);
    },
    swoosh(c, d, t, f, dur, v) {               // a rush of air that rises
      const g = noise(c, d, t, dur, v, 300, "bandpass", 3200);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + dur * 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    },
    fall(c, d, t, f, dur, v) {                 // a long slide down: something big falls
      const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1500;
      const g = amp(c, d); held(g, t, 0.02, v, dur, 0.2); lp.connect(g);
      const o = osc(c, "sawtooth", f, t, t + dur + 0.3, lp); o.frequency.exponentialRampToValueAtTime(f / 4, t + dur);
    }
  };

  // how long a tune lasts, in seconds
  function length(name) {
    const S = SCORES[name];
    if (!S) return 0;
    let end = 0;
    for (const v in S.parts) for (const n of S.parts[v]) end = Math.max(end, n[0] + n[2]);
    return end * 60 / S.bpm;
  }
  let curJ = null, stingEnd = 0;
  const stats = { notes: 0, played: [], scenes: [] };
  // play a jingle; o.root (Hz) or the star's key, o.shift in semitones. Returns its length in seconds.
  function jingle(name, o) {
    o = o || {};
    const S = SCORES[name];
    if (!S) return 0;
    stats.played.push(name);
    const A = env.Audio;
    if (!A.ctx || !A.on) return 0;
    const c = A.ctx, b = output(), now = c.currentTime;
    if (!S.stinger && curJ && curJ.end > now) {      // one tune at a time: the old one gets out of the way
      curJ.g.gain.cancelScheduledValues(now); curJ.g.gain.setTargetAtTime(0.0001, now, 0.06);
    }
    const g = c.createGain(); g.gain.value = 0.9; g.connect(b);
    const t0 = now + 0.03, spb = 60 / S.bpm;
    const root = (o.root || S.root || ROOT[env.theme()] || 220) * Math.pow(2, (o.shift || 0) / 12);
    let end = 0;
    for (const v in S.parts) for (const [beat, semi, len, vol] of S.parts[v]) {
      VOICES[v](c, g, t0 + beat * spb, root * Math.pow(2, semi / 12), len * spb, (vol === undefined ? 1 : vol) * VOL[v]);
      end = Math.max(end, beat + len); stats.notes++;
    }
    const secs = end * spb + 0.4;
    if (S.stinger) stingEnd = Math.max(stingEnd, now + secs);
    else curJ = { name, g, end: now + secs };
    return secs;
  }

  // ============================================================
  // 3. the screen layer (built here, so index.html only loads this file)
  // ============================================================
  let ui = null;
  function buildUi() {
    if (ui) return ui;
    const st = document.createElement("style");
    st.textContent = [
      "#cine{position:fixed;inset:0;pointer-events:none;z-index:12;overflow:hidden}",
      "#cine .bar{position:absolute;left:0;right:0;height:11vh;background:#000;transition:transform .45s ease}",
      "#cine .top{top:0;transform:translateY(-101%)}#cine .bot{bottom:0;transform:translateY(101%)}",
      "#cine.bars .bar{transform:translateY(0)}",
      "#cineTint{position:absolute;inset:0;opacity:0;transition:opacity .5s ease}",
      "#cineFlash{position:absolute;inset:0;opacity:0}",
      "#cineTitle{position:absolute;left:0;right:0;top:28%;text-align:center;opacity:0;letter-spacing:.01em;transition:opacity .6s ease,letter-spacing 2.6s ease;",
      "font-family:'Baloo 2',cursive;color:#fff3c9;text-shadow:0 0 24px rgba(255,190,110,.55),0 3px 14px rgba(0,0,0,.85)}",
      "#cineTitle small{display:block;font-family:'Nunito',sans-serif;font-weight:700;font-size:clamp(12px,3.4vw,16px);letter-spacing:.4em;text-transform:uppercase;color:#c9d4ff}",
      "#cineTitle b{display:block;font-size:clamp(34px,9vw,64px);line-height:1.05}",
      "#cineTitle.show{opacity:1;letter-spacing:.07em}",
      "#cineSkip{position:absolute;right:18px;bottom:calc(11vh + 10px);font-family:'Nunito',sans-serif;font-weight:700;font-size:13px;letter-spacing:.08em;",
      "color:rgba(235,240,255,.8);background:rgba(10,10,25,.45);padding:5px 12px;border-radius:12px;opacity:0;transition:opacity .3s ease}",
      "#cineSkip.show{opacity:1}"
    ].join("");
    document.head.appendChild(st);
    const root = document.createElement("div"); root.id = "cine";
    root.innerHTML = '<div id="cineTint"></div><div id="cineFlash"></div><div class="bar top"></div><div class="bar bot"></div><div id="cineTitle"><small></small><b></b></div><div id="cineSkip"></div>';
    document.body.appendChild(root);
    ui = { root, tint: root.querySelector("#cineTint"), flash: root.querySelector("#cineFlash"), title: root.querySelector("#cineTitle"), skip: root.querySelector("#cineSkip") };
    ui.skip.textContent = ("ontouchstart" in window) || navigator.maxTouchPoints > 0 ? "Tap to skip" : "Press to skip";
    return ui;
  }
  let titleTimer = null;
  const overlay = {
    bars(on) { buildUi().root.classList.toggle("bars", !!on); },
    // a quick full-screen flash of colour that fades over `secs`
    flash(color, alpha, secs) {
      const f = buildUi().flash;
      f.style.transition = "none"; f.style.background = color; f.style.opacity = alpha;
      void f.offsetWidth;                                         // start the fade from the full flash
      f.style.transition = "opacity " + (secs || 0.6) + "s ease-out"; f.style.opacity = 0;
    },
    // coloured edges (a vignette); null clears
    tint(color, alpha) {
      const t = buildUi().tint;
      if (color) t.style.background = "radial-gradient(ellipse at center, rgba(0,0,0,0) 42%, " + color + " 100%)";
      t.style.opacity = color ? (alpha === undefined ? 1 : alpha) : 0;
    },
    title(small, big, ms) {
      const t = buildUi().title;
      t.querySelector("small").textContent = small; t.querySelector("b").textContent = big;
      t.classList.add("show");
      clearTimeout(titleTimer);
      titleTimer = setTimeout(() => t.classList.remove("show"), ms || 2600);
    },
    clear() {
      if (!ui) return;
      overlay.bars(false); overlay.tint(null); ui.skip.classList.remove("show");
      ui.flash.style.transition = "none"; ui.flash.style.opacity = 0;
      clearTimeout(titleTimer); ui.title.classList.remove("show");
    }
  };

  // ============================================================
  // 2. the director
  // ============================================================
  // where a subject is: an Object3D (followed every frame), a Vector3 or a function
  function wp(x) {
    if (!x) return null;
    if (typeof x === "function") return x();
    if (x.isVector3) return x.clone();
    if (x.isObject3D) return x.getWorldPosition(new V3());
    return null;
  }
  const upAt = (p) => p.clone().sub(env.center()).normalize();
  function at(x, h) { const p = wp(x); return p ? p.addScaledVector(upAt(p), h || 0) : null; }
  const tangent = (v, u) => GameShared.projectTangent(v, u);
  const hero = () => env.P.pos.clone();

  // ---- shots: each returns cam(k, t) -> { pos, look }, k going 0..1 over the shot ----
  // over the hero's shoulder, looking at the subject: who is looking at what
  function over(subj, o) {
    o = Object.assign({ back: 6, h: 3, side: 1.6, lookH: 1.2, mix: 0.7, push: 0 }, o);
    return (k) => {
      const hp = hero(), u = upAt(hp), s = at(subj, o.lookH);
      if (!s) return null;
      const dir = tangent(s.clone().sub(hp), u), side = new V3().crossVectors(dir, u).normalize();
      const back = o.back - o.push * smooth(0, 1, k);
      return { pos: hp.clone().addScaledVector(dir, -back).addScaledVector(u, o.h).addScaledVector(side, o.side),
        look: env.P.pos.clone().addScaledVector(u, 1.1).lerp(s, o.mix) };
    };
  }
  // close on the subject, from the hero's side (turned by `angle`), pushing in from d0 to d1
  // (o.away: start from the side of the subject away from that point instead of the hero's side)
  function close(subj, o) {
    o = Object.assign({ d0: 6, d1: 4, h: 1.6, lookH: 1.2, angle: 0.5 }, o);
    return (k) => {
      const s = at(subj, 0);
      if (!s) return null;
      const u = upAt(s), from = o.away ? s.clone().multiplyScalar(2).sub(wp(o.away)) : env.P.pos.clone();
      const dir = tangent(from.sub(s), u).applyAxisAngle(u, o.angle);
      const d = o.d0 + (o.d1 - o.d0) * smooth(0, 1, k);
      return { pos: s.clone().addScaledVector(dir, d).addScaledVector(u, o.h), look: s.clone().addScaledVector(u, o.lookH) };
    };
  }
  // circle the subject, starting from the hero's side
  function orbit(subj, o) {
    o = Object.assign({ r: 7, h: 2.5, lookH: 1, a0: 0.4, sweep: 1.2 }, o);
    let base = null;
    return (k) => {
      const s = at(subj, 0);
      if (!s) return null;
      const u = upAt(s);
      if (!base) base = tangent((o.away ? s.clone().multiplyScalar(2).sub(wp(o.away)) : env.P.pos.clone()).sub(s), u);   // fixed at the start: a steady circle
      const dir = tangent(base.clone(), u).applyAxisAngle(u, o.a0 + o.sweep * smooth(0, 1, k));
      return { pos: s.clone().addScaledVector(dir, o.r).addScaledVector(u, o.h), look: s.clone().addScaledVector(u, o.lookH) };
    };
  }
  // a framing the level chose itself ({ pos, look } in world space), pushing in a little toward what it looks at
  function fixed(f, push) {
    return (k) => ({ pos: f.pos.clone().lerp(f.look, (push || 0) * smooth(0, 1, k)), look: f.look.clone() });
  }
  // from high above the subject down to the follow camera behind the hero (the landing)
  function crane(o) {
    o = Object.assign({ h0: 28, b0: 5 }, o);
    return (k) => {
      const hp = hero(), u = upAt(hp), dir = tangent(env.camDir().clone(), u), e = smooth(0, 1, k);
      const z = env.zoom(), pitch = env.pitch();
      const back = o.b0 + (z * Math.cos(pitch) - o.b0) * e, h = o.h0 + (z * Math.sin(pitch) - o.h0) * e;
      return { pos: hp.clone().addScaledVector(dir, -back).addScaledVector(u, h), look: hp.addScaledVector(u, 1.0) };
    };
  }
  // straight up above the hero, rising, looking down at him (the hero going down)
  function above(o) {
    o = Object.assign({ h0: 4, h1: 9, back: 2.5 }, o);
    let spot = null, face = null;
    return (k) => {
      if (!spot) { spot = hero(); face = env.P.face.clone(); }
      const u = upAt(spot), dir = tangent(face.clone(), u);
      return { pos: spot.clone().addScaledVector(u, o.h0 + (o.h1 - o.h0) * smooth(0, 1, k)).addScaledVector(dir, -o.back), look: spot.clone().addScaledVector(u, 0.6) };
    };
  }

  // ---- the scenes ----
  const gateTop = (g, p) => () => p.center.clone().addScaledVector(g.dir, p.radius + 1.7);
  const SCENES = {
    // lift-off from a star's gate (the flight itself keeps its own camera)
    launch: () => ({ jingle: "launch", flash: ["#c8f4ff", 0.45, 0.7] }),
    // the last seconds of the flight: the star's tune, so that its answer lands with the hero
    approach: (d) => ({ jingle: "arrive_" + d.theme }),
    // landing: the star's title and the camera coming down from above (and the tune, when the flight did not
    // play it; never on star 2, whose song starts with its three knocks at the landing: Moshe's decision, #24)
    arrive: (d) => ({ dur: d.ownShot ? 0 : 2.1, lock: true, look: () => env.P.pos.clone(), lookH: 1, face: "keep", jingle: d.tuned || d.theme === "mines" ? null : "arrive_" + d.theme, title: ["Star " + (d.index + 1) + " of " + d.count, d.name],
      shots: d.ownShot ? null : [{ dur: 2.1, cam: crane({}) }], blendOut: 0.5 }),
    // a gate opens: the ring pops up, the beam rises, sparks; the camera ends behind the hero, facing it
    gate: (d) => {
      const top = gateTop(d.gate, d.planet), ring = d.gate.ring, beam = d.gate.holder.children[2], by = beam ? beam.position.y : 0;
      // (the shots stand near the gate, off to the side: on star 1 the hero is still on the balcony by the
      // windmill tower when it opens, and a camera behind him would be inside the tower)
      return { dur: 3.6, lock: true, bars: true, look: top, lookH: 0, jingle: "gate", blendOut: 1.3,
        shots: [{ dur: 1.6, cam: close(top, { d0: 15, d1: 11, h: 5, lookH: 1.5, angle: 0.9 }) },
          { dur: 2.0, cam: orbit(top, { r: 11, h: 4, lookH: 2.5, a0: 0.9, sweep: 0.9 }) }],
        cues: [[0.3, () => { env.Particles.spawn(top(), 0x9fe8ff, 60, 7); env.shake(0.2); }],
          [0.55, () => env.Particles.spawn(top(), 0xffe08a, 40, 5)], [0.3, () => env.Characters.cheer()]],
        tick(t) {                                          // the ring pops to size, the beam climbs out of it
          const k = clamp((t - 0.3) / 0.6, 0, 1), pop = k < 1 ? Math.max(0.01, Math.sin(k * Math.PI * 0.5) * (1 + 0.25 * Math.sin(k * Math.PI))) : 1;
          ring.scale.setScalar(pop);
          if (beam) { const sy = Math.max(0.01, smooth(0.5, 2.2, t)); beam.scale.y = sy; beam.position.y = by * sy; }   // up from the ground
        },
        then() { ring.scale.setScalar(1); if (beam) { beam.scale.y = 1; beam.position.y = by; } } };
    },
    // a puzzle solved: the tune, and a short look at what changed (when there is something to see)
    solve: (d) => ({ dur: d.at ? (d.dur || 2.2) : 0, lock: true, look: d.at, lookH: d.h || 0, jingle: "solve",
      shots: d.at ? [{ dur: d.dur || 2.2, cam: over(d.at, { back: 6, h: 3, side: 1.8, lookH: d.h || 0, mix: 0.75 }) }] : null }),
    fail: () => ({ jingle: "fail" }),
    // the hero is down: red edges, the camera rises over him, then back to the flag
    // (the first fall on each star plays in full; from the second one on, a short version: a child falls often, #44)
    lose: (d) => {
      const n = falls[env.theme()] = (falls[env.theme()] || 0) + 1, k = n > 1 ? 0.55 : 1;
      return { dur: 2.4 * k, lock: true, bars: true, tint: ["rgba(190,20,30,.75)"], jingle: n > 1 ? "lose_short" : "lose", blendOut: 0, face: "keep",
        shots: [{ dur: 2.4 * k, cam: above(n > 1 ? { h1: 7 } : {}) }],
        slow: [0, 0.6 * k, 0.4],
        cues: [[1.95 * k, () => env.fade()], [2.15 * k, () => d.then && d.then(), true]] };
    },
    // the young villain shows up; with `who` the camera goes close to him
    villain: (d) => ({ dur: d.who ? (d.dur || 2.2) : 0, lock: !!d.who, look: d.who, jingle: "villain",
      shots: d.cam ? [{ dur: 2.2, cam: close(d.who, { d0: 7, d1: 5, h: 1.4, lookH: 1, angle: 0.4 }) }] : null }),
    // the paint spell hits: a purple flash and the spell's tune (the flight keeps its own camera)
    spell: () => ({ dur: 1.6, lock: false, jingle: "spell", flash: ["#c070ff", 0.75, 0.9], tint: ["rgba(120,40,200,.65)"] }),
    sting: () => ({ jingle: "sting", flash: ["#b050ff", 0.35, 0.6] }),
    // star 3 landing: the painted hero in the middle of the picture before he runs off
    evilHero: (d) => ({ dur: 3.8, now: true, lock: true, bars: true, look: d.who, tint: ["rgba(120,40,200,.6)"], jingle: "spell",
      shots: [{ dur: 1.9, cam: close(d.who, { d0: 5.5, d1: 3.4, h: 1.2, lookH: 1.1, angle: 0.35 }) },
        { dur: 1.9, cam: over(d.who, { back: 5, h: 2.8, side: 1.2, lookH: 0.8, mix: 0.8 }) }],
      cues: [[0.1, () => overlay.flash("#c070ff", 0.5, 0.8)]] }),
    // a boss fight starts: over the shoulder, then close on him
    bossIntro: (d) => ({ dur: 2.6, lock: true, bars: true, look: d.who, tint: d.evil ? ["rgba(120,40,200,.55)"] : null, jingle: d.evil ? "spell" : "villain",
      shots: [{ dur: 1.0, cam: over(d.who, { back: 6, h: 2.4, side: 1.6, lookH: 1, mix: 0.75 }) },
        { dur: 1.6, cam: close(d.who, { d0: 8, d1: 5, h: 1.2, lookH: 1.1, angle: 0.4 }) }] }),
    hit: () => ({ jingle: "hit" }),
    // the young villain is beaten and flees, calling for his father: the camera follows his look to the citadel
    // (his father's leap cuts in at 2.4 s, out of the citadel the camera is looking at)
    jrFlee: (d) => ({ dur: 3.2, lock: true, bars: true, look: d.who, jingle: "bossDown", slow: [0, 0.4, 0.3],
      shots: [{ dur: 1.3, cam: close(d.who, { d0: 6, d1: 4.5, h: 1.4, lookH: 1, angle: 0.3 }) },
        { dur: 1.9, cam: over(d.citadel, { back: 7, h: 4, side: 2, lookH: 8, mix: 0.9 }) }],
      cues: [[0.4, () => env.Characters.cheer()]] }),
    // Bowser arrives: tracked in the air, a low look up at the roar, then the cages around the arena
    bossArrive: (d) => ({ dur: 4.6, now: true, lock: true, bars: true, look: d.who, lookH: 2.5, jingle: "boss",
      shots: [{ dur: 1.3, cam: over(d.who, { back: 8, h: 1.2, side: 2, lookH: 2, mix: 0.85 }) },
        { dur: 1.8, cam: close(d.who, { d0: 9, d1: 6.5, h: 0.6, lookH: 3, angle: 0.25 }) },
        { dur: 1.5, cam: orbit(d.arena, { r: 17, h: 10, lookH: 0, a0: 0.6, sweep: 0.7 }) }],
      cues: [[1.3, () => overlay.flash("#ffb070", 0.45, 0.5)]] }),
    // the ring of fire: his rage
    bossRage: (d) => ({ dur: 2.0, lock: true, bars: true, look: d.who, lookH: 2, jingle: "rage", tint: ["rgba(255,90,20,.5)"],
      shots: [{ dur: 2.0, cam: close(d.who, { d0: 11, d1: 8.5, h: 3, lookH: 1.5, angle: 0.3 }) }] }),
    // a boss is beaten: a white flash, the camera circles him, the friends cheer
    bossDown: (d) => ({ dur: 3.6, lock: true, bars: true, look: d.who, lookH: 2, jingle: "bossDown", flash: ["#ffffff", 0.85, 0.9], slow: [0, 0.7, 0.25],
      shots: [{ dur: 2.2, cam: orbit(d.who, { r: 8, h: 2.6, lookH: 1.8, a0: 0.5, sweep: 1.1 }) },
        { dur: 1.4, cam: over(d.who, { back: 7, h: 5, side: 1.5, lookH: 0, mix: 0.9 }) }],
      cues: [[1.6, () => env.Characters.cheer()]] }),
    // the young villain hangs from the edge
    jrHang: (d) => ({ dur: 2.6, lock: true, bars: true, look: d.who, lookH: 1, jingle: "tension",
      // his frightened face at the rim, then from out over the chasm: his head over the edge, the friends behind
      // (look at his head: he hangs lower than the floor the camera may go down to, the lava surface)
      shots: [{ dur: 1.2, cam: close(d.who, { d0: 4.5, d1: 3.5, h: 2.2, lookH: 1, angle: 0.5 }) },
        { dur: 1.4, cam: close(d.who, { d0: 6, d1: 5.5, h: 2.6, lookH: 1, angle: 2.7 }) }] }),
    // the hero is himself again: a white flash, and the camera circles the two brothers
    heroCured: (d) => ({ dur: 3.4, lock: true, bars: true, look: d.who, jingle: "reunion", flash: ["#ffffff", 0.8, 1.0], slow: [0, 0.5, 0.35],
      // (the circle stays on the open side: his fist was stuck in a trunk right next to him)
      shots: [{ dur: 3.4, cam: orbit(() => wp(d.who).lerp(env.P.pos, 0.5), { r: 5.5, h: 2.4, lookH: 1, a0: -0.5, sweep: 1.0, away: d.trunk }) }],
      cues: [[0.2, () => env.Particles.spawn(at(d.who, 1), 0xd8b0ff, 50, 5)], [0.8, () => env.Characters.cheer()]] }),
    cure: (d) => ({ jingle: "cure", shift: 4 * (d.n || 0) }),
    // a rescue the level already films: the tune of being together again, and the friends cheer
    reunion: (d) => ({ jingle: d.ape ? "reunion_ape" : "reunion", cheer: true }),
    // the cart reached the big ape: he props the roof with a spare beam, raises his arms, smashes the rubble
    // (the level's own timeline: rubble at 4.6 s, "DK joins" at 5.0 s)
    apeRescue: (d) => ({ dur: 5.3, lock: true, bars: true, look: d.who, lookH: 2, jingle: "solve",
      // (inside the mine the level knows where a camera fits: d.frames are its framings, roof, beam, roar, rubble)
      shots: [{ dur: 2.4, cam: fixed(d.frames[0], 0.15) }, { dur: 1.2, cam: fixed(d.frames[1], 0.1) }, { dur: 1.7, cam: fixed(d.frames[2], 0.05) }],
      cues: [[3.3, () => jingle("reunion_ape")], [3.4, () => env.Characters.cheer()], [4.6, () => overlay.flash("#ffe6b0", 0.35, 0.5)]] }),
    // a friend out of a cage: a quick look at him, and his tune (each one a step higher)
    friendFree: (d) => ({ dur: 1.7, lock: true, look: d.who, jingle: "friend", shift: [0, 2, 4, 7][d.n || 0], cheer: true,
      shots: [{ dur: 1.7, cam: over(d.who, { back: 6, h: 2.8, side: 1.6, lookH: 1, mix: 0.8 }) }] }),
    power: () => ({ jingle: "power", cheer: true }),
    finale: () => ({ jingle: "finale", cheer: true })
  };
  // with ?fx=-drama: the old single sound for each moment
  const FALLBACK = { launch: "launch", gate: "gate", solve: "gate", reunion: "victory", apeRescue: "gate", friendFree: "victory",
    heroCured: "victory", power: "victory", finale: "victory", villain: "roar" };

  let cur = null, clockT = 0, shieldUntil = 0;
  let hand = null;             // when a scene hands back: the point the follow camera turns to face (null: it stays as it is)
  let fast = false;            // the QA scripts of the levels: every scene cuts to its end at once (tools/harness.js)
  let falls = {};              // how many times the hero went down on each star (the fall scene gets shorter)
  const SKIP_AFTER = 0.5;      // a new press skips a scene from this many seconds in (#44)
  const queue = [];
  const cam = { on: false, pos: new V3(), look: new V3(), fromPos: new V3(), fromLook: new V3(), ix: -1, sw: 0, blendOut: 1.1 };

  // instant effects at the start of a scene (or the whole of a scene with no length)
  function begin(sc) {
    if (sc.jingle) jingle(sc.jingle, { shift: sc.shift });
    if (sc.flash) overlay.flash(sc.flash[0], sc.flash[1], sc.flash[2]);
    if (sc.title) overlay.title(sc.title[0], sc.title[1], 2600);
    if (sc.cheer) env.Characters.cheer();
  }
  function start(sc) {
    cur = sc; sc.t = 0; sc.fired = 0;
    sc.cues = (sc.cues || []).slice().sort((a, b) => a[0] - b[0]);
    begin(sc);
    overlay.bars(!!sc.bars);
    overlay.tint(sc.tint ? sc.tint[0] : null, sc.tint && sc.tint[1]);
    // the first shot starts from wherever the camera is now (a follow camera or a level's own shot)
    if (sc.shots) { const n = env.camNow(); cam.fromPos.copy(cam.on ? cam.pos : n.pos); cam.fromLook.copy(cam.on ? cam.look : n.look); cam.ix = -1; cam.sw = 0; }
    else cam.on = false;
    if (fast) { cam.on = false; end(); }
  }
  function end() {
    const sc = cur;
    if (!sc) return;
    cur = null;
    while (sc.fired < sc.cues.length) { const c = sc.cues[sc.fired++]; if (c[2]) c[1](sc); }   // cues that must run even when cut short
    if (sc.then) sc.then();
    if (!fast) shieldUntil = clockT + 0.5;
    // the follow camera faces what the scene showed (where to go next), unless the scene keeps it (the landing, a fall)
    hand = sc.face === "keep" || !sc.look ? null : at(sc.look, 0);
    cam.blendOut = sc.blendOut === undefined ? 1.1 : sc.blendOut;
    if (queue.length) { start(queue.shift()); return; }
    cam.on = false;
    overlay.bars(false);
    if (sc.tint) overlay.tint(null);
  }
  function camera(sc, dt) {
    if (!sc.shots) { cam.on = false; return; }
    let acc = 0, ix = sc.shots.length - 1;
    for (let i = 0; i < sc.shots.length; i++) { if (sc.t < acc + sc.shots[i].dur) { ix = i; break; } acc += sc.shots[i].dur; }
    if (ix === sc.shots.length - 1) acc = sc.shots.slice(0, ix).reduce((a, s) => a + s.dur, 0);
    const sh = sc.shots[ix], k = clamp((sc.t - acc) / sh.dur, 0, 1), want = sh.cam(k, sc.t - acc);
    if (!want) return;
    if (ix !== cam.ix) {                     // a new shot: blend over from where the last one was (a cut jumps)
      if (cam.ix >= 0) { cam.fromPos.copy(cam.pos); cam.fromLook.copy(cam.look); }
      cam.ix = ix; cam.sw = sh.cut ? 1 : 0;
    }
    cam.sw = Math.min(1, cam.sw + dt / (sh.ease || 0.7));
    const e = smooth(0, 1, cam.sw);
    cam.pos.lerpVectors(cam.fromPos, want.pos, e);
    cam.look.lerpVectors(cam.fromLook, want.look, e);
    cam.on = true;
  }

  return {
    SCORES, SCENES, jingle, overlay, length,
    shots: { over, close, orbit, crane, above, fixed },     // the shot builders (for tuning a framing from the console)
    // how many seconds before the landing the star's tune starts: on star 2 all of it, so that it is over
    // when the song's knocks begin; elsewhere the lantern signal plays in the air and its answer on the ground
    approachLead(theme) { return theme === "mines" ? length("arrive_mines") + 0.15 : 1.3; },
    attach(e) { env = e; buildUi(); },
    get enabled() { return !!FX.drama; },
    // a moment happened: play its scene (or the old sound with ?fx=-drama). Returns true if a scene took it.
    cue(name, data) {
      data = data || {};
      if (!FX.drama || !SCENES[name]) {
        const fb = FALLBACK[name];
        if (fb && env && env.Audio[fb]) env.Audio[fb]();
        if (data.then) data.then();
        return false;
      }
      const sc = SCENES[name](data);
      sc.name = name;
      stats.scenes.push(name);
      if (!sc.dur) { begin(sc); return true; }
      if (cur && !sc.now) { if (queue.length < 3) queue.push(sc); return true; }
      if (cur) { const old = cur; cur = null; queue.length = 0; while (old.fired < old.cues.length) { const c = old.cues[old.fired++]; if (c[2]) c[1](old); } if (old.then) old.then(); }
      start(sc);
      return true;
    },
    update(dt) {
      clockT += dt;
      const sc = cur;
      if (!sc) return;
      sc.t += dt;
      while (sc.fired < sc.cues.length && sc.cues[sc.fired][0] <= sc.t) sc.cues[sc.fired++][1](sc);
      if (sc.tick) sc.tick(sc.t, sc, dt);
      camera(sc, dt);
      if (sc.t >= sc.dur) end();
      ui.skip.classList.toggle("show", !!(cur && cur.lock && cur.t >= SKIP_AFTER));
    },
    // a new press of jump or punch, a tap or a click during a scene (index.html): after half a second it ends
    // this scene only; one waiting in the queue still plays (the gate after a rescue shows where to go)
    wantSkip() {
      if (!cur || !cur.lock || cur.t < SKIP_AFTER) return false;
      stats.skipped = (stats.skipped || 0) + 1;
      end();
      if (!cur) ui.skip.classList.remove("show");
      return true;
    },
    // slow motion (#45): how fast the game's own time runs now. A scene's slow: [t0, t1, scale] eases in over
    // 0.08 s from t0 and back out over 0.25 s from t1. The game (physics, the level, characters, particles)
    // takes dt * timeScale(); the scene's clock, the camera and the music keep the real dt, so the scene does
    // not get longer and the camera keeps moving. 1 without a scene, in the level checks (fast) and in step().
    timeScale() {
      if (!cur || !cur.slow || fast) return 1;
      const [a, b, s] = cur.slow, w = smooth(a, a + 0.08, cur.t) * (1 - smooth(b, b + 0.25, cur.t));
      return Math.max(0.05, 1 - (1 - s) * w);
    },
    // the camera of the running scene, for updateCameraFollow (null when there is none)
    shot() { return cam.on && cur ? { pos: cam.pos, look: cam.look, kind: "drama:" + cur.name, blendIn: 0, blendOut: cam.blendOut } : null; },
    get blendOut() { return cam.blendOut; },
    handoff() { return hand; },
    locked() { return !!(cur && cur.lock); },
    // the hero cannot be hurt during a scene and for half a second after it
    shield() { return !!cur || clockT < shieldUntil; },
    // where the characters (and the hero) look during a scene
    lookTarget() { return cur && cur.look ? at(cur.look, cur.lookH === undefined ? 1.2 : cur.lookH) : null; },
    // how loud the songs may be while a tune plays (js/music.js and the arpeggio)
    duck() {
      const c = env && env.Audio.ctx;
      if (!c) return 1;
      const t = c.currentTime;
      return curJ && t < curJ.end ? 0.2 : (t < stingEnd ? 0.6 : 1);
    },
    reset() { cur = null; queue.length = 0; cam.on = false; shieldUntil = 0; falls = {}; overlay.clear(); },
    // cut the running scene (and the ones waiting) short: what must happen at its end still happens
    skip() { queue.length = 0; if (cur) end(); },
    get fast() { return fast; }, set fast(v) { fast = !!v; if (fast) this.skip(); },
    get active() { return cur ? cur.name : null; },
    get tune() { return cur ? cur.jingle || null : null; },
    get time() { return cur ? cur.t : 0; },
    stats
  };
})();
