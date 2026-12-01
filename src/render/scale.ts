/**
 * Real-world scale.
 *
 * One grid tile is one metre everywhere (the restaurant's own grid: tables,
 * counters and people were already drawn to it), and in the 2:1 iso view one
 * metre of height is PX_PER_M screen pixels.
 *
 * Assets were drawn at several different implied scales (the town kit at
 * roughly 4.5 m per tile, vehicles and landmarks at their own), so every asset
 * gets a size factor: how much its drawing is enlarged to stand at its real
 * size. A Monas drawn 6 tiles across with a 470 px column becomes 66 m across
 * and 132 m tall; a car drawn 1.6 tiles long becomes 4.3 m.
 *
 * Outdoor layouts are authored on a coarser grid (one layout tile = OUT
 * metres) so the street plans stay compact to write; city.ts maps them to
 * metres around the restaurant plot, which stays at one tile per metre.
 */

/** Screen pixels per metre of height (cos 30° × the 45.25 px tile edge). */
export const PX_PER_M = 39.2;

/** Metres per outdoor layout tile. */
export const OUT = 5;

/** Size factor for one asset key: real size ÷ drawn size. */
export function sizeOf(key: string): number {
  const exact = EXACT[key];
  if (exact !== undefined) return exact;
  for (const [re, k] of RULES) if (re.test(key)) return k;
  return 1;
}

/** Drawn town kit: about 4.5 m per drawn tile, which is also its real scale. */
const KIT = 4.5;

const EXACT: Readonly<Record<string, number>> = {
  // restaurant grounds (already 1 m per tile) and their outdoor dressing
  tree_round: 2.35,
  tree_cone: 1.75,
  bush: 1.2,
  lamp: 2.4,
  billboard: 1.2,
  // street furniture
  tiang_listrik: 2.7,
  bangku: 1.1,
  tong_sampah: 1.1,
  pot_bunga: 1.2,
  flag_id: 1.9,
  penjor: 2.4,
  umbul: 2.1,
  lampion: 1.4,
  gerobak: 1.2,
  tenda_a: 2,
  tenda_b: 2,
  ontel_a: 1.1,
  ontel_b: 1.1,
  ontel_c: 1.1,
  easel: 1.2,
  parasol_a: 1.4,
  parasol_b: 1.4,
  parasol_c: 1.4,
  lesehan: 1.5,
  beanbag_a: 1.2,
  beanbag_b: 1.2,
  beanbag_c: 1.2,
  jemuran_ikan: 1.4,
  ayunan_bali: 2.2,
  peselancar: 1.6,
  meriam: 1.5,
  ondel_ondel: 0.7,
  manusia_patung: 0.9,
  lampu_merah: 2.4,
  kerak_telor: 1.2,
  meja_kafe_a: 1.2,
  meja_kafe_b: 1.2,
  meja_kafe_c: 1.2,
  kios_berita: 1.6,
  pemancing: 1,
  pos_satpam: 3,
  warkop: 2.8,
  banana_boat: 2,
  // trees: sized against a 4.6 m single-storey house (shade trees 7–9 m, palms ~10 m, the banyan ~13 m)
  palm_a: 2.6,
  palm_b: 2.6,
  tree_beringin: 2.8,
  pine: 2.8,
  pine_light: 2.8,
  bamboo: 2.5,
  tree_mangga: 1.95,
  tree_mangga_s: 1.8,
  tree_ketapang: 2.55,
  tree_flamboyan: 2.5,
  tree_kamboja: 1.9,
  tree_pisang: 1.45,
  // fairground and leisure
  komidi_putar: 2.5,
  lm_bianglala: 5.4,
  lm_coaster: 5,
  lm_kora: 5.2,
  lm_hysteria: 7,
  lm_istana_boneka: 6.5,
  gerbang_dufan: 4,
  gondola_tiang: 5.6,
  gondola_a: 5.6,
  gondola_b: 5.6,
  gondola_c: 5.6,
  waterslide: 3.7,
  // national landmarks (real dimensions in the comments)
  lm_monas: 11, // cawan 45 m, 132 m to the flame
  lm_istiqlal: 8, // main hall ~72 m, dome ~40 m, minaret ~90 m
  lm_istana: 7.5, // Istana Merdeka front ~60 m
  lm_gedung_agung: 6.5,
  lm_gambir: 7, // station ~42 × 126 m (compressed length), 3 levels
  rel_layang: 7, // double-track viaduct ~17 m wide, deck ~9 m up
  rel_layang_krl: 7,
  rel_layang_argo: 7,
  krl_diam: 2.2,
  lm_immanuel: 5.9, // rotunda ~22 m across
  lm_katedral: 8, // spires 60 m
  lm_balaikota: 6,
  bld_balaikota_g: 5,
  bld_kantor_thamrin: 5,
  lm_arjuna: 7, // fountain pool ~30 m
  lm_sarinah: 6.5,
  lm_pancasila: 6.5,
  lm_irian_barat: 4.7, // 36 m
  pagar_monas_x: 3.6,
  pagar_monas_y: 3.6,
  gerbang_monas: 5,
  lenggang_kios: 4,
  halte_tj: 4,
  jpo: 4.5,
  baliho_a: 2.4,
  baliho_b: 2.4,
  baliho_c: 2.4,
  lm_fatahillah: 4.5, // ~63 m front
  lm_museum_wayang: 4,
  lm_seni_rupa: 5.5,
  lm_cafe_batavia: 4,
  lm_pos_kota: 4.5,
  lm_toko_merah: 4,
  lm_stasiun_kota: 8,
  lm_kota_intan: 5,
  gapura_glodok: 2.6,
  kemang_cafe_a: 4,
  kemang_cafe_b: 4,
  kemang_cafe_c: 4,
  villa_tembok_a: 5,
  villa_tembok_b: 5,
  villa_tembok_c: 5,
  lm_kemchicks: 5.5,
  lm_kv_tower_a: 5,
  lm_kv_tower_b: 5,
  lm_lippo_kemang: 6,
  jembatan_kali: 2.9,
  // road-bridge parapets: one drawn tile = one 5 m layout tile
  pagar_jembatan: 5,
  pagar_jembatan_tepi: 5,
  pagar_jembatan_5: 5,
  pagar_jembatan_tepi_5: 5,
  lm_jembatan_cinta: 4,
  lm_masjid_apung: 6,
  pemecah_ombak: 4,
  tol_layang: 5,
  tol_layang_mobil: 5,
  gerbang_ancol: 5,
  galeri_seni_a: 3.5,
  lm_ocean_dream: 5, // ~40 m dome
  cottage_ancol_a: 4.5,
  cottage_ancol_b: 4.5,
  kursi_pantai: 1.2,
  menara_lifeguard: 2,
  galeri_seni_b: 3.5,
  lm_terminal: 9,
  lm_globe: 3.2,
  lm_gedung_merdeka: 7.5,
  lm_masjid_raya: 10,
  lm_bosscha: 4.4,
  lm_bosscha_s: 4.4,
  lm_gedung_sate: 9,
  lm_tugu_jogja: 4.3, // 15 m
  lm_tugu_pahlawan: 7.7, // 41 m
  lm_candi_shiva: 6.3, // 47 m
  lm_candi: 4.6, // Brahma and Vishnu, 33 m
  lm_candi_s: 3.5,
  lm_candi_xs: 2.6,
  lm_candi_bentar: 2.8,
  lm_pura: 2.8,
  lm_pura_gate: 3.3,
  lm_kwanim: 4,
  lm_kapal_selam: 8.4, // 76 m submarine
  lm_lighthouse: 5.7,
  lm_crane: 9,
  lm_containers: 4,
  lm_bridge_span: 9,
  lm_bridge_pylon: 12,
  pagar_beringin: 3,
  tembok_x: 4.1,
  tembok_y: 4.1,
  // boats
  ship_cargo: 12,
  ship_pelni: 12,
  ship_phinisi: 7,
  kapal_tunda: 6,
  yacht_a: 4,
  yacht_b: 4,
  perahu_a: 3,
  perahu_b: 3,
};

const RULES: readonly (readonly [RegExp, number])[] = [
  [/^person_/, 0.85],
  [/^(car_\d|taxi)_/, 2.7],
  [/^angkot_/, 2.1],
  [/^bajaj_/, 2.2],
  [/^ojek_/, 1.8],
  [/^motor_/, 1.9],
  [/^becak_/, 1.8],
  [/^andong_/, 2],
  [/^sepeda_/, 1.7],
  [/^truck_/, 2.8],
  [/^bus_tj_/, 2.7],
  [/^(ayam)_/, 0.55],
  [/^(kucing)_/, 0.45],
  [/^(monyet)_/, 0.6],
  [/^(merpati)_/, 0.5],
  [/^rusa_/, 0.8],
  [/^kuda_/, 1.15],
  [/^awan_/, 4],
  [/^(var_|bld_|lm_|ruin_|gubuk|fountain|gapura)/, KIT],
];
