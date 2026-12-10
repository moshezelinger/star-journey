# The friends help the hero think (issue #154)

**What the player should feel:** when stuck at a puzzle, the friend beside him says something that turns his eyes to the right place. Only if he is still stuck does the friend say more. A player who works it out alone hears no hint, and the friend praises him.

## The ladder

`js/companion-hints.js` gives each puzzle a ladder of hints:

1. **A question or a detail to look at**, in the friend's speech bubble and voice (`js/dialogue.js`). No answer yet.
2. **The same idea said more plainly**, still in the bubble.
3. **The full instruction** in the hint box, where it stays until OK, as before.

Rules (values in `TUNE.companion`, `js/tuning.js`, also in the tuning panel):

| Rule | Value |
|---|---|
| The clock runs only while the player is in the puzzle's area and it is not solved | |
| Step 1 after | `nudge` 15 s |
| Step 2 after | `point` 30 s |
| Step 3 after | `tell` 48 s |
| A failed try moves one step on (the friend saw it) | |
| Never two steps closer than | `gap` 5 s, also after a failed try |
| After the last step, each failed try shows the instruction again | |
| Solved before step 1, without a failed try | the friend's praise |

The bubble stays while it matters: until the puzzle is solved (it goes at once), the player leaves the area (it goes once read), or the next step replaces it. `ctx.say(who, text, obj, { keep })` and `ctx.unsay(text, now)` in `index.html` lead to `Dialogue.say` and `Dialogue.release(text, now)`.

A level makes a ladder once, calls `update(dt, ctx, inArea, solved)` every frame, `miss(ctx)` on a failed try and `reset()` with the level. A line may be a function of `ctx` (the controls differ on touch) or of what the player already did (Luigi's lines change once the switch is straight).

## The four puzzles

| Star | Puzzle | Friend | Step 1 | Step 2 | Failed try |
|---|---|---|---|---|---|
| 2 | The junction (`junctionHelp`, `js/basalt-mines.js`) | Luigi at the switch | Asks where the thuds come from and where the track points | Calls the hero to the lever (or, with the switch straight, points at the cracked block) | The cart crashes in the dead end |
| 3 | The first paint pool (`poolHelp`, `js/ink-swamp.js`), at 0.6 of the times: a control he was shown, not a riddle | Yoshi under the rider | Flaps his legs as if hovering | Controls in the hint box | A fall into the paint |
| 3 | The huts (`hutHelp`) | Toad, calling from inside the real hut (the bubble points at its window) | Two of the huts are only painted | Paint does not reflect, his light does | A painted hut's lever |
| 4 | The painted bridges (`bridgeHelp`, `js/furnace-moon.js`) | Luigi on the rim | Asks if Mario knows how he found the real hut on star 3 | The real hut's light was reflected; maybe the lava works the same | A bridge melts under him |

The arrival texts at the huts and the bridges now ask the question and keep the answer for the ladder.

## Checks

`node tools/companion-check.js` (23 checks; `--shots` writes `tools/out/companion-*.png`): nothing before the thinking time, then the right friend's bubble on screen and without the answer, the plainer line, the instruction last; leaving stops the clock and the bubble goes; a failed try moves a step but waits for the gap; solving alone brings praise and no hint.

No 3D objects were added (the bubble is HTML), so draw calls and triangles do not change.

Not checked: whether 15 seconds of thinking time is right for a child of 7 to 8.
