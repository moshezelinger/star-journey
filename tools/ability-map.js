"use strict";
// A map of Wind Gardens from above with the route, the three zones of ability coins and their
// coins (issue #114). Heights, sand, rock and water come from the game itself.
//   node tools/ability-map.js  -> docs/frames/ability/map.png
const path = require("path");
const fs = require("fs");
const H = require("./harness");

const S0 = -70, S1 = 92, L0 = -100, L1 = 100, STEP = 1;

(async () => {
  const h = await H.open({ query: "?q=low" });
  let data;
  try {
    data = await h.page.evaluate(([S0, S1, L0, L1, STEP]) => {
      const W = __dbg.WindGardens.debug, bio = W.biome(), cells = [];
      for (let s = S1; s >= S0; s -= STEP) {
        const row = [];
        for (let l = L0; l <= L1; l += STEP) {
          const wet = bio && bio.waterAt(s, l);
          row.push([+W.terrainH(s, l).toFixed(1), wet ? 1 : 0, bio ? (bio.surface(s, l) || "") : ""]);
        }
        cells.push(row);
      }
      return { cells, zones: W.layout.zones.map(z => ({ id: z.id, name: z.name, gift: z.gift, color: z.color, coins: z.coins, big: z.big })), planks: W.layout.planks, pedestal: W.layout.pedestal };
    }, [S0, S1, L0, L1, STEP]);
  } finally {
    await h.close();
  }

  // draw it on a plain page: s runs up, l to the right (the hero's right as he walks the route)
  const h2 = await H.open({ play: false, viewport: { width: 1000, height: 900 } });
  try {
    await h2.page.setContent(`<!doctype html><html dir="rtl"><body style="margin:0;background:#1b1f2a"><canvas id="c" width="1000" height="900"></canvas></body></html>`);
    await h2.page.evaluate(({ data, S0, S1, L0, L1, STEP }) => {
      const cv = document.getElementById("c"), g = cv.getContext("2d");
      const PX = 4, OX = 60, OY = 140;   // pixels per unit; margins
      const X = l => OX + (l - L0) * PX, Y = s => OY + (S1 - s) * PX;
      g.fillStyle = "#1b1f2a"; g.fillRect(0, 0, cv.width, cv.height);
      data.cells.forEach((row, i) => row.forEach(([hgt, wet, surf], j) => {
        let c;
        if (wet) c = [70, 150, 220];
        else if (hgt < -2) c = [60, 45, 35];                          // the trench and the canyon
        else if (surf === "rock") c = [150 + hgt, 150 + hgt, 150 + hgt];
        else if (surf === "dirt") c = [222, 200, 130];
        else c = [110, 185, 90];
        const k = Math.max(0, Math.min(1, hgt / 30));
        c = c.map(v => Math.round(v * (0.85 + 0.35 * k)));
        g.fillStyle = `rgb(${c})`; g.fillRect(X(L0 + j * STEP), Y(S1 - i * STEP), PX * STEP, PX * STEP);
      }));
      // height lines every 5 units
      g.strokeStyle = "rgba(40,40,40,.35)"; g.lineWidth = 1;
      data.cells.forEach((row, i) => row.forEach(([hgt], j) => {
        const r = row[j + 1], d = data.cells[i + 1] && data.cells[i + 1][j];
        if (hgt < 0) return;
        if ((r && Math.floor(r[0] / 5) !== Math.floor(hgt / 5)) || (d && Math.floor(d[0] / 5) !== Math.floor(hgt / 5))) g.fillStyle = "rgba(40,40,40,.4)", g.fillRect(X(L0 + j * STEP), Y(S1 - i * STEP), 2, 2);
      }));
      // the route and the bridge
      g.strokeStyle = "#e9c27a"; g.lineWidth = 6 * 1; g.beginPath(); g.moveTo(X(0), Y(-16)); g.lineTo(X(0), Y(Math.min(S1, 69))); g.stroke();
      g.fillStyle = "#8a5a2b";
      for (const p of data.planks) if (p.s0 < S1) g.fillRect(X(p.l - 2.8), Y(Math.min(S1, p.s1)), 5.6 * PX, (Math.min(S1, p.s1) - p.s0) * PX);
      g.fillStyle = "#666"; g.fillRect(X(-data.pedestal.half), Y(data.pedestal.s1), data.pedestal.half * 2 * PX, (data.pedestal.s1 - data.pedestal.s0) * PX);
      // 70 units from the route
      g.setLineDash([6, 6]); g.strokeStyle = "rgba(255,255,255,.55)"; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(X(-70), Y(S1)); g.lineTo(X(-70), Y(-16)); g.arc(X(0), Y(-16), 70 * PX, Math.PI, 0, true); g.lineTo(X(70), Y(S1)); g.stroke();
      g.setLineDash([]);
      // the zones
      const hex = c => "#" + c.toString(16).padStart(6, "0");
      const gifts = { ember: "גחלת (X)", cyclone: "ציקלון (C)", doubleJump: "קפיצה כפולה" };
      data.zones.forEach((z, zi) => {
        g.strokeStyle = hex(z.color); g.lineWidth = 3; g.beginPath();
        const pts = z.coins.concat([z.big]);
        pts.forEach((p, k) => (k ? g.lineTo(X(p[1]), Y(p[0])) : g.moveTo(X(p[1]), Y(p[0]))));
        g.stroke();
        z.coins.forEach((p, k) => {
          g.fillStyle = "#ffd84a"; g.strokeStyle = "#5a4300"; g.lineWidth = 2;
          g.beginPath(); g.arc(X(p[1]), Y(p[0]), 9, 0, 7); g.fill(); g.stroke();
          g.fillStyle = "#3a2a00"; g.font = "bold 12px DejaVu Sans, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
          g.fillText(String(k + 1), X(p[1]), Y(p[0]) + 1);
        });
        const [bs, bl] = z.big;
        g.fillStyle = hex(z.color); g.strokeStyle = "#fff"; g.lineWidth = 3;
        g.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 7 : 16; g.lineTo(X(bl) + r * Math.cos(a), Y(bs) + r * Math.sin(a)); } g.closePath(); g.fill(); g.stroke();
        // label
        g.font = "bold 17px DejaVu Sans, sans-serif"; g.textAlign = "center"; g.direction = "rtl";
        const label = "אזור " + (zi + 1) + ", " + z.name + ": " + gifts[z.gift] + (z.gift === "doubleJump" ? ", אחרי שני הקומבואים" : "");
        const w = g.measureText(label).width;
        const lx = Math.max(OX + w / 2 + 8, Math.min(X(L1) - w / 2 - 8, X(bl))), ly = Y(bs) + [84, -84, 44][zi];
        g.fillStyle = "rgba(20,20,30,.82)"; g.fillRect(lx - w / 2 - 6, ly - 13, w + 12, 26);
        g.fillStyle = "#fff"; g.fillText(label, lx, ly + 1);
      });
      // landing
      g.fillStyle = "#fff"; g.beginPath(); g.arc(X(0), Y(0), 7, 0, 7); g.fill();
      g.font = "15px DejaVu Sans, sans-serif"; g.textAlign = "left"; g.fillStyle = "#fff"; g.direction = "rtl";
      g.fillText("הנחיתה", X(0) + 64, Y(0) + 4);
      g.fillText("הגשר", X(0) + 46, Y(80));
      g.fillText("השוחה", X(0) + 50, Y(61));
      // title and legend
      g.font = "bold 24px DejaVu Sans, sans-serif"; g.textAlign = "center"; g.fillStyle = "#fff";
      g.fillText("גני הרוח מלמעלה: המסלול ושלושת אזורי מטבעות היכולת", cv.width / 2, 36);
      g.font = "15px DejaVu Sans, sans-serif";
      g.fillText("המסלול עולה למעלה, ימין המפה הוא ימין הגיבור. מטבע ממוספר: הסדר המוצע. כוכב: המטבע הגדול. קו מקווקו: 70 יחידות מהמסלול.", cv.width / 2, 66);
      g.fillText("ירוק: מישור, צהוב: דיונות, אפור: הרים, כחול: מים, חום כהה: השוחה והקניון. נקודות כהות: קווי גובה כל 5 יחידות.", cv.width / 2, 90);
    }, { data, S0, S1, L0, L1, STEP });
    const dir = path.join(__dirname, "..", "docs", "frames", "ability");
    fs.mkdirSync(dir, { recursive: true });
    await h2.page.screenshot({ path: path.join(dir, "map.png") });
    console.log("map: docs/frames/ability/map.png");
  } finally {
    await h2.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
