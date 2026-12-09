# Punch controls and effects

- **Tap Punch (J or F, or the touch button):** a regular attack. With the glove, the attack starts on release so a charged input doesn't also fire a quick strike.
- **With the Power Punch glove (from Basalt Mines):** hold for half a second and release. The hero coils: pelvis and chest turn away about the body's axis, the fist closes and is cocked behind the shoulder, the mass sinks over a bent rear leg. On release the turn unwinds from the ground up into a straight cross with a closed fist. Charge and release have their own sounds, the glow sits on the fist, short streaks trail behind it and an 8-point burst flashes for 90 ms at contact (smaller on a normal punch) (`FX.punchFlash`). The hit still resolves once at the original contact time (114 ms) and keeps the level's own power-hit rules.
- **With the fire-mushroom shield lit (Furnace Moon):** two quick taps (a second press within 240 ms of the first short release) trigger a crouch and rising 720-degree Fire Uppercut. A lone tap is still a normal punch, after the combo window; hold-release still powers an ordinary Power Punch. The uppercut can meet slightly higher targets, and the display spin/rise does not alter movement collision, jump count, boss vulnerability, or the intended dash finish.
- Dust comes from the actual contact point, not the button, charge, or a miss. The dust uses the existing instanced pool; the old square particles at punch contact were removed, while physical rock/wood fragments still break off objects where relevant. Streaks use at most one additional mesh and can be disabled with `?fx=-punchStreaks`; `?fx=-dust` disables the impact puffs along with other dust.
- `node tools/combat-check.js` rehearses keyboard and touch events, visuals via rig state, actual wall and projectile contact, and the input variants.

## The combo and the fight in slow motion (issue #90)

- **Three taps of Punch:** the cross, then a lead (left) hook, then a rear (right) roundhouse kick, like a kickboxing 2-3-kick. A tap during a strike is remembered and the next blow takes over once the current one has landed (`COMBO` in `index.html`: the cross hands over at 170 ms, the hook at 190 ms). A tap up to 0.22 s after a strike ends still continues the combo; after the kick the next tap starts a fresh cross. A single tap is exactly the old cross.
- The hook and the kick are ordinary hits for the levels: each resolves once at its contact time (hook 120 ms, kick 170 ms) through the level's `punchHit`, with `P.punchPower` false. The power punch (hold and release) and the Fire Uppercut (two quick taps before a strike starts) work as before. The combo is off while the hero wears another look (star 3's avatars).
- **Poses:** `COMBO_HOOK` and `COMBO_KICK` use the cross's channels in `poseCross`, plus the left elbow's pole and palm (`lPoleO/U/F`, `lRoll`), the standing shoe's turn and heel (`leadToe`, `leadHeel`), and the kicking shoe's target and knee (`kF/kU/kO`, `kPoleO/U`, `kIK` in the air). The hook unwinds the cross's turn the other way, the left elbow out at shoulder height; the kick turns the hips over on the pivoting left shoe and swings the right shin out at hip height while the right arm swings down for balance. A blow that takes over starts from the pose it found (`comboCarry`, blended over 60 ms). Streaks and the contact burst follow the left fist and the right shoe.
- **Slow motion** (`js/slowmo.js`, `FX.slowmo`): the levels call `ctx.strike(at, knockout)` when the hero's blow lands on an opponent (the goomba and the koopa on star 1, the beetle on star 2, the young villain on star 4). A blow that does not drop it (the beetle's armour) gives a 0.15 s hit-stop. A knockout freezes for 80 ms, runs at 0.16 of the speed until 1 s, and is back at full speed by 1.35 s of real time. Meanwhile the camera cuts in 0.1 s to a low shot beside the two fighters that turns 0.55 rad around them, two black bands close in, a deep impact sounds (`slowHit`), a white vignette flashes and the music steps back. The camera hands back in 0.45 s without turning the controls. The player keeps control, so the combo carries on inside the slow motion. A story scene (`Drama`) takes over from it. With prefers-reduced-motion the camera stays and the slow part ends by 0.55 s. `?fx=-slowmo` turns it off; the combo stays.
- **Knocked away** (`knockAway` in `js/wind-gardens.js`): a punched goomba or koopa flies 7.5 units along the blow in a 1.6 unit arc, tumbling one and a half turns about its middle, lands in a puff of dust after 0.95 s of game time and shrinks away in 0.3 s. The flight starts fast, so the slow motion sees it leave. A stomp still squashes the goomba as before. Frames: `docs/frames/punch/knockaway-before-after.jpg`.
- **The training post** (star 1, `LAYOUT.dummy`, s 26, l -5, beside the crate): a straw post that takes every blow. The cross and the hook give the short beat; the kick that closes a full chain on it (cross, hook, kick, each within 1.2 s of the last) is a knockout: the slow motion, the side camera, the bands. It leans away from each blow on a damped spring and spins two turns after the closing kick, then stands facing the path again. A hint appears the first time the hero comes near it after the crate. One mesh with vertex colours (`Characters.part`): one draw call, 554 triangles. Frames: `node tools/slowmo-frames.js <label> --post`, `docs/frames/punch/training-post-sheet.jpg`.
- Cost: no new meshes, lights or textures; the bands are two DOM strips. Same draw calls and triangles in the measured frames.
- `node tools/combo-check.js` checks the chain, the timing, the pose at contact, the glove and fire cases, the slow motion, its end and its switches. `node tools/punch-frames.js combo <label> --feet` captures the three blows from four cameras; `node tools/slowmo-frames.js <label>` captures the goomba knockout in the game view.

## Body motion references

The new poses use the low loading and rising silhouette seen in [Bandai Namco’s official Tekken 8 Kazuya Mishima gameplay trailer](https://www.youtube.com/watch?v=fIYy7VCGglc) ([fighter page](https://tekken.com/fighters/kazuya-mishima)). [King's Stagger Kick Spinning Uppercut in a Tekken 5 gameplay capture](https://www.youtube.com/watch?v=lVCKeUUWbkY) is an additional visual comparison for the turning strike. Star Journey's full 720-degree spin and its pose curves are original, not a reproduction of either move; no Tekken animation or assets are included.

The uppercut has its own lower coil, accelerates into extension, completes its two turns early enough to slow, then compresses and settles. The straight and the power punch are described below. Both are animation only: attack impact timing, colliders, movement, game controls and contact dust remain unchanged.

## The cross (issue #85, second pass)

The straight punch and the power punch are one cross, `poseCross` in `index.html`, posed every frame from cubic tracks (`CROSS_POWER`; `CROSS_NORMAL` is derived from it with 55% of the body turn and a 35 ms load). Rotations are applied in the hero's frame with quaternions, not by adding to the imported Euler angles, and every bone the cross touches is reset to its rest pose each frame.

- **Fist:** the glove has finger and thumb bones (`Finger1/2`, `Thumb1/2`). `curlHand` closes the fingers (1.95 and 2.3 rad) and folds the thumb over them (1.0 and 1.3 rad). The glove mesh was not changed. `setFist` keeps the wrist in line with the forearm and rolls the palm down at contact.
- **Charge:** pelvis -0.63 rad and chest -1.27 rad about the body axis (measured on the rig), no pitch back. The mass drops 0.135, the weight sits 72% on the rear leg, both feet stay flat, and the fist rides behind the shoulder.
- **Release, proximal to distal:** the legs and pelvis start first, then the chest and the clavicle, then the elbow. The fist rides the shoulder's turn (the `ride` track) until the arm starts to extend, so its peak speed comes late. Measured peak times at 240 Hz: pelvis 54-58 ms, chest and shoulder 83-92 ms, wrist about 87 ms with a plateau to 104 ms, elbow 100-104 ms, contact 114 ms. This order follows the reverse-punch (gyaku-zuki) and cross studies listed below; the shoulder peaks at 53-84% of the movement there too.
- **Contact:** weight 70% forward, lead knee bent more than the rear, rear heel up with the toe pivoted in, elbow 0.2 rad short of straight, palm down, the left fist closed in front of the chest.
- **Legs:** on the ground the legs are two-bone IK chains to planted shoe targets with `aimFoot`, so the shoes do not slide or float. In the air they fall back to angle tracks.
- **Recovery:** every track returns to its rest value by 380 ms. The fists open on the way back.

The uppercut keeps its old body motion. Only its fists now close.

References for the timing (read as text, not as video): [Konstanz reverse-punch kinematics](https://ojs.ub.uni-konstanz.de/cpa/article/view/3410/3208), [Frontiers 2024, punch kinematic chain](https://www.frontiersin.org/journals/sports-and-active-living/articles/10.3389/fspor.2024.1441470/full), [PMC7739747](https://pmc.ncbi.nlm.nih.gov/articles/PMC7739747), [Piorkowski et al. 2011](https://clok.uclan.ac.uk/3757/1/piorkowski-et-al-2011-punch-kinematics.pdf). No reference video was measured frame by frame: the videos could not be downloaded in this environment.

Checks: `node tools/combat-check.js` measures the pose geometrically (fist closure, palm direction, hip and chest yaw, weight split, toe pivot, the order of peak speeds). `node tools/punch-frames.js [power|normal|uppercut] <label> --gif [--feet]` captures the strike from the real game at 120 frames per second from four cameras at once (profile, 3/4 front, from above behind, fist or feet). Frames in `docs/frames/punch/`.

![before and after](frames/punch/power-before-after.gif)

## The two five-move combos, earned on Wind Gardens

**Ember (X, גחלת on screen)** and **Cyclone (C, ציקלון on screen)** are earned with the ability coins of Wind Gardens (issue #114, `docs/ability-coins.md`): the big coin of the oasis gives Ember, the big coin of the falls gives Cyclone. From then on they work on every star (`GameShared.gifts`). A jump straight to star 2 or later gives both, as the story has passed star 1 by then. The glowing coin that gave them on the Furnace Moon is gone. On touch screens, the buttons stand in a column left of Punch (above the controls they covered the hint card on a landscape phone); each shows once its combo is earned. One press plays the chain. Start from the ground and use Jump or Punch to resume direct control. The combos last through checkpoint respawns and are lost only with a new journey. The eight coins for the shrine and the nine for the dash on the Furnace Moon are counted apart from the ability coins.

| Combo | Movement order |
| --- | --- |
| Ember | Karate-inspired reverse punch, taekwondo-inspired high roundhouse, turning back kick, jumping switch kick, palm strike |
| Cyclone | Tricking (Moshe, 9.12.2026: the capoeira did not work and the ginga was not needed): rising crescent, tornado kick, aerial corkscrew, recovery cross |

Two moves were reworked in issue #114. In the **high roundhouse** the kicking shoe reaches head height at the impact (0.73 over the ground against the head's 0.72; it was 0.65 against 0.83): the hero rises on the ball of the support foot, turned 1.75 rad, and leans back and away from the kick. The **ginga feint** is a capoeira rock of 1.04 s from side to side (right foot back, base, left foot back, a feint to the right into the sweep), where it was one quick shift of 0.52 s.

![The ten moves at impact, before](frames/martial/before-sheet.png)
![The ten moves at impact, after](frames/martial/after-sheet.png)

GIFs of both combos at half speed: `frames/martial/after-ember.gif`, `frames/martial/after-cyclone.gif` (`node tools/martial-frames.js <label>`).

### The logic of the combinations

Moshe asked (9.12.2026) for combos with tactical and kinematic logic. The question: does each combo read as a sequence a fighter would really throw?

What the sources say, and what the game does with it:

- **The kinetic chain.** In the reverse punch the pelvis starts, then the trunk, the shoulder and the fist ([Stull and Barham, ISBS](https://ojs.ub.uni-konstanz.de/cpa/article/view/1937/1805); [MDPI 2025](https://www.mdpi.com/2075-4663/13/7/218)). In the roundhouse kick the thigh peaks before the shank, and the shank is fastest ([Estevan et al. 2015](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC4633266/)). The support leg is the axis of the turn ([PMC5571909](https://pmc.ncbi.nlm.nih.gov/articles/PMC5571909)). So in every blow the pelvis reaches its fastest turn first, the chest after it, the limb last, and the contact comes while the limb is still fast, just before its full extension.
- **Range.** The hip drives toward the target and only the chest leans back as a counterweight, so the blow lands in front of the hero on the opponent's line. (Before, the roundhouse leaned back from the feet and its foot landed at the hero's own position.)
- **Flow.** A move hands over to the next once its limb is back (`martialLink` in `index.html`), and the next blends from the pose it found over 0.1 s, its turns carried the short way round. The body no longer settles in the square stance between blows (0.33 s in Ember and 0.22 s in Cyclone before), and each combo is about 0.65 s shorter.
- **Tactics.** A blow to one level opens another ([Dynamic Striking, high-low](https://dynamicstriking.com/blogs/news/high-low-principles-with-brandon-gibson)); the spinning back kick is a follow-up, and roundhouse then back kick is a standard taekwondo combination ([Evolve](https://evolve-mma.com/blog/how-to-set-up-and-throw-a-spinning-back-kick/), [MIT TKD](https://stuff.mit.edu/afs/athena.mit.edu/activity/t/tkd/kicking-combinations.pdf)); the ginga feints to open the opponent and the rasteira takes his base ([Ginga](https://en.wikipedia.org/wiki/Ginga_(capoeira)), [Rasteira](https://en.wikipedia.org/wiki/Rasteira)).
  - **Ember:** reverse punch to the body (the karate gyaku-zuki chudan) draws the guard down; the high roundhouse goes over it; the turning back kick carries the roundhouse's turn on into the body; the jumping switch kick goes high again; the palm strike finishes. Body, high, body, high, high.
  - **Cyclone**, in the style of tricking: the rising crescent opens high; the tornado kick (a jumping roundhouse after a full turn in the air, built on the keys of the high roundhouse) and the aerial corkscrew each turn in the air and end in a kick; the cross lands at the body. High, high, high, body. The ginga feint and the low sweep were dropped (Moshe, 9.12.2026).

Measured with `node tools/martial-logic.js <label>` (the levels: legs under 0.35 over the ground, body to 0.62, high above; the hero's head bone stands at 0.94):

| Blow | Speed at contact, before → after | Chain in order | Reach ahead of the hero | Level |
|---|---|---|---|---|
| Reverse punch | 100% → 92% | yes → yes | 0.51 → 0.50 | high → body |
| High roundhouse | 33% → 100% | no → yes | 0.02 → 0.30 | high → high (foot 0.88, over the head bone 0.86) |
| Turning back kick | 43% → 100% | yes → yes | 0.09 → 0.42 | body → body |
| Jumping switch kick | 26% → 100% | yes → yes | 0.31 → 0.31 | high → high |
| Rising punch (was the palm strike) | 46% → 80% | yes → yes | 0.62 → 0.57 | high → high |
| Tornado kick (new) | 100% | yes | 0.42 | high |
| Rising crescent | 78% → 100% | no → yes | 0.27 → 0.32 | body → high |
| Aerial corkscrew | 51% → 100% | no → yes | 0.31 → 0.31 | high → high |
| Recovery cross | 51% → 77% | yes → yes | 0.65 → 0.58 | body → body |

`martial-check` asserts the rules for every blow: at least 75% of the limb's peak speed at the contact, the pelvis, the chest and the limb peaking in that order up to the contact, at least 0.3 ahead of the hero and at most 0.25 aside, the level of the plan, and no rest in the square stance between the first and the last blow.

Not checked: whether it reads as a fight to someone who plays it, and the opponents' reaction to each level (they take every blow alike).

**Slow motion when a blow meets an opponent** (Moshe, 9.12.2026: every attack, when it hits): a blow that meets an opponent without dropping him holds the impact for 0.05 s, then the fight runs at a third of its speed to 0.24 s and catches up by 0.40 s (plan `BEAT` in `js/slowmo.js`; it was a hit-stop of 0.15 s). A knockout keeps its longer slow motion with the camera and the bands. It is the same for the ordinary punch, the three-tap combo, Ember and Cyclone, on every star; a combo blow on Bowser now reports itself too (`ctx.strike` in `punchHit`, `js/furnace-moon.js`). A blow into the air or on a crate does not slow anything. `?fx=-slowmo` turns it off. `martial-check` checks the combos into the air and on the training post; `combo-check` the beetle's armour.

### Landing on the opponent, and the whole combination in slow motion

Moshe (9.12.2026): the combos did not work on Bowser Junior, Mario seemed to slap and to miss, and when Mario hits, the whole combination should play in slow motion.

- **Missing.** A combo blow counts where its limb is (within 1.15 of the opponent's centre, `punchHit` with a contact), while an ordinary punch counts anywhere up to 2.6 ahead. Before, only the first move turned to the target and nothing closed the distance, so a combo started a step away from Junior hit nothing. Now every move turns to the target the level aims at (`aim` leaves it in `P.aimAt`, stars 1, 2 and 4) and closes in (`martialAim` in `index.html`): on the ground a step in up to the contact, in a jump a longer or shorter flight, so the limb lands about 0.25 from the target's centre (each move's `reach`, measured with `tools/martial-logic.js`).
- **Slapping.** The fists travel straight (at most 0.25 aside per unit ahead in the last 0.1 s, now asserted); what read as a slap was the open palm by the face. The fifth move of Ember is now a rising punch with the lead fist.
- **Slow motion.** When a blow of a combo meets an opponent, the rest of the combination runs at 0.4 of the speed to its end, every impact holds for a moment (0.06 s, 0.14 for a knockout), the camera stays beside the fighters and follows them, and the bands come in (`SlowMo.combo` and `SlowMo.release` in `js/slowmo.js`). Time catches up over 0.35 s once the combo is over. A combo into the air stays at full speed.
- **Checked** in `martial-check`: both combos hit a blind Bowser Junior from 0.9, 1.6 and 2.4 ahead and from 0.7 and 0.8 to the side; every blow of both combos meets the training post; after the first blow that lands no frame of the combination runs above 0.45 of the speed (the post and Junior, both combos), and time is back to full after. Frames: `node tools/martial-frames.js post --post` (the GIFs at the real pace of the slow motion: `frames/martial/post-ember.gif`, `frames/martial/post-cyclone.gif`).

![Every blow at the training post](frames/martial/post-sheet.png)

The choreography in `js/martial-combos.js` uses the existing hero rig. The stance foot pivots about the ball, joint chains reach authored ankle and wrist targets, and the jumps use the level's gravity and landing collision. Each attack checks the active limb against the target once. The ginga feint is a movement beat. The shield, vulnerable windows, and the final dash still follow the Furnace Moon encounter rules.

Run `node tools/martial-check.js` for the keyboard and touch inputs, both chains on stars 2, 3 and 4, planted stance, and flight, and `node tools/ability-check.js` for earning them. Add `--shots` to martial-check for the contact poses.
