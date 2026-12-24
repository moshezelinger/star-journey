"use strict";
// The friends in the fight with Bowser (issue #174): one row for each thing that happens, one
// column for each friend, seen from the front at the height of his move. The frame shows what the
// game drew: the level's own state, the crew's choice of move, the character engine's pose.
// Prints draw calls and triangles over the arena. Writes docs/frames/crew-<label>.jpg (the moves: tools/out).
//   node tools/crew-frames.js <label> [--moves [--only=point,reach]] [-crew]
// --moves: every move of js/crew.js by each friend, instead of the events.
const H = require("./harness");
const path = require("path");
const sharp = require("sharp");
const label = process.argv[2] || "now", every = process.argv.includes("--moves"), off = process.argv.includes("-crew");
const WHO = ["luigi", "dk", "yoshi", "toad"], S = 230;

(async () => {
  const h = await H.open({ query: "?q=high" + (off ? "&fx=-crew" : ""), viewport: { width: S, height: S } });
  const { page } = h, ev = (fn, arg) => page.evaluate(fn, arg);
  try {
    await ev(() => { window.goToStar(3); window.__dbg.step(30); });
    await page.waitForFunction(() => { const m = window.__dbg.FurnaceMoon.debug.models(); return ["dk", "yoshi", "toad", "bowser"].every(k => m[k].model && m[k].model.ready); }, null, { timeout: 60000 });
    await ev(() => {
      const d = window.__dbg, f = d.FurnaceMoon.debug; f.skipToBowser();
      d.place(100, 0, f.terrainH(100, 0) + 0.05); for (let i = 0; i < 900 && !f.state.caged; i++) d.step(1);
      for (let i = 0; i < 300 && Drama.locked; i++) d.step(1);
      window.go = n => { for (let i = 0; i < n; i++) { f.state.hazard = f.state.hazard; d.step(1); Characters.speaker(Dialogue.speaker); Characters.update(1 / 60); } };
      // Bowser keeps to one state for the picture, so the frame waits for the friends and not for him
      window.hold = state => { if (["rain", "fissure"].includes(state)) state = "crouch"; f.setBowser(state); };
      window.portrait = who => {
        const o = f.models()[who], up = o.getWorldPosition(new THREE.Vector3()).sub(d.FurnaceMoon.debug.worldPos(0, 0, 0)), V = THREE.Vector3;
        const at = o.getWorldPosition(new V()), c = f.coordsOf(at), u = f.dirAt(c.s, c.l), fw = new V(0, 0, 1).applyQuaternion(o.getWorldQuaternion(new THREE.Quaternion()));
        fw.addScaledVector(u, -fw.dot(u)).normalize(); const side = new V().crossVectors(u, fw);
        const hgt = { luigi: 1.8, dk: 3.1, yoshi: 1.7, toad: 1.2 }[who];
        const base = f.worldPos(c.s, c.l, f.terrainH(c.s, c.l) + 0.25);
        camera.position.copy(base).addScaledVector(fw, hgt * 1.2).addScaledVector(side, hgt * 0.6).addScaledVector(u, hgt * 0.75); camera.up.copy(u);
        const was = f.state.cageMeshes.map(m => m.g.visible); f.state.cageMeshes.forEach(m => { m.g.visible = false; });
        const hide = [f.models().bowser, d.player].filter(Boolean), vis = hide.map(x => x.visible); hide.forEach(x => { x.visible = false; });
        camera.lookAt(base.clone().addScaledVector(u, hgt * 0.52)); camera.updateMatrixWorld(); renderer.render(scene, camera);
        hide.forEach((x, i) => { x.visible = vis[i]; }); f.state.cageMeshes.forEach((m, i) => { m.g.visible = was[i]; });
        return renderer.domElement.toDataURL("image/png");
      };
    });
    const rows = [], put = async (name, pick) => {
      const row = { name, tiles: [] };
      for (const who of WHO) { const url = await ev(who => { go(0); return portrait(who); }, who); row.tiles.push(Buffer.from(url.split(",")[1], "base64")); row.tiles.at(-1).move = await ev(who => typeof Crew !== "undefined" && Crew.feels(who) ? Crew.feels(who).move || "" : "", who); }
      rows.push(row); console.log(name.padEnd(10), row.tiles.map(t => t.move).join(" "));
    };
    if (every) {
      const names = await ev(() => Object.keys(Crew.MOVES));
      const only = (process.argv.find(a => a.startsWith("--only=")) || "").slice(7).split(",").filter(Boolean);
      for (const n of names.filter(n => !only.length || only.includes(n))) {
        await ev(n => { const E = Crew.EVENTS.freed, was = E.say, own = E.own; E.say = { luigi: [n], dk: [n], yoshi: [n], toad: [n] }; delete E.own;
          const M = __dbg.FurnaceMoon.debug.models(); __dbg.FurnaceMoon.debug.setBowser("idle"); go(150); __dbg.FurnaceMoon.debug.setBowser("idle"); Crew.event("freed"); go(26 + Math.round(24 * 0.5)); E.say = was; E.own = own; }, n);
        await put(n);
      }
    } else {
      const f = "__dbg.FurnaceMoon.debug";
      const scenes = {
        calm: `for (let i = 0; i < 9; i++) { ${f}.setBowser("idle"); go(40); }`,
        snort: `${f}.setBowser("idle"); go(2); ${f}.setBowser("snort"); go(42)`,
        inhale: `${f}.setBowser("idle"); go(2); ${f}.setBowser("inhale"); go(42)`,
        crouch: `${f}.setBowser("idle"); go(2); ${f}.setBowser("crouch"); go(42)`,
        hurt: `${f}.setBowser("idle"); go(10); Crew.event("hurt"); go(42)`,
        crack: `Crew.event("crack", "dk"); go(36)`,
        freed: `go(90); ${f}.setBowser("idle"); Crew.event("freed", "luigi"); go(40)`,
        "last heart": `__dbg.P.health = 1; for (let i = 0; i < 6; i++) { ${f}.setBowser("idle"); go(50); }`
      };
      for (const [name, run] of Object.entries(scenes)) { await ev(run); await put(name); }
    }
    const cost = await ev(() => { const d = window.__dbg, f = d.FurnaceMoon.debug; const u = f.dirAt(86, 0); camera.up.copy(u); camera.position.copy(f.worldPos(84, 0, 9)); camera.lookAt(f.worldPos(103, 0, 1)); camera.updateMatrixWorld(); renderer.render(scene, camera); return Object.assign({}, { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }); });
    console.log("over the arena", JSON.stringify(cost));
    const bar = 22, svg = (t, w, s) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${bar}"><rect width="100%" height="100%" fill="#111"/><text x="6" y="16" font-family="sans-serif" font-size="${s || 14}" fill="#fff">${t}</text></svg>`);
    // two events side by side, so the sheet stays readable
    const cols = every ? 3 : 2, per = Math.ceil(rows.length / cols), W = S * 4 + 8, tiles = [];
    rows.forEach((r, i) => {
      const x = Math.floor(i / per) * W, y = (i % per) * (S + bar);
      r.tiles.forEach((t, k) => { tiles.push({ input: t, left: x + k * S, top: y + bar }, { input: svg((k ? "" : r.name + ": ") + t.move, S), left: x + k * S, top: y }); });
    });
    const out = path.join(__dirname, "..", ...(every ? ["tools", "out"] : ["docs", "frames"]), "crew-" + label + ".jpg");
    await sharp({ create: { width: W * cols, height: per * (S + bar), channels: 3, background: "#111" } }).composite(tiles).jpeg({ quality: 82 }).toFile(out);
    console.log("sheet", out);
    if (h.errors.length) console.log("errors", h.errors);
  } finally { await h.close(); }
})().catch(e => { console.error(e); process.exit(1); });
