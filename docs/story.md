# The story scenes: the opening and the homecoming

Issue #31. Two scenes played in the game's own engine, with the game's characters and stars (not a video file): the opening, in which the young villain scatters the friends from the Home Star, and the homecoming, in which everyone flies back to it. Module: `js/story.js`. Story: `game-design/four-planets.md`.

![The opening and the homecoming](frames/story-scenes.jpg)

## The Home Star

A small planet (radius 40) at (-579, -117, 375), built only for the scenes and hidden outside them, so play frames do not change. It sits so that from the village Wind Gardens and the Basalt Mines stand about 22 degrees over the horizon, and the village faces the game's sun. One merged mesh for the ground (vertex colours: grass, darker patches, a sandy path to the door) and one for all the scenery (the house with a red roof, the lantern post, trees, rocks, flowers), plus the lamp's glow and a thin glow shell seen from space.

### Mushrooms, Toad houses and the castle (Moshe, 3.12.2026)

"Fill the Home Star with mushrooms half a body high, a body high and twice a body high. Add the princess Peach's castle." Then: "Add six Toad houses, mushroom houses. The castle and the mushroom houses should be ready GLB models."

- **Mushrooms** in three heights, from the hero's height (1.55, so about 0.8, 1.6 and 3.2): mostly red caps, some yellow, blue and green, all with white spots. About 150 of them, in the village and over the whole star, kept off the path, the house, the friends' places, the paint whirl, the camera's side, the rainbow's landing, the castle and the houses. Built in code and merged into the scenery mesh: no draw calls of their own.
- **The castle**: "Peach Castle" by mStuff (CC-BY-NC-4.0, non-commercial only, which fits the fan-project notice), 14 units high, behind the village on the left, its stained-glass window turned to the village. Only the castle and its windows were kept from the file (no garden, trees or sky sphere), textures at 1024 px: 13.7k triangles, 2 draw calls, 2.7 MB.
- **Six Toad houses**: "Mushroom House" by nickheitzman (CC-BY-4.0), simplified to 6.3k triangles with textures at 256 px (1.3 MB). The file is loaded once and the six houses are instances of it, so they cost 17 draw calls together, not 102.
- Both are registered in `js/models.js` (`castle`, `toadhouse`) and loaded like the characters. Their stand-ins are built in code (a castle with red roofs and a pink window, and a big mushroom with a door), shown with `?models=code` or if a file fails to load.

### Giant mushrooms and branching pipes (Moshe, 5.12.2026)

"Give the Home Star its own very different topography too: giant mushrooms and giant branching pipes the characters can walk through. It could become a future map, if I choose to, later on." Then, after the first pass (Moshe, 6.12.2026): "One mushroom was too big, shrink it a quarter. The pipes' inner width should be Mario's own body. More pipes, and a design so the star is not only green, as interesting as the other stars but still its own: hills and valleys, and winding pipes mixed with the branching ones, among the mushrooms." All built in code, in the far side's open ground, away from the village, the path, the castle and the Toad houses:

- **Giant mushrooms**: the same three-height loop (above) rarely scales one up (about 3.15x, roughly 4 to 10 units tall), only away from the village. On today's seed that gives two or three towering mushrooms among the ordinary ones.
- **Giant pipes**: two kinds, scattered among the mushrooms rather than at fixed spots — a trunk splitting into two or three tilted branches, and a winding tunnel that dips back into the ground — every mouth open (no caps), so a character could walk through. The inner radius is 0.46, Mario's own half-width (the clearance index.html already gives him elsewhere, e.g. `camPullIn`'s 0.45), not a giant's girth: the "giant" is in how tall and how many, not how wide. On today's seed, 9 of them.
- **Hills and valleys**: the ground itself now rises and dips on the far side (none within 16 units of the village, full height past 24), tinted rocky brown on the hills and marshy blue-green in the valleys, so the star reads as its own place rather than a flat green ball — close to the other stars' variety, without borrowing their biomes.

All of it merges into the same two static meshes (ground, scenery): no extra draw calls, and well inside the 350k triangle budget (measured with `tools/story-check.js`). Nothing walks through any of it today — the Home Star has no route or collision, only the opening and the homecoming fly past it. This is topography only, kept as a start if a future star is ever built here.

A third pass (Moshe, 6.12.2026): "Add more features, the star still looks plain and uniformly green. The pipes and mushrooms should be spread more broadly." The earlier scatter placed everything through `dirAt(x,z)`, a flat tangent-plane projection valid only within about 56 degrees of the village's pole, so mushrooms and pipes never reached roughly three quarters of the sphere's surface, however many were placed. A new `dirAtAngle(theta,phi)` gives any true spherical direction, and the scatter loops for the far mushrooms and the pipes now sample it directly (polar angle 21 to 135 degrees, about three quarters of the whole sphere), instead of a flat x,z pair. `piece()`, `pipePiece()`, `tree()`, `mushroom()`, `branchPipe()` and `windingPipe()` all take either an (x,z) pair, for the near ground around the village, or a direction vector for the far scatter, and place and orient themselves accordingly either way. The far-mushroom cap rose from 150 to 260 and the pipe target from 9 to 22, so the wider ground actually gets filled rather than left empty.

A fourth pass (Moshe, 6.12.2026): "Add a winding river." A single blue tube (`buildRiver` in `buildScenery`), its waypoints the same true spherical directions as the far mushrooms and pipes (`dirAtAngle`), winding across the far side's valleys; at each waypoint it sits a little below `terrainH`'s own ground height, so it reads as a bed cut into the land rather than a pipe laid on top. It merges into the same static scenery mesh as everything else: no extra draw call, and the triangle count only rose to 345,719 of the 350k budget.

The scenes have their own copies of the brother, the big ape, the dinosaur, the mushroom friend and the young villain (`js/characters.js`, with the installed models where there are some, like the levels). The hero is the player's own model, moved by the scene and posed by `poseHero` in `index.html`.

## The opening (about 47 seconds, plus the reader's pauses)

| Time | What happens |
|---|---|
| 0 to 15 s | From space down to the village: the friends stand together by the house |
| 15 to 24.7 s | The young villain comes down over the house, brush raised |
| 24.7 to 38 s | He sweeps the brush, a whirl of paint wraps the friends |
| 30 to 38 s | One by one they are flung away as shooting stars: the mushroom friend and the dinosaur to the Ink Swamp, the big ape to the Basalt Mines, the brother and the hero to Wind Gardens; the young villain leaves toward the Basalt Mines |
| 38 to 47 s | The camera rides with the hero down to Wind Gardens; a fade to black over the landing, and play starts on the usual landing spot |

**Play** and **Play Again** run it; a star picked from the menu (or Shift+1..4) starts there without it.

## The homecoming (about 39 seconds, plus the reader's pauses)

After the young villain paints the road home on the Furnace Moon, the road shows for 2.5 seconds (`VICTORY_WAIT`), then:

| Time | What happens |
|---|---|
| 0 to 14.5 s | Everyone rides a rainbow trail from the Furnace Moon around Wind Gardens to the Home Star, the hero first and the young villain last; the camera rides beside them |
| 14.5 to 16.8 s | They hop off the rainbow to their places by the house |
| 16.8 to 31.9 s | They cheer (`Characters.cheer`), the hero hops, fireworks over the house |
| 31.9 to 38.6 s | The camera pulls back to space: the Home Star with the rainbow coming down to it |

Then the victory screen ("Everyone is home!"), with the last shot turning slowly behind it.

## The pace and the narrator (Moshe, 1.12.2026)

"The scenes are too fast, and the captions too; slower, so there is time to read. There was no narration." The times in the tables are real seconds. The scene code keeps its own times (script seconds); the scene clock runs through `PACE` in `js/story.js`, a map from real to script seconds that lingers where there is something to read, so the flights stay smooth and only the talking parts stretch.

- **Time to read.** The bubbles type at 0.7 of each voice's speed (`TYPE_PACE` in `js/dialogue.js`), and a finished line stays up 1.6 s + 0.08 s a letter (2.6 to 6 s) unless the next line comes. The lines are laid out so each one, once typed, stays at least 1.2 s + 0.06 s a letter before the next. Measured: 1.7 to 4.6 s per line; on the old timing every one of the 16 lines was shorter than that, most under a second.
- **The narrator.** Five sentences, in the story card of `js/drama.js` (without its music phrase) and read aloud by the browser's own speech (`speechSynthesis`, an English voice at rate 0.85, no files). No character line starts while the narrator speaks. The voice is silent with Sound off, stops on a skip, and the music goes softer under it. Play unlocks speech from its tap, since phones speak only after one. Where the browser has no speech, the card still shows.

| Scene | Seconds | Card heading | The narrator says |
|---|---|---|---|
| Opening | 0.4 | The Home Star | Once, all the friends lived together on one little star. |
| | 15 | The young villain | Then the young villain came! |
| | 43.2 | To Wind Gardens | Each friend landed on a different star. |
| Homecoming | 0.3 | The road home | The young villain painted a rainbow road home. |
| | 31.9 | The end | And all the friends lived together again, on their little Home Star. |

The narrator's voice changes from one device to another (the voices the browser has); this was not heard on a real phone.

## Next, and a voice for each speaker (Moshe, 2.12.2026)

"A button to go on to the next text, so we do not miss parts while reading"; "I did not hear the speech, really a sound of each character".

- **Next.** The lines and the narrator's sentences are one list of beats (`beatsOf` in `js/story.js`). When a beat is typed in full and its voice has finished, the **Next ▶** button shows (bottom right, over the story card; the card's text keeps room for it). Until it is pressed the scene clock stops at the time of the next beat, or at the end of the scene: nothing new comes before the reader is ready, and the characters keep breathing and blinking. Next while a line is still typed shows the whole line at once. A bubble stays up until Next (`keep` and `release` in `js/dialogue.js`).
- **Keys and taps.** In a scene a tap anywhere, Space, Enter or the right arrow is Next. Escape or the **Skip scene** button (top right) skips the whole scene. Before, any key or tap skipped it, so a child could lose the scene by mistake.
- **The voices.** Every line is said aloud by the browser's own speech (`speechSynthesis`, no files), each speaker at his own pitch and speed (`VOICE` in `js/story.js`):

| Speaker | Pitch | Speed |
|---|---|---|
| Narrator | 1.0 | 0.85 |
| The hero | 1.15 | 1.0 |
| The brother | 0.85 | 0.92 |
| The mushroom friend | 1.85 | 1.15 |
| The dinosaur | 2.0 | 1.25 |
| The big ape | 0.3 | 0.8 |
| The young villain | 1.45 | 1.1 |

  With a speaking voice the typing beeps stay quiet; where the browser cannot speak, the beeps of `js/dialogue.js` are the voices, as before. The voices are silent with Sound off, stop on Next and on a skip, and the music goes softer under them. A voice that never reports its end (a phone that blocks speech) counts as finished after an estimate of its length, on a clock that keeps running while the scene waits, so Next always comes.
- **Why the beeps were not heard** (not checked): they are Web Audio. On an iPhone with the silent switch on, Web Audio is muted while the music (an audio element) still plays. They are also short and soft under the music.

## Who says what (issue #32)

Each scene has its lines in `LINES` in `js/story.js`: the time, the speaker and a short line (most of five words or fewer, the longest eight, so a child can read it as it is typed). `js/dialogue.js` shows them: one comic bubble over the speaker's head, with his name on a coloured tag, the line typed letter by letter (short stops at punctuation), and a sound in his voice for each letter. A new line replaces the last one; skipping a scene removes the bubble. The schedule leaves every line typed in full and time to read it before the next one starts (see the pace above).

![The speech bubbles](frames/speech-bubbles.jpg)

| Opening | Who | Line |
|---|---|---|
| 5.5 s | Luigi | Look, bro! The lantern works! |
| 10.5 s | Mario | Our little star is the best! |
| 17.8 s | Yoshi | Yoshi?! |
| 20.3 s | Young Villain | Too happy! Way too happy! |
| 24.7 s | Young Villain | One sweep of my brush... |
| 29.0 s | Toad | Whoa! It's pulling me! |
| 32.9 s | DK | Ooh-ooh! |
| 35.4 s | Luigi | Mariooo! |
| 37.8 s | Mario | I'll find you all and bring you home! |

| Homecoming | Who | Line |
|---|---|---|
| 4.5 s | Mario | Follow the rainbow, everybody! |
| 9.3 s | Luigi | Wheee! A rainbow slide! |
| 13.5 s | Yoshi | Yoshi! Yoshi! |
| 16.8 s | Toad | We're home! We're really home! |
| 21.5 s | DK | Banana party! |
| 24.6 s | Young Villain | Can I stay too? |
| 27.7 s | Mario | Of course! Welcome home. |

**The voices** are made in the browser with WebAudio, with no sound files and no server: for each letter a short buzz shaped by two filters into the colour of the vowel (a, e, i, o, u), a hiss for s, z, f, h and the like, and a pitch line that falls across a statement and rises at a question. Each character has his own voice in `VOICES` (`js/dialogue.js`): pitch, tone, typing speed, how the pitch jumps and slides, a wobble for Luigi, a growl under DK. They are original voices, not recordings or copies of anyone's voice. They go through `Audio.master`, so the sound button mutes them.

The bubble is HTML over the canvas (`#speech`, under the fade), so it adds no draw calls or triangles. It stays inside the screen; when the speaker is out of sight it keeps its place and loses its tail.

## Gestures and behaviour (issue #92)

In both scenes the characters act, not only stand: the speaker talks with his hands, the others turn round to him, everyone starts and looks up when the young villain comes down, they hold their arms before their faces in the whirl of paint, the friends flail as they are flung, and the hero flies off with a fist forward. In the homecoming the hero waves "follow the rainbow", the brother throws his arms up on the slide, the mushroom friend hops, the young villain asks shyly, the hero opens his arms to him, and everyone waves as the camera pulls away.

- **`ACTS`** (`js/story.js`, next to `LINES`, on the same real clock): `[seconds, who, gesture, duration, face]`, where `face` turns him toward another character while it lasts. `plan()` builds each character's layers every frame, the later over the earlier: talking with the hands for every line (unless an act of his starts with it), what follows the scene's events (the young villain over the village, the whirl, riding the rainbow, the goodbye wave from `WAVE_AT`), listening (the others standing by turn half round to the speaker), the acts, and flailing or flying when flung.
- **Arms and heads**: `Characters.gesture(obj, layers)` (`js/characters.js`): talk, show, wave, point, fist, up, wide, shy, flail, cower (a `look` layer only turns the body toward someone). They blend over the walk cycle through the parts each character already moves; a startle still wins over them. The heads turn to whoever speaks (`Story.lookPoint`), the speaker himself excepted (`Story.lookSkip`).
- **The hero**: `P.gesture` read at the end of `poseHero` (`index.html`, `HERO_GESTURES`): wave, point, talk, fist, up, wide, fly, brace, cower. Each aims the upper arm at a direction in the hero's frame and bends the elbow; play clears it every frame.
- **The whole body**: `BODY` lifts, leans and sways each character's body pivot (`bodies`, a group between the scene and the model, so the scene's own placing is untouched). The mushroom friend's model has a skeleton since 6.12.2026 (`docs/characters.md`), so his arms move with the others' (he jumps with both arms up in the opening and at "We're home!").
- **The flights between stars**: `poseFlight` (`index.html`, from `updateTransition`). Before, `poseHero` was not called in flight and the hero froze in whatever step he launched from. Now he lifts a fist at the launch, lies forward with a fist ahead on the way, brings his feet down with his arms out from 1.9 to 1.25 radii of the next star, and flinches with his hands before his face when the young villain's paint hits him in the ambush.
- Fixed on the way: the hero's hop when the mushroom friend says "We're home!" was overwritten by `poseHero` every frame; the lift is now applied after it.

**The improvements before the merge** (5 and 6.12.2026, issue #92, one commit each):
- **"Banana party!"**: the big ape beats his chest with both fists in turn (`drum`).
- **The ambush**: after the paint hits, the hero wipes it off his face, his right hand going from side to side before it (`wipe`).
- **"Mariooo!"**: the brothers are flung on paths that pass close for a moment (`MEET`, `MEET_END`): the brother flies beside the hero, both reaching out (`reach`), then they drift apart and the brother's comet goes on alone.
- **The high five at home** (`FIVE`, real seconds 19 to 21.2): the brothers turn to each other, step closer, slap right hands at 19.95 (the hero, the shorter, jumps to it; a sparkle and a click), and step back before "Banana party!".
- **Mouths**: the brother's and the young villain's mouths open and shut with the letters of their lines as the bubble types them (a vowel opens wide, a consonant a little, a stop shuts it; `Dialogue.speaking`, `Characters.mouth`). The mouth is hidden while shut. It follows the typing, not the browser's voice.
- **Arriving on a star**: when the hero lands (after a flight, or after the opening), he looks to both sides and raises a fist (`arrivalAct()` in `index.html`, 1.85 s). Moving, jumping or punching ends it at once. A star with a landing scene of its own (star 3, `level.arrival`) keeps it, without the look around.
- **The short scenes inside the levels**: `playScene(id, { act: { hero, friend: [object, gesture] } })` gives the hero and the friend in a level scene a gesture for as long as it plays. Star 1, the brother found: the hero waves back. Star 2 has no such scene any more: since #129 the big ape's rescue is its own animation (he breaks the rubble and calls the hero), so the branch's chest beat there was left out in the merge (8.12.2026). Star 4, a cage bursts: the freed friend turns to the hero and does his gesture (`FREE_GESTURE`: the brother waves, the dinosaur raises his arms, the ape beats his chest, the mushroom friend waves) while the hero raises a fist. The hero's gesture in the arrival and in these scenes runs through `P.act` (a clock, an end, and the layers for each moment).
- **The mushroom friend's skeleton**: see `docs/characters.md`. He jumps with his arms up, guards, flails and waves like the others.

`node tools/gesture-check.js` (36 checks; `--shots` writes `tools/out/gesture-*.png`): the friends at rest before the first line; the mushroom friend's arms up as he jumps; in each scene every speaker moving out of his rest pose within a second of his line and at least two listeners turning their heads to him; the mouths moving only while their owners speak; the start at the young villain, the heads turning up to him, the mushroom friend turning his whole body; the arms before the faces in the whirl; a flung friend's arms moving all the way; the brothers meeting in the air and drifting apart; the hero flying down to Wind Gardens with a fist ahead, looking around when play starts and then carrying no gesture; the high five and the step back; the big ape drumming; "Welcome home" with open arms toward the young villain; everyone waving at the end; in the flights the fist at the launch, the fist ahead midway, the feet down near the next star, the pose changing along the way, the look around and the fist on landing, standing and walking after it, moving ending it, the flinch and the wipe in the ambush; and the two level scenes, with nothing left after them.

![Gestures in the scenes: the hero's open arms, the start at the young villain, the whirl, waving on the rainbow, "Can I stay too?", "Welcome home"](frames/gestures.jpg)

**The video** `docs/video/gestures.mp4` (silent, 960x540, 30 fps): the opening, the flight out of star 2 with the ambush through the game's camera and then again from a camera close to the hero (labelled on screen, the game's camera is too far to see his arms), and the homecoming. The repository keeps the video made on 5.12; `tools/gesture-video.js` can now also film the level scenes at half speed (labelled; the brother found from a close camera, since the game's shot is wide), but that newer, larger video (13.7 MB) was not added. `node tools/gesture-video.js` captures it from the game on Playwright's fake clock (`H.open({ clock: true })`), so each frame is 1/30 s of the game however slowly the software renderer draws it; Next is pressed 0.8 s after each line has been read. About 15 minutes; `--quick` films the first 12 s of each part.

## Controls and state

- `index.html` adds the state `S.STORY`. A tap, Space, Enter or the right arrow is Next; Escape or the Skip scene button skips to the end of the scene.
- The Lantern Signal plays through both scenes. The day cycle is off (the night sky), and no star shows its detail during the scenes; Wind Gardens' detail comes back under the fade as play starts.
- `window.__dbg`: `story` (kind, playing, t), `skipStory()`, and `step(n)` drives the scenes too. `tools/harness.js` skips the opening after Play (`skipIntro`), so the other checks start on star 1 as before.

## Checks and cost

All Home Star scenery uses the shared grain and relief system (issue #130):
`Grain.apply` on the ground, and `Grain.surface` on bark, foliage, rocks, flowers,
mushrooms, pipes and buildings. Static pieces stay merged by surface profile.
The loaded castle and instanced Toad houses receive cloned grain materials that
keep their original texture maps; the code stand-ins receive grain too. Imported
materials sample world coordinates, including each instance's transform, so their
source-model scales do not change the size of the grain. Water and the lantern's
unlit glow keep their existing surfaces.

The effect respects `?fx=-grain,-sceneryGrain,-relief`, the grain tuning sliders and
quality tiers. There is no new geometry or texture. Headless Chromium at 1280×720,
compared with main `f0e980e` using the same cameras and loaded models:

| View | Draw calls, before → after | Rendered triangles, before → after |
|---|---:|---:|
| Village | 56 → 61 | 314,727 → 313,767 |
| Trees / castle | 40 → 45 | 293,461 → 292,501 |
| Houses | 38 → 43 | 253,505 → 252,545 |
| Space | 52 → 58 | 238,175 → 238,175 |

The smaller surface groups can be culled independently, hence fewer rendered
triangles in some close views; the scene geometry itself is unchanged. Loaded
models and `?models=code` were photographed with no page or shader errors.
Real-device performance has not been measured.

![Home Star scenery, main before and all surfaces after](frames/home-star-scenery-before-after.jpg)

`node tools/story-check.js` (51 checks; `--shots` writes `tools/out/story-*.png`): the opening starts on Play with the skip label and no HUD, the song, the friends at their places, the young villain over the village, the friends flung one by one, the camera on the hero's way, the landing on the usual spot, the Home Star hidden again, Play Again, Escape to skip, a star from the menu without the opening, the homecoming after the win, everyone landed by the house (the young villain too), the victory screen, Main Menu, the budget, and no page errors; and the speech: the brother's line typed letter by letter with sounds, the bubble just over his head, the young villain's over his, the hero's last line in full in flight, the bubble gone when play starts and when the scene is skipped, the lines starting again on Play Again, the mushroom friend speaking at home, and every voice heard without clipping; and Next and the voices, for each scene run frame by frame with a fake `speechSynthesis`: every text in order, the scene waiting at each one for Next with the button showing (8 s without pressing, nothing new comes), each text said in its speaker's pitch and speed, each narrator sentence in the story card, no typing beeps under a voice, the scene ending after the last Next; each speaker's voice different, Next during the typing showing the whole line, the Next button inside the screen and big enough to tap, a tap being Next and not a skip, the Skip button, a voice that never reports its end not freezing the scene, no voice with Sound off, and a skip stopping the voice. The typing beeps are checked in a first run without speech.

Measured (headless Chromium, 1280x720), draw calls / triangles: space 30/144k, village 33/220k, the young villain 52/226k, the whirl 53/226k, the scatter 58/227k, the flight 15/188k, the landing 13/185k, the rainbow 31/150k, home 48/249k, the pull back 40/66k. The worst frame is 58 draw calls and 249k triangles, within the budget (350, 350k).

With the mushrooms, the Toad houses and the castle (3.12.2026): space 54/215k, village 57/290k, the young villain 75/297k, the whirl 75/297k, the scatter 77/298k, the flight 37/229k, the landing 35/226k, the rainbow 55/221k, home 72/320k, the pull back 64/137k. The worst frame is 77 draw calls and 320k triangles, still within the budget, but with only 30k triangles to spare. Play frames are unchanged: the Home Star is hidden there.

Not checked: a real phone, and a child watching it.
