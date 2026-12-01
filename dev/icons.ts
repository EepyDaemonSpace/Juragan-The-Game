// Dev-only contact sheet: every chrome icon (20px idle/active and 48px) and every
// illustration (in its 44px card tile and at 88px), so the sets can be judged together.
import { ICON_NAMES, icon } from "../src/ui/icons";
import { ART_IDS, art } from "../src/ui/art";

const sheet = document.getElementById("sheet");
if (sheet) {
  const icons = ICON_NAMES.map(
    (n) => `<div class="cell"><div class="row">${icon(n, "i s20")}${icon(n, "i s20 on")}</div>${icon(n, "i s48")}<small>${n}</small></div>`,
  ).join("");
  const arts = ART_IDS.map(
    (id) => `<div class="cell"><div class="row"><div class="tile">${art(id, "art s32")}</div>${art(id, "art s88")}</div><small>${id}</small></div>`,
  ).join("");
  sheet.innerHTML = `<h2>Chrome icons (${ICON_NAMES.length}) — idle · active · large</h2><div class="grid">${icons}</div>
    <h2>Illustrations (${ART_IDS.length}) — card tile · large</h2><div class="grid">${arts}</div>`;
}
