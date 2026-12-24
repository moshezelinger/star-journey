# The friends take part in what happens (issue #174)

**What the player should see:** when something happens in the fight, it happens to the friends too.

`js/crew.js` gives each friend who is there feelings, a stance and a move of his own. It has no meshes. Switch: `?fx=-crew`.

## How it works

- **Feelings.** Each friend has fear and hope, 0 to 1. Fear rises while the villain winds up and strikes, when the hero is hurt, and stays higher on the last heart. Hope rises when a cage cracks, when a friend is freed and when the villain is open to a blow. How strongly depends on who he is (`NATURE`): Luigi worries, the big ape gets angry, the dinosaur is quick, the mushroom friend is the most timid.
- **A stance.** Afraid (hands under the chin, a tremble, a little lower), eager (fists up, on his toes, the ape beats his chest), or only shifting his weight.
- **A move.** Each thing that happens has its own moves for each friend (`TELLS`, what the villain is about to do; `EVENTS`, what happened). A friend never answers the same thing twice in a row with the same move, no more than two friends do the same move at once, and each starts after his own delay (0.1 to 0.4 s).
- **Eyes first.** The head goes to what matters now (the villain when he winds up, the hero when he is hurt, the sky when fire comes down), and the body turns after it. A friend who is walking or at his work keeps his body on it.

| What happens on star 4 | What they do (examples) |
|---|---|
| Bowser paws the ground | wave the hero aside, point, shake the bars, duck |
| He breathes in | cover their faces from the heat, turn away |
| He looks up and spits fire | look up at the fire, arms over their heads |
| He stamps and the ground cracks | hop from foot to foot |
| The shock wave reaches a cage | the friend in it is thrown up, when the wave is under him |
| The hero is hurt | reach out to him, a hand over the face, the ape strikes the ground |
| Bowser runs into a cage | the friend in it is thrown back, the others cheer |
| The hero draws his fist at a cracked cage | the friend inside steps back and covers his face until the blow |
| A friend is free, or Bowser is beaten | clap, jump, spin, beat the chest |
| The attack missed the hero | breathe out, a fist pulled down |
| The hero comes to a cage in a quiet moment | wave, or hold the bars and lean to him |

![Before: one stance whatever happens. After: eight moments of the fight](frames/crew-fight.jpg)

Cost over the arena: 78 draw calls and 144,659 triangles before and after, 0.01 ms a frame.

## The close-up

From the player's camera the friends in the cages are small: their bodies read, their faces do not. So when something big happens, a round picture opens under the hearts for a moment and shows one of them close up (`js/friend-view.js`, switch `?fx=-friendView`): the first time Bowser does each wind-up, when the hero is hurt, when a cage cracks, when Bowser is open to a blow. Not when the player already sees that friend well, not during a talk, and not more often than every few seconds (`CLOSE` in `js/crew.js`). It takes no touches.

It is the same friend in the same pose, drawn once more by a camera of its own: his own draw calls (2 to 15) and one disc, only while it is open. The rest of the scene and the shadows are not drawn again.

![The close-up on a computer and on a phone, wide and tall](frames/friend-view.jpg)

## They come to him

`js/mates.js` moves the friends between places and brings two characters together (switch `?fx=-mates`). On star 4:

- **Out of the cage.** The friend runs to the hero and they clap hands, then he goes to his work. If the hero is far away or runs off, he gives up after 3 seconds. The clap is real: the friend's palm goes to the meeting place (`Characters.touch`), the hero's nearer hand goes to that palm (`P.meet`, `heroMeet` in `index.html`), the hero turns to him, and there is a clap and a few sparks.
- **At his side.** A friend whose work is done stands with the hero until the last blow, each on his own side (`WHO`: side, ahead). How far forward says how he feels: afraid, he drops back behind the hero; hopeful, he steps up level with him. He lets the hero go a little way and then runs after him.
- **Out of harm's way.** He jumps over the sweep of fire and the shock wave, runs aside when the charge comes his way, and stays out of the marks where fire will fall, the ring of fire, the cages, the other friends and the camera (`keepOff` in `js/furnace-moon.js`).
- **After a wound.** The nearest one runs up and lays a hand on the hero, who looks at him and nods.
- **When a friend greets the hero** (`visit`), the hero turns his head to him.

**How they walk** follows the same feelings (`gait` in `Characters.act`): afraid, small quick steps and a bent back; hopeful, long springy ones, upright.

![Hands meet out of the cage; the four at his side](frames/mates-fight.jpg)

Cost: no meshes. With all four at the hero's side and Bowser in the picture, 71 to 74 draw calls and about 156k triangles. Check: `node tools/mates-check.js`; frames: `node tools/mates-frames.js <label>`.

## On the other stars

| Star | Who | What the player sees |
|---|---|---|
| 1 | the brother | Found on the balcony, he runs to the hero, their hands meet, and only then he jumps down to the cart (`updateRescue` in `js/wind-gardens.js`). |
| 1 | the brother on the balcony | From the moment they saw each other at the mill until the hero reaches him: he waves when the hero comes to a quiet stop below, is sorry when the wrong blade comes to rest (`wrong`), calls him when the ladder does (`open`), and worries while he climbs (`climb`). |
| 2 | the brother | The wall open, he no longer runs past the beetle: he stands beside the hero, warns him when it scrapes the ground, runs out of its line, calls him to strike when it is stuck, and claps hands when it is down. Then he runs ahead to the switch (`fightBeetle` in `js/basalt-mines.js`). If the hero goes on without a fight, so does he. At the launch pad he and the big ape shrink from the young villain's brush. |
| 3 | the mushroom friend | He gets off the raft and stays through the fight (`toadInFight` in `js/ink-swamp.js`): away from each charge, a hand on the riders after a wound (`seat`), a cheer for every mushroom. |
| 3 | the brother and the dinosaur the player moves | From the landing on: they shrink when the squid puffs up, when a plant bends and when the painted hero winds up, start when they are hurt, are glad when the squid or a plant is swallowed and when the mushroom friend is free, and sorry at a painted hut. Until the brother mounts him, the dinosaur waits and greets him. |
| 4 | the four friends at the landing | They watch from the rim: afraid when the young villain swings his brush and while his paint rolls, relieved when it rolled past, sorry when it hits the hero, glad when it flies back at him. |
| 4 | the young villain | On the slope and on his pillar he is the hero's rival (`rival` in `NATURE`): what is bad for the hero is good for him. He laughs when the hero is hurt, stamps when his paint rolls past (`missed`), is thrown when it comes back at him or when he is punched (`stung`), and is more afraid after each blow (`pain`). |

![The brother, the mushroom friend and the young villain, star by star](frames/crew-stars-fight.jpg)

Check: `node tools/crew-stars-check.js` (all four stars in a minute and a half; add numbers to run some of them; `--sheet <label>` writes the picture above).

## Adding it to a level

The level returns who is there from `crew(P)`, read every frame, or `null` when it is over:

```js
{ foe: V3, state: "snort", freed: 2, open: false, wave: { r }, waveAt: m => distance,
  members: [{ who, obj, caged, cracked, busy }] }
```

A member may also have:

- `foe`: an opponent of his own. On star 4 the friends look at the young villain while he looks at the hero.
- `self`: a character the player moves himself (star 3). His feelings show only on his arms, his head and his face (`SELF` in `js/crew.js` lists the moves that make sense for him); his body stays where the player put it. `speed` lowers his stance while he runs, and `hands: false` frees his arms for a punch or the tongue. The close-up shows him when his back is to the player.
- `view`: another line of `SIZE` in `js/friend-view.js`, for one who sits.

`state` is a key of `Crew.TELLS`, or anything else for a quiet moment. `busy` is a friend on his way or at his work. For things only the level knows it calls `Crew.event(name, who)`; `hurt` and `fall` come from `index.html` on every star.

`Crew.update` moves the whole body over the place the level gave it, and takes it back before the next frame, so the level's own numbers never change. Arms, heads and faces go through `Characters.act(obj, { layers, gaze, gazeK, face, faceK })` in `js/characters.js`; a scene's gestures (`Characters.gesture`) lie over them.

## The mushroom friend's skeleton

His file is one still pose: arms out, one leg in the air. Until this issue he slid along in that pose and smiled at everything with his arms out. `js/models.js` now builds him a skeleton, as it does for the dinosaur and the big ape (`docs/characters.md`): head, arms, legs. `legR` and `legL` stand under the hips and set both shoes flat on the floor. `rig.whole` names pieces of the file that go to one bone whole (his vest, his trousers, his shoes). The file, its draw call and its triangles are the same. His face is painted, so it still smiles: his body, his arms and his head tell what he feels.

## Checks

- `node tools/crew-check.js` (about 25 s): the pose changes within 0.6 s each time, moves do not repeat, fear and hope follow the fight, heads point at the right one, a real charge, a real wound and a real power punch reach them, a caged friend stays inside the bars.
- `node tools/crew-frames.js <label>`: a sheet of the four friends in eight moments. `--moves` draws every move of every friend (three parts in parallel with `--only=` take about a minute).
