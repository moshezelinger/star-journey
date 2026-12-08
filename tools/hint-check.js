"use strict";
// Hints stay until the player presses OK (Moshe 3.12): a hint does not fade on a timer, a toast
// that quotes a character joins the hint box, a plain cheer still fades, OK / Enter / a tap close it.
// Frames: tools/out/hint-desktop.png, tools/out/hint-phone.png (EMULATED phone, not a real device).
// Runs with __dbg.autoRead on (tools/harness.js), so the world keeps running behind a hint here;
// the reading pause itself (issue #105) is checked by tools/read-pause-check.js.
//   node tools/hint-check.js
const H = require("./harness");

const vis = (page) => page.evaluate(() => {
  const h = document.getElementById("hint"), s = document.getElementById("hintSay"), t = document.getElementById("toast");
  const goal = document.getElementById("shards");
  const rect = h.getBoundingClientRect();
  const rtl = document.documentElement.lang === "he" && getComputedStyle(h).direction === "rtl";
  return { rtl, hint: h.classList.contains("show"), text: document.getElementById("hintText").textContent, say: s.classList.contains("on") ? s.textContent : "",
    toast: t.classList.contains("show"), toastLeft: t.getBoundingClientRect().left, size: parseFloat(getComputedStyle(h).fontSize),
    rect: rect.toJSON(), W: innerWidth, goal: goal.textContent, goalLeft: goal.getBoundingClientRect().left,
    hit: document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)?.tagName };
});

(async () => {
  let failed = 0;
  {
    const h = await H.open();
    const { page } = h;
    const c = H.checker("hints stay until OK (desktop)");
    await page.evaluate(() => { window.__dbg.pause = false; });
    let v = await vis(page);
    c.ok("the controls hint shows on entering star 1", v.hint && v.rtl && /לקפיצה/.test(v.text) && /WASD/.test(v.text), v.text);
    c.ok("hint text is at least 19px", v.size >= 19, v.size);
    c.ok("the goal and hint stay on the right edge", v.goalLeft > v.W * .64 && v.rect.left > v.W * .64, v.rect);
    c.ok("the hint lets camera drags reach the canvas", v.hit === "CANVAS", v.hit);
    await page.keyboard.down("KeyW");
    const moved = await page.evaluate(() => {
      const d = window.__dbg;
      const start = d.P.pos.clone();
      d.step(24);
      return d.P.pos.distanceTo(start);
    });
    await page.keyboard.up("KeyW");
    c.ok("the player can still move with a hint open", moved > .5 && (await vis(page)).hint, moved);
    await page.waitForTimeout(10000);                 // it used to go after 8 s
    v = await vis(page);
    c.ok("still there after 10 s", v.hint);
    await h.shot("hint-desktop");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(500);
    c.ok("Enter closes it", !(await vis(page)).hint);

    await page.evaluate(() => toast('טואד: ״מצאתם אותי!״', 2400));
    await page.waitForTimeout(3500);
    v = await vis(page);
    c.ok("a quoted line stays in the hint box", v.hint && v.say === 'טואד: ״מצאתם אותי!״' && !v.toast, v);
    await page.evaluate(() => hint("הרפסודה מגיעה לערוגת הפטריות.", 6000));
    v = await vis(page);
    c.ok("a hint after it keeps the quoted line above", v.say && /הרפסודה/.test(v.text), v);
    await page.click("#hintOk");
    await page.waitForTimeout(500);
    v = await vis(page);
    c.ok("the OK button closes both", !v.hint && !v.say, v);
    await page.evaluate(() => hint("Fresh hint."));
    v = await vis(page);
    c.ok("a new hint after OK has no old quoted line", v.hint && !v.say, v);
    await page.evaluate(() => hint("", 1));
    c.ok("an empty hint closes it", !(await vis(page)).hint);

    await page.evaluate(() => toast("Smash!", 900));
    v = await vis(page);
    c.ok("a plain cheer shows at the right edge", v.toast && v.toastLeft > v.W * .64);
    await page.waitForTimeout(1500);
    c.ok("and fades by itself", !(await vis(page)).toast);
    const goals = [/פנס/, /חבטות/, /מריו/, /מכתש/];
    await page.evaluate(() => { window.__dbg.pause = true; });
    for (let i = 0; i < goals.length; i++) {
      await page.evaluate(i => { goToStar(i); hint("Current route hint."); }, i);
      v = await vis(page);
      c.ok("star " + (i + 1) + " shows its own goal and hint on the right",
        goals[i].test(v.goal) && v.hint && v.goalLeft > v.W * .64 && v.rect.left > v.W * .64, v);
    }
    c.ok("no page errors", h.errors.length === 0, h.errors.join(" | "));
    failed += c.report();
    await h.close();
  }
  {
    const h = await H.open({ viewport: { width: 740, height: 360 }, context: { hasTouch: true, isMobile: true } });
    const { page } = h;
    const c = H.checker("hints stay until OK (emulated phone)");
    await page.evaluate(() => { window.__dbg.pause = false; });
    let v = await vis(page);
    c.ok("hint shows", v.hint, v.text);
    c.ok("fits the screen width", v.rect.left >= 0 && v.rect.right <= v.W, v.rect);
    await page.evaluate(() => {
      window.__dbg.pause = true;
      goToStar(2);
      hint("עמדו לפני גזע עץ. כשמריו מסתער, קפצו הצידה!\nתפסו פטרייה זוהרת מהערוגה בעזרת הלשון של יושי ותנו אותה למריו.");
    });
    v = await vis(page);
    const controls = await page.evaluate(() => {
      const rect = id => document.getElementById(id).getBoundingClientRect();
      const jump = rect("jumpBtn"), punch = rect("punchBtn");
      return { top: Math.min(jump.top, punch.top),
        hit: [jump, punch].map(r => document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.id) };
    });
    c.ok("a combat hint stays to the right and above the controls", v.rect.left > v.W * .62 && v.rect.bottom <= controls.top, { hint: v.rect, controls });
    c.ok("Jump and Punch remain touch targets", controls.hit.join(",") === "jumpBtn,punchBtn", controls.hit);
    await h.shot("hint-phone");
    await page.setViewportSize({ width: 568, height: 320 });
    v = await vis(page);
    c.ok("in a short phone window the hint fits on the left", v.rect.left >= 0 && v.rect.right < v.W * .4 && v.rect.bottom < 320, v.rect);
    c.ok("the compact hint still lets touches through", v.hit === "CANVAS", v.hit);
    const cdp = await h.context.newCDPSession(page);
    const [x, y] = await page.evaluate(() => { const r = document.getElementById("hintOk").getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, id: 1 }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.waitForTimeout(500);
    c.ok("a tap on OK closes it", !(await vis(page)).hint);
    c.ok("no page errors", h.errors.length === 0, h.errors.join(" | "));
    failed += c.report();
    await h.close();
  }
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
