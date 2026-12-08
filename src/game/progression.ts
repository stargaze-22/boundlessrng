export type QuestMetric =
  | 'rollsToday'
  | 'soldToday'
  | 'bestRarityToday'
  | 'fusedToday'
  | 'boostersBoughtToday';

export interface DailyQuestDef {
  id: string;
  title: string;
  description: string;
  category: 'Invocation' | 'Fortune' | 'Alchemy' | 'Commerce';
  target: number;
  baseReward: number;
  cpsSeconds: number;
  metric: QuestMetric;
  /** Optional display label when metric is bestRarityToday */
  rarityTargetLabel?: string;
}

export const DAILY_QUESTS: DailyQuestDef[] = [
  {
    id: 'roll_5',
    title: 'Awakening Spark',
    description: 'Perform 5 rolls today.',
    category: 'Invocation',
    target: 5,
    baseReward: 40,
    cpsSeconds: 12,
    metric: 'rollsToday',
  },
  {
    id: 'roll_10',
    title: 'First Invocations',
    description: 'Perform 10 rolls today.',
    category: 'Invocation',
    target: 10,
    baseReward: 85,
    cpsSeconds: 20,
    metric: 'rollsToday',
  },
  {
    id: 'roll_25',
    title: 'Tireless Seeker',
    description: 'Perform 25 rolls today.',
    category: 'Invocation',
    target: 25,
    baseReward: 340,
    cpsSeconds: 45,
    metric: 'rollsToday',
  },
  {
    id: 'roll_50',
    title: 'Astral Devotion',
    description: 'Perform 50 rolls today and trigger an Astral Surge.',
    category: 'Invocation',
    target: 50,
    baseReward: 1200,
    cpsSeconds: 95,
    metric: 'rollsToday',
  },
  {
    id: 'sell_5',
    title: 'Alchemical Liquidation',
    description: 'Sell 5 elements today (manual or auto-sell).',
    category: 'Commerce',
    target: 5,
    baseReward: 120,
    cpsSeconds: 25,
    metric: 'soldToday',
  },
  {
    id: 'sell_20',
    title: 'Vault Purger',
    description: 'Sell 20 elements today to refine your hoard.',
    category: 'Commerce',
    target: 20,
    baseReward: 520,
    cpsSeconds: 60,
    metric: 'soldToday',
  },
  {
    id: 'fuse_1',
    title: 'Apprentice Transmuter',
    description: 'Fuse 5 elements in the Alchemy Forge once today.',
    category: 'Alchemy',
    target: 1,
    baseReward: 180,
    cpsSeconds: 35,
    metric: 'fusedToday',
  },
  {
    id: 'fuse_3',
    title: 'Master of the Crucible',
    description: 'Complete 3 fusions in the Alchemy Forge today.',
    category: 'Alchemy',
    target: 3,
    baseReward: 680,
    cpsSeconds: 75,
    metric: 'fusedToday',
  },
  {
    id: 'booster_1',
    title: 'Tempting Fate',
    description: 'Activate a Luck Booster from the Forge shop today.',
    category: 'Alchemy',
    target: 1,
    baseReward: 160,
    cpsSeconds: 30,
    metric: 'boostersBoughtToday',
  },
  {
    id: 'find_rare',
    title: 'Glimpse of Fortune',
    description: 'Obtain a Rare tier element or higher today.',
    category: 'Fortune',
    target: 4, // rarityIndex >= 4 (Rare)
    baseReward: 240,
    cpsSeconds: 40,
    metric: 'bestRarityToday',
    rarityTargetLabel: 'Rare+',
  },
  {
    id: 'find_epic',
    title: 'Echo of Splendor',
    description: 'Obtain an Epic tier element or higher today.',
    category: 'Fortune',
    target: 5, // rarityIndex >= 5 (Epic)
    baseReward: 600,
    cpsSeconds: 70,
    metric: 'bestRarityToday',
    rarityTargetLabel: 'Epic+',
  },
  {
    id: 'find_legendary',
    title: 'Touched by Legend',
    description: 'Obtain a Legendary tier element or higher today.',
    category: 'Fortune',
    target: 6, // rarityIndex >= 6 (Legendary)
    baseReward: 1600,
    cpsSeconds: 120,
    metric: 'bestRarityToday',
    rarityTargetLabel: 'Legendary+',
  },
];

export function computeQuestReward(q: DailyQuestDef, cps: number): number {
  return Math.max(q.baseReward * 2, Math.round(cps * q.cpsSeconds * 1.6));
}

export function computeBlessingAmount(cps: number): number {
  return Math.max(150, Math.round(cps * 90));
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  luckPct: number;
  cpsPct: number;
  check: (stats: AchievementStats) => boolean;
}

export interface AchievementStats {
  totalRolls: number;
  uniqueCount: number;
  ciphers: number;
  rarestIndex: number;
  anomalyCount: number;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first_spark',
    title: 'First Spark',
    description: 'Perform your very first roll.',
    luckPct: 2,
    cpsPct: 2,
    check: (s) => s.totalRolls >= 1,
  },
  {
    id: 'century_roller',
    title: 'Century Roller',
    description: 'Reach 100 lifetime rolls.',
    luckPct: 4,
    cpsPct: 3,
    check: (s) => s.totalRolls >= 100,
  },
  {
    id: 'veteran_roller',
    title: 'Chronicle Weaver',
    description: 'Reach 500 lifetime rolls.',
    luckPct: 7,
    cpsPct: 6,
    check: (s) => s.totalRolls >= 500,
  },
  {
    id: 'eternal_roller',
    title: 'Eternal Invoker',
    description: 'Reach 1,000 lifetime rolls.',
    luckPct: 12,
    cpsPct: 10,
    check: (s) => s.totalRolls >= 1000,
  },
  {
    id: 'archivist_50',
    title: 'Initiate Archivist',
    description: 'Discover 50 unique elements in the Codex.',
    luckPct: 5,
    cpsPct: 5,
    check: (s) => s.uniqueCount >= 50,
  },
  {
    id: 'archivist_250',
    title: 'Grand Archivist',
    description: 'Discover 250 unique elements in the Codex.',
    luckPct: 10,
    cpsPct: 10,
    check: (s) => s.uniqueCount >= 250,
  },
  {
    id: 'archivist_500',
    title: 'Keeper of the Vault',
    description: 'Discover 500 unique elements in the Codex.',
    luckPct: 14,
    cpsPct: 14,
    check: (s) => s.uniqueCount >= 500,
  },
  {
    id: 'mythic_touched',
    title: 'Mythic Touched',
    description: 'Discover a Mythical tier element or higher.',
    luckPct: 6,
    cpsPct: 5,
    check: (s) => s.rarestIndex >= 7,
  },
  {
    id: 'prismatic_witness',
    title: 'Prismatic Witness',
    description: 'Discover a Prismatic tier element or higher.',
    luckPct: 10,
    cpsPct: 8,
    check: (s) => s.rarestIndex >= 9,
  },
  {
    id: 'godlike_ascendant',
    title: 'Celestial Sovereign',
    description: 'Discover an Astral tier element or higher.',
    luckPct: 14,
    cpsPct: 12,
    check: (s) => s.rarestIndex >= 11,
  },
  {
    id: 'cipher_baron',
    title: 'Cipher Sovereign',
    description: 'Hold at least 100,000 Ciphers at once.',
    luckPct: 5,
    cpsPct: 8,
    check: (s) => s.ciphers >= 100_000,
  },
  {
    id: 'reality_breaker',
    title: 'Reality Breaker',
    description: 'Shatter the firmament and uncover a ??? anomaly.',
    luckPct: 15,
    cpsPct: 15,
    check: (s) => s.anomalyCount >= 1,
  },
];

export function computeMasteryBonuses(stats: AchievementStats): {
  unlockedCount: number;
  luckPct: number;
  cpsPct: number;
} {
  let unlockedCount = 0;
  let luckPct = 0;
  let cpsPct = 0;
  for (const a of ACHIEVEMENTS) {
    if (a.check(stats)) {
      unlockedCount++;
      luckPct += a.luckPct;
      cpsPct += a.cpsPct;
    }
  }
  return { unlockedCount, luckPct, cpsPct };
}

/** Pity / Lucky Pulse multiplier for the upcoming roll number (1-indexed). */
export function getPityMultiplier(nextRollNumber: number): { mult: number; label: string | null } {
  if (nextRollNumber > 0 && nextRollNumber % 50 === 0) {
    return { mult: 5, label: '5× Astral Surge' };
  }
  if (nextRollNumber > 0 && nextRollNumber % 10 === 0) {
    return { mult: 2, label: '2× Lucky Pulse' };
  }
  return { mult: 1, label: null };
}
