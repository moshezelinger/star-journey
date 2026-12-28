"use strict";

/* ============================================================
   Character model slots. Characters are built in code (js/characters.js,
   docs/characters.md); a slot whose files are installed shows the model
   instead, and ?models=code keeps the code version everywhere.

   Each entry names a model whose source page and licence were checked on
   Sketchfab (CC-BY 4.0, downloadable, under 30 thousand triangles).
   `ready: false` means the files are not in the repository yet: the game
   then keeps the simple stand-in built in code, and never requests the
   file (a 404 would show up as an error). To install one, download the
   glTF archive from its page and run:
       node tools/add-model.js <id> <downloaded.zip>
   which unpacks it into assets/<id>/, keeps its licence file, adds the
   credit to README.md and sets `ready: true` here.

   height: standing height in world units (the hero is 1.55).
   yaw: turn in radians so the model faces local +Z (the game's "front").
   clip: animation clip to loop (name, or index), when the file has one.
   strip: optional regex; meshes whose material name matches are dropped before measuring.
   ============================================================ */
const Models = (() => {
  const REGISTRY = {
    luigi: {
      title: "Luigi (Super Mario Bros)", author: "Yanez Designs", authorUrl: "https://sketchfab.com/Yanez-Designs",
      url: "https://sketchfab.com/3d-models/luigi-super-mario-bros-a79c8ef8419448c39f61fc32b2b19e7c",
      license: "CC-BY-4.0", triangles: 17386, height: 1.75, yaw: 0, clip: 0, ready: false
    },
    dk: {
      title: "Donkey Kong 64", author: "chicosantossaraiva", authorUrl: "https://sketchfab.com/chicosantossaraiva",
      url: "https://sketchfab.com/3d-models/donkey-kong-64-131973a2107e45e8a61822c556f252f2",
      license: "CC-BY-4.0", triangles: 704, height: 3.2, yaw: 0, clip: 0, ready: true,
      // hunched forward: legs at the back (z -0.9), long arms to the fists in front at the sides.
      // The segments follow the file's real limbs (docs/characters.md): thick arms whose inner side
      // reaches the armpit, legs from the hip ring (y 1.2) to the feet, a narrow torso, and a thin
      // segment down the front for the tie, so no limb is glued to the body along its length
      rig: {
        friend: true,                // cheers with the hero (Characters.cheer)
        islands: 0.85,               // preserve original rigid texture islands (fists, feet, tie)
        // joints along a limb, split only among the vertices that already belong to it: [from, to, the
        // height of the joint, half the soft band]. A fist and a foot are one piece past their joint
        split: [["armL", "elbowL", 1.05, 0.28], ["armR", "elbowR", 1.05, 0.28], ["elbowL", "wristL", 0.6, 0.1], ["elbowR", "wristR", 0.6, 0.1],
          ["hipL", "footL", 0.4, 0.05], ["hipR", "footR", 0.4, 0.05]],
        blend: 0.15,                 // a wide soft joint at the hips and shoulders
        bones: {
          body: { at: [0, 1.15, -0.8] },
          head: { parent: "body", at: [0, 2.25, 0.15] },
          armL: { parent: "body", at: [-0.85, 1.9, -0.05] }, armR: { parent: "body", at: [0.85, 1.9, -0.05] },
          elbowL: { parent: "armL", at: [-0.98, 1.05, -0.13] }, elbowR: { parent: "armR", at: [0.98, 1.05, -0.13] },
          wristL: { parent: "elbowL", at: [-0.93, 0.6, -0.12] }, wristR: { parent: "elbowR", at: [0.93, 0.6, -0.12] },
          hipL: { parent: "body", at: [-0.4, 1.15, -0.88] }, hipR: { parent: "body", at: [0.4, 1.15, -0.88] },
          footL: { parent: "hipL", at: [-0.42, 0.4, -0.93] }, footR: { parent: "hipR", at: [0.42, 0.4, -0.93] }
        },
        tips: [[-0.95, 0.42, -0.1], [0.95, 0.42, -0.1]],        // the fists (Characters.palm)
        limbs: { feet: ["footL", "footR"], fists: ["wristL", "wristR"] },      // he walks on his knuckles and holds things (knuckles, Characters.pose)
        segs: [
          ["body", [-0.25, 1.35, -0.85], [-0.3, 2.05, -0.2], 0.42], ["body", [0.25, 1.35, -0.85], [0.3, 2.05, -0.2], 0.42],
          ["body", [0, 2.0, -0.05], [0, 1.5, 0], 0.45], ["body", [0, 1.6, 0.2], [0, 0.55, 0.2], 0.12],
          ["head", [0, 2.45, 0.2], [0, 2.75, 0.8], 0.38],
          ["armL", [-0.88, 1.95, -0.2], [-0.95, 0.8, -0.18], 0.33], ["armR", [0.88, 1.95, -0.2], [0.95, 0.8, -0.18], 0.33],
          ["hipL", [-0.4, 1.2, -0.88], [-0.42, 0.2, -0.92], 0.3], ["hipR", [0.4, 1.2, -0.88], [0.42, 0.2, -0.92], 0.3]
        ],
        walk: { legs: [["hipL"], ["hipR"]], arms: ["armL", "armR"], gestElbows: ["elbowL", "elbowR"], stride: 0.85, full: 5, amp: 0.5, bobAmt: 0, sway: 0, mass: 2.5 },
        head: "head", breathe: "body", breatheAmt: 0.012, lookFar: 1.6,
        follow: { armL: { z0: 2.8 }, armR: { z0: -2.8 }, elbowL: { direct: true, sign: -1 }, elbowR: { direct: true, sign: -1 } }        // the stand-in's arms hang at +-2.8 when lowered
      }
    },
    goomba: {
      title: "Animated Goomba (Super Mario Bros)", author: "Yanez Designs", authorUrl: "https://sketchfab.com/Yanez-Designs",
      url: "https://sketchfab.com/3d-models/animated-goomba-super-mario-bros-3c91cc4ac8144d82a05309679a3dbbd5",
      license: "CC-BY-4.0", triangles: 6288, height: 1.3, yaw: 0, clip: 0, ready: false
    },
    paratroopa: {
      title: "Mario Kart 8 - Koopa Paratroopa", author: "taej11503", authorUrl: "https://sketchfab.com/taej11503",
      url: "https://sketchfab.com/3d-models/mario-kart-8-koopa-paratroopa-2147c4e5ff5f43a89c3a07c5011c4295",
      license: "CC-BY-4.0", triangles: 1266, height: 1.8, yaw: 0, clip: 0, ready: false
    },
    buzzy: {
      title: "Buzzy Beetle (Super Mario Bros)", author: "Yanez Designs", authorUrl: "https://sketchfab.com/Yanez-Designs",
      url: "https://sketchfab.com/3d-models/buzzy-beetle-super-mario-bros-8d3d39516f7b40d5aa19e85226940899",
      license: "CC-BY-4.0", triangles: 12980, height: 1.5, yaw: 0, clip: 0, ready: false
    },
    ukiki: {
      title: "Ukiki", author: "tirrellclark.75", authorUrl: "https://sketchfab.com/tirrellclark.75",
      url: "https://sketchfab.com/3d-models/ukiki-c71d5ac4570a46b69fc3bfa7b3e4a30e",
      license: "CC-BY-4.0", triangles: 317, height: 1.1, yaw: 0, clip: 0, ready: false
    },
    // ---- star 3, the Ink Swamp ----
    yoshi: {
      title: "DS DSi - Super Mario 64 DS - Yoshi", author: "DokigerElRojito", authorUrl: "https://sketchfab.com/dokigerelrojito",
      url: "https://sketchfab.com/3d-models/ds-dsi-super-mario-64-ds-yoshi-8772d361a56949c0902401b73b1e749e",
      license: "CC-BY-4.0", triangles: 687, height: 1.7, yaw: 0, clip: 0, ready: true,
      // the file stands in a T pose: the arms are turned down to the sides (rest)
      rig: {
        friend: true,                // cheers with the hero (Characters.cheer)
        bones: {
          body: { at: [0, 0.45, -0.05] },
          head: { parent: "body", at: [0, 1.02, -0.05] },
          tail: { parent: "body", at: [0, 0.5, -0.22] },
          armL: { parent: "body", at: [-0.3, 0.86, -0.12] }, armR: { parent: "body", at: [0.3, 0.86, -0.12] },
          hipL: { at: [-0.21, 0.4, -0.05] }, hipR: { at: [0.21, 0.4, -0.05] },
          kneeL: { parent: "hipL", at: [-0.22, 0.2, 0] }, kneeR: { parent: "hipR", at: [0.22, 0.2, 0] }
        },
        segs: [
          ["body", [0, 0.42, -0.05], [0, 0.95, -0.05], 0.27],
          ["head", [0, 1.12, -0.05], [0, 1.5, 0.05], 0.22], ["head", [0, 1.3, 0.1], [0, 1.3, 0.45], 0.15],
          ["tail", [0, 0.48, -0.32], [0, 0.42, -0.58], 0.08],
          ["armL", [-0.36, 0.86, -0.12], [-0.85, 0.86, -0.12], 0.1], ["armR", [0.36, 0.86, -0.12], [0.85, 0.86, -0.12], 0.1],
          ["hipL", [-0.21, 0.38, -0.03], [-0.22, 0.23, 0], 0.12], ["hipR", [0.21, 0.38, -0.03], [0.22, 0.23, 0], 0.12],
          ["kneeL", [-0.22, 0.17, 0], [-0.23, 0.04, 0.05], 0.14], ["kneeR", [0.22, 0.17, 0], [0.23, 0.04, 0.05], 0.14]
        ],
        rest: { armL: [0, 0, 1.15], armR: [0, 0, -1.15] },
        walk: { legs: [["hipL", "kneeL"], ["hipR", "kneeR"]], arms: ["armL", "armR"], stride: 1.0, full: 5, amp: 0.75, bobAmt: 0.04, noPunch: true, flutter: true, dip: 0.05 },
        tail: "tail", head: "head", breathe: "body", breatheAmt: 0.02
      }
    },
    toad: {
      title: "TOAD", author: "ijosephpinta", authorUrl: "https://sketchfab.com/ijosephpinta",
      url: "https://sketchfab.com/3d-models/toad-be009511be534d3e9da798f120dcd295",
      license: "CC-BY-4.0", triangles: 14458, height: 1.15, yaw: 0, clip: 0, ready: true,
      // the file is frozen in a run: arms out in a T, the right leg up in front with its sole ahead,
      // the left heel up. legR and legL stand under the hips and set both shoes flat on the floor
      // (rest), and the walk cycle moves the hips (issue #174); the arms are turned down to the sides
      rig: {
        friend: true,                // cheers with the hero (Characters.cheer)
        blend: 0.14,
        whole: [["body", [0.005, 0.41, 0.07]], ["body", [0.005, 0.41, 0.095]], ["body", [0.005, 0.225, 0.09]], ["legR", [0.205, 0.255, 0.275]], ["legL", [-0.14, 0.1, -0.025]]],   // the vest, its lining, the trousers, the shoes
        bones: {
          body: { at: [0, 0.3, 0.05] },
          head: { parent: "body", at: [0, 0.54, 0.05] },
          armL: { parent: "body", at: [-0.14, 0.48, 0.07] }, armR: { parent: "body", at: [0.14, 0.48, 0.07] },
          hipL: { at: [-0.1, 0.25, 0.03] }, hipR: { at: [0.1, 0.25, 0.03] },
          legL: { parent: "hipL", at: [-0.14, 0.12, -0.02] }, legR: { parent: "hipR", at: [0.1, 0.375, 0.02] }
        },
        segs: [
          ["body", [0, 0.3, 0.07], [0, 0.46, 0.07], 0.16],
          ["head", [0, 0.62, 0.07], [0, 0.72, 0.07], 0.17], ["head", [0, 0.84, -0.02], [0, 0.95, -0.02], 0.3],
          ["armL", [-0.18, 0.48, 0.08], [-0.44, 0.48, 0.08], 0.05], ["armR", [0.18, 0.48, 0.08], [0.44, 0.48, 0.08], 0.05],
          ["hipL", [-0.12, 0.17, -0.01], [-0.14, 0.05, -0.02], 0.09], ["legR", [0.15, 0.25, 0.2], [0.2, 0.25, 0.28], 0.1]
        ],
        rest: { armL: [0, 0, 1.05], armR: [0, 0, -1.05], legR: [1.2, 0, 0], legL: [-0.5, 0, 0] },
        walk: { legs: [["hipL"], ["hipR"]], arms: ["armL", "armR"], stride: 0.5, full: 3, amp: 0.7, bobAmt: 0.035, noPunch: true, dip: 0.04 },
        // the laughing face of the file, moved point by point (faceOfModel in js/characters.js): the
        // ball of his head, his mouth (the middle, half its width, how far its corners are above the
        // middle, half its opening), and where his eyes and his tongue are on the texture
        face: {
          skin: { c: [-0.007, 0.656, 0.068], r: [0.1875, 0.157, 0.17] },
          mouth: [-0.007, 0.609, 0.085], smile: 0.045, gap: 0.031,
          eyes: [[0.575, 0.525, 0.6095, 0.579], [0.6095, 0.58, 0.638, 0.632]], tongue: [0.638, 0.525, 0.712, 0.605]
        },
        head: "head", breathe: "body", breatheAmt: 0.015
      }
    },
    piranha: {
      title: "Piranha Plant", author: "Marcus Vinicius", authorUrl: "https://sketchfab.com/ramosmarcus17",
      url: "https://sketchfab.com/3d-models/piranha-plant-18b880dc57d34eea9604bef19571a10e",
      license: "CC-BY-4.0", triangles: 794, height: 2.4, yaw: 0, clip: 0, ready: true
    },
    blooper: {
      title: "Blooper (Super Mario Bros)", author: "Yanez Designs", authorUrl: "https://sketchfab.com/Yanez-Designs",
      url: "https://sketchfab.com/3d-models/blooper-super-mario-bros-0196e012c5a3454f9ad0eab311967373",
      license: "CC-BY-4.0", triangles: 3562, height: 1.8, yaw: 0, clip: 0, ready: false
    },
    // the hero himself as a second character (star 3: the painted hero runs on his own); same file as the player
    mario: {
      title: "Mario Movie (Super Mario Movie)", author: "Guilherme Navarro", authorUrl: "",
      url: "https://sketchfab.com/3d-models/mario-movie-super-mario-movie-13d05e3c76a148568decf1e8f25888f8",
      license: "CC-BY-4.0", path: "mario_movie_super_mario_movie.glb", height: 1.55, yaw: 0, clip: 0, ready: true
    },
    // ---- star 4, the Furnace Moon ----
    bowser: {
      title: "Bowser Super Mario Bros.1", author: "Vandacvi", authorUrl: "https://sketchfab.com/Vandacvi",
      url: "https://sketchfab.com/3d-models/bowser-super-mario-bros1-d02c1fa828364677b890ea8b2d408b97",
      license: "CC-BY-4.0", path: "assets/bowser/scene.gltf", strip: "mssbMtl", height: 4.0, yaw: 0, clip: 0, ready: true
    },
    bowserjr: {
      title: "Bowser Jr. (Mario Kart 8 Deluxe)", author: "Austin Zimmermann", authorUrl: "https://sketchfab.com/AustinZimmermann",
      url: "https://sketchfab.com/3d-models/bowser-jr-mario-kart-8-deluxe-8fd1397374a04d499ab4bd5bf90ffeac",
      license: "CC-BY-4.0", triangles: 4152, height: 1.5, yaw: 0, clip: 0, ready: false
    },
    // ---- the Home Star (js/story.js): buildings, not characters ----
    castle: {
      title: "Peach Castle", author: "mStuff", authorUrl: "https://sketchfab.com/mstuff",
      url: "https://sketchfab.com/3d-models/peach-castle-a21cffbe8b8c4ae9b1614f26f2da8fed",
      license: "CC-BY-NC-4.0", triangles: 13746, path: "assets/castle/castle.glb", height: 14, yaw: 0, clip: 0, ready: true
    },
    toadhouse: {
      title: "Mushroom House", author: "nickheitzman", authorUrl: "https://sketchfab.com/nickheitzman",
      url: "https://sketchfab.com/3d-models/mushroom-house-d99d60b4c61a426cb3f8d30599e0c267",
      license: "CC-BY-4.0", triangles: 6310, path: "assets/toadhouse/toadhouse.glb", height: 3.8, yaw: 0, clip: 0, ready: true
    }
  };

  // index.html?models=code shows the characters built in code (js/characters.js) even where a
  // model file is installed, to compare them (the hero keeps his model: there is no code hero)
  const CODE_ONLY = /[?&]models=code\b/.test(location.search);
  const mixers = [];
  const handles = [];

  // Height of a model by rays (Box3 only sees the bind pose of a skinned mesh; see Mario's loader).
  function measure(model) {
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const rc = new THREE.Raycaster(); rc.far = 1e7;
    rc.set(new THREE.Vector3((box.min.x + box.max.x) / 2, 1e6, (box.min.z + box.max.z) / 2), new THREE.Vector3(0, -1, 0));
    let top = -Infinity, bottom = Infinity;
    const ext = Math.max(box.max.x - box.min.x, box.max.z - box.min.z, 1e-3) * 0.6;
    const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
    for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) {
      const x = cx + ext * i / 6, z = cz + ext * j / 6;
      rc.set(new THREE.Vector3(x, 1e6, z), new THREE.Vector3(0, -1, 0));
      const a = rc.intersectObject(model, true)[0]; if (a) top = Math.max(top, a.point.y);
      rc.set(new THREE.Vector3(x, -1e6, z), new THREE.Vector3(0, 1, 0));
      const b = rc.intersectObject(model, true)[0]; if (b) bottom = Math.min(bottom, b.point.y);
    }
    if (!isFinite(top) || !isFinite(bottom) || top <= bottom) { top = box.max.y; bottom = box.min.y; }
    return { top, bottom, cx, cz };
  }

  // load(id, parent, standIn): adds a holder under parent. The stand-in (a group built in code)
  // shows until the model has loaded, and stays if the model is not installed or fails to load.
  function load(id, parent, standIn, opts) {
    const spec = REGISTRY[id];
    const o = Object.assign({ height: spec ? spec.height : 1, yaw: spec ? spec.yaw : 0 }, opts || {});
    const holder = new THREE.Group(); holder.name = "model:" + id;
    parent.add(holder);
    const h = { id, holder, standIn: standIn || null, model: null, ready: false, mixer: null, failed: false };
    handles.push(h);
    if (!spec || !spec.ready || (CODE_ONLY && id !== "mario") || typeof THREE.GLTFLoader !== "function") return h;
    new THREE.GLTFLoader().load(spec.path || ("assets/" + id + "/" + (spec.file || "scene.gltf")), (gltf) => {
      const model = gltf.scene;
      if (spec.strip) {                        // a stray helper mesh far from the character (the Bowser file has one)
        const re = new RegExp(spec.strip), gone = [];
        model.traverse(m => { if (m.isMesh && m.material && re.test(m.material.name || "")) gone.push(m); });
        gone.forEach(m => m.parent.remove(m));
      }
      model.traverse(m => {
        if (!m.isMesh) return;
        m.castShadow = true;
        if (m.isSkinnedMesh) { m.frustumCulled = false; m.geometry.computeBoundingSphere(); m.geometry.boundingSphere.radius = 1e5; }
      });
      const fit = new THREE.Group(); fit.add(model);
      const ms = measure(model);
      const k = o.height / (ms.top - ms.bottom);
      model.scale.multiplyScalar(k);
      model.position.set(-ms.cx * k, -ms.bottom * k, -ms.cz * k);
      fit.rotation.y = o.yaw;
      holder.add(fit);
      if (h.standIn) h.standIn.visible = false;
      h.model = fit; h.ready = true;
      if (o.onReady) o.onReady(h);
      // a model with no animation of its own gets a skeleton, moved by the same walk cycle as
      // the characters built in code (js/characters.js)
      if (spec.rig && !(gltf.animations && gltf.animations.length)) {
        h.rig = skin(fit, model, spec.rig);
        if (typeof Characters !== "undefined" && Characters.attach) h.anim = Characters.attach(holder, fit, h.rig, spec.rig, h.standIn);
      }
      if (gltf.animations && gltf.animations.length) {
        const clip = typeof spec.clip === "string" ? THREE.AnimationClip.findByName(gltf.animations, spec.clip) : gltf.animations[spec.clip || 0];
        if (clip) { h.mixer = new THREE.AnimationMixer(model); h.mixer.clipAction(clip).play(); mixers.push(h.mixer); }
      }
    }, undefined, () => { h.failed = true; console.warn("model " + id + " failed to load, keeping the stand-in"); });
    return h;
  }

  // ---------- a skeleton for a model that has none (docs/characters.md, issue #29) ----------
  // spec.rig.bones: name -> { at: [x, y, z] in the fitted model's space (feet on y = 0, facing
  // +Z, world units), parent: name }. spec.rig.segs: [bone, from, to, radius]: each vertex goes
  // to the bone whose segment surface is nearest, and shares its weight with the next nearest
  // when that one is its parent or child and almost as near (a soft joint). The meshes are
  // swapped for skinned copies; the files on disk are not touched. Draw calls and triangles stay.
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _v = new THREE.Vector3(), _ab = new THREE.Vector3();
  function segDist(v, a, b) {
    _ab.subVectors(b, a); const t = Math.max(0, Math.min(1, _v.subVectors(v, a).dot(_ab) / Math.max(1e-9, _ab.lengthSq())));
    return _a.copy(a).addScaledVector(_ab, t).distanceTo(v);
  }
  // rig.islands (a share, e.g. 0.75): a piece of the file (triangles joined by shared vertex
  // indices, often one texture island) whose vertices go mostly (at least that share) to one
  // bone moves whole with that bone. In a low-poly model, a fist resting by the foot, or the
  // tip of a tie between the fists, is nearer another bone's segment than its own; without
  // this its far corner stays behind and the triangle stretches across the body when the limb
  // moves. A point the file repeats at a seam (same position, another piece) follows the same
  // bone, so the seam never opens.
  function wholeIslands(geo, si, sw, share) {
    const P = geo.attributes.position, n = P.count, I = geo.index;
    const par = new Int32Array(n); for (let i = 0; i < n; i++) par[i] = i;
    const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
    const tri = I ? I.count : n;
    for (let t = 0; t < tri; t += 3) {
      const a = I ? I.getX(t) : t, b = I ? I.getX(t + 1) : t + 1, c = I ? I.getX(t + 2) : t + 2;
      par[find(a)] = find(b); par[find(b)] = find(c);
    }
    const isl = new Map();
    for (let i = 0; i < n; i++) { const r = find(i); if (!isl.has(r)) isl.set(r, []); isl.get(r).push(i); }
    const key = (i) => P.getX(i).toFixed(4) + "," + P.getY(i).toFixed(4) + "," + P.getZ(i).toFixed(4);
    const pin = new Map();                     // position -> bone index, from the pieces that move whole
    for (const vs of isl.values()) {
      const count = new Map();
      for (const i of vs) count.set(si[i * 4], (count.get(si[i * 4]) || 0) + 1);
      let top = -1, most = 0;
      for (const [b, c] of count) if (c > most) { most = c; top = b; }
      if (count.size < 2 || most / vs.length < share) continue;
      for (const i of vs) pin.set(key(i), top);
    }
    let moved = 0;
    for (let i = 0; i < n; i++) {
      const b = pin.get(key(i));
      if (b === undefined) continue;
      if (si[i * 4] !== b) moved++;
      si[i * 4] = b; sw[i * 4] = 1; si[i * 4 + 1] = 0; sw[i * 4 + 1] = 0;
    }
    return moved;
  }

  // rig.whole: [bone, centre of a piece]: a separate piece of the file (a vest, a shoe) that belongs
  // to one bone, whatever its corners are near. Pieces are joined by their points, so a texture
  // seam does not cut them; the centre is that of the piece's box, in the fitted model's space.
  function wholePieces(P, I, si, sw, list) {
    const n = P.count, par = new Int32Array(n), at = new Map(); for (let i = 0; i < n; i++) par[i] = i;
    const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
    for (let i = 0; i < n; i++) { const k = P.getX(i).toFixed(4) + "," + P.getY(i).toFixed(4) + "," + P.getZ(i).toFixed(4); if (at.has(k)) par[find(i)] = find(at.get(k)); else at.set(k, i); }
    for (let t = 0, m = I ? I.count : n; t < m; t += 3) { const a = I ? I.getX(t) : t, b = I ? I.getX(t + 1) : t + 1, c = I ? I.getX(t + 2) : t + 2; par[find(a)] = find(b); par[find(b)] = find(c); }
    const box = new Map(), v = new THREE.Vector3();
    for (let i = 0; i < n; i++) { const r = find(i); if (!box.has(r)) box.set(r, new THREE.Box3()); box.get(r).expandByPoint(v.fromBufferAttribute(P, i)); }
    const bone = new Map();
    for (const [r, b] of box) { b.getCenter(v); const hit = list.find(([, c]) => Math.hypot(v.x - c[0], v.y - c[1], v.z - c[2]) < 0.03); if (hit) bone.set(r, hit[0]); }
    let moved = 0;
    for (let i = 0; i < n; i++) { const b = bone.get(find(i)); if (b === undefined) continue; if (si[i * 4] !== b) moved++; si[i * 4] = b; sw[i * 4] = 1; si[i * 4 + 1] = 0; sw[i * 4 + 1] = 0; }
    return moved;
  }

  // DK's original arm assignment is deliberately retained. A new nearest-segment
  // competition at the elbow can steal vertices from the tie, belly or feet.
  // Subdivide only the weights a limb already has, joint after joint down the limb (rig.split),
  // keeping the shoulder attachment unchanged and a fist or a foot rigid past its joint.
  // Identical seam positions receive identical weights.
  function splitLimbs(P, si, sw, idx, list) {
    const seam = new Map();
    for (let i = 0; i < P.count; i++) {
      const off = i * 4, key = [P.getX(i), P.getY(i), P.getZ(i)].map(v => v.toFixed(4)).join(",");
      if (seam.has(key)) {
        const old = seam.get(key);
        for (let j = 0; j < 4; j++) { si[off+j] = si[old+j]; sw[off+j] = sw[old+j]; }
        continue;
      }
      const weights = new Map();
      for (let j = 0; j < 4; j++) if (sw[off+j] > 1e-7) weights.set(si[off+j], (weights.get(si[off+j]) || 0) + sw[off+j]);
      for (const [from, to, y, half] of list) {
        const w = weights.get(idx[from]);
        if (!w) continue;
        const u = Math.max(0, Math.min(1, (y + half - P.getY(i)) / (2 * half)));
        const k = u*u*(3-2*u);
        weights.set(idx[from], w*(1-k)); weights.set(idx[to], (weights.get(idx[to]) || 0) + w*k);
      }
      const entries = [...weights].filter(e => e[1] > 1e-7).sort((a,b)=>b[1]-a[1]).slice(0,4);
      const sum = entries.reduce((a,e)=>a+e[1],0) || 1;
      for (let j=0;j<4;j++) { si[off+j]=entries[j]?.[0] || 0; sw[off+j]=(entries[j]?.[1] || 0)/sum; }
      seam.set(key,off);
    }
  }

  function skin(fit, model, rig) {
    const names = Object.keys(rig.bones), idx = {}, bones = {};
    const root = new THREE.Bone(); root.name = "root";
    const list = [root];
    names.forEach((n, i) => { const b = new THREE.Bone(); b.name = n; bones[n] = b; idx[n] = i + 1; list.push(b); });
    for (const n of names) {
      const d = rig.bones[n], p = d.parent ? rig.bones[d.parent].at : [0, 0, 0];
      bones[n].position.set(d.at[0] - p[0], d.at[1] - p[1], d.at[2] - p[2]);
      (d.parent ? bones[d.parent] : root).add(bones[n]);
    }
    const near = (x, y) => rig.bones[x].parent === y || rig.bones[y].parent === x;
    const segs = rig.segs.map(([n, a, bb, r]) => ({ n, a: new THREE.Vector3(...a), b: new THREE.Vector3(...bb), r }));
    const blend = rig.blend || 0.06;
    const group = new THREE.Group(); group.name = "rigged";
    fit.add(group); group.add(root);
    fit.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(fit.matrixWorld).invert();
    const meshes = [];
    model.traverse(m => { if (m.isMesh) meshes.push(m); });
    const assigned = {};
    const skinned = [];
    let moved = 0;                             // QA: vertices a whole piece took to its bone
    for (const m of meshes) {
      const geo = m.geometry.clone();
      geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
      const P = geo.attributes.position, n = P.count;
      const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        _b.fromBufferAttribute(P, i);
        const best = new Map();
        for (const s of segs) { const d = segDist(_b, s.a, s.b) - s.r; if (!best.has(s.n) || d < best.get(s.n)) best.set(s.n, d); }
        const order = [...best.entries()].sort((x, y) => x[1] - y[1]);
        const [n1, d1] = order[0], second = order.find(([nn]) => nn !== n1 && near(nn, n1));
        let w2 = 0;
        if (second) w2 = Math.max(0, 0.5 * (1 - (second[1] - d1) / blend));
        si[i * 4] = idx[n1]; sw[i * 4] = 1 - w2;
        if (w2 > 0) { si[i * 4 + 1] = idx[second[0]]; sw[i * 4 + 1] = w2; }
        assigned[n1] = (assigned[n1] || 0) + 1;
      }
      if (rig.islands) moved += wholeIslands(geo, si, sw, rig.islands);
      if (rig.whole) moved += wholePieces(P, geo.index, si, sw, rig.whole.map(([n, at]) => [idx[n], at]));
      if (rig.split) splitLimbs(P, si, sw, idx, rig.split);
      geo.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(si, 4));
      geo.setAttribute("skinWeight", new THREE.Float32BufferAttribute(sw, 4));
      const mat = Array.isArray(m.material) ? m.material : [m.material];
      mat.forEach(x => { x.skinning = true; x.needsUpdate = true; });      // three r128 skins only with this flag
      const sm = new THREE.SkinnedMesh(geo, m.material);
      sm.castShadow = true; sm.frustumCulled = false;
      group.add(sm); skinned.push(sm);
    }
    model.parent.remove(model);
    // bind in the rest pose: the bone inverses and the bind matrix come from the same world
    // matrices, so the level can move the model anywhere afterwards
    fit.updateMatrixWorld(true);
    const skel = new THREE.Skeleton(list);
    for (const sm of skinned) sm.bind(skel);
    return { bones, root, assigned, moved, meshes: skinned };
  }

  function update(dt) { for (const m of mixers) m.update(dt); }

  return { REGISTRY, load, update, get handles() { return handles; } };
})();
