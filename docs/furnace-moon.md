# Furnace Moon: star 4 (issue #21)

Furnace Moon replaces the old "Bowser's Star Garden" as the fourth and last star, and the old boss fight in `index.html` is gone: this star runs the villain itself. Story: `game-design/four-planets.md`. Module: `js/furnace-moon.js`, plugged in through the `LEVELS` table like stars 1 to 3. The planet is the smallest of the four (radius 100). The whole route sits inside one crater, so from the landing rim the lava lake, the volcanoes and the citadel are all in view.

## Route (arc length `s` from the landing)

| s | What | Teaches |
|---|---|---|
| 0 | Landing on the crater rim with the four friends. An opening shot shows the whole crater | Where everything is |
| 4..17 | Down the rim. The young villain stands on a ledge to the left and rolls paint balls across the path | Watch, then cross |
| 18..42 | The lava lake and three basalt bridges he painted. Only the real one (left, `l -9`) is reflected in the lava as a dark band; a fake melts under the hero and grows back after 5 s | Look at the reflection |
| 44..56 | The far shore: 8 coins, and the shrine that sells the deflect punch for 8 | Coins buy abilities |
| 58..80 | Fight 1. He stands on a pillar, swings his brush (the warning) and rolls a ball down the slope. A punch just before it arrives sends it back; the paint covers his eyes, he stumbles down, and a punch hits him. Three hits | Wait for the swing, then deflect |
| 81 | A paint wall, gone once he flees to his father | |
| 86..124 | Fight 2. The villain lands, breaks the rim and locks the four friends in basalt cages around the arena. See below | |
| 130 | The crater edge. His father falls into the lava of the chasm (the 720 kick), comes up small and his own hanging cage takes him (issue #149, below). Then the young villain hangs on the edge; the hero reaches out (Punch next to him). They talk with the caged father, he gets his brush back and paints a rainbow road home. Victory screen | |

Checkpoints: `landing` 0, `shore` 44, `arena` 59, `crater` 86. Falling into lava returns to the last one, without losing a heart. Hearts at zero also return there, and everything already done in the fight stays done.

## Fight 2

- **The capture** (issue #64): once he lands, a scene (`boss-capture`, about 7.6 s) shows him trap the friends one by one. He roars for 1.2 s, then for each friend in turn (1.6 s each: the brother, the big ape, the mushroom friend, the dinosaur) he rears up and stomps, the ground under the friend bursts, the friend flies in an arc 6 units high to the place of a cage, and the cage grows out of the ground around them. One wide shot sees the friends and the four cage places. A skip locks every cage at once. The fight starts with his usual roar when the last cage closes. Timing: `CAPTURE_*` in `js/furnace-moon.js`. No new meshes: the cages grow by scaling their height.
- **His attacks, in turn:** a charge (he paws the ground for 1 s, locks onto where the hero stands, then runs straight), fire breath (his mouth glows for 1 s, then a sweep of fire along the ground; jump over it or stay away), and a ground slam (he crouches, jumps, and a shockwave runs out along the ground; jump over it).
- **Weight in his attacks** (issue #63). His model has no animation clips, so `bowser.inner` (lean, bounce, squash) carries it, and the timings, the reach and the moments of the hits stay as they were:
  - *Charge:* while he paws the ground he rears back and scrapes up ash; just before the run he drops his head. He reaches top speed over 0.45 s (`CHARGE_ACCEL`), bounces and rolls with each stride and leans more the faster he goes, and brakes over the last 2.2 units (`CHARGE_BRAKE`) with ash sprayed forward. The run keeps its length. Crashing into a cage throws him back 1.5 units with his head snapped back.
  - *Fire breath:* while he breathes in his chest swells and he rears back. The fire leaves his mouth at 26 units/s (`FLAME_SPEED`) up to 9.6 (`FLAME_REACH`), from the mouth down to the ground, wider and thinner toward the tip, and fades in the last 0.3 s. It hurts only as far as it has reached. It looks like a stream of fire and smoke, not balls (`GameFx.flame` in `js/effects.js`, issue #94; `?fx=-flame` brings back the old balls); `node tools/flame-frames.js` shoots it from behind the hero and from the side. The fireballs of the fire rain burn too and leave a trail of fire and smoke (`GameFx.fireball`, `node tools/fireball-frames.js`). While he breathes in, tongues of fire and smoke curl from his mouth; the stream throws sparks and lights the ground under it. A video of it all: `node tools/fire-video.js` (`docs/video/bowser-fire.mp4`).
  - *Slam:* a deep crouch with a forward lean; the jump climbs 4 units in 0.4 s, slowing like a thrown body, and drives down in 0.2 s (`slamHeight`); stretched in the air, flattened on landing, then a few wobbles back up. The landing throws a ring of ash (`Dust.land`) and chips of rock (`GameFx.debris`).
  - The ash is the shared `Dust` pool and the chips the shared debris: no new mesh. `node tools/bowser-check.js` (14 checks; `--shots` writes `tools/out/bowser-*.png`).
- **Opening a cage:** stand in front of a cage and jump aside when he charges. He runs into it and cracks it himself (orange glow). A power punch next to a cracked cage opens it. A normal punch does nothing. After each friend he gets faster (`rage` 1 to 4), but the friend now helps.
- **What each friend does (any order):**
  - The brother walks to the bank of the lava channel and lights the shaded crater with his lantern. The three mushrooms there become visible.
  - The mushroom friend marks the orange mushroom that guards from fire (once the crater is lit).
  - The dinosaur pulls the marked mushroom over the lava with his tongue (once it is marked) and leaves it on the near bank. It grows back 4 s after being eaten.
  - The big ape lifts three stone slabs. 9 coins under them unlock the **dash**.
- **The last round** (all four free): a ring of fire surrounds him. It hurts without the fire mushroom (20 s of protection). He only slams now, and pants for 2.4 s after each slam (dizzy stars). Only a dash into him during that pause beats him; walking into him does not. A dash counts until the hero lands, so one that ran out of speed just before reaching him still hits.
- **The 720 kick** (the final blow): the dash that beats him starts a scene (`boss-falls`, 7 s, timing in `KICK` in `js/furnace-moon.js`, real seconds). It follows how the kick is taught (sources: a [540 kick guide](https://guides.brit.co/guides/do-a-540-kick), the [540 kick article](https://en.wikipedia.org/wiki/540_kick), a [720 kick note](https://taekwondopreschool.com/whirlkick720.html)): a coil on the ground, a plant on the ball of the foot with part of the turn still on the ground, a launch with the arms and the lead knee thrown up, a tight tuck in the air, the leg opening at the very end, a landing on the kicking leg.
  - 0 to 0.25: he settles 3.2 units in front of Bowser.
  - 0.25 to 1.15, the coil: knees bent, weight back, hips, chest and both arms wound to the right, the body turned back 0.4 rad.
  - 1.15 to 1.45, the plant: the deepest crouch, on the ball of the feet, a turn of 1.35 rad on the ground.
  - 1.45 to 1.72, the launch: the arms thrown up, the legs push off, the toes point, the lead knee drives up; up to 2.6 above the ground.
  - 1.72 to 3.45: both legs tucked tight and the arms pulled in to the chest, turning in slow motion (to 82% of the 720). The dash ribbon follows the kicking shoe. A whoosh every half turn.
  - 3.45 to 3.6: the knee comes up and out to the side (the chamber), the last turn snaps round, starting at the speed of the slow turns and accelerating, and the leg straightens into his head, the arms wide.
  - 3.6: the impact holds for 0.14 s: a white flash, a shake, sparks and chips, his roar.
  - Then the hero drops and lands on the kicking leg first, and Bowser flies over the arena in an arc 8.5 high, turning over backwards about his middle, into the lava of the chasm (`s` 134.6), splashes and burns as he sinks (below). Then the young villain hangs on the edge as before.
  - The world runs at 0.14 of its speed from the dash until the snap, and at 0.35 from the end of the impact until he has splashed into the lava (`kickWorldScale`, the `slow` of the scene; `Drama.timeScale` takes a function of the scene's time): the coil, the plant, the turns and his fall are all in slow motion. His flight lasts 2.5 s (`KICK.fly`, was 1.55).
  - The shots (`kickFrame`): low beside the line of the kick, looking up, turning slowly round; close on the coil, wider as he leaves the ground, closing in on the kick, with a jolt at the hit; then low beside his flight; then down in the chasm just above the lava, looking along it. Each shot is a hard cut (`cut: true`, an option of a scene's frame in `index.html`).
  - The hero: the level moves him through `P.cine` (`cineHero` in `index.html`); his body follows the pose clock of `CINE` (`poseCine`: foot targets for both legs by two-bone IK, the knees by poles, the shoes flat or pointed, the arms by direction and reach, the spine and the head that keeps its eyes on Bowser). `node tools/kick720-pose.js` draws each key from the side and the front (`docs/frames/kick720-poses.jpg`).
  - No new meshes: the ribbon is the dash's, the impact is `Particles` and `GameFx.debris`. Draw calls 27 to 34, triangles 118 to 158 thousand (`node tools/kick720-frames.js --sheet`, `docs/frames/kick720-sheet.jpg`). Video: `docs/video/kick-720.mp4`.
- **His fall into the lava:** the 720 kick throws him into the chasm, under his own hanging cage (`HANG`). When he reaches its lava (height `CHASM_LAVA`, -3) there is a splash (glowing drops, molten chunks, rings, a cloud of ash, a hiss with a boom and his roar), and he sinks slowly (`BURN_SINK`, 3.6 units/s) while he burns: his materials glow deep red (`BURN_GLOW`) and blacken, with smoke and sparks rising off him. No new mesh: the shared `Particles`, `GameFx` and `Dust` pools and his own materials (`lavaSplash` and `updateBeaten` in `js/furnace-moon.js`).

## After the lava: small Bowser and his own cage (issue #149)

Moshe asked for the end of star 4 to show the turn: Bowser falls into the lava, comes out small and without his fire, and is locked in a cage hanging over the chasm, and then a talk between the young villain, Bowser and the hero that sounds true.

![The end, stage by stage](frames/bowser-caged-sheet.jpg)

- **His cage:** the same basalt cage as the friends' (#64), merged into one mesh per material, hangs empty from the start of the star on a chain from a crane on the far rim of the chasm (`HANG`: over `s` 134.6, its bottom 6.5 high). The crane is kit parts and merges with the scenery. The chain is one open cylinder stretched from the crane's tip to the top of the cage (`placeCage`).
- **The scenes, in order** (`S.fate.phase`, each on the game clock, so `?fx=-drama` plays the same without the scenes; a skip jumps to the end of the phase):
  1. `bowser-shrinks` (5.6 s, `SHRINK`): the lava bubbles where he sank; he comes up black with soot and shrinks in three pulses, each with a burst of steam and a falling note, from 1 to 0.78, 0.58 and 0.38 of his size (`bowser.scale`; his model is not replaced). His fire is out (`S.glow` 0); the soot fades to 0.45 (`S.soot`); dizzy stars over his head. Seen from the side, low over the chasm.
  2. `bowser-small` (a talk, 2 lines, in his small voice `bowserSmall`): "מה… מה קרה? למה הכול פה כל כך גדול?" and "אני המלך באוזר! גוואה… גווא… אפצ׳י!": the roar comes out as a sneeze of smoke.
  3. `bowser-caged` (4.6 s, `CAGE`): the chain gives with a creak, the cage falls round him into the lava (a clang, a splash, a shake; his arms go up), and the chain pulls him up to hang at the height of the edge (`HANG.hang`, 3.1 over the lava), swinging. Seen from the side over the chasm.
  4. Then the young villain slips at the edge (`at-the-edge`, as before), the hero reaches out (#127), and they talk (`thanks`, below) with the father in his cage in view. The road home and the victory follow as before.
- **His pose while small:** dazed (arms hanging, the head wobbling, the brows up); `down` is a new gesture of `BOWSER_GESTURES` (the head drops, the arms hang) for the line where he has no answer.
- **Voices:** `bowserSmall` in `VOICES` (`js/dialogue.js`: higher, quicker, less rough) and in `VOICE` (`js/story.js`: pitch 1.2). The bubble rides his model, so it comes down with his size.
- **Junior** turns to whoever he talks to (`jrFace` of a line: his father's cage or the hero) and keeps facing him.
- **Cost:** two meshes (the cage, two materials, and the chain): the end peaks at 74 draw calls and 163 thousand triangles (`node tools/caged-frames.js`), inside the 350 / 350 thousand of the scenes.
- **Checks:** `node tools/caged-check.js` (the acceptance test of the issue: the slow fall seen, the gradual shrink to under half his height, no fire, each line held until Next, inside the cage over the chasm for the whole talk, the victory). Frames: `node tools/caged-frames.js --sheet` (`docs/frames/bowser-caged-sheet.jpg`).

## The villains talk (issue #117)

Moshe, 5.12.2026: "Add gestures on star 4 too, at the start of the fight with the young villain, in the fight with Bowser and at the end, in the victory. Put in parts where Bowser speaks, for drama and a bond with the villain."

![The villains talk](frames/furnace-talk.jpg)

Six talking scenes. Each line shows in a speech bubble over the speaker (`js/dialogue.js`), is said aloud in his voice where the browser can speak (the voices of `js/story.js`), and waits for **Next ▶** once it is typed and said, as in the story scenes. A tap, Space, Enter, the right arrow or Punch is Next (the first press shows a line still being typed in full); Escape or Skip scene skips the whole talk. The world waits, but the characters breathe and gesture. A voice from out of sight (Bowser in his citadel, or under the lava) has a bubble at the top with no tail.

| Moment | Who | Line | Gestures |
|---|---|---|---|
| Fight 1 starts (`pillar`) | Young Villain | You got past my bridges?! | a fist |
| | Mario | Give my friends back! | points at him |
| | Bowser, from the citadel | Junior! Paint that pest! | the young villain: arms up |
| | Young Villain | Watch me, Papa! | waves |
| Bowser lands (`boss-speech`, before the capture) | Bowser | Who made my little boy cry?! | points with his right arm; the friends cower |
| | Mario | He scattered all my friends! | a fist; Bowser talks with his hand |
| | Bowser | Then I'll lock them up myself! Gwahaha! | laughs, head back; the friends cower |
| The last round (`fire-ring`) | Bowser | Enough! Nobody hurts my family! | both arms up |
| | Mario | Then let's finish this, Bowser! | a fist; Bowser shakes his fist |
| The 720 kick (`boss-falls`) | Bowser | Juniooor! | over the kick, without stopping it |
| The edge (`at-the-edge`) | Young Villain | Papa?! PAPAAA! / Help! I'm slipping! | flails his arms |
| Out of the lava (`bowser-small`, issue #149) | Bowser, small | What... what happened? Why is everything so big here? | talks, dazed |
| | Bowser, small | I'm King Bowser! Gwa... gwa... achoo! | both arms up; smoke instead of fire |
| The rescue (`thanks`, issue #149) | Bowser, small, in his cage | Junior! Don't worry, it's all under control! This... this is my cage. I built it! | a fist |
| | Young Villain | Papa, you told me Mario is the enemy. So why did he come back for me? | shy, to the cage |
| | Bowser, small | Because... because he... umm... | the head drops |
| | Bowser, small | Tell him thank you, Junior. | the head down |
| | Young Villain | Thank you, Mario. And what will happen to my papa? | shy, to the hero |
| | Mario | That's up to him. | |
| | Bowser, small | Up to me?! I'm hanging up here on a chain! (a pun in Hebrew: תלוי בו / תלוי בשרשרת) | a fist |
| | Young Villain | Papa, how will you get out of the cage? | to the cage |
| | Bowser, small | My guards are in the citadel. I'll call them to open it! | talks to his son |
| | Young Villain | Do you promise not to chase Mario and his friends? | to the cage |
| | Bowser, small | Fine, I promise! But don't tell anyone I got trapped in my own cage! | a fist |
| | Young Villain | I'll paint you a road home, Papa. We'll meet again! | waves, to the cage |
| | Mario | Let's go home, everybody! | arms up; the young villain and the friends cheer |

- **The scene:** `talkScene` in `index.html`, reached by levels as `ctx.talk(id, { lines, act, frame, ... })`; `act(i, t, dt)` runs every frame with the line and its seconds. `talk()` in `js/furnace-moon.js` adds the gestures of each line (they ease in over 0.35 s while the last ones ease out) and the camera (`faceShot`, `sideShot`, and `clearShot`, which picks a shot no friend stands in front of). A scene with `next` makes `Drama.advance` go to the next line; any other scene is skipped as before.
- **Bowser's voice:** `bowser` in `VOICES` (`js/dialogue.js`: deep, slow, rough) and in `VOICE` (`js/story.js`: pitch 0.1, rate 0.78).
- **Bowser's gestures:** `BOWSER_GESTURES` and `talkGestures` in `js/furnace-moon.js`, laid over the pose of his state through the same bones: talk, point and fist move the right arm alone, laugh and up both. His jaw opens and shuts with the letters of his line (`S.bowserJaw`, `Dialogue.talking`).
- **The hero:** `ctx.heroGesture` sets his gestures (`HERO_GESTURES`, issue #92) for the scene; he turns to whoever he talks to. In the rescue he steps back if he stands where the young villain is pulled up.
- **The checks:** `__dbg.autoTalk` (set by `tools/harness.js`) reads every line at once, so the other checks are not held by the talks; `node tools/furnace-talk-check.js` reads them at the real pace (`--shots` writes `tools/out/talk-*.png`).
- No meshes: the bubbles are HTML, the gestures are rotations of existing parts.

## Music

Two of Moshe's Suno tracks, asked for by `music()` in `js/furnace-moon.js` and played by `js/music.js`:
- "The Volcanic Path" (`assets/music/the-volcanic-path.mp3`, 3:00, volume 0.55) from the landing over the slope, the bridges, the shrine and fight 1, until Bowser leaps down into the crater.
- "The Volcano's Call" (`assets/music/volcanos-call.mp3`, 2:49, volume 0.42) from his leap for the whole fight, the last round included. Its first seconds are distant drums and a low rumble, which fits his landing. It loads ahead of time while the first song plays, and fades out over 3 s when he falls.

After he falls the arpeggio comes back. A restart of the star starts over with the first song; a respawn in the crater keeps the fight song.

## Abilities added on this star

- **Deflect punch:** a punch within 3.4 units of a paint ball rolling at the hero sends it back to the young villain. The level handles it inside `punchHit`.
- **Dash** (`TUNE.dash`, in `index.html`): once unlocked, a third press of jump in the air (after the double jump) throws the hero forward at 20 units/s for 0.45 s, once per jump. A level turns it on by returning `{ dash: true }` from `abilities()`. While a dash runs, `P.dashT > 0`.
- **The end of the journey:** the level calls `env.win()`, which opens the victory screen (`finishJourney` in `index.html`). The old grand star is gone.

## Characters

Following `docs/characters.md`: the brother (with his lit lantern) and the young villain are built in code (`js/characters.js`); the young villain gets a paint splash on his head for the moment the ball comes back. The big ape, the dinosaur and the mushroom friend show their installed models, with the code versions under `?models=code`. Bowser is the same model the old boss used, now loaded through `Models` with a `strip` option that drops a stray helper mesh. His file has a skeleton but no animation clips, so he used to stand in a T-pose with his arms straight out. `poseBowser` turns the file's own bones every frame: the arms hang by his sides, the legs step with the ground he covers (one footfall every 1.9 units, like his step sounds), the arms swing against the legs and the tail sways. Each state has a pose: arms up and the jaw open in the roar, head down and a paw at the ground before the charge, arms back while he runs, head back while he breathes in and the jaw open for the fire, a raised leg before each of the three stomps, arms up in the slam jump, head down and panting after it, arms flailing as he falls. The smaller joints follow: the hands close into fists in the charge, the stomps, the crouch and the jump and open into claws in the roar; the back leans into the charge and back in the roar and the inhale, and rolls with his steps; the brows frown, harder with each friend set free (`rage`), and rise when he is dazed or falls. The values ease from one pose to the next. Draw calls and triangles do not change (only bone rotations). Frames: `node tools/bowser-frames.js` (`docs/frames/bowser-poses-before-after.jpg`: the top row is before); `docs/frames/bowser-joints-before-after.jpg` and `bowser-joints-close.jpg` show the fists, the lean and the brows; `tools/furnace-check.js` checks the hanging arms, the steps, the roar, the fists and lean in the charge and the brows.

The scattered basalt rocks near the walkable belt are solid (in buckets along `s`, low ones can be jumped onto); none sit at the bridge ends, by the shore coins or at the shrine.

## Performance

Headless Chromium, software rendering, `node tools/furnace-perf.js`: landing 134 draw calls and 250 thousand triangles (the whole crater in view), bridges 105 / 192 thousand, fight 1 26 / 115 thousand, fight 2 22 / 113 thousand, edge 16 / 113 thousand. The old garden planet at the same spots: 13 to 39 calls, 141 to 181 thousand. Star 1 is unchanged (321 calls and 314 thousand before, 319 and 310 thousand after). The lava is one unlit shader for all lava surfaces, with no per-frame CPU work. `?fx=-jungle` turns the rocks off, `?fx=-islands` the low cones and the citadel. The two tall volcanoes and their eruptions are in `docs/biomes.md` (`?fx=-volcano`).

## Tests

`node tools/furnace-check.js` (34 checks): landing state, the paint balls on the slope, a fake bridge and the real one, the shrine and its price, a ball that is not sent back, three deflect rounds, the paint wall, the capture scene (each friend thrown into the air, the cages closing one after another, a skip in the middle), the cages, four cages cracked by his charge and opened by a power punch (and not by a normal one), his rage, each friend's job, the dash coins and the dash itself, the ring of fire with and without the mushroom, the shockwave on the ground and in a jump, the last blow (walking in fails, a dash works), the ending and the victory screen, the camera at 27 spot and angle combinations, and no page errors. `--shots` writes `tools/out/furnace-*.png`. `node tools/furnace-frames.js` writes frames of the main moments, the capture among them (`capture-throw`, `capture-cage`). `__dbg.goTo(3)` or Shift+4 lands on star 4.

`node tools/caged-check.js` checks the end after the kick (issue #149).

Not tested: real devices, touch, frame rate, a child.

## Decisions (23.11.2026, Moshe asked not to wait on questions)

- The deflect window is 3.4 units in front of the hero (was 3), a little easier for ages 7 to 8.
- The last blow still needs the dash, because the story makes it the reward of the coins; the pause after the slam is longer (2.4 s, was 1.9) and the reach is 3.2 units.
- The fire mushroom guards for 20 s and grows back 4 s after it is eaten.
- On screen he is "the young villain", as on star 2.

All four are numbers in `js/furnace-moon.js` and easy to change after a play session.

## Crimson boss sky (issue #83)

From the first pillar fight through Bowser's defeat, the sky uses a fixed crimson palette and warm, readable lighting. The existing Cosmos black-hole atlas tile is enlarged high in the battle camera view, keeping depth occlusion by the terrain; no additional mesh, texture or light is allocated. The clock continues normally and the flight landmark is unchanged outside combat. `?fx=-bossSky` restores the normal sky; `?fx=-cosmos` keeps the red sky but removes the cosmic landmark. `node tools/boss-sky-check.js` checks the state boundaries and captures the two battle views. Visual and performance verification pending.
