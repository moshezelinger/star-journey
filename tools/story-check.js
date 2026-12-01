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
    await ev(t => { const d = window.__dbg; for (let i = 0; i < 60 * 40 && d.story.t < t && d.state === "STORY"; i++) d.step(1); }, t);
    await frame();
    return ev(() => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles }));
  };
  const costs = {};
  // the story card (js/drama.js): is it up, which caption, is its Skip button showing
  const card = () => ev(() => ({ up: document.getElementById("storyCue").classList.contains("active"),
    heading: document.getElementById("storyCueLabel").textContent, skip: !document.getElementById("storyCueSkip").hidden }));
  const captions = [];
  const caption = async (where, want) => { const k = await card(); captions.push({ where, want, got: k.heading, up: k.up, skip: k.skip }); };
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
  await page.click("#playBtn");
  await page.waitForFunction(() => window.__dbg.state === "STORY");
  await ev(() => { window.__dbg.pause = true; });
  try { await page.waitForFunction(() => window.__dbg.ready, null, { timeout: 20000 }); } catch (e) { h.errors.push("hero GLB did not report ready"); }

  // ---- the opening ----
  let r = await ev(() => ({ kind: window.__dbg.story.kind, skip: !document.getElementById("storyCueSkip").hidden && document.getElementById("storyCue").classList.contains("active"),
    hud: document.getElementById("hud").classList.contains("on"), song: Music.wanted }));
  c.ok("Play starts the opening, in the story card with its Skip button, and no HUD", r.kind === "intro" && r.skip && !r.hud, r);
  c.ok("The Lantern Signal plays through the opening", r.song === "lantern", r);

  costs.space = await at(1.5); await caption("opening 1.5 s", "The Home Star");
  await shot("1-space");
  costs.village = await at(7);
  r = await offSpot();
  c.ok("the four friends stand at their places by the house", Object.values(r).every(f => f.off < 0.05 && f.visible), r);
  r = await ev(() => { const S = window.__dbg.Story.debug, p = window.__dbg.P.pos; return +p.distanceTo(S.surf(0, 1.4, 0)).toFixed(2); });
  c.ok("the hero stands with them", r < 0.05, r);
  await shot("2-village");

  costs.villain = await at(10.5); await caption("opening 10.5 s", "The young villain!");
  costs.villain2 = await at(12.5);
  r = await ev(() => { const S = window.__dbg.Story.debug, p = new THREE.Vector3(); S.cast.jr.getWorldPosition(p); return { visible: S.cast.jr.visible, h: +(p.distanceTo(S.C) - S.R).toFixed(2) }; });
  c.ok("the young villain hovers over the village with his brush", r.visible && r.h > 4 && r.h < 7, r);
  await shot("3-villain");

  costs.whirl = await at(14.5); await caption("opening 14.5 s", "Scattered!");
  await shot("4-whirl");
  costs.scatter = await at(16.9);
  r = await offSpot();
  c.ok("the friends are flung away one by one (toad, dinosaur, big ape first)", r.toad.off > 5 && r.dino.off > 3 && r.ape.off > 1, r);
  await shot("5-scatter");

  costs.flight = await at(20); await caption("opening 20 s", "To Wind Gardens");
  r = await ev(() => { const d = window.__dbg, p0 = d.planets[0]; return { fromHome: +d.P.pos.distanceTo(d.Story.debug.C).toFixed(0), toWind: +(d.P.pos.distanceTo(p0.center) - p0.radius).toFixed(0) }; });
  c.ok("the camera follows the hero on his way to Wind Gardens", r.fromHome > 200 && r.toWind > 0, r);
  await shot("6-flight");

  costs.landing = await at(22.25);
  await shot("6b-landing");
  await at(30);
  r = await ev(() => { const d = window.__dbg, p0 = d.planets[0]; const spawn = p0.center.clone().addScaledVector(p0.def.spawnDir.clone().normalize(), p0.radius);
    return { state: d.state, star: d.active.name, off: +d.P.pos.distanceTo(spawn).toFixed(2), home: d.Story.debug.cast.brother.parent.visible,
      hud: document.getElementById("hud").classList.contains("on"), card: document.getElementById("storyCue").classList.contains("active") }; });
  c.ok("the opening ends with the hero on Wind Gardens, at the usual landing spot", r.state === "PLAYING" && r.star === "Wind Gardens" && r.off < 0.5, r);
  c.ok("the Home Star and the story card are gone, the HUD is back", !r.home && r.hud && !r.card, r);

  // skip with a key in the middle
  await ev(() => { startGame(); });
  r = await ev(() => { const d = window.__dbg; d.step(60 * 5); return d.story; });
  c.ok("Play Again plays the opening again", r.kind === "intro" && r.playing, r);
  await page.keyboard.press("KeyX");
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

  costs.rainbow = await at(3); await caption("homecoming 3 s", "The road home");
  r = await ev(() => { const d = window.__dbg; return { fromHome: +d.P.pos.distanceTo(d.Story.debug.C).toFixed(0) }; });
  c.ok("they fly home along the rainbow", r.fromHome > 100, r);
  await shot("7-rainbow");
  costs.home = await at(9.6); await caption("homecoming 9.6 s", "Home at last!");
  r = await offSpot();
  c.ok("everyone has landed at his place by the house", Object.values(r).every(f => f.off < 0.05 && f.visible), r);
  r = await ev(() => { const S = window.__dbg.Story.debug, p = new THREE.Vector3(); S.cast.jr.getWorldPosition(p); return { visible: S.cast.jr.visible, off: +p.distanceTo(S.surf(3, 3, 0)).toFixed(2) }; });
  c.ok("the young villain came home with them", r.visible && r.off < 0.05, r);
  await shot("8-home");
  costs.pullback = await at(14.5); await caption("homecoming 14.5 s", "The end");
  await shot("9-pullback");
  await at(20);
  r = await ev(() => ({ state: window.__dbg.state, shown: !document.getElementById("victory").classList.contains("hidden"), title: document.querySelector("#victory h2").textContent }));
  c.ok("the homecoming ends on the victory screen", r.state === "VICTORY" && r.shown && /home/i.test(r.title), r);
  await shot("10-victory");
  await ev(() => document.getElementById("menuBtn").click());
  r = await ev(() => ({ state: window.__dbg.state, home: window.__dbg.Story.debug.cast.brother.parent.visible }));
  c.ok("Main Menu leaves the Home Star hidden", r.state === "MENU" && !r.home, r);

  c.ok("each moment shows its caption in the story card, with the Skip button", captions.every(x => x.up && x.skip && x.got === x.want), captions.filter(x => !(x.up && x.skip && x.got === x.want)));
  // the card's Skip button skips the whole scene
  await ev(() => { startGame(); window.__dbg.step(60 * 2); });
  await page.click("#storyCueSkip");
  r = await ev(() => ({ state: window.__dbg.state, star: window.__dbg.active.name, card: document.getElementById("storyCue").classList.contains("active") }));
  c.ok("the Skip button skips the whole opening", r.state === "PLAYING" && r.star === "Wind Gardens" && !r.card, r);

  // ---- cost ----
  const worst = Object.values(costs).reduce((a, b) => ({ calls: Math.max(a.calls, b.calls), tris: Math.max(a.tris, b.tris) }), { calls: 0, tris: 0 });
  console.log("draw calls / triangles per shot:", Object.entries(costs).map(([k, v]) => k + " " + v.calls + "/" + Math.round(v.tris / 1000) + "k").join(", "));
  c.ok("every frame of both scenes is within budget (350 draw calls, 350k triangles)", worst.calls <= 350 && worst.tris <= 350000, worst);
  c.ok("no page errors", h.errors.length === 0, h.errors);

  const failed = c.report();
  await h.close();
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
