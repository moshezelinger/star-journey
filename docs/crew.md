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

## Adding it to a level

The level returns who is there from `crew(P)`, read every frame, or `null` when it is over:

```js
{ foe: V3, state: "snort", freed: 2, open: false, wave: { r }, waveAt: m => distance,
  members: [{ who, obj, caged, cracked, busy }] }
```

`state` is a key of `Crew.TELLS`, or anything else for a quiet moment. `busy` is a friend on his way or at his work. For things only the level knows it calls `Crew.event(name, who)`; `hurt` and `fall` come from `index.html` on every star.

`Crew.update` moves the whole body over the place the level gave it, and takes it back before the next frame, so the level's own numbers never change. Arms, heads and faces go through `Characters.act(obj, { layers, gaze, gazeK, face, faceK })` in `js/characters.js`; a scene's gestures (`Characters.gesture`) lie over them.

## The mushroom friend's skeleton

His file is one still pose: arms out, one leg in the air. Until this issue he slid along in that pose and smiled at everything with his arms out. `js/models.js` now builds him a skeleton, as it does for the dinosaur and the big ape (`docs/characters.md`): head, arms, legs. `legR` and `legL` stand under the hips and set both shoes flat on the floor. `rig.whole` names pieces of the file that go to one bone whole (his vest, his trousers, his shoes). The file, its draw call and its triangles are the same. His face is painted, so it still smiles: his body, his arms and his head tell what he feels.

## Checks

- `node tools/crew-check.js` (about 25 s): the pose changes within 0.6 s each time, moves do not repeat, fear and hope follow the fight, heads point at the right one, a real charge, a real wound and a real power punch reach them, a caged friend stays inside the bars.
- `node tools/crew-frames.js <label>`: a sheet of the four friends in eight moments. `--moves` draws every move of every friend (three parts in parallel with `--only=` take about a minute).
