"use strict";
// Hints stay until the player presses OK (Moshe 3.12): a hint does not fade on a timer, a toast
// that quotes a character joins the hint box, a plain cheer still fades, OK / Enter / a tap close it.
// Frames: tools/out/hint-desktop.png, tools/out/hint-phone.png (EMULATED phone, not a real device).
//   node tools/hint-check.js
const H = require("./harness");

const vis = (page) => page.evaluate(() => {
  const h = document.getElementById("hint"), s = document.getElementById("hintSay"), t = document.getElementById("toast");
  return { hint: h.classList.contains("show"), text: document.getElementById("hintText").textContent, say: s.classList.contains("on") ? s.textContent : "",
    toast: t.classList.contains("show"), size: parseFloat(getComputedStyle(h).fontSize), rect: h.getBoundingClientRect().toJSON(), W: innerWidth };
});

(async () => {
  let failed = 0;
  {
    const h = await H.open();
    const { page } = h;
    const c = H.checker("hints stay until OK (desktop)");
    await page.evaluate(() => { window.__dbg.pause = false; });
    let v = await vis(page);
    c.ok("the controls hint shows on entering star 1", v.hint && /WASD/.test(v.text), v.text);
    c.ok("hint text is at least 19px", v.size >= 19, v.size);
    await page.waitForTimeout(10000);                 // it used to go after 8 s
    v = await vis(page);
    c.ok("still there after 10 s", v.hint);
    await h.shot("hint-desktop");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(500);
    c.ok("Enter closes it", !(await vis(page)).hint);

    await page.evaluate(() => toast('Toad: "You found me!"', 2400));
    await page.waitForTimeout(3500);
    v = await vis(page);
    c.ok("a quoted line stays in the hint box", v.hint && v.say === 'Toad: "You found me!"' && !v.toast, v);
    await page.evaluate(() => hint("The old ferry crosses to the mushroom bed.", 6000));
    v = await vis(page);
    c.ok("a hint after it keeps the quoted line above", v.say && /ferry/.test(v.text), v);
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
    c.ok("a plain cheer shows as a toast", (await vis(page)).toast);
    await page.waitForTimeout(1500);
    c.ok("and fades by itself", !(await vis(page)).toast);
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
    await h.shot("hint-phone");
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
