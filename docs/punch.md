# The punch as a fighting-game blow (issue #62)

Moshe asked (2.12.2026) to make the hero's attacks look stronger and more alive, in the spirit of Street Fighter or Tekken. The goal: every punch looks like a fighting-game blow. He winds up for a moment, his whole body throws the fist, and when it lands the world holds still for a heartbeat, a flash and a shock ring burst at the fist, and the camera jolts along the blow. The power punch does all of it bigger.

What the punch does in the game did not change: its reach, the moment the hit is checked (0.3 of `PUNCH_TIME`, 0.38 s), the lunge, and what each star does with a hit.

## The pose (`index.html`, `poseHeroPunch`)

`punchCurve(k)` gives the beats over the punch: a wind-up (k 0 to 0.1), a fast strike that reaches full reach at 0.27, just before the hit is checked, a hold to 0.5, and the way back. The pose blends from whatever the walk or the air pose left on each bone, fully between k = 0.06 and 0.7, so it never jumps.

The key poses in `PUNCH_POSE` were solved on the rig, not guessed: a small search turned the shoulder, upper arm and elbow until the hand reached a target point in the hero's own frame. Measured (forward, to his left, up, in units; the hero's head is at 0.94):

| Moment | Right fist | Left fist | Chest turn |
|---|---|---|---|
| Rest | 0.04, -0.29, 0.58 | 0.04, 0.29, 0.58 | 0 |
| Wind-up | -0.18, -0.26, 0.73 (back by the shoulder) | 0.17, 0.03, 0.81 (guard) | -0.30 (coiled away) |
| Full reach | 0.47, -0.03, 0.72 (straight out, middle line) | 0.15, 0.10, 0.70 (guard) | 0.50 (power: 0.70) |

The lead leg steps forward and bends, the back leg pushes, the body leans in and drops a little, and the head turns back against the chest so the eyes stay on the target. In the air the legs take only a third of that.

## The impact (`js/effects.js`, `GameFx.impact`, switch `impact`)

One instanced mesh, a pool of 16 flat shapes that face the camera and draw over everything for the moment they live (fighting-game sparks always read):

| Shape | When | Life |
|---|---|---|
| Arc ahead of the fist | every swing, also at the air. It shows from the side and fades when the blow runs into the screen | 0.15 s |
| Spiky flash, white in the middle | the punch lands (the star's `punchHit` returns more than 0) | 0.17 s (power 0.24) |
| Shock ring | the punch lands | 0.3 s (power 0.42) |
| Speed lines | a power punch lets go, and again when it lands | 0.32 to 0.36 s |

Regular blows are yellow, power blows orange. The shapes run on their own clock in real time (`GameFx.update(gameDt, dt)`), so they play through the hit-stop.

## The hit-stop and the camera (`index.html`, `landBlow`, switch `hitstop`)

When a punch lands, `hitStop` holds the game at 3% speed for 0.07 s (power 0.13 s) of wall clock. It is applied in `animate` only, like the slow motion of the story scenes, so `__dbg.step` and the level checks run as before. The camera keeps the wall clock: its aim is pushed along the blow (`camKick`, 0.16, power 0.34, settling in about a fifth of a second) and shakes a little.

Not a blow: on star 4, Punch at the cliff edge is the hand the hero reaches out to the young villain. Its `punchHit` returns 0, so it gets the arc but no flash and no hit-stop. On star 3, while riding the dinosaur, the Punch button is the tongue: no punch effects at all.

## Frames and checks

`node tools/punch-frames.js [label]` draws the pose at six moments from the side, the front and behind, the power punch from the side, and the impact on the crate of star 1 from the follow camera.

![The pose](frames/punch-after.jpg)
![The impact: a punch, its ring, a power punch, its ring, a swing at the air from the side](frames/punch-impact.jpg)

`node tools/punch-check.js` (13 checks): the fist's position at the wind-up and at full reach, the chest turn and the guard, the power punch turning harder, the arm back at the end; the arc only on a swing at the air; a flash, a ring, the hit-stop and the camera kick on the crate; one object; in the real loop, the game held at under 5% for about 0.13 s after a power punch and back to full speed after it, with the sparks on the wall clock; and the switches turning it all off.

Cost (`node tools/effects-perf.js`): one draw call while sparks live (star 1, the crate: 269 to 270 calls), no change in triangles.

Not checked: a real phone or computer, the feel at full frame rate, a child playing.
