/* Things that roll (js/loose.js, issue #172).  node tools/loose-check.js      about half a minute
   On every star, with the real input: he runs into a light ball and it rolls away and comes to rest; he
   walks into a heavy one and has to push it with his hands, slowly, and it rolls on a little after he
   stops; a blow sends one flying; one that is lost comes back; none lies in the straight way. */
const H = require("./harness");
const STARS = [[0, "WindGardens"], [1, "BasaltMines"], [2, "InkSwamp"], [3, "FurnaceMoon"]];

function run([star, lv]) {
  const d = __dbg, V = THREE.Vector3, L = d[lv].debug, f = v => +v.toFixed(2), out = {};
  goToStar(star); if (L.skipIntro) L.skipIntro();
  if (star === 0) L.state.talks.landing = true; if (star === 1) L.state.talked.landing = true;
  for (let i = 0; i < 900 && (Drama.locked || i < 60); i++) d.step(1);
  const where = q => L.coordsOf(star === 0 ? q.clone().sub(active.center).normalize() : q), high = b => b.pos.distanceTo(active.center) - active.radius - b.r;
  const go = (t, n, each) => { for (let i = 0; i < n; i++) { if (Drama.locked) Drama.dismiss(); d.setInvuln(99); camDir.copy(t).addScaledVector(P.up, -t.dot(P.up)).normalize(); keys.KeyW = true; d.step(1); if (each) each(i); } keys.KeyW = false; };
  const face = (b, k) => { const c = where(b.pos), h = L.terrainH(c.s - k, c.l); d.place(c.s - k, c.l, h + 0.05); d.step(3); const t = b.pos.clone().sub(P.pos); t.addScaledVector(P.up, -t.dot(P.up)).normalize(); P.face.copy(t); return t; };
  const all = Loose.list; out.n = all.length;
  out.lies = Math.max(...all.map(b => { const c = where(b.pos); return Math.abs(high(b) - L.terrainH(c.s, c.l)); })); out.rest = all.every(b => b.rest);
  out.clear = Math.min(...all.map(b => Math.abs(where(b.home).l) - b.r));
  // a light one
  const b = all[0]; let t = face(b, 2.2), top = 0; const from = b.pos.clone(); go(t, 26, () => { top = Math.max(top, b.vel.length()); }); d.step(1);
  let still = 0; for (; still < 420 && !b.rest; still++) d.step(1);
  out.light = { top: f(top), far: f(b.pos.distanceTo(from)), rest: b.rest, turned: f(b.q.angleTo(new THREE.Quaternion())) };
  // a blow
  Loose.reset(); face(b, 0.95); const was = b.pos.clone(), h0 = high(b); let up = 0; d.punch(); for (let i = 0; i < 50; i++) { d.step(1); up = Math.max(up, high(b) - h0); }
  out.blow = { far: f(b.pos.distanceTo(was)), up: f(up) };
  // a heavy one
  const w = all.find(x => x.heavy);
  if (w) {
    Loose.reset(); t = face(w, 1.9); const p0 = w.pos.clone(); let near = 9, fast = 0, hands = 0; const v = [];
    go(t, 130, i => { near = Math.min(near, P.pos.clone().sub(w.pos).projectOnPlane(P.up).length()); fast = Math.max(fast, w.vel.length()); hands = Math.max(hands, Press.w); if (i === 40 || i === 90) v.push(f(w.vel.length())); });
    const p1 = w.pos.clone(); let on = 0; for (; on < 200 && !w.rest; on++) d.step(1);
    out.heavy = { moved: f(p1.distanceTo(p0)), fast: f(fast), v, near: f(near - w.r), hands: f(hands), after: f(w.pos.distanceTo(p1)), rest: w.rest };
  }
  // lost: far away from its place
  b.pos.addScaledVector(P.up, 0.1).addScaledVector(t, 17); b.rest = false; for (let i = 0; i < 200; i++) d.step(1);
  out.back = f(b.pos.distanceTo(b.home)); out.size = b.size;
  out.calls = [Loose.mesh.visible, Loose.mesh.count];
  return out;
}

(async () => {
  const c = H.checker("things that roll");
  const some = async list => { const h = await H.open({ viewport: { width: 320, height: 240 }, query: "" }), r = {}; for (const x of list) r[x[0] + 1] = await h.page.evaluate(run, x); const e = h.errors.slice(); await h.close(); return [r, e]; };
  const [[a, e1], [b, e2]] = await Promise.all([some(STARS.slice(0, 2)), some(STARS.slice(2))]), r = Object.assign({}, a, b), all = Object.values(r), pick = k => Object.fromEntries(Object.entries(r).filter(([, x]) => x[k] !== undefined).map(([n, x]) => [n, x[k]]));
  c.ok("they lie at rest on the ground of every star, off the straight way", all.every(x => x.n >= 3 && x.rest && x.lies < 0.12 && x.clear > 1.5), Object.fromEntries(Object.entries(r).map(([n, x]) => [n, [x.n, +x.lies.toFixed(3), +x.clear.toFixed(2)]])));
  c.ok("a light one rolls away from his feet and comes to rest", all.every(x => x.light.top > 5 && x.light.top < 12 && x.light.far > 1.5 && x.light.far < 13 && x.light.rest && x.light.turned > 0.1), pick("light"));
  c.ok("a blow sends it flying", all.every(x => x.blow.far > 2 && x.blow.up > 0.15), pick("blow"));
  const w = Object.values(pick("heavy"));
  c.ok("a heavy one stops him: he leans on it with his hands and it moves slowly", w.length === 3 && w.every(x => x.hands > 0.9 && x.moved > 0.5 && x.fast < 1.4 && x.near > 0.1 && x.v[1] > x.v[0]), pick("heavy"));
  c.ok("it rolls on a little after he stops, and comes to rest", w.every(x => x.after > 0.01 && x.after < 1 && x.rest), w.map(x => x.after));
  c.ok("a lost one comes back to its place", all.every(x => x.back < 0.1 && x.size === 1), pick("back"));
  c.ok("one mesh a star", all.every(x => x.calls[0] && x.calls[1] === x.n), pick("calls"));
  c.ok("no script errors", !e1.length && !e2.length, e1.concat(e2).slice(0, 3));
  process.exit(c.report() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
