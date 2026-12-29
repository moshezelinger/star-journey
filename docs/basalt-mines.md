# Basalt Mines: star 2 (issues #12 to #17)

Basalt Mines replaces the old "Crystal Planet" as the second of four stars. Story: `game-design/four-planets.md`. It is built by `js/basalt-mines.js` and plugs into `index.html` through the same hooks as Wind Gardens (see "Level table" below). The gate at the end launches to the next existing planet.

## Route (arc length `s` from the landing, `l` positive to the hero's right)

| s | What | Teaches |
|---|---|---|
| 0 | Jungle landing with Luigi. Three thuds from inside the mountain, with dust and a small shake; after the first three, Luigi and the hero talk (below) | Someone is calling for help: follow the knocks to the mountain |
| 10 | Power glove shrine | Hold Punch to charge, release to smash |
| 18..28 | Training yard: three cracked basalt boulders, one with a gold vein (5 coins) | A quick punch bounces off, a power punch breaks |
| 27.6 | Luigi waits in front of the spur wall and talks with the hero (below), then runs on once it is open | Why break it |
| 30..35 | Rock spur; three 1.2-unit-deep cracked slabs fill the 8-unit-high gap; one Power Punch each | What to break |
| 37..52 | Beetle valley: one basalt beetle, armoured in front | Make it miss; hit the cracked back when it is stuck |
| 50..56, l -10..-19 | Side grotto behind a cracked wall with gold (8 coins) | Leaving the path pays |
| 57..100 | Mine track climbing 9 units. Monkeys on the beams at s 82 and 99 roll waves of three stones; four alcoves, each with a lantern on the timber post at its mouth and a crate at its back (the way in is free) | Move from cover to cover |
| 100..118 | Junction: the beam cart held by a basalt block, Luigi at the switch, two tunnels; the big ape answers from the straight tunnel (below) | Why he cannot leave, and what he needs |
| 112 | Switch: straight to DK, right to a dead end (red cross sign); a bright tongue on the rails shows the line it is set to | Walk up to Luigi to switch it; the first time he explains the arrow |
| 124..136 | DK's chamber under a cracked, sagging roof; DK (s 126.8, l -2, beside the track, facing it) holds the last beam | Do not break the beam |
| 137 | Rubble that DK clears after the rescue | |
| 138..162 | Exit tunnel down to daylight | |
| 165..169 | The young villain at the launch pad aims his brush, laughs and flies off; the gate opens | |
| (flight) | On the way to the next star he flies in beside the hero and his paint hits: the hero glows purple from then on | The opening of star 3 |

Checkpoints: `landing` 0, `training` 15, `valley` 37, `mine` 57.5, `junction` 101, `chamber` 121, `exit` 140 (only after the rescue). There is no void here: losing three hearts returns the hero to the last checkpoint with full health.

## Mechanics

- **Power punch** (`index.html`, `TUNE.power.charge`): after the glove, holding the punch key or button charges the fist (an orange glow, then sparks when ready, 0.5 s by default). Letting go throws a power punch with a longer lunge. A quick press is still the normal punch, at once, so the old feel does not change. `P.hasPower` resets on a new game.
- **Punch targets** get one of three answers: cracked rock (boulders, the spur wall, the grotto wall, the cart block) bounces a quick punch with a "clang" and breaks under a power punch (one slab per hit at the spur, with text showing what remains); the beetle's front armour pushes it back; the pile on DK and its boulder never move: what is left of the roof shakes, dust falls, DK shouts "Not with punches! It will all fall!" and a hint explains why.
- **Basalt beetle** (`TUNE.beetle`): sees the hero within 14, warns for 0.8 s, charges straight for 1.5 s. If it touches the hero it costs a heart. If it misses, or hits the valley side, it stays stuck for 2.6 s with its cracked back glowing; only a power punch then defeats it (3 coins).
- **Rolling stones** (`TUNE.rocks`): each monkey throws a wave of three stones across the whole track every 3 s while the hero is in its stretch. Only the alcoves are safe (a double jump also clears one stone). A power punch shatters a stone. A monkey runs off when the hero reaches its beam.
- **Cart and switch**: a power punch on the block lets the cart roll. Walking up to Luigi throws the switch (a yellow arrow shows the way). Each throw is a short scene (`throwSwitch`, `mine-switch`, times `SW_*` on `S.pullT`): Luigi steps to the lever and pulls it with both hands, the switch's tongue (`S.tongue`, two bright rails at s 112) swings to the new line with a clack, the arrow turns over about half a second, goes a little past the mark and settles, and Luigi says where the cart will go. The throw is filmed with a cut, from the right of the track, a little behind the arrow and above it (`SW_SHOT`): right leads to the right of the screen, toward the branch, and straight leads up the rails to the ape in the tunnel, both whole and a quarter turn apart on the screen, the brother and the lever at the lower left with his bubble clear of the arrow, so the player sees the arrow turn from one to the other (Moshe, 14.12.2026; before, the camera slid there from the follow camera and passed over the hero's head, 78 degrees down). The first time, a talk (`mine-switch-talk`) explains the arrow first. On the dead-end branch the cart crashes, then comes back with a new block after 2.6 s. On the straight track it reaches DK and the rescue starts once. A rolling cart knocks the hero aside.
- **The pile, the boulder and the cart's run** (issue #155): most of the chamber's roof has fallen on DK. A pile of thirteen rocks (`PILE`, one instanced mesh `S.pileMesh`) buries him to the chest at the cave side (`LAYOUT.dk`, sunk by `PINNED`), his near arm under rocks, his far arm stuck at the elbow; its hand is free and knocks a small stone on a rock (the knocks heard all over the star: `thud` lifts it, `knockLift`). At the pile's foot, against his hip, lies the giant boulder (`LAYOUT.boulder`, r 2.1), reaching over the near rail; it holds up the rocks that press on his near side. What is left of the roof is two slabs: A over the track, hinged on the far wall and sagging toward the hole with chunks hanging off its broken edge, and B over the way out (`LAYOUT.slab`, `roofAt(s, l)` for the clamp on the hero's head). When the cart is freed on the straight line, a scene (`cartRunScene`, `mine-cart-run`) rides behind it down the tunnel while Luigi shouts after it, and at s 116 (`LAYOUT.cartCut`) cuts to the chamber: the hero is now at its mouth and DK shouts. The cart's front meets the boulder's near side at about s 126 (`boulderFace`, `crashBoulder`): a slowed moment (`mine-boulder`) in which the boulder is pushed out from under the pile along the floor, a small hop off the crushed bumper, and rolls to the wall (`LAYOUT.boulder.rest`). The cart creeps on to its stop.
- **The release** (issues #155 and #179, times on the rescue clock `S.rescueT`, which starts at the crash). (1) `poseSlide`: the three rocks between the boulder and his near side tip off and roll down into the gap it left, the rest of the pile shivers; at `R_FREE` his near arm and leg come out ("The rock moved! One arm and one leg are free!"), and the roof creaks. (2) `poseThrow`: the three rocks off his lap, the top one first (`LAP`): his fist comes down on it, rolls it up his arm to the shoulder and hurls it to the back of the chamber. (3) The dig (`talkDig`, `mine-dig`, below): the hero and Luigi carry the two rocks off his far elbow together, one on each side; he pulls the arm out himself and drops his stone. (4) `poseBuild`: he pushes himself up on his fists, looks at the roof ("The roof is moving! We need a frame from the beams, quick!"), and sets a frame under slab A's sagging edge from the cart's three beams (`LAYOUT.frame`, cut to fit: `postLen`, `capBottom`): post A off the cart, against his chest, a step back, stood up on its lower end and knocked firm (`postWork`); a cut, and post B the same from the lift on; a cut, and the cap up over his head onto the posts, pushed twice from below: it holds (`capWork`). (5) `stakeWork`: Luigi takes the hammer out of his bag, kneels and drives a stake against post A's foot (`STAKE`, `HITS`). Every rock and beam lies on something, is held or flies; the posts become columns the hero cannot pass, the way under the frame stays open. Then they talk, DK walks out under the frame, past the cart's end (`OUT_WAY`), to the rubble and clears it with three blows (issue #100), calls them, and runs out; Luigi runs after him to the launch pad (`luigiLeaves`; he used to jump back to the lever).
- **How the rocks move** (issue #179, `launch`, `moveRocks`, `rollRock`): a rock that comes loose tips off what it lies on, falls or flies on a true arc (`FALL`), hits the floor, hops once, low, and rolls to a stop; its speed along the floor only goes down, and it turns as far as it travels (a rock keeps its turn, `k.q`; `k.tilt` rocks it on the spot). Before, a rock jumped 3 units into his hand in one frame, spun with no regard to its way and stopped dead.
- **His hands and his steps** (issue #179): `fist(i, point)` lays a fist on a point and `bend(down, turn, tilt)` bends his back; `dressApe` hands them to `Characters.pose`, which moves whichever ape shows (`docs/characters.md`). The rock or the beam leads and the fist stays on it. `placeDK` turns him at the pace of a heavy animal; a way over the floor (`makeWay`, `wayAt`) gives a walk that speeds up and slows down.
- **Nothing trembles** (issue #179, Moshe after the first film): effort shows as a slow sway, not a quick tremble; a fist on its way to a thing or back travels there itself (turning the arm from pose to pose threw it 3 units back and forth as he let go of the cap); an arm changes hands between the walk and the level over a moment; the camera's shake is a third in these close shots (`steady`). Stone dust is soft clouds, `puff` (`Dust.puff`), and the sparks everywhere in the game are round dots.
- **The shots** (issue #179): `rescueShot(t)`, `digShot` and `freedShot` hold them all, each a clean cut to where the one who acts is seen, in `shotAt([s, l, height], [s, l, height])`: the way is tested only near the camera, because the cart, the rocks and the posts around the subject pulled it in onto his face. At night the soft light in the chamber turns warm, as if from Luigi's lantern (`S.lamps`, `lamps` in `js/day-cycle.js`; no light is added).
- **Walls**: ground steeper than 1.25 cannot be walked up and is slid down, so the mine walls and the spur cannot be climbed, even slowly. He walks over the whole star (issue #175, `docs/scenery.md`); with `?fx=-roam` the old hidden edge at |l| = 46 is back. The chamber roof is a ceiling.
- **Camera**: the same follow camera as star 1, with this level's terrain and solids as the floor and the roof, block, rubble and cart as ray colliders. At the junction it backs off so Luigi, the switch, the cart and both tunnels fit in one frame. The rescue and the villain have fixed shots.
- **Day and night**: the same cycle, aimed over the middle of this route (`dayAxis`). Cracks, gold and lamps glow brighter at night.

## The story in talks (issue #155)

**The camera in the talks with DK** (the junction, the dig, the talk after the release; round 4): each line cuts to a close shot of whoever speaks (`closeUp`): his head and shoulders, the camera on the side of the one he talks to, a little off the line between them, so he looks past the camera at the other. The side is kept per pair (in the order hero, brother, ape), so a reply cuts to the reverse shot from the same side of the line and the two face each other across the cut; the camera never goes past the listener. Pinned in the pile, DK is shot from above his near shoulder on the tunnel's side (`pinnedShot`, the boulder stands in front of him until the cart comes), so we look down at him under the rocks and see his eyes. At the junction the hero steps out beside the cart for the talk (`LAYOUT.junctionTalk`), so the cart is not between him and the brother. Since issue #179 the dig and the talk after the release have shots of their own (`digShot`, `freedShot`): the close shots stood Luigi behind the rock he lifts, and for his line after the release put the camera inside the wall. Every shot of a talk on this star is a cut (`talk()` sets `cut`), as are the cart's run and the cut to the chamber: a blend from the follow camera behind the hero swung over his head (Moshe, 14.12.2026). `tools/mines-check.js` measures every frame of every scene here and fails if the camera looks down more than 35 degrees. DK's line at the junction: he is trapped under the fallen rocks, not buried.

Six scenes through `ctx.talk` (index.html's `talkScene`: bubbles, voices, Next; the world waits), each played once, with the gestures of the brother and the hero (`talk()` in `js/basalt-mines.js`) and the big ape's own arm poses (`apeTalkPose`):

| Where | When | What the player learns |
|---|---|---|
| The landing (`mine-landing`) | after the first three knocks (4 s), anywhere before the spur wall (Luigi catches up if the hero ran ahead) | Knocks in threes are someone calling for help, as Luigi signalled with his lantern on star 1; his guess: one of their friends, flung here by the young villain, inside the mountain. Luigi only runs ahead after it |
| The spur wall (`mine-wall`) | the hero comes within 6 of the wall while it stands | The knocks come from right behind it; the sides are too steep; the glove breaks it, one layer per charged punch (or: go back for the glove) |
| The junction (`mine-junction`) | s 101.5..112 while Luigi is at the switch | DK answers from the straight tunnel (a voice, no tail on the bubble): the roof fell on him, a pile buries him to the chest and a giant rock leans on him; he cannot move his arms, only one hand with a small stone he knocks with, and punching the pile would bring down what is left of the roof. Luigi: a heavy push from below is needed, the cart full of beams, but a block jams its wheels; the hero breaks the block, Luigi sets the switch |
| The lever (`mine-switch-talk`) | the first time the hero walks up to Luigi | The yellow arrow shows where the cart will go; now right, to the tunnel with the red cross, where the track ends in a wall; the knocks come from the straight one. Then he pulls the lever |
| The dig (`mine-dig`) | after he throws the rocks off his lap | Luigi: his other arm is still stuck, the elbow under these rocks; DK: the hand moves, the elbow does not, lift them off from above, no punches; the big rock is too heavy for one: the hero and Luigi stand on either side of it, hands under it, knees bent, leaning back (gesture `heave`, both of them); first it only rocks and sinks back ("This rock is huge. Luigi, grab the other side!"), then on three it comes up, they side-step with it held low and set it down with a thud; the second, smaller one goes quicker but is still heavy; DK pulls the arm out. No rock goes over a head. The bodies stay on the rock (Moshe, 14.12.2026: kinematics, not a pose next to it): each carrier's hands reach two points on its surface on his side, 17 degrees under its middle and spread to his shoulders (`GRIP`, `holdRock`), the hero's by two-bone IK (`P.hold`, `holdHands` in `index.html`, the palms turned to the rock), the brother's by his own (`Characters.hold`, `reachArm`); the grip comes as they reach the rock and goes once it is down. Where they stand follows from their arms, measured in the squat (the hero's shoulder 0.79 over the floor and his arm 0.30 long, the brother's 0.9 and 0.45; `gapOf`), and from their bodies: the squat puts the knees forward and the lean the head over the rock, so each stands far enough back that no part of him but his hands enters it, his arms reaching out to it (`GRIP.*.reach`). The brother's lean is set to 0.12, not added each frame: added, it piled up against the walk's easing to about 1 radian and folded him over, his head 0.45 deep in the big rock (Moshe, 16.12.2026: "he goes into the stone"), and the rock is carried at the height its grip is just under the hero's shoulder (`HOLD_H`). The squat itself: `heave` bends the hips, the knees and the ankles and lowers the body (the hero: `hips`, `knees`, `sink`; the brother: thigh and shin from his leg's lengths, so his shoes stay on the floor). The brother sets his lantern on the floor while both hands are on the rock (`c.onHold`). Checked live by `tools/carry-check.js` (the game's own frame loop; stepping it from a script skips the poses and hid the fold): while both hands hold the rock, no part of either body but the hands is in it (5 cm at most, its faces are flat), and the brother's hands are on its surface (from 2 cm in to 14 cm off); in the fifth of a second the hands go to it, his arm on its way and the lantern still in his hand may cross its edge (14 cm at most). The carries are `CARRY` (`try`, `big`, `next`: where they stand, where they set it down, the times of grip, count, lift, steps and set) in `digCarry`, on the line's clock; they take real side steps with it, the lead foot out and the other one after it (`sideSteps`, `step` in the hold); a Next before the end puts the rock down |
| After the release (`mine-freed`) | once the frame stands | DK is on his feet and the frame holds what is left of the roof; Luigi's guess was right; the young villain painted a crack in the roof, it fell on DK, and he blocked the exit with stones; he went to the launch pad. DK tells them to pass under the frame and stand back, and takes the stones apart |

After the three blows DK says "Daylight! Follow me!" and Luigi "Quick, before the little villain runs off!" over the play (`ctx.say`), which leads to the villain at the pad. With `?fx=-drama` each talk becomes one hint with its gist. Frames: `node tools/rescue-film.js <label>` (the whole rescue from the running game, as the player sees it; `--day noon`, `--video`), `node tools/mines-talk-frames.js <label>` (every line), `node tools/cart-run-frames.js <label>` (the pull, the boulder, the run and the crash) `node tools/pile-frames.js <label> [--side]` (the pile, the crash, the throws, every line of the dig, the frame going up, round 3) and `node tools/rescue-frames.js <label>` (the release, round 1).

![Every line of the five talks](frames/mines-talk/after.jpg)

The pull at the lever (the tongue and the arrow), the boulder on his legs, the ride behind the cart, the cut to the chamber and the crash:

![The cart's run](frames/cart-run/after.jpg)

The whole rescue, filmed from the running game, before and after issue #179 (`node tools/rescue-film.js`):

![The rescue before](frames/rescue-film/before.jpg)
![The rescue after](frames/rescue-film/after.jpg)

The pile, the dig and the frame (round 3, `node tools/pile-frames.js`):

![The pile, the dig and the frame](frames/pile/after.jpg)

The release of round 1, before (left column: the rescue shot; right: a high side view) and after:

![The release before](frames/rescue/before.jpg)
![The release after](frames/rescue/after.jpg)

## Coins (decision)

Coins carry across the stars in `P.coins` (shown in the HUD). In the story they buy abilities in stars 3 and 4. Until then, every 10 coins gives a heart back (or a cheer when the hearts are full). Star 2 has 16: 5 in the gold vein, 8 in the grotto, 3 from the beetle. A new game resets them.

## The villain's ambush (decision by Moshe)

The young villain does not hit the hero at the pad; he hits him during the flight to the next star (`updateAmbush` in `index.html`). He appears beside the hero at a quarter of the flight, throws a paint blob at 42%, and leaves. `P.painted` stays on until a new game, and the hero glows purple (an emissive tint, no extra light). Star 3 (the Ink Swamp) starts from this state.

## Characters

Built in code in `js/characters.js` (`docs/characters.md`), as original designs: the brother with a lit lantern, the big ape in a hard hat holding the beam with both arms up, the basalt beetle (a dome of basalt columns, a front shield with a horn, glowing eyes, six legs; the glowing cracks on its back use the level's `crackMat`, and stars circle it while it is stuck), the mine monkeys in miner's helmets holding a stone overhead, and the young villain (a small imp in a beret and a paint-splashed apron, with the brush).

The big ape still shows the installed `dk` model by default ("Donkey Kong 64" by chicosantossaraiva, CC-BY 4.0); `?models=code` shows the code version. The other slots in `js/models.js` (`luigi`, `goomba`, `paratroopa`, `buzzy`, `ukiki`, `bowserjr`) are not installed, so the code characters show.

## Music (decision by Moshe, 28.11.2026)

"The Three-Knock Trail" (`assets/music/three-knock-trail.mp3`, 2:28, Moshe's Suno track: three knocks on log drums, a marimba groove, a muted brass and flute theme) plays while the hero is on star 2, and only then. It is `knock` in `js/music.js`, the shared player of all the songs, and `STAR_MUSIC` in `index.html` picks it for the `mines` theme. It loads during the flight to the star, comes in fast (so the three knocks are clear at the landing), rewinds when the hero leaves (each visit starts with the knocks), and the arpeggio waits while it plays. Volume 0.42, so the big ape's thuds underneath (the clue to follow) still come through. Open: the thuds and the song's own knocks overlap at the landing; to be judged by ear.

## Level table (`index.html`)

`LEVELS = { wind: WindGardens, mines: BasaltMines }` and `levelOf(planet)` replace the old `theme === "wind"` checks. A level module answers: `configure`, `shapeGround`, `wantsSmooth`, `smoothGround`, `build`, `attach`, `reset`, `update`, `query`, `drift`, `constrain`, `punchHit`, `aim`, `scripted`, `isLocked`, `respawn`, `cameraFloor`, `cameraFocus`, `cameraShot`, `cameraHint`, `colliders`, `exitDir`, `dayAxis`, `hudText`. The shared environment passed to `attach` gained `shake(v)` and `refreshHud()`.

## Performance (docs/performance-rules.md)

Measured in headless Chromium with software rendering (draw calls and triangles; no frame rate):

| Spot | Draw calls | Triangles (high) | Triangles (medium) |
|---|---|---|---|
| Star 1 landing (unchanged) | 319 | 310 thousand | 253 thousand |
| Star 2 landing | 195 | 269 thousand | 259 thousand |
| Star 2 climb | 86 | 188 thousand | 177 thousand |
| Star 2 junction | 76 | 189 thousand | 179 thousand |
| Star 2 chamber | 50 | 189 thousand | 178 thousand |

The release (issue #155, `node tools/rescue-frames.js`, same high side view of the chamber on `main` and on the branch): 63 draw calls and 207,860 triangles before, 66 to 67 and 207,874 after (the post he stands, and the brother in view). The release's own shot, which looks down the chamber to the junction: 158 to 159 calls and 253 thousand triangles, inside the budget (350 and 350 thousand). Nothing new is merged or instanced: the post is the cart beam he takes (one box, the kit's geometry), and his old beam is the same mesh as before.

The boulder and the switch (issue #155, second round): the boulder is one mesh with the rolling stones' geometry and material, the tongue three kit boxes. Same high side view: 67 to 69 calls and 208 to 209 thousand triangles (66 to 67 and 207,874 before). The release shot: 161 to 165 calls and 253 to 255 thousand triangles (158 to 159 and 253,070 before). The new shots (`node tools/cart-run-frames.js`): the pull 63 calls, the ride 71 to 74, the chamber and the crash 106 to 118, all under 210 thousand triangles.

The pile and the frame (issue #155, third round, `node tools/pile-frames.js`): the thirteen rocks and the stone in his hand are one instanced mesh (one draw call, the rolling stones' geometry and material); the three frame beams are kit boxes; slab A stays out of the merge so it can tremble (a box, eight crack lines, three hanging chunks). The chamber shot from the tunnel mouth: 52 calls and 203 thousand triangles before the cart, 62 to 73 while the rocks slide and fly (was 106 to 118 for the chamber and the crash). The dig talk: 56 to 64 calls, 209 thousand triangles. The build shot, from the pile's side down the frame toward the junction: 76 to 79 calls and 288 thousand triangles (the release shot of the second round: 161 to 165 calls, 253 to 255 thousand); fewer calls, more triangles because it looks down the whole tunnel; inside the budget (350 and 350 thousand). The talk after it: 43 calls, 203 thousand.

The rescue filmed again (issue #179, `node tools/rescue-film.js`, the most in any frame of the whole scene): 226 draw calls and 224 thousand triangles (before, in a picture every 0.8 seconds: 208 and 225 thousand). Luigi's bag adds 582 triangles and no draw call; his loose hammer on this star one draw call; the stake one while it shows.

The ground is one fine strip (0.6 units along the route, finer near it across) shaped by the same `terrainH` as the physics; trees, ferns, basalt columns and rail sleepers are instanced; every static part with a shared material is merged (`mergeStatic`). `?fx=-jungle` turns off the trees and ferns. Trees within reach of the walkable belt have a round trunk collider (in buckets along `s`); trees right next to a coin get none.

## Test hooks and scripts

`window.__dbg.goTo(1)` lands on star 2, `__dbg.powerPunch()` throws a charged punch, `__dbg.BasaltMines.debug` exposes the talks heard (`talked`; set `heard = true` to count them as heard after a reset), the release times (`times`), the pile (`pile`), the boulder (`boulder`) and the frame's ends (`beams`), the layout, terrain, breakables, beetle, stones, cart, switch, coins, rescue and villain state.

- `node tools/rescue-check.js` (issue #179): plays the whole rescue live and measures it: the head of whoever a shot is about is inside the picture with nothing before it, nothing jumps but at a cut, his fists are on the rocks and the beams, the feet that carry him stay in place, the hammer lands on the stake, Luigi runs out with them.
- `node tools/mines-check.js`: the three talks on the way (each once, with its lines; Luigi waits for the first and at the wall), glove, quick and power punch on cracked rock, gold coins, the three-layer spur wall (one slab per charged release, progress message and visual change, blocked until the third hit, restoration on reset), walls that cannot be climbed, beetle armour and the stuck back, beetle charge and sidestep, stones on the track and safety in an alcove, the monkey running off, the cart block, wrong switch and retry, Luigi's switch, the warning at the pile, the boulder leaning on him and over the track, the rescue (once), the boulder at the wall, the dig talk, every rock that moved on the floor and out of the way, the frame (posts from floor to cap, the cap against the roof, the cart empty, the way under it open) and the talk after it, DK clearing the rubble, the exit tunnel, the villain at the pad, the gate, the paint hit during the flight, and the camera at 32 spot and angle combinations. `--shots` writes `tools/out/mines-wall.png`, `mines-rescue.png` and `mines-gate.png`.

## What was verified, and how

Headless Chromium with software rendering only. Frame rate and load time were not measured, touch was not tried on star 2, and no child has played it. DK is the only character model installed; the rest are built in code.

## Open questions for Moshe

- Download the six models that are not installed (Sketchfab needs a free sign-in), or allow a Sketchfab API key in the cloud environment `star-journey` so an agent can do it.
