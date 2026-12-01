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
    await ev(t => { const d = window.__dbg; for (let i = 0; i < 60 * 80 && d.story.t < t && d.state === "STORY"; i++) d.step(1); }, t);
    await frame();
    return ev(() => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles }));
  };
  // the same in real seconds of the scene (the lines and the narrator run on real time; the scene
  // code runs on script time through the pace map, js/story.js PACE)
  const atReal = async (t) => {
    await ev(t => { const d = window.__dbg; for (let i = 0; i < 60 * 80 && d.Story.debug.real < t && d.state === "STORY"; i++) d.step(1); }, t);
    await frame();
  };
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
  await ev(() => {
    const fake = { said: [], cancels: 0, speaking: false, pending: false, getVoices: () => [], addEventListener() {},
      speak(u) { if (u.text.trim()) this.said.push({ text: u.text, at: window.__dbg.state === "STORY" ? +window.__dbg.Story.debug.real.toFixed(2) : -1 }); },
      cancel() { this.cancels++; } };
    Object.defineProperty(window, "speechSynthesis", { configurable: true, value: fake });
    if (!window.SpeechSynthesisUtterance) window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  });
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
  c.ok("a speech bubble with the brother's name types his line letter by letter", b1.line && b1.line.name === "Luigi" && b2.line && b2.line.who === "brother" &&
    b1.line.shown.length > 0 && b2.line.shown.length > b1.line.shown.length && b2.line.text.startsWith(b2.line.shown), { first: b1.line, then: b2.line });
  c.ok("each typed letter plays a sound in his voice", b2.blips > b1.blips, { before: b1.blips, after: b2.blips });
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

  costs.landing = await at(22.25);
  await shot("6b-landing");
  await at(30);
  r = await ev(() => { const d = window.__dbg, p0 = d.planets[0]; const spawn = p0.center.clone().addScaledVector(p0.def.spawnDir.clone().normalize(), p0.radius);
    return { state: d.state, star: d.active.name, off: +d.P.pos.distanceTo(spawn).toFixed(2), home: d.Story.debug.cast.brother.parent.visible,
      hud: document.getElementById("hud").classList.contains("on"), skip: document.getElementById("skip").classList.contains("on") }; });
  c.ok("the opening ends with the hero on Wind Gardens, at the usual landing spot", r.state === "PLAYING" && r.star === "Wind Gardens" && r.off < 0.5, r);
  c.ok("the Home Star is hidden again, the HUD is back", !r.home && r.hud && !r.skip, r);
  r = await bubble();
  c.ok("no bubble is left once play starts", !r.line, r.line);

  // skip with a key in the middle
  await ev(() => { startGame(); });
  r = await ev(() => { const d = window.__dbg; d.step(60 * 5); return d.story; });
  c.ok("Play Again plays the opening again", r.kind === "intro" && r.playing, r);
  await ev(() => window.__dbg.step(45));          // the brother's line starts at 5.5 s
  r = await bubble();
  c.ok("Play Again starts the lines from the beginning", r.line && r.line.who === "brother", r.line);
  await page.keyboard.press("KeyX");
  r = await bubble();
  c.ok("skipping the opening removes the bubble", !r.line, r.line);
  r = await ev(() => { const d = window.__dbg; const p0 = d.planets[0]; return { state: d.state, star: d.active.name, h: +(d.P.pos.distanceTo(p0.center) - p0.radius).toFixed(2) }; });
  c.ok("a key skips the opening: play starts on Wind Gardens", r.state === "PLAYING" && r.star === "Wind Gardens" && Math.abs(r.h) < 0.5, r);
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
  c.ok("the homecoming ends on the victory screen", r.state === "VICTORY" && r.shown && /home/i.test(r.title), r);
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

  // ---- time to read, and the narrator (issue #31, Moshe 1.12: "too fast, no time to read; no narration") ----
  // Runs a whole scene frame by frame and logs, in real seconds: each line (when it starts, when it
  // is fully typed, when it leaves the screen), each story card, and what the narrator is asked to say.
  const watch = () => ev(() => {
    const d = window.__dbg, D = d.Dialogue.debug, S = d.Story.debug;
    const cue = document.getElementById("storyCue"), lab = document.getElementById("storyCueLabel"), tit = document.getElementById("storyCueTitle");
    const lines = [], cards = [];
    let cur = null, card = "", last = 0;
    window.speechSynthesis.said.length = 0;
    for (let i = 0; i < 60 * 90 && d.state === "STORY"; i++) {
      d.step(1);
      if (d.state !== "STORY") break;
      const t = S.real, L = D.line, key = L ? L.who + "|" + L.text : null;
      last = t;
      if (cur && cur.key !== key) { cur.gone = t; cur = null; }
      if (key && !cur) { cur = { key, who: L.who, text: L.text, from: +t.toFixed(2), typed: null, gone: null }; lines.push(cur); }
      if (cur && L.done && cur.typed === null) cur.typed = t;
      const shown = cue.classList.contains("active") ? lab.textContent + "|" + tit.textContent : "";
      if (shown !== card) { card = shown; if (shown) cards.push({ at: +t.toFixed(2), heading: lab.textContent, text: tit.textContent }); }
    }
    if (cur) cur.gone = last;
    return { lines: lines.map(l => ({ who: l.who, text: l.text, from: l.from, read: +(l.gone - l.typed).toFixed(2), need: +(1.2 + 0.06 * l.text.length).toFixed(2) })),
      cards, said: window.speechSynthesis.said.slice(), end: +last.toFixed(1) };
  });
  const plan = kind => ev(kind => { const S = window.__dbg.Story.debug; return { lines: S.LINES[kind], narration: S.NARRATION[kind].map(n => [n[0], n[1], n[2], S.speakTime(n[2])]) }; }, kind);
  const judge = (kind, w, p, endAbout) => {
    c.ok(kind + ": every line is said, in order", w.lines.map(l => l.text).join("|") === p.lines.map(l => l[2]).join("|"), w.lines.map(l => l.text));
    const short = w.lines.filter(l => !(l.read >= l.need - 0.02));
    c.ok(kind + ": every line stays up, fully typed, for 1.2 s + 0.06 s a letter", short.length === 0, short.length ? short : w.lines.map(l => l.who + " " + l.read + "/" + l.need).join(", "));
    const clash = w.lines.filter(l => p.narration.some(([t, , , dur]) => l.from >= t && l.from < t + dur));
    c.ok(kind + ": no line starts while the narrator speaks", clash.length === 0, clash);
    const cardsOk = p.narration.every(([t, heading, text]) => w.cards.some(k => k.heading === heading && k.text === text && Math.abs(k.at - t) < 0.1));
    c.ok(kind + ": each narrator line shows in the story card at its moment", cardsOk, w.cards);
    const saidOk = w.said.map(x => x.text).join("|") === p.narration.map(n => n[2]).join("|") && w.said.every((x, i) => Math.abs(x.at - p.narration[i][0]) < 0.1);
    c.ok(kind + ": the narrator reads each one aloud", saidOk, w.said);
    c.ok(kind + ": the scene lasts about " + endAbout + " s", Math.abs(w.end - endAbout) < 1, w.end);
  };
  await ev(() => { startGame(); });
  judge("opening", await watch(), await plan("intro"), 47);
  await ev(() => { window.goToStar(3); window.__dbg.step(30); finishJourney(); const d = window.__dbg; for (let i = 0; i < 60 * 4 && d.state === "VICTORY"; i++) d.step(1); });
  judge("homecoming", await watch(), await plan("ending"), 38.6);
  // Sound off: no voice. A skip: the voice stops.
  r = await ev(() => { const d = window.__dbg, sy = window.speechSynthesis; goToMenu(); Audio.setOn(false); sy.said.length = 0; startGame(); d.step(60 * 3);
    const said = sy.said.length; Audio.setOn(true); return { said, narrating: d.Story.narrating }; });
  c.ok("with Sound off the narrator is silent", r.said === 0 && !r.narrating, r);
  r = await ev(() => { const d = window.__dbg, sy = window.speechSynthesis; goToMenu(); startGame(); d.step(60 * 2); return { speaking: d.Story.narrating, cancels: sy.cancels }; });
  await page.keyboard.press("KeyX");
  const after = await ev(() => ({ speaking: window.__dbg.Story.narrating, cancels: window.speechSynthesis.cancels, state: window.__dbg.state }));
  c.ok("a skip stops the narrator", r.speaking && !after.speaking && after.cancels > r.cancels && after.state === "PLAYING", { before: r, after });

  // ---- cost ----
  const worst = Object.values(costs).reduce((a, b) => ({ calls: Math.max(a.calls, b.calls), tris: Math.max(a.tris, b.tris) }), { calls: 0, tris: 0 });
  console.log("draw calls / triangles per shot:", Object.entries(costs).map(([k, v]) => k + " " + v.calls + "/" + Math.round(v.tris / 1000) + "k").join(", "));
  c.ok("every frame of both scenes is within budget (350 draw calls, 350k triangles)", worst.calls <= 350 && worst.tris <= 350000, worst);
  c.ok("no page errors", h.errors.length === 0, h.errors);

  const failed = c.report();
  await h.close();
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
