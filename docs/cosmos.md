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

`js/cosmos.js` bakes the Milky Way, spiral galaxies, clouds, comet, sun and black hole into a shared 1024×1024 atlas. Stars share one points draw and the belt uses a single instanced mesh. The atmospheric clouds on Wind Gardens are hidden in the orbiting menu shot. During a flight, full planet detail is visible near either endpoint. The black hole disc and its arc are stylized.

- `?fx=-cosmos` restores the original sky, menu camera and flight path. `?q=low` reduces stars and asteroid instances.
- Reduced-motion preferences stop the idle menu camera drift and lantern flashing, and reduce flight camera swings.
- Run `node tools/sky-check.js` for menu fit, navigation and flight checks. Run `node tools/sky-frames.js` for captures and draw counts, and add `--legacy` for a sky and path comparison. Captures use Chromium software rendering.
