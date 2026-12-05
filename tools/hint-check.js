"use strict";
// Run with node tools/hint-check.js. Add --shots for frames in tools/out.
const H = require("./harness");

(async () => {
  const shots = process.argv.includes("--shots");
  const c = H.checker("level briefings and dialogue (desktop & emulated touch)");
  const desktop = await H.open();
  try {
    const { page } = desktop;
    const levels = await page.evaluate(() => {
      const d = window.__dbg;
      const cards = [0, 1, 2, 3].map((i) => {
        goToStar(i);
        return { text: ui.hintText.textContent, brief: ui.hint.matches(".show.brief"), locked: Drama.locked };
      });
      goToStar(0);
      const before = d.P.pos.clone();
      d.keys.KeyW = true; d.step(24); d.keys.KeyW = false;
      const canMove = d.P.pos.distanceTo(before) > 1 && ui.hint.matches(".show.brief");
      d.step(420);
      return { cards, canMove, expires: !ui.hint.matches(".show") };
    });
    const objectives = ["lantern", "thuds", "footprints", "shrine"];
    c.ok("each star starts with its own readable, non-blocking objective", levels.cards.every((card, i) =>
      card.brief && !card.locked && card.text.includes(objectives[i])), levels.cards);
    c.ok("movement works while the briefing is shown, then it expires", levels.canMove && levels.expires, levels);
    const hints = await page.evaluate(() => {
      const d = window.__dbg;
      hint("Move to the lever.", 1000);
      const shown = ui.hint.matches(".show") && getComputedStyle(ui.hint).pointerEvents === "none" && !Drama.locked;
      d.step(62);
      toast('Bowser Jr.: "Catch me if you can!"', 120);
      return { shown, hidden: !ui.hint.matches(".show"), quote: ui.toast.matches(".show") && !Drama.locked };
    });
    c.ok("gameplay tips expire and quoted taunts are ordinary toasts", hints.shown && hints.hidden && hints.quote, hints);
    await page.waitForFunction(() => !ui.toast.matches(".show"));
    await page.evaluate(() => {
      const d = window.__dbg;
      d.goTo(3);
      const f = d.FurnaceMoon.debug;
      f.giveDeflect(); f.skipToJrFight(); d.place(61, 0, f.terrainH(61, 0) + .2);
      d.step(45);
    });
    c.ok("Bowser Jr.'s tactic is visible before a single projectile is launched", await page.evaluate(() =>
      Drama.id === "pillar" && Drama.pauseWorld && window.__dbg.FurnaceMoon.debug.balls.length === 0 &&
      document.getElementById("storyCueTitle").textContent.includes("paint ball") &&
      document.getElementById("storyCueDetail").textContent.includes("dazed")));
    if (shots) await desktop.shot("subtitles-boss-desktop");
    await page.keyboard.press("Enter");
    c.ok("Enter starts the fight and clears its preparation text", await page.evaluate(() => !Drama.locked && !ui.hint.matches(".show")));
    c.ok("no desktop page errors", desktop.errors.length === 0, desktop.errors);
  } finally { await desktop.close(); }

  const phone = await H.open({ viewport: { width: 740, height: 360 }, context: { hasTouch: true, isMobile: true } });
  try {
    const { page } = phone;
    const fits = await page.evaluate(() => {
      const caption = ui.hint.getBoundingClientRect(), punch = ui.punchBtn.getBoundingClientRect();
      return caption.left >= 0 && caption.right <= innerWidth && caption.bottom < punch.top &&
        getComputedStyle(ui.hint).pointerEvents === "none";
    });
    c.ok("the level briefing fits above touch controls", fits);
    if (shots) await phone.shot("subtitles-level-phone");
    const dialogue = await page.evaluate(() => {
      const d = window.__dbg, sw = d.InkSwamp.debug;
      goToStar(2); sw.skipIntro(); sw.mount();
      const s = sw.layout.hutS + 5.5, l = 8;
      d.place(s, l, sw.terrainH(s, l) + .3);
      sw.state.toadFree = true;
      for (let i = 0; i < 150 && Drama.id !== "toad-ferry"; i++) d.step(1, 1 / 30);
      const opened = Drama.id === "toad-ferry";
      const before = sw.state.t, pos = d.P.pos.clone();
      d.step(150, 1 / 30);
      return { id: Drama.id, held: opened && sw.state.t === before && d.P.pos.equals(pos),
        text: document.getElementById("storyCueTitle").textContent };
    });
    c.ok("Toad's dialogue waits indefinitely, with the hero and world paused", dialogue.id === "toad-ferry" && dialogue.held &&
      dialogue.text.includes("10 coins"), dialogue);
    if (shots) await phone.shot("subtitles-dialogue-phone");
    const button = await page.locator("#storyCueSkip").boundingBox();
    if (button) await page.touchscreen.tap(button.x + button.width / 2, button.y + button.height / 2);
    c.ok("one tap on Continue returns to play", button && await page.evaluate(() => !Drama.locked));
    c.ok("no emulated phone page errors", phone.errors.length === 0, phone.errors);
  } finally { await phone.close(); }
  process.exitCode = c.report() ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
