"use strict";

const H = require("./harness");

async function main() {
  const c = H.checker("flight camera and music");
  const sizes = [
    ["desktop", { width: 1280, height: 720 }, "no-preference"],
    ["portrait, reduced motion", { width: 390, height: 844 }, "reduce"]
  ];

  for (const [name, viewport, reducedMotion] of sizes) {
    const h = await H.open({ viewport, context: { reducedMotion } });
    try {
      const flights = await h.page.evaluate(() => {
        const { MathUtils, Vector3, Quaternion } = THREE;
        const step = 1 / 60;
        const flights = [];
        for (let origin = 0; origin < 3; origin++) {
          __dbg.goTo(origin);
          P.painted = false;
          P.pos.copy(active.center).addScaledVector(active.exitDir, active.radius + 1);
          startTransition(origin + 1);
          const route = transition;
          let turn = 0, roll = 0, turnRate = 0, rollRate = 0, heroX = 0, heroY = 0;
          let clearance = Infinity, landmarks = [false, false], last = null, flightTrack = true;
          const draws = [];
          let sampleAt = 0.15, dustFrames = 0, dustMax = 0, dustFrames0 = 0;

          for (let frame = 1; transition; frame++) {
            updateTransition(step);
            syncMusic();
            if (!transition) break;
            const k = frame * step / route.dur;
            // the space dust (issue #36), as animate drives it
            const space = MathUtils.smoothstep(transition.t, 0.5, 2) * (1 - (transition.air || 0));
            cosmos.flightDust(camera, transition.vel, space, reduceMotion.matches);
            if (cosmos.spaceDust.visible) { dustFrames++; if (k < 0.03) dustFrames0++; }
            dustMax = Math.max(dustMax, cosmos.spaceDust.visible ? cosmos.spaceDust.material.uniforms.strength.value : 0);
            flightTrack &&= Music.wanted === "lantern" && Audio.synthQuiet;
            camera.updateMatrixWorld();
            const now = camera.quaternion.clone();
            const forward = new Vector3(0, 0, -1).applyQuaternion(now);
            const up = new Vector3(0, 1, 0).applyQuaternion(now);
            if (last) {
              const turnStep = MathUtils.radToDeg(last.rotation.angleTo(now));
              const transport = new Quaternion().setFromUnitVectors(last.forward, forward);
              const rollStep = MathUtils.radToDeg(last.up.applyQuaternion(transport).angleTo(up));
              turn += turnStep;
              turnRate = Math.max(turnRate, turnStep / step);
              roll += rollStep;
              rollRate = Math.max(rollRate, rollStep / step);
            }
            last = { rotation: now, forward, up };
            const hero = P.pos.clone().addScaledVector(up, 0.9).project(camera);
            heroX = Math.max(heroX, Math.abs(hero.x));
            heroY = Math.max(heroY, Math.abs(hero.y));
            clearance = Math.min(clearance, ...planets.map(planet =>
              camera.position.distanceTo(planet.center) - planet.radius));
            if (k > 0.16 && k < 0.84) {
              for (let i = 0; i < 2; i++) {
                const projected = Cosmos.sectors[origin + i].landmark.clone().project(camera);
                landmarks[i] ||= projected.z > 0 && projected.z < 1 &&
                  Math.abs(projected.x) < 1 && Math.abs(projected.y) < 1;
              }
            }
            if (k >= sampleAt) {
              updatePlanetDetail();
              renderer.render(scene, camera);
              draws.push([renderer.info.render.calls, renderer.info.render.triangles]);
              sampleAt += 0.2;
            }
          }

          cosmos.flightDust(camera, null, 0, false);
          const dust = { frames: dustFrames, atTakeOff: dustFrames0, max: +dustMax.toFixed(2), afterLanding: cosmos.spaceDust.visible };
          flights.push({
            dust, turn, roll, turnRate, rollRate, heroX, heroY, clearance, landmarks, draws,
            flightTrack, landingTrack: Music.wanted,
            landed: active === planets[origin + 1], painted: P.painted
          });
        }
        return flights;
      });
      for (const [i, flight] of flights.entries()) {
        const label = name + ", " + (i + 1) + " → " + (i + 2);
        const { turn, roll, turnRate, rollRate, heroX, heroY, clearance, landmarks, draws } = flight;
        c.ok(label + " stays below the turn and roll limits",
          turn <= 360 && roll <= 120 && turnRate <= 90 && rollRate <= 45,
          { turn: turn.toFixed(1), roll: roll.toFixed(1), turnRate: turnRate.toFixed(1), rollRate: rollRate.toFixed(1) });
        c.ok(label + " keeps the hero in frame and the camera outside the planets",
          heroX < 0.3 && heroY < 0.3 && clearance > 0, [heroX, heroY, clearance].map(n => n.toFixed(2)));
        c.ok(label + " plays the flight track and switches on landing",
          flight.flightTrack && flight.landed && flight.landingTrack === ["knock", "mushroom", "volcanic"][i]);
        if (i === 1) c.ok(label + " keeps the paint ambush", flight.painted);
        c.ok(label + " shows space dust out in space only, fainter with reduced motion, gone after landing",
          flight.dust.frames > 60 && flight.dust.atTakeOff === 0 && !flight.dust.afterLanding &&
          flight.dust.max <= (reducedMotion === "reduce" ? 0.36 : 0.81) && flight.dust.max > 0.2, flight.dust);
        c.ok(label + " keeps rendering within the graphics budget",
          draws.every(([calls, triangles]) => calls <= 350 && triangles <= 350000), { draws, landmarks });
      }
      c.ok("no page errors on " + name, !h.errors.length, h.errors);
    } finally {
      await h.close();
    }
  }
  process.exitCode = c.report() ? 1 : 0;
}

main().catch(error => { console.error(error); process.exitCode = 1; });
