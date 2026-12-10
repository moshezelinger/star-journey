"use strict";

/* ============================================================
   The friends help the hero think (issue #154).
   A puzzle gets a ladder of hints, said by the friend who is there:
     1. a question or a detail to look at, in his speech bubble and voice (no answer yet);
     2. the same idea said more plainly, still in his bubble;
     3. the full instruction, in the hint box, where it stays until OK.
   The balance: the ladder's clock runs only while the player stands in the puzzle's area and it is
   not solved, so a player who works on it gets time to think first (TUNE.companion.nudge seconds).
   A failed try also moves one step on, because the friend saw it, but never sooner than
   TUNE.companion.gap seconds after the last step, so there is always time to try again alone.
   A player who solves it before the first step hears the friend's praise instead.
   The bubble stays while it matters: until the puzzle is solved, the player leaves, or the next step.

   const lad = CompanionHints.ladder("junction", {
     steps: [ { who: "brother", obj: () => luigi.g, text: "..." },      // 1
              { who: "brother", obj: () => luigi.g, text: "..." },      // 2
              { hint: "..." } ],                                        // 3
     praise: { who: "brother", obj: () => luigi.g, text: "..." }
   });
   each frame: lad.update(dt, ctx, inArea, solved);   after a failed try: lad.miss(ctx);   on reset: lad.reset();
   ctx.say(who, text, obj, { keep }) and ctx.unsay(text) come from index.html (js/dialogue.js).
   ============================================================ */
const CompanionHints = (() => {
  const all = {};
  const val = (v, ctx) => typeof v === "function" ? v(ctx) : v;      // a line may depend on what the player already did
  const T = () => (typeof TUNE !== "undefined" && TUNE.companion) || { nudge: 15, point: 30, tell: 48, gap: 5 };

  function ladder(id, def) {
    const L = { clock: 0, step: 0, misses: 0, since: Infinity, solved: false, saying: null, said: [], praised: false, inArea: false };
    const due = k => [T().nudge, T().point, T().tell][Math.min(k, 2)] * (def.pace || 1);

    function give(ctx) {
      const st = def.steps[L.step];
      L.step++; L.since = 0;
      const text = val(st.hint || st.text, ctx);
      L.said.push({ at: L.clock, step: L.step, who: st.who || "hint", text });
      if (st.hint) { quiet(ctx); ctx.hint(text, 9000); return; }
      if (ctx.say) { ctx.say(st.who, text, st.obj ? st.obj() : null, { keep: true }); L.saying = text; }
      else ctx.hint(text, 7000);
    }
    // the bubble goes: slowly when the player walks off (he may still be reading), at once when solved
    function quiet(ctx, now) {
      if (L.saying && ctx.unsay) ctx.unsay(L.saying, now);
      L.saying = null;
    }
    const api = {
      update(dt, ctx, inArea, solved) {
        if (L.solved) return;
        if (solved) {
          L.solved = true; quiet(ctx, true);
          const p = def.praise;
          if (p && L.step === 0 && L.misses === 0 && ctx.say) { L.praised = true; ctx.say(p.who, val(p.text, ctx), p.obj ? p.obj() : null); }
          return;
        }
        L.inArea = !!inArea;
        if (!inArea) { quiet(ctx); return; }          // the clock waits while the player is elsewhere
        L.clock += dt; L.since += dt;
        if (L.step >= def.steps.length || L.since < T().gap) return;
        if (L.clock >= due(L.step) || L.misses > L.step) give(ctx);
      },
      // a failed try (a wrong hut, a fall, the cart in the wrong tunnel): counts toward the next step
      miss(ctx) {
        if (L.solved) return;
        L.misses++;
        const last = def.steps[def.steps.length - 1];
        if (L.step >= def.steps.length && last.hint) { ctx.hint(val(last.hint, ctx), 9000); return; }  // all said: show the answer again
        if (L.since >= T().gap) give(ctx);
      },
      reset() { Object.assign(L, { clock: 0, step: 0, misses: 0, since: Infinity, solved: false, saying: null, said: [], praised: false, inArea: false }); },
      get state() { return { id, clock: L.clock, step: L.step, misses: L.misses, solved: L.solved, praised: L.praised, inArea: L.inArea, saying: L.saying, said: L.said.slice() }; }
    };
    all[id] = api;
    return api;
  }

  return {
    ladder,
    debug: { state: id => all[id] && all[id].state, get ids() { return Object.keys(all); } }
  };
})();
