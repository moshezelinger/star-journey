"use strict";
// The friends come to the hero on star 4 (issue #174, js/mates.js):
// - a friend out of his cage runs to the hero, the two hands meet (the friend's palm and the hero's
//   glove), the bodies do not, the hero looks at him, and then he goes to his work;
// - a hero who runs off is not chased for long: the friend gives up and goes to work;
// - once their work is done they stand by the hero, follow him, and drop back behind him when afraid;
// - through a long fight, the hero running about: nobody jumps from place to place, stands inside the
//   hero, another friend, a cage or the ring of fire; Bowser's charge does not run through them; they
//   are in the air when his fire and his shock wave pass them;
// - after a wound one of them comes and lays a hand on the hero's shoulder, soon;
// - with ?fx=-mates they go to their work as before; no page errors.
//   node tools/mates-check.js
const H = require("./harness");

const enter = async h => {
  await h.page.evaluate(() => { window.__dbg.goTo(3); window.__dbg.step(10); });
  await h.page.waitForFunction(() => { const m = window.__dbg.FurnaceMoon.debug.models(); return ["dk", "yoshi", "toad", "bowser"].every(k => m[k].model && m[k].model.ready); }, null, { timeout: 60000 });
  await h.page.evaluate(() => {
    const d = window.__dbg, f = d.FurnaceMoon.debug, V = THREE.Vector3; f.skipToBowser();
    d.place(100, 0, f.terrainH(100, 0) + 0.05);
    for (let i = 0; i < 900 && !f.state.caged; i++) d.step(1);
    for (let i = 0; i < 300 && Drama.locked; i++) d.step(1);
    Object.assign(window, { d, f, V, L: f.layout, WHO: ["luigi", "dk", "yoshi", "toad"], models: f.models() });
    for (const k of WHO) for (let p = models[k]; p; p = p.parent) p.visible = true;
    window.go = n => { for (let i = 0; i < n; i++) { d.step(1); Characters.speaker(Dialogue.speaker); Characters.update(1 / 60); } };
    window.at = k => f.coordsOf(models[k].getWorldPosition(new V()));
    window.apart = (a, b) => Math.hypot(a.s - b.s, a.l - b.l);
    window.hero = () => f.coordsOf(d.P.pos);
    window.put = (s, l) => { d.place(s, l, f.terrainH(s, l) + 0.05); };
    // stand before a cage and open it
    window.free = who => { const i = L.cages.findIndex(c => c.who === who), c = L.cages[i], ds = c.s - 103, D = Math.hypot(ds, c.l); f.setBowser("dazed"); d.setInvuln(9); put(c.s - ds / D * 3, c.l - c.l / D * 3); go(4); f.free(i); for (let j = 0; j < 400 && Drama.locked; j++) go(1); };
    // the three who bring the fire mushroom, free and done with it
    window.bringMushroom = () => { for (const w of ["luigi", "toad", "yoshi"]) free(w); for (let i = 0; i < 60 * 16 && !f.delivered; i += 4) { d.setInvuln(2); f.setBowser("dazed"); d.step(4); } };
  });
};

(async () => {
  const t0 = Date.now();
  const hs = await Promise.all(["", "", "?fx=-mates"].map(query => H.open({ viewport: { width: 320, height: 200 }, query })));
  const [a, b, off] = hs, c = H.checker("the friends come to the hero");
  await Promise.all(hs.map(enter));

  const claps = a.page.evaluate(() => {
    const out = {}, R = { luigi: 0.36, dk: 0.85, yoshi: 0.5, toad: 0.42 }, p = new V(), q = new V();
    for (const who of ["dk", "luigi", "toad"]) {
      free(who);
      let n = 0; for (; n < 240 && !Mates.meeting; n++) { f.setBowser("dazed"); d.setInvuln(9); go(1); }
      const o = out[who] = { after: +(n / 60).toFixed(2), gap: 9, body: 9, look: 9 };
      const bones = player.userData.bones;
      for (let i = 0; i < 70 && Mates.meeting; i++) {
        f.setBowser("dazed"); go(1);
        o.body = Math.min(o.body, models[who].getWorldPosition(p).distanceTo(d.P.pos) - R[who] - 0.3);
        if (d.P.meet && d.P.meet.w > 0.95) {
          Characters.palm(models[who], p); for (const n of ["HandR_028", "HandL_020"]) o.gap = Math.min(o.gap, bones[n].getWorldPosition(q).distanceTo(p));
          const to = Characters.headAt(models[who], new V()).sub(bones.Head_011.getWorldPosition(q)), fw = player.localToWorld(new V(0, 0, 1)).sub(player.getWorldPosition(new V()));
          to.addScaledVector(d.P.up, -to.dot(d.P.up)).normalize(); o.look = Math.min(o.look, to.angleTo(fw.normalize()));
        }
      }
      o.gap = +o.gap.toFixed(2); o.body = +o.body.toFixed(2); o.look = +o.look.toFixed(2);
    }
    // the hero is far away: no chase
    free("yoshi"); put(125, 5);
    let n = 0; for (; n < 400 && f.state.met.yoshi !== "done"; n++) { d.setInvuln(9); go(1); }
    out.gaveUp = [+(n / 60).toFixed(2), !!Mates.meeting];
    for (let i = 0; i < 60 * 20 && !(f.delivered && f.slabsUp === 3); i += 4) { d.setInvuln(2); d.step(4); }
    out.work = [f.lit, f.marked, f.delivered, f.slabsUp];
    return out;
  });

  const side = b.page.evaluate(() => {
    const out = { step: 0, hero: 9, each: 9, bowser: 9, cage: 9, fire: [], wave: [], far: 0, dodged: 0 };
    bringMushroom();
    const M = ["luigi", "toad", "yoshi"], here = {};
    out.mates = M.map(k => f.isMate(k));
    const watch = () => {
      for (const k of M) {
        const x = f.state.friendAt[k], h = hero();
        if (here[k] && !Drama.locked) out.step = Math.max(out.step, apart(here[k], x));
        here[k] = { s: x.s, l: x.l };
        if (!Mates.meeting) out.hero = Math.min(out.hero, apart(x, h));
        for (const o of M) if (o !== k) out.each = Math.min(out.each, apart(x, f.state.friendAt[o]));
        for (const [i, cg] of L.cages.entries()) if (f.cages[i] !== "open") out.cage = Math.min(out.cage, apart(x, cg));
        if (f.bowser.state === "charge") out.bowser = Math.min(out.bowser, apart(x, f.bowser));
      }
    };
    // stands by him, goes with him
    d.P.health = 3; put(94, 0);
    for (let i = 0; i < 300; i++) { d.setInvuln(2); f.setBowser("idle"); go(1); watch(); }
    out.calm = M.map(k => +apart(at(k), hero()).toFixed(1));
    const ahead = () => M.map(k => { const x = f.state.friendAt[k], h = hero(), B = f.bowser, D = apart(B, h); return ((x.s - h.s) * (B.s - h.s) + (x.l - h.l) * (B.l - h.l)) / D; });
    const bold = ahead();
    d.P.health = 1;
    for (let i = 0; i < 260; i++) { d.setInvuln(2); if (f.bowser.state !== "crouch" || f.bowser.t > 0.9) f.setBowser("crouch"); go(1); }
    const timid = ahead(); out.back = M.map((k, i) => +(bold[i] - timid[i]).toFixed(2));
    for (const k in here) delete here[k];
    d.P.health = 3; put(116, 4);
    for (let i = 0; i < 260; i++) { d.setInvuln(2); f.setBowser("idle"); go(1); watch(); }
    out.followed = M.map(k => +apart(at(k), hero()).toFixed(1));

    // each attack three times, the hero in a different place each time
    const spots = [[93, 2], [111, -4], [100, 8]];
    const up = k => { const m = models[k], p = m.getWorldPosition(new V()), g = f.coordsOf(p); return p.distanceTo(f.worldPos(g.s, g.l, 0)) - f.floorAt(g.s, g.l, 2); };
    for (const [s, l] of spots) {
      for (const st of ["snort", "inhale", "crouch"]) {
        put(s, l); f.state.wave = null; for (let i = 0; i < 170; i++) { d.setInvuln(2); f.setBowser("idle"); go(1); watch(); }
        f.setBowser(st); let was = null, r0 = 0; const seen = {};
        for (let i = 0; i < 300; i++) {
          d.setInvuln(2); if (f.bowser.state === "idle") f.setBowser("idle");
          go(1); watch();
          const B = f.bowser;
          for (const k of M) {
            const x = f.state.friendAt[k];
            if (B.state === "breath") { const by = Math.atan2(x.l - B.l, x.s - B.s) - B.fireA, ang = Math.atan2(Math.sin(by), Math.cos(by)); if (seen[k] !== undefined && seen[k] * ang < 0 && Math.abs(ang) < 0.3 && apart(x, B) < 1.4 + B.fireReach) out.fire.push(+up(k).toFixed(2)); seen[k] = ang; } else delete seen[k];
            if (f.wave && r0 < apart(x, { s: f.wave.cs, l: f.wave.cl }) && f.wave.r >= apart(x, { s: f.wave.cs, l: f.wave.cl })) out.wave.push(+up(k).toFixed(2));
          }
          r0 = f.wave ? f.wave.r : 0;
        }
      }
    }
    out.dodged = Crew.log.filter(x => x.move === "dodge").length;
    // a wound
    put(96, 0); for (let i = 0; i < 240; i++) { f.setBowser("idle"); d.setInvuln(0); go(1); }
    d.P.health = 3; hurtWind(d.P.face.clone().negate(), "impact");
    let n = 0; for (; n < 900 && !Mates.meeting; n++) { if (!Drama.locked) out.sinceScene = (out.sinceScene || 0) + 1; f.setBowser("idle"); go(1); }
    out.care = Mates.meeting && Mates.meeting.kind; out.sinceScene = +(out.sinceScene / 60).toFixed(2); out.touch = 9;
    const who = Mates.meeting && Mates.meeting.who, p = new V();
    for (let i = 0; i < 100 && Mates.meeting; i++) { f.setBowser("idle"); go(1); if (Mates.meeting && Mates.meeting.t > 0.5 && Mates.meeting.t < 1.2) { Characters.palm(models[who], p); p.sub(d.P.pos); out.high = +p.dot(d.P.up).toFixed(2); out.touch = Math.min(out.touch, p.addScaledVector(d.P.up, -p.dot(d.P.up)).length()); } }
    // the last round: outside the ring of fire
    f.state.met = Object.assign(f.state.met); free("dk");
    for (let i = 0; i < 900 && (Drama.locked || f.slabsUp < 3); i++) { d.setInvuln(2); go(1); }
    out.ring = 99; const spin = [[94, 0], [103, 9.5], [112, 0], [103, -9.5]];
    for (const [s, l] of spin) { put(s, l); for (let i = 0; i < 200; i++) { d.setInvuln(2); go(1); if (i > 60) for (const k of WHO) if (f.isMate(k)) out.ring = Math.min(out.ring, apart(f.state.friendAt[k], L.arena)); } }
    out.last = WHO.filter(k => f.isMate(k)).length;
    for (const k of ["step", "hero", "each", "bowser", "cage", "ring", "touch"]) out[k] = +out[k].toFixed(2);
    return out;
  });

  const still = off.page.evaluate(() => {
    free("luigi"); let met = 0; for (let i = 0; i < 60 * 9; i++) { f.setBowser("dazed"); d.setInvuln(2); go(1); if (Mates.meeting || d.P.meet && d.P.meet.w) met++; }
    return { met, bank: +apart(at("luigi"), { s: L.bank.s, l: L.bank.l + 0.5 }).toFixed(2), lit: f.lit };
  });

  const [r, s, o] = await Promise.all([claps, side, still]), J = JSON.stringify, five = [r.dk, r.luigi, r.toad];
  c.ok("out of the cage he runs to the hero, and the hands meet", five.every(x => x.after < 1.5 && x.gap < 0.26), J(r));
  c.ok("the bodies keep apart while they clap", five.every(x => x.body > -0.06), five.map(x => x.body));
  c.ok("the hero turns to him", five.every(x => x.look < 0.4), five.map(x => x.look));
  c.ok("a hero who is far away is not chased, and the work gets done", r.gaveUp[0] < 4 && !r.gaveUp[1] && r.work.join() === "true,true,true,3", [r.gaveUp, r.work]);
  c.ok("their work done, they stand by the hero and go with him", s.mates.every(Boolean) && s.calm.every(x => x < 5) && s.followed.every(x => x < 6), [s.mates, s.calm, s.followed]);
  c.ok("afraid, they drop back behind him", s.back.every(x => x > 0.3), s.back);
  c.ok("no jumps from place to place", s.step < 0.2, s.step);
  c.ok("nobody stands inside the hero, another friend or a cage", s.hero > 0.6 && s.each > 0.7 && s.cage > 1.4, [s.hero, s.each, s.cage]);
  c.ok("Bowser's charge does not run through a friend", s.bowser > 1.3, [s.bowser, s.dodged]);
  c.ok("in the air when his fire passes them", s.fire.length > 2 && s.fire.every(x => x > 0.7), s.fire);
  c.ok("in the air when his shock wave passes them", s.wave.length > 5 && s.wave.every(x => x > 0.7), s.wave);
  c.ok("after a wound a friend comes and lays a hand on him", s.care === "care" && s.sinceScene < 1.6 && s.touch < 0.42 && s.high > 0.6 && s.high < 1.3, [s.care, s.sinceScene, s.touch, s.high]);
  c.ok("in the last round all four stand with him, outside the ring of fire", s.last === 4 && s.ring > 7, [s.last, s.ring]);
  c.ok("?fx=-mates: to work as before", o.met === 0 && o.bank < 0.3 && o.lit, o);
  c.ok("no page errors", hs.every(x => !x.errors.length), hs.flatMap(x => x.errors).slice(0, 3));
  c.report(); console.log(Math.round((Date.now() - t0) / 1000) + " s");
  await Promise.all(hs.map(x => x.close()));
})();
