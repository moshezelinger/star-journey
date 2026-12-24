"use strict";

/* ============================================================
   A friend's face when it matters (issue #174). In a fight the friends are far from the camera, so
   a round picture opens under the hearts for a moment and shows one of them close up: what he does
   and what he feels right now (js/crew.js decides who and when). It is the same friend in the same
   pose, drawn a second time by a camera of its own, only him and the lights (a layer), into a small
   texture that a disc on the screen shows over rays in the colour of his feeling.

   Cost only while it is open: his own draw calls and one for the disc. Nothing else of the scene is
   drawn again and the shadow map is not touched. It takes no touches (no DOM element).
   Switch: ?fx=-friendView. Check: node tools/crew-check.js.
   ============================================================ */
const FriendView = (() => {
  const LAYER = 7, V3 = THREE.Vector3;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // the colours behind him: the middle and the rays
  const TONES = { fear: [0x6a3cc8, 0x3a1d86], hurt: [0xff6a4a, 0xb8242a], joy: [0xffd65a, 0xf29a2c], anger: [0xff8a3a, 0xc23a1a] };
  // how much of him the picture takes in, and how high in him it looks (in parts of that)
  const SIZE = { luigi: [1.4, 0.94], dk: [3.2, 0.56], yoshi: [1.6, 0.62], toad: [1.15, 0.58], jr: [1.55, 0.72], rider: [1.4, 0.44] };      // rider: the brother sitting on the dinosaur
  let R = null, scene = null, eye = null, target = null, disc = null, over = null, flat = null, cam = null, place = null;
  let obj = null, who = "", t = -1, len = 0, calls = 0;
  const at = new V3(), up = new V3(), dir = new V3(), side = new V3(), turn = new THREE.Quaternion(), size = new THREE.Vector2();

  function init(o) { R = o.renderer; scene = o.scene; eye = o.camera; place = o.place; }
  function make() {
    const px = 256;
    target = new THREE.WebGLRenderTarget(px, px, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, stencilBuffer: false });
    cam = new THREE.PerspectiveCamera(30, 1, 0.1, 40); cam.layers.set(LAYER);
    over = new THREE.Scene(); flat = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1);
    disc = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false,
      uniforms: { map: { value: target.texture }, a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, time: { value: 0 }, soft: { value: 0.01 } },
      vertexShader: "varying vec2 q; void main() { q = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform sampler2D map; uniform vec3 a, b; uniform float time, soft; varying vec2 q;
        void main() {
          vec2 p = q * 2.0 - 1.0; float r = length(p);
          float ray = smoothstep(-0.25, 0.25, sin(atan(p.y, p.x) * 11.0 + time * 1.5)) * smoothstep(0.15, 0.6, r);
          vec3 col = mix(mix(a, b, 0.75 * r), b, 0.6 * ray);
          vec4 s = texture2D(map, clamp(p / 0.9 * 0.5 + 0.5, 0.0, 1.0));
          col = mix(col, pow(s.rgb / max(s.a, 0.001), vec3(0.72)), s.a);      // his face reads at night too
          col = mix(col, vec3(1.0), smoothstep(0.9 - soft, 0.9 + soft, r));
          gl_FragColor = vec4(col, 1.0 - smoothstep(1.0 - soft * 2.0, 1.0, r));
        }` }));
    disc.frustumCulled = false; over.add(disc);
  }
  // his back is to the player: his face does not show
  function away(o) {
    if (!eye) return false;
    o.getWorldPosition(at); side.set(0, 0, 1).applyQuaternion(o.getWorldQuaternion(turn));
    return side.dot(at.sub(eye.position).normalize()) > 0.3;
  }
  // the player already sees him well: in the picture, and at least a fifth of its height
  function seen(o, name) {
    if (!eye) return false;
    o.getWorldPosition(at); const d = at.distanceTo(eye.position), tall = (SIZE[name] || SIZE.luigi)[0] / (2 * d * Math.tan(eye.fov * Math.PI / 360));
    at.project(eye);
    return tall > 0.2 && at.z < 1 && Math.abs(at.x) < 0.85 && Math.abs(at.y) < 0.9;
  }
  // show(friend, his name, the tone, for how long); facing: the point he looks at; more: { scale (how big
  // the level made him), up (the way up, for one who hangs on something else than the star), size (another line of SIZE) }
  let big = 1, upward = null, fit = "";
  function show(o, name, tone, secs, facing, more) {
    if (!FX.friendView || !R || !o) return false;
    if (!target) make();
    if (obj && obj !== o) obj.traverse(m => m.layers.disable(LAYER));
    obj = o; who = name; t = 0; len = secs; big = more && more.scale || 1; upward = more && more.up || null; fit = more && more.size || name;
    const T = TONES[tone] || TONES.fear;
    disc.material.uniforms.a.value.setHex(T[0]); disc.material.uniforms.b.value.setHex(T[1]);
    o.traverse(m => m.layers.enable(LAYER));
    scene.traverse(m => { if (m.isLight) m.layers.enable(LAYER); });
    o.getWorldPosition(at); if (facing) dir.copy(facing).sub(at); else dir.set(0, 0, 1).applyQuaternion(o.getWorldQuaternion(turn));      // no point: straight at his face
    aim();
    return true;
  }
  // from where he looks, a little to the side, so his face and his hands both show; it goes with him
  // and turns after him
  function aim(dt) {
    if (dt) dir.lerp(side.set(0, 0, 1).applyQuaternion(obj.getWorldQuaternion(turn)), Math.min(1, dt * 3)).normalize();
    obj.getWorldPosition(at); if (upward) up.copy(upward); else up.copy(at).sub(obj.parent.getWorldPosition(side)).normalize();
    dir.addScaledVector(up, -dir.dot(up)).normalize();
    side.crossVectors(up, dir);
    const look = (SIZE[fit] || SIZE.luigi)[1], h = (SIZE[fit] || SIZE.luigi)[0] * big;
    cam.up.copy(up);
    cam.position.copy(at).addScaledVector(dir, h * 1.75).addScaledVector(side, h * 0.55).addScaledVector(up, h * (look + 0.1));
    cam.lookAt(side.copy(at).addScaledVector(up, h * look));
    cam.updateMatrixWorld();
  }
  function hide() { if (t >= 0) t = Math.max(t, len - 0.15); }
  // after the main picture is drawn
  function render(dt) {
    if (t < 0) return;
    t += dt;
    if (t >= len || !obj) { t = -1; if (obj) obj.traverse(m => m.layers.disable(LAYER)); obj = null; return; }
    aim(dt);
    const auto = R.autoClear, shade = R.shadowMap.autoUpdate, bg = scene.background, fog = scene.fog, alpha = R.getClearAlpha();
    R.shadowMap.autoUpdate = false; scene.background = null; scene.fog = null;
    R.setClearAlpha(0); R.setRenderTarget(target); R.clear(); R.render(scene, cam); calls = R.info.render.calls;
    R.setRenderTarget(null); R.setClearAlpha(alpha); scene.background = bg; scene.fog = fog;
    // it pops open and shuts
    const open = clamp(t / 0.2, 0, 1), shut = clamp((len - t) / 0.14, 0, 1), k = (open < 1 ? 1 - Math.pow(1 - open, 3) + 0.12 * Math.sin(open * Math.PI) : 1) * shut;
    const box = place(), d = box.size * k;
    R.getSize(size);
    flat.right = size.x; flat.top = size.y; flat.updateProjectionMatrix();
    disc.scale.set(d, d, 1); disc.position.set(box.x, size.y - box.y, 0);
    disc.material.uniforms.time.value = t; disc.material.uniforms.soft.value = 2.2 / Math.max(20, d);
    R.autoClear = false; R.render(over, flat); calls += R.info.render.calls;
    R.autoClear = auto; R.shadowMap.autoUpdate = shade;
  }
  return { init, show, seen, away, hide, render, get on() { return t >= 0 ? who : null; }, get calls() { return calls; }, box: () => place(), get obj() { return obj; } };
})();
