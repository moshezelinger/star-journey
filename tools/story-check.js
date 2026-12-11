"use strict";
// The story scenes (js/story.js, issue #31): the opening on the Home Star and the homecoming.
// Drives both scenes with window.__dbg.step, checks what is on screen at the key moments and the
// draw calls and triangles of each frame.
//   node tools/story-check.js            -> checks only
//   node tools/story-check.js --shots    -> also writes tools/out/story-*.png
const H = require("./harness");

(async () => {
  const shots = process.argv.includes("--shots");
  const h = await H.open({ play: false });
  const { page } = h;
  const c = H.checker("story");
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const frame = () => ev(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  const shot = async (name) => { await frame(); if (shots) await h.shot("story-" + name); };
  // step the scene to time t (seconds), render, and read the frame's cost
  const at = async (t) => {
    await ev(t => { const d = window.__dbg; for (let i = 0; i < 60 * 80 && d.story.t < t && d.state === "STORY"; i++) { if (d.Story.waiting) d.Story.next(); d.step(1); } }, t);
    await frame();
    return ev(() => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles }));
  };
  // the same in real seconds of the scene (the lines and the narrator run on real time; the scene
  // code runs on script time through the pace map, js/story.js PACE)
  const atReal = async (t) => {
    await ev(t => { const d = window.__dbg; for (let i = 0; i < 60 * 80 && d.Story.debug.real < t && d.state === "STORY"; i++) { if (d.Story.waiting) d.Story.next(); d.step(1); } }, t);
    await frame();
  };
  // n frames, pressing Next whenever the scene waits for it (a reader who reads at once)
  const stepAuto = n => ev(n => { const d = window.__dbg; for (let i = 0; i < n; i++) { if (d.state === "STORY" && d.Story.waiting) d.Story.next(); d.step(1); } }, n);
  const costs = {};
  // the speech bubble (js/dialogue.js): who speaks, how much is typed, and where it is on screen
  const bubble = () => ev(() => { const D = window.__dbg.Dialogue.debug, r = D.rect();
    return { line: D.line, blips: D.blips, rect: r && { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }, W: innerWidth, H: innerHeight }; });
  const inside = b => b.rect && b.rect.x >= 0 && b.rect.y >= 0 && b.rect.x + b.rect.w <= b.W && b.rect.y + b.rect.h <= b.H;
  // a character's head on screen (pixels)
  const headAt = (who) => ev((who) => { const d = window.__dbg, o = d.Story.debug.cast[who];
    const p = new THREE.Vector3(); o.updateWorldMatrix(true, false); camera.updateMatrixWorld(); o.localToWorld(p.set(0, d.Dialogue.VOICES[who].head, 0)).project(camera);
    return { x: Math.round((p.x + 1) / 2 * innerWidth), y: Math.round((1 - p.y) / 2 * innerHeight) }; }, who);
  // where each friend is, against his place by the house (in units)
  const offSpot = () => ev(() => {
    const S = window.__dbg.Story.debug, out = {};
    const spots = { brother: [-1.7, 0.9], ape: [-3.9, -0.6], dino: [3.3, 0.1], toad: [1.6, 1.2] };
    for (const k in spots) {
      const p = new THREE.Vector3(); S.cast[k].getWorldPosition(p);
      out[k] = { off: +p.distanceTo(S.surf(spots[k][0], spots[k][1], 0)).toFixed(2), visible: S.cast[k].visible };
    }
    return out;
  });

  await page.waitForFunction(() => window.__dbg && window.__dbg.state === "MENU");
  // first a browser without speech: the typing beeps are the voices (js/dialogue.js)
  await ev(() => { Object.defineProperty(window, "speechSynthesis", { configurable: true, value: null }); });
  await page.click("#playBtn");
  await page.waitForFunction(() => window.__dbg.state === "STORY");
  await ev(() => { window.__dbg.pause = true; });
  try { await page.waitForFunction(() => window.__dbg.ready, null, { timeout: 20000 }); } catch (e) { h.errors.push("hero GLB did not report ready"); }

  // ---- the opening ----
  let r = await ev(() => ({ kind: window.__dbg.story.kind, skip: document.getElementById("skip").classList.contains("on"),
    hud: document.getElementById("hud").classList.contains("on"), song: Music.wanted }));
  c.ok("Play starts the opening, with the skip label and no HUD", r.kind === "intro" && r.skip && !r.hud, r);
  c.ok("The Lantern Signal plays through the opening", r.song === "lantern", r);

  costs.space = await at(1.5);
  await shot("1-space");
  // the brother speaks: his line is typed letter by letter, in his voice, in a bubble over his head
  await atReal(5.9);
  const b1 = await bubble();
  await atReal(6.6);
  const b2 = await bubble();
  c.ok("a speech bubble with the brother's name types his line letter by letter", b1.line && b1.line.name === "לואיג׳י" && b2.line && b2.line.who === "brother" &&
    b1.line.shown.length > 0 && b2.line.shown.length > b1.line.shown.length && b2.line.text.startsWith(b2.line.shown), { first: b1.line, then: b2.line });
  c.ok("without speech in the browser, each typed letter beeps in his voice", b2.blips > b1.blips, { before: b1.blips, after: b2.blips });
  let hd = await headAt("brother");
  c.ok("the bubble is on screen, just over his head", inside(b2) && b2.rect.y + b2.rect.h < hd.y && b2.rect.y + b2.rect.h > hd.y - 80 && hd.x > b2.rect.x && hd.x < b2.rect.x + b2.rect.w, { rect: b2.rect, head: hd });
  await shot("2a-speech");
  costs.village = await at(7);
  r = await offSpot();
  c.ok("the four friends stand at their places by the house", Object.values(r).every(f => f.off < 0.05 && f.visible), r);
  r = await ev(() => { const S = window.__dbg.Story.debug, p = window.__dbg.P.pos; return +p.distanceTo(S.surf(0, 1.4, 0)).toFixed(2); });
  c.ok("the hero stands with them", r < 0.05, r);
  await shot("2-village");

  await atReal(21.0);
  r = await bubble();
  hd = await headAt("jr");
  c.ok("the young villain speaks over his head as he comes down", r.line && r.line.who === "jr" && inside(r) && Math.abs(r.rect.y + r.rect.h - hd.y) < 80, { line: r.line, rect: r.rect, head: hd });
  costs.villain = await at(12.5);
  r = await ev(() => { const S = window.__dbg.Story.debug, p = new THREE.Vector3(); S.cast.jr.getWorldPosition(p); return { visible: S.cast.jr.visible, h: +(p.distanceTo(S.C) - S.R).toFixed(2) }; });
  c.ok("the young villain hovers over the village with his brush", r.visible && r.h > 4 && r.h < 7, r);
  await shot("3-villain");

  costs.whirl = await at(14.5);
  await shot("4-whirl");
  costs.scatter = await at(16.9);
  r = await offSpot();
  c.ok("the friends are flung away one by one (toad, dinosaur, big ape first)", r.toad.off > 5 && r.dino.off > 3 && r.ape.off > 1, r);
  await shot("5-scatter");

  costs.flight = await at(20);
  r = await bubble();
  c.ok("in flight the hero says his last line in full, on screen", r.line && r.line.who === "hero" && r.line.done && inside(r), { line: r.line, rect: r.rect });
  r = await ev(() => { const d = window.__dbg, p0 = d.planets[0]; return { fromHome: +d.P.pos.distanceTo(d.Story.debug.C).toFixed(0), toWind: +(d.P.pos.distanceTo(p0.center) - p0.radius).toFixed(0) }; });
  c.ok("the camera follows the hero on his way to Wind Gardens", r.fromHome > 200 && r.toWind > 0, r);
  await shot("6-flight");

  r = await ev(() => {
    const d = window.__dbg, p = d.planets[0];
    let clearance = Infinity, cameraClearance = Infinity;
    for (let i = 0; i < 60 * 15 && !d.P.grounded && d.state === "STORY"; i++) {
      if (d.Story.waiting) d.Story.next();
      d.step(1);
      if (!d.P.grounded) {
        clearance = Math.min(clearance, d.P.pos.distanceTo(p.center) - p.radius);
        cameraClearance = Math.min(cameraClearance, (d.camera.position.distanceTo(p.center) - p.radius));
      }
    }
    return { clearance, cameraClearance, grounded: d.P.grounded, state: d.state,
      contact: d.P.pos.distanceTo(p.center) - p.radius };
  });
  c.ok("flight and camera stay outside Wind Gardens until contact",
    r.clearance > 0 && r.cameraClearance > 0 && r.grounded && r.state === "STORY" && Math.abs(r.contact) < .02, r);
  costs.landing = await at(23.2);
  r = await ev(() => ({ pitch: playerRig.rotation.x, visible: planets[0].detail.visible,
    hud: document.getElementById("hud").classList.contains("on") }));
  c.ok("the hero lies in the detailed meadow before the HUD returns", r.pitch < -1.4 && r.visible && !r.hud, r);
  await shot("6b-landing");
  await at(24.35);
  const firstHeadTurn = await ev(() => player.userData.bones.Head_011.rotation.x - player.userData.restRot.Head_011.x);
  await at(24.95);
  const secondHeadTurn = await ev(() => player.userData.bones.Head_011.rotation.x - player.userData.restRot.Head_011.x);
  c.ok("the hero looks both ways while recovering", firstHeadTurn > .3 && secondHeadTurn < -.2, { firstHeadTurn, secondHeadTurn });
  costs.reveal = await at(27.25);
  r = await ev(() => {
    const target = WindGardens.windmillView();
    const mill = target.clone().project(camera);
    const ray = new THREE.Vector3();
    const clear = Array.from({ length: 16 }, (_, i) => WindGardens.cameraFloor(
      ray.lerpVectors(camera.position, target, i / 16)
    )).every(({ h, floor }) => h > floor);
    return { pitch: playerRig.rotation.x, clear, mill: { x: mill.x, y: mill.y, z: mill.z } };
  });
  c.ok("the hero gets upright and the camera frames the windmill", Math.abs(r.pitch) < .02 && r.clear &&
    Math.abs(r.mill.x) < .8 && Math.abs(r.mill.y) < .75 && Math.abs(r.mill.z) < 1, r);
  await shot("6c-windmill");
  await at(30);
  r = await ev(() => { const d = window.__dbg, p0 = d.planets[0]; const spawn = p0.center.clone().addScaledVector(p0.def.spawnDir.clone().normalize(), p0.radius);
    return { state: d.state, star: d.active.name, off: +d.P.pos.distanceTo(spawn).toFixed(2), home: d.Story.debug.cast.brother.parent.visible,
      hud: document.getElementById("hud").classList.contains("on"), skip: document.getElementById("skip").classList.contains("on") }; });
  c.ok("the opening ends with the hero on Wind Gardens, at the usual landing spot", r.state === "PLAYING" && r.star === "Wind Gardens" && r.off < 0.5, r);
  c.ok("the Home Star is hidden again, the HUD is back", !r.home && r.hud && !r.skip, r);
  r = await bubble();
  c.ok("no bubble is left once play starts", !r.line, r.line);

  await ev(() => startGame());
  await at(23.2);
  await page.keyboard.press("Escape");
  r = await ev(() => ({ state: __dbg.state, pitch: playerRig.rotation.x,
    off: __dbg.P.pos.distanceTo(WindGardens.worldPos(0, 0, 0)) }));
  c.ok("skipping while the hero is down restores the standing pose and control", r.state === "PLAYING" &&
    Math.abs(r.pitch) < .02 && r.off < .02, r);

  // skip with a key in the middle
  await ev(() => { startGame(); });
  await stepAuto(60 * 5);
  r = await ev(() => window.__dbg.story);
  c.ok("Play Again plays the opening again", r.kind === "intro" && r.playing, r);
  await stepAuto(45);                              // the brother's line starts at 5.5 s
  r = await bubble();
  c.ok("Play Again starts the lines from the beginning", r.line && r.line.who === "brother", r.line);
  await page.keyboard.press("Escape");
  r = await bubble();
  c.ok("skipping the opening removes the bubble", !r.line, r.line);
  r = await ev(() => { const d = window.__dbg; const p0 = d.planets[0]; return { state: d.state, star: d.active.name, h: +(d.P.pos.distanceTo(p0.center) - p0.radius).toFixed(2) }; });
  c.ok("Escape skips the opening: play starts on Wind Gardens", r.state === "PLAYING" && r.star === "Wind Gardens" && Math.abs(r.h) < 0.5, r);
  // a star from the menu does not play it
  await ev(() => { goToMenu(); });
  await page.click('#starPick button[data-star="1"]');
  r = await ev(() => ({ state: window.__dbg.state, star: window.__dbg.active.name }));
  c.ok("a star picked from the menu starts there, without the opening", r.state === "PLAYING" && r.star === "Basalt Mines", r);

  // ---- the homecoming ----
  await ev(() => { window.goToStar(3); window.__dbg.step(30); finishJourney(); });
  r = await ev(() => { const d = window.__dbg; const s0 = d.state; for (let i = 0; i < 60 * 4 && d.state === "VICTORY"; i++) d.step(1); return { first: s0, state: d.state, kind: d.story.kind }; });
  c.ok("the win waits a moment on the road home, then the homecoming plays", r.first === "VICTORY" && r.state === "STORY" && r.kind === "ending", r);
  r = await ev(() => Music.wanted);
  c.ok("The Lantern Signal plays through the homecoming", r === "lantern", r);

  costs.rainbow = await at(3);
  r = await ev(() => { const d = window.__dbg; return { fromHome: +d.P.pos.distanceTo(d.Story.debug.C).toFixed(0) }; });
  c.ok("they fly home along the rainbow", r.fromHome > 100, r);
  await shot("7-rainbow");
  await atReal(19.0);
  r = await bubble();
  c.ok("at home the mushroom friend speaks", r.line && r.line.who === "toad" && inside(r), { line: r.line, rect: r.rect });
  costs.home = await at(9.6);
  r = await offSpot();
  c.ok("everyone has landed at his place by the house", Object.values(r).every(f => f.off < 0.05 && f.visible), r);
  r = await ev(() => { const S = window.__dbg.Story.debug, p = new THREE.Vector3(); S.cast.jr.getWorldPosition(p); return { visible: S.cast.jr.visible, off: +p.distanceTo(S.surf(3, 3, 0)).toFixed(2) }; });
  c.ok("the young villain came home with them", r.visible && r.off < 0.05, r);
  await shot("8-home");
  costs.pullback = await at(14.5);
  await shot("9-pullback");
  await at(20);
  r = await ev(() => ({ state: window.__dbg.state, shown: !document.getElementById("victory").classList.contains("hidden"), title: document.querySelector("#victory h2").textContent }));
  c.ok("the homecoming ends on the victory screen", r.state === "VICTORY" && r.shown && r.title === "כולם חזרו הביתה!", r);
  await shot("10-victory");
  await ev(() => document.getElementById("menuBtn").click());
  r = await ev(() => ({ state: window.__dbg.state, home: window.__dbg.Story.debug.cast.brother.parent.visible }));
  c.ok("Main Menu leaves the Home Star hidden", r.state === "MENU" && !r.home, r);

  // ---- the voices: each one makes sound, without clipping ----
  r = await ev(async () => { const out = {};
    for (const who in Dialogue.VOICES) { const a = await Dialogue.debug.render(who, "Hello there, friend! Are you ready?", 22050);
      let peak = 0, sum = 0; for (const x of a) { peak = Math.max(peak, Math.abs(x)); sum += x * x; }
      out[who] = { peak: +peak.toFixed(2), rms: +Math.sqrt(sum / a.length).toFixed(3) }; }
    return out; });
  c.ok("every character's voice is heard and does not clip", Object.values(r).every(v => v.rms > 0.004 && v.peak < 0.9), r);

  // ---- Next, and a voice for each speaker (issue #31, Moshe 2.12: "a button to go on to the next
  // text, so we do not miss parts while reading"; "a sound of each character") ----
  // A fake speech engine records what is said and in which voice; it ends each line at once unless
  // told to wait (auto = false).
  await ev(() => {
    const fake = { said: [], cancels: 0, auto: true, speaking: false, pending: false, getVoices: () => [], addEventListener() {},
      speak(u) { if (u.text.trim()) this.said.push({ text: u.text, pitch: u.pitch, rate: u.rate, lang: u.lang }); if (this.auto && u.onend) u.onend(); },
      cancel() { this.cancels++; } };
    Object.defineProperty(window, "speechSynthesis", { configurable: true, value: fake });
  });
  // Runs a whole scene; at every text, waits 8 s more without pressing Next and checks that nothing
  // new came, then presses Next. Logs the story cards and what was said.
  const gates = () => ev(() => {
    const d = window.__dbg, D = d.Dialogue.debug, S = d.Story.debug, sy = window.speechSynthesis;
    const cue = document.getElementById("storyCue"), lab = document.getElementById("storyCueLabel"), tit = document.getElementById("storyCueTitle");
    const btn = document.getElementById("storyNext");
    const seen = [], cards = [], blips0 = D.blips;
    let card = "";
    sy.said.length = 0;
    const look = () => { const shown = cue.classList.contains("active") ? lab.textContent + "|" + tit.textContent : ""; if (shown !== card) { card = shown; if (shown) cards.push({ heading: lab.textContent, text: tit.textContent }); } };
    for (let i = 0; i < 60 * 200 && d.state === "STORY"; i++) {
      d.step(1);
      if (d.state !== "STORY") break;
      look();
      const g = S.gate;
      if (g && g.ready && !g.acked) {
        for (let k = 0; k < 60 * 8 && d.state === "STORY"; k++) { d.step(1); look(); }
        const g2 = S.gate;
        seen.push({ who: g.who, text: g.text, held: !!g2 && g2.text === g.text && !g2.acked && d.Story.waiting, button: btn.classList.contains("on") });
        d.Story.next();
        if (btn.classList.contains("on")) seen[seen.length - 1].buttonStays = true;
      }
    }
    return { seen, cards, said: sy.said.slice(), state: d.state, blips: D.blips - blips0 };
  });
  const plan = kind => ev(kind => { const S = window.__dbg.Story.debug;
    const beats = S.LINES[kind].map(l => ({ at: l[0], who: l[1], text: l[2] })).concat(S.NARRATION[kind].map(n => ({ at: n[0], who: "narrator", heading: n[1], text: n[2] }))).sort((x, y) => x.at - y.at);
    for (const b of beats) { b.spoken = SpeechHe.spoken(b.text); b.vocal = b.who === "narrator" || b.spoken !== b.text; }   // the voices read the lines with niqqud (js/speech-he.js)
    return { beats, VOICE: S.VOICE, tone: beats.map(b => S.tone(b.who, b.text)) }; }, kind);
  const judge = (kind, w, p) => {
    c.ok(kind + ": every text comes, in order (" + p.beats.length + ")", w.seen.map(x => x.text).join("|") === p.beats.map(b => b.text).join("|"), w.seen.map(x => x.text));
    const loose = w.seen.filter(x => !x.held || !x.button || x.buttonStays);
    c.ok(kind + ": at each text the scene waits for Next, with the Next button showing", loose.length === 0, loose);
    const wrong = p.beats.filter((b, i) => { const x = w.said[i], v = p.tone[i]; return !x || x.text !== b.spoken || !b.vocal || x.lang !== "he-IL" || Math.abs(x.pitch - v.pitch) > 1e-3 || Math.abs(x.rate - v.rate) > 1e-3; });   // the browser keeps them as 32-bit numbers
    c.ok(kind + ": each text is said aloud in Hebrew, with niqqud, in its speaker's voice", wrong.length === 0 && w.said.length === p.beats.length, { wrong, said: w.said.length });
    const narr = p.beats.filter(b => b.who === "narrator");
    c.ok(kind + ": each narrator sentence shows in the story card", narr.every(b => w.cards.some(k => k.heading === b.heading && k.text === b.text)), w.cards);
    c.ok(kind + ": with a speaking voice the typing beeps stay quiet", w.blips === 0, w.blips);
    c.ok(kind + ": after the last Next the scene ends", w.state !== "STORY", w.state);
  };
  await ev(() => { goToMenu(); startGame(); });
  judge("opening", await gates(), await plan("intro"));
  await ev(() => { window.goToStar(3); window.__dbg.step(30); finishJourney(); const d = window.__dbg; for (let i = 0; i < 60 * 4 && d.state === "VICTORY"; i++) d.step(1); });
  judge("homecoming", await gates(), await plan("ending"));
  r = await ev(() => { const V = window.__dbg.Story.debug.VOICE; const k = Object.values(V).map(v => v.pitch + "/" + v.rate); return { n: k.length, distinct: new Set(k).size, V }; });
  c.ok("each speaker has his own voice (pitch and speed)", r.n === r.distinct && r.n === 9, r);   // with Bowser's for star 4's talks (issue #117) and his small voice (issue #149)
  // human, not robotic (Moshe 11.12): pitch in the range where speech engines still sound like people,
  // a natural voice first and a man's voice for the men, and each line its own tone
  r = await ev(() => { const S = window.__dbg.Story.debug, V = S.VOICE;
    const lines = S.LINES.intro.concat(S.LINES.ending).map(l => S.tone(l[1], l[2]).pitch);
    const sy = window.speechSynthesis, keep = sy.getVoices;
    sy.getVoices = () => [{ name: "Microsoft Asaf - Hebrew (Israel)", lang: "he-IL", localService: true }, { name: "Microsoft Avri Online (Natural) - Hebrew (Israel)", lang: "he-IL", localService: false },
      { name: "Microsoft Hila Online (Natural) - Hebrew (Israel)", lang: "he-IL", localService: false }, { name: "Google US English", lang: "en-US", localService: false }];
    const pickOf = who => S.Voices.voiceFor(who);
    const picked = { hero: pickOf("hero"), bowser: pickOf("bowser"), toad: pickOf("toad"), dino: pickOf("dino") };
    sy.getVoices = keep; S.Voices.forget();                 // back to the fake's empty list: real utterances refuse a made-up voice
    return { range: Object.values(V).every(v => v.pitch >= 0.6 && v.pitch <= 1.5) && lines.every(p => p >= 0.5 && p <= 1.6), picked,
      shout: S.tone("hero", "קדימה!").pitch > S.tone("hero", "קדימה").pitch, same: S.tone("hero", "שלום") .pitch === S.tone("hero", "שלום").pitch,
      varied: new Set(S.LINES.intro.filter(l => l[1] === "hero").map(l => S.tone("hero", l[2]).pitch.toFixed(3))).size > 1 }; });
  c.ok("every speaker's pitch stays between 0.6 and 1.5 (no stretched robot voice)", r.range, r);
  c.ok("a natural voice first, a man's for the hero and Bowser, a woman's raised for Toad and Yoshi", /Avri/.test(r.picked.hero) && /Avri/.test(r.picked.bowser) && /Hila/.test(r.picked.toad) && /Hila/.test(r.picked.dino), r.picked);
  c.ok("each line gets its own tone: a shout higher, the same line always alike, lines of one speaker differ", r.shout && r.same && r.varied, r);
  r = await ev(() => { const D = window.__dbg.Dialogue.debug, line = "אחי, אני כאן! שמעת אותי?";
    const k = [...line].filter(ch => /\p{L}/u.test(ch)).map((ch, n) => JSON.stringify(D.soundOf(ch, n)));
    return { letters: k.length, kinds: new Set(k).size, hiss: k.filter(x => x.includes("hiss")).length }; });
  c.ok("the typing sounds of a Hebrew line vary letter by letter, with hisses for ש and the like", r.kinds >= 5 && r.hiss >= 2, r);

  // Next while a line is still typing shows it in full; a tap is Next, not a skip; the Next button
  r = await ev(() => { const d = window.__dbg; goToMenu(); startGame(); for (let i = 0; i < 60 * 12 && !(d.Story.debug.gate && d.Story.debug.gate.who === "brother"); i++) { if (d.Story.waiting) d.Story.next(); d.step(1); }
    d.step(10); const typing = !d.Dialogue.done; d.Story.next(); return { typing, done: d.Dialogue.done, gate: d.Story.debug.gate }; });
  c.ok("Next while a line is typed shows the whole line (and waits for another Next)", r.typing && r.done && r.gate && !r.gate.acked, r);
  await ev(() => window.__dbg.step(2));
  await frame();
  r = await ev(() => ({ button: document.getElementById("storyNext").classList.contains("on"), rect: document.getElementById("storyNext").getBoundingClientRect().toJSON(), W: innerWidth, H: innerHeight }));
  c.ok("the Next button shows, inside the screen and big enough to tap", r.button && r.rect.width >= 100 && r.rect.height >= 48 && r.rect.right <= r.W && r.rect.bottom <= r.H, r);
  await page.mouse.click(200, 300);
  r = await ev(() => ({ state: window.__dbg.state, gate: window.__dbg.Story.debug.gate, button: document.getElementById("storyNext").classList.contains("on") }));
  c.ok("a tap on the screen is Next, not a skip", r.state === "STORY" && r.gate && r.gate.acked && !r.button, r);
  await stepAuto(60 * 3);
  await page.click("#skip");
  r = await ev(() => window.__dbg.state);
  c.ok("the Skip button skips the scene", r === "PLAYING", r);

  // a voice that never says it has finished (a phone that blocks speech): Next still comes, after an estimate
  r = await ev(() => { const d = window.__dbg, sy = window.speechSynthesis; sy.auto = false; goToMenu(); startGame();
    let readyAt = -1; for (let i = 0; i < 60 * 30; i++) { d.step(1); const g = d.Story.debug.gate; if (g && g.ready) { readyAt = +d.Story.debug.real.toFixed(1); break; } }
    const button = document.getElementById("storyNext").classList.contains("on"); sy.auto = true;
    return { readyAt, button, waiting: d.Story.waiting, gate: d.Story.debug.gate }; });
  c.ok("a voice that never reports its end does not freeze the scene: Next still shows", r.readyAt > 0 && r.button, r);

  // Sound off: no voice. A skip stops the voice.
  r = await ev(() => { const d = window.__dbg, sy = window.speechSynthesis; goToMenu(); Audio.setOn(false); sy.said.length = 0; startGame();
    for (let i = 0; i < 60 * 12; i++) { if (d.Story.waiting) d.Story.next(); d.step(1); }
    const said = sy.said.length; Audio.setOn(true); return { said, speaking: d.Story.speaking }; });
  c.ok("with Sound off no voice speaks", r.said === 0 && !r.speaking, r);
  r = await ev(() => { const d = window.__dbg, sy = window.speechSynthesis; sy.auto = false; goToMenu(); startGame(); d.step(60 * 2); return { speaking: d.Story.speaking, cancels: sy.cancels }; });
  await page.keyboard.press("Escape");
  const after = await ev(() => { const sy = window.speechSynthesis; sy.auto = true; return { speaking: window.__dbg.Story.speaking, cancels: sy.cancels, state: window.__dbg.state }; });
  c.ok("a skip stops the voice", r.speaking && !after.speaking && after.cancels > r.cancels && after.state === "PLAYING", { before: r, after });

  // ---- cost ----
  const worst = Object.values(costs).reduce((a, b) => ({ calls: Math.max(a.calls, b.calls), tris: Math.max(a.tris, b.tris) }), { calls: 0, tris: 0 });
  console.log("draw calls / triangles per shot:", Object.entries(costs).map(([k, v]) => k + " " + v.calls + "/" + Math.round(v.tris / 1000) + "k").join(", "));
  c.ok("every frame of both scenes is within budget (350 draw calls, 350k triangles)", worst.calls <= 350 && worst.tris <= 350000, worst);
  c.ok("no page errors", h.errors.length === 0, h.errors);

  const failed = c.report();
  await h.close();
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
