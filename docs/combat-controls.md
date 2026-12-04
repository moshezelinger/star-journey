# Punch controls and effects

- **Tap Punch (J or F, or the touch button):** a regular attack. With the glove, the attack starts on release so a charged input doesn't also fire a quick strike.
- **With the Power Punch glove (from Basalt Mines):** hold for half a second and release. The hero coils: pelvis and chest turn away about the body's axis, the fist closes and is cocked behind the shoulder, the mass sinks over a bent rear leg. On release the turn unwinds from the ground up into a straight cross with a closed fist. Charge and release have their own sounds, the glow sits on the fist, short streaks trail behind it and an 8-point burst flashes for 90 ms at contact (smaller on a normal punch) (`FX.punchFlash`). The hit still resolves once at the original contact time (114 ms) and keeps the level's own power-hit rules.
- **With the fire-mushroom shield lit (Furnace Moon):** two quick taps (a second press within 240 ms of the first short release) trigger a crouch and rising 720-degree Fire Uppercut. A lone tap is still a normal punch, after the combo window; hold-release still powers an ordinary Power Punch. The uppercut can meet slightly higher targets, and the display spin/rise does not alter movement collision, jump count, boss vulnerability, or the intended dash finish.
- Dust comes from the actual contact point, not the button, charge, or a miss. The dust uses the existing instanced pool; the old square particles at punch contact were removed, while physical rock/wood fragments still break off objects where relevant. Streaks use at most one additional mesh and can be disabled with `?fx=-punchStreaks`; `?fx=-dust` disables the impact puffs along with other dust.
- `node tools/combat-check.js` rehearses keyboard and touch events, visuals via rig state, actual wall and projectile contact, and the input variants.

## Body motion references

The new poses use the low loading and rising silhouette seen in [Bandai Namco’s official Tekken 8 Kazuya Mishima gameplay trailer](https://www.youtube.com/watch?v=fIYy7VCGglc) ([fighter page](https://tekken.com/fighters/kazuya-mishima)). [King's Stagger Kick Spinning Uppercut in a Tekken 5 gameplay capture](https://www.youtube.com/watch?v=lVCKeUUWbkY) is an additional visual comparison for the turning strike. Star Journey's full 720-degree spin and its pose curves are original, not a reproduction of either move; no Tekken animation or assets are included.

The uppercut has its own lower coil, accelerates into extension, completes its two turns early enough to slow, then compresses and settles. The straight and the power punch are described below. Both are animation only: attack impact timing, colliders, movement, game controls and contact dust remain unchanged.

## The cross (issue #85, second pass)

The straight punch and the power punch are one cross, `poseCross` in `index.html`, posed every frame from cubic tracks (`CROSS_POWER`; `CROSS_NORMAL` is derived from it with 55% of the body turn and a 35 ms load). Rotations are applied in the hero's frame with quaternions, not by adding to the imported Euler angles, and every bone the cross touches is reset to its rest pose each frame.

- **Fist:** the glove has finger and thumb bones (`Finger1/2`, `Thumb1/2`). `curlHand` closes the fingers (1.95 and 2.3 rad) and folds the thumb over them (1.0 and 1.3 rad). The glove mesh was not changed. `setFist` keeps the wrist in line with the forearm and rolls the palm down at contact.
- **Charge:** pelvis -0.63 rad and chest -1.27 rad about the body axis (measured on the rig), no pitch back. The mass drops 0.135, the weight sits 72% on the rear leg, both feet stay flat, and the fist rides behind the shoulder.
- **Release, proximal to distal:** the legs and pelvis start first, then the chest and the clavicle, then the elbow. The fist rides the shoulder's turn (the `ride` track) until the arm starts to extend, so its peak speed comes late. Measured peak times at 240 Hz: pelvis 54-58 ms, chest and shoulder 83-92 ms, wrist about 87 ms with a plateau to 104 ms, elbow 100-104 ms, contact 114 ms. This order follows the reverse-punch (gyaku-zuki) and cross studies listed below; the shoulder peaks at 53-84% of the movement there too.
- **Contact:** weight 70% forward, lead knee bent more than the rear, rear heel up with the toe pivoted in, elbow 0.2 rad short of straight, palm down, the left fist closed in front of the chest.
- **Legs:** on the ground the legs are two-bone IK chains to planted shoe targets with `aimFoot`, so the shoes do not slide or float. In the air they fall back to angle tracks.
- **Recovery:** every track returns to its rest value by 380 ms. The fists open on the way back.

The uppercut keeps its old body motion. Only its fists now close.

References for the timing (read as text, not as video): [Konstanz reverse-punch kinematics](https://ojs.ub.uni-konstanz.de/cpa/article/view/3410/3208), [Frontiers 2024, punch kinematic chain](https://www.frontiersin.org/journals/sports-and-active-living/articles/10.3389/fspor.2024.1441470/full), [PMC7739747](https://pmc.ncbi.nlm.nih.gov/articles/PMC7739747), [Piorkowski et al. 2011](https://clok.uclan.ac.uk/3757/1/piorkowski-et-al-2011-punch-kinematics.pdf). No reference video was measured frame by frame: the videos could not be downloaded in this environment.

Checks: `node tools/combat-check.js` measures the pose geometrically (fist closure, palm direction, hip and chest yaw, weight split, toe pivot, the order of peak speeds). `node tools/punch-frames.js [power|normal|uppercut] <label> --gif [--feet]` captures the strike from the real game at 120 frames per second from four cameras at once (profile, 3/4 front, from above behind, fist or feet). Frames in `docs/frames/punch/`.

![before and after](frames/punch/power-before-after.gif)
