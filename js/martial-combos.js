// Original choreography for the two combos earned on Wind Gardens (issue #114). Times are seconds.
// Ankles are targets in the hero's facing frame. A grounded ankle can pivot
// about its shoe's ball while its target stays put. Hands are shoulder offsets.
//
// The logic of each combination (docs/combat-controls.md, tools/martial-logic.js):
// - Ember: a reverse punch to the body draws the guard down; the high roundhouse goes over it;
//   the turning back kick carries the roundhouse's turn on into the body; the jumping switch
//   kick goes high again; the palm strike finishes at close range. Body, high, body, high, high.
// - Cyclone: the ginga's feint draws a reaction; the sweep takes the legs; the rising crescent
//   meets the head as the opponent rises; the aerial corkscrew stays high; the cross ends at the
//   body. Legs, high, high, body.
// Every blow: the pelvis turns first, then the chest, then the limb (the kinetic chain); the
// contact comes just before the limb's full extension, while it is still fast; the hip drives
// toward the target so the blow lands in front, on the opponent's line. A move hands over to
// the next once its limb is back (martialLink in index.html), so the body never settles in the
// square stance mid-combination.
const MartialCombos = (() => {
  const leftFoot = [.118, .166, -.018, 0, 0];
  const rightFoot = [-.118, .166, -.018, 0, 0];
  const leftGuard = [-.035, .025, .174];
  const rightGuard = [.035, -.015, .166];
  const neutral = [0, 0, 0, 0, 0, 0, 0];
  // Body channels: lateral shift, sink, travel, yaw, pitch, roll, chest yaw.
  const pose = (time, body = neutral, left = leftFoot, right = rightFoot, lh = leftGuard, rh = rightGuard) =>
    [time, ...body, ...left, ...right, ...lh, ...rh];

  const twoPi = Math.PI * 2;
  const ready = pose(0);
  return {
    ember: [
      {
        name: "Reverse punch", limb: "HandR_028", contact: .23,
        keys: [
          ready,
          pose(.11, [-.08, -.075, -.06, -.56, .08, -.06, -.26], leftFoot, rightFoot, leftGuard, [.085, -.148, -.105]),
          pose(.18, [0, -.07, .015, .38, .12, .03, .04], leftFoot, rightFoot, leftGuard, [-.01, -.15, .015]),
          pose(.23, [.065, -.10, .085, .64, .16, .055, .26], leftFoot, [-.118, .166, -.018, .65, .37], leftGuard, [-.04, -.22, .29]),
          pose(.47),
        ],
      },
      {
        name: "High roundhouse", limb: "FootR_08", contact: .26,
        keys: [
          ready,
          pose(.12, [.09, -.075, -.04, -.38, .07, .04, -.21], leftFoot, [-.135, .40, .055, -.27, .42]),
          // at the impact the shoe reaches head height: the hero rises on the ball of the support
          // foot, turned past 90 degrees, and leans back and away from the kick (issue #114)
          pose(.22, [.115, -.01, .06, .90, -.15, -.25, -.60], [.118, .166, -.018, 1.10, .42], [-.32, .66, .20, .60, .6], leftGuard, [-.16, -.17, -.09]),
          pose(.28, [.12, .08, .33, 1.18, -.30, -.50, -.20], [.118, .166, -.018, 1.75, .38], [-.05, .98, .44, .89, .57], leftGuard, [-.205, -.16, -.075]),
          pose(.38, [.095, -.03, .06, .71, -.15, -.15, -.30], [.118, .166, -.018, .95, .30], [-.29, .55, .10, .43, .46]),
          pose(.60),
        ],
      },
      {
        name: "Turning back kick", limb: "FootR_08", contact: .27,
        keys: [
          ready,
          pose(.13, [.102, -.079, .01, 1.02, .12, .09, .37], [.118, .166, -.018, 1.08, .44], [-.05, .34, -.20, 1.4, .38]),
          pose(.22, [.12, -.059, .10, 2.52, .29, -.08, .30], [.118, .166, -.018, 2.47, .47], [.045, .43, .075, 2.43, .28], [-.11, -.09, .16], [.148, -.09, .10]),
          pose(.31, [.125, -.045, .26, 3.07, .30, -.10, .18], [.118, .166, -.018, 2.80, .39], [.02, .53, .64, 3.11, .30], [-.145, -.13, .13], [.17, -.10, .13]),
          pose(.40, [.105, -.064, -.05, 4.04, .24, .055, .32], [.118, .166, -.018, 3.95, .42], [.04, .34, .08, 4.30, .40]),
          pose(.54, [.075, -.042, -.018, 5.77, .10, .08, .18], [.118, .166, -.018, 5.94, .23], [-.105, .244, -.065, 5.80, .24]),
          pose(.67, [0, 0, 0, twoPi, 0, 0, 0], [.118, .166, -.018, twoPi, 0], [-.118, .166, -.018, twoPi, 0]),
        ],
      },
      {
        name: "Jump switch kick", limb: "FootL_05", contact: .29, launch: .135, lift: 5.6, travel: 1.25,
        keys: [
          ready,
          pose(.095, [-.045, -.15, -.06, -.20, .26, .05, -.14], leftFoot, rightFoot, [-.105, -.15, -.11], [.10, -.13, -.145]),
          pose(.135, [-.04, -.025, -.022, .10, .04, .12, .11], [.118, .166, -.018, 0, .07], [-.118, .166, -.018, 0, .28], [-.07, .135, .14], [.13, .13, .13]),
          pose(.24, [-.025, .02, -.012, -.36, -.08, -.17, .27], [.15, .35, -.13, -.24, .34], [-.14, .59, .27, .12, .56], leftGuard, [.15, .095, .075]),
          pose(.32, [.02, .01, .06, -.55, -.255, -.29, .43], [.06, .70, .66, -.12, .37], [-.13, .39, -.11, -.38, .55], [-.18, -.065, -.12], [.12, .03, .15]),
          pose(.46, [.015, 0, 0, -.26, -.06, -.09, .17], [.15, .39, .14, -.12, .38], [-.14, .23, -.06, -.14, .22]),
          pose(.58, [0, -.16, .025, .07, .23, .04, -.04], leftFoot, rightFoot, [-.09, .00, .20], [.11, -.02, .16]),
          pose(.73),
        ],
      },
      {
        name: "Palm strike", limb: "HandL_020", contact: .22, openPalm: true,
        keys: [
          ready,
          pose(.11, [.03, -.08, -.048, .38, .08, .07, .26], leftFoot, rightFoot, [-.13, -.115, -.044], rightGuard),
          pose(.24, [.04, -.07, .117, -.53, .18, -.06, -.29], [.118, .166, -.018, -.31, .17], rightFoot, [.045, .015, .29], rightGuard),
          pose(.38, [.01, -.035, .06, -.22, .12, -.04, -.10], leftFoot, rightFoot, [-.02, .04, .21], rightGuard),
          pose(.58),
        ],
      },
    ],
    cyclone: [
      {
        name: "Ginga feint",
        keys: [
          ready,
          // the capoeira rock from side to side (issue #114): the right foot steps back with the left
          // hand across the face, back to the base, the left foot back with the right hand across,
          // and a feint to the right again that leads into the sweep. A foot lifts on its way, so
          // nothing slides on the ground.
          pose(.16, [.12, -.07, -.04, -.30, .16, -.16, .21], leftFoot, [-.16, .25, -.14, -.28, .15], [-.12, -.030, .195], [-.06, .087, .19]),
          pose(.30, [.13, -.13, -.06, -.36, .22, -.18, .26], leftFoot, [-.17, .166, -.22, -.30, .10], [-.12, -.020, .20], [-.07, .08, .16]),
          pose(.44, [.02, -.07, -.03, -.05, .12, -.02, .03], leftFoot, [-.14, .21, -.10, -.10, .10]),
          pose(.52, [-.04, -.08, -.03, .10, .14, .05, -.08], [.15, .23, -.08, .10, .10], rightFoot),
          pose(.66, [-.13, -.13, -.06, .36, .22, .18, -.26], [.17, .166, -.22, .30, .10], rightFoot, [.07, .08, .16], [.12, -.020, .20]),
          pose(.80, [-.02, -.07, -.03, .05, .12, .02, -.03], [.14, .21, -.10, .10, .10], rightFoot),
          pose(.92, [.10, -.10, -.04, -.25, .16, -.12, .18], leftFoot, [-.16, .24, -.13, -.25, .12], [-.11, -.030, .19], [-.05, .08, .18]),
          pose(1.04),
        ],
      },
      {
        name: "Low sweep", limb: "FootR_08", contact: .30,
        keys: [
          ready,
          pose(.13, [.095, -.24, -.07, -.55, .48, .20, -.21], leftFoot, [-.20, .238, -.14, -.5, .17], [-.14, -.19, .11], [-.19, -.10, -.108]),
          pose(.24, [.132, -.295, -.13, .16, .73, .32, -.36], [.118, .166, -.018, .27, .30], [-.39, .19, .115, .44, .06], [-.16, -.205, .10], [-.22, -.12, -.065]),
          pose(.30, [.135, -.30, -.136, .90, .79, .38, -.52], [.118, .166, -.018, .75, .25], [-.15, .22, .40, 1.12, .10], [-.19, -.18, .08], [-.21, -.085, -.10]),
          pose(.42, [.10, -.22, -.09, .93, .56, .30, -.36], [.118, .166, -.018, .66, .18], [-.15, .27, .12, .83, .25]),
          pose(.62),
        ],
      },
      {
        name: "Rising crescent", limb: "FootL_05", contact: .24,
        keys: [
          ready,
          pose(.12, [-.104, -.079, -.07, .35, .14, -.15, .12], [.231, .34, .085, .35, .34], rightFoot, [.12, -.08, -.09], rightGuard),
          pose(.20, [-.12, -.022, -.035, -.05, -.17, -.22, .35], [.28, .45, .22, .24, .33], [-.118, .166, -.018, .17, .26], [.17, -.15, -.055], rightGuard),
          pose(.26, [-.124, -.016, .08, -.30, -.24, -.33, .20], [.04, .82, .50, -.10, .40], [-.118, .166, -.018, -.40, .27], [.15, -.165, -.07], rightGuard),
          pose(.29, [-.126, -.012, .10, -.38, -.27, -.38, .35], [-.10, .85, .53, -.18, .42], [-.118, .166, -.018, -.48, .27], [.13, -.175, -.08], rightGuard),
          pose(.40, [-.087, -.04, -.025, -.62, -.16, -.19, .31], [-.07, .45, .20, -.47, .28], [-.118, .166, -.018, -.45, .10]),
          pose(.58),
        ],
      },
      {
        name: "Aerial corkscrew", limb: "FootR_08", contact: .40, launch: .16, lift: 6.6, travel: 1.55,
        keys: [
          ready,
          pose(.10, [-.08, -.15, -.07, -.61, .28, .10, -.24], leftFoot, rightFoot, [-.10, -.09, -.16], [.14, -.06, -.14]),
          pose(.16, [-.025, -.025, -.024, -.46, .10, -.11, .16], [.118, .166, -.018, -.2, .45], rightFoot, [-.12, .11, .15], [.12, .13, .13]),
          pose(.23, [0, .009, .006, .91, .03, -.40, .24], [-.04, .45, .06, 1.12, .62], [.044, .50, -.05, 1.18, .62], [.045, -.04, .17], [-.04, -.06, .16]),
          pose(.35, [0, .014, .02, 3.72, -.16, -.59, .28], [-.03, .48, -.12, 3.77, .60], [.068, .40, -.05, 3.93, .62], [.054, -.08, .16], [-.07, -.06, .17]),
          pose(.44, [.035, .010, -.035, 5.78, -.13, -.63, .22], [.17, .34, -.10, 5.85, .46], [-.10, .72, .56, 6.16, .49], [-.135, -.17, -.10], [.22, -.045, -.09]),
          pose(.57, [.025, .005, -.009, 6.21, -.11, -.23, .06], [.15, .245, -.09, 6.21, .25], [-.16, .34, .16, 6.30, .30], [-.11, -.03, .13], [.16, .045, .12]),
          pose(.69, [0, -.17, .04, twoPi, .24, .04, 0], [.118, .166, -.018, twoPi, 0], [-.118, .166, -.018, twoPi, 0]),
          pose(.86, [0, 0, 0, twoPi, 0, 0, 0], [.118, .166, -.018, twoPi, 0], [-.118, .166, -.018, twoPi, 0]),
        ],
      },
      {
        name: "Recovery cross", limb: "HandR_028", contact: .22,
        keys: [
          ready,
          pose(.12, [-.085, -.12, -.09, -.47, .26, -.12, -.31], leftFoot, rightFoot, leftGuard, [.11, -.12, -.11]),
          pose(.24, [.06, -.11, .107, .61, .21, .11, .36], leftFoot, [-.118, .166, -.018, .49, .42], leftGuard, [-.056, -.21, .288]),
          pose(.38, [.014, -.063, .061, .29, .13, .04, .12], leftFoot, [-.118, .166, -.018, .22, .26]),
          pose(.57),
        ],
      },
    ],
  };
})();
