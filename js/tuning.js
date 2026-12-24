"use strict";

/* ============================================================
   Tuning values for Wind Gardens (star 1), in one place.
   Every value here is read live by the game, except the ones marked
   "reload": those shape geometry that is built once at load.

   The debug panel (press ` or add ?tune to the URL) edits these values
   while playing and keeps them in this browser only (localStorage).
   "Reset" there returns to the defaults below. Change the defaults here
   once a value has been agreed in a play session.
   ============================================================ */
const TUNE_DEFAULTS = {
  bridge: {
    // reload. Length of the three gaps of the bridge (issue #134), in world units along the route.
    // A single jump reaches ~8.2 (9 with the coyote window), a double jump ~13.4 (14.3 with it):
    gap1: 9.25,       // passage 1: wait for the calm
    gap2: 10,         // passage 2: a diagonal jump to the island 4 to the right
    gap3: 15          // passage 3: wider than any double jump in the calm, only a gust your way carries you
  },
  mill: {
    stopWindowDeg: 22, // the ladder blade counts as "down" within this many degrees
    bladeSpeed: 0.65,  // blade spin speed in rad/s (one turn takes ~9.7 s)
    brakeSlip: 3.2     // seconds a wrong blade stays stopped before the brake slips
  },
  goomba: {
    sightRange: 16,    // starts its warning when Mario is this close
    warnTime: 0.9,     // seconds of the "!" warning before it charges
    chargeTime: 1.7,   // seconds it runs in a straight line
    chargeSpeed: 9,    // units/s while charging
    recoverTime: 1.1   // seconds it stays dizzy after a charge
  },
  koopa: {
    trackTime: 1.6,    // seconds it follows Mario overhead
    telegraphTime: 0.6, // seconds the shadow stops and flashes before the dive
    diveTime: 0.28,    // seconds from hover height to the ground
    dazedTime: 1.5     // seconds it sits dazed on the ground (the moment to punch it)
  },
  wind: {
    drift: 0.65,       // sideways push on Mario per unit of wind strength (half on the ground)
    // The bridge passages (issue #134). Push: units/s the gust adds where the hero steers in the
    // air (he runs at 8.5). Cycle: seconds of one gust and the calm after it. Calm: its share in s.
    pass1Push: 8,  pass1Cycle: 6,   pass1Calm: 2.1,   // across, always to the right: wait for the calm
    pass2Push: 4.5, pass2Cycle: 4.2, pass2Calm: 1.0,  // across, right then left: jump when it blows to the island
    pass3Push: 5,  pass3Cycle: 4.8, pass3Calm: 1.6    // along, forward then back: ride the one going your way
  },
  camera: {
    zoom: 9.15,        // default distance (horizontal 8.5, height 3.4)
    pitch: 0.38,       // default tilt in radians
    zoomMin: 4.5, zoomMax: 16,
    pitchMin: 0.1, pitchMax: 1.15,
    lookAhead: 3.5     // how far ahead the camera looks while Mario is in the air
  },
  power: {
    charge: 0.5        // seconds the punch button is held to charge a power punch (star 2 on)
  },
  flutter: {
    time: 1.0,         // star 3: seconds the dinosaur can hover while jump is held
    lift: 0.9          // share of gravity the flutter cancels (1 = floats level)
  },
  dash: {
    speed: 20,         // star 4: forward speed of the dash (third press of jump in the air), units/s
    time: 0.45,        // seconds the dash keeps its speed before air control returns
    lift: 3            // small upward push at the start of the dash, units/s
  },
  beetle: {
    sightRange: 14,    // basalt beetle starts its warning when the hero is this close
    warnTime: 0.8,     // seconds of warning before it charges
    chargeTime: 1.5,   // seconds it runs in a straight line
    chargeSpeed: 10,   // units/s while charging
    stuckTime: 2.6     // seconds it stays stuck in the rock after a charge (the moment to power punch)
  },
  rocks: {
    interval: 3.0,     // seconds between two stones from one monkey
    speed: 7.5         // units/s a stone rolls down the mine track
  },
  grain: {
    strength: 1,       // 0..2: how strong the grain's colour is on ground and natural objects (0 = smooth colours)
    relief: 1,         // 0..3: how strongly the grain catches light and shade (0 = flat)
    reach: 1           // 0.5..3: how far from the camera the grain lasts, times the quality tier's grainReach
  },
  day: {
    length: 300,       // seconds for a full day and night (5 minutes)
    startPhase: 0.0,   // fraction of a full cycle to skip at the start (0 = startAngle below)
    startAngle: -175,  // where a new journey starts, sun degrees from noon (-60 morning, 0 noon, 92 dusk, ±180 midnight): night, so the lantern shows from the landing
    morningHold: 0.35, // 0..0.9: how much the cycle lingers in daylight (0 = constant speed)
    nightDarkness: 0.78, // 0..1: how dark the night gets (1 = darkest allowed)
    minAmbient: 0.34   // lowest hemisphere light intensity, keeps the route readable at night
  },
  companion: {
    // The friends' hints at a puzzle (issue #154, js/companion-hints.js). The clock runs only while the
    // player stands in the puzzle's area and it is not solved yet.
    nudge: 15,         // seconds to think alone before the friend asks a question or points at a detail
    point: 30,         // seconds before he says it more plainly
    tell: 48,          // seconds before the full instruction comes in the hint box
    gap: 5             // seconds to try again after any of them, also after a failed try
  }
};

const TUNE = (() => {
  const t = JSON.parse(JSON.stringify(TUNE_DEFAULTS));
  try {
    const saved = JSON.parse(localStorage.getItem("sj-tune") || "null");
    if (saved) for (const g in saved) if (t[g]) for (const k in saved[g]) if (typeof t[g][k] === "number" && typeof saved[g][k] === "number") t[g][k] = saved[g][k];
  } catch (e) { /* storage blocked: run on defaults */ }
  Object.defineProperty(t, "save", { value() { try { localStorage.setItem("sj-tune", JSON.stringify(t)); } catch (e) {} } });
  Object.defineProperty(t, "clear", { value() { try { localStorage.removeItem("sj-tune"); } catch (e) {} } });
  return t;
})();

/* Visual effects that can be switched off one by one, to measure what each costs:
   index.html?fx=-canyon,-islands   (a leading minus turns that effect off).
   Names also include ripples, embers, debris, streaks, fireflies, swampMist (height fog and drifting mist on star 3), roam (issue #175: the hero walks the whole star; off, the old edge of the route stops him, js/roam.js),
   flora (detailed trees, plants and rocks over the whole star, drawn by area, js/flora.js, js/cells.js), buildings (shingles, beams, stones and ropes on the structures, js/buildings.js),
   liquid (waves, swirls and a rim of foam on the swamp's paint and water, js/ink-swamp.js, and plates of crust on the lava, js/furnace-moon.js), ashSky (the Furnace Moon's day sky is dusty red, js/day-cycle.js),
   softLight (issue #173: at noon bright ground keeps its colour and its grain, where it used to burn to a flat patch; js/day-cycle.js), trail, punchStreaks and punchFlash (the star burst at a punch's contact),
   slowmo (the fight's slow motion, camera cut and black bands when a blow lands on an opponent, js/slowmo.js),
   flame (Bowser's fire breath as a stream of fire and smoke, js/effects.js; off, it is the old row of glowing balls),
   crew (the friends feel and act during a fight, js/crew.js), friendView (the round picture that shows one of them close up, js/friend-view.js),
   press (the hero lays his palms on what he keeps walking into and pushes, js/press.js),
   mates (the freed friends stand with the hero, clap hands with him, put a hand on his shoulder, js/mates.js),
   biomes (deserts, mountains and plains off the route on the three green stars, js/biomes.js), water (their streams and lakes) and volcano (the Furnace Moon volcano).
   Existing flags: clouds (Wind Gardens), bossSky (Furnace Moon battle sky), footprints, dust (soft dust under the feet, js/dust.js), day, cosmos, canyon, windmill, markers, islands, stones, path, shadows, sky, merge, grain, sceneryGrain, relief (the grain catches light and shade, js/grain.js), jungle (star 2 trees and ferns, star 3 trees, star 4 rocks), islands (star 1 islands, star 4 volcanoes and citadel). */
const FX = (() => {
  const fx = { clouds: true, footprints: true, dust: true, day: true, cosmos: true, canyon: true, windmill: true, markers: true, lampLight: true, islands: true, stones: true, path: true, shadows: true, sky: true, merge: true, grain: true, sceneryGrain: true, relief: true, jungle: true, drama: true, reactions: true, face: true, folk: true, walls: true,
    ripples: true, embers: true, debris: true, streaks: true, fireflies: true, trail: true, punchStreaks: true, punchFlash: true, bossSky: true, slowmo: true, flame: true, asteroidTexture: true,
    biomes: true, water: true, volcano: true, swampMist: true, crew: true, friendView: true, mates: true, press: true, loose: true,
    softLight: true, roam: true, flora: true, buildings: true, liquid: true, ashSky: true };
  try {
    const m = /[?&]fx=([^&]*)/.exec(location.search);
    if (m) decodeURIComponent(m[1]).split(",").forEach(k => { k = k.trim(); if (k[0] === "-" && k.slice(1) in fx) fx[k.slice(1)] = false; });
  } catch (e) {}
  return fx;
})();

/* Quality tiers (docs/performance-rules.md). One switch for everything that trades frame rate for looks.
   index.html?q=low|medium|high picks a tier and turns off the automatic resolution step-down.
   Without it: touch screens start at medium, everything else at high, and the game lowers its
   render resolution by itself if frames run slow (never in automated tests: navigator.webdriver). */
const QUALITY = (() => {
  const TIERS = {
    high:   { name: "high",   shadowMap: 2048, grass: 1.0,  pixelRatioCap: 2,   minPixelRatio: 0.75, grainReach: 2.5 },
    medium: { name: "medium", shadowMap: 1024, grass: 0.6,  pixelRatioCap: 1.5, minPixelRatio: 0.6,  grainReach: 1 },
    low:    { name: "low",    shadowMap: 0,    grass: 0.35, pixelRatioCap: 1,   minPixelRatio: 0.5,  grainReach: 1 }
  };
  let pick = null;
  try { const m = /[?&]q=(low|medium|high)\b/.exec(location.search); if (m) pick = m[1]; } catch (e) {}
  const touch = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  const q = Object.assign({}, TIERS[pick || (touch ? "medium" : "high")]);
  q.adaptive = !pick && !(typeof navigator !== "undefined" && navigator.webdriver);
  if (!q.shadowMap) FX.shadows = false;
  return q;
})();
