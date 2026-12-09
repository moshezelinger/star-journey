# Ability coins on Wind Gardens (issue #114)

Moshe decided (9.12.2026): the combos are for every star, and the player earns them on the first star by walking around it, before the double jump that crosses the bridge. Five coins in a zone show a big coin of the new ability there. The zones are spread in the mountains and the other lands of the star; the walk to them should be reasonable, and not through land that is too empty.

The question this answers: does the player leave the route to discover the star, the dunes, the hills, the lake and the waterfall, and come back with abilities that stay with him on every star?

## What the player meets

- On landing, a column of light stands over the oasis in the dunes (orange, on the left) and one over the lake under the waterfall (violet, on the right). A hint card says what they mark.
- In each zone, five gold coins, each one in sight of the one before (at most 25 units apart), the first 20 units off the route. Near a zone the HUD counts them: "🪙 מטבעות יכולת: 3/5, נווה המדבר".
- The fifth coin shows the big coin at the zone's landmark (the oasis, the foot of the waterfall, the slope of the hill): a short shot of the camera turns to it while it grows. Taking it plays the "new ability" scene and leaves a card that says in plain words what was earned and which key or button plays it.
- The oasis gives **Ember** (X, the גחלת button), the falls give **Cyclone** (C, the ציקלון button). Once both are taken, a third column lights on the hills behind the landing, on the right (light blue); its big coin gives the **double jump**.
- Until then the second jump does nothing on star 1. At the start of the bridge a card says the bridge needs the double jump and sends the player back to the columns; the HUD keeps saying it ("אספו מטבעות יכולת ליד עמודי האור"). The hint that teaches the double jump at the pedestal (s 40) waits until it is earned.
- What is earned stays for the whole journey: through falls and respawns, on every star. A new journey takes it away. A jump straight to star 2 or later (Shift+2..4, the stars menu) gives all of it, as the story has passed star 1 by then.

## For quick tests

Moshe asked (9.12.2026) for an optional way to get the abilities of the first star at once, for quick tests in the game:

- **The tuning panel** (the ` key, or `?tune` in the URL) has a button, "All star 1 abilities": one click gives Ember, Cyclone and the double jump, as if every ability coin were taken (`grantAbilities()` in `index.html`), closes the zones and updates the HUD and the touch buttons. A child never sees it: the panel opens only with the key or the URL, and it already stops its clicks and touches from jumping or punching. That is why it is there and not on the screen of the game.
- **`?abilities=all`** in the URL gives all three at the start of every journey, so one link goes straight to a test, with Shift+1 to Shift+4 too.

![Wind Gardens from above: the route, the three zones and their coins](frames/ability/map.png)

## The zones

`LAYOUT.zones` in `js/wind-gardens.js`, points in route coordinates (s along the route, l to the hero's right). The route is the path, l = 0 from s -16 to 162; "from the route" is the distance to it.

| Zone | Gift | Coins (s, l) | Big coin | From the route | Coin to coin |
|---|---|---|---|---|---|
| נווה המדבר, the oasis in the dunes | Ember | (-4, -20) (-10, -36) (-14, -50) (-30, -62) (-36, -46) | over the oasis, (-22, -55) | 20 to 63.6 | 14.6 to 20 |
| המפל, the lake under the waterfall | Cyclone | (24, 20) (30, 36) (34, 54) (30, 66) (12, 62) | at the foot of the falls, (21, 60) | 20 to 66 | 9.2 to 18.4 |
| גבעות ההר, the hills behind the landing | double jump, after both combos | (-22, 26) (-26, 42) (-31.5, 57) (-44, 62) (-36, 66) | on the slope, (-42.5, 64.5), 5.8 up | 26.7 to 69.7 | 5.6 to 16.5 |

The walk the check's bot makes, from the landing and back, by the coins' order: the oasis 104 units, the falls 161 (88 of them from the oasis to the falls), the hills 113, back to the route 76; in all about 450 units, under a minute of walking at the hero's 8.5 units a second.

The hills within 70 units of the route rise only about 6 units: the foothills climb steeply past that. The bigger climb would have broken the 70 units of the acceptance test.

## How it is built

- **State**: `GameShared.gifts` (`js/shared.js`): `ember`, `cyclone`, `doubleJump`. `resetGifts()` on a new journey (`resetGame`), `resetGifts(true)` on a jump to star 2 or later (`goToStar`, `__dbg.goTo`). The zones' own state (`S.zones` in the level: coins taken, the big coin hidden, shown or taken) is rebuilt by the level's `reset()`; a zone whose gift is already earned comes back done.
- **The double jump**: `airJumpsMax()` in `index.html` is 0 on Wind Gardens until `gifts.doubleJump`, 1 otherwise; every place that gave `P.airJumps = 1` asks it. The bridge and the gusts are as they were.
- **The combos**: `queueMartial` and the frame update ask `gifts.ember` / `gifts.cyclone` on any star; the HUD shows only the earned buttons and keys. The glowing coin of the Furnace Moon is removed; its shore coins and shrine are as they were.
- **The look**: three `InstancedMesh` for all the zones: the small coins (15), the big coins (3, each tinted with its zone's colour), their halos (3, additive), and the columns of light (3, alpha in the vertex colours, normal blending: an additive column turned white on the bright sky). The coins spin and bob; their matrices are rewritten each frame (21 instances). A column stands over its zone's landmark while the zone is open, and thins out as the hero comes within 30 units, so he and the coin show through it. No shadows, not merged (`userData.pickup`).
- **The pickup**: within 1.4 units in (s, l) and 2 in height for a coin, 1.9 for the big coin; the level's own update, on the level's clock. The ability coins are counted apart from `P.coins`, so the shrine and the dash on the Furnace Moon cost what they cost.

## Checks

- `node tools/ability-check.js`: the distances above (15 to 70 from the route, at most 25 between coins); no tree or stone within 2 units of a coin; a new journey has nothing; without the double jump the trench is crossed both ways and the first passage of the bridge falls at its best moment and at four others; a bot (`tools/ability-bot.js`) walks with the camera direction and W, as a player, to every coin of the oasis, the falls and the hills: each coin counts, the fifth shows the big coin, the big coin gives its gift, the hills stay shut after Ember alone; the shrine coins do not change; the same bot then crosses the first passage; the gifts survive a reset of the level and a fall; both combos play their five moves on Wind Gardens; a new journey takes everything away, a jump to star 2 gives it all; the HUD counts.
- `node tools/route-check.js` first sends the bot to passages 1 and 2 at their best moment without the double jump (they fall both ways), then walks the three zones, and only then checks the bridge as before. (Passage 3 alone can be crossed with a single jump right as the gust behind the hero begins; island 2, before it, cannot be reached without the double jump.)
- `node tools/martial-check.js`: both combos on stars 2, 3 and 4.
- Checks of something else that need the double jump on star 1 call `__dbg.grant()` first (`jump-arms-check`, `cloud-jump-check`). `biome-check` leaves the coins out of the scenery (`userData.pickup`).

## Frames and cost

`node tools/ability-frames.js <label> [--zones]` renders views from the landing toward each zone and from inside each zone at noon, 960x540, `?q=low`, and records draw calls and triangles; with `--zones`, each zone as found (coins and column) and with its big coin shown. `node tools/ability-map.js` draws the map above.

| View | Draw calls before | after | Triangles before | after |
|---|---|---|---|---|
| Landing, toward the oasis | 44 | 48 | 267,390 | 270,510 |
| Landing, toward the falls | 57 | 61 | 198,430 | 201,550 |
| Landing, toward the hills | 28 | 32 | 196,530 | 199,650 |
| The oasis | 36 | 40 | 266,632 | 269,752 |
| The falls | 38 | 42 | 197,016 | 200,136 |
| The hills | 25 | 29 | 195,988 | 199,108 |

Four draw calls and about 3,100 triangles more in every view of star 1, whatever is in sight (the four meshes are not culled: their instances stand far from the group's origin).

![Before](frames/ability/before.jpg)
![After](frames/ability/after.jpg)
