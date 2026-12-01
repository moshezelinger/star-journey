# Drama: the big moments (issue #33)

When something big happens, the game stops for a second or two: the camera turns to what happened, a short tune plays, the characters in the picture turn to look, and control comes back with the camera facing where to go next. Module: `js/drama.js`. Switch: `?fx=-drama` plays the old single sounds instead and changes nothing else.

![The middle of each scene](frames/drama-scenes.jpg)

## Three parts

1. **Jingles** (`SCORES`, `VOICES`): short tunes synthesized with WebAudio, no files. Every tune is original, written for this game; none copies a tune from another game. The signature is the game's own lantern signal: one long note, then two short ones. Instruments: lead, flute, bell, pluck (marimba), brass, pad, bass, dark (the spell), timpani, log-drum knock, cymbal, drum roll, swoosh, fall. A soft echo; everything goes into `Audio.master`, so the Sound switch mutes it. A tune played on a star is in that star's key (`ROOT`). While a tune plays the Suno song dips (`Music.duck`) and so does the arpeggio (`Audio.setDuck`).
2. **The director** (`SCENES`): a scene is a few camera shots in a row with timed cues. While it runs the hero does not move (`locked`), cannot be hurt (`shield`, and for half a second after), and turns to face what the scene shows; every character with a head turns to it too, from up to 40 units (`Characters.look(p, 5)`). The level keeps running. A scene that arrives while another plays waits its turn, unless it is marked `now` (the painted hero's landing, Bowser's leap). When it ends, the follow camera turns to face what it showed (`handoff`), except the landing and the fall, which keep the direction.
3. **The screen layer**: black bars, a coloured flash, coloured edges and the big star title. Plain HTML over the canvas, so no draw calls.

**Skipping** (#44): from half a second into a scene, a new press of jump or punch, a tap or a click ends it (`Drama.wantSkip`); a small "Tap to skip" label shows from then on. Only the running scene ends: one waiting in the queue (the gate after a rescue) still plays, and whatever must happen at its end still happens (back at the flag after a fall). The fall scene plays in full the first time on each star and in a short version (1.3 s, `lose_short`) after that.

**Slow motion** (#45): a scene can carry `slow: [t0, t1, scale]`. The game's own time (physics, the level, the characters, the particles) runs at `dt * Drama.timeScale()`, while the scene's clock, the camera and the music keep the real `dt`, so the scene does not get longer and the camera keeps moving. It eases in over 0.08 s and out over 0.25 s. Used at the dash that beats Bowser (0.25 for 0.7 s), the third mushroom (0.35 for 0.5 s), the last hit on the young villain (0.3 for 0.4 s) and the fall (0.4 for 0.6 s). `__dbg.step` and the level checks are never slowed.

Shot builders (`Drama.shots`): `over` (over the hero's shoulder at the subject), `close` (near the subject, pushing in; `away` starts from the side away from an obstacle), `orbit`, `crane` (from high above down to the follow camera), `above` (straight over the hero), `fixed` (a framing the level chose itself). The first shot starts from wherever the camera is, so there is no jump; `updateCameraFollow` gives a scene's shot priority over the level's own `cameraShot`, and the existing pull-in keeps it out of the ground and the walls.

## The moments

| Where | Moment | Scene | Tune |
|---|---|---|---|
| Every flight | Lift-off | flash | `launch` |
| Every flight | The last seconds in the air | | the next star's `arrive_*` (on star 2 it ends before the landing, so the song's three knocks come in clear: Moshe's decision, #24) |
| Every landing | Star title, the camera comes down from above (star 4 keeps its own crater shot) | `arrive` | as above |
| Stars 1 to 3 | A gate opens: the ring pops, the beam rises, sparks; the camera ends facing it | `gate` | `gate` |
| All stars | The hearts run out: red edges, the camera rises over the hero, then back to the flag | `lose` | `lose` |
| Star 1 | The ladder blade stops | `solve` (looks at the blade) | `solve` |
| Star 1 | The brother on the balcony | (the level's shot) | `reunion` |
| Star 2 | The cart reaches the big ape: the roof, his arms up, the rubble | `apeRescue` (the level's framings) | `solve`, then `reunion_ape` |
| Star 2 | The young villain at the pad | `villain` (the level's shot) | `villain` |
| Flight 2 to 3 | He appears, his paint hits | `villain`, `spell` (purple flash) | `villain`, `spell` |
| Star 3 | The painted hero at the landing | `evilHero` | `spell` |
| Star 3 | He smashes the bridge | sting | `sting` |
| Star 3 | The real hut | `solve` (looks at the door) | `solve` |
| Star 3 | The fight starts, each mushroom, he is himself again | `bossIntro`, `cure`, `heroCured` | `spell`, `cure`, `reunion` |
| Star 4 | The young villain's fight starts, each hit, he flees calling his father (the camera follows his cry to the citadel) | `bossIntro`, `hit`, `jrFlee` | `villain`, `hit`, `bossDown` |
| Star 4 | Bowser leaps out of the citadel, lands, roars, the cages | `bossArrive` | `boss` |
| Star 4 | A friend out of a cage | `friendFree` | `friend` (a step higher each time) |
| Star 4 | The ring of fire | `bossRage` | `rage` |
| Star 4 | Bowser beaten | `bossDown` | `bossDown` |
| Star 4 | The young villain hangs from the edge | `jrHang` | `tension` |
| Star 4 | The hero reaches out; the end | (the level's shots) | `reunion`, `finale` |
| Wrong blade, wrong tunnel, fake hut | | | `fail` |
| Glove, Yoshi, deflect, dash, fire mushroom | | | `power` |

## Hooks

- `index.html`: `Drama.cue` at the launch, in the air, at the landing (`arrive()`), when a gate becomes visible (`updatePlaying`), at the fall (`hurtWind`) and at the finale; `Drama.update` in the loop and in `__dbg.step`; `Drama.shot` first in `updateCameraFollow`; `Drama.locked`/`lookTarget` in the input; `Drama.duck` in `syncMusic`.
- The levels call `ctx.drama(name, data)` (the shared environment), where they used to call `Audio.victory()` or `Audio.gate()`.

## Tests

- `node tools/drama-check.js` plays every scene in full (71 checks): it runs, its tune plays, the hero is held and safe, the camera looks at the subject in the middle of the scene, control comes back, the gate's hand-back faces the gate, the fall returns to the flag with three hearts, the flight plays its five moments, the songs dip, the gate scene stays inside the budget, and `?fx=-drama` has no scenes. `--shots` writes `tools/out/drama-*.png`.
- The level checks cut every scene short (`Drama.fast`, set by `tools/harness.js`), because they test the levels' logic by teleporting the hero and pressing keys at once. Their tune and their effect on the game still happen.

## Performance

Triangles at the three `perf-check` spots are unchanged (319, 303, 304 thousand). The busiest scene (the gate) draws 13 calls and 94 thousand triangles. The jingles create a few dozen short WebAudio nodes per tune.

Not checked: a real phone, how the tunes sound through phone speakers, a child watching.
