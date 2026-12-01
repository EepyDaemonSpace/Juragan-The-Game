/**
 * Palette — single source of truth for colors used in-canvas by Phaser.
 * Mirrors the CSS variables in src/styles/global.css. See blueprint/03_ART_STYLE.md.
 *
 * Phaser wants numeric colors (0xRRGGBB), CSS wants strings — both live here.
 */

export const PALETTE = {
  // Base
  INDIGO_DALAM: 0x1a1d3a,
  BIRU_WAYANG: 0x253b6e,
  LAMPU_MINYAK: 0xe8a54a,
  GENTENG_MERAH: 0xb65432,
  GENTENG_MERAH_DARK: 0x8a3e24,
  KERTAS_TUA: 0xf5e8d0,
  ASAP: 0x4a4a52,

  // Accents
  BARA: 0xd94838,
  KUNINGAN: 0xc9a14b,
  MELATI: 0xfaf6ec,
  HUJAN: 0x5e7a8c,

  // Derived warm family — used for character skin, warm wood, lamp-lit surfaces.
  // Locked so every character reads as the same lighting condition.
  KULIT: 0xb88b6b,
  KULIT_SHADOW: 0x8a5f42,
  KULIT_LIT: 0xd4a275,
  KAYU_HANGAT: 0xa8703e,
  KAYU_GELAP: 0x6b4426,

  // Environment tones for the iso restaurant diorama.
  RUMPUT_HIJAU: 0x6a8562,
  RUMPUT_HIJAU_DARK: 0x4e6948,
  ASPAL: 0x3a3c45,
  TROTOAR: 0x6e6c72,
  DINDING_LUAR: 0xd5bfa0,
  LANTAI_A: 0xf5e8d0,
  LANTAI_B: 0xc9a14b,
} as const;

export type PaletteKey = keyof typeof PALETTE;
