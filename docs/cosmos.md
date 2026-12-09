# Little Star Journey · Space and the journey map

The opening screen shows an orbital view of Wind Gardens. Play starts the journey. The four destinations in the map still allow a direct jump to a world. Controls and credits are available from the opening screen.

![Opening screen on desktop and a portrait phone](cosmos-menu.jpg)

| World | Sector | Landmark |
| --- | --- | --- |
| Wind Gardens | Comet Passage | A comet with twin tails facing away from the sun |
| Basalt Mines | Basalt Belt | A slowly moving field of rocky bodies |
| Ink Swamp | Ink Nebula | Violet and turquoise clouds in two layers |
| Furnace Moon | Black Sun Reach | A dark center with a bright accretion disk |

During play the sun and local landmarks have fixed world positions. The opening screen composes the existing comet, two nebula layers and asteroid batch in screen space: comet above, nebula on the right and rocks below-left on wide screens; comet above, nebula left and rocks right on portrait screens. The portrait camera pulls back to leave room around the planet. Starting play restores the world positions, original billboard sizes and asteroid scale. This reuses the atlas, geometry and draw calls; distant decorations are dimmed in the menu. Distant stars sit on a camera-centered sky shell. The existing sun arc remains on each planet during the day-night cycle. Flights ease into a common deep-space sky, pass through different corridors, and ease back into the destination sky. The flight display names both worlds and the sectors between them.

The flight camera looks along a smoothed stretch of the route. Its up vector is carried through each turn, and only the planned bank toward the landing horizon adds roll. During the ink ambush the camera shifts sideways while keeping the hero in view. The Lantern Signal plays during the flight and hands off to the destination music on landing.

Space dust (issue #36, from PR #43): out in space, 340 grains rush past the camera as short streaks drawn back along the hero's velocity (`makeSpaceDust` in `js/cosmos.js`, one `LineSegments`, the grains wrap round the camera in a box of 150). They show only in a flight, fade in with the deep-space sky and fade out as the hero slows near the next star; with reduced motion they are fainter. The speed comes from `updateTransition` (`transition.vel`). One draw call, only in a flight; `?fx=-spaceDust` turns it off. `node tools/flight-check.js` checks it, frame: `docs/frames/space-dust.jpg` (before and after, three moments of each flight).

The approach (issue #51): the pace of a flight follows the distance to the destination (`FlightCamera.timing`). The hero cruises as before, slows down between 7 and 4.6 radii from the next star, and drifts in at about three quarters of a radius a second. From 6 radii in, the camera looks at the middle of the star, so it stands whole on screen and grows for about 2.3 s; below 2.3 radii the camera turns toward the landing and the star's own sky returns as the hero enters its air (from 1.9 radii). Flights now last 10 to 11.4 s instead of 5.5 to 7.1 s. `node tools/flight-frames.js <label>` saves a filmstrip of the three flights (`MARKS=0.5,0.7,...` picks the moments).

`js/cosmos.js` bakes the Milky Way, spiral galaxies, clouds, comet, sun and black hole into a shared 1024×1024 atlas. Stars share one points draw and the belt uses a single instanced mesh. The atmospheric clouds on Wind Gardens are hidden in the orbiting menu shot. During a flight, full planet detail is visible near either endpoint, and the destination shows its detail from 3.2 radii so it is recognisable while it stands whole ahead (issue #51). The black hole disc and its arc are stylized.

- `?fx=-cosmos` restores the original sky, menu camera and flight path. `?q=low` reduces stars and asteroid instances.
- Reduced-motion preferences stop the idle menu camera drift and lantern flashing, and reduce flight camera swings.
- Run `node tools/sky-check.js` for menu fit, navigation and flight checks. Run `node tools/sky-frames.js` for captures and draw counts, and add `--legacy` for a sky and path comparison. Captures use Chromium software rendering.
- Run `node tools/flight-check.js` to check camera rotation, hero framing, the ambush and the music handoff on all three flights, including a portrait viewport with reduced motion.
