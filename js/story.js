"use strict";

/* ============================================================
   The story scenes (issue #31), played in the game's own engine:
   - The opening: the friends are together on the Home Star. The young villain comes down
     over the house, swings his brush, a whirl of paint wraps them, and each friend is flung
     to the star where the player will find him (the hero and the brother to Wind Gardens,
     the big ape to the Basalt Mines, the dinosaur and the mushroom friend to the Ink Swamp).
     The camera follows the hero down to Wind Gardens, and the game starts on that spot.
   - The homecoming: after the young villain paints the road home (star 4), everyone flies
     back along a rainbow trail, lands by the house and cheers, and the camera pulls away.
   index.html owns the game state (S.STORY) and calls start / update / skip / stop; this file
   owns the Home Star, its own copies of the characters and the cameras of both scenes.
   The Home Star is hidden outside the scenes, so play frames do not change.
   ============================================================ */
const Story = (() => {
  const V3 = THREE.Vector3;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const lerp = (a, b, k) => a + (b - a) * k;

  // ---- where the Home Star is ----
  // Chosen so that from the village, Wind Gardens and the Basalt Mines stand about 22 degrees
  // over the horizon, and the village faces the game's sun (the light comes from above).
  const C = new V3(-579, -117, 375), R = 40;
  const UP = new V3(60, 90, 40).normalize();
  const toWind = new V3().sub(C).normalize();
  const BACK = toWind.clone().addScaledVector(UP, -toWind.dot(UP)).normalize();   // Wind Gardens rises behind the house
  const FRONT = BACK.clone().negate();                                            // the camera's side
  const SIDE = new V3().crossVectors(UP, FRONT).normalize();

  // village coordinates: x along SIDE, z along FRONT, h above the ground
  function dirAt(x, z) { return UP.clone().multiplyScalar(R).addScaledVector(SIDE, x).addScaledVector(FRONT, z).normalize(); }
  function surf(x, z, h) { return C.clone().addScaledVector(dirAt(x, z), R + (h || 0)); }
  // a true direction at polar angle theta from the village pole (dirAt(x,z) cannot reach past
  // about a third of the sphere: it is a tangent-plane projection, not a map of the whole globe).
  // Used only to scatter far decoration broadly (Moshe 6.12), never for the village's own fixed spots.
  function dirAtAngle(theta, phi) {
    return UP.clone().multiplyScalar(Math.cos(theta)).addScaledVector(SIDE, Math.sin(theta) * Math.cos(phi)).addScaledVector(FRONT, Math.sin(theta) * Math.sin(phi));
  }
  const _m = new THREE.Matrix4(), _r = new V3(), _f = new V3();
  function orient(obj, up, fwd) {
    _f.copy(fwd).addScaledVector(up, -fwd.dot(up));
    if (_f.lengthSq() < 1e-8) return;
    _f.normalize(); _r.crossVectors(up, _f).normalize();
    obj.quaternion.setFromRotationMatrix(_m.makeBasis(_r, up, _f));
  }
  // stand obj at (x, z), h above the ground, facing the village point (fx, fz)
  function stand(obj, x, z, h, fx, fz) {
    const d = dirAt(x, z);
    obj.position.copy(C).addScaledVector(d, R + (h || 0));
    orient(obj, d, surf(fx, fz).sub(obj.position));
  }

  let env = null, G = null, glow = null, built = false;
  const cast = {};                     // hero (the player group, moved here), brother, ape, dino, toad, jr
  const comets = {};
  let swirl = null, rainbow = null, lamp = null;
  let run = null;

  // the friends' places by the house, and the star each one is flung to in the opening
  const SPOTS = {
    hero:    { x: 0,    z: 1.4 },
    brother: { x: -1.7, z: 0.9 },
    toad:    { x: 1.6,  z: 1.2 },
    dino:    { x: 3.3,  z: 0.1 },
    ape:     { x: -3.9, z: -0.6 },
    jr:      { x: 3.0,  z: 3.0 }      // the homecoming: a little apart from the others
  };
  const FLUNG = [                     // [who, star index, launch time in the opening, colour]
    ["toad", 2, 15.0, 0x60e0ff], ["dino", 2, 15.5, 0x70ff90], ["ape", 1, 16.0, 0xffb040], ["brother", 0, 16.5, 0x60ff80], ["hero", 0, 17.1, 0xff5050]
  ];
  const APPROACH = 21.1, TOUCHDOWN = 22.4, INTRO_END = 29.5, ENDING_END = 16;
  // The pace (issue #31, Moshe 1.12: "too fast, and the captions too; slower, so there is time to
  // read; there was no narration"). Every time in the scene code below is in script seconds, as
  // it was; the scene clock runs through PACE, a map from real seconds to script seconds that
  // lingers where there is something to read. LINES and NARRATION are in real seconds, laid out
  // so that each line is typed and then stays up for 1.2 s + 0.06 s a letter before the next
  // one, and no line starts while the narrator speaks (tools/story-check.js checks both).
  // [script, real] pairs: the village 0-15 s, the young villain 15-24.7, the whirl 24.7-30,
  // the friends flung one by one 30-38, the hero's flight 38-47, the meadow 47-54.1.
  const PACE = {
    intro: [[0, 0], [6.5, 9], [9, 15], [12, 24.7], [15, 30], [16, 33.6], [16.5, 36], [17.1, 38], [TOUCHDOWN, 47], [INTRO_END, 47 + INTRO_END - TOUCHDOWN]],
    ending: [[0, 0], [6.6, 14.5], [8.6, 16.8], [12, 31.9], [16, 38.6]]
  };
  function scriptAt(kind, real) {
    const m = PACE[kind];
    for (let i = 1; i < m.length; i++) {
      if (real <= m[i][1]) { const [s0, r0] = m[i - 1], [s1, r1] = m[i]; return s0 + (s1 - s0) * (real - r0) / (r1 - r0); }
    }
    const [sl, rl] = m[m.length - 1];
    return sl + (real - rl);
  }
  // what each character says, and when (real seconds into the scene); one bubble at a time
  // (js/dialogue.js), a new line replaces the last
  const LINES = {
    intro: [
      [5.5,  "brother", "תראה, אחי! תיקנתי את העששית!"],
      [10.5, "hero",    "יפה! עכשיו כבר לא תפחד מהחושך."],
      [17.8, "dino",    "יושי?!"],
      [20.3, "jr",      "איזה כוכב משעמם! אין פה שום צבע."],
      [24.7, "jr",      "משיכה אחת במכחול... יצירת אמנות!"],
      [29.0, "toad",    "הכובע שלי! מישהו, תתפסו את הכובע!"],
      [32.9, "ape",     "אוּ־אוּ! הבננות שלי!"],
      [35.4, "brother", "מריו! אל תעזוב לי את היד!"],
      [37.8, "hero",    "תדליק את העששית! אני אמצא אותך!"]
    ],
    ending: [
      [4.5,  "hero",    "אחריי! האחרון שוטף כלים!"],
      [9.3,  "brother", "ווייי! רגע, יש לזה מעקה?!"],
      [13.5, "dino",    "יוש־יוש־יושי!"],
      [16.8, "toad",    "הבית! אני כבר מריח את הפטריות שלי!"],
      [21.5, "ape",     "אוּ־אוּ! מסיבת בננות!"],
      [24.6, "jr",      "ואם אצייר רק על דף נייר... אפשר להישאר?"],
      [27.7, "hero",    "בטח! ותצייר את כולנו ביחד."]
    ]
  };
  // the narrator: [real seconds, heading, text, colour]; the text shows in the story card
  // (js/drama.js) and is read aloud by the browser's own voice (Voices below)
  const NARRATION = {
    intro: [
      [0.4,  "כוכב הבית", "פעם כל החברים גרו יחד על כוכב אחד קטן.", "gold"],
      [15.0, "באוזר ג׳וניור", "ואז הגיע באוזר ג׳וניור!", "violet"],
      [43.2, "בדרך לגני הרוח", "כל אחד מהחברים נחת על כוכב אחר.", "blue"]
    ],
    ending: [
      [0.3,  "הדרך הביתה", "באוזר ג׳וניור צייר דרך הביתה בצבעי הקשת.", "blue"],
      [31.9, "סוף", "וכל החברים שוב חיו יחד על כוכב הבית הקטן שלהם.", "gold"]
    ]
  };
  // Gestures and behaviour (issue #92): what each character does with his hands and body, on the
  // same real clock as the lines. [real seconds, who, gesture, seconds, face]: face turns him
  // toward another character while it lasts. A line's speaker also talks with his hands while it
  // is said (talk), unless an act of his own starts with it. The scene code adds the gestures that
  // follow its events (actsAt below): the start at the young villain, cowering in the whirl of
  // paint, flailing while flung, the hero's flight, riding the rainbow, waving goodbye as the
  // camera pulls away. The gestures themselves: Characters.gesture (js/characters.js) for arms
  // and heads, the hero's in index.html (HERO_GESTURES), and BODY below for the whole body.
  const ACTS = {
    intro: [
      [5.5,  "brother", "show",  3.6],            // "Look, bro! I fixed the lantern!": he holds it out
      [6.6,  "toad",    "hop",   1.5],
      [10.5, "hero",    "wide",  3.2],            // "Nice! Now you won't be scared of the dark."
      [11.0, "dino",    "up",    2.2],
      [11.3, "toad",    "hop",   2.0],
      [11.7, "ape",     "up",    2.0],
      [15.2, "hero",    "cower", 1.8, "jr"],      // the young villain comes down
      [17.8, "dino",    "cower", 2.4, "jr"],      // "Yoshi?!"
      [18.0, "toad",    "cower", 2.2, "jr"],
      [20.3, "jr",      "fist",  3.4],            // "What a boring star! It needs colour."
      [29.0, "toad",    "flail", 1.2],            // "My hat! Somebody, my hat!"
      [32.9, "ape",     "up",    0.9],            // "Ooh-ooh! My bananas!"
      [35.4, "brother", "point", 0.9, "hero"]     // "Mario! Don't let go of my hand!": he reaches for his brother
    ],
    ending: [
      [4.5,  "hero",    "wave",  3.6],            // "Follow me! Last one does the dishes!"
      [9.3,  "brother", "flail", 2.0],            // "Wheee! Wait, does this have a railing?!"
      [13.5, "dino",    "up",    2.6],            // "Yosh-yosh-Yoshi!"
      [16.8, "toad",    "hop",   3.4],            // "Home! I can smell my mushrooms!"
      [16.9, "hero",    "up",    3.2],
      [21.5, "ape",     "up",    3.2],            // "Ooh-ooh! Banana party!"
      [24.6, "jr",      "shy",   3.4, "hero"],    // "If I only paint on paper... can I stay?"
      [27.7, "hero",    "wide",  3.6, "jr"],      // "Sure! And paint all of us."
      [29.6, "jr",      "up",    2.3]
    ]
  };
  const WAVE_AT = 31.9;                            // the homecoming: everyone waves as the camera pulls away
  // the whole body under each gesture (the body pivot of each character, the hero's rig): y lifts,
  // rx leans forward, rz sways; t in seconds. The mushroom friend
  // is small and round: his talking and waving sway a little more (BODY_TOAD).
  const BODY = {
    hop:   t => ({ y: Math.abs(Math.sin(t * 8.5)) * 0.32 }),
    up:    t => ({ y: Math.abs(Math.sin(t * 9)) * 0.16, rz: 0.05 * Math.sin(t * 4.5) }),
    talk:  t => ({ y: Math.abs(Math.sin(t * 7)) * 0.025, rz: 0.04 * Math.sin(t * 3) }),
    show:  t => ({ y: Math.abs(Math.sin(t * 7)) * 0.02, rx: 0.06 }),
    wave:  t => ({ y: Math.abs(Math.sin(t * 5.5)) * 0.04, rz: 0.07 * Math.sin(t * 5.5) }),
    fist:  t => ({ y: Math.abs(Math.sin(t * 7.5)) * 0.07, rz: 0.06 * Math.sin(t * 15), rx: 0.1 }),
    shy:   t => ({ rx: 0.1, rz: 0.09 * Math.sin(t * 2.6) }),
    point: () => ({ rx: 0.12 }),
    cower: t => ({ rx: -0.2, y: -0.04, rz: 0.03 * Math.sin(t * 31) }),
    flail: t => ({ rz: 0.35 * Math.sin(t * 9), rx: 0.25 * Math.sin(t * 7) }),
    wide:  () => ({ rx: -0.06 })
  };
  const BODY_TOAD = { talk: 2, show: 2, wave: 1.6, wide: 1.5 };
  // how long a voice takes to say a sentence (at rate 0.85, about 2.2 words a second); also the
  // fallback when the browser never says it has finished
  const speakTime = (text, rate) => 0.4 + text.split(/\s+/).length / (2.2 * (rate || 0.85) / 0.85);
  // The voices (Moshe 2.12: "I did not hear the speech, really a sound of each character"): every
  // line is said aloud by the browser's built-in speech (speechSynthesis, no files), each speaker at
  // his own pitch and speed. Silent with the game's Sound off; stopped by Next or a skip. Where the
  // browser cannot speak, the bubbles keep their typing beeps in each voice (js/dialogue.js).
  // Human, not robotic (Moshe 11.12): each speaker takes the best voice the browser has for him
  // (a natural, neural voice first; a man's voice for the men, a woman's, raised, for the small
  // ones), pitch stays in the range where speech engines still sound like people (0.6 to 1.5:
  // the deep ones get depth from a man's voice and a slow pace, not from a stretched pitch), and
  // each line gets its own tone: a shout a bit higher and quicker, a question a bit higher.
  // sex: "m" a man's voice, "f" a woman's (raised by pitch: a child or a small creature)
  const VOICE = {
    narrator: { pitch: 1.0,  rate: 0.9,  sex: "m" },
    hero:     { pitch: 1.1,  rate: 1.02, sex: "m" },
    brother:  { pitch: 0.92, rate: 0.95, sex: "m" },
    toad:     { pitch: 1.35, rate: 1.08, sex: "f" },
    dino:     { pitch: 1.5,  rate: 1.12, sex: "f" },
    ape:      { pitch: 0.7,  rate: 0.86, sex: "m" },
    jr:       { pitch: 1.25, rate: 1.05, sex: "f" },
    bowser:   { pitch: 0.6,  rate: 0.82, sex: "m" },     // star 4's talking scenes (issue #117), through index.html's talkScene
    bowserSmall: { pitch: 1.2, rate: 1.0, sex: "m" }     // the same Bowser shrunk by the lava (issue #149)
  };
  // the Hebrew voices that browsers ship, by name: men and women
  const MEN = /asaf|avri|david|male|גבר/i, WOMEN = /hila|carmit|female|אישה/i, NATURAL = /natural|neural|online|premium|enhanced|wavenet/i;
  // how well voice v suits a speaker of sex: a natural voice counts most, then the right sex, then a local one (no network)
  function voiceScore(v, sex) {
    let s = NATURAL.test(v.name) ? 4 : 0;
    const m = MEN.test(v.name), w = WOMEN.test(v.name);
    if ((sex === "m" && m) || (sex === "f" && w)) s += 2; else if (m || w) s -= 1;
    if (v.localService) s += 0.5;
    return s;
  }
  // the pitch and speed of one line: a shout a bit higher and quicker, a question a bit higher at the
  // same pace, a trailing "..." slower; and a small fixed drift from the text itself, so no two lines
  // of a speaker sound copied. The same line always gets the same tone (the checks compare it).
  function tone(who, text) {
    const o = VOICE[who] || VOICE.narrator;
    let h = 0;
    for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
    const drift = ((h % 1000) / 1000 - 0.5) * 0.06;            // -3% to +3%
    let pitch = o.pitch * (1 + drift), rate = o.rate * (1 - drift * 0.5);
    if (/!\W*$/.test(text)) { pitch *= 1.06; rate *= 1.05; }
    else if (/\?\W*$/.test(text)) pitch *= 1.04;
    else if (/(\.\.\.|…)\s*$/.test(text)) rate *= 0.92;
    return { pitch: Math.max(0.5, Math.min(1.6, pitch)), rate };
  }
  const Voices = (() => {
    const synth = () => (typeof window !== "undefined" && window.speechSynthesis) || null;   // looked up each time (the checks put in a fake)
    let chosen = {}, utter = null, listening = false, endsBy = 0;
    function pick(sy, sex) {
      if (!listening && sy.addEventListener) { listening = true; sy.addEventListener("voiceschanged", () => { chosen = {}; }); }
      if (sex in chosen) return chosen[sex];
      const hebrew = (sy.getVoices ? sy.getVoices() : []).filter(v => /^(he|iw)([-_]|$)/i.test(v.lang));
      let best = null, bs = -Infinity;
      for (const v of hebrew) { const s = voiceScore(v, sex); if (s > bs) { bs = s; best = v; } }
      if (best || hebrew.length) chosen[sex] = best;            // nothing listed yet: ask again next time
      return best;
    }
    return {
      get available() { return !!synth() && typeof SpeechSynthesisUtterance !== "undefined"; },
      // say text in who's voice; now (seconds since the scene began) bounds how long we wait for its end
      say(who, text, now) {
        const sy = synth();
        if (!sy || typeof SpeechSynthesisUtterance === "undefined") return false;
        const o = VOICE[who] || VOICE.narrator, t = tone(who, text);
        sy.cancel();
        const u = new SpeechSynthesisUtterance(typeof SpeechHe !== "undefined" ? SpeechHe.spoken(text) : text);   // with niqqud (js/speech-he.js)
        u.lang = "he-IL"; u.rate = t.rate; u.pitch = t.pitch;
        const v = pick(sy, o.sex); if (v) u.voice = v;
        u.onend = u.onerror = () => { if (utter === u) utter = null; };
        utter = u;
        endsBy = now + speakTime(text, t.rate) * 1.6 + 1;
        sy.speak(u);
        return true;
      },
      // the voice each speaker gets in this browser, and forgetting the choices (for the checks)
      forget() { chosen = {}; },
      voiceFor(who) { const sy = synth(); const v = sy && pick(sy, (VOICE[who] || VOICE.narrator).sex); return v ? v.name : null; },
      // still speaking (a voice that never reports its end counts as done after a generous estimate)
      speaking(now) { if (utter && now > endsBy) utter = null; return !!utter; },
      stop() { const sy = synth(); if (sy && (utter || sy.speaking || sy.pending)) sy.cancel(); utter = null; },
      // phones speak only after a tap: Play calls this from its click, with a silent word
      unlock() { const sy = synth(); if (!sy || typeof SpeechSynthesisUtterance === "undefined") return; const u = new SpeechSynthesisUtterance(" "); u.volume = 0; sy.speak(u); },
      get busy() { return !!utter; }
    };
  })();
  // The texts of a scene in order (Moshe 2.12: "a button to go on to the next text, so we do not
  // miss parts while reading"): each line or narrator sentence is a beat. When a beat is typed and
  // said, the Next button shows; until it is pressed the scene clock stops at the next beat's time
  // (or at the end), so nothing new comes before the reader is ready. The world keeps breathing.
  function beatsOf(kind) {
    return LINES[kind].map(([at, who, text]) => ({ at, who, text }))
      .concat(NARRATION[kind].map(([at, heading, text, color]) => ({ at, who: "narrator", text, heading, color })))
      .sort((x, y) => x.at - y.at);
  }
  function startBeat(b) {
    const sound = env.Audio.on && Voices.available;
    if (b.who === "narrator") env.card({ heading: b.heading, text: b.text, color: b.color, duration: 1e6 });
    else Dialogue.say(b.who, b.text, b.who === "hero" ? hero() : cast[b.who], { keep: true, quiet: sound });
    if (sound) Voices.say(b.who, b.text, run.clock);
    run.gate = { b, acked: false, ready: false };
  }
  // ready for Next: the line is typed in full and its voice has finished
  function beatReady(g) {
    if (g.b.who !== "narrator" && !Dialogue.done) return false;
    if (!env.Audio.on && Voices.busy) Voices.stop();                 // Sound switched off mid-sentence
    return !Voices.speaking(run.clock);        // the clock keeps running while the scene waits, so a voice that never ends still times out
  }
  function beats() {
    const g = run.gate;
    if (g && !g.acked && !g.ready && beatReady(g)) { g.ready = true; env.showNext(true); }
    while (run.beat < run.beats.length && run.real >= run.beats[run.beat].at && (!run.gate || run.gate.acked)) startBeat(run.beats[run.beat++]);
    Dialogue.update(run.dt);
  }
  // Next: finishes the typing of a line still being typed; otherwise lets the scene go on
  function next() {
    const g = run && !run.done && run.gate;
    if (!g || g.acked) return false;
    if (g.b.who !== "narrator" && !Dialogue.done) { Dialogue.finish(); return true; }
    g.acked = true;
    Voices.stop();
    env.showNext(false);
    if (g.b.who === "narrator") env.cardOff(); else Dialogue.release();
    return true;
  }
  // how far the clock may run: up to the next beat, or the end of the scene, while a beat waits for Next
  function limit() {
    if (!run.gate || run.gate.acked) return Infinity;
    if (run.beat < run.beats.length) return run.beats[run.beat].at;
    // Finish the last narration before the landing, leaving the meadow free of captions.
    const pace = PACE[run.kind];
    return pace[pace.length - (run.kind === "intro" ? 2 : 1)][1] - .01;
  }


  // ============================================================
  // building: the Home Star (one merged mesh for the ground, one for the scenery) and the cast
  // ============================================================
  function vcolor(geo, color, k) {
    const c = new THREE.Color(color).multiplyScalar(k || 1), n = geo.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    geo.setAttribute("color", new THREE.BufferAttribute(a, 3));
    return geo;
  }
  function mergeGeos(list) {
    let n = 0; for (const g of list) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), col = new Float32Array(n * 3);
    let k = 0;
    for (const g of list) {
      pos.set(g.attributes.position.array, k * 3); nrm.set(g.attributes.normal.array, k * 3); col.set(g.attributes.color.array, k * 3);
      k += g.attributes.position.count; g.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    out.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
    out.setAttribute("color", new THREE.BufferAttribute(col, 3));
    out.computeBoundingSphere();
    return out;
  }

  // hills and valleys on the far side, away from the village (0 inside r=16, full past r=24):
  // its own topography, next to the mushrooms and pipes (Moshe 6.12)
  function terrainH(x, z) {
    const r = Math.hypot(x, z), k = smooth(16, 24, r);
    if (k <= 0) return 0;
    const hill = Math.sin(x * 0.15 + 1.3) * Math.cos(z * 0.13 - 0.6) + 0.5 * Math.sin(x * 0.07 - z * 0.09 + 2.1);
    return k * hill * 1.6;
  }

  function buildGround() {
    const geo = new THREE.SphereGeometry(R, 72, 48);
    const p = geo.attributes.position, n = p.count, col = new Float32Array(n * 3);
    const grass = new THREE.Color(0x78ae56), deep = new THREE.Color(0x4f8c48), sand = new THREE.Color(0xe2c88e);
    const rock = new THREE.Color(0xa08654), marsh = new THREE.Color(0x2a6e82), c = new THREE.Color(), d = new V3();
    for (let i = 0; i < n; i++) {
      d.fromBufferAttribute(p, i).normalize();
      const patch = 0.5 + 0.5 * Math.sin(d.x * 9.1) * Math.sin(d.y * 7.3 + 1.2) * Math.sin(d.z * 8.2 + 0.4);
      c.copy(grass).lerp(deep, patch * 0.8);
      // a sandy path from the front of the village to the door
      const x = d.dot(SIDE) * R, z = d.dot(FRONT) * R, near = d.dot(UP);
      if (near > 0.8 && Math.abs(x) < 1.1 + 0.08 * Math.max(0, z) && z > -4.2 && z < 9) c.lerp(sand, 0.85);
      // the far side's hills (rocky) and valleys (marsh), so the star is not only green
      const bump = terrainH(x, z);
      if (bump > 0.12) c.lerp(rock, clamp((bump - 0.12) / 1.3, 0, 1) * 0.9);
      else if (bump < -0.12) c.lerp(marsh, clamp((-bump - 0.12) / 1.3, 0, 1) * 0.85);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      p.setXYZ(i, d.x * (R + bump), d.y * (R + bump), d.z * (R + bump));
    }
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const m = new THREE.Mesh(geo, Grain.apply(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 })));
    m.position.copy(C);
    G.add(m);
  }

  function buildScenery() {
    const parts = [], castleParts = [], houseParts = [], tmp = new THREE.Object3D();
    let out = parts;
    // piece(geometry, colour, x, z, h, fx, fz, local offset, local rotation y, scale)
    // x may be a direction (THREE.Vector3): placed anywhere on the globe, not just where dirAt(x,z)
    // can reach (about a third of the sphere), with a stable but arbitrary facing — used only for
    // the far scatter, never for the village's own fixed spots (Moshe 6.12)
    const piece = (geo, color, x, z, h, ox, oy, oz, ry, s, surface = "masonry") => {
      if (x instanceof V3) {
        const lx = x.dot(SIDE) * R, lz = x.dot(FRONT) * R;
        tmp.position.copy(C).addScaledVector(x, R + terrainH(lx, lz));
        let fwd = new V3().crossVectors(x, SIDE);
        if (fwd.lengthSq() < 1e-6) fwd.crossVectors(x, FRONT);
        orient(tmp, x, fwd);
      } else stand(tmp, x, z, terrainH(x, z), x, z + 1);
      const g = geo.index ? geo.toNonIndexed() : geo.clone();
      const local = new THREE.Matrix4().compose(new V3(ox || 0, (oy || 0) + (h || 0), oz || 0), new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), ry || 0), new V3(1, 1, 1).multiplyScalar(s || 1));
      tmp.updateMatrix();
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(tmp.matrix, local));
      g.userData.homeSurface = surface;
      out.push(vcolor(g, color));
    };
    const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    // the house, its door facing the village
    const hx = 0, hz = -5.6;
    piece(box(4.4, 2.9, 3.6), 0xf3e2c0, hx, hz, 0, 0, 1.45, 0);
    piece(new THREE.ConeGeometry(3.6, 2.3, 4), 0xd8483a, hx, hz, 0, 0, 4.05, 0, Math.PI / 4);
    piece(box(0.95, 1.65, 0.12), 0x7a4a2a, hx, hz, 0, 0, 0.83, 1.82);
    for (const wx of [-1.4, 1.4]) piece(box(0.8, 0.75, 0.12), 0xffe08a, hx, hz, 0, wx, 1.75, 1.82);
    piece(box(0.55, 1.4, 0.55), 0xa0523d, hx, hz, 0, 1.2, 4.2, -0.6);
    piece(box(4.6, 0.25, 3.8), 0xb8a88a, hx, hz, 0, 0, 0.1, 0);
    if (FX.buildings) {                                                 // its shingles, beams, shutters and porch (js/buildings.js)
      const g = Buildings.home().geometry();
      stand(tmp, hx, hz, terrainH(hx, hz), hx, hz + 1); tmp.updateMatrix(); g.applyMatrix4(tmp.matrix);
      g.userData.homeSurface = "masonry"; out.push(g);
    }
    // the lantern post by the path (the brother's signal, at home)
    piece(new THREE.CylinderGeometry(0.08, 0.11, 2.3, 8), 0x3a3040, 2.4, -2.4, 0, 0, 1.15, 0);
    piece(box(0.36, 0.42, 0.36), 0x3a3040, 2.4, -2.4, 0, 0, 2.45, 0);
    // the princess's castle, behind the village on the left, its gate turned to the village: the
    // installed model (js/models.js), with this one built in code as its stand-in
    out = castleParts;
    const CX = -10.5, CZ = -12, cRot = Math.atan2(-CX, -CZ), cc = Math.cos(cRot), cs = Math.sin(cRot);
    const cp = (geo, color, ox, oy, oz) => piece(geo, color, CX, CZ, 0, ox * cc + oz * cs, oy, oz * cc - ox * cs, cRot);
    const cyl = (r, h, n) => new THREE.CylinderGeometry(r, r, h, n || 10);
    const cone = (r, h) => new THREE.ConeGeometry(r, h, 10);
    const WALL = 0xf4e8d2, ROOF = 0xd8403a, STONE = 0xb9ae9c, GOLD = 0xffd24a;
    cp(box(8.6, 1.2, 6.6), STONE, 0, -0.3, 0);                          // the plinth, down into the curve of the ground
    cp(box(7.4, 4.6, 5.2), WALL, 0, 2.3, 0);                            // the hall
    cp(box(7.6, 0.35, 5.4), STONE, 0, 4.7, 0);
    for (let i = 0; i < 7; i++) cp(box(0.55, 0.5, 0.3), WALL, -3.3 + i * 1.1, 5.1, 2.55);   // battlements over the gate
    cp(box(4.4, 3.2, 3.8), WALL, 0, 6.4, -0.3);                         // the upper hall
    cp(new THREE.ConeGeometry(3.3, 1.8, 4), ROOF, 0, 8.9, -0.3);
    cp(cyl(1.35, 3.4), WALL, 0, 9.4, -0.3);                             // the keep
    cp(cone(1.8, 2.8), ROOF, 0, 12.5, -0.3);
    cp(cyl(0.05, 1.6, 5), 0x6a5a50, 0, 14.6, -0.3);                     // the flag
    cp(box(0.9, 0.55, 0.05), 0xff7ab8, 0.47, 15.1, -0.3);
    for (const [tx, tz] of [[-3.9, 2.8], [3.9, 2.8], [-3.9, -2.8], [3.9, -2.8]]) {   // the corner towers
      cp(cyl(1.0, 6.4), WALL, tx, 3.2, tz);
      cp(cone(1.35, 2.6), ROOF, tx, 7.7, tz);
    }
    cp(cyl(1.25, 0.14, 16).rotateX(Math.PI / 2), GOLD, 0, 6.6, 1.62);   // the round window over the gate
    cp(cyl(1.0, 0.16, 16).rotateX(Math.PI / 2), 0xff9ccf, 0, 6.6, 1.66);
    cp(box(1.8, 2.7, 0.14), GOLD, 0, 1.35, 2.62);                       // the gate
    cp(box(1.4, 2.4, 0.16), 0x7a4a2a, 0, 1.2, 2.65);
    for (const wx of [-2.4, 2.4]) { cp(box(0.8, 1.2, 0.12), 0x8ec8ff, wx, 2.8, 2.62); cp(box(0.8, 1.0, 0.12), 0x8ec8ff, wx * 0.6, 6.4, 1.62); }
    for (let i = 0; i < 4; i++) cp(box(2.6 - i * 0.2, 0.18, 0.5), STONE, 0, 0.09 + i * 0.18 - 0.2, 3.1 + 0.5 * (3 - i));   // the steps
    // the Toad houses around the village (Moshe 3.12: six of them); the stand-in is a big mushroom with a door
    const HOUSES = [[-8.6, -4.8], [9.2, -8.2], [4.6, -12.6], [-12.8, -1.2], [12.6, -2.4], [-13.4, 6.2]];
    out = houseParts;
    for (const [x, z] of HOUSES) {
      const r = Math.atan2(-x, -z);
      piece(new THREE.CylinderGeometry(1.0, 1.25, 2.3, 10), 0xf6ecd6, x, z, 0, 0, 1.15, 0);
      piece(new THREE.SphereGeometry(1.9, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.8, 1), 0xe23a30, x, z, 0, 0, 2.2, 0);
      piece(new THREE.CircleGeometry(1.9, 12).rotateX(Math.PI / 2), 0xe6d2aa, x, z, 0, 0, 2.2, 0);
      piece(box(0.6, 1.1, 0.12), 0x7a4a2a, x, z, 0, 1.17 * Math.sin(r), 0.55, 1.17 * Math.cos(r), r);
    }
    out = parts;
    // a geometry that already has its colours, standing at a spot: [x, z] or a direction
    const pieceOf = (g, x, z) => {
      if (x instanceof V3) { tmp.position.copy(C).addScaledVector(x, R + terrainH(x.dot(SIDE) * R, x.dot(FRONT) * R)); let fwd = new V3().crossVectors(x, SIDE); if (fwd.lengthSq() < 1e-6) fwd.crossVectors(x, FRONT); orient(tmp, x, fwd); }
      else stand(tmp, x, z, terrainH(x, z), x, z + 1);
      tmp.updateMatrix(); g.applyMatrix4(tmp.matrix); g.userData.homeSurface = "foliage"; out.push(g);
    };
    // trees: a few close to the village, more around the little planet
    const trees = [];
    // anchor is [x, z] near the village, or a direction (THREE.Vector3) anywhere on the globe
    const tree = (anchor, s, tint) => {
      const dir = anchor instanceof V3, ax = dir ? anchor : anchor[0], az = dir ? null : anchor[1];
      const lx = dir ? anchor.dot(SIDE) * R : anchor[0], lz = dir ? anchor.dot(FRONT) * R : anchor[1];
      trees.push([lx, lz]);
      if (FX.flora) {                                                  // the kinds of js/flora.js, detailed near the village
        const names = ["oak", "blossom", "birch", "poplar", "oak"], t = Flora.tree(names[(trees.length * 3) % 5]), g = (dir ? t.far : t.near).clone();
        g.deleteAttribute("fx"); g.rotateY(lx); g.scale(2 * s, 2 * s, 2 * s);
        pieceOf(g, ax, az); return;
      }
      piece(new THREE.CylinderGeometry(0.22, 0.32, 1.6, 7), 0x7a5232, ax, az, 0, 0, 0.8 * s, 0, 0, s, "bark");
      piece(new THREE.IcosahedronGeometry(1.35, 0), tint || 0x3f9a45, ax, az, 0, 0, 2.3 * s, 0, lx, s, "foliage");
      piece(new THREE.IcosahedronGeometry(0.95, 0), tint || 0x4fae52, ax, az, 0, 0.15, 3.25 * s, 0.1, lz, s, "foliage");
    };
    tree([-5.4, -4.4], 1.1); tree([5.8, -6.2], 1.25); tree([-7.6, 1.8], 0.9, 0x5aa83e); tree([7.4, 1.2], 1.0); tree([-3.2, -9.5], 1.3); tree([9.5, -3.5], 0.85, 0x5aa83e);
    let seed = 11; const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 26; i++) {      // around the far side, so the star looks lived on from space
      const a = rand() * Math.PI * 2, r = 14 + rand() * 46;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (dirAt(x, z).dot(UP) > 0.93) continue;
      if (Math.hypot(x - CX, z - CZ) < 6.5) continue;
      if (rand() < 0.75) tree([x, z], 0.9 + rand() * 0.7, rand() < 0.5 ? 0x3f9a45 : 0x5aa83e);
      else piece(new THREE.DodecahedronGeometry(0.9 + rand() * 0.8, 0), 0x8a8f9a, x, z, 0, 0, 0.3, 0, rand() * 3, 1, "stone");
    }
    // flowers along the path and around the house
    const flower = [0xff7ab0, 0xffe060, 0xffffff, 0x8ab4ff, 0xff9a50];
    for (let i = 0; i < 46; i++) {
      const a = rand() * Math.PI * 2, r = 2.4 + rand() * 8;
      const x = Math.cos(a) * r, z = Math.sin(a) * r - 1;
      if (Math.abs(x) < 1.6 && z > -4.5) continue;                  // keep the path clear
      if (Math.abs(x) < 2.6 && z < -3.4 && z > -7.8) continue;      // and the house
      if (z > 4) continue;                                           // and the camera's side
      piece(new THREE.IcosahedronGeometry(0.16, 0), flower[i % flower.length], x, z, 0, 0, 0.18, 0, 0, 1, "petals");
    }
    // mushrooms in three heights: half the hero's height, his height, and twice it (Moshe 3.12)
    const BODY = 1.6, CAPS = [0xe23a30, 0xe23a30, 0xe23a30, 0xf2c230, 0x3a7ae0, 0x40b050];
    const placed = [];
    // anchor is [x, z] near the village, or a direction (THREE.Vector3) anywhere on the globe
    const mushroom = (anchor, H, cap, turn) => {
      const dir = anchor instanceof V3, ax = dir ? anchor : anchor[0], az = dir ? null : anchor[1];
      const lx = dir ? anchor.dot(SIDE) * R : anchor[0], lz = dir ? anchor.dot(FRONT) * R : anchor[1];
      const rc = 0.42 * H, base = 0.58 * H;
      piece(new THREE.CylinderGeometry(0.1 * H, 0.15 * H, base + 0.05 * H, 7, 1, true), 0xf6ecd6, ax, az, 0, 0, base / 2, 0, 0, 1, "timber");
      piece(new THREE.SphereGeometry(rc, 9, 3, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.8, 1), cap, ax, az, 0, 0, base, 0, turn, 1, "foliage");
      piece(new THREE.CircleGeometry(rc, 9).rotateX(Math.PI / 2), 0xe6d2aa, ax, az, 0, 0, base, 0, 0, 1, "foliage");
      for (let k = 0; k < 5; k++) {                                  // white spots on the cap
        const e = k === 4 ? Math.PI / 2 : 0.6, a = turn + k * 1.57;
        piece(new THREE.OctahedronGeometry(0.085 * H, 0), 0xfffbf2, ax, az, 0, rc * Math.cos(e) * Math.cos(a) * 0.97, base + 0.8 * rc * Math.sin(e), rc * Math.cos(e) * Math.sin(a) * 0.97, 0, 1, "foliage");
      }
      placed.push([lx, lz, H]);
    };
    const clear = (x, z, H) => {
      if (Math.abs(x) < 1.9 && z > -4.6 && z < 12) return false;        // the path
      if (Math.abs(x) < 3.4 && z < -3 && z > -8.6) return false;         // the house
      if (Math.abs(x) < 5.8 && z > -2.8 && z < 4.6) return false;        // the friends' places and the lantern
      if (Math.hypot(x, z - 0.4) < 6.2 && H > 1) return false;         // the paint whirl
      if (z > 3.5 && Math.abs(x) < 9 + H) return false;                  // the camera's side
      if (Math.hypot(x + 6.5, z - 3.2) < 2.6) return false;              // where the rainbow comes down
      if (Math.hypot(x - CX, z - CZ) < 6.8) return false;                // the castle
      for (const [hx2, hz2] of HOUSES) if (Math.hypot(x - hx2, z - hz2) < 2.4 + 0.3 * H) return false;   // the Toad houses
      for (const [tx, tz] of trees) if (Math.hypot(x - tx, z - tz) < 1.4 + 0.3 * H) return false;
      for (const [px, pz, ph] of placed) if (Math.hypot(x - px, z - pz) < 0.42 * (H + ph)) return false;
      return true;
    };
    let mseed = 29; const mrand = () => { mseed = (mseed * 16807) % 2147483647; return mseed / 2147483647; };
    for (let i = 0; i < 350 && placed.length < 90; i++) {
      const a = mrand() * Math.PI * 2, r = 3.5 + mrand() * 12;
      const x = Math.cos(a) * r, z = Math.sin(a) * r - 2;
      const H = BODY * [0.5, 1, 2][Math.floor(mrand() * 3)] * (0.9 + mrand() * 0.2);
      if (!clear(x, z, H)) continue;
      mushroom([x, z], H, CAPS[Math.floor(mrand() * CAPS.length)], mrand() * 6);
    }
    // the far side, over far more of the globe than a flat (x, z) coordinate could ever reach
    // (about 21° to 135° from the village pole, true directions, not a tangent-plane distance) —
    // so the star is not just a thin decorated rim around an empty green ball (Moshe 6.12)
    const THETA_MIN = 0.37, THETA_MAX = 2.35, cosMin = Math.cos(THETA_MIN), cosMax = Math.cos(THETA_MAX);
    for (let i = 0; i < 1400 && placed.length < 260; i++) {
      const theta = Math.acos(cosMin + (cosMax - cosMin) * mrand()), phi = mrand() * Math.PI * 2;
      const dir = dirAtAngle(theta, phi), lx = dir.dot(SIDE) * R, lz = dir.dot(FRONT) * R;
      let H = BODY * [0.5, 1, 2][Math.floor(mrand() * 3)] * (0.9 + mrand() * 0.2);
      if (mrand() < 0.1) H *= 3.15;                      // rare giants (Moshe 5.12, shrunk a quarter 6.12)
      if (!clear(lx, lz, H)) continue;
      mushroom(dir, H, CAPS[Math.floor(mrand() * CAPS.length)], mrand() * 6);
    }
    // giant pipes, the far side's own landmark (Moshe 5.12): branching trunks and winding tunnels,
    // every mouth open (no caps) so a character could walk through — unused today, kept as
    // topography a future map on this star could build on. Inner radius is Mario's own half-width
    // (0.45, the clearance index.html gives him elsewhere, e.g. camPullIn), not a giant's girth.
    // More of them than mushrooms alone would read as a landmark, scattered in among the mushrooms
    // on the far side's hills and valleys (6.12).
    const PIPE_R = 0.46;
    const pipeQuat = new THREE.Quaternion(), pipeDir = new V3(), pipeMid = new V3(), pipeTip = new V3(), AXIS_Y = new V3(0, 1, 0);
    // anchor is [x, z] near the village, or a direction (THREE.Vector3) anywhere on the globe
    const pipePiece = (geo, color, ox, oy, oz, quat, anchor) => {
      if (anchor instanceof V3) {
        const lx = anchor.dot(SIDE) * R, lz = anchor.dot(FRONT) * R;
        tmp.position.copy(C).addScaledVector(anchor, R + terrainH(lx, lz));
        let fwd = new V3().crossVectors(anchor, SIDE);
        if (fwd.lengthSq() < 1e-6) fwd.crossVectors(anchor, FRONT);
        orient(tmp, anchor, fwd);
      } else {
        const [x, z] = anchor;
        stand(tmp, x, z, terrainH(x, z), x, z + 1);
      }
      const g = geo.index ? geo.toNonIndexed() : geo.clone();
      const local = new THREE.Matrix4().compose(new V3(ox, oy, oz), quat, new V3(1, 1, 1));
      tmp.updateMatrix();
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(tmp.matrix, local));
      out.push(vcolor(g, color));
    };
    const PIPE = 0x3fa33a, PIPE_RIM = 0x2a7a2a;
    const pipeRim = (anchor, center, dir) => {              // a short flared mouth at an open end
      pipeQuat.setFromUnitVectors(AXIS_Y, dir);
      const rimLen = PIPE_R * 0.9;
      pipeMid.copy(center).addScaledVector(dir, rimLen / 2);
      pipePiece(new THREE.CylinderGeometry(PIPE_R * 1.3, PIPE_R, rimLen, 10, 1, true), PIPE_RIM, pipeMid.x, pipeMid.y, pipeMid.z, pipeQuat, anchor);
    };
    function branchPipe(anchor, trunkH, branches) {
      pipePiece(new THREE.CylinderGeometry(PIPE_R, PIPE_R * 1.3, trunkH, 10, 1, true), PIPE, 0, trunkH / 2, 0, new THREE.Quaternion(), anchor);
      for (const [tilt, az, len] of branches) {
        pipeDir.set(Math.sin(tilt) * Math.cos(az), Math.cos(tilt), Math.sin(tilt) * Math.sin(az));
        pipeQuat.setFromUnitVectors(AXIS_Y, pipeDir);
        pipeMid.set(0, trunkH, 0).addScaledVector(pipeDir, len / 2);
        pipePiece(new THREE.CylinderGeometry(PIPE_R, PIPE_R, len, 10, 1, true), PIPE, pipeMid.x, pipeMid.y, pipeMid.z, pipeQuat, anchor);
        pipeTip.set(0, trunkH, 0).addScaledVector(pipeDir, len);
        pipeRim(anchor, pipeTip, pipeDir);
      }
    }
    function windingPipe(anchor, mirror, s) {               // a winding tunnel that dips back into the ground
      const pts = [
        new V3(-mirror * 2.3 * s, 0.05, -2.7 * s), new V3(-mirror * 1.2 * s, 1.5 * s, -1.2 * s),
        new V3(0, 2.1 * s, 0.2 * s),
        new V3(mirror * 1.2 * s, 1.4 * s, 1.5 * s), new V3(mirror * 2.3 * s, 0.05, 2.9 * s)
      ];
      const curve = new THREE.CatmullRomCurve3(pts);
      pipePiece(new THREE.TubeGeometry(curve, 28, PIPE_R, 10, false), PIPE, 0, 0, 0, new THREE.Quaternion(), anchor);
      pipeRim(anchor, pts[0], curve.getTangentAt(0).multiplyScalar(-1));
      pipeRim(anchor, pts[4], curve.getTangentAt(1));
    }
    let pseed = 71; const prand = () => { pseed = (pseed * 16807) % 2147483647; return pseed / 2147483647; };
    const pipePlaced = [];
    // scattered over the same wide reach as the far mushrooms (21° to 135° from the pole), so the
    // pipes are not confined to the old, much smaller rim either (Moshe 6.12)
    for (let i = 0, pipes = 0; i < 1200 && pipes < 22; i++) {
      const theta = Math.acos(cosMin + (cosMax - cosMin) * prand()), phi = prand() * Math.PI * 2;
      const dir = dirAtAngle(theta, phi), lx = dir.dot(SIDE) * R, lz = dir.dot(FRONT) * R;
      if (!clear(lx, lz, 4.5) || pipePlaced.some(([px, pz]) => Math.hypot(lx - px, lz - pz) < 7)) continue;
      if (prand() < 0.5) {
        const n = prand() < 0.6 ? 2 : 3, trunkH = 2.3 + prand() * 1.6, branches = [];
        for (let k = 0; k < n; k++) branches.push([Math.PI * (0.22 + prand() * 0.12), (k / n) * Math.PI * 2 + prand(), 2.4 + prand() * 1.6]);
        branchPipe(dir, trunkH, branches);
      } else windingPipe(dir, prand() < 0.5 ? 1 : -1, 0.85 + prand() * 0.3);
      pipePlaced.push([lx, lz]);
      pipes++;
    }
    // a winding river across the far side's valleys (Moshe 6.12, follow-up: "add a winding river"):
    // a single blue tube, its waypoints true spherical directions like the far mushrooms and pipes,
    // each settled a little below the ground it sits over so it reads as a bed, not a pipe on top.
    (function buildRiver() {
      const RIVER = 0x2f7fc1, RIVER_R = 0.75;
      const waypoints = [[0.55, 0.85], [0.78, 1.15], [1.05, 1.35], [1.35, 1.55], [1.6, 1.8], [1.9, 2.0], [2.15, 2.25]];
      const pts = waypoints.map(([theta, phi]) => {
        const dir = dirAtAngle(theta, phi), lx = dir.dot(SIDE) * R, lz = dir.dot(FRONT) * R;
        return C.clone().addScaledVector(dir, R + terrainH(lx, lz) - 0.3);
      });
      const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, RIVER_R, 8, false);
      const riverGeo = geo.index ? geo.toNonIndexed() : geo;
      riverGeo.userData.homeSurface = "water";
      out.push(vcolor(riverGeo, RIVER));
    })();
    // Keep repeats merged, but give bark, leaves, rocks and buildings their own
    // shared surface. Geometry already uses world metres, unlike imported models.
    const groups = new Map();
    for (const geo of parts) {
      const surface = geo.userData.homeSurface || "masonry";
      if (!groups.has(surface)) groups.set(surface, []);
      groups.get(surface).push(geo);
    }
    const sceneryMat = surface => {
      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85 });
      return surface === "water" ? mat : Grain.surface(mat, surface);
    };
    for (const [surface, geos] of groups) {
      const mesh = new THREE.Mesh(mergeGeos(geos), sceneryMat(surface));
      mesh.name = "home-scenery:" + surface;
      G.add(mesh);
    }
    const mat = sceneryMat("masonry");
    // Clone loaded materials so their texture maps stay intact and no other model
    // is changed. World sampling also works on the six instanced houses below.
    const modelMaterials = new Map();
    const modelGrain = h => h.model.traverse(o => {
      if (!o.isMesh) return;
      const finish = source => {
        if (!modelMaterials.has(source)) modelMaterials.set(source, Grain.surface(source.clone(), "masonry", true));
        return modelMaterials.get(source);
      };
      o.material = Array.isArray(o.material) ? o.material.map(finish) : finish(o.material);
    });
    const castleStandIn = new THREE.Mesh(mergeGeos(castleParts), mat), castle = new THREE.Group();
    stand(castle, CX, CZ, -0.3, 0, 0);
    G.add(castleStandIn); G.add(castle);
    Models.load("castle", castle, castleStandIn, { onReady: modelGrain });
    // the six houses share one file, drawn as instances: one draw call per part of the model, not six
    const houseStandIn = new THREE.Mesh(mergeGeos(houseParts), mat), hold = new THREE.Group();
    hold.visible = false;
    G.add(houseStandIn); G.add(hold);
    Models.load("toadhouse", hold, houseStandIn, { onReady: (h) => {
      modelGrain(h);
      const places = HOUSES.map(([x, z]) => { stand(tmp, x, z, -0.1, 0, 0); tmp.updateMatrix(); return tmp.matrix.clone(); });
      hold.updateMatrixWorld(true);
      const inv = hold.matrixWorld.clone().invert();
      h.model.traverse(o => {
        if (!o.isMesh) return;
        const rel = inv.clone().multiply(o.matrixWorld), im = new THREE.InstancedMesh(o.geometry, o.material, places.length);
        places.forEach((p, i) => im.setMatrixAt(i, p.clone().multiply(rel)));
        im.frustumCulled = false; im.castShadow = true; im.name = "toadhouse";
        G.add(im);
      });
    } });
    // the lamp's warm glow (its own unlit mesh)
    lamp = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffd070 }));
    stand(lamp, 2.4, -2.4, 2.45, 2.4, 0);
    G.add(lamp);
  }

  function glowMat(color, opacity) {
    return new THREE.MeshBasicMaterial({ color, transparent: true, opacity: opacity === undefined ? 0.8 : opacity, blending: THREE.AdditiveBlending, depthWrite: false });
  }
  // a shooting star: a bright head and a tail along the way it came
  function makeComet(color) {
    const g = new THREE.Group();
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 8), glowMat(color, 0.85));
    const tailGeo = new THREE.ConeGeometry(0.7, 1, 12, 1, true); tailGeo.translate(0, -0.5, 0);   // tip at y = -1
    const tail = new THREE.Mesh(tailGeo, glowMat(color, 0.45));
    g.add(head); g.add(tail); g.visible = false;
    G.add(g);
    return { g, head, tail, last: new V3(), color };
  }
  const _q = new THREE.Quaternion(), _y = new V3(0, 1, 0), _v = new V3();
  // put the comet at pos, its tail pointing back along the motion; the head stays visible from far away
  function placeComet(cm, pos, camera, dt) {
    _v.subVectors(pos, cm.last);
    const speed = dt > 0 ? _v.length() / dt : 0;
    cm.g.position.copy(pos);
    if (_v.lengthSq() > 1e-6) cm.tail.quaternion.copy(_q.setFromUnitVectors(_y, _v.normalize().negate()));
    cm.tail.scale.set(1, clamp(speed * 0.05, 0.5, 14), 1);
    const far = camera.position.distanceTo(pos);
    cm.head.visible = far > 30;                       // close up the character shows; far away, a bright star
    cm.head.scale.setScalar(Math.max(1, far / 70));
    cm.last.copy(pos);
  }

  function withModel(id, g, keep) {
    const standIn = new THREE.Group(); standIn.name = "stand-in";
    for (const c of g.children.slice()) if (!keep.includes(c)) standIn.add(c);
    g.add(standIn);
    return Models.load(id, g, standIn);
  }
  // each character stands in an outer group (placed by stand) with a body pivot inside it, which
  // the gestures hop, lean, sway and turn (issue #92), so they never fight the placing
  const bodies = {};
  function friend(who, id, made) {
    const g = new THREE.Group(), body = new THREE.Group();
    g.add(body); body.add(made.g); withModel(id, body, []); G.add(g);
    bodies[who] = body;
    return g;
  }

  function buildCast() {
    cast.brother = friend("brother", "luigi", Characters.brother({ height: 1.8, lantern: true, lit: true }));
    const ape = Characters.bigApe();
    ape.arms.forEach((a, i) => { a.rotation.z = (i ? -1 : 1) * 2.8; });     // arms down, as at the end of star 2
    cast.ape = friend("ape", "dk", ape);
    cast.dino = friend("dino", "yoshi", Characters.dinosaur());
    cast.toad = friend("toad", "toad", Characters.mushroomFriend());
    const v = Characters.youngVillain();
    withModel("bowserjr", v.g, [v.brush]);
    cast.jr = new THREE.Group(); bodies.jr = new THREE.Group();
    cast.jr.add(bodies.jr); bodies.jr.add(v.g);
    G.add(cast.jr);
    cast.jrBrush = v.brush;
    for (const [who, , , col] of FLUNG) comets[who] = makeComet(col);
    comets.jr = makeComet(0xc060ff);
    // the paint whirl around the friends
    swirl = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(5.2 - k * 0.8, 0.22 + k * 0.06, 6, 48), glowMat([0xb050ff, 0xff60c0, 0x6040ff][k], 0.7));
      ring.rotation.x = Math.PI / 2; ring.position.y = 0.6 + k * 1.1;
      swirl.add(ring);
    }
    stand(swirl, 0, 0.4, 0, 0, 2);
    swirl.visible = false;
    G.add(swirl);
  }

  // the rainbow trail of the homecoming: from the Furnace Moon to the village, around Wind Gardens
  function buildRainbow(planets) {
    const fm = planets[3];
    const a = fm.center.clone().addScaledVector(C.clone().sub(fm.center).normalize(), fm.radius * 1.4);
    const pts = [a, new V3(150, 640, -760), C.clone().addScaledVector(UP.clone().multiplyScalar(0.75).addScaledVector(BACK, 0.65).normalize(), R + 150),
      surf(-16, -12, 22), surf(-10, -2, 7), surf(-6.5, 3.2, 0.7)];
    const main = new THREE.CatmullRomCurve3(pts, false, "centripetal");
    const N = 400, samples = main.getSpacedPoints(N);
    const tubes = [0xff4a4a, 0xffd84a, 0x4ac0ff].map((col, k) => {
      const off = samples.map((p, i) => {
        const t = main.getTangentAt(i / N), side = new V3().crossVectors(t, UP);
        if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
        return p.clone().addScaledVector(side.normalize(), (k - 1) * 0.55);
      });
      const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(off), 700, 0.28, 6, false), new THREE.MeshBasicMaterial({ color: col }));
      m.frustumCulled = false; m.visible = false;
      G.add(m);
      return m;
    });
    rainbow = { curve: main, length: main.getLength(), tubes };
  }

  function build() {
    if (built) return;
    built = true;
    G = new THREE.Group(); G.name = "home-star"; G.visible = false;
    env.scene.add(G);
    buildGround();
    buildScenery();
    glow = new THREE.Mesh(new THREE.SphereGeometry(R * 1.12, 32, 20), new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.16, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.position.copy(C);
    G.add(glow);
    buildCast();
    buildRainbow(env.planets);
  }

  // ============================================================
  // running a scene
  // ============================================================
  function hero() { return env.player; }
  function placeAll() {
    for (const k of ["brother", "ape", "dino", "toad"]) { const s = SPOTS[k]; stand(cast[k], s.x, s.z, 0, s.x * 0.3, 9); cast[k].visible = true; }
    const s = SPOTS.hero; stand(hero(), s.x, s.z, 0, 0, 9);
    for (const k in comets) comets[k].g.visible = false;
    cast.jr.visible = false; swirl.visible = false;
    rainbow.tubes.forEach(t => { t.visible = false; });
  }

  function start(kind) {
    build();
    G.visible = true;
    placeAll();
    run = { kind, t: 0, real: 0, clock: 0, done: false, said: {}, fly: {}, fireworks: 0, beats: beatsOf(kind), beat: 0, gate: null, waiting: false, dt: 0, heroBody: null, plan: null };
    clearGestures();
    Dialogue.clear();
    if (kind === "ending") {
      for (const k of ["brother", "ape", "dino", "toad"]) cast[k].visible = false;
      rainbow.tubes.forEach(t => { t.visible = true; t.geometry.setDrawRange(0, 0); });
      cast.jr.visible = true;
    }
    env.camera.up.copy(UP);
  }
  function stop() {
    if (built) clearGestures();
    Voices.stop();
    if (env.showNext) env.showNext(false);
    run = null;
    Dialogue.clear();
    if (G) G.visible = false;
    WindGardens.arrivalDetail(1);
    env.playerRig.position.set(0, 0, 0);
    env.playerRig.rotation.set(0, 0, 0);
  }
  // who everyone looks at: the speaker of the line being said, the young villain while he is over
  // the village (the opening), or nobody in particular (null: the hero)
  function attention() {
    if (!run || run.done) return null;
    const g = run.gate;
    if (g && !g.acked && g.b.who !== "narrator" && cast[g.b.who] && cast[g.b.who].visible) return g.b.who;
    if (run.kind === "intro" && cast.jr.visible && run.t >= 9 && run.t < 17.4) return "jr";
    return null;
  }
  function once(key, fn) { if (!run.said[key]) { run.said[key] = true; fn(); } }

  // the hero's look while a scene moves him: walk cycle off, in the air or standing; then his
  // gestures' body motion and lift (a hop) on his rig, over what poseHero set this frame
  function poseHero(dt, up, air, lift) {
    const P = env.P;
    P.vel.set(0, 0, 0); P.grounded = !air; P.climbing = false; P.punchT = 0;
    env.poseHero(dt, up);
    const r = env.playerRig, b = run && run.heroBody;
    r.position.y += lift || 0;
    if (b) { r.position.y += b.y; r.rotation.x += b.rx; r.rotation.z += b.rz; r.rotation.y += b.ry; }
  }

  // ---------------- gestures and behaviour (issue #92) ----------------
  const WHO = ["hero", "brother", "ape", "dino", "toad", "jr"];
  const actW = (real, at, dur) => smooth(at, at + 0.3, real) * (1 - smooth(at + dur - 0.35, at + dur, real));
  const objOf = who => who === "hero" ? hero() : cast[who];
  // each character's gestures now, in layers (the later ones over the earlier): { who: [[name, k, face], ...] }
  function plan() {
    const real = run.real, t = run.t, out = {};
    for (const w of WHO) out[w] = [];
    const put = (who, name, k, face) => { if (k > 0.001) out[who].push([name, k, face]); };
    const acts = ACTS[run.kind];
    // 1. talking with the hands while the line is said, unless an act of his starts with it
    for (const [at, who, text] of LINES[run.kind]) {
      if (acts.some(a => a[1] === who && Math.abs(a[0] - at) < 0.6)) continue;
      put(who, "talk", actW(real, at, clamp(1 + text.length * 0.06, 1.6, 3.4)));
    }
    // 2. what follows the scene's events
    if (run.kind === "intro") {
      // the young villain over the village: everyone turns round to him (he comes down behind
      // them, over the house), and cowers from the whirl of paint, still facing him
      for (const [who] of FLUNG) if (!run.fly[who]) {
        put(who, "look", smooth(9.15, 9.8, t) * (1 - smooth(16.6, 17.2, t)), "jr");
        put(who, "cower", smooth(12, 12.8, t) * (1 - smooth(17.2, 17.6, t)), "jr");
      }
    } else {
      const f = run.fly.hero;
      if (f && f.landT < 0) put("hero", "wide", 1);                         // riding the rainbow, arms out
      for (const w of WHO) put(w, "wave", smooth(WAVE_AT, WAVE_AT + 0.7, real));    // goodbye, as the camera pulls away
    }
    // 2b. listening: the others standing by turn half round toward whoever speaks
    const standing = w => run.kind === "intro" ? !run.fly[w] && objOf(w).visible : !!(run.fly[w] && run.fly[w].home);
    for (const [at, who, text] of LINES[run.kind]) {
      const k = 0.6 * actW(real, at, clamp(1 + text.length * 0.06, 1.6, 3.4) + 0.6);
      if (k > 0.001 && standing(who)) for (const w of WHO) if (w !== who && standing(w)) put(w, "look", k, who);
    }
    // 3. the acts
    for (const [at, who, name, dur, face] of acts) put(who, name, actW(real, at, dur), face);
    // 4. flung into space: the friends flail, the hero flies with a fist forward
    if (run.kind === "intro") for (const [who, , at] of FLUNG) {
      const f = run.fly[who];
      if (!f) continue;
      if (who === "hero") put("hero", "fly", smooth(at, at + 0.5, t));
      else put(who, "flail", 1);
    }
    return out;
  }
  const _fp = new V3();
  // the turn toward another character (face), about his own up, at most 1.2 rad
  function faceYaw(obj, face) {
    const o = objOf(face);
    if (!o) return 0;
    o.getWorldPosition(_fp); obj.worldToLocal(_fp);
    return clamp(Math.atan2(_fp.x, _fp.z), -1.2, 1.2);
  }
  // what the hero's face shows between his gestures (js/hero-face.js), on the same clock:
  // [from, to, face]; the last one that holds wins
  const MOODS = {
    intro: [
      [10.5, 14.8, "joy"],
      [17.0, 20.3, "surprise"],                    // the young villain has landed
      [20.3, 24.7, "anger"],                       // "What a boring star!"
      [24.7, 37.6, "fear"],                        // the whirl of paint; his friends torn away one by one
      [37.6, 43.2, "worry"]                        // "Light the lantern! I'll find you!"
    ],
    ending: [
      [9.3,  12.5, "joy"],
      [21.5, 24.4, "joy"]
    ]
  };
  function moodAt(real) {
    let m = null;
    for (const [from, to, face] of MOODS[run.kind] || []) if (real >= from && real < to) m = face;
    return m ? [m, 1] : null;
  }
  function bodyOf(who, layers) {
    const b = { y: 0, rx: 0, rz: 0, ry: 0 }, tt = run.clock, amp = who === "toad" ? BODY_TOAD : null;
    for (const [name, k, face] of layers) {
      if (BODY[name]) {
        const m = BODY[name](tt), a = amp && amp[name] || 1;
        b.y += ((m.y || 0) * a - b.y) * k; b.rx += ((m.rx || 0) * a - b.rx) * k; b.rz += ((m.rz || 0) * a - b.rz) * k;
      }
      if (face) b.ry += (faceYaw(objOf(who), face) - b.ry) * k;     // a layer without a face keeps the turn of those under it
    }
    return b;
  }
  // set this frame's gestures: the hero's before he is posed (the scene poses him), the others'
  // arms and heads through Characters.gesture, and every body pivot
  function gestures() {
    const p = run.plan = plan();
    env.P.gesture = p.hero.filter(([n]) => n !== "hop").map(([name, k]) => ({ name, k }));
    env.P.mood = moodAt(run.real);
    run.heroBody = bodyOf("hero", p.hero);
    for (const w of WHO) {
      if (w === "hero") continue;
      Characters.gesture(cast[w], p[w].map(([n, k]) => [n, k]));
      const b = bodyOf(w, p[w]), body = bodies[w];
      body.position.y = b.y; body.rotation.set(b.rx, b.ry, b.rz);
    }
  }
  function clearGestures() {
    if (env.P) env.P.gesture = env.P.mood = null;
    if (run) run.heroBody = null;
    for (const w in bodies) { bodies[w].position.set(0, 0, 0); bodies[w].rotation.set(0, 0, 0); Characters.gesture(cast[w], null); }
  }
  function flyCharacter(obj, pos, prev, up) {
    obj.position.copy(pos);
    const d = pos.clone().sub(prev);
    if (d.lengthSq() > 1e-6) orient(obj, up, d);
  }
  function bezier(a, b, c, k, out) {
    const o = 1 - k;
    return out.set(0, 0, 0).addScaledVector(a, o * o).addScaledVector(b, 2 * o * k).addScaledVector(c, k * k);
  }
  const camPos = new V3(), camLook = new V3();
  function camTo(pos, look, k) {
    const cam = env.camera;
    if (k >= 1) { cam.position.copy(pos); camLook.copy(look); }
    else { cam.position.lerp(pos, k); camLook.lerp(look, k); }
    cam.lookAt(camLook);
  }

  const meadow = (s, l, h) => WindGardens.worldPos(s, l, h);
  const arrivalHeight = 38, arrivalStart = -17, impactSpot = -1.5;
  function windFlight(f, planet, launch) {
    // Leave the village on the existing arc. From well outside Wind Gardens,
    // turn around its centre at altitude before descending along the meadow.
    const turn = 0.23;
    const edge = bezier(f.from, f.mid, f.end, turn, new V3()).sub(planet.center);
    const approach = meadow(arrivalStart, 0, 0).sub(planet.center).normalize();
    const edgeRadius = edge.length();
    edge.normalize();
    const axis = new V3().crossVectors(edge, approach).normalize();
    const angle = edge.angleTo(approach);
    const turnTime = Math.sqrt(turn / 2);
    const approachTime = (APPROACH - launch) / f.dur;
    return (t, k, out) => {
      if (t >= APPROACH) {
        const d = clamp((t - APPROACH) / (TOUCHDOWN - APPROACH), 0, 1);
        return out.copy(meadow(lerp(arrivalStart, impactSpot, d), 0, arrivalHeight * (1 - d * d)));
      }
      if (k < turnTime) return bezier(f.from, f.mid, f.end, 2 * k * k, out);
      const d = smooth(turnTime, approachTime, k);
      return out.copy(edge).applyAxisAngle(axis, d * angle)
        .multiplyScalar(lerp(edgeRadius, planet.radius + arrivalHeight, d)).add(planet.center);
    };
  }

  function meadowCamera(t, landing, reduced) {
    const recover = smooth(1.7, 3.7, t);
    const reveal = smooth(3.7, 4.75, t);
    const settle = smooth(6.08, INTRO_END - TOUCHDOWN, t);
    const mill = WindGardens.windmillView();
    // Cut along his line of sight past the foreground rise. This lets the
    // real mill and its sails read clearly while the ravine still shows the distance.
    if (t >= 4.75 && t < 6.08) return { pos: meadow(56, 1.5, 15), look: mill };
    // The low side view keeps the body in frame. Swing behind his shoulder
    // as he stands, so his gaze leads the player to the sails on the horizon.
    const crane = reduced ? (t >= 3.85 ? 1 : 0) : reveal;
    const pos = meadow(lerp(-2.5, -11.5, crane), lerp(4.4, 2.4, crane),
      lerp(lerp(1.35, 2.9, recover), 9.5, crane));
    const look = landing.clone().addScaledVector(env.P.up, lerp(.42, 1.3, recover))
      .lerp(mill, .085 * crane);
    const follow = env.landingFollow();
    pos.lerp(follow.pos, settle); look.lerp(follow.look, settle);
    return { pos, look };
  }

  function recoverAtLanding(t, dt) {
    const P = env.P, rig = env.playerRig, reduced = env.reducedMotion();
    const slide = 1 - Math.pow(1 - clamp(t / .48, 0, 1), 3);
    const landing = meadow(lerp(impactSpot, 0, slide), 0, 0);
    const up = P.up.copy(landing).sub(env.planets[0].center).normalize();
    const forward = meadow(2, 0, 0).sub(landing);
    const lookAround = .58 * smooth(1.25, 1.9, t) - 1.2 * smooth(1.9, 2.55, t) + .62 * smooth(2.55, 3.65, t);
    const scanBody = smooth(2.25, 3.05, t);
    hero().position.copy(landing); P.pos.copy(landing);
    orient(hero(), up, forward.applyAxisAngle(up, lookAround * scanBody));
    poseHero(dt, up, false);

    const fall = smooth(0, .36, t), prop = smooth(1.3, 1.95, t), kneel = smooth(2.45, 3.2, t);
    const stand = smooth(3.25, 3.85, t);
    rig.rotation.x = -1.53 * fall + .38 * prop + 1.58 * kneel - .43 * stand;
    rig.position.y = .28 * fall - .10 * prop * (1 - kneel) - .47 * kneel + .19 * stand;
    const crouch = fall * .24 + kneel * .82 - stand * 1.06;
    const { bones, restRot } = hero().userData;
    if (bones.Head_011) {
      bones.Head_011.rotation.x = restRot.Head_011.x + lookAround * (1 - scanBody);
      bones.Head_011.rotation.z = restRot.Head_011.z + .26 * prop * (1 - kneel);
    }
    if (bones.LegL_03) bones.LegL_03.rotation.z -= crouch * .65;
    if (bones.LegR_06) bones.LegR_06.rotation.z += crouch * .36;
    if (bones.KneeL_04) bones.KneeL_04.rotation.z += crouch;
    if (bones.KneeR_07) bones.KneeR_07.rotation.z -= crouch * .8;
    if (bones.ArmR_026) bones.ArmR_026.rotation.x -= .65 * prop * (1 - stand);

    once("touchdown", () => env.touchdown(landing, up));
    const frame = meadowCamera(t, landing, reduced);
    env.camera.up.copy(up);
    camTo(frame.pos, frame.look, 1);
  }

  // ---------------- the opening ----------------
  function updateIntro(dt) {
    const t = run.t, cam = env.camera, A = env.Audio;
    // shot 1 and 2: from space down to the village (0 to 9 s)
    if (t < 9) {
      const k = smooth(0, 6.5, t);
      const far = C.clone().addScaledVector(FRONT.clone().multiplyScalar(0.55).addScaledVector(UP, 0.5).addScaledVector(SIDE, 0.65).normalize(), R * 6.5);
      const near = surf(3.2, 8.6, 2.0);
      const look = surf(0, -1, 1.6).lerp(C, 1 - k);
      camPos.copy(far).lerp(near, k);
      if (k < 1) camPos.addScaledVector(UP, Math.sin(k * Math.PI) * 30);
      camTo(camPos.addScaledVector(SIDE, -smooth(6.5, 9, t) * 1.5), look, 1);
    }
    // shot 3: the young villain comes down over the house (9 to 12.5 s)
    if (t >= 9 && !run.said.jr) { run.said.jr = true; cast.jr.visible = true; A.roar(); Characters.startle(); }   // everyone starts at him
    if (t >= 9 && t < 22) {
      const k = smooth(9, 11.5, t), hover = 0.25 * Math.sin(t * 3);
      const leaving = smooth(17.4, 19.5, t);
      const p = surf(0.6, -3.2, lerp(26, 5.2, k) + hover);
      if (leaving > 0) p.addScaledVector(UP, leaving * 60).add(env.planets[1].center.clone().sub(p).normalize().multiplyScalar(leaving * 90));
      cast.jr.position.copy(p);
      orient(cast.jr, dirAt(0.6, -3.2), FRONT);
      if (leaving > 0) { comets.jr.g.visible = true; placeComet(comets.jr, p, cam, dt); } else comets.jr.last.copy(p);
      // the brush: raised while he comes down, sweeping round and round once the whirl starts
      cast.jrBrush.rotation.x = t < 12 ? -1.2 : -1.2 + 0.9 * Math.sin((t - 12) * 7);
      cast.jr.visible = leaving < 0.95;
    }
    if (t >= 9 && t < 15) {
      const k = smooth(9, 12, t);
      camTo(surf(lerp(1.7, 4.5, k), lerp(8.6, 9.6, k), lerp(2.0, 2.3, k)), surf(0, -1.5, lerp(1.6, 3.3, k)), 1);
    }
    // shot 4: the whirl of paint (12 to 17.5 s)
    if (t >= 12 && t < 17.6) {
      once("whirl", () => A.fire());
      swirl.visible = true;
      const k = smooth(12, 13.2, t), fade = 1 - smooth(16.6, 17.6, t);
      swirl.scale.setScalar(Math.max(0.01, k * fade));
      swirl.children.forEach((r, i) => { r.rotation.z = t * (2.2 + i * 0.9) * (i % 2 ? -1 : 1); r.position.y = 0.6 + i * 1.1 + 0.3 * Math.sin(t * 4 + i); });
      if (Math.floor(t * 6) !== Math.floor((t - dt) * 6)) env.Particles.spawn(surf((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 6, 1 + Math.random() * 2.5), 0xb050ff, 10, 3);
    } else swirl.visible = false;
    // the friends are flung one by one
    for (const [who, star, at, col] of FLUNG) {
      const obj = who === "hero" ? hero() : cast[who];
      let f = run.fly[who];
      if (t >= at && !f) {
        const s = SPOTS[who], from = surf(s.x, s.z, 0), target = env.planets[star];
        const end = who === "hero" ? meadow(impactSpot, 0, 0)
          : target.center.clone().addScaledVector(C.clone().sub(target.center).normalize(), target.radius);
        f = run.fly[who] = { from, mid: from.clone().addScaledVector(UP, 45).addScaledVector(end.clone().sub(from).normalize(), 40), end, dur: who === "hero" ? TOUCHDOWN - at : 7, prev: from.clone() };
        if (who === "hero") f.route = windFlight(f, target, at);
        env.Particles.spawn(from.clone().addScaledVector(UP, 1), col, 30, 5);
        env.Particles.spawn(from.clone().addScaledVector(UP, 1), 0xb050ff, 24, 4);
        A.boom();
        comets[who].g.visible = true; comets[who].last.copy(from);
      }
      if (!f) continue;
      if (f.route && t >= TOUCHDOWN) { comets[who].g.visible = false; continue; }
      const k = clamp((t - at) / f.dur, 0, 1);
      const pos = f.route ? f.route(t, k, new V3()) : bezier(f.from, f.mid, f.end, k * k * (1.6 - .6 * k), new V3());
      const up = f.route ? UP.clone().lerp(pos.clone().sub(env.planets[0].center).normalize(), smooth(.38, .9, k)).normalize() : UP;
      flyCharacter(obj, pos, f.prev, up);
      placeComet(comets[who], pos.clone().addScaledVector(up, 0.8), cam, dt);
      comets[who].g.visible = k < 0.97;
      if (who !== "hero" && k > 0.6) obj.visible = false;        // far away: only the shooting star is left
      if (who !== "hero" && obj.visible) Characters.drive(obj, { air: true });
      f.prev.copy(pos);
      f.up = up;
    }
    // shot 5: the wide view of the friends scattering (15 to 17.6 s), then follow the hero (17.6 s on)
    if (t >= 15 && t < 17.6) {
      const k = smooth(15, 17.4, t);
      camTo(surf(lerp(4.5, 2, k), lerp(9.6, 18, k), lerp(2.3, 12, k)), surf(0, -3, lerp(3.3, 16, k)), Math.min(1, dt * 3));
    }
    const hf = run.fly.hero;
    if (t >= APPROACH) {
      once("arrival-sky", () => {
        WindGardens.arrivalDetail(.6);
        env.arrivalSky();
      });
      WindGardens.advanceMill(env.reducedMotion() ? 0 : dt);
    }
    if (t >= TOUCHDOWN) {
      recoverAtLanding(Math.min(t, INTRO_END) - TOUCHDOWN, dt);
      if (t >= INTRO_END) finish();
      return;
    }
    if (hf && t >= 17.6) {
      once("follow", () => {
        for (const k of ["brother", "ape", "dino", "toad"]) cast[k].visible = false;    // far away now: only their shooting stars
      });
      const dir = hero().position.clone().sub(run.heroLast || hf.from);
      run.heroLast = hero().position.clone();
      if (dir.lengthSq() > 1e-6) {
        dir.normalize();
        run.camDir = run.camDir ? run.camDir.lerp(dir, Math.min(1, dt * 4)).normalize() : dir.clone();
        const pos = hero().position.clone().addScaledVector(run.camDir, -11).addScaledVector(hf.up, 3.5);
        const look = hero().position.clone().addScaledVector(hf.up, .8);
        const blend = smooth(22, TOUCHDOWN, t);
        if (blend > 0) {
          const frame = meadowCamera(0, hero().position, env.reducedMotion());
          pos.lerp(frame.pos, blend); look.lerp(frame.look, blend);
        }
        cam.up.copy(hf.up);
        camTo(pos, look, 1);
      }
    }
    // the hero's pose: standing, then in the air from the moment he is flung
    const heroUp = hf ? hf.up : UP;
    poseHero(dt, heroUp, !!hf);
    env.P.pos.copy(hero().position);
  }

  // ---------------- the homecoming ----------------
  const ORDER = ["hero", "brother", "dino", "toad", "ape", "jr"];
  function updateEnding(dt) {
    const t = run.t, cam = env.camera, A = env.Audio, L = rainbow.length;
    once("title", () => A.launch());
    // the flight along the rainbow (0 to about 7 s)
    const gap = 3.2 / L, lead = smooth(0, 6.6, t) * (1 + gap * (ORDER.length - 1));
    rainbow.tubes.forEach(tb => tb.geometry.setDrawRange(0, Math.floor(tb.geometry.index.count * clamp(lead + 0.004, 0, 1) / 3) * 3));
    let leadPos = null, leadTan = null;
    ORDER.forEach((who, i) => {
      const obj = who === "hero" ? hero() : cast[who];
      const u = lead - i * gap;
      const s = SPOTS[who];
      if (u < 0) { obj.visible = false; return; }
      obj.visible = true;
      let f = run.fly[who];
      if (!f) f = run.fly[who] = { prev: rainbow.curve.getPointAt(0), landT: -1 };
      if (u < 1) {
        const p = rainbow.curve.getPointAt(Math.min(u, 1)), tan = rainbow.curve.getTangentAt(Math.min(u, 1));
        const up = new V3().crossVectors(tan, new V3().crossVectors(UP, tan)).normalize();
        if (up.lengthSq() < 0.5) up.copy(UP);
        p.addScaledVector(up, 0.45);
        flyCharacter(obj, p, f.prev, up);
        f.prev.copy(p); f.up = up;
        if (who !== "hero") Characters.drive(obj, { air: true });
        if (i === 0) { leadPos = p; leadTan = tan; }
      } else {
        // landed: a little hop from the end of the rainbow to his place by the house
        if (f.landT < 0) { f.landT = t; f.from = f.prev.clone(); env.Particles.spawn(f.from, 0xffe08a, 14, 3); A.land(); }
        const k = smooth(0, 0.8, t - f.landT), to = surf(s.x, s.z, 0);
        const p = f.from.clone().lerp(to, k).addScaledVector(UP, Math.sin(k * Math.PI) * 1.6);
        obj.position.copy(p);
        orient(obj, dirAt(s.x, s.z), surf(0, 9).sub(to));
        f.up = UP;
        f.home = k >= 1;
      }
    });
    // the camera rides beside the hero, then settles in front of the village
    if (t < 6.2 && leadPos) {
      const side = new V3().crossVectors(leadTan, UP); if (side.lengthSq() < 1e-6) side.set(1, 0, 0); side.normalize();
      run.camTan = run.camTan ? run.camTan.lerp(leadTan, Math.min(1, dt * 4)).normalize() : leadTan.clone();
      const want = leadPos.clone().addScaledVector(run.camTan, -9).addScaledVector(side, 4.5).addScaledVector(UP, 2.5);
      camTo(want, leadPos.clone().addScaledVector(run.camTan, -4), 1);
    } else if (t < 12) {
      const k = smooth(6.2, 8, t);
      camTo(surf(lerp(5, 3.5, k), lerp(14, 10.5, k), lerp(5, 2.6, k)), surf(0, -0.5, 1.8), Math.min(1, dt * 2.5));
    }
    // everyone home: cheer, and fireworks over the house
    if (t > 8.6) once("cheer", () => A.victory());
    if (t > 9 && t < 12.5 && run.fireworks < Math.floor((t - 9) / 0.6)) {
      run.fireworks++;
      const cols = [0xff6080, 0xffe060, 0x60d0ff, 0x90ff70, 0xd080ff];
      env.Particles.spawn(surf((Math.random() - 0.5) * 10, -6 + Math.random() * 2, 9 + Math.random() * 4), cols[run.fireworks % cols.length], 60, 7);
      A.boom();
    }
    // the young villain waves his brush (lowered while he asks to stay, high when he may), the
    // hero hops for joy when they are home
    const jp = run.plan && run.plan.jr, gk = n => jp ? jp.reduce((m, [g, k]) => g === n ? Math.max(m, k) : m, 0) : 0;
    const shy = gk("shy"), joy = gk("up");
    cast.jrBrush.rotation.x = (-1.2 + 0.6 * Math.sin(t * 6)) * (1 - shy) * (1 - joy) - 0.1 * shy + (-2.0 + 0.3 * Math.sin(t * 9)) * joy * (1 - shy);
    const fh = run.fly.hero, hop = run.real > 16.8 && run.real < 20.6 ? Math.abs(Math.sin((run.real - 16.8) * 5.2)) * 0.7 * (1 - smooth(20.1, 20.6, run.real)) : 0;
    poseHero(dt, fh && fh.up ? fh.up : UP, !(fh && fh.home) || hop > 0.05, hop);
    // pull back to space: the Home Star with the rainbow arching down to it
    if (t >= 12) {
      const k = smooth(12, 15.5, t);
      const far = C.clone().addScaledVector(FRONT.clone().multiplyScalar(0.6).addScaledVector(UP, 0.7).addScaledVector(SIDE, -0.4).normalize(), R * 5);
      camTo(surf(3.5, 10.5, 2.6).lerp(far, k), surf(0, -0.5, 1.8).lerp(C, k), 1);
    }
    env.P.pos.copy(hero().position);
    if (t >= ENDING_END) finish();
  }

  // after the homecoming the last shot holds behind the victory screen, turning slowly
  function updateHold(dt) {
    run.hold = (run.hold || 0) + dt;
    const a = run.hold * 0.12;
    const dir = FRONT.clone().multiplyScalar(0.6 * Math.cos(a)).addScaledVector(SIDE, -0.6 * Math.sin(a) - 0.4 * Math.cos(a)).addScaledVector(UP, 0.7).normalize();
    camTo(C.clone().addScaledVector(dir, R * 5), C, 1);
    poseHero(dt, UP, false);
  }

  function finish(skipped = false) {
    if (!run || run.done) return;
    run.done = true;
    Dialogue.clear();
    for (const k in comets) comets[k].g.visible = false;
    swirl.visible = false;
    if (run.kind === "ending") {
      // everyone at his place by the house, the rainbow drawn in full
      for (const who of ORDER) {
        const obj = who === "hero" ? hero() : cast[who], s = SPOTS[who];
        obj.visible = true; stand(obj, s.x, s.z, 0, 0, 9);
      }
      env.playerRig.position.y = 0;
      rainbow.tubes.forEach(tb => tb.geometry.setDrawRange(0, Infinity));
    }
    env.onEnd(run.kind, skipped);
  }

  function update(dt) {
    if (!run) return;
    if (glow) glow.visible = env.camera.position.distanceTo(C) > R * 1.15;
    if (run.done) { if (run.kind === "ending") updateHold(dt); return; }
    // the scene clock: real seconds through the pace map (script seconds, which the scene code uses)
    run.clock += dt;                          // seconds since the scene began, waits included
    const cap = limit();
    run.real = Math.min(run.real + dt, cap);
    run.waiting = run.real >= cap;
    const was = run.t;
    run.t = scriptAt(run.kind, run.real);
    const sdt = run.t - was;
    gestures();
    if (run.kind === "intro") updateIntro(sdt); else updateEnding(sdt);
    if (run && !run.done) { run.dt = dt; beats(); }
  }
  // a tap or a key: straight to the end of the scene (not in its first moment, so the tap on Play does not skip it)
  function skip(force) { if (run && !run.done && (force || run.real > 0.3)) { Voices.stop(); env.showNext(false); finish(true); } }

  return {
    attach(e) { env = e; },
    start, update, skip, stop,
    get playing() { return !!run && !run.done; },
    get speaking() { return Voices.busy; },                 // index.html lowers the music under a voice
    get waiting() { return !!run && !run.done && run.waiting; },
    get windArrival() { return !!run && run.kind === "intro" && run.t >= APPROACH; },
    get arrivalSpace() { return 1 - smooth(APPROACH, TOUCHDOWN, run.t); },
    next, unlockSpeech() { Voices.unlock(); },
    voice: Voices,                                          // the same voices for the talking scenes in a level (issue #117)
    // what the friends look at (index.html passes it to Characters.look): whoever is speaking, the
    // young villain while he comes down over the house, else the hero's head (issue #92)
    lookPoint(out) {
      const who = attention();
      if (!who || who === "hero") return out.copy(env.P.pos).addScaledVector(UP, 1.3);
      cast[who].getWorldPosition(out);
      return out.addScaledVector(UP, (Dialogue.VOICES[who] ? Dialogue.VOICES[who].head : 1.5) * 0.85);
    },
    // the speaker himself keeps his own head (he talks to everyone, not to a point inside him)
    get lookSkip() { const who = attention(); return who && who !== "hero" ? cast[who] : null; },
    get kind() { return run ? run.kind : null; },
    debug: { get t() { return run ? run.t : -1; }, get real() { return run ? run.real : -1; }, get gate() { return run && run.gate ? { who: run.gate.b.who, text: run.gate.b.text, ready: run.gate.ready, acked: run.gate.acked } : null; }, LINES, NARRATION, PACE, VOICE, tone, Voices, speakTime, scriptAt, get done() { return !!run && run.done; }, cast, C, R, UP, surf, INTRO_END, ENDING_END,
      ACTS, WAVE_AT, bodies, get plan() { return run && run.plan; }, get attention() { return attention(); } }
  };
})();
