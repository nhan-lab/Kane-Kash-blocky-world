export const PAL = {
  blue: '#2F6BFF',
  blueDeep: '#1A3FCC',
  blueLite: '#8FB4FF',
  pink: '#FF2D8A',
  pinkLite: '#FFD0E6',
  ink: '#17171F',
  obsidian: '#101018',
  white: '#F7F8FF',
  gold: '#FFC93C',
  mint: '#1FBE7A',
  grass: '#3ECF6E',
  dirt: '#8A5A3A',
  sand: '#F0D2A0',
  lava: '#FF4D1A',
  sky: '#8EC8FF',
} as const;

export type Brother = 'kane' | 'kash';
export type OutfitId = 'arcade' | 'explorer' | 'ninja' | 'astronaut' | 'knight' | 'hero';
export type HatId = 'none' | 'cap' | 'headphones' | 'shades' | 'dino' | 'crown' | 'wizard' | 'party' | 'kitty' | 'firehat' | 'pupears' | 'zapvisor';
export type TrailId = 'none' | 'spark' | 'bubbles' | 'stars' | 'rainbow' | 'bolt';
export type PetId = 'none' | 'puppy' | 'kitty' | 'duck' | 'bunny' | 'panda' | 'fox' | 'dino' | 'dragon';

export type Look = {
  skin: string;
  shirt: string;
  pants: string;
  accent: string;
  outfit: OutfitId;
  hat: HatId;
  trail: TrailId;
  pet: PetId;
};

export const OUTFITS: { id: OutfitId; name: string }[] = [
  { id: 'arcade', name: 'Arcade Champ' },
  { id: 'explorer', name: 'Explorer' },
  { id: 'ninja', name: 'Ninja' },
  { id: 'astronaut', name: 'Astronaut' },
  { id: 'knight', name: 'Knight' },
  { id: 'hero', name: 'Super Hero' },
];

export const HATS: { id: HatId; name: string; price: number; stars?: number; math?: string }[] = [
  { id: 'none', name: 'No Hat', price: 0 },
  { id: 'cap', name: 'Baseball Cap', price: 0 },
  { id: 'headphones', name: 'Headphones', price: 12 },
  { id: 'shades', name: 'Star Shades', price: 24 },
  { id: 'dino', name: 'Dino Hood', price: 36 },
  { id: 'crown', name: 'Crown', price: 60 },
  { id: 'wizard', name: 'Wizard Hat', price: 72 },
  { id: 'party', name: 'Party Hat', price: 1, stars: 10 },
  { id: 'kitty', name: 'Kitty Ears', price: 1, stars: 25 },
  { id: 'firehat', name: 'Firefighter Helmet', price: 1, stars: 35 },
  { id: 'pupears', name: 'Puppy Ears', price: 1, stars: 50 },
  { id: 'zapvisor', name: 'Zap Visor', price: 1, math: 'Solve 50 sums' },
];

export const TRAILS: { id: TrailId; name: string; price: number; math?: string }[] = [
  { id: 'none', name: 'No Trail', price: 0 },
  { id: 'spark', name: 'Spark', price: 18 },
  { id: 'bubbles', name: 'Bubbles', price: 30 },
  { id: 'stars', name: 'Stars', price: 48 },
  { id: 'rainbow', name: 'Rainbow', price: 90 },
  { id: 'bolt', name: 'Lightning', price: 1, math: '2000 in Sum Storm' },
];

export const PETS: { id: PetId; name: string; emoji: string; price: number }[] = [
  { id: 'none', name: 'No Pet', emoji: '🚫', price: 0 },
  { id: 'puppy', name: 'Puppy', emoji: '🐶', price: 0 },
  { id: 'kitty', name: 'Kitty', emoji: '🐱', price: 15 },
  { id: 'duck', name: 'Duckling', emoji: '🐥', price: 20 },
  { id: 'bunny', name: 'Bunny', emoji: '🐰', price: 25 },
  { id: 'panda', name: 'Panda', emoji: '🐼', price: 35 },
  { id: 'fox', name: 'Fox', emoji: '🦊', price: 45 },
  { id: 'dino', name: 'Baby Dino', emoji: '🦖', price: 60 },
  { id: 'dragon', name: 'Mini Dragon', emoji: '🐉', price: 80 },
];

export const SWATCHES: { name: string; hex: string }[] = [
  { name: 'Blue', hex: '#2F6BFF' },
  { name: 'Pink', hex: '#FF2D8A' },
  { name: 'Black', hex: '#17171F' },
  { name: 'White', hex: '#F4F6FF' },
  { name: 'Gold', hex: '#FFC93C' },
  { name: 'Mint', hex: '#1FBE7A' },
  { name: 'Purple', hex: '#7A5CFF' },
  { name: 'Orange', hex: '#FF7A32' },
];

export const SKINS: { name: string; hex: string }[] = [
  { name: 'Peach', hex: '#F6D0AE' },
  { name: 'Sand', hex: '#F3C39A' },
  { name: 'Tan', hex: '#E0A56A' },
  { name: 'Brown', hex: '#A86B3C' },
  { name: 'Deep', hex: '#6B3E2A' },
  { name: 'Cool', hex: '#C9D7EA' },
];

export const DEFAULT_LOOKS: Record<Brother, Look> = {
  kane: {
    skin: '#F3C39A',
    shirt: '#2F6BFF',
    pants: '#17171F',
    accent: '#8FB4FF',
    outfit: 'arcade',
    hat: 'none',
    trail: 'none',
    pet: 'puppy',
  },
  kash: {
    skin: '#F6D0AE',
    shirt: '#FF2D8A',
    pants: '#17171F',
    accent: '#FFD0E6',
    outfit: 'arcade',
    hat: 'none',
    trail: 'none',
    pet: 'puppy',
  },
};

// Sum Storm rewards: earned by playing, never bought.
export const MATH_HAT: HatId = 'zapvisor';
export const MATH_HAT_CORRECT = 50;
export const MATH_TRAIL: TrailId = 'bolt';
export const MATH_TRAIL_SCORE = 2000;

export const HAT_PRICE: Record<HatId, number> = Object.fromEntries(HATS.map((h) => [h.id, h.price])) as Record<HatId, number>;
export const TRAIL_PRICE: Record<TrailId, number> = Object.fromEntries(TRAILS.map((h) => [h.id, h.price])) as Record<TrailId, number>;
export const PET_PRICE: Record<PetId, number> = Object.fromEntries(PETS.map((p) => [p.id, p.price])) as Record<PetId, number>;

const OUTFIT_IDS = new Set(OUTFITS.map((o) => o.id));
const HAT_IDS = new Set(HATS.map((h) => h.id));
const TRAIL_IDS = new Set(TRAILS.map((t) => t.id));
const PET_IDS = new Set<string>(PETS.map((p) => p.id));

function isHex(v: unknown): v is string {
  return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
}

export function sanitizeLook(raw: (Partial<Look> & { pet?: unknown }) | undefined, fallback: Look): Look {
  if (!raw) return { ...fallback };
  return {
    skin: isHex(raw.skin) ? raw.skin : fallback.skin,
    shirt: isHex(raw.shirt) ? raw.shirt : fallback.shirt,
    pants: isHex(raw.pants) ? raw.pants : fallback.pants,
    accent: isHex(raw.accent) ? raw.accent : fallback.accent,
    outfit: raw.outfit && OUTFIT_IDS.has(raw.outfit) ? raw.outfit : fallback.outfit,
    hat: raw.hat && HAT_IDS.has(raw.hat) ? raw.hat : 'none',
    trail: raw.trail && TRAIL_IDS.has(raw.trail) ? raw.trail : 'none',
    pet: typeof raw.pet === 'string' && PET_IDS.has(raw.pet) ? (raw.pet as PetId) : 'puppy',
  };
}

export function otherBrother(who: Brother): Brother {
  return who === 'kane' ? 'kash' : 'kane';
}

export function brotherScale(who: Brother): number {
  return who === 'kane' ? 1.04 : 0.78;
}

export function brotherName(who: Brother): string {
  return who === 'kane' ? 'Kane' : 'Kash';
}
