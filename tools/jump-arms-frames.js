// Actual imported hero, first impulse, second impulse and descent.
const H = require('./harness');
(async () => {
  const h = await H.open({play:false,query:'?q=low&fx=-drama',viewport:{width:480,height:480}});
  try {
    await h.page.evaluate(() => { goToStar(0); __dbg.pause=true; });
    await h.page.waitForFunction(() => __dbg.ready);
    await h.page.evaluate(() => { __dbg.place(10,0,.3); __dbg.step(35); DayCycle.setMoment('morning'); });
    for (const [name, frames, jump] of [['rest',1,false],['first',12,true],['apex',17,false],['second',12,true],['fall',28,false],['landed',60,false]]) {
      const counts = await h.page.evaluate(({frames,jump}) => {
        if(jump) __dbg.jump(); __dbg.step(frames);
        const up=P.up, f=P.face.clone().normalize(), s=new THREE.Vector3().crossVectors(up,f);
        const aim=P.pos.clone().addScaledVector(up,.8);
        camera.position.copy(aim).addScaledVector(f,1.95).addScaledVector(s,.9);
        camera.up.copy(up); camera.lookAt(aim);
        DayCycle.apply(camera,P.pos,__dbg.active.center);
        renderer.render(scene,camera);
        return {...renderer.info.render};
      }, {frames,jump});
      await h.shot('jump-arms-'+name);
      console.log(name,counts);
    }
    if(h.errors.length) throw new Error(h.errors.join('\n'));
  } finally { await h.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
