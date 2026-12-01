# The story scenes: the opening and the homecoming

Issue #31. Two scenes played in the game's own engine, with the game's characters and stars (not a video file): the opening, in which the young villain scatters the friends from the Home Star, and the homecoming, in which everyone flies back to it. Module: `js/story.js`. Story: `game-design/four-planets.md`.

![The opening and the homecoming](frames/story-scenes.jpg)

## The Home Star

A small planet (radius 40) at (-579, -117, 375), built only for the scenes and hidden outside them, so play frames do not change. It sits so that from the village Wind Gardens and the Basalt Mines stand about 22 degrees over the horizon, and the village faces the game's sun. One merged mesh for the ground (vertex colours: grass, darker patches, a sandy path to the door) and one for all the scenery (the house with a red roof, the lantern post, trees, rocks, flowers), plus the lamp's glow and a thin glow shell seen from space.

The scenes have their own copies of the brother, the big ape, the dinosaur, the mushroom friend and the young villain (`js/characters.js`, with the installed models where there are some, like the levels). The hero is the player's own model, moved by the scene and posed by `poseHero` in `index.html`.

## The opening (about 22 seconds)

| Time | What happens |
|---|---|
| 0 to 9 s | From space down to the village: the friends stand together by the house |
| 9 to 12 s | The young villain comes down over the house, brush raised |
| 12 to 17.5 s | He sweeps the brush, a whirl of paint wraps the friends |
| 15 to 17 s | One by one they are flung away as shooting stars: the mushroom friend and the dinosaur to the Ink Swamp, the big ape to the Basalt Mines, the brother and the hero to Wind Gardens; the young villain leaves toward the Basalt Mines |
| 17.6 to 22.4 s | The camera rides with the hero down to Wind Gardens; a fade to black over the landing, and play starts on the usual landing spot |

**Play** and **Play Again** run it; a star picked from the menu (or Shift+1..4) starts there without it.

## The homecoming (about 16 seconds)

After the young villain paints the road home on the Furnace Moon, the road shows for 2.5 seconds (`VICTORY_WAIT`), then:

| Time | What happens |
|---|---|
| 0 to 7 s | Everyone rides a rainbow trail from the Furnace Moon around Wind Gardens to the Home Star, the hero first and the young villain last; the camera rides beside them |
| 7 to 9 s | They hop off the rainbow to their places by the house |
| 8.6 to 12.5 s | They cheer (`Characters.cheer`), the hero hops, fireworks over the house |
| 12 to 16 s | The camera pulls back to space: the Home Star with the rainbow coming down to it |

Then the victory screen ("Everyone is home!"), with the last shot turning slowly behind it.

## Captions, sound and skipping

The captions use the story card of `js/drama.js` (the black bands, a small heading and a line of text) with its sound phrases, one card after another, so the card and its Skip button stay up for the whole scene (`CAPTIONS` in `js/story.js`):

| Scene | Heading | Text | Phrase | Seconds |
|---|---|---|---|---|
| Opening | The Home Star | All the friends live together on one little star. | home | 0 to 9 |
| | The young villain! | He comes down with his magic brush. | danger | 9 to 12 |
| | Scattered! | One sweep of the brush flings the friends across the galaxy. | curse | 12 to 17.6 |
| | To Wind Gardens | Find every friend, and bring them all home. | launch | 17.6 to 22.4 |
| Homecoming | The road home | Everyone rides the young villain's rainbow back to the Home Star. | launch | 0 to 7 |
| | Home at last! | All the friends are together again. | reunion | 7 to 12 |
| | The end | Everyone is home! | home | 12 to 16 |

The cheer plays the "win" phrase. With `?fx=-drama` there are no cards and phrases; the scenes still play, and a key, tap or click still skips them.

## Controls and state

- `index.html` adds the state `S.STORY`. Any key, tap or click, or the card's Skip button, skips to the end of the scene (a key or tap not in its first 0.3 s, so the tap on Play does not skip it). Shift+1..4 still jumps to a star.
- The Lantern Signal plays through both scenes. The day cycle is off (the night sky), and no star shows its detail during the scenes; Wind Gardens' detail comes back under the fade as play starts.
- `window.__dbg`: `story` (kind, playing, t), `skipStory()`, and `step(n)` drives the scenes too. `tools/harness.js` skips the opening after Play (`skipIntro`), so the other checks start on star 1 as before; `drama-check` starts with `startGame(false)`, and `sky-check` checks that Play from the keyboard starts the opening, then skips it.

## Checks and cost

`node tools/story-check.js` (23 checks; `--shots` writes `tools/out/story-*.png`): the opening starts on Play in the story card with its Skip button and no HUD, the song, the friends at their places, the young villain over the village, the friends flung one by one, the camera on the hero's way, the landing on the usual spot, the Home Star and the card gone again, Play Again, a key to skip, a star from the menu without the opening, the homecoming after the win, everyone landed by the house (the young villain too), the victory screen, Main Menu, each moment's caption, the Skip button, the budget, and no page errors.

Measured (headless Chromium, 1280x720, with the space sky of `js/cosmos.js`), draw calls / triangles: space 35/147k, village 38/223k, the young villain 57/229k, the whirl 58/229k, the scatter 63/230k, the flight 20/191k, the landing 18/188k, the rainbow 36/153k, home 53/252k, the pull back 45/69k. The worst frame is 63 draw calls and 252k triangles, within the budget (350, 350k). Play frames are unchanged: the Home Star is hidden there.

Not checked: a real phone, and a child watching it.
