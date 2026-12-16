# Ink Swamp: star 3 (issue #20)

Ink Swamp replaces the old "Tiny Moon" as the third star. Story: `game-design/four-planets.md`. The young villain's paint hit the hero on the flight from star 2 (`updateAmbush` in `index.html`), so here the player plays his brother: first on foot, then riding the dinosaur. Module: `js/ink-swamp.js`, plugged in through the `LEVELS` table like stars 1 and 2.

## Route (arc length `s` from the landing)

| s | What | Teaches |
|---|---|---|
| 0 | Landing. Mario stumbles, tries to wipe off the paint, stops recognizing Luigi and runs into the swamp. Purple footprints appear as he leaves | Who you are now, what to follow |
| 8 | The dinosaur sniffs the trail; walking up to him mounts him | |
| 14..24 | Hollow roots with a coin behind each | The tongue |
| 27..39 | First paint pool, 12 wide (a single jump falls in) | Jump, then flutter |
| 43..63 | Ink lake with four stepping stones; an ink squid puffs up, then spits on the stone ahead, which sinks for 3.5 s | Wait, or tongue the squid |
| 66..84 | Mushroom grove with two piranha plants. Across the river the hero smashes a bridge with his power punch | The stem bends back before the bite |
| 93..99 | The pond. Three huts painted on trunks beyond it; only the real one's light is reflected in the water. The tongue pulls a lever from the bank. A fake loses its paint; the real one opens and the mushroom friend comes out. He explains the mushroom and the ferry in two short lines; the coin reminder remains available afterwards | Look at the reflection |
| 104..122 | Coins between and on top of roots | The ferry needs 10 |
| 124..148 | The ferry over the ink lake (10 coins collected in this star) | |
| 150..176 | The mushroom bed and three trunks. Lure the painted hero into a trunk and feed him a glowing mushroom while his fist is stuck. The first mushroom knocks him down for ten seconds. He gets up angry and grows to three metres in world scale. He charges at 7.5 units a second, the giant at 11.5. His next charges are wider and faster, and he pulls his fist free sooner. Two more mushrooms lift the spell and restore his normal height | Use the glowing fist as the cue to dodge sideways |
| 181 | The gate to the last planet | |

Checkpoints: `landing` 0, `roots` 12, `lake` 41, `grove` 65, `pond` 87, `coins` 103, `bed` 150 (after the ferry). Falling into paint returns to the last one.

The flight camera moves in while Bowser Jr. raises his brush and throws the paint. The 10-second landing scene then shows the cause through Luigi's first line, including when the player picks star 3 from the menu. The world pauses for the conversation and resumes as Luigi, facing the trail. Escape or the on-screen skip button hands back control. Reduced motion keeps the dialogue and poses while holding the close-up distance and keeping the standard flight camera.

## Controls on this star

- **Avatar:** a level can return the player's look (`avatar()`); `index.html` hides the hero's model and shows it instead. Here: the brother on foot, then the brother on the dinosaur.
- **Flutter** (`TUNE.flutter`): while riding, the second press of jump in the air gives a small hop, and holding the button cancels most of the gravity for up to 1 s. Keyboard Space now also tracks being held.
- **Tongue:** the punch button while riding. No lunge. It grabs the closest thing along its line within 8.5 units (enough to reach the levers from the pond's bank): coins, levers, mushrooms, the squid, a piranha plant whose head is stuck, or feeds the hero when holding a mushroom.
- The power punch is only for the hero himself; it is off while the brother plays.

## Characters

The brother (the player here, with a walk cycle, a jump pose and a punch driven by `Characters.drive` in `index.html`; he sits astride the dinosaur when mounted) and the ink squid (indigo mantle, glowing spots, eight pulsing tentacles) are built in `js/characters.js` (`docs/characters.md`). The dinosaur, the mushroom friend and the swamp plant also have code versions (a teal dinosaur with orange back plates and a saddle; a small friend under a blue cap with glowing spots; a flytrap with two jaws and eyes on stalks, stars when its head is stuck), shown with `?models=code`. By default these three show the installed models (CC-BY 4.0, source and licence checked on Sketchfab, files from public copies on GitHub with the original `license.txt`): "DS DSi - Super Mario 64 DS - Yoshi" by DokigerElRojito (687 triangles), "TOAD" by ijosephpinta (14,458), "Piranha Plant" by Marcus Vinicius (794). The painted hero uses the player's own model, tinted purple by how much paint is left. The file has no animation and loads in a T pose, so `poseMario` in `js/ink-swamp.js` poses its bones every frame with the player's numbers from `index.html`: arms hanging at rest, legs and arms swinging with the speed the level moves him at, and the right arm out in front while his fist glows and while it is stuck in a trunk. The glow follows that hand.

## Coins

Coins collected here count toward the ferry (10 needed) and are also added to `P.coins`, which carries across the stars; the fare is taken from it. Every 10 coins still gives a heart back.

## Music

"Glowing Mushroom" (`assets/music/glowing-mushroom.mp3`, 3:20, Moshe's Suno track) plays while the hero is on star 3: `mushroom` in `js/music.js`, picked for the `swamp` theme by `STAR_MUSIC` in `index.html`. Volume 0.5; the arpeggio waits while it plays.

## Performance

Headless Chromium, software rendering: landing 160 draw calls and 305 thousand triangles, lake 152 / 304 thousand, pond 80 / 183 thousand, arena 35 / 178 thousand. Mushroom caps were reduced from 10x6 to 8x3 segments to get there (they were 346 thousand). `?fx=-jungle` turns the trees and mushrooms off. Trees within reach of the walkable belt have a round trunk collider (in buckets along `s`), so the dinosaur no longer walks through them; trees right next to a coin get none.

## Tests

`node tools/swamp-check.js` covers the route from landing to the gate. The fight checks all three mushrooms, a ten-second knockdown, the giant's height and camera framing, the faster charge, and the return to normal size. `--shots` writes `tools/out/swamp-*.png`, adds a frame halfway through the growth, and reads the draw calls and triangles while he is down, growing and giant (`docs/frames/swamp-giant-rise.jpg`: 113, 114 and 114 calls, about 218k triangles each, headless SwiftShader, 1280x720). `__dbg.goTo(2)` lands on star 3.

Not tested: real devices, touch, frame rate, a child.

## Open questions for Moshe

- Should the brother be able to play on foot longer, or is mounting the dinosaur right at the start fine?
- In the story the fight has the brother stand before a trunk; here the hero aims at where the brother stands when he winds up. Is the timing (1.1 s wind-up) right for ages 7 to 8?
