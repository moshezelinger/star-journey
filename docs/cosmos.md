# Little Star Journey · Space and the journey map

The opening screen shows an orbital view of Wind Gardens. Play starts the journey. The four destinations in the map still allow a direct jump to a world. Controls and credits are available from the opening screen.

![Opening screen on desktop and a portrait phone](cosmos-menu.jpg)

| World | Sector | Landmark |
| --- | --- | --- |
| Wind Gardens | Comet Passage | A comet with twin tails facing away from the sun |
| Basalt Mines | Basalt Belt | A slowly moving field of rocky bodies |
| Ink Swamp | Ink Nebula | Violet and turquoise clouds in two layers |
| Furnace Moon | Black Sun Reach | A dark center with a bright accretion disk |

The sun and local landmarks have fixed world positions. Distant stars sit on a camera-centered sky shell. The existing sun arc remains on each planet during the day-night cycle. Flights ease into a common deep-space sky, pass through different corridors, and ease back into the destination sky. The flight display names both worlds and the sectors between them.

The flight camera looks along a smoothed stretch of the route. Its up vector is carried through each turn, and only the planned bank toward the landing horizon adds roll. During the ink ambush the camera shifts sideways while keeping the hero in view. The Lantern Signal plays during the flight and hands off to the destination music on landing.

`js/cosmos.js` bakes the Milky Way, spiral galaxies, clouds, comet, sun and black hole into a shared 1024×1024 atlas. Stars share one points draw and the belt uses a single instanced mesh. The atmospheric clouds on Wind Gardens are hidden in the orbiting menu shot. During a flight, full planet detail is visible near either endpoint. The black hole disc and its arc are stylized.

- `?fx=-cosmos` restores the original sky, menu camera and flight path. `?q=low` reduces stars and asteroid instances.
- Reduced-motion preferences stop the idle menu camera drift and lantern flashing, and reduce flight camera swings.
- Run `node tools/sky-check.js` for menu fit, navigation and flight checks. Run `node tools/sky-frames.js` for captures and draw counts, and add `--legacy` for a sky and path comparison. Captures use Chromium software rendering.
- Run `node tools/flight-check.js` to check camera rotation, hero framing, the ambush and the music handoff on all three flights, including a portrait viewport with reduced motion.
