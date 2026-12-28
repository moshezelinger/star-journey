# Characters built in code

Moshe's decision (21.11.2026): the characters are improved with what the game already has, without a GLB model for each one. They don't have to look exactly like the characters that inspired the story. Every character in `js/characters.js` is an **original design** for this game in the role the story needs, and none copies an existing character.

![All the characters built in code](frames/characters-lineup.jpg)

`node tools/lineup.js` draws this picture (`tools/lineup.html`, the characters on their own, no level). `node tools/lineup.js <name> [side|back]` draws one character up close into `tools/out`.

## Who is who

| Character | Builder | Where | Look | Parts the level moves |
|---|---|---|---|---|
| The brother | `brother({ height, lantern, lit, sit, carry })` | stars 1 to 3 (on star 3 he is the player) | tall and lanky, knitted green beanie with a pompom, a brown mustache with curled tips, green jacket over a cream shirt, orange scarf, an open bag of tools on his hip, teal trousers, laced boots, a lantern in his left hand | `g`, `armR` / `armL` (shoulder: waving, the lever), `lantern`, `bulb`, `glass` |
| Mushroom walker | `mushroomWalker()` | star 1 | rust cap shading darker toward the rim, cream spots, a leaf sprout, amber eyes, grumpy brows, waddling feet | `g`, `body`, `bang` |
| Winged turtle | `wingedTurtle()` | star 1 | glossy shell with raised plates and a cream rim, aviator goggles, two-part beak, wings that fan out to the side; stars over its head while dazed | `g`, `body`, `wings[].w`, `shadow`, `ring`, `dazed` |
| Basalt beetle | `basaltBeetle({ crackMat })` | star 2 | a dome of basalt columns (hexagon pattern), a front shield with a horn, glowing eyes, six legs in two tripods; stars while it is stuck | `g`, `body`, `back` (the glowing cracks), `dazed` |
| Mine monkey | `mineMonkey()` | star 2 | round and brown, pale face and belly, big ears, a miner's helmet with a lamp, a curled tail, a stone overhead | `g`, `body`, `stone` |
| Young villain | `youngVillain()` | star 2 and the flight to star 3 | a small blue-violet imp, orange beret, a painter's apron (paint splashes, straps over the shoulders, a pocket with a spare brush), little horns and pointed ears, a big muzzle with a crooked grin and two fangs, a ridge of spikes down the back and tail, three fingers on each hand, a tail dipped in paint | `g`, `brush`, `tip` |
| Big ape | `bigApe()` | star 2 (`?models=code`) | dark fur, tan face and chest, yellow hard hat with a lamp, red neckerchief, huge hands | `g`, `arms[]` (the shoulders: pointing up, holding the beam, lowered when he walks; the walk swings an inner group) |
| Dinosaur | `dinosaur()` | star 3 (`?models=code`) | teal with a cream belly, orange plates along the neck and tail, freckled snout, a leather saddle | the rider group; the tongue is `Characters.tongue()` |
| Mushroom friend | `mushroomFriend()` | star 3 (`?models=code`) | small, under a deep-blue cap with glowing cyan spots, moss-green poncho, a glowing mushroom in his hand | `g` |
| Ink squid | `inkSquid()` | star 3 | indigo mantle fading to lavender, fins, glowing lilac spots, sleepy purple eyes, eight tentacles that pulse | `g` (the level scales it before it spits) |
| Swamp snapper | `swampSnapper()` | star 3 (`?models=code`) | a flytrap: two jaws with cream teeth, plum outside, pink inside, eyes on stalks, broad leaves; the jaws open wide when the level bends the stem back | `g`, `stem`, `dazed` |

Star 4 (`js/furnace-moon.js`) uses the same builders: the brother with his lit lantern, the young villain (with a paint splash on his head that covers his eyes when a ball comes back, `paint`), and the big ape, the dinosaur and the mushroom friend as the friends locked in the cages (their installed models by default, like on stars 2 and 3).

The hero and Bowser keep their models. The big ape, the dinosaur, the mushroom friend and the swamp plant show the models already installed by default; `index.html?models=code` shows the code versions of all of them (the hero keeps his model).

**The young villain, upgraded** (issue #88, 4.12.2026). From afar he read as a purple cat: a small white muzzle, a "apron" that looked like a spotted belly, a smooth back. Now a bigger muzzle with nostrils, a crooked grin with two fangs and blushing cheeks, thicker angry brows, longer pointed ears; the apron has straps that cross the shoulders to the back and a pocket with a spare brush; a ridge of cream spikes runs down the head, the back and the tail; three fingers on each hand, closed round the brush on the right. Sizes, the eyes, the brush grip and the parts the levels move (`g`, `brush`, `tip`, `head`, star 4's `paint`) did not change. Draw calls 12 → 12, triangles 4,758 → 5,792.

![The young villain on star 2, before (left) and after (right)](frames/young-villain-before-after.jpg)

## How a character is built

- **Parts.** A character is a few rigid parts: body, head, each arm, each leg. A `Part` collects spheres, domes, limbs (a rounded tube between two points), tubes along a curve (tails, tentacles, stems), cones, tori and lathe shapes, and `build()` merges them into one mesh per material, with the colour in each vertex. A colour can be a function of the vertex position, which draws stripes (the beanie), spots (the freckles), gradients (the squid, the cap) and patterns (the basalt hexagons, the paint splashes) without a texture.
- **Materials.** Three materials are shared by every character: `matte`, `gloss` and `lit` (unlit, for lamps, glowing spots and the dazed stars). Parts the level changes at run time keep their own material: the lantern glass, the brush tip, the beetle's cracks.
- **Fewer triangles for small shapes.** The number of segments follows the size of each shape (a nose gets 6, a body 18). Faces get a few more.
- **Size.** `fit()` scales the body to the height asked for and stands it on y = 0. The levels keep the sizes they had.
- **Eyes** are their own part, placed on the line through both eye centres, so a blink squashes them flat for 0.14 s every 2 to 5 seconds (now and then twice).
- **Animation** (`Characters.update(dt)`, once per frame in `index.html`): breathing, blinking, and a walk cycle driven by how fast the character really moves in the world, so the level code did not change. Extras per character: the walker's feet and sprout, the turtle's nodding head, the beetle's tripod legs, the monkey's and the villain's tails, the squid's tentacles, the snapper's jaws. On star 3 `index.html` tells the brother when the hero jumps and punches (`Characters.drive`). When he is the player, his punch is the hero's own cross (`walk.strike`, 4.12.2026): `index.html` samples the same tracks (`avatarCross`) and `strike()` turns the body, plants the shoes with a two-bone solve, and sends the +x arm to the wrist target while the other hand guards the chin. No streaks, flash or glow on him. His arms do a karate straight punch (`karate()`, 4.12.2026): the fist waits at the hip palm up, travels in a straight line, and corkscrews in the last stretch (74 to 108 ms) to land palm down at contact, turning the forearm about itself (the elbow's Y). The other hand pulls back to the hip the opposite way (hikite). The player's brother has his chest on its own pivot at the waist (`chest`), so the hips turn first and the chest after them: one more draw call for him only, no extra triangles; the brothers who hold their lantern out on their own (`lantern` without `carry`: stars 1, 2 and 4) keep one torso part.

**The player's lantern** (star 3, `carry: true`, issue #124). Luigi carries his lit lantern on star 3 too, on foot and riding. It hangs from the left forearm (a child of the elbow, grip point as in his tick), so the walk swing, the jump, the guard hand of the cross and the startle move it with no code of its own; `c.settle` (after the walk, the tick and the cross) turns it back so it stays upright. The glass is lit (emissive 1.2, as on star 2), no point light. Cost: 3 draw calls and about 450 triangles on him. If a `luigi` model is ever installed, the lantern is inside the stand-in rig and must be kept with the model the way star 1 does. Check: `node tools/lantern-check.js`.
- **Inner pivots.** The level turns the outer pivot (a shoulder), the walk cycle turns an inner one (the swing), so they never fight.
- **Limbs on joints** (issue #29, 30.11.2026). `joint(parent, at, fn)` puts a limb on its own pivot at `at` and draws it with the same numbers it had inside the body, so splitting a limb off does not move it. Each joint is one more draw call and no extra triangles. Now on joints, besides the brother and the dinosaur: the young villain (legs and left arm walk; the right arm rises with the brush and keeps it in the hand), the mine monkey (legs tuck when it hops or flees; the arms hold the stone only while it is there, and come down in front when it is not), the mushroom friend (legs and left arm walk; the right hand keeps the glowing mushroom). The brother also has an elbow on each arm (`el`): a little bent at rest, more as the arm swings forward and when he runs, bent in the air, straight at the end of a punch, and on the reins while riding.
- **The dinosaur and the big ape** (30.11.2026, `?models=code`). The dinosaur's hind legs have a knee (thigh on the hip, shin and foot on the knee), and its little arms swing with the steps but never punch when the tongue comes out (`walk.noPunch`). The big ape's legs are on hip joints, and each arm swings against the legs inside the shoulder the level turns. The dinosaur's legs kick fast while it hovers (`walk.flutter`, told by `index.html` through `Characters.drive`), its tail swings with the steps and it dips a little on landing. The big ape walks heavily: a deeper bob and the body rocking onto the leg that carries it (`walk.sway`).

![The big ape and the dinosaur walking, the dinosaur hovering](frames/ape-dinosaur-motion.jpg)
- **Leaning into a turn** (`walk.bank`, default 0.05). `update` measures how fast each character turns about its own up, and the walk cycle leans the body toward the inside of the turn, up to 0.18 rad, more at speed, never in the air. Every character with a walk cycle has it, the rigged models too: the brother leans about 4° walking a circle of radius 3 at speed 4, and stays upright on a straight line.
- **The dinosaur's tongue** (`Characters.tongue(host)`, `Characters.tongueReach(k)`, 4.12.2026, stars 3 and 4). It comes out of the mouth, between the round nose and the chin, of whichever dinosaur shows (the installed model and the code version have their mouths in different places, so `set()` checks the stand-in each time). A flat pink band that narrows toward a round tip; the tip is its own mesh, so it stays round however far the band stretches (before, it was a child of the stretched cylinder and turned into a long sausage, and the tongue came out of the nose). One lick: it shoots out in the first 30% of the strike, holds until 45%, then snaps back, fastest at the very end. On star 3 (`updateTongue` in `js/ink-swamp.js`) it reaches only as far as the thing it grabs and points straight at it, even while the body is still turning (before, it lagged up to 50° behind and went through the coin); a coin it grabs rides back on the tip into the mouth. Two meshes, one material, about 280 triangles, plus the carried coin (one more mesh, shown only while it rides back). Frames: `node tools/tongue-frames.js <label> [--root] [--code]`.
- **A seat on a mount** (`Characters.mount(seat, top)`, star 3). The seat with the brother on the dinosaur follows the body of whichever dinosaur is showing, the code version or the model: its bob, the dip on landing, the lean and the breath. Measured riding at full speed: the seat rises and falls 0.064 units with the model and 0.045 with the code version; before, it stayed at 0.95.
- **Lean and landing** (`walk.lean`, `walk.dip`, the brother only for now). The body leans forward with the speed, about the feet, and less in the air. When the feet touch down after a jump the hips sink and the knees bend for a fifth of a second.

![Limbs in motion](frames/limbs-motion.jpg)

![The brother walking, running and landing](frames/brother-motion.jpg)

## The hero's walk (`index.html`, the pose of the Mario model)

Moshe (30.11.2026): the hero needs elbows, the shoulders are too narrow, and the walk should look more human. What the measurements on the rig showed, and what changed:

- **Shoulders.** `ShoulderL/R` are collarbones from the middle of the chest. The loader drops them 1.05 rad from the T pose, which pulled the shoulder joint itself in to 0.10 from the middle (0.175 in the T pose). Standing and walking, the collarbones now go back up to a slight slope and the arm hangs from the shoulder joint (`ArmL/R`): the shoulder joints are 0.341 apart instead of 0.20.
- **Arm swing.** The hanging arm swings like a pendulum about `ArmL/R` X, the outermost rotation (Y lowers it first). Swinging about Z, before the lowering, twisted the arm and sent a bent forearm across the chest. X is not mirrored between the arms, unlike the rest of the rig.
- **Elbows.** Local Z bends the elbow forward. The forearm is short, so the old bend (0.35 to 0.65 rad) hardly moved the hand; now 0.5 rad standing, more when running, most while that arm swings forward.
- **The body joins the step.** The pelvis turns with the leg going forward (`Skl_Root_01` Z), the chest the other way (`Spine2_010` X), the head keeps looking ahead (`Head_011` X); the body shifts onto the leg that carries it and leans a little forward with speed.
- The air, punch and climb poses keep the old collarbone poses with the upper arms straight; the punch blends from wherever the arm is.

Measured walking at full speed: shoulder joints 0.20 → 0.341 apart, the hand's forward-and-back travel 0.265 → 0.357, the hands never closer than 0.586 (they crossed in front of the body before), pelvis twist 14° against chest 10° (opposite), the head turning less than 0.4°; each arm still swings against the leg on its side. Rotations only: no cost.

![The hero walking, before (top, on main) and after (bottom): from the side, the front and three quarters](frames/hero-walk-before-after.jpg)

## The hero's hands respect his body (`js/hero-body.js`, issue #172)

Moshe (24.12.2026): when Mario is afraid or worried his hand sometimes goes into his head, which makes no physical sense. A gesture was a direction for the upper arm and a bend for the elbow, and nothing in the code knew where his head was: in fear both gloves went 0.144 into his face (he is 1.55 tall), thinking 0.130, looking far 0.118.

- **A shape for the head and the torso.** Once, when the model loads, `HeroBody.init` measures from the model's own triangles how far the drawn surface is from the middle of the head and of the torso, in 24 x 48 directions. Each table moves with its bone, so it is right in every pose. No meshes, no cost to draw.
- **`HeroBody.guard()`** runs after every gesture: sample points on the forearm, the palm and the fingers are looked up in the tables, and an arm that ended inside comes out along one way (from the middle through the wrist, leaning to its own side and to the front), the shoulder and the elbow solved again. Where the short arm cannot go farther, the hand turns its fingers away.
- **`HeroBody.touch(side, T, k)`** lays a palm or the fingertips on a place on his head or belly (`T.at`, a direction from the middle). On the way there the wrist goes round the head, not through it. In `HERO_GESTURES` a gesture asks for it with `touch: { R, L }`.
- **The gestures that use it**: `worry` (new: both palms on his cheeks), `cower` (open hands before his face, palms out), `think` (a hand at the chin, the other on the belly), `shade` (the fingers at the brim). `fist`, `up` and `lift` spread round the cap. `nod` turns the head, `shrug` lifts the collarbones, and `squat` sinks the hips while both shoes stay where they stand (before, the same angle on both hips sent one leg forward and the other back).
- Walking, jumping, the punches and climbing are as they were: the guard runs only when there is a gesture.

`node tools/body-check.js` measures the drawn triangles (`tools/body-measure.js`), not the tables: every gesture over time, 196 blends of two gestures, the touches, the jumps between frames and the shoes in a squat. After: the deepest glove in the head is 0.006 in a gesture and 0.013 in a blend.

![Every gesture before: the gloves inside the cheeks, the mouth and the neck](frames/body/gestures-before.jpg)

![After: hands on the cheeks, at the chin and at the brim, and nothing inside](frames/body/gestures-after.jpg)

## The hero's face (`js/hero-face.js`, issue #172)

The model has no face to move: eyes, brows and mouth are painted on one 128 x 128 texture, so he smiled in fear too. When the model loads, that texture is taken apart once: the skin without them (the holes filled from the skin around), and the eyes and brows as pieces cut from the original. A face is a few numbers (`FACES`: the brows up, down and slanted, the lids, the eye's size, the mouth from a smile to its opposite, open or with clenched teeth), painted back on a 256 x 256 canvas that takes the texture's place. The moustache lifts and droops by its two bones, and the cap tips back off raised brows.

- **Faces**: joy, fear, worry, surprise, think, focus, strain, anger, pain. At rest it is the model's own face (mean difference 0.84 in 255).
- **What brings them** (`heroFeelings` in `index.html`): each gesture its own (`HERO_FACES`); in play a blow, a jump, a long fall, a climb, a charge, a hit. A line in a talk can say another one, whoever speaks: `mood: "worry"` in `ctx.talk`'s lines, and `MOODS` in `js/story.js` on the scene's clock. "The way to the mountain is blocked" is said with open arms, and those alone would have made him laugh.
- His mouth moves while his line is said (`Dialogue.talking`), and he blinks every few seconds.
- **Cost**: no draw call, no triangle. The canvas is painted only when the face changes and the camera can see it, so in play, with the camera behind him, never. Switch: `?fx=-face`.

`node tools/face-check.js`: rest against the original, every face against rest and against every other on the drawn hero, the gestures' faces, the easing, talking, blinking, painting only when needed, play, and the cost.

![His faces: rest, joy, fear, worry, surprise, thinking, focus, strain, anger, pain](frames/body/faces.jpg)

![In the game, the landing on Wind Gardens: "Luigi? Where are you?", looking for the light, "I'm coming, bro!"](frames/body/faces-landing.jpg)

## The hero and his friends do not pass through each other (`js/folk.js`, issue #172)

He walked straight through them: 0.001 to 0.07 between the two axes. Now each level lists who stands in his way (`folk()`: the object, a radius, a height, how far he gives way), and `Folk.part`, inside the hero's step, stops him at the surface and turns the step along it: running straight at a friend he goes round him, on the side he leans to. The friend steps aside a little (up to 0.4) and comes back; his feet walk by themselves, since the walk cycle follows how he moves. Put inside a friend (the end of a talk) he comes out at 2.6 a second, not in a jump. Where a wall leaves no room he passes as before, so nobody is ever stuck. Running into somebody, he looks surprised. Switch: `?fx=-folk`.

The big ape counts once he is free (pinned, he has his own solid); the young villain and Bowser do not: touching them is the fight's business.

`node tools/folk-check.js`: straight at every friend from eight sides on every star, never deeper than 0.05, past him within a second and a half, the step aside and back, standing beside him, coming out softly, and the old behaviour with `-folk`.

![Before, through the brother; after, round him](frames/body/friends-solid.jpg)

## The hero's body stops at a wall and slides along it (`js/walls.js`, issue #172)

A level's `query()` answers for one point, his axis, so he went into every wall up to the middle of his body (0.01 to 0.05 from the axis, and his belly reaches 0.24), and a step into it at any angle stopped him dead. `Walls.part`, inside the hero's step, asks the same question on a circle of 0.25 round him (0.4 with the dinosaur's look) and takes from the step only the part that goes into the wall. Between two walls the pushes cancel, so a passage he stands in he walks through; a gap narrower than his body stops him. The levels, their solids and `query()` did not change. Switch: `?fx=-walls`.

On star 2 the hero stands on, and is stopped by, the triangles of the drawn rock (`groundH` in `js/basalt-mines.js`): the formula put a rock wall up to 0.9 away from where it is drawn. The portal, the timber frames, the crates in the alcoves, the bumper and the fronts of the rubble stop him too. In 45 places in the mine, 96% are within 0.15 of the drawing (57% before).

`node tools/wall-check.js`: 16 walls on every star, found by a seeded search: how near they come, how far a diagonal run slides (3.1 in half a second on star 1, 0.08 before), and that he can always walk away. The "blocks the way" lines in `furnace-check.js` and `swamp-check.js` now measure the nearest he comes to the rock or the tree on the whole way: he goes round it, so the place where he ends proves nothing.

Four solids now have the shape that is drawn: the windmill's stone foot on star 1 (he stood 0.76 inside it), the cart on star 2 (a circle before, a box that turns with it now), the hollow roots on star 3 (their length and width were swapped) and the boulders on star 2. Measured by rays at 70 seeded places on each star, the drawn surface lies within 0.15 of the blocking one at 99% of them on star 1, 98% on star 4, 61% on star 3 (never more than 0.28 off) and 43% on star 2. What this does not cover: on star 2 the rough rocks at the edge of the way still block up to 0.9 before the picture or up to 0.6 inside it.

![Before, into the rock and stuck; after, round it](frames/body/walls.jpg)

## His hands on what stops him, and a heavy crate (`js/press.js`, issue #172)

When he kept walking into a wall he stood before it with his arms down. `Press.step` sees that he walks straight into something (less than about 30 degrees off) and after 0.14 s both palms go to it: each hand looks for the surface on its own with the level's `query()`, at 0.84, 0.62 or 0.42 above his feet by the height of the thing. His body leans in, his feet keep pushing and his face strains. He lets go when he turns, stops or jumps, and at once when he strikes, so the fist is free before it lands.

A thing can also give way. `Press.shove` moves a heavy one by its mass: it starts slowly, slides straight along one side and stops when he does; while it moves he bends further and does not slip off to its side. A level says what moves in `push(dt, Press)`. The crate on star 1 is the first: about 0.6 a second, on the flat ground round its place only (`CRATE_AREA`), with a scraping sound and a little dust, and it still breaks from one punch. Switch: `?fx=-press`.

`node tools/press-check.js` walks him with the real input into a crate, the brake stand, a boulder, a cracked wall and the shrine and measures the wrists against the surface; `--sheet <label>` makes this picture:

![His palms on a crate, the brake stand, a boulder, a cracked wall and the shrine](frames/press-hands.jpg)

**The brake on star 1.** The red knob is 2.75 high, above his reach, so his blow at it met the air. The stick now carries a bar at the height of his chest. When he strikes near it he steps up, both hands go to the bar and throw the lever over with it, and then let go (`takeBrake`, `pullBrake` in `js/wind-gardens.js`; `P.hold` with `lean`). From further away it is the same punch as before. The puzzle did not change.

## Things that roll (`js/loose.js`, issue #172)

Weight shows when two things of the same shape answer him differently. Straw balls on star 1, round stones on stars 2 and 4 and puffballs in the swamp lie beside the way, three or four on each star.

- **A light one** jumps away from his feet, rolls, knocks on walls and on the others, and comes to rest after 7 to 12 units. A blow sends it flying.
- **A heavy one** (mass 2 and more, a radius of 0.62) stops him. He leans on it with both hands; it starts slowly, goes where he pushes, at about a tenth of his running speed, and rolls on 0.2 to 0.4 after he stopped. He keeps to the middle of it, or walks round it as he turns.
- **A lost one** (in the lava, in the ink, or 16 from its place) shrinks and comes back to its place.

A level needs nothing: `Loose.step` runs after the hero's step and asks the level's own `query()`; `Loose.hit` is what makes a heavy one a wall for `js/walls.js` and `js/press.js`. Places, sizes and masses are in `SETS`. Cost: one instanced mesh per star, one or two draw calls, only while he is within 70 of it; a thing at rest costs one distance a step. Switch: `?fx=-loose`. Check: `node tools/loose-check.js`.

![A straw ball, a round stone in the jungle, puffballs in the swamp, a stone by the lava](frames/loose.jpg)

## The brother's tools (issue #179)

He is the one who fixes things: an open leather bag on his free side, its strap over the other shoulder, with a hammer, a wrench, a screwdriver and a folding ruler standing in it (`toolBag` in `brother()`). It is part of his hips, so it costs 582 triangles and no draw call, and he has it on every star. `brother({ hammer: true })` keeps the hammer a part of its own (one draw call): `Characters.takeHammer(obj, on, { to, w })` puts it in his fist, and `w` brings its head down on a point; with the gestures `hammer` (its own clock, `HAMMER_HITS`) and `kneel` he drives the stake on star 2.

![Luigi and his bag, from the side, the front and the back](frames/brother-tools.jpg)

## The faces of the brother and the young villain (`features()` in `js/characters.js`, issue #172)

They smiled through everything, because the brows and the mouth were part of the head. Now these are one mesh of their own (`features()`), and `drawFace` moves its vertices: the brows rise and tilt, the mouth bends and opens and slides along the skin. `FACES` in `js/characters.js` holds the feelings, with the names of the hero's faces. Where a face comes from, a later one over the ones before:

1. a gesture (`FEELS`): waving and arms up are joy, cowering and flailing fear, a heavy rock strain;
2. a cheer: joy; a start: surprise;
3. the line he is saying: its `mood`, through the bubble (`Dialogue.speaker`, `Characters.speaker`). His mouth moves while the line is typed.

The cost is one draw call for each of the two when he is on screen, and a write to the mesh only while the face changes (none at rest). Another friend built in code gets a face with a call to `features()` in his builder. The big ape and the dinosaur keep the face of their file; the mushroom friend has one of his own (below). Switch: `?fx=-face`, shared with the hero. Check: `node tools/friend-face-check.js`.

![Rest, joy, worry, fear, surprise, think, focus, strain, anger](frames/body/friends-faces.jpg)

**The mushroom friend** (`faceOfModel`, issue #174) laughed in every scene, also in the cage: his face is one piece with his head in the file. Now the same feelings move the points of his mouth, his tongue and his eyes, in the space of the model at rest: as the smile turns over the mouth closes, unless the feeling opens it, and the tops of his eyes lean in when he worries and out when he is angry. He blinks, and his mouth moves while he speaks. At rest he is exactly the file. `face` in his `rig` (`js/models.js`) says where the mouth and the eyes are; the file is untouched, there is nothing more to draw, and the mesh is written only while the face changes or blinks.

![The mushroom friend: rest, worry, fear, surprise, anger](frames/toad-faces.jpg)

## Behaviour: noticing the hero

Since 30.11.2026 (issue #29, stage 3) the characters notice the hero. `index.html` gives `Characters.look` the hero's head every frame, and each character with a head (`c.head`: the brother, the winged turtle, the mine monkey, the young villain, the big ape, the dinosaur, the swamp plant, and the head bones of the rigged models) turns it toward him when he is within 8 units (fully within 5; the big ape, twice as tall, from 1.6 times farther: `c.lookFar`): up to 0.9 rad to the side and 0.35 up or down, not over its shoulder, and back slowly when he leaves. The turn is added after the character's own head motion and taken back before it the next frame, so the two never fight. The character the player drives (`c.drive`) does not look at itself.

Measured with the hero about 34° to the side, 3 units away (angle between the head and the hero, look off → on): brother 25° → 4°, dinosaur model 25° → 5°, winged turtle 25° → 6°. With the hero 71° to the side, past the limit, about half of the angle is closed. Rotations only: draw calls and triangles unchanged.

![The brother with the look off and on: he turns his head to the hero](frames/look-at-hero.jpg)

**Waiting** (`idle(c, dt, dur)`). A character that is calm (nobody drives it, it stands still, the hero is not near) does something small every 6 to 14 seconds; the hero's approach winds it down quickly. The brother lifts his lantern with a bent elbow and looks into it (the lantern follows his hand), the mine monkey scratches its helmet when it has no stone, the young villain twirls the brush (the level only turns its x).

![At rest and waiting: the brother with his lantern, the monkey scratching, the villain twirling](frames/idle-actions.jpg)

**Cheering** (`Characters.cheer()`, called by the victory jingle in `index.html`, so every rescue, every friend freed and the win). The friends on screen (`c.friend`: the brother, the big ape, the dinosaur, the mushroom friend, and the rigged models) throw their arms up and hop for 2.4 seconds; the brother lifts his lantern over his head. An arm the level already holds up (the big ape under the beam) stays as the level has it, and the character the player drives does not cheer.

![Cheering: the brother, the mushroom friend, the dinosaur, the big ape](frames/cheer.jpg)

**Gestures** (`Characters.gesture(obj, layers)`, issue #92; the story scenes use them, see `docs/story.md`). `[[name, k], ...]`: layers blended in order, with weights the caller computes on its own clock (`gesture(obj, name, k)` puts one; null clears them). Each gesture gives the main arm (the brother's free right arm, the right arm of the others) an angle forward, an angle out and an elbow bend, and the head a nod or a tilt: `talk` (a hand rising and moving with the words), `show` (holding out what is in the hand: the brother's lantern), `wave`, `point`, `fist` (shaken up), `up` (both arms up), `wide` (open arms), `shy` (arms in, head down), `flail` (both arms windmilling, for the friends flung into space). `cower` raises the startle guard (arms before the face) for as long as it is held. The layers go over the walk cycle and the idle (a character with a gesture is not calm), under the startle, through the same parts as before: the brother's lantern follows his hand; the big ape's and the dinosaur's arms and heads move through their skeletons; the mushroom friend's model has no skeleton, so a story turns, lifts and sways his whole body instead. `Characters.look(p, story, skip)` leaves out the character `skip` (the speaker, so he does not look at himself). Rotations only: no cost.

## Installed models with a skeleton

The dinosaur's and the big ape's model files (`assets/yoshi`, `assets/dk`) are static meshes with no skeleton and no animation. Since 30.11.2026 (issue #29), `js/models.js` builds a skeleton for them when they load, and `Characters.attach` moves it with the same walk cycle as the characters built in code. The files on disk do not change, and neither do the draw calls (1 and 2) or the triangles (704 and 687).

- **How.** `rig.bones` in the model's entry in `Models.REGISTRY` places each bone in the fitted model's space (feet on y = 0, facing +Z, world units). `rig.segs` gives each bone a few segments with a radius: every vertex goes to the bone whose segment surface is nearest, and near a joint it shares its weight with the neighbouring bone, so the mesh bends instead of tearing. The mesh becomes a `SkinnedMesh` (in three r128 the material needs `skinning: true`).
- **Both** breathe while they stand (`rig.breathe`, the body bone) and nod their heads with the steps.
- **The dinosaur:** knees, arms turned down from the file's T pose (`rig.rest`), the tail and the head; hovering, landing and the walk as in the code version.
- **The big ape:** legs, arms and head. His arms follow the arms the level turns on the hidden code version (`rig.follow`, the builder marks them `userData.drives`), so he raises them to the beam on star 2 and lowers them before he walks.
- **The big ape walks on his knuckles** (issue #179). Before, his body was stiff and his feet turned through the floor. The rig now has ankles and wrists (`rig.split`: a joint is cut only among the vertices the limb already has; `rig.limbs` names them), and `plant()` in `js/characters.js` walks him like a gorilla: a foot and the fist across from it stay at the spot where they came down (`holdSpot`) while the body passes over them, then swing forward lifted; the shoulders roll and turn, the head stays level. He steps the way he really goes, also back, sideways and round on the spot, and faster than about 3.5 a second he bounds, both fists and then both feet. Same mesh, same draw call. Measured at a walk of 2.4 a second: a planted foot slides 0.07 a second, a fist 0.10 (the whole 2.4 before).
- **Hands on things** (`Characters.pose(obj, { hands, lean, drop })`): each of his fists goes to a point in the world (two-bone IK, `armTo`), the back bends from the hips, the feet stay where they are. It works on the model and on the code version; `Characters.fistAt(obj, i, out)` says where a fist is.
![The rigged models walking, the big ape holding the beam, the dinosaur with its arms down](frames/models-rigged.jpg)

- **Whole pieces** (`rig.islands`, 1.12.2026). The big ape tore when his arms went up: the bottom of each fist rests by the feet, so a few of its corners were nearer the leg segment and stayed on the ground, and the tip of the tie between the fists went to the arms, so the chest opened into a red V. With `rig.islands` (a share), a piece of the file (triangles joined by shared vertex indices) whose vertices go at least that share to one bone moves whole with it, and a point the file repeats at a seam follows the same bone, so no seam opens. The big ape uses 0.85 (since 2.12.2026, see below): it moves the fists and the feet (draw calls and triangles unchanged: 1 and 704). The dinosaur does not use it.
- **Star 4.** The code version's arms stand up by default (the beam on star 2), and the model follows them, so in the cage on star 4 the big ape stood with his arms up and walked out that way. `js/furnace-moon.js` lowers them when it builds him (`2.8`, the angle star 2 ends on).
![The big ape's model alone, arms down, half raised and up: before (left) and after (right)](frames/ape-skin-before-after.jpg)
![In the game before: holding the beam, lowering the arms, walking out, in the cage on star 4, cheering](frames/ape-before.jpg)
![The same frames after](frames/ape-after.jpg)
`node tools/ape-look.js <label>` takes these game frames (front and side of each scene).
- **Limbs that move whole** (2.12.2026). Walking, the big ape bent along his limbs instead of at the joints: the inner side of each arm, from the armpit to the wrist, went to the body (the arm segment was thinner than the arm, the torso segments wider than the torso), and the leg segment took only the shin and the foot, so the thigh stayed with the body and the leg folded in the middle of the thigh. There was no soft joint at the hips either, since the hips were not children of the body. The segments now follow the file's limbs: arms 0.33 thick from the shoulder to the wrist, legs 0.3 thick from the hip ring (y 1.2) to the feet, a narrower torso, one segment for the chest and a thin one down the front for the tie. The hips are children of the body, `rig.blend` is 0.15 (a wider soft joint) and `rig.islands` is 0.85, so the fists and feet move whole while the thighs and upper arms bend gradually at the hip and the shoulder. This also removed the web under the armpits when the arms are up.
![Walking, side view: before (top) and after; below, the same coloured by bone: before, the inner arm and the thigh are blue (body); after, each limb is one colour](frames/ape-walk-before-after.jpg)

- **The mushroom friend** (issue #174, 24.12.2026): head, arms and legs. The file is frozen in a run, so `legR` and `legL` under the hips bring both shoes flat to the floor, and `rig.whole` (a bone and the centre of a piece) keeps the vest, the trousers and the shoes whole: a texture seam does not cut a piece there, as it does with `rig.islands`. See `docs/crew.md`.
- **To rig another model:** draw its vertices coloured by bone and check that no part goes to the wrong bone (the arm that took the side of the big ape's chest was fixed by splitting the body into two segments; the segments must be as thick as the limbs, or a limb stays glued to the body along its length), then check it with every pose the levels give it (arms up, half way, down), walking, from the side, the front and the back.

## Cost

Measured with `node tools/char-frames.js` (headless, software rendering; the numbers count draw calls and triangles, not speed). "Own" is the character alone; "frame" is the whole frame from the follow camera a few units away.

| Character | Own draw calls, before → after | Own triangles, before → after | Frame triangles, before → after |
|---|---|---|---|
| Brother, star 1 (balcony) | 16 → 13 → 15 (elbows) | 1,000 → 6,716 → 6,892 | 338k → 344k |
| Brother, star 2 | 8 → 12 → 14 | 380 → 6,464 → 6,640 | 188k → 188k |
| Brother, star 3 (the player) | 5 → 9 → 11 | 276 → 6,020 → 6,196 | 293k → 299k |
| Mushroom walker | 22 → 5 | 2,760 → 3,594 | 309k → 317k |
| Winged turtle | 29 → 9 | 3,586 → 5,516 | 306k → 313k |
| Basalt beetle | 16 → 7 | 1,104 → 3,200 | 206k → 206k |
| Mine monkey | 9 → 7 → 11 (limbs) | 1,116 → 3,944 | 185k → 190k (two monkeys: 77 → 85 draw calls) |
| Young villain | 11 → 8 → 12 (limbs) → 12 (issue #88) | 1,216 → 4,758 → 5,792 | 186k → 189k → 193k |
| Ink squid | 11 → 4 | 752 → 4,712 | 302k → 310k |

With `?models=code` (installed model → code version): big ape 1 → 7 draw calls and 704 → 8,700 triangles (9 draw calls with leg joints, same triangles), dinosaur 2 → 7 and 687 → 6,574 (11 and 6,786 with knees and arms), mushroom friend 1 → 3 (6 with limbs) and 14,458 → 3,654, swamp plant 15 → 5 and 794 → 4,378.

The brother's mustache (22.11.2026) added about 540 triangles and no draw call. The busiest frame is still the balcony on star 1 at 344 thousand triangles and 170 draw calls. Draw calls went down for most characters; triangles went up by 2 to 5 thousand per character, which buys the round shapes and the faces. Frame rate on a real phone has not been measured.

The frame budget is 350 draw calls and 350 thousand triangles (`docs/performance-rules.md`).
