// The characters take part on every star (issue #174): the brothers clap hands on star 1, the brother
// faces the beetle beside the hero on star 2, the mushroom friend stays through the fight on star 3,
// and the young villain has feelings of his own on star 4 (js/crew.js, js/mates.js). And before the
// fights: the brother follows the hero from the balcony (star 1), the brother and the dinosaur the
// player moves show what happens to them (star 3), the four friends watch from the crater's rim (star 4).
//   node tools/crew-stars-check.js                  -> about a minute and a half; add numbers to run some stars: 1 3
//   node tools/crew-stars-check.js --sheet <label>  -> also writes docs/frames/crew-stars-<label>.jpg
const path = require("path");
const H = require("./harness.js");
const args = process.argv.slice(2), at = args.indexOf("--sheet"), label = at >= 0 ? args[at + 1] : null;
const only = args.filter((a, i) => /^[1-4]$/.test(a) && (at < 0 || i !== at + 1)).map(Number), wants = n => !only.length || only.includes(n);
const c = H.checker("the characters take part on every star"), tiles = [];

// every star in a page of its own, two at a time
async function star(n, run) {
  if (!wants(n)) return;
  const h = await H.open({ viewport: { width: 800, height: 450 }, query: "?q=high" }), p = h.page, mine = [];
  await p.evaluate(i => { goToStar(i); __dbg.step(30); }, n - 1);
  await p.evaluate(() => {
    window.d = __dbg;
    window.go = k => { for (let i = 0; i < k; i++) { d.step(1); Characters.speaker(Dialogue.speaker); Characters.update(1 / 60); } };
    window.until = (test, most) => { let i = 0; for (; i < most && !test(); i++) go(1); return i < most; };
    window.did = (who, why) => Crew.log.filter(x => x.who === who && x.why === why).map(x => x.move);
  });
  const shot = async () => {
    if (!label) return;
    await p.evaluate(() => { P.invuln = 0; player.visible = true; }); await p.waitForTimeout(200);
    mine.push(await p.screenshot());
  };
  try { await run((f, a) => p.evaluate(f, a), shot); }
  catch (e) { c.ok("star " + n + " ran to its end", false, String(e).slice(0, 300)); }
  c.ok("star " + n + ": no script errors", !h.errors.length, h.errors.slice(0, 3));
  await h.close();
  tiles[n - 1] = (tiles[n - 1] || []).concat(mine);
}

const one = () => star(1, async (ev, shot) => {
  let r = await ev(() => {
    window.wg = d.WindGardens.debug; const B = wg.layout.balcony; window.B = B;
    d.place(B.s0 + 1.4, 5, B.top + 0.1); go(5);
    let out = false; const met = until(() => { const a = wg.state.luigiAt; if (a && (a.s < B.s0 || a.s > B.s1 || a.l < B.l0 || a.l > B.l1)) out = true; return Mates.meeting && Mates.meeting.hit; }, 400);
    const me = wg.models().luigi.getWorldPosition(new THREE.Vector3());
    go(2);
    return { met, out, gap: me.distanceTo(d.P.pos), hand: !!(P.meet && P.meet.hand), palm: P.meet && P.meet.hand ? P.meet.hand.distanceTo(d.P.pos) : 0 };
  });
  c.ok("star 1: the brother runs to the hero on the balcony and they clap hands", r.met && r.hand && r.gap < 1.6 && r.gap > 0.8 && !r.out, r);
  await shot();
  r = await ev(() => {
    until(() => wg.state.hopT !== undefined, 300); go(150);
    const L = wg.layout.cart, a = wg.coordsOf(wg.models().luigi.position.clone().normalize());
    return { off: Math.hypot(a.s - (L.s - 2), a.l - (L.l + 3)), gate: wg.gateOpen, feels: !!Crew.feels("luigi") };
  });
  c.ok("star 1: then he jumps down to the cart and waits there, still part of it", r.off < 0.6 && r.gate && r.feels, r);
});

const two = () => star(2, async (ev, shot) => {
  let r = await ev(() => {
    window.bm = d.BasaltMines.debug; const W = bm.layout.spur.wallS;
    bm.state.talked.landing = bm.state.talked.wall = true; bm.brother.state = "wall"; bm.brother.s = bm.layout.luigiWall.s; d.P.hasPower = true;
    for (let k = 0; k < 3; k++) { d.place(W - 1.6, 0, 0.05); d.P.face.copy(bm.worldPos(W, 0, 0).sub(bm.worldPos(W - 1.6, 0, 0))).normalize(); d.powerPunch(); go(40); }
    d.place(40, 0, 0.3); d.camDir.copy(bm.worldPos(46, 0, 0).sub(bm.worldPos(40, 0, 0))).normalize(); d.setInvuln(99);
    const came = until(() => bm.brother.state === "with", 400);
    return { came, state: bm.brother.state };
  });
  c.ok("star 2: the wall open, the brother runs in and stands with the hero before the beetle", r.came, r);
  r = await ev(() => {
    until(() => bm.beetle.state === "alert", 600); go(24);
    const f = Crew.feels("luigi"), a = bm.brother.at;
    return { fear: f.fear, told: did("luigi", "tell:snort"), gap: Math.hypot(a.s - 40, a.l) };
  });
  c.ok("star 2: he is afraid when it scrapes the ground, and stays near the hero", r.fear > 0.4 && r.told.length > 0 && r.gap < 5, r);
  await shot();
  r = await ev(() => {
    let least = 99, charges = 0, was = "", side = 1;
    for (let i = 0; i < 1500 && charges < 3; i++) {
      const e = bm.beetle, a = bm.brother.at;
      if (e.state === "recover" && was === "stuck") { e.s = 45; e.l = 0; }
      if (e.state === "charge" && was !== "charge") { charges++; side = -side; }
      was = e.state;
      d.setInvuln(9); d.place(40, e.state === "charge" ? 6 * side : 0, 0.3); go(1);
      if (e.state === "charge") least = Math.min(least, Math.hypot(e.s - a.s, e.l - a.l));
    }
    until(() => bm.beetle.state === "stuck", 400); go(30);
    return { least, charges, open: did("luigi", "open"), at: bm.brother.at };
  });
  c.ok("star 2: he keeps out of the way of three charges", r.charges === 3 && r.least > 1.2, r);
  c.ok("star 2: the beetle is stuck: he calls the hero to strike", r.open.length > 0, r);
  r = await ev(() => {
    const e = bm.beetle; d.place(e.s - e.fs * 1.7, e.l - e.fl * 1.7, 0.05); d.P.face.copy(bm.worldPos(e.s, e.l, 0).sub(d.P.pos.clone())).normalize(); d.powerPunch();
    const beaten = until(() => bm.beetle.dead, 90), met = until(() => Mates.meeting && Mates.meeting.hit, 260);
    return { beaten, met, beat: did("luigi", "beat") };
  });
  c.ok("star 2: it is down: he is glad, and they clap hands", r.beaten && r.met && r.beat.length > 0, r);
  await shot();
  r = await ev(() => { const on = until(() => bm.brother.state === "switch", 900); return { on, fought: bm.brother.fought }; });
  c.ok("star 2: then he runs ahead to the switch", r.on && r.fought, r);
});

const three = () => star(3, async (ev, shot) => {
  let r = await ev(() => {
    window.sw = d.InkSwamp.debug; const X = sw.state, F = sw.layout.ferry;
    for (let i = 0; i < 660 && Drama.id === "swamp-curse"; i++) d.step(1);
    Drama.dismiss(); d.step(5); sw.mount(); d.step(5); for (let i = 0; i < 300 && Drama.locked; i++) d.step(1);
    X.toadFree = X.toadSpoke = X.bridgeBroken = true; X.toadT = 9; X.marioScene = "waiting"; X.coins = d.P.coins = F.fare;
    d.place(F.s0 + 0.5, 0, F.deckY); d.step(60 * 8);
    d.place(153.5, -2, 0.3); d.setInvuln(99);
    until(() => sw.fight.state === "prowl" && !Drama.locked, 400); go(60);
    const calm = Crew.feels("toad").fear; until(() => sw.fight.state === "windup", 400); go(40);
    return { calm, fear: Crew.feels("toad").fear, told: did("toad", "tell:snort"), at: X.toadAt };
  });
  c.ok("star 3: the mushroom friend gets off the raft and is afraid when the painted hero winds up", r.at && r.fear > r.calm + 0.1 && r.told.length > 0, r);
  await shot();
  r = await ev(() => {
    let least = 99, n = 0, was = "";
    for (let i = 0; i < 1400 && n < 3; i++) {
      const f = sw.fight, a = sw.state.toadAt; d.setInvuln(9); go(1);
      if (f.state === "dash") least = Math.min(least, Math.hypot(f.s - a.s, f.l - a.l)); else if (was === "dash") { n++; d.place([157, 160, 155][n % 3], [3, -3, -1][n % 3], 0.3); }
      was = f.state;
    }
    return { least, n };
  });
  c.ok("star 3: he keeps out of the way of three charges", r.n === 3 && r.least > 0.9, r);
  r = await ev(() => {
    d.health = 3; d.place(155, -1, 0.2); d.setInvuln(0);
    const hit = until(() => { if (sw.fight.state !== "dash") d.place(155, -1, 0.2); return d.health < 3; }, 1200);
    const came = until(() => { d.setInvuln(9); return Mates.meeting && Mates.meeting.kind === "care" && Mates.meeting.hit; }, 400);
    go(6); return { hit, came, felt: did("toad", "hurt") };
  });
  c.ok("star 3: a charge hits the riders: he runs up and lays a hand on them", r.hit && r.came && r.felt.length > 0, r);
  await shot();
  r = await ev(() => {
    until(() => !Mates.meeting, 200); d.setInvuln(99);
    const X = sw.state.fight; X.trunk = sw.layout.trunks[0]; X.state = "stuck"; X.t = 0; sw.state.holding = true; d.place(X.s - 1.5, X.l, 0.2);
    const before = Crew.feels("toad").hope; go(50);
    return { before, hope: Crew.feels("toad").hope, beat: did("toad", "beat"), cured: sw.fight.cured };
  });
  c.ok("star 3: the mushroom works: he takes heart", r.cured === 1 && r.beat.length > 0 && r.hope > r.before + 0.1, r);
});

const four = () => star(4, async (ev, shot) => {
  let r = await ev(() => {
    window.f = d.FurnaceMoon.debug; f.skipToJrFight(); f.giveDeflect(); d.place(62, 0, 0.3);
    until(() => f.jr.state !== "wait" && !Drama.locked && !Dialogue.speaker, 600);
    d.setInvuln(0); d.health = 3; const h0 = Crew.feels("jr").hope;
    const hit = until(() => { d.place(62, 0, 0.3); return d.health < 3; }, 900); go(24);
    return { hit, h0, hope: Crew.feels("jr").hope, glad: did("jr", "hurt") };
  });
  c.ok("star 4: the hero is hit: the young villain is glad", r.hit && r.hope > r.h0 + 0.1 && r.glad.length > 0, r);
  await shot();
  r = await ev(() => {
    until(() => { d.setInvuln(9); d.place(62, 8, 0.3); return did("jr", "missed").length > 0; }, 1500);
    return { cross: did("jr", "missed") };
  });
  c.ok("star 4: the paint rolls past the hero: he is cross", r.cross.length > 0, r);
  await ev(() => go(12)); await shot();
  r = await ev(() => {
    let sent = false; const calm = Crew.feels("jr").fear;
    const blind = until(() => {
      d.setInvuln(9); if (!sent) d.place(62, 0, 0.05);
      const b = f.balls.find(x => !x.back);
      if (b && !sent && Math.hypot(b.s - 62, b.l) < 2.4) { d.P.face.copy(f.worldPos(b.s, b.l, 0).sub(f.worldPos(62, 0, 0))).normalize(); d.camDir.copy(d.P.face); d.punch(); sent = true; } else if (!f.balls.length) sent = false;
      return f.jr.state === "blind";
    }, 1500);
    go(20); return { blind, calm, fear: Crew.feels("jr").fear, stung: did("jr", "stung") };
  });
  c.ok("star 4: his paint comes back at him: he is thrown and afraid", r.blind && r.fear > r.calm + 0.2 && r.stung.length > 0, r);
  await shot();
});

const mill = () => star(1, async (ev, shot) => {
  let r = await ev(() => {
    window.wg = d.WindGardens.debug; for (const k of ["landing", "lantern"]) wg.state.talks[k] = true;
    d.place(110, 0, wg.terrainH(110, 0) + 0.3); go(20); const before = Crew.count;
    wg.state.talks.mill = true; d.place(124, -9, wg.terrainH(124, -9) + 0.1); d.setInvuln(99); go(40);
    return { before, count: Crew.count };
  });
  c.ok("star 1: from the talk at the mill on, the brother on the balcony is part of it", r.before === 0 && r.count === 1, r);
  r = await ev(() => {
    const B = wg.state.blades, stop = a => { B.state = "braking"; B.w = 0.009; B.angle = a; go(60); };
    stop(Math.PI / 2); const wrong = did("luigi", "wrong"), hope = Crew.feels("luigi").hope; until(() => B.state === "spin", 900);
    stop(Math.PI); for (let i = 0; i < 300 && Drama.locked; i++) go(1);
    return { wrong, open: did("luigi", "open"), hope, after: Crew.feels("luigi").hope, ready: wg.state.climbReady };
  });
  c.ok("star 1: the wrong blade: he is sorry; the ladder comes to rest: he takes heart and calls", r.wrong.length > 0 && r.ready && r.open.length > 0 && r.after > r.hope, r);
  r = await ev(() => {
    const M = wg.layout.mill; d.place(M.hubS - 0.6, 0, 0.1); until(() => wg.state.climb, 60); go(50);
    const f = Crew.feels("luigi"); return { climb: !!wg.state.climb, told: did("luigi", "tell:climb"), eye: f.eye, on: FriendView.on };
  });
  c.ok("star 1: the hero climbs the blade: his brother worries for him", r.climb && r.told.length > 0, r);
  await shot();
});

const pair = () => star(3, async (ev, shot) => {
  let r = await ev(() => {
    window.sw = d.InkSwamp.debug; const Y = sw.layout.yoshi;
    for (let i = 0; i < 660 && Drama.id === "swamp-curse"; i++) d.step(1);
    Drama.dismiss(); d.step(5); d.place(Y.s - 3.6, Y.l, 0.3); d.setInvuln(99); go(70);
    return { hello: did("yoshi", "visit"), count: Crew.count };
  });
  c.ok("star 3: the dinosaur greets the brother who comes to him", r.hello.length > 0 && r.count === 2, r);
  await shot();
  r = await ev(() => {
    sw.mount(); go(5); for (let i = 0; i < 300 && Drama.locked; i++) d.step(1);
    d.place(sw.layout.stones[0].s, sw.layout.stones[0].l, 1); d.setInvuln(99);
    const root = sw.models().yoshi, seat = root.children[1], dino = root.children[0], at = dino.position.clone(), turn = dino.quaternion.clone();
    const puff = until(() => { d.place(sw.layout.stones[0].s, sw.layout.stones[0].l, 1); return sw.squid.state === "puff"; }, 500); go(40);
    const a = Crew.feels("luigi"), b = Crew.feels("yoshi");
    return { puff, l: did("luigi", "tell:aim"), y: did("yoshi", "tell:aim"), fear: a.fear, moves: [a.move, b.move], still: dino.position.distanceTo(at) + dino.quaternion.angleTo(turn), seat: seat.position.length() < 2 };
  });
  c.ok("star 3: the squid puffs up: the brother and the dinosaur the player rides are afraid, and stay where they are", r.puff && r.l.length > 0 && r.y.length > 0 && r.moves.every(Boolean) && r.fear > 0.4 && r.still < 0.001 && r.seat, r);
  await shot();
  r = await ev(() => {
    const X = sw.state; Crew.event("hurt"); go(20); const hurt = [did("luigi", "hurt"), did("yoshi", "hurt")];
    go(120); const q = sw.layout.squid; d.place(q.s - 3, q.l, 1.2); d.P.face.copy(sw.worldPos(q.s, q.l, 0).sub(sw.worldPos(q.s - 3, q.l, 0))).normalize(); d.camDir.copy(d.P.face); d.punch();
    const eaten = until(() => X.squid.dead, 60); go(16);
    return { hurt, eaten, beat: [did("luigi", "beat"), did("yoshi", "beat")] };
  });
  c.ok("star 3: hurt, they flinch and do not reach out to themselves; the squid eaten, both are glad",
    r.hurt.every(m => m.length && !m.includes("reach")) && r.eaten && r.beat.every(m => m.length), r);
  await shot();
});

const rim = () => star(4, async (ev, shot) => {
  let r = await ev(() => {
    window.f = d.FurnaceMoon.debug; for (let i = 0; i < 900 && (Drama.locked || i < 260); i++) d.step(1);
    d.place(0.5, 0, 0.3); d.setInvuln(99); go(60);
    return { count: Crew.count, hello: ["luigi", "yoshi", "toad", "dk"].filter(w => did(w, "visit").length) };
  });
  c.ok("star 4: the four friends at the landing are part of it, and greet the hero beside them", r.count === 5 && r.hello.length > 0, r);
  r = await ev(() => {
    const W = ["luigi", "yoshi", "toad", "dk"]; d.place(9, 0, f.terrainH(9, 0) + 0.1); const calm = W.map(w => Crew.NATURE[w].base);
    until(() => { d.setInvuln(9); return f.jr.state === "swing"; }, 400); go(36);
    const told = W.map(w => did(w, "tell:aim")), fear = W.map(w => Crew.feels(w).fear), eye = W.map(w => Crew.feels(w).eye);
    return { told, up: fear.map((x, i) => x - calm[i]), eye, kinds: new Set(told.flat()).size };
  });
  c.ok("star 4: he swings his brush: all four are afraid for the hero, not all in one way", r.told.every(m => m.length) && r.up.every(x => x > 0.08) && r.kinds >= 2, r);
  await shot();
  r = await ev(() => {
    const W = ["luigi", "yoshi", "toad", "dk"]; d.health = 3; d.setInvuln(0);
    const hit = until(() => { const b = f.balls.find(x => x.l < 0), at = b ? b.s : 7; d.place(at, 0, f.terrainH(at, 0) + 0.05); return d.health < 3; }, 900); go(40);
    return { hit, felt: W.map(w => did(w, "hurt")), jr: did("jr", "hurt") };
  });
  c.ok("star 4: the paint hits the hero: they are sorry, and the young villain is glad", r.hit && r.felt.every(m => m.length) && r.jr.length > 0, r);
  await shot();
  r = await ev(() => {
    for (let i = 0; i < 600 && Drama.locked; i++) d.step(1);
    const safe = until(() => { d.setInvuln(9); d.place(16, 0, f.terrainH(16, 0) + 0.1); return ["luigi", "yoshi", "toad", "dk"].some(w => did(w, "safe").length); }, 900);
    return { safe };
  });
  c.ok("star 4: the paint rolled past him: they breathe again", r.safe, r);
});

(async () => {
  await Promise.all([(async () => { await two(); await one(); await rim(); })(), (async () => { await three(); await four(); await mill(); await pair(); })()]);
  if (label) {
    const sharp = require("sharp"), all = tiles.flat().filter(Boolean), out = path.join(__dirname, "../docs/frames/crew-stars-" + label + ".jpg");
    const parts = await Promise.all(all.map(async (input, i) => ({ input: await sharp(input).resize(640, 360).toBuffer(), left: (i % 2) * 640, top: (i >> 1) * 360 })));
    await sharp({ create: { width: 1280, height: 360 * Math.ceil(all.length / 2), channels: 3, background: "#000" } }).composite(parts).jpeg({ quality: 82 }).toFile(out);
    console.log("sheet:", out);
  }
  c.report();
})();
