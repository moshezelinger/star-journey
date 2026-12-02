"use strict";
// Filmstrips of the three flights between the stars (issue #51): one row per flight, frames from the
// take-off to just after the landing, launched the way play launches them (the hero at the gate and the
// follow camera settled behind him). Saves tools/out/<label>-flights.jpg and prints draw calls and
// triangles in the middle of each flight.
//   node tools/flight-frames.js [label] [--heading=90]
const path = require("path");
const { execFileSync } = require("child_process");
const H = require("./harness");

const MARKS = (process.env.MARKS || "0.03,0.1,0.2,0.32,0.45,0.58,0.7,0.82,0.93,0.99").split(",").map(Number);

async function main() {
  const label = process.argv.slice(2).find(a => !a.startsWith("--")) || "flight";
  const heading = +((process.argv.find(a => a.startsWith("--heading=")) || "--heading=0").split("=")[1]);
  const h = await H.open({ viewport: { width: 480, height: 270 } });
  const shots = [], info = [];
  try {
    for (let i = 0; i < 3; i++) {
      await h.page.evaluate(([i, heading]) => {
        __dbg.pause = true;
        __dbg.goTo(i);
        P.painted = true;                        // no ambush: the flight on its own
        DayCycle.setMoment("noon");
        hint("", 1);
        const up = active.exitDir.clone().normalize();
        const pos = active.center.clone().addScaledVector(up, active.radius + 0.5);
        const a = new THREE.Vector3(0, 0, 1).applyAxisAngle(up, heading * Math.PI / 180);
        teleportPlayer(pos, projectTangent(a, up));
        for (let j = 0; j < 90; j++) updateCameraFollow(1 / 60, 0);
        startTransition(i + 1);
        // step the flight by hand at 60 frames a second, so the frames do not depend on the machine
        window.__flightStep = k => { while (transition && transition.t / transition.dur < k) updateTransition(1 / 60); };
      }, [i, heading]);
      for (const k of MARKS) {
        await h.page.evaluate(k => __flightStep(k), k);
        const r = await h.page.evaluate(() => new Promise(res => requestAnimationFrame(() => requestAnimationFrame(() => res({ ...renderer.info.render })))));
        if (k === 0.45) info.push({ flight: i + 1, calls: r.calls, triangles: r.triangles });
        shots.push(await h.shot("ff-" + i + "-" + MARKS.indexOf(k)));
      }
    }
    if (h.errors.length) throw new Error(h.errors.join("\n"));
  } finally {
    await h.close();
  }
  const out = path.join(H.OUT, label + "-flights.jpg");
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...shots.flatMap(f => ["-i", f]),
    "-filter_complex", shots.map((_, j) => "[" + j + ":v]").join("") + "xstack=inputs=" + shots.length + ":layout=" +
      shots.map((_, j) => (j % MARKS.length) * 480 + "_" + Math.floor(j / MARKS.length) * 270).join("|") + ",scale=iw/2:-1",
    "-q:v", "4", out]);
  console.table(info);
  console.log("saved", out);
}

main().catch(error => { console.error(error); process.exitCode = 1; });
