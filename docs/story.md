# The story scenes: the opening and the homecoming

Issue #31. Two scenes played in the game's own engine, with the game's characters and stars (not a video file): the opening, in which the young villain scatters the friends from the Home Star, and the homecoming, in which everyone flies back to it. Module: `js/story.js`. Story: `game-design/four-planets.md`.

![The opening and the homecoming](frames/story-scenes.jpg)

## The Home Star

A small planet (radius 40) at (-579, -117, 375), built only for the scenes and hidden outside them, so play frames do not change. It sits so that from the village Wind Gardens and the Basalt Mines stand about 22 degrees over the horizon, and the village faces the game's sun. One merged mesh for the ground (vertex colours: grass, darker patches, a sandy path to the door) and one for all the scenery (the house with a red roof, the lantern post, trees, rocks, flowers), plus the lamp's glow and a thin glow shell seen from space.

The scenes have their own copies of the brother, the big ape, the dinosaur, the mushroom friend and the young villain (`js/characters.js`, with the installed models where there are some, like the levels). The hero is the player's own model, moved by the scene and posed by `poseHero` in `index.html`.

## The opening (about 47 seconds)

| Time | What happens |
|---|---|
| 0 to 15 s | From space down to the village: the friends stand together by the house |
| 15 to 24.7 s | The young villain comes down over the house, brush raised |
| 24.7 to 38 s | He sweeps the brush, a whirl of paint wraps the friends |
| 30 to 38 s | One by one they are flung away as shooting stars: the mushroom friend and the dinosaur to the Ink Swamp, the big ape to the Basalt Mines, the brother and the hero to Wind Gardens; the young villain leaves toward the Basalt Mines |
| 38 to 47 s | The camera rides with the hero down to Wind Gardens; a fade to black over the landing, and play starts on the usual landing spot |

**Play** and **Play Again** run it; a star picked from the menu (or Shift+1..4) starts there without it.

## The homecoming (about 39 seconds)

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

## Controls and state

- `index.html` adds the state `S.STORY`. Any key, tap or click skips to the end of the scene (not in its first 0.3 s, so the tap on Play does not skip it). A small label says so.
- The Lantern Signal plays through both scenes. The day cycle is off (the night sky), and no star shows its detail during the scenes; Wind Gardens' detail comes back under the fade as play starts.
- `window.__dbg`: `story` (kind, playing, t), `skipStory()`, and `step(n)` drives the scenes too. `tools/harness.js` skips the opening after Play (`skipIntro`), so the other checks start on star 1 as before.

## Checks and cost

`node tools/story-check.js` (45 checks; `--shots` writes `tools/out/story-*.png`): the opening starts on Play with the skip label and no HUD, the song, the friends at their places, the young villain over the village, the friends flung one by one, the camera on the hero's way, the landing on the usual spot, the Home Star hidden again, Play Again, a key to skip, a star from the menu without the opening, the homecoming after the win, everyone landed by the house (the young villain too), the victory screen, Main Menu, the budget, and no page errors; and the speech: the brother's line typed letter by letter with sounds, the bubble just over his head, the young villain's over his, the hero's last line in full in flight, the bubble gone when play starts and when the scene is skipped, the lines starting again on Play Again, the mushroom friend speaking at home, and every voice heard without clipping; and the pace and the narrator, for each scene run frame by frame: every line said in order, each staying up fully typed for 1.2 s + 0.06 s a letter, no line while the narrator speaks, each narrator line in the story card at its moment and read aloud (through a fake `speechSynthesis`), the length of the scene, the narrator silent with Sound off and stopped by a skip.

Measured (headless Chromium, 1280x720), draw calls / triangles: space 30/144k, village 33/220k, the young villain 52/226k, the whirl 53/226k, the scatter 58/227k, the flight 15/188k, the landing 13/185k, the rainbow 31/150k, home 48/249k, the pull back 40/66k. The worst frame is 58 draw calls and 249k triangles, within the budget (350, 350k). Play frames are unchanged: the Home Star is hidden there.

Not checked: a real phone, and a child watching it.
