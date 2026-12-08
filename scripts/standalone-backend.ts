/**
 * BoundlessRNG — Full Self-Contained In-Browser Backend Engine
 * Bundled exclusively inside `mini_index.html` so the single HTML file includes
 * the ENTIRE backend (accounts, salted SHA-256 passwords, sessions, `stargaze` &
 * `dev` developer accounts, ban system, global leaderboard, Sanctum Chat with
 * roll/forge announcements, rolling, pity pulses, hourly + forced Frenzy, luck
 * boosters, upgrades, equip/auto-equip/favorites, sell/bulk-sell/auto-sell,
 * Alchemy Forge fusion, Daily Celestial Blessing, 12 Daily Quests, 12 Mastery
 * Achievements, and 72h offline Cipher accrual) backed by localStorage.
 */
import {
  BOOSTER_BY_ID,
  ELEMENTS,
  ELEMENT_BY_ID,
  LUCK_BOOSTERS,
  PUBLIC_RARITIES,
  RARITIES,
  RARITY_MAP,
  UPGRADES,
  type RarityName,
  type UpgradeKey,
  computeUserCps,
  formatOdds,
  getBoosterMultiplier,
  getBurstRollCost,
  getElementsByRarity,
  getFrenzyInfo,
  getLuckMultiplier,
  getMaxSlots,
  getMultiRollCount,
  getRollCooldownMs,
  getSellValue,
  getSingleRollCost,
  getTodayUtcKey,
  getUpgradeCost,
  rollElement,
} from '../src/game/elements';
import {
  DAILY_QUESTS,
  computeBlessingAmount,
  computeMasteryBonuses,
  computeQuestReward,
  getPityMultiplier,
} from '../src/game/progression';

const DB_STORAGE_KEY = 'boundless_rng_standalone_db_v1';
const DEV_USERNAMES = new Set(['stargaze', 'dev']);
const USERNAME_RE = /^[a-zA-Z0-9_]{2,20}$/;
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7;

interface StoredUser {
  id: string;
  username: string;
  usernameLower: string;
  passwordSalt: string;
  passwordHash: string;
  isDev: boolean;
  banned: boolean;
  banReason: string;
  createdAt: number;
  ciphers: number;
  lastAccrualMs: number;
  totalRolls: number;
  rollsToday: number;
  rollDay: string;
  activeBooster: string | null;
  autoSellBelow: number | null;
  lastRollMs: number;
  rarestElementId: number | null;
  inventory: Record<string, number>;
  equipped: number[];
  favorites: number[];
  upgrades: Record<UpgradeKey, number>;
  devLuckBoost: number;
  blessingDay: string;
  soldToday: number;
  bestRarityToday: number;
  fusedToday: number;
  boostersBoughtToday: number;
  claimedQuestsToday: string[];
}

interface StoredChatMessage {
  id: number;
  username: string;
  isDev: boolean;
  kind: 'chat' | 'announcement' | 'anomaly';
  text: string;
  color?: string;
  createdAt: number;
}

interface SessionRecord {
  usernameLower: string;
  expiresAt: number;
}

interface StandaloneDatabase {
  users: Record<string, StoredUser>;
  chat: StoredChatMessage[];
  nextChatId: number;
  sessions: Record<string, SessionRecord>;
  forcedFrenzyUntilMs: number;
}

const chatRateLimit = new Map<string, number>();

function randomHex(bytes = 16): string {
  const arr = new Uint8Array(bytes);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < bytes; i++) arr[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Pure-JS fallback hash (when crypto.subtle is unavailable on file:// origins) */
function fallbackHash(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let round = 0; round < 64; round++) {
    const s = `${round}:${input}:${h1}:${h2}`;
    for (let i = 0; i < s.length; i++) {
      const ch = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  }
  return `fb:${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

async function hashPassword(password: string, salt: string): Promise<string> {
  const material = `boundlessrng:v1:${salt}:${password}`;
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
      const data = new TextEncoder().encode(material);
      const digest = await crypto.subtle.digest('SHA-256', data);
      const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
      return `sha256:${hex}`;
    }
  } catch {
    // Fallback below on restricted origins
  }
  return fallbackHash(material);
}

async function verifyPassword(password: string, salt: string, storedHash: string): Promise<boolean> {
  if (storedHash.startsWith('fb:')) {
    return fallbackHash(`boundlessrng:v1:${salt}:${password}`) === storedHash;
  }
  const computed = await hashPassword(password, salt);
  if (computed.length !== storedHash.length) return false;
  let diff = 0;
  for (let i = 0; i < computed.length; i++) {
    diff |= computed.charCodeAt(i) ^ storedHash.charCodeAt(i);
  }
  return diff === 0;
}

function loadDb(): StandaloneDatabase {
  try {
    const raw = window.localStorage.getItem(DB_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        users: parsed && typeof parsed.users === 'object' && parsed.users ? parsed.users : {},
        chat: Array.isArray(parsed?.chat) ? parsed.chat.slice(-120) : [],
        nextChatId: typeof parsed?.nextChatId === 'number' ? parsed.nextChatId : 1,
        sessions: parsed && typeof parsed.sessions === 'object' && parsed.sessions ? parsed.sessions : {},
        forcedFrenzyUntilMs: typeof parsed?.forcedFrenzyUntilMs === 'number' ? parsed.forcedFrenzyUntilMs : 0,
      };
    }
  } catch {
    // Corrupted or unavailable storage; start fresh
  }
  return {
    users: {},
    chat: [],
    nextChatId: 1,
    sessions: {},
    forcedFrenzyUntilMs: 0,
  };
}

let db: StandaloneDatabase = loadDb();

function saveDb(): void {
  try {
    window.localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

function appendChatMessage(entry: Omit<StoredChatMessage, 'id' | 'createdAt'>): StoredChatMessage {
  const msg: StoredChatMessage = {
    id: db.nextChatId++,
    createdAt: Date.now(),
    ...entry,
  };
  db.chat.push(msg);
  if (db.chat.length > 120) {
    db.chat = db.chat.slice(-120);
  }
  saveDb();
  return msg;
}

function countUserAnomalies(user: StoredUser): number {
  let n = 0;
  for (const key of Object.keys(user.inventory)) {
    const el = ELEMENT_BY_ID.get(Number(key));
    if (el && el.rarity === '???') n++;
  }
  return n;
}

function getUserMastery(user: StoredUser) {
  const rarestEl = user.rarestElementId ? ELEMENT_BY_ID.get(user.rarestElementId) : null;
  const anomalyCount = countUserAnomalies(user);
  const mastery = computeMasteryBonuses({
    totalRolls: user.totalRolls,
    uniqueCount: Object.keys(user.inventory).length,
    ciphers: user.ciphers,
    rarestIndex: rarestEl ? rarestEl.rarityIndex : -1,
    anomalyCount,
  });
  return { ...mastery, anomalyCount };
}

function syncDailyState(user: StoredUser, now = Date.now()): void {
  const today = getTodayUtcKey(now);
  if (user.rollDay !== today) {
    user.rollDay = today;
    user.rollsToday = 0;
    user.activeBooster = null;
    user.soldToday = 0;
    user.bestRarityToday = -1;
    user.fusedToday = 0;
    user.boostersBoughtToday = 0;
    user.claimedQuestsToday = [];
  }
}

function accrueCiphers(user: StoredUser, now = Date.now()): number {
  const elapsedSec = Math.max(0, (now - user.lastAccrualMs) / 1000);
  const cappedSec = Math.min(elapsedSec, 60 * 60 * 72);
  const mastery = getUserMastery(user);
  const baseCps = computeUserCps(user.equipped, user.inventory, user.upgrades.ciphers);
  const cps = baseCps * (1 + mastery.cpsPct / 100);
  if (cappedSec > 0 && cps > 0) {
    user.ciphers += cps * cappedSec;
  }
  user.lastAccrualMs = now;
  return cps;
}

function purgeUserSessions(usernameLower: string): void {
  for (const [tok, rec] of Object.entries(db.sessions)) {
    if (rec.usernameLower === usernameLower) {
      delete db.sessions[tok];
    }
  }
}

function serializeUser(user: StoredUser, now = Date.now()) {
  syncDailyState(user, now);
  const cps = accrueCiphers(user, now);
  const rarestEl = user.rarestElementId ? ELEMENT_BY_ID.get(user.rarestElementId) || null : null;
  const maxSlots = getMaxSlots(user.upgrades.slots);
  const multiRollCount = getMultiRollCount(user.upgrades.multi);
  const boosterMultiplier = getBoosterMultiplier(user.activeBooster);
  const frenzy = getFrenzyInfo(now, db.forcedFrenzyUntilMs);
  const mastery = getUserMastery(user);
  const effectiveLuck =
    getLuckMultiplier(user.upgrades.luck) *
    (1 + mastery.luckPct / 100) *
    boosterMultiplier *
    frenzy.multiplier *
    (user.isDev ? Math.max(1, user.devLuckBoost) : 1);

  const ownedUniqueCount = Object.values(user.inventory).filter((c) => c > 0).length;
  const today = getTodayUtcKey(now);

  return {
    id: user.id,
    username: user.username,
    isDev: user.isDev,
    banned: user.banned,
    ciphers: user.ciphers,
    cps,
    totalRolls: user.totalRolls,
    rollsToday: user.rollsToday,
    rollDay: user.rollDay,
    nextRollCost: getSingleRollCost(user.rollsToday),
    nextBurstCost: getBurstRollCost(user.rollsToday, multiRollCount),
    activeBooster: user.activeBooster,
    boosterMultiplier,
    autoSellBelow: user.autoSellBelow,
    uniqueCount: Object.keys(user.inventory).length,
    ownedUniqueCount,
    rarestElementId: user.rarestElementId,
    rarestElement: rarestEl,
    inventory: { ...user.inventory },
    equipped: [...user.equipped],
    favorites: [...user.favorites],
    maxSlots,
    upgrades: { ...user.upgrades },
    effectiveLuck,
    devLuckBoost: user.isDev ? user.devLuckBoost : 1,
    cooldownMs: getRollCooldownMs(user.upgrades.speed),
    multiRollCount,
    frenzy,
    serverTime: now,
    blessingClaimedToday: user.blessingDay === today,
    blessingAmount: computeBlessingAmount(cps),
    soldToday: user.soldToday,
    bestRarityToday: user.bestRarityToday,
    fusedToday: user.fusedToday,
    boostersBoughtToday: user.boostersBoughtToday,
    claimedQuestsToday: [...user.claimedQuestsToday],
    anomalyCount: mastery.anomalyCount,
    masteryLuckPct: mastery.luckPct,
    masteryCpsPct: mastery.cpsPct,
  };
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function getBearerToken(headers?: HeadersInit): string | null {
  if (!headers) return null;
  let auth = '';
  if (headers instanceof Headers) {
    auth = headers.get('Authorization') || headers.get('authorization') || '';
  } else if (Array.isArray(headers)) {
    const found = headers.find(([k]) => k.toLowerCase() === 'authorization');
    auth = found ? found[1] : '';
  } else {
    auth = (headers['Authorization'] || headers['authorization'] || '') as string;
  }
  if (!auth.startsWith('Bearer ')) return null;
  const tok = auth.slice(7).trim();
  return tok || null;
}

function requireAuth(headers?: HeadersInit): { user: StoredUser; token: string } | Response {
  const token = getBearerToken(headers);
  if (!token) return jsonResponse({ error: 'Authentication required.' }, 401);
  const rec = db.sessions[token];
  if (!rec || rec.expiresAt < Date.now()) {
    if (rec) {
      delete db.sessions[token];
      saveDb();
    }
    return jsonResponse({ error: 'Session expired. Please sign in again.' }, 401);
  }
  const user = db.users[rec.usernameLower];
  if (!user) return jsonResponse({ error: 'Account not found.' }, 401);
  if (user.banned && !DEV_USERNAMES.has(user.usernameLower)) {
    delete db.sessions[token];
    saveDb();
    const reason = user.banReason ? ` Reason: ${user.banReason}` : '';
    return jsonResponse({ error: `This account has been banned.${reason}` }, 403);
  }
  return { user, token };
}

function requireDev(auth: { user: StoredUser; token: string } | Response): { user: StoredUser; token: string } | Response {
  if (auth instanceof Response) return auth;
  if (!auth.user.isDev || !DEV_USERNAMES.has(auth.user.usernameLower)) {
    return jsonResponse({ error: 'Developer access restricted to stargaze and dev.' }, 403);
  }
  return auth;
}

async function handleApiRequest(urlStr: string, init?: RequestInit): Promise<Response> {
  const method = (init?.method || 'GET').toUpperCase();
  const parsedUrl = new URL(urlStr, 'http://localhost');
  const pathname = parsedUrl.pathname;
  let body: Record<string, any> = {};
  if (init?.body && typeof init.body === 'string') {
    try {
      body = JSON.parse(init.body) || {};
    } catch {
      body = {};
    }
  }
  const now = Date.now();

  // ---- Catalog ----
  if (pathname === '/api/catalog' && method === 'GET') {
    return jsonResponse({ rarities: RARITIES, elements: ELEMENTS, boosters: LUCK_BOOSTERS });
  }

  // ---- Frenzy ----
  if (pathname === '/api/frenzy' && method === 'GET') {
    return jsonResponse({
      frenzy: getFrenzyInfo(now, db.forcedFrenzyUntilMs),
      forced: db.forcedFrenzyUntilMs > now,
      serverTime: now,
    });
  }

  // ---- Auth status ----
  if (pathname === '/api/auth/status' && method === 'GET') {
    const unclaimedDevs = Array.from(DEV_USERNAMES).filter((u) => !db.users[u]);
    return jsonResponse({
      unclaimedDevs,
      totalPlayers: Object.keys(db.users).length,
    });
  }

  // ---- Register ----
  if (pathname === '/api/register' && method === 'POST') {
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!USERNAME_RE.test(username)) {
      return jsonResponse({ error: 'Username must be 2–20 characters (letters, numbers, underscore).' }, 400);
    }
    if (password.length < 4 || password.length > 128) {
      return jsonResponse({ error: 'Password must be between 4 and 128 characters.' }, 400);
    }
    const lower = username.toLowerCase();
    if (db.users[lower]) {
      return jsonResponse({ error: 'That username is already taken.' }, 409);
    }
    const salt = randomHex(16);
    const passwordHash = await hashPassword(password, salt);
    const isDev = DEV_USERNAMES.has(lower);
    const user: StoredUser = {
      id: randomHex(12),
      username,
      usernameLower: lower,
      passwordSalt: salt,
      passwordHash,
      isDev,
      banned: false,
      banReason: '',
      createdAt: now,
      ciphers: 25,
      lastAccrualMs: now,
      totalRolls: 0,
      rollsToday: 0,
      rollDay: getTodayUtcKey(now),
      activeBooster: null,
      autoSellBelow: null,
      lastRollMs: 0,
      rarestElementId: null,
      inventory: {},
      equipped: [],
      favorites: [],
      upgrades: { luck: 0, speed: 0, ciphers: 0, slots: 0, multi: 0 },
      devLuckBoost: 1,
      blessingDay: '',
      soldToday: 0,
      bestRarityToday: -1,
      fusedToday: 0,
      boostersBoughtToday: 0,
      claimedQuestsToday: [],
    };
    db.users[lower] = user;
    const token = randomHex(24);
    db.sessions[token] = { usernameLower: lower, expiresAt: now + SESSION_TTL_MS };
    saveDb();
    return jsonResponse({ token, user: serializeUser(user, now) }, 201);
  }

  // ---- Login ----
  if (pathname === '/api/login' && method === 'POST') {
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const lower = username.toLowerCase();
    const user = db.users[lower];
    if (!user) {
      return jsonResponse({ error: 'Invalid username or password.' }, 401);
    }
    const ok = await verifyPassword(password, user.passwordSalt, user.passwordHash);
    if (!ok) {
      return jsonResponse({ error: 'Invalid username or password.' }, 401);
    }
    if (user.banned && !DEV_USERNAMES.has(lower)) {
      const reason = user.banReason ? ` Reason: ${user.banReason}` : '';
      return jsonResponse({ error: `This account has been banned.${reason}` }, 403);
    }
    const token = randomHex(24);
    db.sessions[token] = { usernameLower: lower, expiresAt: now + SESSION_TTL_MS };
    const serialized = serializeUser(user, now);
    saveDb();
    return jsonResponse({ token, user: serialized });
  }

  // ---- Logout ----
  if (pathname === '/api/logout' && method === 'POST') {
    const tok = getBearerToken(init?.headers);
    if (tok && db.sessions[tok]) {
      delete db.sessions[tok];
      saveDb();
    }
    return jsonResponse({ ok: true });
  }

  // ---- Me ----
  if (pathname === '/api/me' && method === 'GET') {
    const auth = requireAuth(init?.headers);
    if (auth instanceof Response) return auth;
    const data = serializeUser(auth.user, now);
    saveDb();
    return jsonResponse({ user: data });
  }

  // ---- Roll ----
  if (pathname === '/api/roll' && method === 'POST') {
    const auth = requireAuth(init?.headers);
    if (auth instanceof Response) return auth;
    const { user } = auth;
    syncDailyState(user, now);
    accrueCiphers(user, now);

    const cooldown = getRollCooldownMs(user.upgrades.speed);
    if (now - user.lastRollMs < Math.max(60, cooldown - 45)) {
      return jsonResponse({ error: 'Resonance recharging.', retryAfterMs: cooldown - (now - user.lastRollMs) }, 429);
    }

    const maxBurst = getMultiRollCount(user.upgrades.multi);
    const requested = Number.isInteger(body.count) ? Number(body.count) : maxBurst;
    const count = Math.max(1, Math.min(maxBurst, requested));

    const hasOwned = Object.values(user.inventory).some((c) => c > 0);
    const singleCost = getSingleRollCost(user.rollsToday);
    const isEmergencyFree = !hasOwned && user.ciphers < singleCost && count === 1;
    const rollCost = isEmergencyFree ? 0 : getBurstRollCost(user.rollsToday, count);

    if (user.ciphers < rollCost) {
      return jsonResponse(
        { error: `Not enough Ciphers. Need ${rollCost.toLocaleString('en-US')} Ciphers for this roll.`, rollCost },
        400
      );
    }

    user.ciphers -= rollCost;
    const frenzy = getFrenzyInfo(now, db.forcedFrenzyUntilMs);
    const boosterMult = getBoosterMultiplier(user.activeBooster);
    const mastery = getUserMastery(user);
    const baseLuck =
      getLuckMultiplier(user.upgrades.luck) *
      (1 + mastery.luckPct / 100) *
      boosterMult *
      frenzy.multiplier *
      (user.isDev ? Math.max(1, user.devLuckBoost) : 1);

    const rolls: Array<{ element: any; isNew: boolean; autoSold: boolean; soldFor: number }> = [];
    let totalAutoSoldCiphers = 0;
    const maxSlots = getMaxSlots(user.upgrades.slots);

    for (let i = 0; i < count; i++) {
      const nextNum = user.totalRolls + 1;
      const pity = getPityMultiplier(nextNum);
      const el = rollElement(baseLuck * pity.mult);
      const key = String(el.id);
      const isNew = !(key in user.inventory);
      const prev = user.inventory[key] || 0;

      if (el.rarityIndex > user.bestRarityToday) user.bestRarityToday = el.rarityIndex;
      const curRarest = user.rarestElementId ? ELEMENT_BY_ID.get(user.rarestElementId) : null;
      if (!curRarest || el.odds > curRarest.odds) user.rarestElementId = el.id;

      const shouldAutoSell =
        user.autoSellBelow !== null &&
        el.rarityIndex < user.autoSellBelow &&
        el.rarity !== '???' &&
        !user.favorites.includes(el.id);

      if (shouldAutoSell) {
        const soldFor = getSellValue(el);
        user.inventory[key] = prev;
        user.ciphers += soldFor;
        user.soldToday += 1;
        totalAutoSoldCiphers += soldFor;
        rolls.push({ element: el, isNew, autoSold: true, soldFor });
      } else {
        user.inventory[key] = prev + 1;
        if (user.equipped.length < maxSlots && !user.equipped.includes(el.id)) {
          user.equipped.push(el.id);
        }
        rolls.push({ element: el, isNew, autoSold: false, soldFor: 0 });
      }

      if (el.rarity === '???') {
        appendChatMessage({
          username: 'SYSTEM',
          isDev: false,
          kind: 'anomaly',
          text: `${user.username} discovered something...`,
        });
      } else if (el.rarityIndex >= 9) {
        appendChatMessage({
          username: 'SYSTEM',
          isDev: false,
          kind: 'announcement',
          text: `${user.username} unveiled ${el.name} (${el.rarity} · ${formatOdds(el.odds)})`,
          color: el.primary,
        });
      }

      user.totalRolls += 1;
      user.rollsToday += 1;
    }

    user.lastRollMs = now;
    const best = rolls.reduce((a, b) => (b.element.odds > a.element.odds ? b : a), rolls[0]);
    const serialized = serializeUser(user, now);
    saveDb();
    return jsonResponse({ rolls, best, rollCost, totalAutoSoldCiphers, user: serialized });
  }

  // ---- Booster ----
  if (pathname === '/api/booster' && method === 'POST') {
    const auth = requireAuth(init?.headers);
    if (auth instanceof Response) return auth;
    const { user } = auth;
    syncDailyState(user, now);
    accrueCiphers(user, now);

    const boosterId = typeof body.boosterId === 'string' ? body.boosterId.trim() : '';
    const booster = BOOSTER_BY_ID[boosterId];
    if (!booster) return jsonResponse({ error: 'Unknown luck booster.' }, 400);
    if (booster.multiplier <= getBoosterMultiplier(user.activeBooster)) {
      return jsonResponse({ error: 'You already have an equal or stronger booster active for today.' }, 400);
    }
    if (user.ciphers < booster.cost) {
      return jsonResponse({ error: 'Not enough Ciphers for this booster.' }, 400);
    }
    user.ciphers -= booster.cost;
    user.activeBooster = booster.id;
    user.boostersBoughtToday += 1;
    const serialized = serializeUser(user, now);
    saveDb();
    return jsonResponse({ booster, user: serialized });
  }

  // ---- Sell ----
  if (pathname === '/api/sell' && method === 'POST') {
    const auth = requireAuth(init?.headers);
    if (auth instanceof Response) return auth;
    const { user } = auth;
    syncDailyState(user, now);
    accrueCiphers(user, now);

    const eid = Number(body.elementId);
    const mode = body.mode === 'dupes' || body.mode === 'all' ? body.mode : 'one';
    const el = ELEMENT_BY_ID.get(eid);
    if (!el) return jsonResponse({ error: 'Invalid element.' }, 400);

    const key = String(eid);
    const cnt = user.inventory[key] || 0;
    if (cnt <= 0) return jsonResponse({ error: 'No copies available to sell.' }, 400);
    const isFav = user.favorites.includes(eid);
    let sellCount = 0;
    if (mode === 'one') {
      if (isFav && cnt <= 1) return jsonResponse({ error: 'Unfavorite this element before selling your last copy.' }, 400);
      sellCount = 1;
    } else if (mode === 'dupes') {
      sellCount = Math.max(0, cnt - 1);
      if (sellCount <= 0) return jsonResponse({ error: 'No duplicate copies to sell.' }, 400);
    } else {
      if (isFav) return jsonResponse({ error: 'Unfavorite this element before selling all copies.' }, 400);
      sellCount = cnt;
    }

    const rem = cnt - sellCount;
    user.inventory[key] = rem;
    if (rem <= 0) user.equipped = user.equipped.filter((x) => x !== eid);
    const gainedCiphers = sellCount * getSellValue(el);
    user.ciphers += gainedCiphers;
    user.soldToday += sellCount;
    const serialized = serializeUser(user, now);
    saveDb();
    return jsonResponse({ soldCount: sellCount, gainedCiphers, user: serialized });
  }

  // ---- Sell Bulk ----
  if (pathname === '/api/sell-bulk' && method === 'POST') {
    const auth = requireAuth(init?.headers);
    if (auth instanceof Response) return auth;
    const { user } = auth;
    syncDailyState(user, now);
    accrueCiphers(user, now);

    const below = Number(body.belowRarityIndex);
    if (!Number.isInteger(below) || below < 1 || below > 14) {
      return jsonResponse({ error: 'Choose a valid rarity threshold.' }, 400);
    }
    const favSet = new Set(user.favorites);
    const eqSet = new Set(user.equipped);
    let soldCount = 0;
    let gainedCiphers = 0;
    for (const [key, val] of Object.entries(user.inventory)) {
      if (val <= 0) continue;
      const eid = Number(key);
      if (favSet.has(eid) || eqSet.has(eid)) continue;
      const el = ELEMENT_BY_ID.get(eid);
      if (!el || el.rarity === '???' || el.rarityIndex >= below) continue;
      soldCount += val;
      gainedCiphers += val * getSellValue(el);
      user.inventory[key] = 0;
    }
    user.ciphers += gainedCiphers;
    user.soldToday += soldCount;
    const serialized = serializeUser(user, now);
    saveDb();
    return jsonResponse({ soldCount, gainedCiphers, user: serialized });
  }

  // ---- Auto-Sell ----
  if (pathname === '/api/autosell' && method === 'POST') {
    const auth = requireAuth(init?.headers);
    if (auth instanceof Response) return auth;
    const { user } = auth;
    const raw = body.belowRarityIndex;
    if (raw === null || raw === '' || raw === undefined) {
      user.autoSellBelow = null;
    } else if (Number.isInteger(Number(raw)) && Number(raw) >= 1 && Number(raw) <= 13) {
      user.autoSellBelow = Number(raw);
    } else {
      return jsonResponse({ error: 'Invalid auto-sell threshold.' }, 400);
    }
    const serialized = serializeUser(user, now);
    saveDb();
    return jsonResponse({ user: serialized });
  }

  // ---- Equip ----
  if (pathname === '/api/equip' && method === 'POST') {
    const auth = requireAuth(init?.headers);
    if (auth instanceof Response) return auth;
    const { user } = auth;
    accrueCiphers(user, now);
    const eid = Number(body.elementId);
    if (!ELEMENT_BY_ID.has(eid)) return jsonResponse({ error: 'Unknown element.' }, 400);

    if (user.equipped.includes(eid)) {
      user.equipped = user.equipped.filter((x) => x !== eid);
    } else {
      if ((user.inventory[String(eid)] || 0) <= 0) {
        return jsonResponse({ error: 'You do not own a copy of that element.' }, 400);
      }
      const maxSlots = getMaxSlots(user.upgrades.slots);
      if (user.equipped.length >= maxSlots) {
        user.equipped = [...user.equipped.slice(1), eid];
      } else {
        user.equipped.push(eid);
      }
    }
    const serialized = serializeUser(user, now);
    saveDb();
    return jsonResponse({ user: serialized });
  }

  // ---- Auto-Equip ----
  if (pathname === '/api/auto-equip' && method === 'POST') {
    const auth = requireAuth(init?.headers);
    if (auth instanceof Response) return auth;
    const { user } = auth;
    accrueCiphers(user, now);
    const maxSlots = getMaxSlots(user.upgrades.slots);
    const owned = Object.entries(user.inventory)
      .filter(([, c]) => c > 0)
      .map(([k]) => ELEMENT_BY_ID.get(Number(k)))
      .filter((el): el is NonNullable<typeof el> => Boolean(el))
      .sort((a, b) => b.cps - a.cps);
    user.equipped = owned.slice(0, maxSlots).map((e) => e.id);
    const serialized = serializeUser(user, now);
    saveDb();
    return jsonResponse({ user: serialized });
  }

  // ---- Favorite ----
  if (pathname === '/api/favorite' && method === 'POST') {
    const auth = requireAuth(init?.headers);
    if (auth instanceof Response) return auth;
    const { user } = auth;
    const eid = Number(body.elementId);
    if (!ELEMENT_BY_ID.has(eid)) return jsonResponse({ error: 'Unknown element.' }, 400);
    if (user.favorites.includes(eid)) {
      user.favorites = user.favorites.filter((x) => x !== eid);
    } else {
      user.favorites.push(eid);
    }
    const serialized = serializeUser(user, now);
    saveDb();
    return jsonResponse({ user: serialized });
  }

  // ---- Upgrade ----
  if (pathname === '/api/upgrade' && method === 'POST') {
    const auth = requireAuth(init?.headers);
    if (auth instanceof Response) return auth;
    const { user } = auth;
    accrueCiphers(user, now);
    const key = body.key as UpgradeKey;
    const def = UPGRADES.find((u) => u.key === key);
    if (!def) return jsonResponse({ error: 'Unknown upgrade.' }, 400);
    const curLevel = user.upgrades[key] || 0;
    if (curLevel >= def.maxLevel) return jsonResponse({ error: 'Upgrade already at maximum level.' }, 400);
    const cost = getUpgradeCost(key, curLevel);
    if (user.ciphers < cost) return jsonResponse({ error: 'Not enough Ciphers.' }, 400);
    user.ciphers -= cost;
    user.upgrades[key] = curLevel + 1;
    const serialized = serializeUser(user, now);
    saveDb();
    return jsonResponse({ user: serialized });
  }

  // ---- Chat ----
  if (pathname === '/api/chat' && method === 'GET') {
    const after = Number(parsedUrl.searchParams.get('after') || '0');
    const sinceId = Number.isFinite(after) && after > 0 ? after : 0;
    const messages = sinceId > 0 ? db.chat.filter((m) => m.id > sinceId) : db.chat.slice(-80);
    return jsonResponse({ messages });
  }

  if (pathname === '/api/chat' && method === 'POST') {
    const auth = requireAuth(init?.headers);
    if (auth instanceof Response) return auth;
    const { user } = auth;
    const last = chatRateLimit.get(user.usernameLower) || 0;
    if (now - last < 1400) {
      return jsonResponse({ error: 'Please wait a moment before sending another message.' }, 429);
    }
    const raw = typeof body.text === 'string' ? body.text : '';
    const cleaned = raw.replace(/[\x00-\x1F\x7F]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!cleaned) return jsonResponse({ error: 'Message cannot be empty.' }, 400);
    if (cleaned.length > 220) return jsonResponse({ error: 'Message must be 220 characters or fewer.' }, 400);
    chatRateLimit.set(user.usernameLower, now);
    const message = appendChatMessage({
      username: user.username,
      isDev: user.isDev,
      kind: 'chat',
      text: cleaned,
    });
    return jsonResponse({ message }, 201);
  }

  // ---- Fuse (Alchemy Forge) ----
  if (pathname === '/api/fuse' && method === 'POST') {
    const auth = requireAuth(init?.headers);
    if (auth instanceof Response) return auth;
    const { user } = auth;
    syncDailyState(user, now);
    accrueCiphers(user, now);

    const rarityIndex = Number(body.rarityIndex);
    if (!Number.isInteger(rarityIndex) || rarityIndex < 0 || rarityIndex > 7) {
      return jsonResponse({ error: 'Select a valid tier to fuse (Starter through Mythical).' }, 400);
    }
    const favSet = new Set(user.favorites);
    const eqSet = new Set(user.equipped);
    const candidates: Array<{ key: string; available: number }> = [];
    let totalAvail = 0;

    for (const [key, count] of Object.entries(user.inventory)) {
      if (count <= 0) continue;
      const id = Number(key);
      const el = ELEMENT_BY_ID.get(id);
      if (!el || el.rarityIndex !== rarityIndex) continue;
      const protect = favSet.has(id) || eqSet.has(id) ? 1 : 0;
      const avail = Math.max(0, count - protect);
      if (avail > 0) {
        candidates.push({ key, available: avail });
        totalAvail += avail;
      }
    }
    if (totalAvail < 5) {
      return jsonResponse({ error: 'Need 5 spare copies of that tier (equipped & favorited singles are protected).' }, 400);
    }
    let rem = 5;
    for (const c of candidates) {
      if (rem <= 0) break;
      const take = Math.min(c.available, rem);
      user.inventory[c.key] = Math.max(0, (user.inventory[c.key] || 0) - take);
      rem -= take;
    }
    const nextRarity = PUBLIC_RARITIES.find((r) => r.index === rarityIndex + 1);
    if (!nextRarity) return jsonResponse({ error: 'Cannot fuse above Mythical.' }, 400);
    const pool = getElementsByRarity(nextRarity.name);
    const forged = pool[Math.floor(Math.random() * pool.length)];
    const fKey = String(forged.id);
    const isNew = !(fKey in user.inventory);
    user.inventory[fKey] = (user.inventory[fKey] || 0) + 1;
    user.fusedToday += 1;
    if (forged.rarityIndex > user.bestRarityToday) user.bestRarityToday = forged.rarityIndex;
    const curRarest = user.rarestElementId ? ELEMENT_BY_ID.get(user.rarestElementId) : null;
    if (!curRarest || forged.odds > curRarest.odds) user.rarestElementId = forged.id;

    if (forged.rarityIndex >= 8) {
      appendChatMessage({
        username: 'SYSTEM',
        isDev: false,
        kind: 'announcement',
        text: `${user.username} forged ${forged.name} (${forged.rarity})`,
        color: forged.primary,
      });
    }
    const serialized = serializeUser(user, now);
    saveDb();
    return jsonResponse({ forged, isNew, user: serialized });
  }

  // ---- Daily Celestial Blessing ----
  if (pathname === '/api/blessing' && method === 'POST') {
    const auth = requireAuth(init?.headers);
    if (auth instanceof Response) return auth;
    const { user } = auth;
    syncDailyState(user, now);
    const cps = accrueCiphers(user, now);
    const today = getTodayUtcKey(now);
    if (user.blessingDay === today) {
      return jsonResponse({ error: 'Today’s Celestial Blessing has already been claimed.' }, 400);
    }
    const amount = computeBlessingAmount(cps);
    user.ciphers += amount;
    user.blessingDay = today;
    const serialized = serializeUser(user, now);
    saveDb();
    return jsonResponse({ amount, user: serialized });
  }

  // ---- Daily Quest Claim ----
  if (pathname === '/api/quest-claim' && method === 'POST') {
    const auth = requireAuth(init?.headers);
    if (auth instanceof Response) return auth;
    const { user } = auth;
    syncDailyState(user, now);
    const cps = accrueCiphers(user, now);
    const questId = typeof body.questId === 'string' ? body.questId : '';
    const q = DAILY_QUESTS.find((item) => item.id === questId);
    if (!q) return jsonResponse({ error: 'Unknown quest.' }, 400);
    if (user.claimedQuestsToday.includes(q.id)) {
      return jsonResponse({ error: 'Quest reward already claimed today.' }, 400);
    }
    const progress =
      q.metric === 'rollsToday'
        ? user.rollsToday
        : q.metric === 'soldToday'
        ? user.soldToday
        : q.metric === 'fusedToday'
        ? user.fusedToday
        : q.metric === 'boostersBoughtToday'
        ? user.boostersBoughtToday
        : user.bestRarityToday;
    if (progress < q.target) return jsonResponse({ error: 'Quest objective not yet complete.' }, 400);
    const reward = computeQuestReward(q, cps);
    user.ciphers += reward;
    user.claimedQuestsToday.push(q.id);
    const serialized = serializeUser(user, now);
    saveDb();
    return jsonResponse({ reward, questId: q.id, user: serialized });
  }

  // ---- Leaderboard ----
  if (pathname === '/api/leaderboard' && method === 'GET') {
    const sort = parsedUrl.searchParams.get('sort') === 'rarest' ? 'rarest' : 'ciphers';
    const players = Object.values(db.users)
      .filter((u) => !u.banned || DEV_USERNAMES.has(u.usernameLower))
      .map((u) => {
        const cps = accrueCiphers(u, now);
        const r = u.rarestElementId ? ELEMENT_BY_ID.get(u.rarestElementId) || null : null;
        return {
          username: u.username,
          isDev: u.isDev,
          ciphers: u.ciphers,
          cps,
          totalRolls: u.totalRolls,
          uniqueCount: Object.keys(u.inventory).length,
          rarest: r
            ? {
                id: r.id,
                name: r.name,
                symbol: r.symbol,
                rarity: r.rarity,
                rarityIndex: r.rarityIndex,
                odds: r.odds,
                primary: r.primary,
                secondary: r.secondary,
              }
            : null,
        };
      });
    if (sort === 'rarest') {
      players.sort((a, b) => (b.rarest?.odds || 0) - (a.rarest?.odds || 0) || b.ciphers - a.ciphers);
    } else {
      players.sort((a, b) => b.ciphers - a.ciphers || (b.rarest?.odds || 0) - (a.rarest?.odds || 0));
    }
    saveDb();
    return jsonResponse({ sort, totalPlayers: players.length, players: players.slice(0, 100) });
  }

  // ---- Dev: Grant ----
  if (pathname === '/api/dev/grant' && method === 'POST') {
    const auth = requireDev(requireAuth(init?.headers));
    if (auth instanceof Response) return auth;
    const { user } = auth;
    syncDailyState(user, now);
    accrueCiphers(user, now);
    if (body.resetCiphers === true) user.ciphers = 0;
    if (typeof body.addCiphers === 'number' && Number.isFinite(body.addCiphers) && body.addCiphers > 0) {
      user.ciphers += body.addCiphers;
    }
    if (typeof body.removeCiphers === 'number' && Number.isFinite(body.removeCiphers) && body.removeCiphers > 0) {
      user.ciphers = Math.max(0, user.ciphers - body.removeCiphers);
    }
    if (body.resetDailyRolls === true) {
      user.rollsToday = 0;
    }
    if (typeof body.luckBoost === 'number' && Number.isFinite(body.luckBoost) && body.luckBoost >= 1) {
      user.devLuckBoost = Math.min(1e12, body.luckBoost);
    }
    const serialized = serializeUser(user, now);
    saveDb();
    return jsonResponse({ user: serialized });
  }

  // ---- Dev: Spawn ----
  if (pathname === '/api/dev/spawn' && method === 'POST') {
    const auth = requireDev(requireAuth(init?.headers));
    if (auth instanceof Response) return auth;
    const { user } = auth;
    syncDailyState(user, now);
    accrueCiphers(user, now);

    let el = typeof body.elementId === 'number' ? ELEMENT_BY_ID.get(body.elementId) : undefined;
    if (!el && typeof body.rarity === 'string' && body.rarity in RARITY_MAP) {
      const pool = getElementsByRarity(body.rarity as RarityName);
      el = pool[Math.floor(Math.random() * pool.length)];
    }
    if (!el) return jsonResponse({ error: 'Specify a valid elementId or rarity.' }, 400);

    const key = String(el.id);
    const isNew = !(key in user.inventory);
    user.inventory[key] = (user.inventory[key] || 0) + 1;
    if (el.rarityIndex > user.bestRarityToday) user.bestRarityToday = el.rarityIndex;
    const curRarest = user.rarestElementId ? ELEMENT_BY_ID.get(user.rarestElementId) : null;
    if (!curRarest || el.odds > curRarest.odds) user.rarestElementId = el.id;

    if (el.rarity === '???') {
      appendChatMessage({
        username: 'SYSTEM',
        isDev: false,
        kind: 'anomaly',
        text: `${user.username} discovered something...`,
      });
    } else if (el.rarityIndex >= 9) {
      appendChatMessage({
        username: 'SYSTEM',
        isDev: false,
        kind: 'announcement',
        text: `${user.username} unveiled ${el.name} (${el.rarity} · ${formatOdds(el.odds)})`,
        color: el.primary,
      });
    }
    const serialized = serializeUser(user, now);
    saveDb();
    return jsonResponse({ element: el, isNew, user: serialized });
  }

  // ---- Dev: Users ----
  if (pathname === '/api/dev/users' && method === 'GET') {
    const auth = requireDev(requireAuth(init?.headers));
    if (auth instanceof Response) return auth;
    const users = Object.values(db.users)
      .map((u) => {
        syncDailyState(u, now);
        accrueCiphers(u, now);
        return {
          username: u.username,
          isDev: u.isDev,
          banned: u.banned,
          banReason: u.banReason,
          ciphers: u.ciphers,
          totalRolls: u.totalRolls,
          rollsToday: u.rollsToday,
        };
      })
      .sort((a, b) => b.ciphers - a.ciphers);
    saveDb();
    return jsonResponse({ users });
  }

  // ---- Dev: Ban ----
  if (pathname === '/api/dev/ban' && method === 'POST') {
    const auth = requireDev(requireAuth(init?.headers));
    if (auth instanceof Response) return auth;
    const targetName = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
    const target = db.users[targetName];
    if (!target) return jsonResponse({ error: 'User not found.' }, 404);
    if (DEV_USERNAMES.has(target.usernameLower)) {
      return jsonResponse({ error: 'Developer accounts cannot be banned.' }, 400);
    }
    target.banned = Boolean(body.banned);
    target.banReason = target.banned && typeof body.reason === 'string' ? body.reason.trim().slice(0, 140) : '';
    if (target.banned) purgeUserSessions(target.usernameLower);
    saveDb();
    return jsonResponse({
      ok: true,
      target: { username: target.username, banned: target.banned, banReason: target.banReason },
    });
  }

  // ---- Dev: Frenzy ----
  if (pathname === '/api/dev/frenzy' && method === 'POST') {
    const auth = requireDev(requireAuth(init?.headers));
    if (auth instanceof Response) return auth;
    const minsRaw = typeof body.durationMinutes === 'number' && Number.isFinite(body.durationMinutes)
      ? body.durationMinutes
      : 5;
    if (minsRaw <= 0) {
      db.forcedFrenzyUntilMs = 0;
    } else {
      const clamped = Math.min(60, Math.max(0.5, minsRaw));
      db.forcedFrenzyUntilMs = now + clamped * 60_000;
    }
    const serialized = serializeUser(auth.user, now);
    saveDb();
    return jsonResponse({
      frenzy: getFrenzyInfo(now, db.forcedFrenzyUntilMs),
      forced: db.forcedFrenzyUntilMs > now,
      user: serialized,
    });
  }

  return jsonResponse({ error: `Unknown API route: ${pathname}` }, 404);
}

// Install fetch interceptor immediately before React mounts
const nativeFetch = window.fetch.bind(window);
window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const urlStr =
    typeof input === 'string'
      ? input
      : input instanceof URL
      ? input.toString()
      : input.url;

  const isLocalApi =
    urlStr.startsWith('/api/') ||
    (urlStr.startsWith(window.location.origin + '/api/') && window.location.origin !== 'null');

  if (isLocalApi) {
    try {
      return await handleApiRequest(urlStr, init);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Internal standalone backend error.';
      return jsonResponse({ error: msg }, 500);
    }
  }
  return nativeFetch(input, init);
};
