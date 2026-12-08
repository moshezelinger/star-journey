# Visual effects (issue #34, second round)

Moshe asked (1.12.2026) to implement the graphic suggestions of issue #34 and to show a frame of each. The goal: the world answers the hero and the power around him. Dust from his steps, rings in the mud, sparks over the lava, Bowser lit by his own fire, pieces that fly when something breaks, wind you can see, fireflies at night, a ribbon behind the dash.

Environment effects live in `js/effects.js` (`GameFx`). All dust shares the soft cloud renderer in `js/dust.js`. The fire glow updates the boss material in `js/furnace-moon.js`.

## How each effect is built

Every effect is one mesh with a fixed pool, so it costs one draw call at most and allocates nothing while playing. Where there are many pieces, the motion is computed in the shader from a birth time (`docs/performance-rules.md`). Each has an `FX` switch: `index.html?fx=-dust,-embers` and so on.

| Effect | Where | How | Switch |
|---|---|---|---|
| Dust | every star | Landings, footsteps, sharp stops and the second jump share a pool of 128 instances. The double jump kicks nine white puffs downward for under 0.65 seconds. Sunlight, ambient light and fog shade the puffs | `dust` |
| Sky clouds | Wind Gardens | 26 soft, broad cloud silhouettes in one instanced billboard mesh; lit tops, shaded undersides, distance fog and a night tint. Placement and menu visibility are unchanged. | `clouds` |
| Ripples | star 3, on mud | 32 rings, an instanced mesh; one ring per step, three on a landing, wider the harder the landing | `ripples` |
| Embers | star 4 | about 230 sparks over the lava lake, the channel and the chasm, rising and swaying, from yellow to deep red. Shader only, no work per frame. Inside the star's detail group, so they are drawn only near the star | `embers` |
| Fire glow | star 4 | while Bowser breathes in and blows fire (and a little while he spits the fire rain) his materials glow orange and flicker. Emissive only, no light added. His materials are cloned once, so the scenery that shares the kit materials does not glow | none (no cost) |
| Debris | stars 1 to 4 | 64 chunks, an instanced mesh, with gravity toward the star, bounce on the level's own ground and solids, spin, and a shrink at the end. Thrown by the crate (star 1), cracked rock and shattered stones (star 2, gold chunks from the vein), the bridge (star 3), the cages (star 4, a few when he cracks one, many when it bursts) | `debris` |
| Wind streaks | star 1, the windy stretch | 40 thin lines facing the camera, flying with the wind, as many as the wind is strong. None where the wind does not blow | `streaks` |
| Fireflies | star 3 at night | 220 little lights along the trail, wandering and blinking, fading in as night falls | `fireflies` |
| Dash ribbon | star 4 | a ribbon of the last 20 positions of the hero's chest, orange to pale yellow, while he dashes and a moment after | `trail` |
| Fire breath | star 4 | Bowser's breath is a stream of up to 192 flame pieces in one instanced mesh (issue #94). Each piece faces the camera, has ragged edges that lick upward (noise in the shader), runs from his mouth along a 9-point spine the level gives each frame at 26 units/s, grows, breaks up, cools from white-yellow to orange and red, and turns to rising smoke at its end. The spine follows his current aim, so the fire shows exactly where it hurts. One draw call instead of ten balls. The fireballs of his fire rain burn the same way: up to 384 pieces in a second mesh, each staying where the ball dropped it and rising, so every ball leaves a trail of fire and then dark smoke. While he breathes in, small tongues of fire and smoke curl up from his mouth (the same pieces, smaller). One piece in eight of the stream is a spark thrown out in an arc, and a strip of light (16 triangles) glows on the ground under the stream as far as the fire has reached | `flame` (off: the old balls) |
| Punch burst | every star, at punch contact | one 8-point star, billboarded, 90 ms at the knuckles at the contact time; smaller on the normal punch, with a snap sound on the power punch and the uppercut. One draw call only while visible | `punchFlash` |

The heat veil over the lava was tried and dropped: from the bridge it looked like a flat stripe across the lava, not like heat. It stays an open box in the issue.

## Frames

`node tools/effects-frames.js [name ...]` draws one frame per effect into `docs/frames/effects/` (story scenes off, hints hidden).

![Dust while running](frames/effects/dust.jpg)
![A sharp stop](frames/effects/stop.jpg)
![Ripples in the mud](frames/effects/ripples.jpg)
![Embers over the lava at night](frames/effects/embers.jpg)
![Bowser lit by his own fire](frames/effects/glow.jpg)
![The crate's debris](frames/effects/debris.jpg)
![Wind streaks](frames/effects/streaks.jpg)
![Fireflies](frames/effects/fireflies.jpg)
![The dash ribbon](frames/effects/trail.jpg)
![Bowser's fire breath, before (left) and after (right), and his inhale: `node tools/flame-frames.js`](frames/bowser-fire-before-after.jpg)
![The fire rain, before and after: `node tools/fireball-frames.js`](frames/bowser-fireballs-before-after.jpg)

## Cost (headless SwiftShader, `node tools/effects-perf.js`)

| Moment | main | with the effects |
|---|---|---|
| Star 1, running | 284 calls, 321.2k triangles | 284, 321.2k |
| Star 1, in the wind | 159, 307.2k | 167, 307.5k |
| Star 1, the crate breaks | 265, 320.8k | 267, 322.2k |
| Star 3 at night | 147, 312.9k | 149, 315.2k |
| Star 4, on the bridge | 122, 197.9k | 123, 197.9k |
| Star 4, Bowser's fire | 72, 133.5k | 73, 133.5k |

The budget is 350 calls and 350 thousand triangles.

## Tests

`node tools/fx-check.js` (14 checks): dust while running and none standing, the bigger puff of a stop, the footprints' colours, streaks only in the windy stretch, debris that stays above the ground and goes away, three rings on a landing in the mud and one per step, fireflies only at night, nothing of star 3 or 4 on star 1, the embers, the dash ribbon, Bowser's glow on and off, one object and one material per effect, and an FX switch that turns an effect off.

`node tools/cloud-jump-check.js --shots` checks the cloud batch and both FX switches, uses Space to double-jump, checks the tint and fade of its dust, and captures both effects. Set `SJ_BASELINE=/path/to/original-checkout` (with the same tool dependencies) for matching before frames and renderer counts.

## Two bugs found on the way

- **The footprints were black.** three r128 sizes an instanced mesh's colour buffer from its count the first time `setColorAt` runs; `js/footprints.js` set the count to 0 first, so the buffer was empty and every print was drawn black. Fixed: the buffer is made by hand (`js/footprints.js`), so the prints now take the ground's colour.
- **The night is never shared.** `js/day-cycle.js` writes its state to `window.GameShared`, but `GameShared` is a `const` (`js/shared.js`), which is not a property of `window`, so `GameShared.sky` is never set. Everything that reads it thinks it is always day: the hero's faint night glow (`index.html`), the lantern signal of star 1 (`js/wind-gardens.js`), the night glow in the mine (`js/basalt-mines.js`) and in the swamp (`js/ink-swamp.js`). Not fixed here, because fixing it changes those night visuals; the effects read `DayCycle.state` directly.

Not checked: a real phone or computer, frame rate, a child playing.
