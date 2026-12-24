"use strict";

/* ============================================================
   Free roaming (issue #175): the hero walks anywhere on a star, to the poles and round the back.

   Until now each level stopped him with a wall nobody saw, 28 to 100 units off the route. Behind
   it the ground he stood on (a formula) and the ground he saw (a mesh of triangles 4 units wide)
   went apart, so on a dune he would hang in the air. Now:

     const land = Roam.land({ R, detail, exact, fine, bio })
     land.shaped(geometry)     when the star's mesh is shaped (shapeGround)
     land.height(u, s, l)      the height under his feet: fine(s, l) where the ground has a fine mesh of
                               its own (null elsewhere), and elsewhere the triangle he sees. In a lake
                               he does not go under: the water carries him from the hips
     const D = Roam.ditch({ ... })   a pool or a lava lake that goes on far from the route, with fine
                               ground of its own; D.height(s, l) is the height of that mesh
     const view = Roam.view(edge)
     view(c)                   the place the level's scripts see. Far off to the side they go on seeing
                               the s where he left the route, so a scene, a hint or a checkpoint never
                               starts because he happens to pass beside it on the other side of a hill
     Roam.fence(P, c, edge, toWorld, B)    ?fx=-roam: the old wall, to compare
   ============================================================ */
const Roam = (() => {
  const WADE = 0.6;                      // how deep his feet go in a lake

  function land(o) {
    let drawn = null;
    return {
      shaped(geometry) { drawn = FX.roam ? Cells.groundOf(geometry, o.R, o.detail) : null; },
      get drawn() { return drawn; },
      height(u, s, l) {
        if (!drawn) return o.exact(s, l);
        const own = o.fine(s, l);
        let h = own !== null ? own : drawn(u);
        const water = o.bio && FX.water ? o.bio.waterAt(s, l) : null;
        if (water && h < water.level - WADE) h = water.level - WADE;
        return h;
      }
    };
  }

  // o: s0..s1 the pool, R, l0..maxL how far from the route it is drawn, ds, rows; pad: how far over
  // the banks the star's own mesh is pushed out of the way, more than one of its triangles. Lines
  // of s draw near each other toward the pole, so the banks widen there.
  function ditch(o) {
    const cos = l => Math.max(0.2, Math.cos(l / o.R)), over = o.pad + 3.6;
    const from = l => o.s0 - over / cos(l), to = l => o.s1 + over / cos(l);
    const cols = Math.ceil((to(o.maxL * 0.7) - from(o.maxL * 0.7)) / o.ds) + 1, rows = o.rows, dl = (o.maxL - o.l0) / (rows - 1), sides = {};
    const D = {
      cols, rows, maxL: o.maxL,
      l: j => o.l0 + j * dl,
      s: (i, l) => { l = Math.abs(l); return from(l) + (to(l) - from(l)) * i / (cols - 1); },
      covers(s, l) { l = Math.abs(l); return l > o.l0 && l < o.maxL && s > from(l) && s < to(l); },
      hides(s, l) { l = Math.abs(l); return l > o.hideFrom && l < o.maxL - o.pad - 1 && s > from(l) + o.pad / cos(l) && s < to(l) - o.pad / cos(l); },
      // the height of the drawn mesh: each cell is two triangles, cut from (i + 1, j) to (i, j + 1)
      height(s, l, terrainH) {
        const side = l < 0 ? -1 : 1, al = Math.abs(l);
        let H = sides[side];
        if (!H) {
          H = sides[side] = new Float32Array(cols * rows);
          for (let j = 0, n = 0; j < rows; j++) for (let i = 0; i < cols; i++, n++) H[n] = terrainH(D.s(i, D.l(j)), side * D.l(j));
        }
        const x = Math.min(cols - 1.001, Math.max(0, (s - from(al)) / (to(al) - from(al)) * (cols - 1))), y = Math.min(rows - 1.001, Math.max(0, (al - o.l0) / dl));
        const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, n = j * cols + i;
        const a = H[n], b = H[n + 1], d = H[n + cols], e = H[n + cols + 1];
        return u + v <= 1 ? a + (b - a) * u + (d - a) * v : e + (d - e) * (1 - u) + (b - e) * (1 - v);
      }
    };
    return D;
  }

  function view(edge) {
    let left = 0;
    const out = { s: 0, l: 0 };
    return (c) => {
      if (!FX.roam || Math.abs(c.l) <= edge) { left = c.s; return c; }
      out.s = left; out.l = c.l;
      return out;
    };
  }

  function fence(P, c, edge, curH, worldPos, B) {
    if (FX.roam || Math.abs(c.l) <= edge) return;
    P.pos.copy(worldPos(c.s, Math.max(-edge, Math.min(edge, c.l)), curH));
    P.vel.addScaledVector(B, -P.vel.dot(B));
  }

  return { land, ditch, view, fence, WADE };
})();
