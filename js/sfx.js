/* Procedural sound effects for Star Journey. Recipes are designed as layers of
   physical events: contact, resonating body, and the material that trails it. */
"use strict";
const GameSfx = (() => {
  // [resonance, weight, contact band, contact tail, texture band]
  const surfaces = {
    grass: [96, 0.11, 680, 0.10, 3100],
    dirt:  [113, 0.16, 790, 0.085, 1820],
    rock:  [168, 0.19, 1300, 0.065, 3600],
    mud:   [80, 0.17, 370, 0.16, 640],
    wood:  [185, 0.22, 930, 0.085, 2200],
    ash:   [94, 0.13, 550, 0.13, 2530]
  };
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const loops = {
    rockRoll: { band: 340, rate: 0.78, strength: 0.27, pulse: 9 },
    cartRoll: { band: 740, rate: 1.1, strength: 0.20, pulse: 11, tick: true },
    scrape: { band: 260, rate: 0.6, strength: 0.24, pulse: 5 },          // something heavy pushed over the ground (js/press.js)
    mill: { band: 540, rate: 0.7, strength: 0.14, pulse: 3, tick: true },
    gust: { band: 620, rate: 0.85, strength: 0.24, pulse: 1.3 }   // the bridge gusts (issue #134): a rush of air that swells
  };
  function create(ctx, output) {
    let voices = 0;
    const running = new Map();
    let listener = null, right = null, cave = 0;
    const convolver = ctx.createConvolver();
    const wet = ctx.createGain();
    wet.gain.value = 0.19;
    convolver.connect(wet).connect(output);

    const len = Math.floor(ctx.sampleRate * 1.9);
    const noise = ctx.createBuffer(1, len, ctx.sampleRate);
    let seed = 14351;
    function rnd() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    const samples = noise.getChannelData(0);
    for (let i = 0; i < len; i++) samples[i] = rnd() * 2 - 1;
    const ir = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 0.8), ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);
      for (let i = 0; i < data.length; i++) {
        const t = i / ctx.sampleRate;
        if (t > 0.019) data[i] = (rnd() * 2 - 1) * Math.exp(-t * 8.5);
      }
    }
    convolver.buffer = ir;

    function perspective(pos) {
      if (!pos || !listener) return [1, 0];
      const x = pos.x - listener.x, y = pos.y - listener.y, z = pos.z - listener.z;
      const r = Math.hypot(x, y, z);
      const pan = right && r > 0.5 ? clamp((x * right.x + y * right.y + z * right.z) / Math.max(r, 3), -0.9, 0.9) : 0;
      return [1 / (1 + (r / 10) ** 2), pan];
    }
    function route(volume, pan) {
      const gain = ctx.createGain();
      gain.gain.value = volume;
      const stereo = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      const bus = stereo ? gain.connect(stereo) : gain;
      if (stereo) stereo.pan.value = pan;
      const send = ctx.createGain();
      send.gain.value = 0.19 + cave * 0.51;
      bus.connect(output); bus.connect(send).connect(convolver);
      return { gain, stereo, send, disconnect() { gain.disconnect(); if (stereo) stereo.disconnect(); send.disconnect(); } };
    }
    function play(name, options = {}) {
      const [volume, pan] = perspective(options.pos);
      if (volume < 0.036 || voices >= 16) return;
      const t0 = ctx.currentTime + (options.delay || 0);
      const mass = clamp(options.mass || 1, 0.55, 3.2);
      const size = Math.sqrt(mass);
      const force = clamp(options.force ?? 0.75, 0.12, 1.45);
      const mat = surfaces[options.surface] || surfaces.rock;
      const voice = route(volume, pan);
      voices++;
      let left = 0;
      const start = (src, t, stop, offset) => {
        left++;
        src.onended = () => {
          src.disconnect();
          if (--left === 0) { voice.disconnect(); voices--; }
        };
        if (offset === undefined) src.start(t);
        else src.start(t, offset);
        src.stop(stop);
      };
      function layer(src, d, amp, delay, attack, filter) {
        const t = t0 + delay, g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0002, amp), t + attack);
        g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        if (filter) src.connect(filter).connect(g);
        else src.connect(g);
        g.connect(voice.gain);
        return t;
      }
      function tone(hz, to, d, amp, delay = 0, type = "sine", attack = 0.008) {
        const o = ctx.createOscillator();
        o.type = type;
        const t = layer(o, d, amp, delay, attack);
        o.frequency.setValueAtTime(hz, t);
        o.frequency.exponentialRampToValueAtTime(to, t + d);
        start(o, t, t + d + 0.01);
      }
      function grit(hz, to, d, amp, delay = 0, q = 0.85, attack = 0.007) {
        const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
        src.buffer = noise; src.loop = true;
        filter.type = "bandpass"; filter.Q.value = q;
        const t = layer(src, d, amp, delay, attack, filter);
        filter.frequency.setValueAtTime(hz, t);
        filter.frequency.exponentialRampToValueAtTime(to, t + d);
        start(src, t, t + d + 0.01, rnd() * 0.85);
      }
      function contact(scale, tail) {
        const [base, body, band, decay, detail] = mat;
        const p = (0.92 + rnd() * 0.18) / size;
        const v = force * scale * size;
        tone(base * p, base * 0.58 * p, 0.09 * tail * size, body * v);
        grit(band * p, band * 0.52 * p, decay * tail * size, 0.58 * v);
        grit(detail * p, detail * 0.64 * p, decay * 1.05 * tail, 0.26 * v, 0.018, 1.5);
        if (options.surface === "wood") tone(375 * p, 360 * p, 0.12 * tail, 0.08 * v, 0, "triangle");
        if (options.surface === "mud") grit(780 * p, 165 * p, 0.14 * tail, 0.32 * v, 0.032, 4);
      }
      switch (name) {
        case "step": contact(0.57, 1); break;
        case "land": contact(0.9, 1.28); break;
        case "swish":
          grit(780, 420, options.duration || 0.1, force * 0.35, 0, 0.9);
          break;
        // the Power Punch: a rising wind-up while the button is held, a bright
        // ping when it is ready, a heavy whoosh on release and a dry air crack at contact
        case "punchCharge": {
          const d = clamp(options.duration || 0.35, 0.12, 0.6);
          grit(260, 1500, d + 0.12, 0.30, 0, 3.2, d * 0.7);
          tone(110, 230, d + 0.1, 0.11, 0, "sawtooth", d * 0.6);
          break;
        }
        case "punchReady":
          tone(1180, 1560, 0.16, 0.10, 0, "triangle", 0.006);
          tone(1760, 1770, 0.22, 0.05, 0.035, "sine", 0.006);
          break;
        case "punchRelease":
          grit(420 + 200 * force, 1900, 0.10 + 0.12 * force, 0.45 * force, 0, 1.1, 0.03);
          tone(170, 60, 0.12 + 0.16 * force, 0.18 * force, 0.01, "triangle", 0.02);
          break;
        // the slow-motion knockout (issue #90): a deep, long impact, as if heard slowed down
        case "slowHit":
          tone(64, 26, 1.1, 0.42, 0, "sine", 0.004);
          grit(560, 95, 0.95, 0.5, 0, 0.9, 0.004);
          grit(2300, 520, 0.3, 0.26, 0.012, 1.2, 0.002);
          tone(132, 70, 0.7, 0.12, 0.02, "triangle", 0.01);
          break;
        // two palms meet (js/mates.js)
        case "clap":
          grit(1750, 1150, 0.055, 0.62 * force, 0, 1.1, 0.002);
          grit(3300, 2100, 0.03, 0.3 * force, 0.003, 1.3, 0.001);
          tone(410, 240, 0.05, 0.12 * force, 0, "triangle", 0.002);
          break;
        case "punchSnap":
          grit(2600, 900, 0.07, 0.5 * force, 0, 1.4, 0.002);
          tone(92, 48, 0.16, 0.26 * force, 0, "sine", 0.003);
          break;
        case "jump":
          grit(320, 1050, 0.18, 0.29, 0, 1.4, 0.025);
          tone(190, 290, 0.12, 0.12, 0, "sine", 0.028);
          break;
        case "wall":
        case "shatter":
          contact(name === "wall" ? 0.68 : 0.97, 1.25);
          grit(1850, 420, 0.17, 0.36 * force, 0.023);
          if (name === "shatter") grit(2520, 950, 0.23, 0.52 * force, 0.067);
          break;
        case "hurt":
          tone(106, 53, 0.24, 0.34);
          grit(1320, 350, 0.19, 0.67);
          grit(940, 470, 0.27, 0.26, 0.018, 6);
          tone(245, 119, 0.29, 0.13, 0.021, "triangle", 0.035);
          break;
        case "lever":
          grit(1050, 480, 0.2, 0.41, 0, 2.5, 0.016);
          tone(490, 455, 0.11, 0.14, 0.027, "triangle");
          grit(2350, 560, 0.08, 0.61, 0.125);
          tone(150, 102, 0.15, 0.21, 0.123);
          break;
        case "rail":
        case "creak":
          grit(name === "rail" ? 1930 : 690, 480, 0.11, force * 0.35, 0, 2.2);
          tone(name === "rail" ? 315 : 138, 125, 0.12, force * 0.11, 0, "triangle");
          break;
        case "metalCrash":
          tone(83, 41, 0.36, 0.34);
          for (const [h, v] of [[233, 0.16], [630, 0.10], [1481, 0.055]]) tone(h, h * 0.96, 0.38, v);
          grit(2380, 750, 0.39, 0.70);
          grit(770, 255, 0.19, 0.49, 0.14);
          break;
        case "fireWindup":
          grit(210, 1470, 0.65, 0.51, 0, 1.2, 0.27);
          tone(56, 79, 0.62, 0.16, 0, "triangle", 0.17);
          break;
        case "fire":
          grit(450, 135, options.duration || 0.65, 0.74 * force, 0, 1.25, 0.05);
          grit(1900, 490, (options.duration || 0.65) * 0.8, 0.52 * force, 0.023, 0.8, 0.055);
          tone(83, 39, 0.26, 0.24 * force);
          break;
        case "roar":
          tone(69, 43, 0.86, 0.21, 0, "triangle", 0.075);
          grit(285, 145, 0.86, 0.68, 0, 2.8, 0.075);
          grit(870, 280, 0.60, 0.46, 0.035, 3.5, 0.06);
          tone(151, 96, 0.61, 0.084, 0.025, "triangle", 0.041);
          break;
        case "stomp":
          tone(79, 36, 0.43, 0.39 * force);
          grit(385, 148, 0.35, 0.76 * force);
          grit(1510, 560, 0.29, 0.43 * force, 0.042, 1.5);
          break;
        case "stoneCrack":
          tone(104, 47, 0.30, 0.32 * force);
          grit(1060, 360, 0.32, 0.78 * force, 0, 1.35);
          grit(2680, 730, 0.23, 0.42 * force, 0.052, 1.4);
          break;
      }
      if (left === 0) { voice.disconnect(); voices--; }
    }
    function stop(name) {
      const voice = running.get(name);
      if (!voice) return;
      running.delete(name);
      const t = ctx.currentTime;
      voice.route.gain.gain.setTargetAtTime(0, t, 0.035);
      voice.src.stop(t + 0.22);
    }
    function moveLoop(name, speed, pos) {
      const spec = loops[name];
      if (!spec) return;
      const [volume, pan] = perspective(pos);
      if (speed <= 0.04 || volume < 0.055) return stop(name);
      const t = ctx.currentTime;
      let voice = running.get(name);
      if (!voice) {
        const src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), pulse = ctx.createOscillator(), depth = ctx.createGain();
        const shake = ctx.createGain(), bus = route(0, pan);
        src.buffer = noise; src.loop = true;
        bp.type = "bandpass"; bp.frequency.value = spec.band; bp.Q.value = 0.9;
        shake.gain.value = 0.68; depth.gain.value = 0.26;
        pulse.connect(depth).connect(shake.gain);
        src.connect(bp).connect(shake).connect(bus.gain);
        pulse.start(); src.start(t, rnd() * 0.7);
        src.onended = () => { pulse.stop(); pulse.disconnect(); depth.disconnect(); src.disconnect(); bp.disconnect(); shake.disconnect(); bus.disconnect(); };
        voice = { src, bp, pulse, route: bus, nextTick: t };
        running.set(name, voice);
      }
      const k = clamp(speed, 0, 1.4);
      voice.route.gain.gain.setTargetAtTime(volume * spec.strength * Math.min(1, k), t, 0.055);
      if (voice.route.stereo) voice.route.stereo.pan.setTargetAtTime(pan, t, 0.06);
      voice.route.send.gain.setTargetAtTime(0.19 + cave * 0.51, t, 0.08);
      voice.src.playbackRate.setTargetAtTime(spec.rate * (0.54 + 0.46 * k), t, 0.08);
      voice.bp.frequency.setTargetAtTime(spec.band * (0.72 + k * 0.48), t, 0.08);
      voice.pulse.frequency.setTargetAtTime(spec.pulse * (0.45 + k * 0.55), t, 0.08);
      if (spec.tick && t >= voice.nextTick) {
        play(name === "mill" ? "creak" : "rail", { pos, force: 0.28 + 0.42 * k });
        voice.nextTick = t + (name === "mill" ? 0.78 : 0.43) / (0.4 + k);
      }
    }
    return {
      play, moveLoop,
      setListener(pos, cameraRight, mine) { listener = pos; right = cameraRight; cave = mine; },
      stopLoops() { for (const name of running.keys()) stop(name); }
    };
  }

  function output(ctx) {
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -13;
    limiter.knee.value = 12;
    limiter.ratio.value = 7;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.14;
    const gain = ctx.createGain();
    gain.gain.value = 0.78;
    limiter.connect(gain).connect(ctx.destination);
    return limiter;
  }

  return { create, output };
})();
