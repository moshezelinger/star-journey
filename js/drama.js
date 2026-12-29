"use strict";

// Story timing is driven by the game clock. The synthesizer uses the audio clock so
// notes keep their rhythm even if a frame takes longer to draw.
const Drama = (() => {
  // [MIDI root, voice, [start, interval, length] ...]. The lantern signal is
  // one long note followed by two short notes. Different intervals change its mood.
  const scores = {
    launch: [59, "triangle", [[0, 0, .32], [.36, 5, .13], [.52, 9, .15], [.7, 14, .51]]],
    wind: [64, "sine", [[0, 0, .28], [.32, 7, .12], [.48, 12, .18]]],
    mines: [50, "triangle", [[0, 0, .28], [.32, 7, .14], [.48, 12, .28]]],
    swamp: [55, "sine", [[0, 0, .26], [.3, 3, .12], [.47, 10, .24]]],
    furnace: [45, "triangle", [[0, 0, .32], [.36, 3, .12], [.52, 7, .21], [.72, 12, .34]]],
    pop: [65, "triangle", [[0, 0, .095], [.07, 7, .115]]],
    heart: [67, "sine", [[0, 0, .13], [.11, 4, .12], [.21, 9, .15]]],
    power: [64, "triangle", [[0, 0, .2], [.21, 4, .14], [.37, 9, .16], [.55, 12, .46]]],
    solve: [67, "sine", [[0, 0, .18], [.19, 4, .14], [.34, 9, .37]]],
    wrong: [56, "sine", [[0, 0, .12], [.14, -4, .24]]],
    gate: [62, "triangle", [[0, 0, .32], [.35, 7, .13], [.51, 11, .13], [.68, 16, .51]]],
    reunion: [60, "sine", [[0, 0, .3], [.34, 4, .14], [.51, 7, .13], [.68, 12, .5], [.68, 4, .45]]],
    villain: [53, "triangle", [[0, 0, .23], [.25, 6, .14], [.43, 2, .13], [.6, -3, .41]]],
    tension: [50, "sine", [[0, 0, .34], [.22, 1, .31], [.56, 6, .45]]],
    bossFall: [54, "sine", [[0, 0, .27], [.23, -4, .26], [.45, -9, .34], [.72, -16, .53]]],
    danger: [51, "triangle", [[0, 0, .28], [.32, 6, .12], [.48, 3, .14], [.66, -5, .4]]],
    curse: [57, "triangle", [[0, 0, .28], [.03, 1, .25], [.33, -3, .12], [.49, -6, .46]]],
    heal: [65, "sine", [[0, 0, .24], [.25, 3, .13], [.42, 8, .13], [.58, 12, .38]]],
    boss: [43, "triangle", [[0, 0, .38], [.04, 7, .32], [.4, 1, .16], [.58, 6, .16], [.76, 3, .65]]],
    win: [58, "triangle", [[0, 0, .31], [.35, 4, .16], [.53, 7, .14], [.7, 12, .56], [.7, 7, .5]]],
    fall: [57, "sine", [[0, 0, .27], [.28, -5, .16], [.46, -9, .49]]],
    fallShort: [57, "sine", [[0, -9, .49]]],
    home: [61, "sine", [[0, 0, .35], [.38, 5, .14], [.56, 9, .14], [.76, 12, .66], [.76, 4, .61]]]
  };
  const overlay = document.getElementById("storyCue");
  const label = document.getElementById("storyCueLabel");
  const title = document.getElementById("storyCueTitle");
  const skip = document.getElementById("storyCueSkip");
  const flashLayer = document.getElementById("storyCueFlash");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const palette = {
    gold: "#ffd794", blue: "#92eaff", violet: "#c99bff",
    warm: "#ffa388", green: "#9df4cb", white: "#ffffff"
  };
  const queue = [];
  const SKIP_DELAY = 0.5;
  let current = null, lastCue = null, flashLeft = 0, flashDuration = 0;
  let phrase = null;
  const timbres = new WeakMap();

  function waves(ctx) {
    if (!timbres.has(ctx)) {
      const wave = harmonics => ctx.createPeriodicWave(new Float32Array(harmonics.length), new Float32Array(harmonics));
      timbres.set(ctx, {
        sine: wave([0, 1, .16, .08, .04]),
        triangle: wave([0, 1, .24, .15, .04])
      });
    }
    return timbres.get(ctx);
  }

  function stopScore() {
    if (!phrase) return;
    const { bus, voices, ctx } = phrase;
    phrase = null;
    const now = ctx.currentTime;
    bus.gain.setTargetAtTime(0, now, .012);
    for (const voice of voices) voice.stop(now + .06);
  }

  function sound(id, audio) {
    if (!FX.drama || !scores[id]) return false;
    lastCue = id;
    if (!audio.ctx || !audio.on) return true;
    const stinger = id === "pop" || id === "heart";
    if (!stinger) stopScore();
    const ctx = audio.ctx, at = ctx.currentTime + .015;
    const bus = ctx.createGain(), voices = [];
    const [root, shape, notes] = scores[id];
    const echo = ctx.createDelay(.25), wet = ctx.createGain();
    echo.delayTime.value = .16;
    wet.gain.value = .15;
    let end = at;
    bus.connect(audio.master);
    bus.connect(echo); echo.connect(wet); wet.connect(audio.master);
    for (const [offset, interval, length] of notes) {
      const voice = ctx.createOscillator(), envelope = ctx.createGain();
      const when = at + offset;
      voice.setPeriodicWave(waves(ctx)[shape]);
      voice.frequency.value = 440 * Math.pow(2, (root + interval - 69) / 12);
      envelope.gain.setValueAtTime(.0001, when);
      envelope.gain.exponentialRampToValueAtTime(shape === "sine" ? .18 : .12, when + .025);
      envelope.gain.exponentialRampToValueAtTime(.0001, when + length);
      voice.connect(envelope); envelope.connect(bus);
      voice.start(when); voice.stop(when + length + .025);
      voice.onended = () => {
        voices.splice(voices.indexOf(voice), 1);
        voice.disconnect(); envelope.disconnect();
        if (!voices.length) {
          bus.disconnect();
          // The delay drains on its own. Disconnected nodes can be collected after the tail.
        }
      };
      voices.push(voice);
      end = Math.max(end, when + length);
    }
    if (!stinger) phrase = { bus, voices, end: end + .16, ctx };
    return true;
  }

  function pulse(color, duration = .56) {
    if (!FX.drama || motion.matches) return;
    flashDuration = flashLeft = duration;
    flashLayer.style.setProperty("--cue-color", palette[color]);
    flashLayer.style.opacity = ".56";
  }

  function begin(scene) {
    current = scene;
    const { color, heading, text, audio, score } = scene;
    overlay.style.setProperty("--cue-color", palette[color || "gold"]);
    label.textContent = heading || "";
    title.textContent = text || "";
    skip.hidden = true;
    overlay.classList.add("active");
    document.body.classList.add("story-playing");
    sound(score, audio);
    if (scene.flash) pulse(scene.flash === true ? color || "gold" : scene.flash);
    if (scene.start) scene.start();
  }

  function play(id, audio, options) {
    if (!FX.drama) return false;
    const scene = { id, audio, score: id, time: 0, duration: 1.25, ...options };
    if (current) queue.push(scene);
    else begin(scene);
    return true;
  }

  function end(skipped) {
    const scene = current;
    current = null;
    if (skipped) stopScore();
    if (scene.finish) scene.finish();
    if (current) return;
    if (queue.length) begin(queue.shift());
    else hideOverlay();
  }

  function tick(dt) {
    if (flashLeft > 0) {
      flashLeft = Math.max(0, flashLeft - dt);
      flashLayer.style.opacity = String(.56 * (flashLeft / flashDuration) ** 2);
    }
    if (current) {
      current.time += dt;
      skip.hidden = current.time < SKIP_DELAY;
      if (current.caption) {
        const text = current.caption(current.time);
        if (title.textContent !== text) title.textContent = text;
      }
      if (current.progress) current.progress(Math.min(1, current.time / current.duration), current.time, dt);
      if (current.time >= current.duration || current.complete?.()) end(false);
    }
  }

  function hideOverlay() {
    overlay.classList.remove("active");
    document.body.classList.remove("story-playing");
    skip.hidden = true;
  }

  function clear() {
    current = null;
    queue.length = 0;
    lastCue = null;
    hideOverlay();
    flashLeft = 0;
    flashLayer.style.opacity = "0";
    stopScore();
  }

  function dismiss() {
    if (current && current.time >= SKIP_DELAY) end(true);
  }
  // a tap, Space or Enter: a scene that talks (index.html, talkScene) goes on to its next line;
  // any other scene is skipped, as before. Escape and the Skip button always skip (dismiss).
  function advance() {
    if (current && current.next) { if (current.time >= SKIP_DELAY) current.next(); }
    else dismiss();
  }
  skip.addEventListener("click", dismiss);

  function timeScale() {
    if (!current?.slow) return 1;
    if (typeof current.slow === "function") return current.slow(current.time);   // a scene with more than one slow part
    const [hold, scale] = current.slow;
    const enter = THREE.MathUtils.smoothstep(current.time, 0, 0.08);
    const leave = THREE.MathUtils.smoothstep(current.time, hold, hold + 0.25);
    return 1 - (1 - scale) * enter * (1 - leave);
  }

  return {
    play, sound, pulse, tick, clear, dismiss, advance, stopScore, timeScale,
    get locked() { return !!current; },
    get talking() { return !!(current && current.next); },
    get pauseWorld() { return !!(current && current.pauseWorld); },
    get alive() { return !!(current && current.alive); },            // a scene where the hero, in the picture, stands and breathes
    get id() { return current && current.id; },
    get lastCue() { return lastCue; },
    get shot() {
      if (!current || !current.frame) return null;
      const shot = current.frame(motion.matches ? .5 : current.time / current.duration, current.time, motion.matches);
      return shot && { ...shot, kind: "story-" + current.id };
    },
    get ducking() { return !!phrase && phrase.ctx.currentTime < phrase.end; }
  };
})();
