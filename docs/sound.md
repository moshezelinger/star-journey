# Sound and footprints (issue #34)

Moshe asked (30.11.2026) for a world that sounds and reacts like a modern game: steps, landings, rolling stones, the cart, the levers, collisions, a hit on the hero, every character by its size, and two more attacks for Bowser. Everything here is built in code: no sound files.

## The engine: `js/sfx.js`

- **One chain.** Each sound is a voice: its sources go through a distance low-pass and a stereo pan into a bus, then a compressor, then the game's master gain (the Sound button). A send from the bus feeds a reverb whose room is made in code (decaying noise that gets duller as it fades).
- **Rooms.** Each star has its own: an open meadow (star 1), a cave (star 2), a swamp forest (star 3), a crater (star 4). A level's `acoustics(pos)` can make one spot wetter: inside the mine it is a cave, outside it is almost dry. On `?q=low` there is no reverb.
- **Size.** `size` 1 is the hero. A bigger body is lower (pitch about size^-0.5), longer and louder (about size^0.75); from size 2 a sub thump, a rumble and falling grit join in, and the camera shakes a little when a big one walks close by. The characters measure their own height (`Characters.sizeOf`): the brother is about 1.1, the big ape about 2; Bowser steps at 3.5.
- **Ground.** A level's `acoustics(pos)` answers what the ground is made of: grass, dirt, rock, mud, wood, ash or water. Each has its own step: a swish for grass, a crunch for dirt, a hard click for rock, a squelch for mud, a hollow knock for planks, a soft crunch for ash, a slosh and a bubble for water. Soft ground swallows the heel thump.
- **Place.** A sound with `pos` is quieter and duller with distance from the hero and panned by the camera's right, so the stones, the cart and Bowser can be heard coming.
- **Loops.** Rolling stones, the cart, the fire breath, the shockwave, the ring of fire, the crack running through the ground and the charging fist are held: the level calls `Sfx.hold(key, kind, opts)` every frame while the thing sounds, and the loop fades out by itself when the calls stop. The cart clicks over every rail joint (1.4 units), the stones throw grit.
- **Budget.** At most 32 one-shots at once; past that the quiet ones are dropped. Noise buffers are made once. Nothing is synthesised while the sound is off.
- **The log.** `Sfx.log` keeps the last events (name, size, ground, distance, gain, impact speed, power) with a running number (`Sfx.seq`), for the tests.

## What sounds where

| Where | Sounds |
|---|---|
| The hero | a step on each foot (about 6 a second at a run), jump (a whoosh off the ground, a sparkle on the second jump), landing by the impact speed, a bump when he runs into a wall, punch swish, power punch, the charging fist hum, dash, the dinosaur's flutter and tongue |
| A hit on the hero | a body impact, a short voice and a falling two-note cue; Bowser's blows are heavier. The edges of the screen flash red |
| Star 1 | the crate breaking (wood), the walker's alert, the winged turtle's whistle as it dives and its landing, the brake lever with a long squeal while the blades slow, a deep swoosh as each blade passes the bottom and a creak of the shaft |
| Star 2 | rock breaking or bouncing a quick punch, the beetle's alert, steps and crash, the monkeys' squeaks and the stones dropping onto the track, the stones rolling with grit and breaking at the bottom, the cart rolling over the rail joints and its metal crash, the switch lever, the big ape's knocks from inside the mountain, a creak when the roof shakes |
| Star 3 | the bridge breaking into the river, the fist stuck in a trunk, the squid's spit, the snapping plant, a wrong hut |
| Star 4 | Bowser's steps (heavy, with a scorched print), his snort before a charge, the roar, the breath in before the fire, the fire breath where it burns, the slam and the shockwave coming closer, the cages cracking and breaking, the ring of fire, and the two new attacks |

## The world around (improvement, `updateAmbience` in `index.html`)

Quiet under the music: one held bed per star and now and then a placed one-shot a few units from the hero. Star 1: wind over the meadow that swells with the shared wind strength. Star 2: wind in the jungle; inside the mountain a low hum and drops of water (`drip`) in the cave's echo. Star 3: a soft bubbling, and frogs (`croak`). Star 4: the lava rumbling, and bubbles of lava bursting (`pop`).

A fall into the lava (star 4) or a paint pool (star 3) splashes before the hero goes back to the flag: a hiss and crackle in the lava.

## Bowser's two new attacks (`js/furnace-moon.js`)

His order is now charge, fire breath, charge, **fire rain**, charge, slam, charge, **fissure stomp**: a charge still comes between every two other attacks, because only his charge cracks a cage. The last round is unchanged (only slams).

- **Fire rain** (`RAIN`): he rears back and spits fireballs into the sky. Glowing circles mark where they will land, the first one under the hero; the balls whistle down 1.25 s later, one after another, and burst. Leave the circles. 4 balls, one more for each friend freed (up to 8).
- **Fissure stomp** (`QUAKE`): he rocks onto one foot and stamps, three times. Each stamp sends a glowing crack toward where the hero stood, and lava jets burst along it, too tall to jump. One step aside after each stamp is enough.
- Each attack ends when its last fireball has landed or its last jet has sunk, so attacks never overlap. Both stop at a respawn and when he is beaten.

## Footprints: `js/footprints.js`

The hero leaves prints on grass, dirt, mud and ash (not on rock, wood or water); a landing leaves both feet at once, darker the harder it was. They fade after 6 to 10 seconds. The character the player drives on star 3 and the big characters leave them too; Bowser's are big and scorched. One instanced mesh of 64 prints, one draw call; `?fx=-prints` turns them off.

## Cost (headless SwiftShader, draw calls and triangles)

| Spot | Before | After |
|---|---|---|
| Star 1 after a walk | 270 / 318.7k | 269 / 314.1k |
| Star 2 in the mine | 76 / 192.4k | 73 / 190.8k |
| Star 3 | 137 / 307.6k | 138 / 307.0k |
| Star 4 shore | 37 / 120.7k | 38 / 119.6k |
| Star 4 fight, worst moment of the fire rain | 83 | 100 |
| Star 4 fight, worst moment of the fissure stomp | 86 | 93 |

The lava jets are one instanced mesh. The small differences in the first rows come from the camera, not from the change.

## Tests and tools

- `node tools/sound-check.js` (35 checks): every recipe rendered without a speaker (not silent, never clipping), bigger steps louder and lower, harder landings louder, the seven grounds apart in six octave bands; in the game the right ground on each star, jump and landing, a wall bump, the hit and the red edge, footprints that fade, the stones' rumble and grit, the cart's rails, the switch, the friends' sizes, Bowser's steps, the wind, the cave's hum and drops, frogs and lava, a fall into the lava, and each new attack against a hero who stays and one who dodges.
- `node tools/fx-frames.js` draws `docs/frames/sound-and-attacks.jpg`. `node tools/walk-perf.js` counts draw calls on each star after a walk.
- **`tools/soundboard.html`**: every sound on a button, with size, ground, room and fall speed. Open it from the repository's address (for example `.../tools/soundboard.html` next to the game).

![Footprints, the fire rain, the fissure stomp and a hit](frames/sound-and-attacks.jpg)

Not checked: how it sounds to a person, on a phone speaker, against the music, and with a child playing.
