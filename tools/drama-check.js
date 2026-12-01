"use strict";
// Exercises the story director through actual game events with the render clock paused.
const H = require("./harness");

async function openPaused(query) {
  const h = await H.open({ query, viewport: { width: 800, height: 450 }, play: false });
  await h.page.evaluate(() => { startGame(false); window.__dbg.pause = true; });   // play at once, without the opening (tools/story-check.js)
  return h;
}

(async () => {
  const c = H.checker("story cues");
  const h = await openPaused("?q=low");
  try {
    const r = await h.page.evaluate(() => {
      const d = window.__dbg;
      active.shards = [{ taken: false, holder: new THREE.Group(), dir: d.P.up.clone() }];
      active.total = 1;
      collectShard(active.shards[0]);
      d.step(58);
      const gate = active.gate;
      const shot = Drama.shot;
      const view = camera.getWorldDirection(new THREE.Vector3());
      const angle = view.angleTo(shot.look.clone().sub(camera.position)) * 180 / Math.PI;
      const p = d.P.pos.clone();
      const hx = d.health;
      d.keys.KeyW = true;
      d.jump();
      hurtWind(new THREE.Vector3(1, 0, 0));
      d.step(10);
      d.keys.KeyW = false;
      const guarded = p.distanceTo(d.P.pos) < .01 && d.health === hx;
      const gateCue = Drama.id === "gate" && Drama.lastCue === "gate" && gate.holder.visible;
      const toward = projectTangent(shot.look.clone().sub(p), d.P.up);
      document.getElementById("storyCueSkip").click();
      const handoff = toward.angleTo(d.camDir) * 180 / Math.PI;
      const scale = gate.ring.scale.x;
      const cleared = !Drama.locked && !document.body.classList.contains("story-playing");
      d.jump();
      d.step(4);
      const jumpWorks = d.P.pos.distanceTo(p) > .1;
      return { gateCue, guarded, cleared, jumpWorks, angle, handoff, scale };
    });
    c.ok("final collectible opens and frames the gate; cue protects the player", r.gateCue && r.guarded && r.angle < 20, r);
    c.ok("skip leaves the route in view and gives input back", r.cleared && r.jumpWorks && r.handoff < 45 && r.scale === 1, r);

    const death = await h.page.evaluate(() => {
      const d = window.__dbg;
      d.health = 1;
      d.setInvuln(0);
      hurtWind(new THREE.Vector3(1, 0, 0));
      const before = Drama.id === "fall" && Drama.lastCue === "fall" && d.health === 0;
      d.step(90);
      return { before, restored: d.health === 3 && !Drama.locked };
    });
    c.ok("last heart has its own cue, then respawns at full health", death.before && death.restored, death);

    const trip = await h.page.evaluate(() => {
      const d = window.__dbg;
      goToStar(1);
      startTransition(2);
      const launch = Drama.lastCue;
      const seen = new Set();
      while (d.state === "PLANET_TRANSITION") {
        updateTransition(1 / 60);
        seen.add(Drama.lastCue);
      }
      const arrival = Drama.id;
      d.step(91);
      const curse = Drama.id;
      goToStar(3);
      const reset = !Drama.locked && !document.body.classList.contains("story-playing");
      return { launch, seen: [...seen], arrival, curse, reset, planet: d.active.name };
    });
    c.ok("flight plays launch, ambush and a destination melody", trip.launch === "launch" && trip.seen.includes("danger") && trip.seen.includes("curse") && trip.seen.includes("swamp") && trip.arrival === "arrival", trip);
    c.ok("landing leads into the curse scene, star selection clears it", trip.curse === "swamp-curse" && trip.reset && trip.planet === "Furnace Moon", trip);

    const boss = await h.page.evaluate(() => {
      const d = window.__dbg, f = d.FurnaceMoon.debug;
      f.giveDeflect();
      f.skipToJrFight();
      d.place(61, 0, f.terrainH(61, 0) + .2);
      d.step(65);
      const angle = camera.getWorldDirection(new THREE.Vector3()).angleTo(Drama.shot.look.clone().sub(camera.position)) * 180 / Math.PI;
      const pillar = Drama.id;
      d.step(50);
      f.skipToBowser();
      d.place(86, 0, .3);
      const seen = new Set();
      for (let i = 0; i < 360; i++) { d.step(1); seen.add(Drama.id); }
      return { pillar, angle, seen: [...seen], cages: f.cages };
    });
    c.ok("pillar confrontation is framed before play resumes; boss landing leads to cages",
      boss.pillar === "pillar" && boss.angle < 20 && boss.seen.includes("boss-landing") && boss.cages.every(x => x === "locked"), boss);
    c.ok("no page errors", h.errors.length === 0, h.errors);
  } finally {
    await h.close();
  }

  const off = await openPaused("?q=low&fx=-drama");
  try {
    const legacy = await off.page.evaluate(() => {
      window.__dbg.health = 1;
      window.__dbg.setInvuln(0);
      hurtWind(new THREE.Vector3(1, 0, 0));
      return !Drama.locked && !Drama.lastCue && window.__dbg.health === 3;
    });
    c.ok("fx=-drama keeps immediate respawn and legacy sounds", legacy);
  } finally {
    await off.close();
  }
  process.exitCode = c.report() ? 1 : 0;
})().catch(error => { console.error(error); process.exitCode = 1; });
