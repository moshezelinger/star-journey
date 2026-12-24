// Runs in the page (addScriptTag): the hero's drawn body, measured on the posed triangles themselves and
// not on the shapes the game uses (js/hero-body.js), so the check does not trust what it checks.
//   Body.posed()            vertices (V) and triangles (T) by part: head, torso, handL, foreR..., hero frame
//   Body.depth(verts, tris) how deep the deepest vertex is inside the surface (winding number), and how many are
//   Body.gap(verts, tris)   the smallest distance from the vertices to the surface
window.Body = (() => {
  const partOf = n => /^(Head|Cap|Hair|Mouth|Must)/.test(n) ? "head" : /^(Skl_Root|Hip|Spine|_root)/.test(n) ? "torso"
    : /^(Hand|Finger\d|Thumb\d)L/.test(n) ? "handL" : /^(Hand|Finger\d|Thumb\d)R/.test(n) ? "handR" : /^ElbowL/.test(n) ? "foreL" : /^ElbowR/.test(n) ? "foreR"
    : /^(Arm|Shoulder)L/.test(n) ? "armL" : /^(Arm|Shoulder)R/.test(n) ? "armR" : /^(Leg|Knee|Foot)L/.test(n) ? "legL" : "legR";
  let info = null;
  function prep() {
    if (info) return info;
    info = [];
    player.traverse(o => { if (!o.isSkinnedMesh) return;
      const g = o.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, n = g.attributes.position.count, part = [];
      for (let i = 0; i < n; i++) { let b = 0, w = -1; for (let k = 0; k < 4; k++) { const ww = sw.getComponent ? sw.getComponent(i,k) : sw.array[i*4+k]; if (ww > w) { w = ww; b = si.array[i*4+k]; } } part.push(partOf(o.skeleton.bones[b].name)); }
      info.push({ o, part, idx: g.index.array });
    });
    return info;
  }
  function posed() {
    player.updateMatrixWorld(true);
    const V = {}, T = {}, inv = new THREE.Matrix4().copy(player.matrixWorld).invert(), v = new THREE.Vector3();
    for (const { o, part, idx } of prep()) {
      o.skeleton.update();
      const p = o.geometry.attributes.position, P3 = [];
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); o.boneTransform(i, v); v.applyMatrix4(o.matrixWorld).applyMatrix4(inv); P3.push([v.x, v.y, v.z]); (V[part[i]] ||= []).push(P3[i]); }
      for (let i = 0; i < idx.length; i += 3) { const a = part[idx[i]], b = part[idx[i+1]], c = part[idx[i+2]]; const t = [P3[idx[i]], P3[idx[i+1]], P3[idx[i+2]]]; if (a === b && b === c) (T[a] ||= []).push(t); }
    }
    return { V, T };
  }
  const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],len=a=>Math.hypot(a[0],a[1],a[2]);
  function wind(p, tris) { let w = 0; for (const t of tris) { const a=sub(t[0],p),b=sub(t[1],p),c=sub(t[2],p),la=len(a),lb=len(b),lc=len(c); w += 2*Math.atan2(dot(a,cross(b,c)), la*lb*lc+dot(a,b)*lc+dot(b,c)*la+dot(c,a)*lb); } return w/(4*Math.PI); }
  const _t = new THREE.Triangle(), _p = new THREE.Vector3(), _q = new THREE.Vector3();
  function dist(p, tris) { let m = 1e9; _p.set(...p); for (const t of tris) { _t.a.set(...t[0]); _t.b.set(...t[1]); _t.c.set(...t[2]); _t.closestPointToPoint(_p, _q); const d=_q.distanceToSquared(_p); if (d<m) m=d; } return Math.sqrt(m); }
  // deepest vertex of `verts` inside `tris`; also the nearest gap when none is inside
  function depth(verts, tris) {
    const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9]; for (const t of tris) for (const q of t) for (let i=0;i<3;i++){lo[i]=Math.min(lo[i],q[i]);hi[i]=Math.max(hi[i],q[i]);}
    let d = 0, n = 0; for (const p of verts) { if (p.some((x,i)=>x<lo[i]||x>hi[i])) continue; if (Math.abs(wind(p,tris))>0.5) { n++; d=Math.max(d,dist(p,tris)); } }
    return { d:+d.toFixed(3), n };
  }
  function gap(verts, tris) { let m=1e9; for (const p of verts) m=Math.min(m,dist(p,tris)); return +m.toFixed(3); }
  function bbox(vs){const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];for(const q of vs)for(let i=0;i<3;i++){lo[i]=Math.min(lo[i],q[i]);hi[i]=Math.max(hi[i],q[i]);}return [lo.map(x=>+x.toFixed(3)),hi.map(x=>+x.toFixed(3))];}
  return { posed, depth, gap, bbox, prep };
})();
