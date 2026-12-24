"use strict";
/* The hero's face shows what he feels (issue #172).

   The model has no face to move: the eyes, the brows and the mouth are painted on one small texture,
   so he smiled in fear too. Here that texture is taken apart once, when the model loads: the skin
   without brows, eyes and mouth (the holes filled from the skin around them), and the eyes and brows
   as pieces cut from the original. A face is a few numbers (FACES); painting it lays the pieces back
   on a 256 x 256 canvas that takes the place of the texture. The moustache moves by its two bones.

     HeroFace.init({ mesh, bones, rest, head, frame, camera })
     HeroFace.update(dt, feelings, talking)   feelings: [[name, k], ...], a later one over the ones before
     HeroFace.FACES

   No meshes, no draw calls, the model file is untouched. The canvas is painted only when the face
   changes and the camera can see it. Switch: ?fx=-face. Check: node tools/face-check.js. */
const HeroFace = (() => {
  // brow: up (+) or down; tilt: the inner ends up (+, sad) or down (-, angry); one: his right brow up alone
  // lid: how far the upper lid is down (0 to 1); slant: the lid lower at the outer end (+, sad) or
  // the inner one (-, angry); low: the lower lid up; eye: the size of the eye
  // curve: the mouth from a smile (1) to its opposite (-1); open; wide: its width; teeth: clenched
  // stache: the tips of the moustache up (+) or down; cap: the cap tipped back, off the raised brows
  const REST = { brow: 0, tilt: 0, one: 0, lid: 0, slant: 0, low: 0, eye: 1, curve: 1, open: 0, wide: 1, teeth: 0, stache: 0, cap: 0 };
  const FACES = {
    joy:      { brow: 0.5, lid: 0, low: 0.22, curve: 1.6, open: 0.6, wide: 1.1, stache: 0.35, cap: 0.07 },
    fear:     { brow: 0.7, tilt: 1.15, eye: 1.13, curve: -1, open: 0.5, wide: 0.72, stache: -0.6, cap: 0.13 },
    worry:    { brow: 0.35, tilt: 1, lid: 0.12, slant: 0.5, curve: -1.1, wide: 0.75, stache: -0.75, cap: 0.09 },
    surprise: { brow: 1, eye: 1.13, curve: -0.3, open: 0.72, wide: 0.46, stache: -0.1, cap: 0.15 },
    think:    { brow: 0.1, one: 0.9, lid: 0.18, low: 0.12, curve: -0.2, wide: 0.62, stache: -0.15, cap: 0.08 },
    focus:    { brow: -0.35, tilt: -0.45, lid: 0.24, slant: -0.3, low: 0.24, curve: 0.1, wide: 0.75 },
    strain:   { brow: -0.45, tilt: -0.6, lid: 0.34, slant: -0.4, low: 0.34, curve: -0.35, open: 0.4, wide: 0.9, teeth: 1, stache: 0.1 },
    anger:    { brow: -0.55, tilt: -1, lid: 0.22, slant: -0.9, low: 0.12, curve: -0.8, wide: 0.85, stache: 0.1 },
    pain:     { brow: -0.55, tilt: -0.55, lid: 1, low: 0.55, curve: -0.5, open: 0.42, wide: 0.9, teeth: 1, stache: -0.3 }
  };
  const KEYS = Object.keys(REST), SIZE = 256;
  let mesh = null, bones = null, rest = null, camera = null, head = null, frame = null, ready = false;
  let clean = null, eyes = [], brows = [], canvas = null, g = null, tex = null;
  const now = Object.assign({}, REST), want = Object.assign({}, REST), shown = Object.assign({}, REST);
  let painted = "", paints = 0, clock = 0, blinkAt = 2.4, blinks = 0;

  // ---------- taking the texture apart, once ----------
  // In the texture's own pixels (128 x 128), upright (the file holds the face upside down).
  const EYE = [{ x: 42.8, y: 40.2 }, { x: 85.3, y: 40.2 }], ERX = 13.4, ERY = 15.4;       // his right eye, his left eye
  const BROW = [{ x: 42.5, y: 17.5 }, { x: 86.5, y: 17.5 }];
  const MOUTH = { x: 64, y: 90, w: 20 };
  const within = (e, px, py, more) => ((px - e.x) / (ERX + more)) ** 2 + ((py - e.y) / (ERY + more)) ** 2 < 1;
  function sheet(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
  function takeApart(image) {
    const n = 128, c = sheet(n, n), x = c.getContext("2d");
    x.translate(0, n); x.scale(1, -1); x.drawImage(image, 0, 0, n, n);
    const src = x.getImageData(0, 0, n, n), s = src.data, hole = new Uint8Array(n * n), i4 = (px, py) => (py * n + px) * 4;
    for (let py = 0; py < n; py++) for (let px = 0; px < n; px++) {
      const eye = EYE.some(e => within(e, px, py, 2.5));
      const brow = py > 8 && py < 28 && ((px > 26 && px < 58) || (px > 71 && px < 103));
      const mouth = py > 82 && py < 95 && px > 36 && px < 92;
      hole[py * n + px] = eye || brow || mouth ? 1 : 0;
    }
    // the skin under the holes: each hole pixel the mean of its neighbours, over and over
    const f = Float32Array.from(s);
    for (let k = 0; k < n * n; k++) if (hole[k]) { f[k * 4] = 255; f[k * 4 + 1] = 158; f[k * 4 + 2] = 124; }
    for (let it = 0; it < 260; it++) for (let py = 1; py < n - 1; py++) for (let px = 1; px < n - 1; px++) {
      const k = py * n + px;
      if (hole[k]) for (let ch = 0; ch < 3; ch++) f[k * 4 + ch] = (f[k * 4 - 4 + ch] + f[k * 4 + 4 + ch] + f[(k - n) * 4 + ch] + f[(k + n) * 4 + ch]) / 4;
    }
    clean = sheet(n, n);
    const out = clean.getContext("2d"), d = out.createImageData(n, n);
    for (let k = 0; k < n * n * 4; k++) d.data[k] = k % 4 === 3 ? 255 : f[k];
    out.putImageData(d, 0, 0);
    // a piece of the original: as solid as it differs from the skin under it
    const cut = (x0, y0, w, h, solid) => {
      const p = sheet(w, h), q = p.getContext("2d"), o = q.createImageData(w, h);
      for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
        const a = i4(px + x0, py + y0), b = (py * w + px) * 4;
        const far = Math.hypot(s[a] - f[a], s[a + 1] - f[a + 1], s[a + 2] - f[a + 2]);
        for (let ch = 0; ch < 3; ch++) o.data[b + ch] = s[a + ch];
        const sure = solid(px + x0, py + y0);
        o.data[b + 3] = sure < 0 ? 0 : 255 * Math.max(sure, Math.min(1, Math.max(0, (far - 14) / 60)));
      }
      q.putImageData(o, 0, 0);
      return { c: p, x: x0, y: y0, w, h };
    };
    eyes = EYE.map(e => cut(Math.round(e.x) - 17, Math.round(e.y) - 18, 34, 36, (px, py) => within(e, px, py, -2.5) ? 1 : within(e, px, py, 2.4) ? 0 : -1));
    // (a brow comes without the lash line under it)
    brows = BROW.map((e, i) => cut(Math.round(e.x) - 15, 9, 31, 18, (px, py) => within(EYE[i], px, py, 2.4) ? -1 : 0));
  }

  // ---------- painting a face ----------
  const SKIN = "#ff9d7c", LID = "#f8946f", LASH = "#2a1512", LINE = "#a85f35", INSIDE = "#5a1713", TONGUE = "#d9594c", TEETH = "#f6efe6";
  function paint(F) {
    const k = SIZE / 128;
    g.setTransform(k, 0, 0, -k, 0, SIZE);                         // the texture's pixels, upright
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
    g.drawImage(clean, 0, 0, 128, 128);
    EYE.forEach((e, i) => {
      const s = i ? 1 : -1, P = eyes[i], ew = 1 + (F.eye - 1) * 0.6;     // s: +1 when the outer end is on the right of the picture
      g.save();
      g.translate(e.x, e.y); g.scale(ew, F.eye); g.translate(-e.x, -e.y);
      g.drawImage(P.c, P.x, P.y, P.w, P.h);
      // the lids, inside the shape of the eye
      if (F.lid > 0.01 || F.low > 0.01) {
        g.beginPath(); g.ellipse(e.x, e.y, ERX + 1.2, ERY + 1.2, 0, 0, 7); g.clip();
        const L = e.x - 17, R = e.x + 17, tilt = s * F.slant * 5 * Math.min(1, F.lid * 5) * (1 - F.lid);
        if (F.low > 0.01) {
          const y = e.y + ERY + 1.5 - F.low * ERY * 0.85;
          g.fillStyle = SKIN; g.beginPath(); g.moveTo(L, y + 2); g.quadraticCurveTo(e.x, y - 3, R, y + 2); g.lineTo(R, 70); g.lineTo(L, 70); g.fill();
          g.strokeStyle = LINE; g.lineWidth = 0.9; g.beginPath(); g.moveTo(L, y + 2); g.quadraticCurveTo(e.x, y - 3, R, y + 2); g.stroke();
        }
        if (F.lid > 0.01) {
          // from the top of the eye down to where the lower lid waits
          const y = e.y - ERY - 1 + F.lid * (2 * ERY + 0.5 - F.low * ERY * 0.85), bow = 4 * (F.lid * 2 - 1);
          const edge = () => { g.moveTo(L, y - tilt - bow); g.quadraticCurveTo(e.x, y + bow, R, y + tilt - bow); };
          g.fillStyle = LID; g.beginPath(); edge(); g.lineTo(R, 5); g.lineTo(L, 5); g.fill();
          if (F.lid > 0.9) g.fillRect(L, 5, 34, 70);                 // shut: nothing of the eye under the line
          g.strokeStyle = LASH; g.lineWidth = 2; g.beginPath(); edge(); g.stroke();
        }
      }
      g.restore();
    });
    BROW.forEach((e, i) => {
      const P = brows[i], s = i ? 1 : -1, up = F.brow + (i ? -0.25 : 1) * F.one;
      g.save();
      g.translate(e.x - s * 0.6 * Math.max(0, -F.tilt), e.y - up * 4.6 + Math.max(0, -F.tilt) * 1.2);
      g.rotate(s * F.tilt * 0.42);
      g.drawImage(P.c, P.x - e.x, P.y - e.y, P.w, P.h);
      g.restore();
    });
    mouth(F);
    tex.needsUpdate = true; paints++;
  }
  function mouth(F) {
    const { x, y } = MOUTH, w = MOUTH.w * F.wide, c = F.curve * 3.4, o = F.open * 17;
    // a mouth that turns down sits a little lower, out from under the moustache, and opens like an
    // arch: its corners near the lower lip, not a laughing one
    const sad = Math.max(0, -F.curve), y0 = y + sad * 2.6;
    const l = x - w, r = x + w, top = y0 + c * 0.6, bottom = top + o, ends = y0 - c * 0.55 + sad * o * 0.72;
    // the ends of the line sit at `ends`; the curves pass through `top` and `bottom` in the middle
    const T = 2 * top - ends, B = 2 * bottom - ends;
    g.lineCap = "round"; g.lineJoin = "round";
    if (o > 0.6) {
      const shape = () => { g.beginPath(); g.moveTo(l, ends); g.quadraticCurveTo(x, T, r, ends); g.bezierCurveTo(r - 1, ends + (B - ends) * 0.72, l + 1, ends + (B - ends) * 0.72, l, ends); g.closePath(); };
      g.save(); shape(); g.fillStyle = INSIDE; g.fill(); g.clip();
      if (F.teeth < 0.95) { g.fillStyle = TONGUE; g.beginPath(); g.ellipse(x, bottom + 1.5, w * 0.62, o * 0.42, 0, 0, 7); g.fill(); }
      if (F.teeth > 0.05) {                       // clenched: both rows, and the line between them
        g.globalAlpha = Math.min(1, F.teeth * 1.5);
        g.fillStyle = TEETH; g.fillRect(l, ends - 12, 2 * w, 40);
        g.strokeStyle = "#b9a79a"; g.lineWidth = 0.7;
        const mid = (top + bottom) / 2;
        g.beginPath(); g.moveTo(l, mid - 1); g.lineTo(r, mid - 1);
        for (let i = -3; i <= 3; i++) { g.moveTo(x + i * w * 0.27, ends - 10); g.lineTo(x + i * w * 0.27, bottom + 8); }
        g.stroke(); g.globalAlpha = 1;
      } else if (F.curve > 0.6) { g.fillStyle = TEETH; g.beginPath(); g.moveTo(l, ends - 3); g.quadraticCurveTo(x, T - 1, r, ends - 3); g.lineTo(r, ends + 1); g.quadraticCurveTo(x, T + 4.4, l, ends + 1); g.fill(); }
      g.restore();
      shape(); g.strokeStyle = "#7c3a22"; g.lineWidth = 1.3; g.stroke();
    } else {
      g.strokeStyle = LINE; g.lineWidth = 2.1; g.beginPath(); g.moveTo(l, ends); g.quadraticCurveTo(x, T, r, ends); g.stroke();
      g.globalAlpha = 0.35; g.lineWidth = 1.2;                    // the crease at each end
      g.beginPath(); g.moveTo(l - 1.6, ends - 1.4 * Math.sign(c || 1)); g.lineTo(l, ends); g.moveTo(r + 1.6, ends - 1.4 * Math.sign(c || 1)); g.lineTo(r, ends); g.stroke(); g.globalAlpha = 1;
    }
  }

  // ---------- every frame ----------
  function init(o) {
    const m = o.mesh && o.mesh.material, map = m && m.map;
    if (!FX.face || !map || !map.image) return;
    mesh = o.mesh; bones = o.bones; rest = o.rest; camera = o.camera; head = o.head; frame = o.frame;
    takeApart(map.image);
    canvas = sheet(SIZE, SIZE); g = canvas.getContext("2d");
    tex = new THREE.CanvasTexture(canvas);
    for (const k of ["flipY", "encoding", "wrapS", "wrapT", "minFilter", "magFilter", "anisotropy"]) tex[k] = map[k];
    m.map = tex;
    if (m.emissiveMap === map) m.emissiveMap = tex;                // the glow at night follows the same picture
    m.needsUpdate = true;
    ready = true; painted = ""; show(REST);
  }
  function show(F) {
    const key = KEYS.map(k => Math.round(F[k] * 32)).join();
    if (key === painted) return;
    painted = key; paint(F);
  }
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion();
  // from behind there is nothing to see, and far away nothing to tell apart
  function seen() {
    head.getWorldPosition(_a); camera.getWorldPosition(_b).sub(_a);
    const far = _b.length();
    return far < 40 && _a.set(0, 0, 1).applyQuaternion(frame.getWorldQuaternion(_q)).dot(_b) > -0.25 * far;
  }
  function update(dt, feelings, talking) {
    if (!ready) return;
    clock += dt;
    Object.assign(want, REST);
    for (const [name, k] of feelings || []) {
      const F = FACES[name], w = Math.max(0, Math.min(1, k));
      if (F) for (const p of KEYS) want[p] += ((F[p] === undefined ? REST[p] : F[p]) - want[p]) * w;
    }
    const step = dt > 0 ? 1 - Math.exp(-dt * 14) : 1;
    for (const p of KEYS) { now[p] += (want[p] - now[p]) * step; shown[p] = now[p]; }
    // his mouth moves while his line is being said
    if (talking) {
      const v = Math.abs(Math.sin(clock * 11.3)) * (0.6 + 0.4 * Math.sin(clock * 4.7 + 1));
      shown.open = Math.max(now.open * 0.5, 0.08 + 0.5 * v) * (now.teeth > 0.5 ? 0.8 : 1);
      shown.teeth = 0; shown.wide = Math.min(now.wide, 0.85) - 0.18 * v;
    }
    // a blink every few seconds
    if (clock > blinkAt) {
      const t = (clock - blinkAt) / 0.17;
      if (t >= 1) { blinkAt = clock + 2.2 + 2.6 * Math.abs(Math.sin(++blinks * 12.9898)); } else shown.lid = Math.max(shown.lid, Math.sin(Math.PI * t) * 1.15 > 1 ? 1 : Math.sin(Math.PI * t) * 1.15);
    }
    const s = now.stache * 0.5;
    if (bones.MustacheL_015) bones.MustacheL_015.rotation.y = rest.MustacheL_015.y - s;
    if (bones.MustacheR_016) bones.MustacheR_016.rotation.y = rest.MustacheR_016.y - s;
    if (bones.Cap_012) bones.Cap_012.rotation.z = rest.Cap_012.z + now.cap;
    if (seen()) show(shown);
  }
  return { init, update, FACES, REST, get ready() { return ready; },
    // QA
    debug: { get now() { return Object.assign({}, now); }, get shown() { return Object.assign({}, shown); }, get paints() { return paints; }, get canvas() { return canvas; }, paint: F => paint(Object.assign({}, REST, F)) } };
})();
