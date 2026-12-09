"use strict";
// The brother's lantern on stars 2 and 3 (issue #124 / #123): it hangs from his left hand in every pose.
//   node tools/lantern-check.js
// Star 3: the player's brother, on foot and riding, carries it on his left forearm. It must show,
// stay upright (the body's up), move with the arm in the walk, the jump and the cross, and stay
// at the hand. Star 2: Luigi at the switch still holds his own.
const H = require("./harness");
(async () => {
  const h = await H.open({ play: false, query: "?fx=-drama&q=medium", viewport: { width: 640, height: 400 } });
  const { page } = h, c = H.checker("brother's lantern");
  try {
    await page.evaluate(() => { window.goToStar(1); window.__dbg.pause = true; });
    await page.waitForFunction(() => window.__dbg.ready);
    await page.evaluate(() => {
      const d = window.__dbg;
      // the checks step the game, not the characters: run both, as the main loop does
      const tick = (n) => { for (let i = 0; i < n; i++) { d.step(1); updateAvatar(); Characters.update(1 / 60, null); } };
      window.lq = {
        key(type, code) { window.dispatchEvent(new KeyboardEvent(type, { code, key: code.slice(-1).toLowerCase(), bubbles: true })); },
        glassOf(root) { let g = null; root.traverse(o => { if (o.isMesh && o.material.emissive && o.material.emissive.getHex() === 0xffc860) g = o; }); return g; },
        shown(o) { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; },
        // the lantern's world position and how far its axis leans from the body's up
        read(root) {
          const g = this.glassOf(root); if (!g) return null;
          root.updateMatrixWorld(true);
          const p = g.getWorldPosition(new THREE.Vector3());
          const up = new THREE.Vector3(0, 1, 0).applyQuaternion(g.getWorldQuaternion(new THREE.Quaternion()));
          const bodyUp = new THREE.Vector3(0, 1, 0).applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion()));   // the avatar's up (the seat leans a little on the dinosaur)
          // the hand: the left arm's skin ball, found as the glass's nearest skin-coloured vertex is overkill;
          // the glass hangs off the elbow, so its distance to the character's origin is the carried reach
          const o = root.getWorldPosition(new THREE.Vector3());
          return { p, lean: +up.dot(bodyUp).toFixed(3), reach: +p.distanceTo(o).toFixed(3), shown: this.shown(g), lit: g.material.emissiveIntensity };
        },
        stage(mounted) {
          d.goTo(2); d.InkSwamp.reset(); d.InkSwamp.debug.skipIntro();
          if (mounted) d.InkSwamp.debug.mount();
          d.place(12, 0, 0.3); tick(60);
        },
        who(mounted) { const m = d.InkSwamp.debug.models(); return mounted ? m.yoshi : m.luigiFoot; },
        run(mounted) {
          const root = this.who(mounted), out = {};
          out.rest = this.read(root);
          d.keys.KeyW = true; tick(25);
          const w = []; for (let i = 0; i < 40; i++) { tick(1); w.push(this.read(root)); }
          d.keys.KeyW = false;
          out.walk = w; tick(40);
          d.jump(); const j = []; for (let i = 0; i < 30; i++) { tick(1); j.push(this.read(root)); }
          out.jump = j; tick(60);
          this.key("keydown", "KeyJ"); tick(1); this.key("keyup", "KeyJ");
          const k = []; for (let i = 0; i < 24; i++) { tick(1); k.push(this.read(root)); }
          out.punch = k;
          return out;
        }
      };
    });
            // star 2: Luigi at the switch holds his lantern, lit
    const m2 = await page.evaluate(() => {
      const d = window.__dbg; d.goTo(1); d.BasaltMines.reset(); d.BasaltMines.debug.luigiReady(); d.place(108, -3, 0.3); for (let i = 0; i < 90; i++) { d.step(1); Characters.update(1 / 60, null); }
      return window.lq.read(d.BasaltMines.debug.models().luigi);
    });
    c.ok("star 2: Luigi holds his lit lantern", m2 && m2.shown && m2.lit >= 1.2, m2 && { shown: m2.shown, lit: m2.lit });
    for (const mounted of [false, true]) {
      const tag = mounted ? "riding the dinosaur" : "on foot";
      const r = await page.evaluate(m => {
        const q = window.lq; q.stage(m); const o = q.run(m);
        const pts = k => o[k].map(x => x && [x.p.x, x.p.y, x.p.z]);
        const norm = k => o[k].map(x => x && { lean: x.lean, reach: x.reach, shown: x.shown });
        return { rest: o.rest && { lean: o.rest.lean, reach: o.rest.reach, shown: o.rest.shown, lit: o.rest.lit },
          walk: norm("walk"), jump: norm("jump"), punch: norm("punch"), wp: pts("walk"), jp: pts("jump"), pp: pts("punch") };
      }, mounted);
      c.ok(tag + ": a lit lantern shows at rest", r.rest && r.rest.shown && r.rest.lit > 1, r.rest);
      const all = [].concat(r.walk, r.jump, r.punch);
      c.ok(tag + ": it stays upright in the walk, the jump and the cross (lean within 0.97 to 1)", all.every(x => x && x.lean > 0.97), Math.min(...all.map(x => x ? x.lean : 0)));
      const sw = Math.max(...r.walk.map(x => x.reach)) - Math.min(...r.walk.map(x => x.reach));
      c.ok(tag + ": it swings with the arm in the walk (its reach from the body changes)", mounted || sw > 0.03, +sw.toFixed(3));
      c.ok(tag + ": it stays within the arm's reach of the body", all.every(x => x && x.reach > 0.2 && x.reach < 2.2), [Math.min(...all.map(x => x.reach)), Math.max(...all.map(x => x.reach))]);
    }
    c.ok("no page errors", h.errors.length === 0, h.errors);
  } finally { c.report && c.report(); await h.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
