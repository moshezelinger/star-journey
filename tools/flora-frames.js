"use strict";
// A line-up of the trees, rocks and plants of js/flora.js (issue #173): the detailed version of each
// kind, with the light one small beside it, and their triangles.
//   node tools/flora-frames.js [label]   -> docs/frames/flora/<label>-trees.jpg, -rocks.jpg, -plants.jpg
const path = require("path"), fs = require("fs");
const H = require("./harness");
const LABEL = process.argv[2] || "now";
const SHEETS = {
  trees: ["tree oak", "tree poplar", "tree birch", "tree blossom", "tree pine", "tree kapok", "tree palm", "tree fig", "tree mangrove", "tree cypress", "tree snag", "tree charred"],
  rocks: ["rock grey 0", "rock grey 1", "rock grey 2", "rock basalt 3", "rock swamp 1", "rock lava 0", "rock lava 1", "rock lava 2", "columns 0", "columns 1", "spikes 0", "spikes 1"],
  plants: ["plant grass", "plant meadow", "plant daisy", "plant poppy", "plant tulip", "plant lavender", "plant bush", "plant cactus", "plant drybush", "plant fern", "plant bigleaf", "plant orchid", "plant cattail", "plant shroom", "plant lily", "plant ashgrass"]
};
(async () => {
  const sharp = require("sharp"), h = await H.open({ play: false, viewport: { width: 1200, height: 900 } });
  fs.mkdirSync(path.join(H.ROOT, "docs/frames/flora"), { recursive: true });
  try {
    for (const [sheet, names] of Object.entries(SHEETS)) {
      const r = await h.page.evaluate((names) => {
        const sc = new THREE.Scene(); sc.background = new THREE.Color(0xbfe0f4);
        sc.add(new THREE.HemisphereLight(0xdff0ff, 0x6a7a50, 0.75)); const sun = new THREE.DirectionalLight(0xfff2d8, 0.95); sun.position.set(3, 5, 4); sc.add(sun);
        const mat = Flora.material({ glow: { value: 0.8 } }), out = {}, cols = 4, rows = Math.ceil(names.length / cols), W = 1200, HH = 900;
        const rt = new THREE.WebGLRenderTarget(W, HH); void rt;
        const cv = document.createElement("canvas"); cv.width = W; cv.height = HH;
        const rr = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true }); rr.setSize(W, HH, false); rr.setScissorTest(true);
        names.forEach((name, i) => {
          const [kind, a, b] = name.split(" "), k = kind === "tree" ? Flora.tree(a) : kind === "rock" ? Flora.rock(a, +b) : kind === "columns" ? Flora.columns(+a) : kind === "spikes" ? Flora.spikes(+a) : Flora.plant(a);
          const one = (geo) => new THREE.Mesh(Cells.merge([{ L: { near: Cells.pack(geo) }, m: new THREE.Matrix4(), c: null }], "near", new THREE.Vector3(), new THREE.Quaternion()), mat);
          const g = new THREE.Group(), m = one(k.near); g.add(m); sc.add(g);
          const box = new THREE.Box3().setFromBufferAttribute(k.near.attributes.position), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3()), s = Math.max(size.y, size.x * 0.8, size.z * 0.8);
          if (k.far) { const f = one(k.far); f.scale.setScalar(0.42); f.position.set(s * 0.62, box.min.y * 0.58, 0); g.add(f); }
          const floor = new THREE.Mesh(new THREE.CircleGeometry(s * 1.6, 24), new THREE.MeshStandardMaterial({ color: 0x86b25c, roughness: 1 })); floor.rotation.x = -Math.PI / 2; floor.position.y = Math.max(0, box.min.y); g.add(floor);
          const cam = new THREE.PerspectiveCamera(30, (W / cols) / (HH / rows), 0.01, 100); cam.position.set(c.x + s * 0.5, c.y + s * 0.55, s * 2.35); cam.lookAt(c.x + s * 0.12, c.y, 0);
          const x = (i % cols) * W / cols, y = HH - (Math.floor(i / cols) + 1) * HH / rows; rr.setViewport(x, y, W / cols, HH / rows); rr.setScissor(x, y, W / cols, HH / rows); rr.render(sc, cam); sc.remove(g);
          out[name] = [k.near.attributes.position.count / 3, k.far ? k.far.attributes.position.count / 3 : 0];
        });
        const png = cv.toDataURL("image/png"); rr.dispose();
        return { png, out };
      }, names);
      console.log(Object.entries(r.out).map(([k, v]) => `${k}: ${v.join("/")}`).join("  "));
      await sharp(Buffer.from(r.png.split(",")[1], "base64")).jpeg({ quality: 84 }).toFile(path.join(H.ROOT, `docs/frames/flora/${LABEL}-${sheet}.jpg`));
    }
    if (h.errors.length) console.log(h.errors);
  } finally { await h.close(); }
})();
