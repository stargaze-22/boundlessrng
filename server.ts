import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  BOOSTER_BY_ID,
  ELEMENT_BY_ID,
  RARITY_MAP,
  UPGRADES,
  UpgradeKey,
  RarityName,
  computeUserCps,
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
  formatOdds,
  PUBLIC_RARITIES,
} from './src/game/elements.ts';
import {
  DAILY_QUESTS,
  computeBlessingAmount,
  computeMasteryBonuses,
  computeQuestReward,
  getPityMultiplier,
} from './src/game/progression.ts';

const PORT = 3000;
const ROOT_DIR = process.cwd();
const DATA_DIR = path.resolve(ROOT_DIR, 'data');
const DB_FILE = path.resolve(DATA_DIR, 'boundless_rng.json');
const DEV_USERNAMES = new Set(['stargaze', 'dev']);
const USERNAME_RE = /^[a-zA-Z0-9_]{2,20}$/;

let forcedFrenzyUntilMs = 0;

interface UserUpgrades {
  luck: number;
  speed: number;
  ciphers: number;
  slots: number;
  multi: number;
}

interface StoredUser {
  id: string;
  username: string;
  usernameLower: string;
  passwordSalt: string;
  passwordHash: string;
  isDev: boolean;
  banned: boolean;
  banReason: string;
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
  upgrades: UserUpgrades;
  devLuckBoost: number;
  createdAt: number;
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

interface DatabaseState {
  users: Record<string, StoredUser>; // keyed by usernameLower
  chat: StoredChatMessage[];
  nextChatId: number;
}

interface SessionRecord {
  usernameLower: string;
  expiresAt: number;
}

const sessions = new Map<string, SessionRecord>();
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

// Basic in-memory rate limiter for auth endpoints
const authAttempts = new Map<string, { count: number; resetAt: number }>();
function checkAuthRateLimit(ip: string): boolean {
  const now = Date.now();
  const rec = authAttempts.get(ip);
  if (!rec || now > rec.resetAt) {
    authAttempts.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (rec.count >= 30) return false;
  rec.count += 1;
  return true;
}

function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const s = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, s, 64).toString('hex');
  return { salt: s, hash: derived };
}

function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  if (!salt || !expectedHash) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function getEnvDevPasscode(usernameLower: string): string {
  if (usernameLower === 'stargaze') return (process.env.DEV_PASSCODE_STARGAZE || '').trim();
  if (usernameLower === 'dev') return (process.env.DEV_PASSCODE_DEV || '').trim();
  return '';
}

function timingSafeStringMatch(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function hydrateUser(u: Partial<StoredUser>): StoredUser {
  const today = getTodayUtcKey();
  return {
    id: u.id || crypto.randomUUID(),
    username: u.username || 'player',
    usernameLower: (u.usernameLower || u.username || 'player').toLowerCase(),
    passwordSalt: u.passwordSalt || '',
    passwordHash: u.passwordHash || '',
    isDev: Boolean(u.isDev),
    banned: Boolean(u.banned),
    banReason: typeof u.banReason === 'string' ? u.banReason : '',
    ciphers: typeof u.ciphers === 'number' && Number.isFinite(u.ciphers) ? u.ciphers : 100,
    lastAccrualMs: typeof u.lastAccrualMs === 'number' ? u.lastAccrualMs : Date.now(),
    totalRolls: typeof u.totalRolls === 'number' ? u.totalRolls : 0,
    rollsToday: typeof u.rollsToday === 'number' ? u.rollsToday : 0,
    rollDay: typeof u.rollDay === 'string' ? u.rollDay : today,
    activeBooster: typeof u.activeBooster === 'string' && BOOSTER_BY_ID[u.activeBooster] ? u.activeBooster : null,
    autoSellBelow:
      typeof u.autoSellBelow === 'number' && Number.isInteger(u.autoSellBelow) && u.autoSellBelow >= 1 && u.autoSellBelow <= 13
        ? u.autoSellBelow
        : null,
    lastRollMs: typeof u.lastRollMs === 'number' ? u.lastRollMs : 0,
    rarestElementId: typeof u.rarestElementId === 'number' ? u.rarestElementId : null,
    inventory: u.inventory && typeof u.inventory === 'object' ? u.inventory : {},
    equipped: Array.isArray(u.equipped) ? u.equipped : [],
    favorites: Array.isArray(u.favorites) ? u.favorites : [],
    upgrades: {
      luck: u.upgrades?.luck || 0,
      speed: u.upgrades?.speed || 0,
      ciphers: u.upgrades?.ciphers || 0,
      slots: u.upgrades?.slots || 0,
      multi: u.upgrades?.multi || 0,
    },
    devLuckBoost: typeof u.devLuckBoost === 'number' ? u.devLuckBoost : 1,
    createdAt: typeof u.createdAt === 'number' ? u.createdAt : Date.now(),
    blessingDay: typeof u.blessingDay === 'string' ? u.blessingDay : '',
    soldToday: typeof u.soldToday === 'number' ? u.soldToday : 0,
    bestRarityToday: typeof u.bestRarityToday === 'number' ? u.bestRarityToday : -1,
    fusedToday: typeof u.fusedToday === 'number' ? u.fusedToday : 0,
    boostersBoughtToday: typeof u.boostersBoughtToday === 'number' ? u.boostersBoughtToday : 0,
    claimedQuestsToday: Array.isArray(u.claimedQuestsToday) ? u.claimedQuestsToday.filter((q) => typeof q === 'string') : [],
  };
}

function loadDb(): DatabaseState {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<DatabaseState>;
      if (parsed && typeof parsed.users === 'object' && parsed.users !== null) {
        const hydrated: Record<string, StoredUser> = {};
        for (const [key, val] of Object.entries(parsed.users)) {
          hydrated[key] = hydrateUser(val);
        }
        const chat = Array.isArray(parsed.chat) ? parsed.chat.slice(-120) : [];
        const maxId = chat.reduce((m, c) => (typeof c.id === 'number' && c.id > m ? c.id : m), 0);
        const nextChatId = typeof parsed.nextChatId === 'number' && parsed.nextChatId > maxId ? parsed.nextChatId : maxId + 1;
        return { users: hydrated, chat, nextChatId };
      }
    }
  } catch {
    // Fall back to fresh database state if file is unreadable
  }
  return { users: {}, chat: [], nextChatId: 1 };
}

const db: DatabaseState = loadDb();

let saveTimer: NodeJS.Timeout | null = null;
function scheduleSave(immediate = false): void {
  const flush = () => {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tmp = `${DB_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(db), 'utf-8');
      fs.renameSync(tmp, DB_FILE);
    } catch {
      // Ignore transient write errors
    }
  };
  if (immediate) {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    flush();
    return;
  }
  if (!saveTimer) {
    saveTimer = setTimeout(() => {
      saveTimer = null;
      flush();
    }, 450);
  }
}

function createFreshUser(username: string, salt: string, hash: string): StoredUser {
  const lower = username.toLowerCase();
  const isDev = DEV_USERNAMES.has(lower);
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    username,
    usernameLower: lower,
    passwordSalt: salt,
    passwordHash: hash,
    isDev,
    banned: false,
    banReason: '',
    ciphers: isDev ? 5000 : 100,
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
    upgrades: {
      luck: 0,
      speed: 0,
      ciphers: 0,
      slots: 0,
      multi: 0,
    },
    devLuckBoost: 1,
    createdAt: now,
    blessingDay: '',
    soldToday: 0,
    bestRarityToday: -1,
    fusedToday: 0,
    boostersBoughtToday: 0,
    claimedQuestsToday: [],
  };
}

const chatRateLimit = new Map<string, number>();

function appendChatMessage(msg: Omit<StoredChatMessage, 'id' | 'createdAt'>): StoredChatMessage {
  const entry: StoredChatMessage = {
    ...msg,
    id: db.nextChatId++,
    createdAt: Date.now(),
  };
  db.chat.push(entry);
  if (db.chat.length > 120) {
    db.chat.splice(0, db.chat.length - 120);
  }
  scheduleSave();
  return entry;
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
  for (const [token, rec] of sessions.entries()) {
    if (rec.usernameLower === usernameLower) {
      sessions.delete(token);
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
  const frenzy = getFrenzyInfo(now, forcedFrenzyUntilMs);
  const mastery = getUserMastery(user);
  const effectiveLuck =
    getLuckMultiplier(user.upgrades.luck) *
    (1 + mastery.luckPct / 100) *
    boosterMultiplier *
    frenzy.multiplier *
    (user.isDev ? Math.max(1, user.devLuckBoost) : 1);

  const ownedUniqueCount = Object.values(user.inventory).filter((c) => c > 0).length;
  const nextRollCost = getSingleRollCost(user.rollsToday);
  const nextBurstCost = getBurstRollCost(user.rollsToday, multiRollCount);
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
    nextRollCost,
    nextBurstCost,
    activeBooster: user.activeBooster,
    boosterMultiplier,
    autoSellBelow: user.autoSellBelow,
    uniqueCount: Object.keys(user.inventory).length,
    ownedUniqueCount,
    rarestElementId: user.rarestElementId,
    rarestElement: rarestEl,
    inventory: user.inventory,
    equipped: user.equipped,
    favorites: user.favorites,
    maxSlots,
    upgrades: user.upgrades,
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
    claimedQuestsToday: user.claimedQuestsToday,
    anomalyCount: mastery.anomalyCount,
    masteryLuckPct: mastery.luckPct,
    masteryCpsPct: mastery.cpsPct,
  };
}

function issueSession(usernameLower: string): string {
  const token = crypto.randomBytes(32).toString('base64url');
  sessions.set(token, {
    usernameLower,
    expiresAt: Date.now() + SESSION_TTL_MS,
  });
  return token;
}

function getBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

interface AuthedRequest extends Request {
  user?: StoredUser;
  token?: string;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = getBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const sess = sessions.get(token);
  if (!sess || Date.now() > sess.expiresAt) {
    if (sess) sessions.delete(token);
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return;
  }
  const user = db.users[sess.usernameLower];
  if (!user) {
    sessions.delete(token);
    res.status(401).json({ error: 'Account not found.' });
    return;
  }
  if (user.banned && !DEV_USERNAMES.has(user.usernameLower)) {
    sessions.delete(token);
    const reasonText = user.banReason ? ` Reason: ${user.banReason}` : '';
    res.status(403).json({ error: `This account has been banned.${reasonText}` });
    return;
  }
  req.user = user;
  req.token = token;
  next();
}

function requireDev(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user || !req.user.isDev || !DEV_USERNAMES.has(req.user.usernameLower)) {
    res.status(403).json({ error: 'Developer access restricted to stargaze and dev.' });
    return;
  }
  next();
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/frenzy', (_req, res) => {
    const now = Date.now();
    res.json({
      frenzy: getFrenzyInfo(now, forcedFrenzyUntilMs),
      forced: forcedFrenzyUntilMs > now,
      serverTime: now,
    });
  });

  // Auth status helper for first-run dev account claim indicator
  app.get('/api/auth/status', (_req, res) => {
    const unclaimedDevs: string[] = [];
    for (const devName of DEV_USERNAMES) {
      if (!db.users[devName] && !getEnvDevPasscode(devName)) {
        unclaimedDevs.push(devName);
      }
    }
    const totalPlayers = Object.values(db.users).filter((u) => !u.banned).length;
    res.json({ unclaimedDevs, totalPlayers });
  });

  app.post('/api/register', (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkAuthRateLimit(ip)) {
      res.status(429).json({ error: 'Too many requests. Wait a moment and try again.' });
      return;
    }

    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!USERNAME_RE.test(username)) {
      res.status(400).json({ error: 'Username must be 2–20 characters (letters, numbers, underscores).' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
      return;
    }

    const lower = username.toLowerCase();

    // Enforce global uniqueness (case-insensitive)
    if (db.users[lower]) {
      res.status(409).json({ error: 'That username is already taken.' });
      return;
    }

    // If registering a dev account while env passcode is set, require signing in with env passcode
    if (DEV_USERNAMES.has(lower) && getEnvDevPasscode(lower)) {
      res.status(403).json({ error: 'This developer account is locked by server configuration. Sign in instead.' });
      return;
    }

    const { salt, hash } = hashPassword(password);
    const user = createFreshUser(username, salt, hash);
    db.users[lower] = user;
    scheduleSave(true);

    const token = issueSession(lower);
    res.status(201).json({ token, user: serializeUser(user) });
  });

  app.post('/api/login', (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkAuthRateLimit(ip)) {
      res.status(429).json({ error: 'Too many requests. Wait a moment and try again.' });
      return;
    }

    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!username || !password || password.length > 128) {
      res.status(400).json({ error: 'Enter both a username and password.' });
      return;
    }

    const lower = username.toLowerCase();
    const envDevPass = getEnvDevPasscode(lower);

    // Configured env passcode always overrides fallback hash for developer accounts
    if (DEV_USERNAMES.has(lower) && envDevPass) {
      if (!timingSafeStringMatch(password, envDevPass)) {
        res.status(401).json({ error: 'Invalid username or password.' });
        return;
      }
      if (!db.users[lower]) {
        const { salt, hash } = hashPassword(password);
        db.users[lower] = createFreshUser(lower, salt, hash);
        scheduleSave(true);
      }
      const user = db.users[lower];
      user.isDev = true;
      user.banned = false;
      const token = issueSession(lower);
      res.json({ token, user: serializeUser(user) });
      return;
    }

    const user = db.users[lower];
    if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }

    if (user.banned && !DEV_USERNAMES.has(lower)) {
      const reasonText = user.banReason ? ` Reason: ${user.banReason}` : '';
      res.status(403).json({ error: `This account has been banned.${reasonText}` });
      return;
    }

    const token = issueSession(lower);
    res.json({ token, user: serializeUser(user) });
  });

  app.post('/api/logout', requireAuth, (req: AuthedRequest, res) => {
    if (req.token) {
      sessions.delete(req.token);
    }
    res.json({ ok: true });
  });

  app.get('/api/me', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const data = serializeUser(user);
    scheduleSave();
    res.json({ user: data });
  });

  app.post('/api/roll', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const now = Date.now();
    syncDailyState(user, now);
    accrueCiphers(user, now);

    const cooldown = getRollCooldownMs(user.upgrades.speed);
    // Slight network jitter grace (45ms)
    if (now - user.lastRollMs < Math.max(60, cooldown - 45)) {
      res.status(429).json({ error: 'Resonance recharging.', retryAfterMs: cooldown - (now - user.lastRollMs) });
      return;
    }

    const maxBurst = getMultiRollCount(user.upgrades.multi);
    const requested = Number.isInteger(req.body?.count) ? Number(req.body.count) : maxBurst;
    const count = Math.max(1, Math.min(maxBurst, requested));

    const hasOwned = Object.values(user.inventory).some((c) => c > 0);
    const singleCost = getSingleRollCost(user.rollsToday);
    const isEmergencyFree = !hasOwned && user.ciphers < singleCost && count === 1;
    const rollCost = isEmergencyFree ? 0 : getBurstRollCost(user.rollsToday, count);

    if (user.ciphers < rollCost) {
      res.status(400).json({
        error: `Not enough Ciphers. Need ${rollCost.toLocaleString('en-US')} Ciphers for this roll.`,
        rollCost,
      });
      return;
    }

    user.ciphers -= rollCost;
    const frenzy = getFrenzyInfo(now, forcedFrenzyUntilMs);
    const boosterMult = getBoosterMultiplier(user.activeBooster);
    const mastery = getUserMastery(user);
    const baseLuck =
      getLuckMultiplier(user.upgrades.luck) *
      (1 + mastery.luckPct / 100) *
      boosterMult *
      frenzy.multiplier *
      (user.isDev ? Math.max(1, user.devLuckBoost) : 1);

    const rolled: Array<{ elementId: number; isNew: boolean; autoSold: boolean; soldFor: number }> = [];
    let totalAutoSoldCiphers = 0;
    const maxSlots = getMaxSlots(user.upgrades.slots);

    for (let i = 0; i < count; i++) {
      const nextNum = user.totalRolls + 1;
      const pity = getPityMultiplier(nextNum);
      const el = rollElement(baseLuck * pity.mult);
      const key = String(el.id);
      const isNew = !(key in user.inventory);
      const prev = user.inventory[key] || 0;

      if (el.rarityIndex > user.bestRarityToday) {
        user.bestRarityToday = el.rarityIndex;
      }

      // Update rarest discovered element regardless of auto-sell
      const currentRarest = user.rarestElementId ? ELEMENT_BY_ID.get(user.rarestElementId) : null;
      if (!currentRarest || el.odds > currentRarest.odds) {
        user.rarestElementId = el.id;
      }

      const shouldAutoSell =
        user.autoSellBelow !== null &&
        el.rarityIndex < user.autoSellBelow &&
        el.rarity !== '???' &&
        !user.favorites.includes(el.id);

      if (shouldAutoSell) {
        const soldFor = getSellValue(el);
        user.inventory[key] = prev; // keeps key in inventory so Codex marks discovered
        user.ciphers += soldFor;
        user.soldToday += 1;
        totalAutoSoldCiphers += soldFor;
        rolled.push({ elementId: el.id, isNew, autoSold: true, soldFor });
      } else {
        user.inventory[key] = prev + 1;
        if (user.equipped.length < maxSlots && !user.equipped.includes(el.id)) {
          user.equipped.push(el.id);
        }
        rolled.push({ elementId: el.id, isNew, autoSold: false, soldFor: 0 });
      }

      // Global Chat rarity announcements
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
    scheduleSave();

    // Find best roll in this burst to feature on stage
    let best = rolled[0];
    for (const r of rolled) {
      const elA = ELEMENT_BY_ID.get(r.elementId)!;
      const elB = ELEMENT_BY_ID.get(best.elementId)!;
      if (elA.odds > elB.odds) best = r;
    }

    res.json({
      rolls: rolled.map((r) => ({
        element: ELEMENT_BY_ID.get(r.elementId)!,
        isNew: r.isNew,
        autoSold: r.autoSold,
        soldFor: r.soldFor,
      })),
      best: {
        element: ELEMENT_BY_ID.get(best.elementId)!,
        isNew: best.isNew,
        autoSold: best.autoSold,
        soldFor: best.soldFor,
      },
      rollCost,
      totalAutoSoldCiphers,
      user: serializeUser(user, now),
    });
  });

  app.post('/api/booster', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const now = Date.now();
    syncDailyState(user, now);
    accrueCiphers(user, now);

    const boosterId = typeof req.body?.boosterId === 'string' ? req.body.boosterId.trim() : '';
    const booster = BOOSTER_BY_ID[boosterId];
    if (!booster) {
      res.status(400).json({ error: 'Unknown luck booster.' });
      return;
    }

    const currentMult = getBoosterMultiplier(user.activeBooster);
    if (booster.multiplier <= currentMult) {
      res.status(400).json({ error: 'You already have an equal or stronger booster active for today.' });
      return;
    }

    if (user.ciphers < booster.cost) {
      res.status(400).json({ error: 'Not enough Ciphers for this booster.' });
      return;
    }

    user.ciphers -= booster.cost;
    user.activeBooster = booster.id;
    user.boostersBoughtToday += 1;
    scheduleSave(true);
    res.json({ booster, user: serializeUser(user, now) });
  });

  app.post('/api/sell', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const now = Date.now();
    accrueCiphers(user, now);

    const elementId = Number(req.body?.elementId);
    const mode = req.body?.mode === 'dupes' ? 'dupes' : req.body?.mode === 'all' ? 'all' : 'one';
    if (!Number.isInteger(elementId) || !ELEMENT_BY_ID.has(elementId)) {
      res.status(400).json({ error: 'Invalid element.' });
      return;
    }
    const el = ELEMENT_BY_ID.get(elementId)!;
    const key = String(elementId);
    const count = user.inventory[key] || 0;
    if (count <= 0) {
      res.status(400).json({ error: 'No copies available to sell.' });
      return;
    }

    const isFav = user.favorites.includes(elementId);
    let sellCount = 0;
    if (mode === 'one') {
      if (isFav && count <= 1) {
        res.status(400).json({ error: 'Unfavorite this element before selling your last copy.' });
        return;
      }
      sellCount = 1;
    } else if (mode === 'dupes') {
      sellCount = Math.max(0, count - 1);
      if (sellCount <= 0) {
        res.status(400).json({ error: 'No duplicate copies to sell.' });
        return;
      }
    } else {
      if (isFav) {
        res.status(400).json({ error: 'Unfavorite this element before selling all copies.' });
        return;
      }
      sellCount = count;
    }

    const remaining = count - sellCount;
    user.inventory[key] = remaining; // preserve discovery key even at 0
    if (remaining <= 0) {
      user.equipped = user.equipped.filter((id) => id !== elementId);
    }

    const gainedCiphers = sellCount * getSellValue(el);
    syncDailyState(user, now);
    user.ciphers += gainedCiphers;
    user.soldToday += sellCount;
    scheduleSave(true);
    res.json({ soldCount: sellCount, gainedCiphers, user: serializeUser(user, now) });
  });

  app.post('/api/sell-bulk', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const now = Date.now();
    syncDailyState(user, now);
    accrueCiphers(user, now);

    const belowRarityIndex = Number(req.body?.belowRarityIndex);
    if (!Number.isInteger(belowRarityIndex) || belowRarityIndex < 1 || belowRarityIndex > 14) {
      res.status(400).json({ error: 'Choose a valid rarity threshold.' });
      return;
    }

    const favSet = new Set(user.favorites);
    const eqSet = new Set(user.equipped);
    let soldCount = 0;
    let gainedCiphers = 0;

    for (const [key, count] of Object.entries(user.inventory)) {
      if (count <= 0) continue;
      const id = Number(key);
      if (favSet.has(id) || eqSet.has(id)) continue;
      const el = ELEMENT_BY_ID.get(id);
      if (!el || el.rarity === '???' || el.rarityIndex >= belowRarityIndex) continue;

      soldCount += count;
      gainedCiphers += count * getSellValue(el);
      user.inventory[key] = 0; // preserve Codex discovery
    }

    if (gainedCiphers > 0) {
      user.ciphers += gainedCiphers;
      user.soldToday += soldCount;
      scheduleSave(true);
    }

    res.json({ soldCount, gainedCiphers, user: serializeUser(user, now) });
  });

  app.post('/api/autosell', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const raw = req.body?.belowRarityIndex;
    if (raw === null || raw === undefined || raw === '') {
      user.autoSellBelow = null;
    } else {
      const val = Number(raw);
      if (!Number.isInteger(val) || val < 1 || val > 13) {
        res.status(400).json({ error: 'Invalid auto-sell rarity tier.' });
        return;
      }
      user.autoSellBelow = val;
    }
    scheduleSave(true);
    res.json({ user: serializeUser(user) });
  });

  app.post('/api/equip', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const elementId = Number(req.body?.elementId);
    if (!Number.isInteger(elementId) || !ELEMENT_BY_ID.has(elementId)) {
      res.status(400).json({ error: 'Invalid element.' });
      return;
    }
    if ((user.inventory[String(elementId)] || 0) <= 0) {
      res.status(400).json({ error: 'You do not own this element.' });
      return;
    }
    accrueCiphers(user);
    const maxSlots = getMaxSlots(user.upgrades.slots);

    if (user.equipped.includes(elementId)) {
      user.equipped = user.equipped.filter((id) => id !== elementId);
    } else {
      if (user.equipped.length >= maxSlots) {
        // Replace lowest CPS equipped element
        let minIdx = 0;
        let minCps = Infinity;
        user.equipped.forEach((id, idx) => {
          const el = ELEMENT_BY_ID.get(id);
          if (el && el.cps < minCps) {
            minCps = el.cps;
            minIdx = idx;
          }
        });
        user.equipped.splice(minIdx, 1);
      }
      user.equipped.push(elementId);
    }

    scheduleSave();
    res.json({ user: serializeUser(user) });
  });

  app.post('/api/auto-equip', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    accrueCiphers(user);
    const maxSlots = getMaxSlots(user.upgrades.slots);
    const owned = Object.keys(user.inventory)
      .filter((k) => user.inventory[k] > 0)
      .map((k) => ELEMENT_BY_ID.get(Number(k)))
      .filter((e): e is NonNullable<typeof e> => Boolean(e))
      .sort((a, b) => b.cps - a.cps);

    user.equipped = owned.slice(0, maxSlots).map((e) => e.id);
    scheduleSave();
    res.json({ user: serializeUser(user) });
  });

  app.post('/api/favorite', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const elementId = Number(req.body?.elementId);
    if (!Number.isInteger(elementId) || !ELEMENT_BY_ID.has(elementId)) {
      res.status(400).json({ error: 'Invalid element.' });
      return;
    }
    if (user.favorites.includes(elementId)) {
      user.favorites = user.favorites.filter((id) => id !== elementId);
    } else {
      user.favorites.push(elementId);
    }
    scheduleSave();
    res.json({ user: serializeUser(user) });
  });

  app.post('/api/upgrade', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const key = req.body?.key as UpgradeKey;
    const def = UPGRADES.find((u) => u.key === key);
    if (!def) {
      res.status(400).json({ error: 'Unknown upgrade.' });
      return;
    }

    accrueCiphers(user);
    const currentLevel = user.upgrades[key] || 0;
    if (currentLevel >= def.maxLevel) {
      res.status(400).json({ error: 'Upgrade already at maximum level.' });
      return;
    }

    const cost = getUpgradeCost(key, currentLevel);
    if (user.ciphers < cost) {
      res.status(400).json({ error: 'Not enough Ciphers.' });
      return;
    }

    user.ciphers -= cost;
    user.upgrades[key] = currentLevel + 1;
    scheduleSave(true);
    res.json({ user: serializeUser(user) });
  });

  // Global Chatroom (readable by all, writable by signed-in accounts)
  app.get('/api/chat', (req, res) => {
    const after = Number(req.query.after);
    const sinceId = Number.isFinite(after) && after > 0 ? after : 0;
    const messages = sinceId > 0 ? db.chat.filter((m) => m.id > sinceId) : db.chat.slice(-80);
    res.json({ messages });
  });

  app.post('/api/chat', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const now = Date.now();
    const last = chatRateLimit.get(user.usernameLower) || 0;
    if (now - last < 1400) {
      res.status(429).json({ error: 'Please wait a moment before sending another message.' });
      return;
    }
    const raw = typeof req.body?.text === 'string' ? req.body.text : '';
    const cleaned = raw.replace(/[\x00-\x1F\x7F]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!cleaned) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }
    if (cleaned.length > 220) {
      res.status(400).json({ error: 'Message must be 220 characters or fewer.' });
      return;
    }
    chatRateLimit.set(user.usernameLower, now);
    const message = appendChatMessage({
      username: user.username,
      isDev: user.isDev,
      kind: 'chat',
      text: cleaned,
    });
    res.status(201).json({ message });
  });

  // Element Forge / Alchemy Fusion: fuse 5 unequipped, unfavorited copies of rarityIndex (0..7) -> 1 next rarity
  app.post('/api/fuse', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const now = Date.now();
    syncDailyState(user, now);
    accrueCiphers(user, now);

    const rarityIndex = Number(req.body?.rarityIndex);
    if (!Number.isInteger(rarityIndex) || rarityIndex < 0 || rarityIndex > 7) {
      res.status(400).json({ error: 'Select a valid tier to fuse (Starter through Mythical).' });
      return;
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
      // Protect 1 copy if equipped or favorited
      const protectedOne = favSet.has(id) || eqSet.has(id) ? 1 : 0;
      const avail = Math.max(0, count - protectedOne);
      if (avail > 0) {
        candidates.push({ key, available: avail });
        totalAvail += avail;
      }
    }

    if (totalAvail < 5) {
      res.status(400).json({ error: 'Need 5 spare copies of that tier (equipped & favorited singles are protected).' });
      return;
    }

    let remaining = 5;
    for (const c of candidates) {
      if (remaining <= 0) break;
      const take = Math.min(c.available, remaining);
      user.inventory[c.key] = Math.max(0, (user.inventory[c.key] || 0) - take);
      remaining -= take;
    }

    const nextRarity = PUBLIC_RARITIES.find((r) => r.index === rarityIndex + 1);
    if (!nextRarity) {
      res.status(400).json({ error: 'Cannot fuse above Mythical.' });
      return;
    }
    const pool = getElementsByRarity(nextRarity.name);
    const forged = pool[Math.floor(Math.random() * pool.length)];
    const fKey = String(forged.id);
    const isNew = !(fKey in user.inventory);
    user.inventory[fKey] = (user.inventory[fKey] || 0) + 1;

    user.fusedToday += 1;
    if (forged.rarityIndex > user.bestRarityToday) {
      user.bestRarityToday = forged.rarityIndex;
    }
    const currentRarest = user.rarestElementId ? ELEMENT_BY_ID.get(user.rarestElementId) : null;
    if (!currentRarest || forged.odds > currentRarest.odds) {
      user.rarestElementId = forged.id;
    }

    if (forged.rarityIndex >= 8) {
      appendChatMessage({
        username: 'SYSTEM',
        isDev: false,
        kind: 'announcement',
        text: `${user.username} forged ${forged.name} (${forged.rarity})`,
        color: forged.primary,
      });
    }

    scheduleSave(true);
    res.json({ forged, isNew, user: serializeUser(user, now) });
  });

  // Daily Celestial Blessing (free once per UTC day)
  app.post('/api/blessing', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const now = Date.now();
    syncDailyState(user, now);
    const cps = accrueCiphers(user, now);
    const today = getTodayUtcKey(now);

    if (user.blessingDay === today) {
      res.status(400).json({ error: 'Today’s Celestial Blessing has already been claimed.' });
      return;
    }
    const amount = computeBlessingAmount(cps);
    user.ciphers += amount;
    user.blessingDay = today;
    scheduleSave(true);
    res.json({ amount, user: serializeUser(user, now) });
  });

  // Daily Quest Reward Claim
  app.post('/api/quest-claim', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const now = Date.now();
    syncDailyState(user, now);
    const cps = accrueCiphers(user, now);

    const questId = typeof req.body?.questId === 'string' ? req.body.questId : '';
    const q = DAILY_QUESTS.find((item) => item.id === questId);
    if (!q) {
      res.status(400).json({ error: 'Unknown quest.' });
      return;
    }
    if (user.claimedQuestsToday.includes(q.id)) {
      res.status(400).json({ error: 'Quest reward already claimed today.' });
      return;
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
    if (progress < q.target) {
      res.status(400).json({ error: 'Quest objective not yet complete.' });
      return;
    }
    const reward = computeQuestReward(q, cps);
    user.ciphers += reward;
    user.claimedQuestsToday.push(q.id);
    scheduleSave(true);
    res.json({ reward, questId: q.id, user: serializeUser(user, now) });
  });

  app.get('/api/leaderboard', (req, res) => {
    const sort = req.query.sort === 'rarest' ? 'rarest' : 'ciphers';
    const now = Date.now();

    const entries = Object.values(db.users)
      .filter((user) => !user.banned)
      .map((user) => {
        const cps = accrueCiphers(user, now);
        const rarest = user.rarestElementId ? ELEMENT_BY_ID.get(user.rarestElementId) || null : null;
        return {
          username: user.username,
          isDev: user.isDev,
          ciphers: user.ciphers,
          cps,
          totalRolls: user.totalRolls,
          uniqueCount: Object.keys(user.inventory).length,
          rarest: rarest
            ? {
                id: rarest.id,
                name: rarest.name,
                symbol: rarest.symbol,
                rarity: rarest.rarity,
                rarityIndex: rarest.rarityIndex,
                odds: rarest.odds,
                primary: rarest.primary,
                secondary: rarest.secondary,
              }
            : null,
        };
      });

    entries.sort((a, b) => {
      if (sort === 'rarest') {
        const diff = (b.rarest?.odds || 0) - (a.rarest?.odds || 0);
        if (diff !== 0) return diff;
        return b.ciphers - a.ciphers;
      }
      const diff = b.ciphers - a.ciphers;
      if (diff !== 0) return diff;
      return (b.rarest?.odds || 0) - (a.rarest?.odds || 0);
    });

    scheduleSave();
    res.json({
      sort,
      totalPlayers: entries.length,
      players: entries,
    });
  });

  // Developer-only routes (strictly enforced for stargaze & dev)
  app.post('/api/dev/grant', requireAuth, requireDev, (req: AuthedRequest, res) => {
    const user = req.user!;
    accrueCiphers(user);

    if (req.body?.resetCiphers === true) {
      user.ciphers = 0;
      user.lastAccrualMs = Date.now();
    }
    if (req.body?.resetDailyRolls === true) {
      user.rollsToday = 0;
    }
    if (typeof req.body?.addCiphers === 'number' && Number.isFinite(req.body.addCiphers)) {
      const amt = Math.max(0, Math.min(1e18, req.body.addCiphers));
      user.ciphers += amt;
    }
    if (typeof req.body?.removeCiphers === 'number' && Number.isFinite(req.body.removeCiphers)) {
      const amt = Math.max(0, Math.min(1e18, req.body.removeCiphers));
      user.ciphers = Math.max(0, user.ciphers - amt);
    }
    if (typeof req.body?.luckBoost === 'number' && Number.isFinite(req.body.luckBoost)) {
      user.devLuckBoost = Math.max(1, Math.min(1e12, req.body.luckBoost));
    }

    scheduleSave(true);
    res.json({ user: serializeUser(user) });
  });

  app.post('/api/dev/spawn', requireAuth, requireDev, (req: AuthedRequest, res) => {
    const user = req.user!;
    accrueCiphers(user);

    let chosen = null;
    if (typeof req.body?.elementId === 'number' && Number.isInteger(req.body.elementId)) {
      chosen = ELEMENT_BY_ID.get(req.body.elementId) || null;
    } else if (typeof req.body?.rarity === 'string' && req.body.rarity in RARITY_MAP) {
      const list = getElementsByRarity(req.body.rarity as RarityName);
      if (list.length > 0) {
        chosen = list[Math.floor(Math.random() * list.length)];
      }
    }

    if (!chosen) {
      res.status(400).json({ error: 'Specify a valid elementId or rarity.' });
      return;
    }

    const key = String(chosen.id);
    const isNew = !(key in user.inventory);
    user.inventory[key] = (user.inventory[key] || 0) + 1;
    user.totalRolls += 1;

    const currentRarest = user.rarestElementId ? ELEMENT_BY_ID.get(user.rarestElementId) : null;
    if (!currentRarest || chosen.odds > currentRarest.odds) {
      user.rarestElementId = chosen.id;
    }

    scheduleSave(true);
    res.json({
      element: chosen,
      isNew,
      user: serializeUser(user),
    });
  });

  app.get('/api/dev/users', requireAuth, requireDev, (_req: AuthedRequest, res) => {
    const now = Date.now();
    const users = Object.values(db.users)
      .map((u) => {
        syncDailyState(u, now);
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
      .sort((a, b) => Number(b.isDev) - Number(a.isDev) || Number(b.banned) - Number(a.banned) || a.username.localeCompare(b.username));
    res.json({ users });
  });

  app.post('/api/dev/ban', requireAuth, requireDev, (req: AuthedRequest, res) => {
    const targetName = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const banned = req.body?.banned !== false;
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 140) : '';

    if (!targetName) {
      res.status(400).json({ error: 'Enter a username.' });
      return;
    }
    const lower = targetName.toLowerCase();
    if (DEV_USERNAMES.has(lower)) {
      res.status(403).json({ error: 'Developer accounts cannot be banned.' });
      return;
    }
    const target = db.users[lower];
    if (!target) {
      res.status(404).json({ error: `Account "${targetName}" not found.` });
      return;
    }

    target.banned = banned;
    target.banReason = banned ? reason : '';
    if (banned) {
      purgeUserSessions(lower);
    }
    scheduleSave(true);
    res.json({
      ok: true,
      target: {
        username: target.username,
        banned: target.banned,
        banReason: target.banReason,
      },
    });
  });

  app.post('/api/dev/frenzy', requireAuth, requireDev, (req: AuthedRequest, res) => {
    const now = Date.now();
    const minsRaw = typeof req.body?.durationMinutes === 'number' && Number.isFinite(req.body.durationMinutes)
      ? req.body.durationMinutes
      : 5;
    if (minsRaw <= 0) {
      forcedFrenzyUntilMs = 0;
    } else {
      const clamped = Math.min(60, Math.max(0.5, minsRaw));
      forcedFrenzyUntilMs = now + clamped * 60_000;
    }
    const user = req.user!;
    res.json({
      frenzy: getFrenzyInfo(now, forcedFrenzyUntilMs),
      forced: forcedFrenzyUntilMs > now,
      user: serializeUser(user, now),
    });
  });

  // Mount Vite middleware in development, static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('/{*path}', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BoundlessRNG server listening on http://localhost:${PORT}`);
  });
}

startServer();
