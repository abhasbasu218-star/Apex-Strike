export type OutfitId =
  | 'vanguard'
  | 'desert_viper'
  | 'crimson_ghost'
  | 'arctic_wolf'
  | 'shadow_ops'
  | 'emerald_recon';

export type WeaponSkinId = 'steel' | 'gold' | 'arctic' | 'crimson';

export interface OutfitConfig {
  id: OutfitId;
  name: string;
  tag: string;
  uniformColor: number;
  armorColor: number;
  accentColor: number;
  visorColor: number;
  swatchHex: string;
  accentHex: string;
  description: string;
}

export interface WeaponSkinConfig {
  id: WeaponSkinId;
  name: string;
  receiverColor: number;
  accentColor: number;
  polymerColor: number;
  metalness: number;
  roughness: number;
  swatchHex: string;
}

export const OUTFITS: OutfitConfig[] = [
  {
    id: 'vanguard',
    name: 'Vanguard',
    tag: 'Standard',
    uniformColor: 0x2f3b4c,
    armorColor: 0x1c232e,
    accentColor: 0x22d3ee,
    visorColor: 0x38bdf8,
    swatchHex: '#2f3b4c',
    accentHex: '#22d3ee',
    description: 'Slate tactical fatigues with cyan optic trim.',
  },
  {
    id: 'desert_viper',
    name: 'Desert Viper',
    tag: 'Tactical',
    uniformColor: 0x8f7452,
    armorColor: 0x3f3428,
    accentColor: 0xf59e0b,
    visorColor: 0xfbbf24,
    swatchHex: '#8f7452',
    accentHex: '#f59e0b',
    description: 'Arid combat rig with amber ballistic plates.',
  },
  {
    id: 'crimson_ghost',
    name: 'Crimson Ghost',
    tag: 'Assault',
    uniformColor: 0x2a2428,
    armorColor: 0x1a1518,
    accentColor: 0xf43f5e,
    visorColor: 0xfb7185,
    swatchHex: '#2a2428',
    accentHex: '#f43f5e',
    description: 'Dark charcoal shell with crimson shoulder armor.',
  },
  {
    id: 'arctic_wolf',
    name: 'Arctic Wolf',
    tag: 'Specialist',
    uniformColor: 0xb8c4cf,
    armorColor: 0x3b4856,
    accentColor: 0x38bdf8,
    visorColor: 0x7dd3fc,
    swatchHex: '#b8c4cf',
    accentHex: '#38bdf8',
    description: 'High-contrast frost camo with slate harness.',
  },
  {
    id: 'shadow_ops',
    name: 'Shadow Ops',
    tag: 'Stealth',
    uniformColor: 0x181b21,
    armorColor: 0x101318,
    accentColor: 0xfbbf24,
    visorColor: 0xfde047,
    swatchHex: '#181b21',
    accentHex: '#fbbf24',
    description: 'Matte obsidian suit accented with brushed gold.',
  },
  {
    id: 'emerald_recon',
    name: 'Emerald Recon',
    tag: 'Ranger',
    uniformColor: 0x3d4d38,
    armorColor: 0x232d21,
    accentColor: 0x34d399,
    visorColor: 0x6ee7b7,
    swatchHex: '#3d4d38',
    accentHex: '#34d399',
    description: 'Olive drab field gear with emerald visor.',
  },
];

export const WEAPON_SKINS: WeaponSkinConfig[] = [
  {
    id: 'steel',
    name: 'Tactical Steel',
    receiverColor: 0x20252d,
    accentColor: 0xc2934b,
    polymerColor: 0x2b2d30,
    metalness: 0.85,
    roughness: 0.34,
    swatchHex: '#4b5563',
  },
  {
    id: 'gold',
    name: 'Royal Gold',
    receiverColor: 0xc79528,
    accentColor: 0xf8e08e,
    polymerColor: 0x1f1d1a,
    metalness: 0.94,
    roughness: 0.22,
    swatchHex: '#eab308',
  },
  {
    id: 'arctic',
    name: 'Glacier White',
    receiverColor: 0xc8d2dc,
    accentColor: 0x38bdf8,
    polymerColor: 0x2a333e,
    metalness: 0.45,
    roughness: 0.38,
    swatchHex: '#cbd5e1',
  },
  {
    id: 'crimson',
    name: 'Crimson Alloy',
    receiverColor: 0x991b2e,
    accentColor: 0xf43f5e,
    polymerColor: 0x1c181a,
    metalness: 0.78,
    roughness: 0.28,
    swatchHex: '#e11d48',
  },
];

export function getOutfitById(id?: string | null): OutfitConfig {
  return OUTFITS.find((o) => o.id === id) || OUTFITS[0];
}

export function getWeaponSkinById(id?: string | null): WeaponSkinConfig {
  return WEAPON_SKINS.find((s) => s.id === id) || WEAPON_SKINS[0];
}
