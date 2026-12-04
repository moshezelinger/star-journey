"use strict";
// Actual game footage of the imported hero rig, not a mockup.
const H = require("./harness");
const fs = require("fs");
const path = require("path");
(async () => {
  const h = await H.open({play:false,query:"?fx=-drama&q=medium",viewport:{width:800,height:600}});
  try {
    const p = h.page;
    await p.evaluate(() => { window.goToStar(1); window.__dbg.pause=true; });
    await p.waitForFunction(() => window.__dbg.ready);
    await p.evaluate(() => {
      const d=window.__dbg;
      d.P.hasPower=true; d.place(12,0,.05); d.step(15);
      hint("",1);
      window.punchPreviewFrame=()=>{
        const d=window.__dbg, up=d.P.up.clone(), face=d.P.face.clone().normalize();
        const side=new THREE.Vector3().crossVectors(up,face).normalize();
        const aim=d.P.pos.clone().addScaledVector(up,.78);
        camera.position.copy(aim).addScaledVector(side,3.9).addScaledVector(face,2.05).addScaledVector(up,.65);
        camera.up.copy(up); camera.lookAt(aim);
        updatePlanetDetail(); renderer.render(scene,camera);
      };
      for(const id of ["hud","hint","toast","stickBase","jumpBtn","punchBtn"]) {
        const el=document.getElementById(id); if(el) el.style.visibility="hidden";
      }
    });
    const dir=path.join(H.OUT,"punch-preview");fs.mkdirSync(dir,{recursive:true});
    let n=0;
    async function shot(label) {
      await p.evaluate(()=>window.punchPreviewFrame());
      const filename=path.join(dir,"frame-"+String(n++).padStart(3,"0")+".png");
      await p.screenshot({path:filename});
      if(label) fs.copyFileSync(filename,path.join(dir,label+".png"));
    }
    await shot("01-idle");
    await p.evaluate(()=>window.dispatchEvent(new KeyboardEvent("keydown",{code:"KeyJ",key:"j",bubbles:true})));
    for(let i=0;i<12;i++){await p.evaluate(()=>window.__dbg.step(3));await shot(i===11?"02-full-charge":null);}
    await p.evaluate(()=>window.dispatchEvent(new KeyboardEvent("keyup",{code:"KeyJ",key:"j",bubbles:true})));
    for(let i=0;i<24;i++){await p.evaluate(()=>window.__dbg.step(1));await shot(i===7?"03-contact":i===16?"04-recovery":null);}
    console.log("Actual game frames:",n,"browser errors:",h.errors);
    if(h.errors.length) process.exitCode=1;
  } finally {await h.close();}
})().catch(e=>{console.error(e);process.exit(1);});
