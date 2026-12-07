"use strict";
const H = require("./harness");
const { SIZES, frame } = require("./sky-frames");

async function main() {
  const c = H.checker("cosmos and journey map");
  for (const [name, viewport] of SIZES) {
    const h = await H.open({ play: false, viewport, context: { reducedMotion: "reduce", hasTouch: name !== "desktop" } });
    try {
      const draws = await frame(h.page);
      const fits = await h.page.evaluate(() => [...document.querySelectorAll("#menu h1,#playBtn,#starPick button,.journey-links")].every(el => {
        const { top, left, bottom, right } = el.getBoundingClientRect();
        return top >= 0 && left >= 0 && bottom <= innerHeight && right <= innerWidth;
      }));
      c.ok("title, Play and map fit on " + name, fits);
      c.ok("menu landmarks clear the Hebrew title and controls on " + name, await h.page.evaluate(() => {
        const positions = scene.getObjectByName("cosmos-nearby-landmarks").geometry.attributes.position;
        const points = [planets[0].center, scene.getObjectByName("cosmos-asteroid-belt").position];
        for (const index of [0, 6, 12, 18]) points.push(new THREE.Vector3().fromBufferAttribute(positions, index));
        const text = ["#menu h1", "#menu h1 span", "#menu .tagline"].map(selector => {
          const range = document.createRange();
          range.selectNodeContents(document.querySelector(selector).firstChild);
          return range.getBoundingClientRect();
        });
        text.push(document.querySelector("#playBtn").getBoundingClientRect());
        const route = document.querySelector(".journey-route").getBoundingClientRect();
        return points.every(point => {
          const ndc = point.clone().project(camera);
          const x = (1 + ndc.x) * innerWidth / 2, y = (1 - ndc.y) * innerHeight / 2;
          return x > 0 && x < innerWidth && y > 0 && y < route.top &&
            text.every(r => x < r.left || x > r.right || y < r.top || y > r.bottom);
        });
      }));
      c.ok("menu draws within budget on " + name, draws.calls <= 350, draws.calls);
      if (name === "desktop") {
        await h.page.locator("#playBtn").focus();
        await h.page.keyboard.press("Space");
        // Play runs the opening scene first (js/story.js, issue #31); skip it to reach play
        c.ok("Play works from the keyboard", await h.page.evaluate(() => __dbg.state === "STORY" && __dbg.story.kind === "intro"));
        await h.page.evaluate(() => __dbg.skipStory());
        c.ok("after the opening, play starts", await h.page.evaluate(() => __dbg.state === "PLAYING"));
        await frame(h.page);
        c.ok("starting play restores world landmarks and belt scale", await h.page.evaluate(() => {
          const positions = scene.getObjectByName("cosmos-nearby-landmarks").geometry.attributes.position;
          const belt = scene.getObjectByName("cosmos-asteroid-belt");
          return new THREE.Vector3().fromBufferAttribute(positions, 0).equals(Cosmos.sectors[0].landmark) &&
            new THREE.Vector3().fromBufferAttribute(positions, 6).equals(Cosmos.sectors[2].landmark) &&
            new THREE.Vector3().fromBufferAttribute(positions, 18).equals(Cosmos.sun) &&
            planets.every(p => p.group.visible) &&
            belt.position.equals(Cosmos.sectors[1].landmark) && belt.scale.equals(new THREE.Vector3(1,1,1));
        }));
        const flights = await h.page.evaluate(() => {
          const lengths = [];
          __dbg.pause = true;
          let painted = false;
          for (let i = 0; i < 3; i++) {
            __dbg.goTo(i);
            P.painted = false;
            const exit = active.exitDir || active.def.spawnDir.clone().normalize();
            P.pos.copy(active.center).addScaledVector(exit, active.radius + 1);
            DayCycle.setMoment("noon");
            startTransition(i + 1);
            const tr = transition;
            const samples = Array.from({ length: 151 }, (_, j) => tr.route.curve.getPointAt(j / 150));
            const nearby = [Cosmos.sectors[i].landmark, Cosmos.sectors[i + 1].landmark];
            const pass = Math.min(...samples.flatMap(p => nearby.map(q => p.distanceTo(q))));
            const clears = samples.every(p => planets.every(planet => p.distanceTo(planet.center) >= planet.radius - 0.05));
            updateTransition(tr.dur / 2);
            DayCycle.apply(camera, P.pos, active.center, 1, Cosmos.sun);
            const space = starfield.visible && scene.background.getHex() === 0x05060f;
            for (let j = 0; j < 500 && transition; j++) updateTransition(1 / 60);
            DayCycle.apply(camera, P.pos, active.center);
            const landed = active === planets[i + 1] && __dbg.state === "PLAYING" &&
              !starfield.visible && P.pos.distanceTo(tr.c) < 0.01;
            if (i === 1) painted = P.painted;
            lengths.push({ length: Math.round(tr.route.length), seconds: tr.dur, pass: Math.round(pass), clears, space, landed });
          }
          return { lengths, painted };
        });
        for (const [i, route] of flights.lengths.entries()) {
          c.ok("flight " + (i + 1) + " passes a landmark and stays outside terrain", route.pass < 250 && route.clears, route);
          c.ok("flight " + (i + 1) + " reaches space and returns to the landing sky", route.space && route.landed);
        }
        c.ok("flights have distinct distances and durations",
          new Set(flights.lengths.map(route => route.length)).size === 3 &&
          new Set(flights.lengths.map(route => route.seconds)).size === 3);
        c.ok("the ambush still paints the hero", flights.painted);
      } else {
        await h.page.locator('#starPick button[data-star="2"]').tap();
        c.ok("the map opens Ink Swamp on " + name, await h.page.evaluate(() => __dbg.state === "PLAYING" && __dbg.active === __dbg.planets[2]));
      }
      c.ok("no page errors on " + name, !h.errors.length, h.errors);
    } finally {
      await h.close();
    }
  }
  const h = await H.open({ query: "?fx=-cosmos" });
  try {
    c.ok("legacy switch keeps the original stars and flight", await h.page.evaluate(() => {
      startTransition(1);
      return cosmos === null && starfield.geometry.attributes.position.count === 1400 && !transition.route;
    }));
    c.ok("no page errors in legacy mode", !h.errors.length, h.errors);
  } finally {
    await h.close();
  }
  process.exitCode = c.report() ? 1 : 0;
}

main().catch(error => { console.error(error); process.exitCode = 1; });
