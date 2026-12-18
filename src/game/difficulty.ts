export type Difficulty = 'normal' | 'hard' | 'turbo';
export const DIFFICULTIES: { id: Difficulty; name: string; reward: string }[] = [
  { id: 'normal', name: 'Normal', reward: 'x1 coins' },
  { id: 'hard', name: 'Hard', reward: 'x1.5 coins' },
  { id: 'turbo', name: 'Turbo', reward: 'x2 coins' },
];
