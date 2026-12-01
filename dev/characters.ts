// Dev-only contact sheet: bakes every character asset through the real registry
// (same resolution, outline and scale as the game) and lays them out on grass,
// once at native scale and once at 2×, plus the UI portraits.
import Phaser from "phaser";
import { ensureTexture, placeAsset } from "../src/render/registry";
import { art } from "../src/ui/art";

const W = Math.max(600, window.innerWidth - 40);
const range = (n: number) => [...Array(n).keys()];
const ROWS: readonly (readonly string[])[] = [
  range(8).flatMap((i) => [0, 1, 2].map((f) => `person_guest_${i}_${f}`)),
  range(8).flatMap((i) => [0, 1, 2].map((f) => `person_guest_${i + 8}_${f}`)),
  range(8).flatMap((i) => [0, 1, 2].map((f) => `person_guest_${i + 16}_${f}`)),
  // walking away (back view)
  range(12).flatMap((i) => [3, 4].map((f) => `person_guest_${i * 2}_${f}`)),
  [...["chef", "waiter"].flatMap((r) => [0, 1, 2].map((f) => `person_${r}_0_${f}`)), ...range(4).flatMap((i) => [0, 2].map((f) => `person_farmer_${i}_${f}`))],
  [...range(3).flatMap((i) => [`ojek_${i}_x`, `ojek_${i}_y_r`]), "ojek_0_x_r", "ojek_0_y"],
  [...range(3).flatMap((i) => [`motor_${i}_x`, `motor_${i}_y`]), "sepeda_0_x", "sepeda_1_y", "becak_x", "becak_y_r", "andong_x", "andong_y_r"],
  // animals: side (0/1) and rear (2/3) views
  ["ayam", "kucing", "monyet", "merpati", "rusa", "kuda"].flatMap((k) => [0, 1, 2, 3].map((f) => `${k}_${f}`)),
  ["burung_0", "burung_1", "camar_0", "camar_1"],
  // the four isometric facings of every moving vehicle: +gx, +gy, -gx, -gy
  ["ojek_0", "sepeda_0", "motor_0"].flatMap((k) => ["_x", "_y", "_x_r", "_y_r"].map((d) => k + d)),
  ["becak", "andong"].flatMap((k) => ["_x", "_y", "_x_r", "_y_r"].map((d) => k + d)),
  ["car_0", "angkot_0", "bajaj"].flatMap((k) => ["_x", "_y", "_x_r", "_y_r"].map((d) => k + d)),
  ["car_0_x", "car_1_y", "angkot_0_x", "angkot_2_y_r", "bajaj_x", "taxi_y", "bus_tj_x", "truck_x"],
  // statues and monuments
  ["manusia_patung", "ondel_ondel", "meriam"],
  ["lm_arjuna", "lm_globe", "lm_kwanim"],
  ["lm_tugu_pahlawan", "lm_tugu_jogja", "lm_monas"],
];

class Sheet extends Phaser.Scene {
  create(): void {
    this.cameras.main.setBackgroundColor(0x8fcf63);
    // ?rows=0,1&z=3 shows only some rows at one zoom (for close inspection)
    const q = new URLSearchParams(location.search);
    const pick = q.get("rows")?.split(",").map(Number);
    const rows = pick ? ROWS.filter((_, i) => pick.includes(i)) : ROWS;
    const zooms = q.get("z") ? [Number(q.get("z"))] : [1, 2];
    if (q.get("z")) document.body.classList.add("zoomed");
    let y = 10;
    for (const zoom of zooms) {
      for (const row of rows) {
        let x = 10;
        let rowH = 0;
        const imgs = row.map((key) => {
          ensureTexture(this, key);
          const img = placeAsset(this, key, 0, 0);
          img.setScale(img.scaleX * zoom);
          // ?fit=260 shrinks big scenery (monuments) to at most that many px tall
          const fit = Number(q.get("fit") ?? 0);
          if (fit > 0 && img.displayHeight > fit) img.setScale(img.scaleX * (fit / img.displayHeight));
          return img;
        });
        for (const img of imgs) {
          if (x + img.displayWidth > W - 10) {
            x = 10;
            y += rowH + 6;
            rowH = 0;
          }
          img.setPosition(x + img.displayWidth * img.originX, y + img.displayHeight * img.originY);
          // vehicle textures carry lots of empty margin around the bike
          x += img.displayWidth * (row[0]?.startsWith("person_") ? 1 : 0.62) + 4;
          rowH = Math.max(rowH, img.displayHeight);
        }
        y += rowH + 6;
      }
      y += 20;
    }
    this.scale.resize(W, y);
  }
}

new Phaser.Game({ type: Phaser.CANVAS, parent: "game", width: W, height: 1200, scene: Sheet, banner: false });

const ui = document.getElementById("ui");
if (ui) {
  const ids = ["pria", "wanita", "chef", "waiter"] as const;
  ui.innerHTML =
    ids.map((id) => `<div>${art(id, "art s32")}${art(id, "art")}<small>${id}</small></div>`).join("") +
    ["cook", "anak_sekolah", "tukang_ojek", "pegawai"].map((n) => `<div><img class="portrait" src="/assets/characters/${n}.svg" alt=""><small>${n}</small></div>`).join("");
}
