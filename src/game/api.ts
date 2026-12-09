import type { ElementDef, LuckBoosterDef, RarityName, UpgradeKey } from './elements';

export interface FrenzyState {
  active: boolean;
  secondsRemaining: number;
  secondsUntilNext: number;
  multiplier: number;
}

export interface UserState {
  id: string;
  username: string;
  isDev: boolean;
  banned?: boolean;
  ciphers: number;
  cps: number;
  totalRolls: number;
  rollsToday: number;
  rollDay: string;
  nextRollCost: number;
  nextBurstCost: number;
  activeBooster: string | null;
  boosterMultiplier: number;
  autoSellBelow: number | null;
  uniqueCount: number;
  ownedUniqueCount: number;
  rarestElementId: number | null;
  rarestElement: ElementDef | null;
  inventory: Record<string, number>;
  equipped: number[];
  favorites: number[];
  maxSlots: number;
  upgrades: Record<UpgradeKey, number>;
  effectiveLuck: number;
  devLuckBoost: number;
  cooldownMs: number;
  multiRollCount: number;
  frenzy: FrenzyState;
  serverTime: number;
  blessingClaimedToday?: boolean;
  blessingAmount?: number;
  soldToday?: number;
  bestRarityToday?: number;
  fusedToday?: number;
  boostersBoughtToday?: number;
  claimedQuestsToday?: string[];
  anomalyCount?: number;
  masteryLuckPct?: number;
  masteryCpsPct?: number;
}

export interface ChatMessage {
  id: number;
  username: string;
  isDev: boolean;
  kind: 'chat' | 'announcement' | 'anomaly';
  text: string;
  color?: string;
  createdAt: number;
}

export interface LeaderboardPlayer {
  username: string;
  isDev: boolean;
  ciphers: number;
  cps: number;
  totalRolls: number;
  uniqueCount: number;
  rarest: {
    id: number;
    name: string;
    symbol: string;
    rarity: RarityName;
    rarityIndex: number;
    odds: number;
    primary: string;
    secondary: string;
  } | null;
}

export interface RollOutcome {
  element: ElementDef;
  isNew: boolean;
  autoSold?: boolean;
  soldFor?: number;
}

export interface DevUserRow {
  username: string;
  isDev: boolean;
  banned: boolean;
  banReason: string;
  ciphers: number;
  totalRolls: number;
  rollsToday: number;
}

// Session Bearer token kept strictly in JS memory (never localStorage/sessionStorage)
let authToken: string | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function hasAuthToken(): boolean {
  return authToken !== null;
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }
  const res = await fetch(url, {
    ...options,
    headers,
  });
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const rawText = await res.text().catch(() => '');
  let data: any = null;
  if (rawText) {
    try {
      data = JSON.parse(rawText);
    } catch {
      data = null;
    }
  }
  if (!res.ok) {
    throw new Error(typeof data?.error === 'string' ? data.error : `Request failed (${res.status})`);
  }
  if (data === null || (!contentType.includes('application/json') && rawText.trim().startsWith('<'))) {
    throw new Error('Backend API is not connected on this static host.');
  }
  return data as T;
}

export const api = {
  frenzy: () => apiFetch<{ frenzy: FrenzyState; forced: boolean; serverTime: number }>('/api/frenzy'),

  authStatus: () => apiFetch<{ unclaimedDevs: string[]; totalPlayers: number }>('/api/auth/status'),

  register: async (username: string, password: string) => {
    const res = await apiFetch<{ token: string; user: UserState }>('/api/register', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    setAuthToken(res.token);
    return res.user;
  },

  login: async (username: string, password: string) => {
    const res = await apiFetch<{ token: string; user: UserState }>('/api/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    setAuthToken(res.token);
    return res.user;
  },

  logout: async () => {
    try {
      await apiFetch('/api/logout', { method: 'POST' });
    } finally {
      setAuthToken(null);
    }
  },

  me: () => apiFetch<{ user: UserState }>('/api/me'),

  roll: (count?: number) =>
    apiFetch<{
      rolls: RollOutcome[];
      best: RollOutcome;
      rollCost: number;
      totalAutoSoldCiphers: number;
      user: UserState;
    }>('/api/roll', {
      method: 'POST',
      body: JSON.stringify(count ? { count } : {}),
    }),

  buyBooster: (boosterId: string) =>
    apiFetch<{ booster: LuckBoosterDef; user: UserState }>('/api/booster', {
      method: 'POST',
      body: JSON.stringify({ boosterId }),
    }),

  sell: (elementId: number, mode: 'one' | 'dupes' | 'all' = 'one') =>
    apiFetch<{ soldCount: number; gainedCiphers: number; user: UserState }>('/api/sell', {
      method: 'POST',
      body: JSON.stringify({ elementId, mode }),
    }),

  sellBulk: (belowRarityIndex: number) =>
    apiFetch<{ soldCount: number; gainedCiphers: number; user: UserState }>('/api/sell-bulk', {
      method: 'POST',
      body: JSON.stringify({ belowRarityIndex }),
    }),

  setAutoSell: (belowRarityIndex: number | null) =>
    apiFetch<{ user: UserState }>('/api/autosell', {
      method: 'POST',
      body: JSON.stringify({ belowRarityIndex }),
    }),

  equip: (elementId: number) =>
    apiFetch<{ user: UserState }>('/api/equip', {
      method: 'POST',
      body: JSON.stringify({ elementId }),
    }),

  autoEquip: () =>
    apiFetch<{ user: UserState }>('/api/auto-equip', {
      method: 'POST',
    }),

  favorite: (elementId: number) =>
    apiFetch<{ user: UserState }>('/api/favorite', {
      method: 'POST',
      body: JSON.stringify({ elementId }),
    }),

  upgrade: (key: UpgradeKey) =>
    apiFetch<{ user: UserState }>('/api/upgrade', {
      method: 'POST',
      body: JSON.stringify({ key }),
    }),

  leaderboard: (sort: 'ciphers' | 'rarest') =>
    apiFetch<{ sort: string; totalPlayers: number; players: LeaderboardPlayer[] }>(
      `/api/leaderboard?sort=${encodeURIComponent(sort)}`
    ),

  devGrant: (payload: {
    addCiphers?: number;
    removeCiphers?: number;
    resetCiphers?: boolean;
    resetDailyRolls?: boolean;
    luckBoost?: number;
  }) =>
    apiFetch<{ user: UserState }>('/api/dev/grant', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  devSpawn: (payload: { elementId?: number; rarity?: RarityName }) =>
    apiFetch<{ element: ElementDef; isNew: boolean; user: UserState }>('/api/dev/spawn', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  devUsers: () => apiFetch<{ users: DevUserRow[] }>('/api/dev/users'),

  devBan: (username: string, banned: boolean, reason?: string) =>
    apiFetch<{ ok: boolean; target: { username: string; banned: boolean; banReason: string } }>('/api/dev/ban', {
      method: 'POST',
      body: JSON.stringify({ username, banned, reason }),
    }),

  devFrenzy: (durationMinutes = 5) =>
    apiFetch<{ frenzy: FrenzyState; forced: boolean; user: UserState }>('/api/dev/frenzy', {
      method: 'POST',
      body: JSON.stringify({ durationMinutes }),
    }),

  chatList: (after = 0) =>
    apiFetch<{ messages: ChatMessage[] }>(`/api/chat?after=${encodeURIComponent(String(after))}`),

  chatSend: (text: string) =>
    apiFetch<{ message: ChatMessage }>('/api/chat', {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),

  fuse: (rarityIndex: number) =>
    apiFetch<{ forged: ElementDef; isNew: boolean; user: UserState }>('/api/fuse', {
      method: 'POST',
      body: JSON.stringify({ rarityIndex }),
    }),

  claimBlessing: () =>
    apiFetch<{ amount: number; user: UserState }>('/api/blessing', {
      method: 'POST',
    }),

  claimQuest: (questId: string) =>
    apiFetch<{ reward: number; questId: string; user: UserState }>('/api/quest-claim', {
      method: 'POST',
      body: JSON.stringify({ questId }),
    }),
};
