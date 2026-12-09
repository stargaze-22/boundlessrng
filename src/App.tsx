/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Search,
  Volume2,
  VolumeX,
  RefreshCw,
  ArrowUpRight,
  Star,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Check,
  Shield,
  Coins,
  Ban,
  Flame,
  Zap,
  FlaskConical,
  Play,
  Film,
  Gift,
  Palette,
  Trophy,
  Wand2,
  MessageSquare,
  PanelLeftOpen,
  Moon,
} from 'lucide-react';
import {
  BOOSTER_BY_ID,
  ELEMENTS,
  ELEMENT_BY_ID,
  LUCK_BOOSTERS,
  PUBLIC_ELEMENTS,
  PUBLIC_RARITIES,
  RARITIES,
  RARITY_MAP,
  UPGRADES,
  ElementDef,
  RarityName,
  UpgradeKey,
  computeUserCps,
  formatCompact,
  formatExactOdds,
  formatMmSs,
  formatOdds,
  getBoosterMultiplier,
  getBurstRollCost,
  getElementsByRarity,
  getFrenzyInfo,
  getLuckMultiplier,
  getMaxSlots,
  getMultiRollCount,
  getSellValue,
  getSingleRollCost,
  getTodayUtcKey,
  getUpgradeCost,
  rollElement,
} from './game/elements';
import { api, DevUserRow, FrenzyState, LeaderboardPlayer, RollOutcome, UserState } from './game/api';
import { audio } from './game/audio';
import { AuraStage } from './components/AuraStage';
import { MiniAura } from './components/MiniAura';
import { SpinReel } from './components/SpinReel';
import { AuthModal } from './components/AuthModal';
import { ElementInspectModal } from './components/ElementInspectModal';
import { CutsceneOverlay } from './components/CutsceneOverlay';
import { ScreenCrackOverlay } from './components/ScreenCrackOverlay';
import { ChatWidget } from './components/ChatWidget';
import { EtherealSelect, type SelectOption } from './components/EtherealSelect';
import { AfkOverlay } from './components/AfkOverlay';
import { THEME_LIST, corruptName, isValidTheme, type ThemeId } from './game/themes';
import {
  ACHIEVEMENTS,
  DAILY_QUESTS,
  computeBlessingAmount,
  computeMasteryBonuses,
  computeQuestReward,
  getPityMultiplier,
} from './game/progression';

type Tab = 'roll' | 'inventory' | 'codex' | 'upgrades' | 'quests' | 'leaderboard' | 'dev';

interface LocalGuestState {
  ciphers: number;
  totalRolls: number;
  rollsToday: number;
  rollDay: string;
  activeBooster: string | null;
  autoSellBelow: number | null;
  rarestElementId: number | null;
  inventory: Record<string, number>;
  equipped: number[];
  favorites: number[];
  upgrades: Record<UpgradeKey, number>;
  blessingDay: string;
  soldToday: number;
  bestRarityToday: number;
  fusedToday: number;
  boostersBoughtToday: number;
  claimedQuestsToday: string[];
}

interface FloatingGain {
  id: number;
  text: string;
  color: string;
  xOffset: number;
}

const INITIAL_GUEST: LocalGuestState = {
  ciphers: 100,
  totalRolls: 0,
  rollsToday: 0,
  rollDay: getTodayUtcKey(),
  activeBooster: null,
  autoSellBelow: null,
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
  blessingDay: '',
  soldToday: 0,
  bestRarityToday: -1,
  fusedToday: 0,
  boostersBoughtToday: 0,
  claimedQuestsToday: [],
};

const CODEX_PAGE_SIZE = 60;

function pickAnomalyDecoy(): ElementDef {
  const starters = getElementsByRarity('Starter');
  const commons = getElementsByRarity('Common');
  const pool = [...starters, ...commons];
  return pool[Math.floor(Math.random() * pool.length)] || PUBLIC_ELEMENTS[0];
}

const GUEST_STORAGE_KEY = 'boundless_rng_guest_v1';
const MAX_OFFLINE_AFK_SEC = 60 * 60 * 72; // 72 hours

function formatAfkSpan(totalSec: number): string {
  const s = Math.max(1, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${rem}s`;
  return `${rem}s`;
}

function loadGuestWithOfflineAfk(): { state: LocalGuestState; offlineEarned: number; offlineSec: number } {
  try {
    const raw = window.localStorage.getItem(GUEST_STORAGE_KEY);
    if (!raw) return { state: INITIAL_GUEST, offlineEarned: 0, offlineSec: 0 };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return { state: INITIAL_GUEST, offlineEarned: 0, offlineSec: 0 };
    }
    const today = getTodayUtcKey();
    const sameDay = parsed.rollDay === today;
    const baseState: LocalGuestState = {
      ciphers: typeof parsed.ciphers === 'number' && Number.isFinite(parsed.ciphers) ? Math.max(0, parsed.ciphers) : INITIAL_GUEST.ciphers,
      totalRolls: typeof parsed.totalRolls === 'number' ? Math.max(0, Math.floor(parsed.totalRolls)) : 0,
      rollsToday: sameDay && typeof parsed.rollsToday === 'number' ? Math.max(0, Math.floor(parsed.rollsToday)) : 0,
      rollDay: today,
      activeBooster: sameDay && typeof parsed.activeBooster === 'string' && parsed.activeBooster in BOOSTER_BY_ID ? parsed.activeBooster : null,
      autoSellBelow: typeof parsed.autoSellBelow === 'number' && parsed.autoSellBelow >= 1 && parsed.autoSellBelow <= 13 ? parsed.autoSellBelow : null,
      rarestElementId: typeof parsed.rarestElementId === 'number' ? parsed.rarestElementId : null,
      inventory: parsed.inventory && typeof parsed.inventory === 'object' ? parsed.inventory : {},
      equipped: Array.isArray(parsed.equipped) ? parsed.equipped.filter((x: unknown) => typeof x === 'number') : [],
      favorites: Array.isArray(parsed.favorites) ? parsed.favorites.filter((x: unknown) => typeof x === 'number') : [],
      upgrades: {
        luck: Number(parsed.upgrades?.luck) || 0,
        speed: Number(parsed.upgrades?.speed) || 0,
        ciphers: Number(parsed.upgrades?.ciphers) || 0,
        slots: Number(parsed.upgrades?.slots) || 0,
        multi: Number(parsed.upgrades?.multi) || 0,
      },
      blessingDay: typeof parsed.blessingDay === 'string' ? parsed.blessingDay : '',
      soldToday: sameDay && typeof parsed.soldToday === 'number' ? Math.max(0, parsed.soldToday) : 0,
      bestRarityToday: sameDay && typeof parsed.bestRarityToday === 'number' ? parsed.bestRarityToday : -1,
      fusedToday: sameDay && typeof parsed.fusedToday === 'number' ? Math.max(0, parsed.fusedToday) : 0,
      boostersBoughtToday: sameDay && typeof parsed.boostersBoughtToday === 'number' ? Math.max(0, parsed.boostersBoughtToday) : 0,
      claimedQuestsToday: sameDay && Array.isArray(parsed.claimedQuestsToday) ? parsed.claimedQuestsToday.filter((q: unknown) => typeof q === 'string') : [],
    };
    const lastActiveAt = typeof parsed.lastActiveAt === 'number' && Number.isFinite(parsed.lastActiveAt) ? parsed.lastActiveAt : Date.now();
    const elapsedSec = Math.min(MAX_OFFLINE_AFK_SEC, Math.max(0, (Date.now() - lastActiveAt) / 1000));
    if (elapsedSec >= 5) {
      const rarestEl = baseState.rarestElementId ? ELEMENT_BY_ID.get(baseState.rarestElementId) : null;
      let anomalyCount = 0;
      for (const k of Object.keys(baseState.inventory)) {
        const el = ELEMENT_BY_ID.get(Number(k));
        if (el && el.rarity === '???') anomalyCount++;
      }
      const mastery = computeMasteryBonuses({
        totalRolls: baseState.totalRolls,
        uniqueCount: Object.keys(baseState.inventory).length,
        ciphers: baseState.ciphers,
        rarestIndex: rarestEl ? rarestEl.rarityIndex : -1,
        anomalyCount,
      });
      const cps = computeUserCps(baseState.equipped, baseState.inventory, baseState.upgrades.ciphers) * (1 + mastery.cpsPct / 100);
      const earned = cps * elapsedSec;
      baseState.ciphers += earned;
      return { state: baseState, offlineEarned: earned, offlineSec: elapsedSec };
    }
    return { state: baseState, offlineEarned: 0, offlineSec: 0 };
  } catch {
    return { state: INITIAL_GUEST, offlineEarned: 0, offlineSec: 0 };
  }
}

export default function App() {
  const initialGuestRef = useRef<ReturnType<typeof loadGuestWithOfflineAfk> | null>(null);
  if (initialGuestRef.current === null) {
    initialGuestRef.current = loadGuestWithOfflineAfk();
  }

  const [tab, setTab] = useState<Tab>('roll');
  const [theme, setTheme] = useState<ThemeId>(() => {
    try {
      const saved = window.localStorage.getItem('boundless_theme');
      return isValidTheme(saved) ? saved : 'ethereal';
    } catch {
      return 'ethereal';
    }
  });
  const [user, setUser] = useState<UserState | null>(null);
  const [guest, setGuest] = useState<LocalGuestState>(initialGuestRef.current.state);
  const [authOpen, setAuthOpen] = useState(false);
  const [chatRefresh, setChatRefresh] = useState(0);
  const [chatDesktopOpen, setChatDesktopOpen] = useState(true);
  const [chatMobileOpen, setChatMobileOpen] = useState(false);
  const [chatUnread, setChatUnread] = useState(0);
  const [afkMode, setAfkMode] = useState(false);
  const [afkStartedAt, setAfkStartedAt] = useState<number>(Date.now());
  const [afkBaseCiphers, setAfkBaseCiphers] = useState<number>(0);
  const [afkMultiplier, setAfkMultiplier] = useState<number>(1);
  const lastGuestTickRef = useRef<number>(Date.now());
  const guestSnapshotRef = useRef<LocalGuestState>(guest);
  guestSnapshotRef.current = guest;

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      window.localStorage.setItem('boundless_theme', theme);
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }, [theme]);

  // Smooth live Cipher ticker state
  const [displayCiphers, setDisplayCiphers] = useState(0);
  const cipherAnchorRef = useRef<{ base: number; cps: number; at: number }>({
    base: 0,
    cps: 0,
    at: Date.now(),
  });

  // Rolling & stage presentation state
  const [stageElement, setStageElement] = useState<ElementDef | null>(null);
  const [lastBurst, setLastBurst] = useState<RollOutcome[]>([]);
  const [recentHistory, setRecentHistory] = useState<RollOutcome[]>([]);
  const [lastIsNew, setLastIsNew] = useState(false);
  const [lastAutoSoldFor, setLastAutoSoldFor] = useState(0);
  const [isRolling, setIsRolling] = useState(false);
  const [spinWinner, setSpinWinner] = useState<ElementDef | null>(null);
  const [spinDecoy, setSpinDecoy] = useState<ElementDef | null>(null);
  const [spinId, setSpinId] = useState(0);
  const pendingRevealRef = useRef<{
    rolls: RollOutcome[];
    best: RollOutcome;
    totalAutoSoldCiphers: number;
    nextUser?: UserState;
    nextGuest?: LocalGuestState;
    isTest?: boolean;
    decoy?: ElementDef | null;
  } | null>(null);

  // Interactive ??? glitched fake-out & screen-crack reveal state
  const [pendingFakeout, setPendingFakeout] = useState<{
    real: ElementDef;
    decoy: ElementDef;
    rolls: RollOutcome[];
    isNew: boolean;
    totalAutoSoldCiphers: number;
    isTest: boolean;
  } | null>(null);
  const [crackState, setCrackState] = useState<{
    x: number;
    y: number;
    real: ElementDef;
    rolls: RollOutcome[];
    isNew: boolean;
    totalAutoSoldCiphers: number;
    isTest: boolean;
  } | null>(null);
  const [burstKey, setBurstKey] = useState(0);
  const [muted, setMuted] = useState(false);
  const [cutsceneEl, setCutsceneEl] = useState<ElementDef | null>(null);
  const [cutsceneIsTest, setCutsceneIsTest] = useState(false);
  const [cameraPunch, setCameraPunch] = useState<'none' | 'light' | 'heavy'>('none');
  const [impactFlash, setImpactFlash] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [floatingGains, setFloatingGains] = useState<FloatingGain[]>([]);
  const gainIdRef = useRef(0);

  // Hourly & Dev-triggered Rainbow Frenzy state
  const [frenzyForcedUntilMs, setFrenzyForcedUntilMs] = useState(0);
  const [frenzyInfo, setFrenzyInfo] = useState<FrenzyState>(() => getFrenzyInfo());

  // Inspect modal
  const [inspectEl, setInspectEl] = useState<ElementDef | null>(null);

  // Inventory filters & bulk-sell
  const [invSearch, setInvSearch] = useState('');
  const [invRarity, setInvRarity] = useState<RarityName | 'All'>('All');
  const [invSort, setInvSort] = useState<'odds' | 'cps' | 'count' | 'id'>('odds');
  const [invFavOnly, setInvFavOnly] = useState(false);
  const [bulkSellBelow, setBulkSellBelow] = useState<number>(3);

  // Codex filters & pagination
  const [codexSearch, setCodexSearch] = useState('');
  const [codexRarity, setCodexRarity] = useState<RarityName | 'All'>('All');
  const [codexPage, setCodexPage] = useState(0);

  // Leaderboard state
  const [lbSort, setLbSort] = useState<'ciphers' | 'rarest'>('ciphers');
  const [lbPlayers, setLbPlayers] = useState<LeaderboardPlayer[]>([]);
  const [lbLoading, setLbLoading] = useState(false);
  const [lbError, setLbError] = useState<string | null>(null);

  // Dev console state
  const [devRarity, setDevRarity] = useState<RarityName>('???');
  const [devLuckInput, setDevLuckInput] = useState('1000');
  const [devCipherInput, setDevCipherInput] = useState('1000000000');
  const [devUsers, setDevUsers] = useState<DevUserRow[]>([]);
  const [devBanTarget, setDevBanTarget] = useState('');
  const [devBanReason, setDevBanReason] = useState('');

  // Dev Test Lab state (preview without granting items or spending Ciphers)
  const [testRarity, setTestRarity] = useState<RarityName>('???');
  const [testSearch, setTestSearch] = useState('');
  const [testElementId, setTestElementId] = useState<number>(() => getElementsByRarity('???')[0]?.id ?? 1);

  const rollLockRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const spawnFloatingGain = useCallback((text: string, color = '#fde68a') => {
    const id = ++gainIdRef.current;
    const xOffset = Math.round((Math.random() - 0.5) * 120);
    setFloatingGains((prev) => [...prev.slice(-6), { id, text, color, xOffset }]);
    window.setTimeout(() => {
      setFloatingGains((prev) => prev.filter((g) => g.id !== id));
    }, 1150);
  }, []);

  // Poll server frenzy status + 1s local countdown ticker
  useEffect(() => {
    const syncFrenzy = () => {
      api.frenzy()
        .then((res) => {
          if (!res || !res.frenzy || typeof res.frenzy.active !== 'boolean') return;
          if (res.forced && res.frenzy.active) {
            setFrenzyForcedUntilMs(Date.now() + res.frenzy.secondsRemaining * 1000);
          } else {
            setFrenzyForcedUntilMs(0);
          }
          setFrenzyInfo(res.frenzy);
        })
        .catch(() => {});
    };
    syncFrenzy();
    const pollId = window.setInterval(syncFrenzy, 15000);
    return () => window.clearInterval(pollId);
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      setFrenzyInfo(getFrenzyInfo(Date.now(), frenzyForcedUntilMs));
      // Auto-reset guest daily roll counter & booster on UTC date rollover
      const today = getTodayUtcKey();
      setGuest((prev) =>
        prev.rollDay !== today
          ? {
              ...prev,
              rollDay: today,
              rollsToday: 0,
              activeBooster: null,
              soldToday: 0,
              bestRarityToday: -1,
              fusedToday: 0,
              boostersBoughtToday: 0,
              claimedQuestsToday: [],
            }
          : prev
      );
    }, 1000);
    return () => window.clearInterval(id);
  }, [frenzyForcedUntilMs]);

  // Unified derived game metrics (Server user if signed in, local guest otherwise)
  const activeInventory = user ? user.inventory : guest.inventory;
  const activeEquipped = user ? user.equipped : guest.equipped;
  const activeFavorites = user ? user.favorites : guest.favorites;
  const activeUpgrades = user ? user.upgrades : guest.upgrades;
  const activeTotalRolls = user ? user.totalRolls : guest.totalRolls;
  const activeRollsToday = user ? user.rollsToday : guest.rollsToday;
  const activeBoosterId = user ? user.activeBooster : guest.activeBooster;
  const activeBoosterDef = activeBoosterId ? BOOSTER_BY_ID[activeBoosterId] || null : null;
  const activeBoosterMult = getBoosterMultiplier(activeBoosterId);
  const activeAutoSellBelow = user ? user.autoSellBelow : guest.autoSellBelow;
  const activeMaxSlots = user ? user.maxSlots : getMaxSlots(guest.upgrades.slots);
  const activeMultiCount = user ? user.multiRollCount : getMultiRollCount(guest.upgrades.multi);
  const guestMastery = useMemo(() => {
    const rarest = guest.rarestElementId ? ELEMENT_BY_ID.get(guest.rarestElementId) : null;
    const anom = getElementsByRarity('???').filter((e) => String(e.id) in guest.inventory).length;
    return computeMasteryBonuses({
      totalRolls: guest.totalRolls,
      uniqueCount: Object.keys(guest.inventory).length,
      ciphers: guest.ciphers,
      rarestIndex: rarest ? rarest.rarityIndex : -1,
      anomalyCount: anom,
    });
  }, [guest.totalRolls, guest.inventory, guest.ciphers, guest.rarestElementId]);

  const activeLuck = user
    ? getLuckMultiplier(user.upgrades.luck) *
      (1 + (user.masteryLuckPct || 0) / 100) *
      activeBoosterMult *
      frenzyInfo.multiplier *
      (user.isDev ? Math.max(1, user.devLuckBoost) : 1)
    : getLuckMultiplier(guest.upgrades.luck) *
      (1 + guestMastery.luckPct / 100) *
      activeBoosterMult *
      frenzyInfo.multiplier;

  const discoveredPublicCount = useMemo(
    () => PUBLIC_ELEMENTS.filter((el) => String(el.id) in activeInventory).length,
    [activeInventory]
  );

  const discoveredAnomalies = useMemo(
    () => getElementsByRarity('???').filter((el) => String(el.id) in activeInventory),
    [activeInventory]
  );

  const activeOwnedUniqueCount = useMemo(
    () => Object.values(activeInventory).filter((c) => c > 0).length,
    [activeInventory]
  );

  const nextRollCost = useMemo(() => {
    const singleCost = getSingleRollCost(activeRollsToday);
    if (activeOwnedUniqueCount === 0 && displayCiphers < singleCost && activeMultiCount === 1) {
      return 0;
    }
    return getBurstRollCost(activeRollsToday, activeMultiCount);
  }, [activeRollsToday, activeMultiCount, activeOwnedUniqueCount, displayCiphers]);

  const canAffordRoll = displayCiphers >= nextRollCost;

  const activeCps = useMemo(() => {
    if (user) return user.cps;
    return computeUserCps(guest.equipped, guest.inventory, guest.upgrades.ciphers) * (1 + guestMastery.cpsPct / 100);
  }, [user, guest.equipped, guest.inventory, guest.upgrades.ciphers, guestMastery.cpsPct]);

  const activeRarest = useMemo(() => {
    const id = user ? user.rarestElementId : guest.rarestElementId;
    return id ? ELEMENT_BY_ID.get(id) || null : null;
  }, [user, guest.rarestElementId]);

  const activeSoldToday = user ? user.soldToday || 0 : guest.soldToday;
  const activeBestRarityToday = user ? user.bestRarityToday ?? -1 : guest.bestRarityToday;
  const activeFusedToday = user ? user.fusedToday || 0 : guest.fusedToday;
  const activeBoostersBoughtToday = user ? user.boostersBoughtToday || 0 : guest.boostersBoughtToday;
  const activeClaimedQuests = user ? user.claimedQuestsToday || [] : guest.claimedQuestsToday;
  const blessingClaimedToday = user
    ? Boolean(user.blessingClaimedToday)
    : guest.blessingDay === getTodayUtcKey();
  const blessingAmount = user ? user.blessingAmount || computeBlessingAmount(activeCps) : computeBlessingAmount(activeCps);
  const masteryLuckPct = user ? user.masteryLuckPct || 0 : guestMastery.luckPct;
  const masteryCpsPct = user ? user.masteryCpsPct || 0 : guestMastery.cpsPct;

  const nextPityRoll = activeTotalRolls + 1;
  const upcomingPity = getPityMultiplier(nextPityRoll);
  const rollsIntoTen = activeTotalRolls % 10;
  const rollsIntoFifty = activeTotalRolls % 50;

  const spareCountByRarity = useMemo(() => {
    const counts = new Array(8).fill(0);
    const favSet = new Set(activeFavorites);
    const eqSet = new Set(activeEquipped);
    for (const [k, c] of Object.entries(activeInventory)) {
      if (c <= 0) continue;
      const id = Number(k);
      const el = ELEMENT_BY_ID.get(id);
      if (!el || el.rarityIndex < 0 || el.rarityIndex > 7) continue;
      const protect = favSet.has(id) || eqSet.has(id) ? 1 : 0;
      counts[el.rarityIndex] += Math.max(0, c - protect);
    }
    return counts;
  }, [activeInventory, activeFavorites, activeEquipped]);

  // Announce offline AFK Ciphers earned on return
  useEffect(() => {
    const init = initialGuestRef.current;
    if (init && init.offlineEarned >= 1 && init.offlineSec >= 5) {
      showToast(
        `Welcome back! Earned +${formatCompact(init.offlineEarned)} Ciphers while AFK (${formatAfkSpan(init.offlineSec)}).`
      );
      init.offlineEarned = 0;
    }
  }, [showToast]);

  // Gently ramp local AFK meditation bonus up to 1.50x while in AFK Mode (reaches max after 5 min)
  useEffect(() => {
    if (!afkMode || user) {
      setAfkMultiplier(1);
      return;
    }
    const updateMult = () => {
      const mins = Math.max(0, (Date.now() - afkStartedAt) / 60000);
      setAfkMultiplier(Math.min(1.5, 1 + mins * 0.1));
    };
    updateMult();
    const id = window.setInterval(updateMult, 2000);
    return () => window.clearInterval(id);
  }, [afkMode, afkStartedAt, user]);

  // Sync smooth Cipher counter anchor whenever server user or guest snapshot changes
  const effectiveLiveCps = user ? activeCps : activeCps * (afkMode ? afkMultiplier : 1);
  useEffect(() => {
    const base = user ? user.ciphers : guest.ciphers;
    cipherAnchorRef.current = { base, cps: effectiveLiveCps, at: Date.now() };
    setDisplayCiphers(base);
  }, [user, guest.ciphers, effectiveLiveCps]);

  // 20fps smooth live Cipher visual accrual using wall-clock Date.now()
  useEffect(() => {
    const id = window.setInterval(() => {
      const a = cipherAnchorRef.current;
      const elapsed = Math.max(0, (Date.now() - a.at) / 1000);
      const val = a.base + a.cps * elapsed;
      setDisplayCiphers(val);
    }, 50);
    return () => window.clearInterval(id);
  }, []);

  // Wall-clock AFK & live guest Cipher accrual + localStorage save (works even when tab is throttled/minimized)
  useEffect(() => {
    if (user) return;
    lastGuestTickRef.current = Date.now();

    const commitElapsed = (announceIfLong: boolean) => {
      const now = Date.now();
      const elapsedSec = Math.min(MAX_OFFLINE_AFK_SEC, Math.max(0, (now - lastGuestTickRef.current) / 1000));
      if (elapsedSec < 0.25) return;
      lastGuestTickRef.current = now;

      let gainedForToast = 0;
      setGuest((prev) => {
        const rarestEl = prev.rarestElementId ? ELEMENT_BY_ID.get(prev.rarestElementId) : null;
        let anomalyCount = 0;
        for (const k of Object.keys(prev.inventory)) {
          const el = ELEMENT_BY_ID.get(Number(k));
          if (el && el.rarity === '???') anomalyCount++;
        }
        const mastery = computeMasteryBonuses({
          totalRolls: prev.totalRolls,
          uniqueCount: Object.keys(prev.inventory).length,
          ciphers: prev.ciphers,
          rarestIndex: rarestEl ? rarestEl.rarityIndex : -1,
          anomalyCount,
        });
        const mult = afkMode ? Math.min(1.5, 1 + Math.max(0, (now - afkStartedAt) / 60000) * 0.1) : 1;
        const cps =
          computeUserCps(prev.equipped, prev.inventory, prev.upgrades.ciphers) *
          (1 + mastery.cpsPct / 100) *
          mult;
        const gained = cps * elapsedSec;
        gainedForToast = gained;
        if (gained <= 0) return prev;
        const next = { ...prev, ciphers: prev.ciphers + gained };
        try {
          window.localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify({ ...next, lastActiveAt: now }));
        } catch {}
        return next;
      });

      if (announceIfLong && elapsedSec >= 15 && gainedForToast >= 1) {
        showToast(
          `AFK earned +${formatCompact(gainedForToast)} Ciphers while away (${formatAfkSpan(elapsedSec)}).`
        );
      }
    };

    const id = window.setInterval(() => commitElapsed(false), 1000);
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        commitElapsed(true);
      } else {
        try {
          window.localStorage.setItem(
            GUEST_STORAGE_KEY,
            JSON.stringify({ ...guestSnapshotRef.current, lastActiveAt: Date.now() })
          );
        } catch {}
      }
    };
    const onUnload = () => {
      try {
        window.localStorage.setItem(
          GUEST_STORAGE_KEY,
          JSON.stringify({ ...guestSnapshotRef.current, lastActiveAt: Date.now() })
        );
      } catch {}
    };

    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', onUnload);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', onUnload);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [user, afkMode, afkStartedAt, showToast]);

  // Persist guest progress whenever inventory/upgrades/equipped change
  useEffect(() => {
    if (user) return;
    try {
      window.localStorage.setItem(
        GUEST_STORAGE_KEY,
        JSON.stringify({ ...guest, lastActiveAt: Date.now() })
      );
    } catch {}
  }, [user, guest.totalRolls, guest.equipped, guest.favorites, guest.upgrades, guest.blessingDay, guest.claimedQuestsToday, guest.activeBooster, guest.autoSellBelow]);

  // Periodic server sync when signed in (every 12s) + sync on tab return for AFK accrual
  useEffect(() => {
    if (!user) return;
    const syncMe = () => {
      api.me()
        .then((res) => {
          if (res?.user) setUser(res.user);
        })
        .catch(() => {});
    };
    const id = window.setInterval(syncMe, 12000);
    const onVis = () => {
      if (document.visibilityState === 'visible') syncMe();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [user !== null]);

  // Fetch leaderboard whenever tab opens or sort toggles
  const fetchLeaderboard = useCallback(async (sort: 'ciphers' | 'rarest') => {
    setLbLoading(true);
    setLbError(null);
    try {
      const res = await api.leaderboard(sort);
      if (Array.isArray(res?.players)) {
        setLbPlayers(res.players);
      } else {
        setLbPlayers([]);
      }
    } catch (err) {
      setLbError(err instanceof Error ? err.message : 'Unable to load leaderboard.');
    } finally {
      setLbLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'leaderboard') {
      fetchLeaderboard(lbSort);
    }
  }, [tab, lbSort, fetchLeaderboard]);

  const fetchDevUsers = useCallback(async () => {
    if (!user?.isDev) return;
    try {
      const res = await api.devUsers();
      setDevUsers(res.users);
    } catch {
      // Ignore
    }
  }, [user?.isDev]);

  useEffect(() => {
    if (tab === 'dev' && user?.isDev) {
      fetchDevUsers();
    }
  }, [tab, user?.isDev, fetchDevUsers]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    audio.setMuted(next);
  };

  const triggerEditImpact = useCallback((el: ElementDef) => {
    const isHeavy = el.rarity === '???' || el.rarityIndex >= 7;
    const isLight = el.rarityIndex >= 4;
    if (isHeavy) {
      setCameraPunch('heavy');
      setImpactFlash(true);
      audio.playImpactDrop(el.rarityIndex >= 9 || el.rarity === '???');
      window.setTimeout(() => setImpactFlash(false), 120);
      window.setTimeout(() => setCameraPunch('none'), 560);
    } else if (isLight) {
      setCameraPunch('light');
      audio.playImpactDrop(false);
      window.setTimeout(() => setCameraPunch('none'), 380);
    }
    if (el.rarity === 'Prismatic') {
      audio.playPrismaticChime();
    }
  }, []);

  const finalizeReveal = useCallback(
    (rolls: RollOutcome[], best: RollOutcome, totalAutoSoldCiphers = 0, isTest = false) => {
      setStageElement(best.element);
      setLastIsNew(best.isNew);
      setLastAutoSoldFor(totalAutoSoldCiphers);
      setLastBurst(rolls);
      if (!isTest) {
        setRecentHistory((prev) => [...rolls.slice().reverse(), ...prev].slice(0, 18));
      }
      setBurstKey((k) => k + 1);
      triggerEditImpact(best.element);

      if (best.element.rarity !== '???') {
        audio.playReveal(best.element.rarityIndex);
      }

      if (totalAutoSoldCiphers > 0 && !isTest) {
        audio.playSell();
        spawnFloatingGain(`+${formatCompact(totalAutoSoldCiphers)} Ciphers`, '#fde68a');
      }

      if (best.element.rarity === '???' || RARITY_MAP[best.element.rarity].cutscene) {
        setCutsceneIsTest(isTest);
        setCutsceneEl(best.element);
      }
    },
    [spawnFloatingGain, triggerEditImpact]
  );

  const triggerCrackFromFakeout = useCallback(
    (x?: number, y?: number) => {
      if (!pendingFakeout) return;
      const cx = typeof x === 'number' ? x : window.innerWidth * 0.5;
      const cy = typeof y === 'number' ? y : window.innerHeight * 0.42;
      audio.playScreenCrack();
      setCrackState({
        x: cx,
        y: cy,
        real: pendingFakeout.real,
        rolls: pendingFakeout.rolls,
        isNew: pendingFakeout.isNew,
        totalAutoSoldCiphers: pendingFakeout.totalAutoSoldCiphers,
        isTest: pendingFakeout.isTest,
      });
      setPendingFakeout(null);
      setSpinDecoy(null);
    },
    [pendingFakeout]
  );

  // Any click or key press while a glitched ??? fake-out is on screen shatters the viewport!
  useEffect(() => {
    if (!pendingFakeout) return;
    let armed = false;
    const armTimer = window.setTimeout(() => {
      armed = true;
    }, 180);

    const onPointer = (e: PointerEvent) => {
      if (!armed) return;
      e.preventDefault();
      e.stopPropagation();
      triggerCrackFromFakeout(e.clientX, e.clientY);
    };
    const onKey = (e: KeyboardEvent) => {
      if (!armed) return;
      e.preventDefault();
      e.stopPropagation();
      triggerCrackFromFakeout(window.innerWidth * 0.5, window.innerHeight * 0.4);
    };

    window.addEventListener('pointerdown', onPointer, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.clearTimeout(armTimer);
      window.removeEventListener('pointerdown', onPointer, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [pendingFakeout, triggerCrackFromFakeout]);

  const handleCrackFinished = useCallback(() => {
    setCrackState((cur) => {
      if (!cur) return null;
      finalizeReveal(
        cur.rolls,
        { element: cur.real, isNew: cur.isNew },
        cur.totalAutoSoldCiphers,
        cur.isTest
      );
      if (!cur.isTest) {
        setChatRefresh((n) => n + 1);
      }
      return null;
    });
  }, [finalizeReveal]);

  const handleSpinComplete = useCallback(() => {
    const pending = pendingRevealRef.current;
    pendingRevealRef.current = null;
    if (pending) {
      if (!pending.isTest) {
        if (pending.nextUser) setUser(pending.nextUser);
        if (pending.nextGuest) setGuest(pending.nextGuest);
      }
      // If the rolled element is a ???, land on the disguised glitched Starter/Common first!
      if (pending.best.element.rarity === '???' && pending.decoy) {
        setStageElement(pending.decoy);
        setLastIsNew(false);
        setLastAutoSoldFor(0);
        setBurstKey((k) => k + 1);
        audio.playReveal(pending.decoy.rarityIndex);
        setPendingFakeout({
          real: pending.best.element,
          decoy: pending.decoy,
          rolls: pending.rolls,
          isNew: pending.best.isNew,
          totalAutoSoldCiphers: pending.totalAutoSoldCiphers,
          isTest: Boolean(pending.isTest),
        });
      } else {
        finalizeReveal(pending.rolls, pending.best, pending.totalAutoSoldCiphers, Boolean(pending.isTest));
        if (!pending.isTest && pending.best.element.rarityIndex >= 9) {
          setChatRefresh((n) => n + 1);
        }
      }
    }
    setIsRolling(false);
    rollLockRef.current = false;
  }, [finalizeReveal]);

  const performRoll = useCallback(async () => {
    if (rollLockRef.current || cutsceneEl || pendingFakeout || crackState) return;
    if (!canAffordRoll) {
      showToast(`Need ${formatCompact(nextRollCost)} Ciphers to roll.`);
      return;
    }
    rollLockRef.current = true;
    setIsRolling(true);

    try {
      if (user) {
        const res = await api.roll();
        const decoy = res.best.element.rarity === '???' ? pickAnomalyDecoy() : null;
        pendingRevealRef.current = {
          rolls: res.rolls,
          best: res.best,
          totalAutoSoldCiphers: res.totalAutoSoldCiphers || 0,
          nextUser: res.user,
          decoy,
        };
        setSpinDecoy(decoy);
        setSpinWinner(res.best.element);
        setSpinId((id) => id + 1);
      } else {
        const today = getTodayUtcKey();
        const curRollsToday = guest.rollDay === today ? guest.rollsToday : 0;
        const count = activeMultiCount;
        const hasOwned = Object.values(guest.inventory).some((c) => c > 0);
        const singleCost = getSingleRollCost(curRollsToday);
        const isEmergencyFree = !hasOwned && displayCiphers < singleCost && count === 1;
        const rollCost = isEmergencyFree ? 0 : getBurstRollCost(curRollsToday, count);

        if (displayCiphers < rollCost) {
          setIsRolling(false);
          rollLockRef.current = false;
          showToast(`Need ${formatCompact(rollCost)} Ciphers to roll.`);
          return;
        }

        const nextInv = { ...guest.inventory };
        const nextEq = [...guest.equipped];
        let nextRarestId = guest.rarestElementId;
        const maxSlots = getMaxSlots(guest.upgrades.slots);
        const rolls: RollOutcome[] = [];
        let totalAutoSoldCiphers = 0;

        let soldCountThisBurst = 0;
        let bestRarityThisBurst = guest.rollDay === today ? guest.bestRarityToday : -1;

        for (let i = 0; i < count; i++) {
          const pity = getPityMultiplier(guest.totalRolls + i + 1);
          const el = rollElement(activeLuck * pity.mult);
          const key = String(el.id);
          const isNew = !(key in nextInv);
          const prev = nextInv[key] || 0;

          if (el.rarityIndex > bestRarityThisBurst) {
            bestRarityThisBurst = el.rarityIndex;
          }

          const curRarest = nextRarestId ? ELEMENT_BY_ID.get(nextRarestId) : null;
          if (!curRarest || el.odds > curRarest.odds) {
            nextRarestId = el.id;
          }

          const shouldAutoSell =
            guest.autoSellBelow !== null &&
            el.rarityIndex < guest.autoSellBelow &&
            el.rarity !== '???' &&
            !guest.favorites.includes(el.id);

          if (shouldAutoSell) {
            const soldFor = getSellValue(el);
            nextInv[key] = prev;
            totalAutoSoldCiphers += soldFor;
            soldCountThisBurst += 1;
            rolls.push({ element: el, isNew, autoSold: true, soldFor });
          } else {
            nextInv[key] = prev + 1;
            if (nextEq.length < maxSlots && !nextEq.includes(el.id)) {
              nextEq.push(el.id);
            }
            rolls.push({ element: el, isNew, autoSold: false, soldFor: 0 });
          }
        }

        const best = rolls.reduce((a, b) => (b.element.odds > a.element.odds ? b : a), rolls[0]);
        const decoy = best.element.rarity === '???' ? pickAnomalyDecoy() : null;
        pendingRevealRef.current = {
          rolls,
          best,
          totalAutoSoldCiphers,
          decoy,
          nextGuest: {
            ...guest,
            rollDay: today,
            rollsToday: curRollsToday + count,
            activeBooster: guest.rollDay === today ? guest.activeBooster : null,
            soldToday: (guest.rollDay === today ? guest.soldToday : 0) + soldCountThisBurst,
            bestRarityToday: bestRarityThisBurst,
            fusedToday: guest.rollDay === today ? guest.fusedToday : 0,
            boostersBoughtToday: guest.rollDay === today ? guest.boostersBoughtToday : 0,
            claimedQuestsToday: guest.rollDay === today ? guest.claimedQuestsToday : [],
            ciphers: Math.max(0, displayCiphers - rollCost) + totalAutoSoldCiphers,
            totalRolls: guest.totalRolls + count,
            rarestElementId: nextRarestId,
            inventory: nextInv,
            equipped: nextEq,
          },
        };
        setSpinDecoy(decoy);
        setSpinWinner(best.element);
        setSpinId((id) => id + 1);
      }
    } catch (err) {
      pendingRevealRef.current = null;
      setIsRolling(false);
      rollLockRef.current = false;
      const msg = err instanceof Error ? err.message : 'Roll failed.';
      if (msg.includes('banned')) {
        setUser(null);
      }
      if (!msg.includes('recharging')) {
        showToast(msg);
      }
    }
  }, [
    user,
    guest,
    activeMultiCount,
    activeLuck,
    cutsceneEl,
    pendingFakeout,
    crackState,
    displayCiphers,
    canAffordRoll,
    nextRollCost,
    showToast,
  ]);

  // Spacebar shortcut to roll when on Roll tab and no modal/input focused
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || tab !== 'roll' || authOpen || inspectEl) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') return;
      e.preventDefault();
      if (cutsceneEl) {
        setCutsceneEl(null);
      } else {
        performRoll();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tab, authOpen, inspectEl, cutsceneEl, performRoll]);

  const handleEquip = async (elementId: number) => {
    audio.playEquip();
    if (user) {
      try {
        const res = await api.equip(elementId);
        setUser(res.user);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not equip element.');
      }
      return;
    }
    setGuest((prev) => {
      const maxSlots = getMaxSlots(prev.upgrades.slots);
      let nextEq = [...prev.equipped];
      if (nextEq.includes(elementId)) {
        nextEq = nextEq.filter((id) => id !== elementId);
      } else {
        if (nextEq.length >= maxSlots) {
          let minIdx = 0;
          let minCps = Infinity;
          nextEq.forEach((id, idx) => {
            const el = ELEMENT_BY_ID.get(id);
            if (el && el.cps < minCps) {
              minCps = el.cps;
              minIdx = idx;
            }
          });
          nextEq.splice(minIdx, 1);
        }
        nextEq.push(elementId);
      }
      return { ...prev, ciphers: displayCiphers, equipped: nextEq };
    });
  };

  const handleAutoEquip = async () => {
    audio.playEquip();
    if (user) {
      try {
        const res = await api.autoEquip();
        setUser(res.user);
        showToast('Equipped highest Cipher elements.');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Auto-equip failed.');
      }
      return;
    }
    setGuest((prev) => {
      const maxSlots = getMaxSlots(prev.upgrades.slots);
      const owned = Object.keys(prev.inventory)
        .filter((k) => prev.inventory[k] > 0)
        .map((k) => ELEMENT_BY_ID.get(Number(k)))
        .filter((e): e is ElementDef => Boolean(e))
        .sort((a, b) => b.cps - a.cps);
      return { ...prev, ciphers: displayCiphers, equipped: owned.slice(0, maxSlots).map((e) => e.id) };
    });
    showToast('Equipped highest Cipher elements.');
  };

  const handleFavorite = async (elementId: number) => {
    audio.playClick();
    if (user) {
      try {
        const res = await api.favorite(elementId);
        setUser(res.user);
      } catch {
        // Ignore
      }
      return;
    }
    setGuest((prev) => ({
      ...prev,
      favorites: prev.favorites.includes(elementId)
        ? prev.favorites.filter((id) => id !== elementId)
        : [...prev.favorites, elementId],
    }));
  };

  const handleUpgrade = async (key: UpgradeKey) => {
    const def = UPGRADES.find((u) => u.key === key)!;
    const lv = activeUpgrades[key] || 0;
    if (lv >= def.maxLevel) return;
    const cost = getUpgradeCost(key, lv);

    if (user) {
      try {
        const res = await api.upgrade(key);
        setUser(res.user);
        audio.playUpgrade();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Not enough Ciphers.');
      }
      return;
    }

    if (displayCiphers < cost) {
      showToast('Not enough Ciphers.');
      return;
    }
    audio.playUpgrade();
    setGuest((prev) => ({
      ...prev,
      ciphers: Math.max(0, displayCiphers - cost),
      upgrades: { ...prev.upgrades, [key]: lv + 1 },
    }));
  };

  const handleBuyBooster = async (boosterId: string) => {
    const def = BOOSTER_BY_ID[boosterId];
    if (!def) return;
    if (def.multiplier <= activeBoosterMult) {
      showToast('A stronger or equal booster is already active today.');
      return;
    }

    if (user) {
      try {
        const res = await api.buyBooster(boosterId);
        setUser(res.user);
        audio.playBooster();
        spawnFloatingGain(`${def.name} · ${def.multiplier}× Luck`, '#bae6fd');
        showToast(`Activated ${def.name} (${def.multiplier}× luck for today’s run).`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not activate booster.');
      }
      return;
    }

    if (displayCiphers < def.cost) {
      showToast('Not enough Ciphers.');
      return;
    }
    audio.playBooster();
    spawnFloatingGain(`${def.name} · ${def.multiplier}× Luck`, '#bae6fd');
    setGuest((prev) => ({
      ...prev,
      rollDay: getTodayUtcKey(),
      ciphers: Math.max(0, displayCiphers - def.cost),
      activeBooster: def.id,
      boostersBoughtToday: (prev.rollDay === getTodayUtcKey() ? prev.boostersBoughtToday : 0) + 1,
    }));
    showToast(`Activated ${def.name} (${def.multiplier}× luck for today’s run).`);
  };

  const handleSell = async (elementId: number, mode: 'one' | 'dupes' | 'all' = 'one') => {
    const el = ELEMENT_BY_ID.get(elementId);
    if (!el) return;

    if (user) {
      try {
        const res = await api.sell(elementId, mode);
        setUser(res.user);
        audio.playSell();
        spawnFloatingGain(`+${formatCompact(res.gainedCiphers)} Ciphers`, '#fde68a');
        showToast(`Sold ${res.soldCount}× ${el.name} for +${formatCompact(res.gainedCiphers)} Ciphers.`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not sell element.');
      }
      return;
    }

    const key = String(elementId);
    const count = guest.inventory[key] || 0;
    if (count <= 0) return;
    const isFav = guest.favorites.includes(elementId);
    let sellCount = 0;
    if (mode === 'one') {
      if (isFav && count <= 1) {
        showToast('Unfavorite this element before selling your last copy.');
        return;
      }
      sellCount = 1;
    } else if (mode === 'dupes') {
      sellCount = Math.max(0, count - 1);
      if (sellCount <= 0) return;
    } else {
      if (isFav) {
        showToast('Unfavorite this element before selling all copies.');
        return;
      }
      sellCount = count;
    }

    const gained = sellCount * getSellValue(el);
    const remaining = count - sellCount;
    audio.playSell();
    spawnFloatingGain(`+${formatCompact(gained)} Ciphers`, '#fde68a');
    setGuest((prev) => ({
      ...prev,
      ciphers: displayCiphers + gained,
      soldToday: (prev.rollDay === getTodayUtcKey() ? prev.soldToday : 0) + sellCount,
      inventory: { ...prev.inventory, [key]: remaining },
      equipped: remaining <= 0 ? prev.equipped.filter((id) => id !== elementId) : prev.equipped,
    }));
    showToast(`Sold ${sellCount}× ${el.name} for +${formatCompact(gained)} Ciphers.`);
  };

  const handleBulkSell = async () => {
    if (user) {
      try {
        const res = await api.sellBulk(bulkSellBelow);
        setUser(res.user);
        if (res.soldCount === 0) {
          showToast('No unequipped, unfavorited elements below that tier.');
        } else {
          audio.playSell();
          spawnFloatingGain(`+${formatCompact(res.gainedCiphers)} Ciphers`, '#fde68a');
          showToast(`Sold ${res.soldCount} elements for +${formatCompact(res.gainedCiphers)} Ciphers.`);
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Bulk sell failed.');
      }
      return;
    }

    const favSet = new Set(guest.favorites);
    const eqSet = new Set(guest.equipped);
    const nextInv = { ...guest.inventory };
    let soldCount = 0;
    let gained = 0;
    for (const [key, count] of Object.entries(nextInv)) {
      if (count <= 0) continue;
      const id = Number(key);
      if (favSet.has(id) || eqSet.has(id)) continue;
      const el = ELEMENT_BY_ID.get(id);
      if (!el || el.rarity === '???' || el.rarityIndex >= bulkSellBelow) continue;
      soldCount += count;
      gained += count * getSellValue(el);
      nextInv[key] = 0;
    }
    if (soldCount === 0) {
      showToast('No unequipped, unfavorited elements below that tier.');
      return;
    }
    audio.playSell();
    spawnFloatingGain(`+${formatCompact(gained)} Ciphers`, '#fde68a');
    setGuest((prev) => ({
      ...prev,
      ciphers: displayCiphers + gained,
      soldToday: (prev.rollDay === getTodayUtcKey() ? prev.soldToday : 0) + soldCount,
      inventory: nextInv,
    }));
    showToast(`Sold ${soldCount} elements for +${formatCompact(gained)} Ciphers.`);
  };

  const handleSetAutoSell = async (belowRarityIndex: number | null) => {
    audio.playClick();
    if (user) {
      try {
        const res = await api.setAutoSell(belowRarityIndex);
        setUser(res.user);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not update auto-sell.');
      }
      return;
    }
    setGuest((prev) => ({ ...prev, autoSellBelow: belowRarityIndex }));
  };

  const handleFuse = async (rarityIndex: number) => {
    if (user) {
      try {
        const res = await api.fuse(rarityIndex);
        setUser(res.user);
        audio.playFuse();
        setStageElement(res.forged);
        setLastIsNew(res.isNew);
        setBurstKey((k) => k + 1);
        spawnFloatingGain(`Forged ${res.forged.name}!`, res.forged.primary);
        showToast(`Forged ${res.forged.name} (${res.forged.rarity}${res.isNew ? ' · NEW' : ''})!`);
        if (res.forged.rarityIndex >= 8) setChatRefresh((n) => n + 1);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Fusion failed.');
      }
      return;
    }

    const favSet = new Set(guest.favorites);
    const eqSet = new Set(guest.equipped);
    const nextInv = { ...guest.inventory };
    const candidates: Array<{ key: string; avail: number }> = [];
    let totalAvail = 0;
    for (const [k, c] of Object.entries(nextInv)) {
      if (c <= 0) continue;
      const id = Number(k);
      const el = ELEMENT_BY_ID.get(id);
      if (!el || el.rarityIndex !== rarityIndex) continue;
      const protect = favSet.has(id) || eqSet.has(id) ? 1 : 0;
      const avail = Math.max(0, c - protect);
      if (avail > 0) {
        candidates.push({ key: k, avail });
        totalAvail += avail;
      }
    }
    if (totalAvail < 5) {
      showToast('Need 5 spare copies of that tier.');
      return;
    }
    let rem = 5;
    for (const c of candidates) {
      if (rem <= 0) break;
      const take = Math.min(c.avail, rem);
      nextInv[c.key] = Math.max(0, (nextInv[c.key] || 0) - take);
      rem -= take;
    }
    const nextTier = PUBLIC_RARITIES.find((r) => r.index === rarityIndex + 1);
    if (!nextTier) return;
    const pool = getElementsByRarity(nextTier.name);
    const forged = pool[Math.floor(Math.random() * pool.length)];
    const fKey = String(forged.id);
    const isNew = !(fKey in nextInv);
    nextInv[fKey] = (nextInv[fKey] || 0) + 1;
    const curRarest = guest.rarestElementId ? ELEMENT_BY_ID.get(guest.rarestElementId) : null;
    const nextRarestId = !curRarest || forged.odds > curRarest.odds ? forged.id : guest.rarestElementId;

    audio.playFuse();
    setGuest((prev) => ({
      ...prev,
      ciphers: displayCiphers,
      inventory: nextInv,
      rarestElementId: nextRarestId,
      bestRarityToday: Math.max(prev.rollDay === getTodayUtcKey() ? prev.bestRarityToday : -1, forged.rarityIndex),
      fusedToday: (prev.rollDay === getTodayUtcKey() ? prev.fusedToday : 0) + 1,
      rollDay: getTodayUtcKey(),
    }));
    setStageElement(forged);
    setLastIsNew(isNew);
    setBurstKey((k) => k + 1);
    spawnFloatingGain(`Forged ${forged.name}!`, forged.primary);
    showToast(`Forged ${forged.name} (${forged.rarity}${isNew ? ' · NEW' : ''})!`);
  };

  const handleClaimBlessing = async () => {
    if (blessingClaimedToday) return;
    if (user) {
      try {
        const res = await api.claimBlessing();
        setUser(res.user);
        audio.playQuestClaim();
        spawnFloatingGain(`+${formatCompact(res.amount)} Ciphers`, '#c7d8ff');
        showToast(`Claimed Daily Blessing: +${formatCompact(res.amount)} Ciphers.`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not claim blessing.');
      }
      return;
    }
    const amt = computeBlessingAmount(activeCps);
    audio.playQuestClaim();
    spawnFloatingGain(`+${formatCompact(amt)} Ciphers`, '#c7d8ff');
    setGuest((prev) => ({
      ...prev,
      ciphers: displayCiphers + amt,
      blessingDay: getTodayUtcKey(),
    }));
    showToast(`Claimed Daily Blessing: +${formatCompact(amt)} Ciphers.`);
  };

  const handleClaimQuest = async (questId: string) => {
    const q = DAILY_QUESTS.find((item) => item.id === questId);
    if (!q || activeClaimedQuests.includes(questId)) return;
    if (user) {
      try {
        const res = await api.claimQuest(questId);
        setUser(res.user);
        audio.playQuestClaim();
        spawnFloatingGain(`+${formatCompact(res.reward)} Ciphers`, '#a5f3fc');
        showToast(`Quest complete: +${formatCompact(res.reward)} Ciphers.`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not claim quest.');
      }
      return;
    }
    const reward = computeQuestReward(q, activeCps);
    audio.playQuestClaim();
    spawnFloatingGain(`+${formatCompact(reward)} Ciphers`, '#a5f3fc');
    setGuest((prev) => ({
      ...prev,
      ciphers: displayCiphers + reward,
      claimedQuestsToday: [...prev.claimedQuestsToday, questId],
    }));
    showToast(`Quest complete: +${formatCompact(reward)} Ciphers.`);
  };

  const handleDevGrantCiphers = async () => {
    const amt = Number(devCipherInput);
    if (!Number.isFinite(amt) || amt <= 0) return;
    try {
      const res = await api.devGrant({ addCiphers: amt });
      setUser(res.user);
      audio.playUpgrade();
      showToast(`Granted +${formatCompact(amt)} Ciphers.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Dev action failed.');
    }
  };

  const handleDevRemoveCiphers = async () => {
    const amt = Number(devCipherInput);
    if (!Number.isFinite(amt) || amt <= 0) return;
    try {
      const res = await api.devGrant({ removeCiphers: amt });
      setUser(res.user);
      audio.playClick();
      showToast(`Removed -${formatCompact(amt)} Ciphers.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Dev action failed.');
    }
  };

  const handleDevResetCiphers = async () => {
    try {
      const res = await api.devGrant({ resetCiphers: true });
      setUser(res.user);
      audio.playClick();
      showToast('Total Ciphers reset to 0.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Dev action failed.');
    }
  };

  const handleDevLuck = async () => {
    const boost = Number(devLuckInput);
    if (!Number.isFinite(boost) || boost < 1) return;
    try {
      const res = await api.devGrant({ luckBoost: boost });
      setUser(res.user);
      audio.playClick();
      showToast(`Developer luck set to ${formatCompact(boost)}x.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Dev action failed.');
    }
  };

  const handleDevSpawn = async (rarity: RarityName) => {
    try {
      const res = await api.devSpawn({ rarity });
      setUser(res.user);
      setTab('roll');
      finalizeReveal([{ element: res.element, isNew: res.isNew }], {
        element: res.element,
        isNew: res.isNew,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Spawn failed.');
    }
  };

  const handleDevResetDailyRolls = async () => {
    try {
      const res = await api.devGrant({ resetDailyRolls: true });
      setUser(res.user);
      audio.playClick();
      showToast('Daily roll counter reset to 0.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Dev action failed.');
    }
  };

  const handleDevBan = async (targetUsername: string, banned: boolean, reason = '') => {
    const clean = targetUsername.trim();
    if (!clean) return;
    try {
      await api.devBan(clean, banned, reason);
      audio.playClick();
      showToast(banned ? `Banned account "${clean}".` : `Unbanned account "${clean}".`);
      setDevBanTarget('');
      setDevBanReason('');
      fetchDevUsers();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Ban action failed.');
    }
  };

  const handleDevFrenzy = async (durationMinutes: number) => {
    try {
      const res = await api.devFrenzy(durationMinutes);
      setUser(res.user);
      setFrenzyInfo(res.frenzy);
      setFrenzyForcedUntilMs(res.forced && res.frenzy.active ? Date.now() + res.frenzy.secondsRemaining * 1000 : 0);
      if (durationMinutes > 0) {
        audio.playBooster();
        showToast('Rainbow Frenzy activated (3× global luck).');
      } else {
        audio.playClick();
        showToast('Forced Frenzy stopped.');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not toggle Frenzy.');
    }
  };

  // Dev Test Lab searchable elements & preview triggers (zero inventory/cipher mutation)
  const testCandidateElements = useMemo(() => {
    const q = testSearch.trim().toLowerCase();
    if (q) {
      return ELEMENTS.filter(
        (el) =>
          el.name.toLowerCase().includes(q) ||
          el.rarity.toLowerCase().includes(q) ||
          String(el.id) === q
      ).slice(0, 80);
    }
    return getElementsByRarity(testRarity);
  }, [testRarity, testSearch]);

  const selectedTestElement = useMemo(() => {
    const found = ELEMENT_BY_ID.get(testElementId);
    if (found && (testSearch.trim() || found.rarity === testRarity)) return found;
    return testCandidateElements[0] || ELEMENTS[0];
  }, [testElementId, testRarity, testSearch, testCandidateElements]);

  const handleTestSpin = (el: ElementDef) => {
    if (rollLockRef.current) return;
    const decoy = el.rarity === '???' ? pickAnomalyDecoy() : null;
    setTab('roll');
    rollLockRef.current = true;
    setIsRolling(true);
    pendingRevealRef.current = {
      rolls: [{ element: el, isNew: true }],
      best: { element: el, isNew: true },
      totalAutoSoldCiphers: 0,
      isTest: true,
      decoy,
    };
    setSpinDecoy(decoy);
    setSpinWinner(el);
    setSpinId((id) => id + 1);
    showToast(`Test spinning ${el.rarity === '???' ? 'glitched ??? fake-out' : el.name} · no item granted.`);
  };

  const handleTestAnomalyFakeout = () => {
    const pool = getElementsByRarity('???');
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (!pick) return;
    const decoy = pickAnomalyDecoy();
    setTab('roll');
    setSpinWinner(pick);
    setSpinDecoy(decoy);
    setStageElement(decoy);
    setLastIsNew(false);
    setLastAutoSoldFor(0);
    setBurstKey((k) => k + 1);
    setPendingFakeout({
      real: pick,
      decoy,
      rolls: [{ element: pick, isNew: true }],
      isNew: true,
      totalAutoSoldCiphers: 0,
      isTest: true,
    });
  };

  const handleTestCutscene = (el: ElementDef) => {
    setStageElement(el);
    setLastIsNew(true);
    setLastAutoSoldFor(0);
    setBurstKey((k) => k + 1);
    setCutsceneIsTest(true);
    setCutsceneEl(el);
  };

  const handleTestStageImpact = (el: ElementDef) => {
    setTab('roll');
    setStageElement(el);
    setLastIsNew(true);
    setLastAutoSoldFor(0);
    setLastBurst([{ element: el, isNew: true }]);
    setBurstKey((k) => k + 1);
    triggerEditImpact(el);
    if (el.rarity === '???') {
      audio.playGlitchAnomaly();
    } else {
      audio.playReveal(el.rarityIndex);
    }
    showToast(`Previewing ${el.name} aura on stage.`);
  };

  // Filtered Inventory list
  const inventoryItems = useMemo(() => {
    const q = invSearch.trim().toLowerCase();
    const list: Array<{ element: ElementDef; count: number }> = [];
    for (const [idStr, count] of Object.entries(activeInventory)) {
      if (count <= 0) continue;
      const el = ELEMENT_BY_ID.get(Number(idStr));
      if (!el) continue;
      if (invRarity !== 'All' && el.rarity !== invRarity) continue;
      if (invFavOnly && !activeFavorites.includes(el.id)) continue;
      if (q && !el.name.toLowerCase().includes(q) && !el.rarity.toLowerCase().includes(q)) continue;
      list.push({ element: el, count });
    }
    list.sort((a, b) => {
      if (invSort === 'odds') return b.element.odds - a.element.odds;
      if (invSort === 'cps') return b.element.cps - a.element.cps;
      if (invSort === 'count') return b.count - a.count;
      return a.element.id - b.element.id;
    });
    return list;
  }, [activeInventory, invRarity, invFavOnly, invSearch, invSort, activeFavorites]);

  // Filtered Codex list — '???' is HIDDEN from the Codex unless unlocked!
  const codexFiltered = useMemo(() => {
    const q = codexSearch.trim().toLowerCase();
    if (codexRarity === '???') {
      return discoveredAnomalies.filter(
        (el) => !q || el.name.toLowerCase().includes(q) || String(el.id).includes(q)
      );
    }
    const basePool = codexRarity === 'All' ? [...PUBLIC_ELEMENTS, ...discoveredAnomalies] : PUBLIC_ELEMENTS;
    return basePool.filter((el) => {
      if (codexRarity !== 'All' && el.rarity !== codexRarity) return false;
      if (q && !el.name.toLowerCase().includes(q) && !el.rarity.toLowerCase().includes(q) && !String(el.id).includes(q)) {
        return false;
      }
      return true;
    });
  }, [codexRarity, codexSearch, discoveredAnomalies]);

  const codexTotalPages = Math.max(1, Math.ceil(codexFiltered.length / CODEX_PAGE_SIZE));
  const codexSlice = useMemo(() => {
    const safePage = Math.min(codexPage, codexTotalPages - 1);
    return codexFiltered.slice(safePage * CODEX_PAGE_SIZE, (safePage + 1) * CODEX_PAGE_SIZE);
  }, [codexFiltered, codexPage, codexTotalPages]);

  const displayStageEl = stageElement;

  const navItems: Array<{ id: Tab; label: string }> = [
    { id: 'roll', label: 'Roll' },
    { id: 'inventory', label: 'Inventory' },
    { id: 'codex', label: 'Codex' },
    { id: 'upgrades', label: 'Forge' },
    { id: 'quests', label: 'Quests' },
    { id: 'leaderboard', label: 'Ranks' },
  ];
  if (user?.isDev) {
    navItems.push({ id: 'dev', label: 'Dev' });
  }

  return (
    <div
      className={`min-h-screen flex flex-col relative text-theme-ink ${
        cameraPunch === 'heavy'
          ? 'animate-edit-heavy'
          : cameraPunch === 'light'
          ? 'animate-edit-punch'
          : ''
      }`}
    >
      {/* Edit-style negative impact frame overlay on high-tier reveals */}
      {impactFlash && <div aria-hidden="true" className="impact-frame-overlay" />}

      {/* Live high-DPI Interactive Constellation & Aura Canvas */}
      <AuraStage
        element={displayStageEl}
        rolling={isRolling}
        burstKey={burstKey}
        ambientOnly={tab !== 'roll'}
        frenzy={frenzyInfo.active}
        theme={theme}
      />

      {/* Full-screen rainbow atmospheric tint during Hourly Frenzy */}
      {frenzyInfo.active && (
        <div aria-hidden="true" className="frenzy-screen-tint fixed inset-0 -z-[5] pointer-events-none" />
      )}

      {/* Top rainbow spectrum hairline when Frenzy is active */}
      {frenzyInfo.active && (
        <div aria-hidden="true" className="frenzy-rainbow-bar sticky top-0 z-40 h-[3px] w-full" />
      )}

      {/* Strict 3-Zone Top Bar Contract (Luminous Ethereal Header) */}
      <header
        className="sticky top-0 z-30 flex items-center justify-between gap-6 px-5 sm:px-8 h-16 border-b border-theme-soft backdrop-blur-2xl"
        style={{ background: 'linear-gradient(180deg, rgba(6,9,22,0.72) 0%, rgba(6,9,22,0.52) 100%)' }}
      >
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => setTab('roll')}
          className="font-display text-lg sm:text-xl font-semibold tracking-[0.18em] text-theme-bright whitespace-nowrap shrink-0 cursor-pointer hover:text-white transition-colors"
        >
          BoundlessRNG
        </button>

        {/* Zone 2: Clean single-line text nav links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
          {navItems.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  audio.playClick();
                  setTab(item.id);
                }}
                className={`relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active ? 'text-theme-bright' : 'text-theme-muted hover:text-theme-bright'
                }`}
              >
                {item.label}
                {active && (
                  <motion.span
                    layoutId="nav-underline"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute left-0 right-0 -bottom-[1px] h-[1.5px]"
                    style={{
                      background: 'linear-gradient(90deg, transparent, var(--accent-bright), transparent)',
                    }}
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <button
          type="button"
          onClick={() => {
            audio.playClick();
            setAuthOpen(true);
          }}
          className="ethereal-btn px-4 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
        >
          {user ? user.username : 'Sign In'}
        </button>
      </header>

      {/* Mobile navigation strip */}
      <nav className="md:hidden flex items-center gap-4 px-4 py-2.5 overflow-x-auto border-b border-theme-soft bg-black/45 backdrop-blur-lg text-xs font-medium">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`whitespace-nowrap shrink-0 pb-0.5 cursor-pointer ${
              tab === item.id ? 'text-theme-bright border-b border-theme' : 'text-theme-muted'
            }`}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {/* Spacious frosted-crystal HUD bar separated cleanly from the main sanctuary frame */}
      <div className="w-full max-w-[1520px] mx-auto px-4 sm:px-6 lg:px-8 mt-5 mb-6">
        <div className="glass-subtle rounded-2xl px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2.5 text-xs text-theme-muted">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            {/* Chat sidebar toggle (always shown on mobile, shown on desktop when collapsed) */}
            <button
              type="button"
              onClick={() => {
                audio.playClick();
                if (window.innerWidth >= 1024) {
                  setChatDesktopOpen((v) => !v);
                } else {
                  setChatMobileOpen(true);
                }
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-theme-soft bg-white/[0.04] hover:bg-white/[0.09] text-theme-bright transition cursor-pointer ${
                chatDesktopOpen ? 'lg:hidden' : ''
              }`}
              aria-label="Open Sanctum Chat"
            >
              {chatDesktopOpen ? (
                <MessageSquare className="w-3.5 h-3.5 text-theme-accent" />
              ) : (
                <PanelLeftOpen className="w-3.5 h-3.5 text-theme-accent" />
              )}
              <span>Chat</span>
              {chatUnread > 0 && (
                <span className="min-w-[17px] h-[17px] px-1 rounded-full bg-white text-[#050712] text-[10px] font-mono-num font-bold inline-flex items-center justify-center">
                  {chatUnread}
                </span>
              )}
            </button>

            <span>
              Ciphers{' '}
              <strong className="font-mono-num text-sm font-semibold text-theme-bright ml-0.5">
                {formatCompact(displayCiphers)}
              </strong>
            </span>
            <span aria-hidden="true" className="opacity-30">·</span>
            <span>
              Rate{' '}
              <strong className="font-mono-num text-theme-ink ml-0.5">
                +{formatCompact(activeCps)}/s
              </strong>
            </span>
            <span aria-hidden="true" className="opacity-30">·</span>
            <span>
              Luck{' '}
              <strong className="font-mono-num text-theme-ink ml-0.5">
                {formatCompact(activeLuck)}x
              </strong>
              {activeBoosterDef && (
                <span className="text-theme-accent ml-1">({activeBoosterDef.name})</span>
              )}
            </span>
            <span aria-hidden="true" className="opacity-30">·</span>
            <span>
              Today{' '}
              <strong className="font-mono-num text-theme-ink ml-0.5">
                {activeRollsToday.toLocaleString('en-US')}
              </strong>
            </span>
            <span aria-hidden="true" className="opacity-30">·</span>
            <span>
              Codex{' '}
              <strong className="font-mono-num text-theme-ink ml-0.5">
                {discoveredPublicCount} / {PUBLIC_ELEMENTS.length.toLocaleString('en-US')}
              </strong>
              {discoveredAnomalies.length > 0 && (
                <span className="glitch-text font-mono-num text-cyan-200 ml-1.5">
                  +{discoveredAnomalies.length} ???
                </span>
              )}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3.5">
            {frenzyInfo.active ? (
              <span className="inline-flex items-center gap-1.5 font-mono-num font-semibold text-white whitespace-nowrap">
                <Flame className="w-3.5 h-3.5 text-pink-300" />
                FRENZY 3× · {formatMmSs(frenzyInfo.secondsRemaining)}
              </span>
            ) : (
              <span className="font-mono-num opacity-75 whitespace-nowrap">
                Frenzy in {formatMmSs(frenzyInfo.secondsUntilNext)}
              </span>
            )}

            {!blessingClaimedToday && (
              <button
                type="button"
                onClick={handleClaimBlessing}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-theme-soft bg-white/[0.05] text-theme-bright hover:text-white hover:border-white/40 transition cursor-pointer whitespace-nowrap"
                title={`Claim free daily blessing (+${formatCompact(blessingAmount)} Ciphers)`}
              >
                <Gift className="w-3.5 h-3.5 text-theme-accent" />
                <span>Blessing +{formatCompact(blessingAmount)}</span>
              </button>
            )}

            <EtherealSelect
              ariaLabel="Theme"
              size="xs"
              align="right"
              icon={<Palette className="w-3.5 h-3.5" />}
              value={theme}
              onChange={(next) => {
                if (isValidTheme(next)) {
                  audio.playClick();
                  setTheme(next);
                }
              }}
              options={THEME_LIST.map((t): SelectOption => ({
                value: t.id,
                label: t.label,
                swatch: t.swatch,
              }))}
            />

            <button
              type="button"
              onClick={() => {
                audio.playClick();
                setAfkStartedAt(Date.now());
                setAfkBaseCiphers(displayCiphers);
                setAfkMode(true);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-theme-soft bg-white/[0.04] hover:bg-white/[0.09] text-theme-bright transition cursor-pointer whitespace-nowrap"
              title="Enter serene AFK Cipher Meditation mode"
            >
              <Moon className="w-3.5 h-3.5 text-theme-accent" />
              <span>AFK Mode</span>
            </button>

            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="flex items-center gap-1.5 px-2 py-1 rounded-lg text-theme-muted hover:text-theme-bright hover:bg-white/[0.05] transition cursor-pointer whitespace-nowrap"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span>{muted ? 'Muted' : 'Sound'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Workspace: Persistent Full Sanctum Chat Sidebar + Luminous Ethereal Sanctuary Frame */}
      <div className="flex-1 w-full max-w-[1520px] mx-auto px-4 sm:px-6 lg:px-8 pb-10 flex items-start">
        <ChatWidget
          signedIn={Boolean(user)}
          username={user?.username || null}
          refreshSignal={chatRefresh}
          onOpenAuth={() => setAuthOpen(true)}
          desktopOpen={chatDesktopOpen}
          onToggleDesktop={() => setChatDesktopOpen((v) => !v)}
          mobileOpen={chatMobileOpen}
          onCloseMobile={() => setChatMobileOpen(false)}
          onUnreadChange={setChatUnread}
        />

        <main className="ethereal-frame flex-1 min-w-0 px-4 sm:px-8 pt-2 pb-12 flex flex-col">
        {/* ================= ROLL STAGE ================= */}
        {tab === 'roll' && (
          <section className="flex-1 flex flex-col items-center justify-between pt-4 sm:pt-6">
            {/* Central Celestial Reveal Anchor */}
            <div className="w-full min-h-[280px] sm:min-h-[320px] flex flex-col items-center justify-center text-center select-none">
              <AnimatePresence mode="wait">
                {displayStageEl ? (
                  <motion.div
                    key={`${displayStageEl.id}-${burstKey}`}
                    initial={{ opacity: 0, scale: 0.82, y: 14 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 1.05 }}
                    transition={{ type: 'spring', stiffness: 290, damping: 22 }}
                    className="flex flex-col items-center"
                  >
                    {/* Unique procedural SVG icon floating inside the live Canvas Aura core */}
                    <motion.button
                      type="button"
                      onClick={() => stageElement && setInspectEl(stageElement)}
                      whileHover={{ scale: 1.07 }}
                      whileTap={{ scale: 0.96 }}
                      className="h-36 sm:h-40 flex items-center justify-center cursor-pointer focus-visible:outline-none"
                      title="Inspect element"
                    >
                      <MiniAura element={displayStageEl} size={122} showGlow />
                    </motion.button>

                    {/* Rarity + New Discovery / Auto-Sold line */}
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs sm:text-sm tracking-[0.22em] uppercase">
                      <span
                        style={displayStageEl.rarity === 'Prismatic' ? undefined : { color: displayStageEl.primary }}
                        className={`font-semibold ${
                          displayStageEl.rarity === '???'
                            ? 'glitch-text'
                            : displayStageEl.rarity === 'Prismatic'
                            ? 'rarity-prism-text'
                            : ''
                        }`}
                      >
                        {displayStageEl.rarity === '???' ? '??? · ANOMALY' : displayStageEl.rarity}
                      </span>
                      {lastIsNew && (
                        <>
                          <span aria-hidden="true" className="text-amber-200/35">·</span>
                          <span className="text-amber-300 font-medium">New Inscription</span>
                        </>
                      )}
                      {lastAutoSoldFor > 0 && (
                        <>
                          <span aria-hidden="true" className="text-amber-200/35">·</span>
                          <span className="text-amber-200 font-mono-num tracking-normal normal-case">
                            Auto-sold +{formatCompact(lastAutoSoldFor)} Ciphers
                          </span>
                        </>
                      )}
                    </div>

                    {/* Element Name (glitched out when ??? fake-out is waiting to shatter!) */}
                    <h1
                      className={`mt-1.5 font-display text-3xl sm:text-5xl font-semibold tracking-wide text-balance max-w-2xl ${
                        pendingFakeout || displayStageEl.rarity === '???'
                          ? 'glitch-text'
                          : displayStageEl.rarity === 'Prismatic' || displayStageEl.rarityIndex >= 12
                          ? 'rarity-prism-text'
                          : ''
                      }`}
                      style={
                        pendingFakeout || displayStageEl.rarity === '???'
                          ? {
                              color: '#ffffff',
                              textShadow: '-2px 0 #f472b6, 2px 0 #38bdf8, 0 0 44px rgba(224,242,254,0.85)',
                            }
                          : displayStageEl.rarity === 'Prismatic'
                          ? undefined
                          : displayStageEl.rarityIndex >= 12
                          ? {
                              backgroundImage: `linear-gradient(100deg, #ffffff, ${displayStageEl.primary}, ${displayStageEl.secondary}, #ffffff)`,
                              textShadow: `0 0 42px ${displayStageEl.primary}44`,
                            }
                          : {
                              color: 'var(--accent-bright)',
                              textShadow: `0 0 38px ${displayStageEl.primary}75`,
                            }
                      }
                    >
                      {pendingFakeout ? corruptName(displayStageEl.name, spinId + 11) : displayStageEl.name}
                    </h1>

                    {/* Exact Odds & Cipher output */}
                    <div className="mt-2 flex flex-wrap items-center justify-center gap-2 text-xs sm:text-sm text-theme-muted font-mono-num">
                      <span>{formatExactOdds(displayStageEl.odds)}</span>
                      <span aria-hidden="true" className="opacity-35">·</span>
                      <span>+{formatCompact(displayStageEl.cps)} Ciphers/s</span>
                    </div>

                    {pendingFakeout ? (
                      <p className="mt-3 fakeout-glitch font-mono-num text-xs sm:text-sm tracking-[0.14em] uppercase text-cyan-100">
                        Something feels wrong… click anywhere or press any key
                      </p>
                    ) : (
                      <p className="mt-2 font-prose italic text-base sm:text-lg text-theme-muted max-w-lg text-balance leading-relaxed">
                        “{displayStageEl.lore}”
                      </p>
                    )}
                  </motion.div>
                ) : (
                  <motion.div
                    key="idle"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex flex-col items-center"
                  >
                    <div className="h-36 sm:h-40 flex items-center justify-center">
                      <Sparkles className="w-10 h-10 text-theme-accent stroke-[1.2]" />
                    </div>
                    <h1 className="mt-4 font-display text-3xl sm:text-5xl font-semibold tracking-wide text-theme-bright text-balance">
                      The Endless Firmament
                    </h1>
                    <p className="mt-2.5 font-prose italic text-base sm:text-lg text-theme-muted max-w-md text-balance">
                      Offer Ciphers to unseal luminous elements from the constellations. Each invocation costs 1.10× more until midnight UTC.
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div aria-hidden="true" className="scroll-divider w-full max-w-xl my-2" />

            {/* Suspenseful Near-Miss Spinning Roulette Reel */}
            <div className="mt-2 w-full relative">
              <SpinReel
                winner={spinWinner}
                fakeoutDecoy={spinDecoy}
                fakeoutActive={Boolean(pendingFakeout)}
                spinId={spinId}
                frenzy={frenzyInfo.active}
                onSpinComplete={handleSpinComplete}
                onInspect={(el) => !pendingFakeout && setInspectEl(el)}
              />

              {/* Floating dopamine +Ciphers / Booster popups */}
              <div className="pointer-events-none fixed inset-x-0 bottom-36 z-40 flex items-center justify-center">
                <AnimatePresence>
                  {floatingGains.map((g) => (
                    <motion.div
                      key={g.id}
                      initial={{ opacity: 0, y: 12, scale: 0.85, x: g.xOffset }}
                      animate={{ opacity: 1, y: -48, scale: 1.06, x: g.xOffset }}
                      exit={{ opacity: 0, y: -76, scale: 0.96 }}
                      transition={{ duration: 0.95, ease: [0.16, 1, 0.3, 1] }}
                      className="absolute font-mono-num text-sm font-bold tracking-wide drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)] whitespace-nowrap"
                      style={{ color: g.color }}
                    >
                      {g.text}
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            </div>

            {/* Primary Roll Controls */}
            <div className="mt-3 flex flex-col items-center gap-3.5 w-full max-w-2xl">
              <div className="flex items-center justify-center gap-3 w-full">
                <button
                  type="button"
                  disabled={isRolling || !canAffordRoll}
                  onClick={performRoll}
                  className={`ethereal-btn min-w-[240px] sm:min-w-[300px] h-13 px-8 rounded-xl font-display text-base sm:text-lg font-semibold tracking-[0.14em] text-white cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap flex items-center justify-center gap-3 ${
                    frenzyInfo.active ? 'frenzy-glow' : ''
                  }`}
                >
                  {isRolling ? (
                    'Spinning...'
                  ) : (
                    <>
                      <span>{activeMultiCount > 1 ? `Roll ×${activeMultiCount}` : 'Roll'}</span>
                      <span className="font-mono-num text-xs font-medium tracking-normal text-amber-200/95">
                        {nextRollCost === 0 ? 'Free' : `${formatCompact(nextRollCost)} Ciphers`}
                      </span>
                    </>
                  )}
                </button>
              </div>

              {/* Sleek Pity / Lucky Pulse hairline progress bar */}
              <div className="w-full max-w-md flex flex-col gap-1">
                <div className="flex items-center justify-between text-[11px] font-mono-num text-theme-muted">
                  <span>
                    {upcomingPity.label ? (
                      <strong className="text-theme-bright">✦ Next roll: {upcomingPity.label}</strong>
                    ) : (
                      `Lucky Pulse (2×) · ${rollsIntoTen}/10`
                    )}
                  </span>
                  <span>Astral Surge (5×) · {rollsIntoFifty}/50</span>
                </div>
                <div className="h-1 w-full rounded-full bg-white/[0.08] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.max(4, ((upcomingPity.mult > 1 ? 10 : rollsIntoTen) / 10) * 100)}%`,
                      background:
                        upcomingPity.mult >= 5
                          ? 'linear-gradient(90deg, #ff99c8, #fcf6bd, #a9def9, #e4c1f9)'
                          : 'linear-gradient(90deg, var(--accent), var(--accent-bright))',
                    }}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5 px-3 py-1.5 rounded-xl glass-subtle">
                <EtherealSelect
                  ariaLabel="Auto-sell elements below rarity"
                  size="xs"
                  value={activeAutoSellBelow === null ? '' : String(activeAutoSellBelow)}
                  onChange={(val) => handleSetAutoSell(val === '' ? null : Number(val))}
                  options={[
                    { value: '', label: 'Auto-Sell: Off' },
                    ...PUBLIC_RARITIES.slice(1).map((r): SelectOption => ({
                      value: String(r.index),
                      label: `Auto-Sell < ${r.name}`,
                      swatch: r.name === '???' ? '#67e8f9' : `hsl(${r.baseHue}, ${r.saturation}%, 68%)`,
                    })),
                  ]}
                />
                <span aria-hidden="true" className="opacity-30">·</span>
                <span className="font-mono-num text-[11px] text-theme-muted whitespace-nowrap">
                  Next: ×1.10 cost
                </span>
                <span className="hidden sm:inline opacity-30" aria-hidden="true">·</span>
                <span className="hidden sm:inline text-[11px] text-theme-muted/80 whitespace-nowrap">
                  Press Space
                </span>
              </div>

              {/* Multi-roll burst summary row when >1 element rolled */}
              {lastBurst.length > 1 && (
                <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-slate-400 pt-1">
                  {lastBurst.map((r, i) => (
                    <button
                      key={`${r.element.id}-${i}`}
                      type="button"
                      onClick={() => setInspectEl(r.element)}
                      className="hover:underline underline-offset-4 cursor-pointer whitespace-nowrap"
                      style={{ color: r.element.primary }}
                    >
                      {r.element.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Bottom Resonance Bar: Equipped Auras & Recent Rolls */}
            <div className="mt-12 w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* Equipped Resonance Slots */}
              <div className="lg:col-span-7 glass-panel rounded-2xl p-5 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-4 mb-4">
                  <div className="text-sm font-medium text-white">
                    Active Resonance{' '}
                    <span className="font-mono-num text-xs text-slate-400 ml-1">
                      {activeEquipped.length}/{activeMaxSlots}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleAutoEquip}
                    className="text-xs text-sky-200/90 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Equip Best
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {Array.from({ length: activeMaxSlots }).map((_, idx) => {
                    const id = activeEquipped[idx];
                    const el = id ? ELEMENT_BY_ID.get(id) : null;
                    if (!el) {
                      return (
                        <div
                          key={`slot-${idx}`}
                          className="h-16 rounded-xl border border-dashed border-white/10 flex items-center justify-center text-xs text-slate-600"
                        >
                          Empty Slot
                        </div>
                      );
                    }
                    return (
                      <button
                        key={el.id}
                        type="button"
                        onClick={() => setInspectEl(el)}
                        className="h-16 px-3 rounded-xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.08] flex items-center gap-3 text-left transition-colors cursor-pointer min-w-0"
                      >
                        <MiniAura element={el} size={36} />
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-white truncate">
                            {el.name}
                          </div>
                          <div className="font-mono-num text-[11px] text-slate-400 truncate">
                            +{formatCompact(el.cps)}/s
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Recent Roll Stream */}
              <div className="lg:col-span-5 glass-panel rounded-2xl p-5 flex flex-col">
                <div className="flex items-center justify-between mb-4">
                  <span className="text-sm font-medium text-white">Recent Rolls</span>
                  <span className="font-mono-num text-xs text-slate-400">
                    {activeTotalRolls.toLocaleString('en-US')} total
                  </span>
                </div>
                {recentHistory.length === 0 ? (
                  <div className="flex-1 flex items-center justify-center text-xs text-slate-500 py-6">
                    Your rolled elements will appear here.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
                    {recentHistory.slice(0, 8).map((item, idx) => (
                      <button
                        key={`${item.element.id}-${idx}`}
                        type="button"
                        onClick={() => setInspectEl(item.element)}
                        className="w-full flex items-center justify-between gap-3 py-1 text-left hover:bg-white/[0.03] rounded-md px-1.5 transition-colors cursor-pointer"
                      >
                        <span className="text-xs font-medium truncate" style={{ color: item.element.primary }}>
                          {item.element.name}
                        </span>
                        <span className="font-mono-num text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                          {item.element.rarity} · {formatOdds(item.element.odds)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* ================= INVENTORY ================= */}
        {tab === 'inventory' && (
          <section className="pt-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h1 className="font-display text-3xl font-semibold tracking-wide text-white">
                  Inventory
                </h1>
                <p className="mt-1 text-sm text-slate-400">
                  Equipped elements yield 100% Ciphers/s · Stored unique elements yield 10% passively.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAutoEquip}
                className="ethereal-btn px-4 py-2 rounded-xl text-xs font-medium text-white cursor-pointer whitespace-nowrap self-start sm:self-auto"
              >
                Auto-Equip Best ({activeMaxSlots})
              </button>
            </div>

            {/* Filter & Bulk Sell Toolbar */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={invSearch}
                  onChange={(e) => setInvSearch(e.target.value)}
                  placeholder="Search owned elements..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-300/50"
                />
              </div>

              <EtherealSelect
                ariaLabel="Filter by rarity"
                size="md"
                value={invRarity}
                onChange={(val) => setInvRarity(val as RarityName | 'All')}
                options={[
                  { value: 'All', label: 'All Rarities' },
                  ...PUBLIC_RARITIES.map((r): SelectOption => ({
                    value: r.name,
                    label: r.name,
                    swatch: r.name === '???' ? '#67e8f9' : `hsl(${r.baseHue}, ${r.saturation}%, 68%)`,
                  })),
                  ...(discoveredAnomalies.length > 0
                    ? [{ value: '???', label: '???', swatch: '#67e8f9' }]
                    : []),
                ]}
              />

              <EtherealSelect
                ariaLabel="Sort inventory"
                size="md"
                value={invSort}
                onChange={(val) => setInvSort(val as 'odds' | 'cps' | 'count' | 'id')}
                options={[
                  { value: 'odds', label: 'Sort: Rarest' },
                  { value: 'cps', label: 'Sort: Highest Ciphers/s' },
                  { value: 'count', label: 'Sort: Most Owned' },
                  { value: 'id', label: 'Sort: Index #' },
                ]}
              />

              <button
                type="button"
                onClick={() => setInvFavOnly((v) => !v)}
                className={`px-3.5 py-2.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                  invFavOnly
                    ? 'border-amber-300/50 bg-amber-400/15 text-amber-200'
                    : 'border-white/10 bg-white/[0.03] text-slate-300 hover:text-white'
                }`}
              >
                <Star className={`w-3.5 h-3.5 ${invFavOnly ? 'fill-amber-200' : ''}`} />
                Favorites
              </button>
            </div>

            {/* Bulk Sell & Auto-Sell Bar */}
            <div className="glass-subtle rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-2.5">
                <Coins className="w-4 h-4 text-amber-200" />
                <span className="text-slate-300">Bulk sell unequipped &amp; unfavorited below</span>
                <EtherealSelect
                  ariaLabel="Bulk sell rarity threshold"
                  size="xs"
                  value={String(bulkSellBelow)}
                  onChange={(val) => setBulkSellBelow(Number(val))}
                  options={PUBLIC_RARITIES.slice(1).map((r): SelectOption => ({
                    value: String(r.index),
                    label: r.name,
                    swatch: r.name === '???' ? '#67e8f9' : `hsl(${r.baseHue}, ${r.saturation}%, 68%)`,
                  }))}
                />
                <button
                  type="button"
                  onClick={handleBulkSell}
                  className="px-3.5 py-1.5 rounded-lg border border-amber-300/35 bg-amber-400/15 text-amber-100 font-medium hover:bg-amber-400/25 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Sell All Below
                </button>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-slate-400">Auto-Sell on Roll:</span>
                <EtherealSelect
                  ariaLabel="Auto-sell on roll"
                  size="xs"
                  align="right"
                  value={activeAutoSellBelow === null ? '' : String(activeAutoSellBelow)}
                  onChange={(val) => handleSetAutoSell(val === '' ? null : Number(val))}
                  options={[
                    { value: '', label: 'Off' },
                    ...PUBLIC_RARITIES.slice(1).map((r): SelectOption => ({
                      value: String(r.index),
                      label: `Below ${r.name}`,
                      swatch: r.name === '???' ? '#67e8f9' : `hsl(${r.baseHue}, ${r.saturation}%, 68%)`,
                    })),
                  ]}
                />
              </div>
            </div>

            {inventoryItems.length === 0 ? (
              <div className="glass-panel rounded-2xl p-12 text-center">
                <p className="text-slate-300 text-sm">
                  {activeOwnedUniqueCount === 0
                    ? 'No elements currently in your vault. Head to Roll to collect more.'
                    : 'No elements match your current filters.'}
                </p>
                {activeOwnedUniqueCount === 0 && (
                  <button
                    type="button"
                    onClick={() => setTab('roll')}
                    className="ethereal-btn mt-4 px-5 py-2 rounded-xl text-xs font-medium text-white cursor-pointer"
                  >
                    Go to Roll
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {inventoryItems.map(({ element, count }) => {
                  const isEq = activeEquipped.includes(element.id);
                  const isFav = activeFavorites.includes(element.id);
                  const sellVal = getSellValue(element);
                  const isGlitch = element.rarity === '???';
                  const isPrism = element.rarity === 'Prismatic';
                  return (
                    <div
                      key={element.id}
                      onClick={() => setInspectEl(element)}
                      className={`glass-panel rounded-2xl p-4 flex items-center gap-4 cursor-pointer transition-transform duration-150 hover:-translate-y-0.5 ${
                        isEq ? 'ring-1 ring-amber-300/55' : ''
                      } ${isGlitch ? 'glitch-card' : isPrism ? 'prismatic-card' : ''}`}
                    >
                      <MiniAura element={element} size={50} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className={`text-sm font-semibold text-amber-50 truncate ${isGlitch ? 'glitch-text' : isPrism ? 'rarity-prism-text' : ''}`}>
                            {element.name}
                          </h3>
                          {isFav && <Star className="w-3.5 h-3.5 text-amber-200 fill-amber-200 shrink-0" />}
                        </div>
                        <div className="mt-0.5 text-xs text-amber-100/60 truncate">
                          <span style={isPrism ? undefined : { color: element.primary }} className={isPrism ? 'rarity-prism-text font-medium' : ''}>
                            {element.rarity}
                          </span>
                          <span aria-hidden="true"> · </span>
                          <span className="font-mono-num">{formatOdds(element.odds)}</span>
                        </div>
                        <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] font-mono-num text-slate-300">
                          <span className="truncate">+{formatCompact(element.cps)}/s · ×{count}</span>
                          <div className="flex items-center gap-2.5 shrink-0">
                            <button
                              type="button"
                              disabled={isFav && count <= 1}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSell(element.id, 'one');
                              }}
                              title={`Sell 1 for ${formatCompact(sellVal)} Ciphers`}
                              className="text-[11px] font-mono-num text-amber-200/85 hover:text-amber-100 disabled:opacity-35 cursor-pointer whitespace-nowrap"
                            >
                              Sell +{formatCompact(sellVal)}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleEquip(element.id);
                              }}
                              className={`text-xs font-sans font-medium cursor-pointer whitespace-nowrap ${
                                isEq ? 'text-sky-200' : 'text-slate-400 hover:text-white'
                              }`}
                            >
                              {isEq ? 'Equipped' : 'Equip'}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ================= CODEX (??? HIDDEN UNTIL UNLOCKED) ================= */}
        {tab === 'codex' && (
          <section className="pt-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h1 className="font-display text-3xl font-semibold tracking-wide text-white">
                  Celestial Codex
                </h1>
                <p className="mt-1 text-sm text-slate-400">
                  {discoveredPublicCount.toLocaleString('en-US')} of {PUBLIC_ELEMENTS.length.toLocaleString('en-US')} indexed elements discovered ({((discoveredPublicCount / PUBLIC_ELEMENTS.length) * 100).toFixed(1)}%).
                  {discoveredAnomalies.length > 0 && (
                    <span className="glitch-text text-cyan-200 ml-2 font-mono-num">
                      +{discoveredAnomalies.length} unindexed anomalies
                    </span>
                  )}
                </p>
              </div>
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={codexSearch}
                  onChange={(e) => {
                    setCodexSearch(e.target.value);
                    setCodexPage(0);
                  }}
                  placeholder={`Search ${PUBLIC_ELEMENTS.length.toLocaleString('en-US')} elements...`}
                  className="w-full pl-10 pr-4 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-300/50"
                />
              </div>
            </div>

            {/* Interactive Rarity Filter Bar (no ??? tab until unlocked!) */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => {
                  setCodexRarity('All');
                  setCodexPage(0);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  codexRarity === 'All'
                    ? 'bg-white/14 text-white'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.04]'
                }`}
              >
                All ({PUBLIC_ELEMENTS.length + discoveredAnomalies.length})
              </button>
              {PUBLIC_RARITIES.map((r) => {
                const list = getElementsByRarity(r.name);
                const found = list.filter((e) => String(e.id) in activeInventory).length;
                const active = codexRarity === r.name;
                return (
                  <button
                    key={r.name}
                    type="button"
                    onClick={() => {
                      setCodexRarity(r.name);
                      setCodexPage(0);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      active ? 'bg-white/14 text-white' : 'text-slate-400 hover:bg-white/[0.04]'
                    }`}
                    style={active ? { color: r.accentHex } : undefined}
                  >
                    {r.name}{' '}
                    <span className="font-mono-num text-[10px] opacity-70">
                      {found}/{list.length}
                    </span>
                  </button>
                );
              })}
              {discoveredAnomalies.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setCodexRarity('???');
                    setCodexPage(0);
                  }}
                  className={`glitch-text px-3 py-1.5 rounded-lg text-xs font-mono-num font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    codexRarity === '???'
                      ? 'bg-cyan-300/20 text-white border border-cyan-300/40'
                      : 'text-cyan-200 hover:bg-white/[0.05]'
                  }`}
                >
                  ??? ({discoveredAnomalies.length})
                </button>
              )}
            </div>

            {/* Grid — EVERY undiscovered element is completely blacked out until discovered! */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5">
              {codexSlice.map((el) => {
                const discovered = String(el.id) in activeInventory;
                if (!discovered) {
                  return (
                    <div
                      key={el.id}
                      aria-label={`Undiscovered element #${el.id}`}
                      className="codex-blackout rounded-xl p-3.5 flex items-center gap-3 text-left select-none cursor-default"
                    >
                      <div className="codex-blackout-glyph w-[38px] h-[38px] rounded-full shrink-0 flex items-center justify-center font-mono-num text-sm font-bold">
                        ?
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-mono-num tracking-widest text-white/15 truncate">
                          ██████████
                        </div>
                        <div className="text-[11px] font-mono-num text-white/10 truncate mt-0.5">
                          ??? · 1 in ???
                        </div>
                        <div className="text-[10px] font-mono-num text-white/10 mt-0.5">
                          #{el.id.toString().padStart(4, '0')} · locked
                        </div>
                      </div>
                    </div>
                  );
                }
                const isGlitch = el.rarity === '???';
                const isPrism = el.rarity === 'Prismatic';
                return (
                  <button
                    key={el.id}
                    type="button"
                    onClick={() => setInspectEl(el)}
                    className={`glass-subtle rounded-xl p-3.5 flex items-center gap-3 text-left transition-colors hover:border-white/40 cursor-pointer ${
                      isGlitch ? 'glitch-card' : isPrism ? 'prismatic-card' : ''
                    }`}
                  >
                    <MiniAura element={el} size={38} />
                    <div className="min-w-0 flex-1">
                      <div
                        className={`text-xs font-medium text-theme-bright truncate ${
                          isGlitch ? 'glitch-text' : isPrism ? 'rarity-prism-text' : ''
                        }`}
                      >
                        {el.name}
                      </div>
                      <div className="text-[11px] text-theme-muted truncate mt-0.5">
                        <span
                          style={isPrism ? undefined : { color: el.primary }}
                          className={isPrism ? 'rarity-prism-text' : ''}
                        >
                          {el.rarity}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono-num">{formatOdds(el.odds)}</span>
                      </div>
                      <div className="text-[10px] font-mono-num text-theme-muted/70 mt-0.5">
                        #{el.id.toString().padStart(4, '0')} · +{formatCompact(el.cps)}/s
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Pagination */}
            {codexTotalPages > 1 && (
              <div className="flex items-center justify-between pt-2 text-xs text-slate-400">
                <span className="font-mono-num">
                  Page {Math.min(codexPage, codexTotalPages - 1) + 1} of {codexTotalPages}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={codexPage <= 0}
                    onClick={() => setCodexPage((p) => Math.max(0, p - 1))}
                    className="p-2 rounded-lg glass-subtle text-slate-200 hover:text-white disabled:opacity-35 cursor-pointer"
                    aria-label="Previous page"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={codexPage >= codexTotalPages - 1}
                    onClick={() => setCodexPage((p) => Math.min(codexTotalPages - 1, p + 1))}
                    className="p-2 rounded-lg glass-subtle text-slate-200 hover:text-white disabled:opacity-35 cursor-pointer"
                    aria-label="Next page"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* ================= UPGRADES ================= */}
        {tab === 'upgrades' && (
          <section className="pt-8 space-y-6">
            <div>
              <h1 className="font-display text-3xl font-semibold tracking-wide text-white">
                Resonance Upgrades
              </h1>
              <p className="mt-1 text-sm text-slate-400">
                Spend Ciphers generated by your elements to amplify luck, speed, passive yield, and burst rolls.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {UPGRADES.map((up) => {
                const lv = activeUpgrades[up.key] || 0;
                const maxed = lv >= up.maxLevel;
                const cost = getUpgradeCost(up.key, lv);
                const canAfford = !maxed && displayCiphers >= cost;

                return (
                  <div
                    key={up.key}
                    className="glass-panel rounded-2xl p-6 flex flex-col justify-between gap-5"
                  >
                    <div>
                      <div className="flex items-baseline justify-between gap-4">
                        <h2 className="font-display text-xl font-semibold text-white">
                          {up.name}
                        </h2>
                        <span className="font-mono-num text-xs text-slate-400">
                          Lv. {lv} / {up.maxLevel}
                        </span>
                      </div>
                      <p className="mt-2 text-sm text-slate-400 leading-relaxed">
                        {up.description}
                      </p>
                    </div>

                    <div className="pt-4 border-t border-white/[0.08] flex items-center justify-between gap-4">
                      <div className="text-xs text-slate-400">
                        <div className="font-mono-num text-slate-200 font-medium">
                          {up.formatEffect(lv)}
                          {!maxed && (
                            <span className="text-sky-200">
                              {' '}→ {up.formatEffect(lv + 1)}
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={() => handleUpgrade(up.key)}
                        className={`px-4 py-2 rounded-xl text-xs font-medium font-mono-num whitespace-nowrap shrink-0 transition-all cursor-pointer flex items-center gap-1.5 ${
                          maxed
                            ? 'bg-white/[0.04] text-slate-500 cursor-default'
                            : canAfford
                            ? 'ethereal-btn text-white'
                            : 'bg-white/[0.04] border border-white/8 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {maxed ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            Maxed
                          </>
                        ) : (
                          <>
                            {formatCompact(cost)} Ciphers
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 12-Tier Daily Luck Boosters Shop */}
            <div className="pt-8 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                <div>
                  <h2 className="font-display text-2xl font-semibold tracking-wide text-white flex items-center gap-2">
                    <Zap className="w-5 h-5 text-sky-200" />
                    Luck Boosters
                  </h2>
                  <p className="mt-1 text-sm text-slate-400">
                    Temporary run multipliers active for all rolls today. Stacks with upgrades and Hourly Frenzy (resets midnight UTC).
                  </p>
                </div>
                {activeBoosterDef && (
                  <div className="text-xs font-mono-num text-sky-200 whitespace-nowrap">
                    Active: {activeBoosterDef.name} ({activeBoosterDef.multiplier}×)
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {LUCK_BOOSTERS.map((b) => {
                  const isActive = activeBoosterId === b.id;
                  const isSuperseded = activeBoosterMult > b.multiplier;
                  const canAfford = !isActive && !isSuperseded && displayCiphers >= b.cost;
                  return (
                    <div
                      key={b.id}
                      className={`glass-panel rounded-2xl p-5 flex flex-col justify-between gap-4 ${
                        isActive ? 'ring-1 ring-sky-300/60' : ''
                      }`}
                    >
                      <div>
                        <div className="flex items-baseline justify-between gap-3">
                          <h3 className="font-display text-lg font-semibold text-white">
                            {b.name}
                          </h3>
                          <span className="font-mono-num text-sm font-semibold text-sky-200">
                            {b.multiplier.toLocaleString('en-US')}× Luck
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
                          {b.tagline}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={() => handleBuyBooster(b.id)}
                        className={`w-full py-2.5 px-4 rounded-xl text-xs font-medium font-mono-num flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                          isActive
                            ? 'bg-sky-400/20 border border-sky-300/40 text-sky-100 cursor-default'
                            : isSuperseded
                            ? 'bg-white/[0.03] text-slate-500 cursor-default'
                            : canAfford
                            ? 'ethereal-btn text-white'
                            : 'bg-white/[0.04] border border-white/8 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {isActive ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            Active for Today
                          </>
                        ) : isSuperseded ? (
                          'Surpassed'
                        ) : (
                          <>
                            {formatCompact(b.cost)} Ciphers
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Element Forge / Alchemy Fusion (5 spare copies -> 1 next tier) */}
            <div className="pt-8 space-y-4">
              <div>
                <h2 className="font-display text-2xl font-semibold tracking-wide text-theme-bright flex items-center gap-2">
                  <Wand2 className="w-5 h-5 text-theme-accent" />
                  Element Forge · Alchemy Fusion
                </h2>
                <p className="mt-1 text-sm text-theme-muted">
                  Transmute 5 spare copies of any tier (Starter through Mythical) into 1 guaranteed element of the next higher tier. Equipped and favorited singles are protected.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {PUBLIC_RARITIES.slice(0, 8).map((r) => {
                  const nextTier = PUBLIC_RARITIES[r.index + 1];
                  const avail = spareCountByRarity[r.index] || 0;
                  const ready = avail >= 5;
                  return (
                    <div key={r.name} className="glass-panel rounded-2xl p-4 flex flex-col justify-between gap-3.5">
                      <div>
                        <div className="flex items-center justify-between text-xs font-semibold">
                          <span style={{ color: r.accentHex }}>5× {r.name}</span>
                          <span className="text-theme-muted">→</span>
                          <span style={{ color: nextTier.accentHex }}>1× {nextTier.name}</span>
                        </div>
                        <div className="mt-2 font-mono-num text-xs text-theme-muted">
                          Spare: <strong className={ready ? 'text-theme-bright' : 'text-theme-muted'}>{avail}</strong> / 5
                        </div>
                        <div className="mt-1.5 h-1 rounded-full bg-white/[0.08] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${Math.min(100, (avail / 5) * 100)}%`,
                              backgroundColor: nextTier.accentHex,
                            }}
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!ready}
                        onClick={() => handleFuse(r.index)}
                        className={`w-full py-2 px-3 rounded-xl text-xs font-medium cursor-pointer transition-all ${
                          ready
                            ? 'ethereal-btn'
                            : 'bg-white/[0.04] border border-white/8 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {ready ? `Forge ${nextTier.name}` : `Need ${5 - avail} more`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* ================= QUESTS & ACHIEVEMENTS ================= */}
        {tab === 'quests' && (
          <section className="pt-8 space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h1 className="font-display text-3xl font-semibold tracking-wide text-theme-bright">
                  Quests &amp; Mastery
                </h1>
                <p className="mt-1 text-sm text-theme-muted">
                  Complete daily objectives for Cipher rewards, and unlock permanent milestones that passively amplify your Luck and Cipher rate.
                </p>
              </div>
              <button
                type="button"
                disabled={blessingClaimedToday}
                onClick={handleClaimBlessing}
                className={`px-4 py-2.5 rounded-xl text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap self-start sm:self-auto ${
                  blessingClaimedToday
                    ? 'glass-subtle text-theme-muted opacity-60 cursor-default'
                    : 'ethereal-btn cursor-pointer'
                }`}
              >
                <Gift className="w-4 h-4" />
                {blessingClaimedToday
                  ? 'Daily Blessing Claimed'
                  : `Claim Daily Blessing (+${formatCompact(blessingAmount)})`}
              </button>
            </div>

            {/* Daily Quests */}
            <div className="space-y-3.5">
              <div className="flex items-baseline justify-between gap-3 flex-wrap">
                <h2 className="font-display text-xl font-semibold text-theme-bright">
                  Daily Quests{' '}
                  <span className="text-xs font-sans font-normal text-theme-muted ml-2">
                    {activeClaimedQuests.length} / {DAILY_QUESTS.length} claimed · Resets midnight UTC
                  </span>
                </h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {DAILY_QUESTS.map((q) => {
                  const claimed = activeClaimedQuests.includes(q.id);
                  const rawProgress =
                    q.metric === 'rollsToday'
                      ? activeRollsToday
                      : q.metric === 'soldToday'
                      ? activeSoldToday
                      : q.metric === 'fusedToday'
                      ? activeFusedToday
                      : q.metric === 'boostersBoughtToday'
                      ? activeBoostersBoughtToday
                      : activeBestRarityToday;
                  const done = rawProgress >= q.target;
                  const pct =
                    q.metric === 'bestRarityToday'
                      ? done
                        ? 100
                        : 0
                      : Math.min(100, Math.round((Math.max(0, rawProgress) / q.target) * 100));
                  const reward = computeQuestReward(q, activeCps);

                  return (
                    <div key={q.id} className="glass-panel rounded-2xl p-5 flex flex-col justify-between gap-4">
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-[10px] uppercase tracking-[0.16em] text-theme-accent/80 font-display">
                            {q.category}
                          </span>
                          <span className="font-mono-num text-xs text-theme-accent font-semibold">
                            +{formatCompact(reward)} Ciphers
                          </span>
                        </div>
                        <h3 className="font-display text-base font-semibold text-theme-bright">{q.title}</h3>
                        <p className="mt-1 text-xs text-theme-muted">{q.description}</p>
                        <div className="mt-3 flex items-center justify-between text-[11px] font-mono-num text-theme-muted">
                          <span>
                            {q.metric === 'bestRarityToday'
                              ? done
                                ? `${q.rarityTargetLabel || 'Target'} obtained today`
                                : `Need ${q.rarityTargetLabel || 'target'}`
                              : `${Math.min(q.target, Math.max(0, rawProgress))} / ${q.target}`}
                          </span>
                          <span>{pct}%</span>
                        </div>
                        <div className="mt-1 h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${pct}%`,
                              background: 'linear-gradient(90deg, var(--accent), var(--accent-bright))',
                            }}
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!done || claimed}
                        onClick={() => handleClaimQuest(q.id)}
                        className={`w-full py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 ${
                          claimed
                            ? 'bg-white/[0.04] text-theme-muted/70 cursor-default'
                            : done
                            ? 'ethereal-btn cursor-pointer'
                            : 'bg-white/[0.04] border border-white/8 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {claimed ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            Claimed Today
                          </>
                        ) : done ? (
                          `Claim +${formatCompact(reward)} Ciphers`
                        ) : (
                          'In Progress'
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Permanent Achievements */}
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-display text-xl font-semibold text-theme-bright flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-theme-accent" />
                  Permanent Achievements
                </h2>
                <span className="font-mono-num text-xs text-theme-accent">
                  Active Mastery Bonus: +{masteryLuckPct}% Luck · +{masteryCpsPct}% Ciphers/s
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {ACHIEVEMENTS.map((a) => {
                  const unlocked = a.check({
                    totalRolls: activeTotalRolls,
                    uniqueCount: Object.keys(activeInventory).length,
                    ciphers: displayCiphers,
                    rarestIndex: activeRarest ? activeRarest.rarityIndex : -1,
                    anomalyCount: discoveredAnomalies.length,
                  });
                  return (
                    <div
                      key={a.id}
                      className={`rounded-2xl p-4 flex flex-col justify-between gap-3 ${
                        unlocked ? 'glass-panel ring-1 ring-white/25' : 'glass-subtle opacity-60'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-display font-semibold text-theme-bright">{a.title}</h3>
                          {unlocked && <Check className="w-4 h-4 text-theme-accent shrink-0" />}
                        </div>
                        <p className="mt-1 text-xs text-theme-muted leading-relaxed">{a.description}</p>
                      </div>
                      <div className="font-mono-num text-[11px] text-theme-accent/90">
                        +{a.luckPct}% Luck · +{a.cpsPct}% CPS
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* ================= LEADERBOARD ================= */}
        {tab === 'leaderboard' && (
          <section className="pt-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h1 className="font-display text-3xl font-semibold tracking-wide text-white">
                  Global Leaderboard
                </h1>
                <p className="mt-1 text-sm text-slate-400">
                  Every registered player ranked by live Cipher balance or rarest unlocked element.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1 p-1 rounded-xl glass-subtle">
                  <button
                    type="button"
                    onClick={() => setLbSort('ciphers')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap transition-colors ${
                      lbSort === 'ciphers' ? 'bg-white/14 text-white' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    By Ciphers
                  </button>
                  <button
                    type="button"
                    onClick={() => setLbSort('rarest')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap transition-colors ${
                      lbSort === 'rarest' ? 'bg-white/14 text-white' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    By Rarest Roll
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => fetchLeaderboard(lbSort)}
                  aria-label="Refresh leaderboard"
                  className="p-2.5 rounded-xl glass-subtle text-slate-300 hover:text-white cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${lbLoading ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {!user && (
              <div className="glass-subtle rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-sm">
                <span className="text-slate-300">
                  You are playing as a guest. Create an account to appear on the global leaderboard.
                </span>
                <button
                  type="button"
                  onClick={() => setAuthOpen(true)}
                  className="text-xs font-medium text-sky-200 hover:text-white underline underline-offset-4 cursor-pointer whitespace-nowrap"
                >
                  Create Account
                </button>
              </div>
            )}

            <div className="glass-panel rounded-2xl overflow-hidden">
              {lbError ? (
                <div className="p-10 text-center text-sm text-rose-300">{lbError}</div>
              ) : lbLoading && lbPlayers.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-400">Loading players...</div>
              ) : lbPlayers.length === 0 ? (
                <div className="p-12 text-center text-sm text-slate-400">
                  No registered accounts yet. Be the first player to claim rank #1.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-white/[0.08] text-xs font-medium text-slate-400">
                        <th className="py-3.5 pl-6 pr-3 w-14">Rank</th>
                        <th className="py-3.5 px-3">Player</th>
                        <th className="py-3.5 px-3 text-right">Ciphers</th>
                        <th className="py-3.5 px-3 text-right hidden sm:table-cell">Rate</th>
                        <th className="py-3.5 px-3 text-right hidden md:table-cell">Rolls</th>
                        <th className="py-3.5 pl-3 pr-6 text-right">Rarest Roll</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05] text-sm">
                      {lbPlayers.map((p, idx) => {
                        const isMe = user?.username.toLowerCase() === p.username.toLowerCase();
                        return (
                          <tr
                            key={p.username}
                            className={`transition-colors ${
                              isMe ? 'bg-sky-300/[0.06]' : 'hover:bg-white/[0.02]'
                            }`}
                          >
                            <td className="py-4 pl-6 pr-3 font-mono-num text-xs text-slate-400">
                              #{idx + 1}
                            </td>
                            <td className="py-4 px-3 font-medium text-white whitespace-nowrap">
                              <span className="inline-flex items-center gap-2">
                                {p.username}
                                {p.isDev && (
                                  <span className="text-[11px] font-normal text-sky-300 inline-flex items-center gap-1">
                                    <Shield className="w-3 h-3" />
                                    Dev
                                  </span>
                                )}
                              </span>
                            </td>
                            <td className="py-4 px-3 text-right font-mono-num text-white whitespace-nowrap">
                              {formatCompact(p.ciphers)}
                            </td>
                            <td className="py-4 px-3 text-right font-mono-num text-xs text-slate-400 hidden sm:table-cell whitespace-nowrap">
                              +{formatCompact(p.cps)}/s
                            </td>
                            <td className="py-4 px-3 text-right font-mono-num text-xs text-slate-400 hidden md:table-cell whitespace-nowrap">
                              {p.totalRolls.toLocaleString('en-US')}
                            </td>
                            <td className="py-4 pl-3 pr-6 text-right whitespace-nowrap">
                              {p.rarest ? (
                                <div>
                                  <div
                                    className="text-xs font-semibold"
                                    style={{ color: p.rarest.primary }}
                                  >
                                    {p.rarest.name}
                                  </div>
                                  <div className="font-mono-num text-[11px] text-slate-400">
                                    {p.rarest.rarity} · {formatOdds(p.rarest.odds)}
                                  </div>
                                </div>
                              ) : (
                                <span className="text-xs text-slate-600">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        )}

        {/* ================= DEVELOPER CONSOLE (stargaze / dev only) ================= */}
        {tab === 'dev' && user?.isDev && (
          <section className="pt-8 space-y-6">
            <div>
              <h1 className="font-display text-3xl font-semibold tracking-wide text-white">
                Developer Console
              </h1>
              <p className="mt-1 text-sm text-slate-400">
                Signed in as verified developer <span className="text-white">{user.username}</span>. Test rarities, cutscenes, and Cipher economies.
              </p>
            </div>

            {/* TEST LAB: Preview any element, full spin reel, or legendary cutscene without altering inventory */}
            <div className="glass-panel rounded-2xl p-6 space-y-5 border border-amber-300/25">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-semibold text-amber-50 flex items-center gap-2">
                    <FlaskConical className="w-4 h-4 text-amber-300" />
                    Test Lab · Animation &amp; Item Sandbox
                  </h2>
                  <p className="text-xs text-amber-100/60 mt-0.5">
                    Preview any of the {ELEMENTS.length.toLocaleString('en-US')} elements, spin reels, edit impacts, or cutscenes without granting items or spending Ciphers.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleTestAnomalyFakeout}
                    className="px-3 py-1.5 rounded-lg border border-pink-300/45 bg-pink-500/15 text-xs font-mono-num text-pink-100 hover:bg-pink-500/25 cursor-pointer whitespace-nowrap"
                  >
                    Test ??? Fake-Out Crack
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const pool = getElementsByRarity('???');
                      const pick = pool[Math.floor(Math.random() * pool.length)];
                      if (pick) handleTestCutscene(pick);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-cyan-300/40 bg-cyan-400/10 text-xs font-mono-num text-cyan-100 hover:bg-cyan-400/20 cursor-pointer whitespace-nowrap"
                  >
                    Test ??? Cutscene
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const pool = getElementsByRarity('Prismatic');
                      const pick = pool[Math.floor(Math.random() * pool.length)];
                      if (pick) handleTestCutscene(pick);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-pink-300/40 bg-pink-400/10 text-xs font-medium text-pink-100 hover:bg-pink-400/20 cursor-pointer whitespace-nowrap"
                  >
                    Test Prismatic
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                <div className="md:col-span-4 space-y-2">
                  <label className="block text-[11px] uppercase tracking-wider text-amber-200/65">
                    Rarity Tier
                  </label>
                  <EtherealSelect
                    ariaLabel="Test rarity tier"
                    size="md"
                    className="w-full"
                    value={testRarity}
                    onChange={(val) => {
                      const next = val as RarityName;
                      setTestRarity(next);
                      setTestSearch('');
                      const first = getElementsByRarity(next)[0];
                      if (first) setTestElementId(first.id);
                    }}
                    options={RARITIES.map((r): SelectOption => ({
                      value: r.name,
                      label: r.name,
                      sublabel: `${getElementsByRarity(r.name).length}`,
                      swatch: r.name === '???' ? '#67e8f9' : `hsl(${r.baseHue}, ${r.saturation}%, 68%)`,
                    }))}
                  />
                </div>

                <div className="md:col-span-4 space-y-2">
                  <label className="block text-[11px] uppercase tracking-wider text-amber-200/65">
                    Search Any Element
                  </label>
                  <input
                    type="text"
                    value={testSearch}
                    onChange={(e) => setTestSearch(e.target.value)}
                    placeholder="Name or #id..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-amber-950/25 border border-amber-200/20 text-sm text-amber-50 placeholder:text-amber-200/35"
                  />
                </div>

                <div className="md:col-span-4 space-y-2">
                  <label className="block text-[11px] uppercase tracking-wider text-amber-200/65">
                    Element to Test
                  </label>
                  <EtherealSelect
                    ariaLabel="Element to test"
                    size="md"
                    className="w-full"
                    value={String(selectedTestElement?.id ?? 1)}
                    onChange={(val) => setTestElementId(Number(val))}
                    options={testCandidateElements.slice(0, 120).map((el): SelectOption => ({
                      value: String(el.id),
                      label: `#${el.id} · ${el.name}`,
                      sublabel: el.rarity,
                      swatch: el.primary,
                    }))}
                  />
                </div>
              </div>

              {selectedTestElement && (
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-4 border-t border-amber-200/12">
                  <div className="flex items-center gap-4 min-w-0">
                    <MiniAura element={selectedTestElement} size={58} showGlow />
                    <div className="min-w-0">
                      <div className="text-sm font-display font-semibold text-amber-50 truncate">
                        {selectedTestElement.name}{' '}
                        <span className="font-mono-num text-xs font-normal text-amber-200/70">
                          ({selectedTestElement.rarity} · {formatExactOdds(selectedTestElement.odds)})
                        </span>
                      </div>
                      <p className="font-prose italic text-sm text-amber-100/70 line-clamp-2 mt-0.5">
                        “{selectedTestElement.lore}”
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleTestSpin(selectedTestElement)}
                      className="ethereal-btn px-3.5 py-2 rounded-xl text-xs font-medium text-amber-50 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5" />
                      Test Spin Reel
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTestCutscene(selectedTestElement)}
                      className="px-3.5 py-2 rounded-xl border border-amber-300/35 bg-amber-400/12 text-amber-100 text-xs font-medium hover:bg-amber-400/22 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Film className="w-3.5 h-3.5" />
                      Test Cutscene
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTestStageImpact(selectedTestElement)}
                      className="px-3.5 py-2 rounded-xl border border-amber-200/20 bg-white/[0.04] text-amber-100/90 text-xs font-medium hover:bg-white/[0.08] cursor-pointer whitespace-nowrap"
                    >
                      Test Stage Aura
                    </button>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-2 text-[11px] text-amber-200/60">
                <span className="mr-1 uppercase tracking-wider">SFX Preview:</span>
                <button
                  type="button"
                  onClick={() => audio.playImpactDrop(false)}
                  className="px-2.5 py-1 rounded-md border border-amber-200/15 hover:border-amber-200/40 text-amber-100/80 cursor-pointer"
                >
                  Light Impact
                </button>
                <button
                  type="button"
                  onClick={() => audio.playImpactDrop(true)}
                  className="px-2.5 py-1 rounded-md border border-amber-200/15 hover:border-amber-200/40 text-amber-100/80 cursor-pointer"
                >
                  Heavy Bass Drop
                </button>
                <button
                  type="button"
                  onClick={() => audio.playPrismaticChime()}
                  className="px-2.5 py-1 rounded-md border border-amber-200/15 hover:border-amber-200/40 text-amber-100/80 cursor-pointer"
                >
                  Prismatic Chime
                </button>
                <button
                  type="button"
                  onClick={() => audio.playAnomalySymphony()}
                  className="px-2.5 py-1 rounded-md border border-cyan-300/25 hover:border-cyan-300/50 text-cyan-100/90 cursor-pointer"
                >
                  ??? Symphony
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="glass-panel rounded-2xl p-6 space-y-4">
                <h2 className="text-sm font-semibold text-white">Spawn Rarity</h2>
                <EtherealSelect
                  ariaLabel="Spawn rarity"
                  size="md"
                  className="w-full"
                  value={devRarity}
                  onChange={(val) => setDevRarity(val as RarityName)}
                  options={RARITIES.map((r): SelectOption => ({
                    value: r.name,
                    label: r.name,
                    sublabel: `${formatOdds(r.minOdds)}+`,
                    swatch: r.name === '???' ? '#67e8f9' : `hsl(${r.baseHue}, ${r.saturation}%, 68%)`,
                  }))}
                />
                <button
                  type="button"
                  onClick={() => handleDevSpawn(devRarity)}
                  className="ethereal-btn w-full py-2.5 rounded-xl text-xs font-medium text-white cursor-pointer"
                >
                  Trigger Reveal
                </button>
              </div>

              <div className="glass-panel rounded-2xl p-6 space-y-4">
                <h2 className="text-sm font-semibold text-white">Developer Luck Multiplier</h2>
                <input
                  type="number"
                  min={1}
                  max={1e12}
                  value={devLuckInput}
                  onChange={(e) => setDevLuckInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 font-mono-num text-sm text-white"
                />
                <button
                  type="button"
                  onClick={handleDevLuck}
                  className="ethereal-btn w-full py-2.5 rounded-xl text-xs font-medium text-white cursor-pointer"
                >
                  Apply ({formatCompact(user.devLuckBoost)}x active)
                </button>
              </div>

              <div className="glass-panel rounded-2xl p-6 space-y-4">
                <h2 className="text-sm font-semibold text-white">Manage Ciphers</h2>
                <input
                  type="number"
                  min={1}
                  max={1e18}
                  value={devCipherInput}
                  onChange={(e) => setDevCipherInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 font-mono-num text-sm text-white"
                />
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={handleDevGrantCiphers}
                    className="ethereal-btn py-2.5 px-3 rounded-xl text-xs font-medium text-white cursor-pointer whitespace-nowrap"
                  >
                    Add Ciphers
                  </button>
                  <button
                    type="button"
                    onClick={handleDevRemoveCiphers}
                    className="py-2.5 px-3 rounded-xl border border-amber-300/30 bg-amber-400/10 text-amber-200 text-xs font-medium hover:bg-amber-400/20 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Remove Ciphers
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={handleDevResetCiphers}
                    className="py-2.5 px-3 rounded-xl border border-rose-400/30 bg-rose-500/10 text-rose-200 text-xs font-medium hover:bg-rose-500/20 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Reset Ciphers (0)
                  </button>
                  <button
                    type="button"
                    onClick={handleDevResetDailyRolls}
                    className="py-2.5 px-3 rounded-xl border border-sky-300/25 bg-sky-400/10 text-sky-100 text-xs font-medium hover:bg-sky-400/20 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Reset Daily Rolls
                  </button>
                </div>
              </div>
            </div>

            {/* Rainbow Frenzy Control & Account Ban Moderation */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-4 glass-panel rounded-2xl p-6 space-y-4">
                <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Flame className="w-4 h-4 text-pink-300" />
                  Global Rainbow Frenzy
                </h2>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Automatically runs for the first 5 minutes of every hour (3× luck). Trigger or stop a manual test Frenzy below.
                </p>
                <div className="font-mono-num text-xs text-slate-300">
                  {frenzyInfo.active
                    ? `Active · ${formatMmSs(frenzyInfo.secondsRemaining)} remaining`
                    : `Next natural Frenzy in ${formatMmSs(frenzyInfo.secondsUntilNext)}`}
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleDevFrenzy(5)}
                    className="ethereal-btn py-2.5 px-3 rounded-xl text-xs font-medium text-white cursor-pointer whitespace-nowrap"
                  >
                    Start 5m Frenzy
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDevFrenzy(0)}
                    className="py-2.5 px-3 rounded-xl border border-white/12 bg-white/[0.04] text-slate-200 text-xs font-medium hover:bg-white/[0.08] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Stop Forced
                  </button>
                </div>
              </div>

              <div className="lg:col-span-8 glass-panel rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                    <Ban className="w-4 h-4 text-rose-300" />
                    Account Ban Moderation
                  </h2>
                  <button
                    type="button"
                    onClick={fetchDevUsers}
                    className="text-xs text-slate-400 hover:text-white transition-colors cursor-pointer"
                  >
                    Refresh
                  </button>
                </div>

                <div className="flex flex-wrap gap-2.5">
                  <input
                    type="text"
                    value={devBanTarget}
                    onChange={(e) => setDevBanTarget(e.target.value)}
                    placeholder="Username to ban..."
                    className="flex-1 min-w-[140px] px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-white placeholder:text-slate-500"
                  />
                  <input
                    type="text"
                    value={devBanReason}
                    onChange={(e) => setDevBanReason(e.target.value)}
                    placeholder="Reason (optional)..."
                    className="flex-1 min-w-[160px] px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-white placeholder:text-slate-500"
                  />
                  <button
                    type="button"
                    onClick={() => handleDevBan(devBanTarget, true, devBanReason)}
                    className="px-4 py-2 rounded-xl border border-rose-400/35 bg-rose-500/15 text-rose-100 text-xs font-medium hover:bg-rose-500/25 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Ban Account
                  </button>
                </div>

                <div className="overflow-x-auto max-h-60 overflow-y-auto border-t border-white/[0.07] pt-3">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="text-slate-400 border-b border-white/[0.06]">
                        <th className="py-2 pr-3">Account</th>
                        <th className="py-2 px-3 text-right">Ciphers</th>
                        <th className="py-2 px-3 text-right">Rolls</th>
                        <th className="py-2 px-3">Status</th>
                        <th className="py-2 pl-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.04]">
                      {devUsers.map((u) => (
                        <tr key={u.username}>
                          <td className="py-2.5 pr-3 font-medium text-white whitespace-nowrap">
                            {u.username}
                            {u.isDev && <span className="ml-1.5 text-[10px] text-sky-300">Dev</span>}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-num text-slate-300">
                            {formatCompact(u.ciphers)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-num text-slate-400">
                            {u.totalRolls.toLocaleString('en-US')}
                          </td>
                          <td className="py-2.5 px-3 text-slate-400 truncate max-w-[160px]">
                            {u.banned ? (
                              <span className="text-rose-300">
                                Banned{u.banReason ? ` · ${u.banReason}` : ''}
                              </span>
                            ) : (
                              'Active'
                            )}
                          </td>
                          <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                            {!u.isDev && (
                              <button
                                type="button"
                                onClick={() => handleDevBan(u.username, !u.banned, devBanReason)}
                                className={`text-xs font-medium cursor-pointer ${
                                  u.banned
                                    ? 'text-sky-200 hover:text-white'
                                    : 'text-rose-300 hover:text-rose-200'
                                }`}
                              >
                                {u.banned ? 'Unban' : 'Ban'}
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </section>
        )}
        </main>
      </div>

      {/* Modals & Overlays */}
      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        user={user}
        onAuthed={(u) => {
          setUser(u);
          if (u.rarestElement && !stageElement) {
            setStageElement(u.rarestElement);
          }
          showToast(`Signed in as ${u.username}.`);
        }}
        onLoggedOut={() => {
          setUser(null);
          if (tab === 'dev') setTab('roll');
          showToast('Signed out.');
        }}
      />

      <ElementInspectModal
        element={inspectEl}
        count={inspectEl ? activeInventory[String(inspectEl.id)] || 0 : 0}
        isEquipped={inspectEl ? activeEquipped.includes(inspectEl.id) : false}
        isFavorite={inspectEl ? activeFavorites.includes(inspectEl.id) : false}
        onClose={() => setInspectEl(null)}
        onEquip={handleEquip}
        onFavorite={handleFavorite}
        onSell={handleSell}
        onPreviewOnStage={(el) => {
          setStageElement(el);
          setLastIsNew(false);
          setBurstKey((k) => k + 1);
          setTab('roll');
          audio.playReveal(el.rarityIndex);
        }}
      />

      {crackState && (
        <ScreenCrackOverlay
          originX={crackState.x}
          originY={crackState.y}
          onFinished={handleCrackFinished}
        />
      )}

      <CutsceneOverlay
        element={cutsceneEl}
        isTest={cutsceneIsTest}
        onDismiss={() => {
          setCutsceneEl(null);
          setCutsceneIsTest(false);
        }}
      />

      <AfkOverlay
        open={afkMode}
        onExit={() => {
          audio.playClick();
          const earned = Math.max(0, displayCiphers - afkBaseCiphers);
          setAfkMode(false);
          if (earned >= 1) {
            showToast(`AFK session complete: +${formatCompact(earned)} Ciphers generated.`);
          }
        }}
        displayCiphers={displayCiphers}
        baseCps={activeCps}
        afkMultiplier={user ? 1 : afkMultiplier}
        sessionEarned={Math.max(0, displayCiphers - afkBaseCiphers)}
        startedAtMs={afkStartedAt}
        equippedElements={activeEquipped
          .map((id) => ELEMENT_BY_ID.get(id))
          .filter((el): el is ElementDef => Boolean(el))}
        isSignedIn={Boolean(user)}
      />

      {/* Quiet bottom toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 glass-panel px-4 py-2 rounded-xl text-xs text-slate-100 pointer-events-none whitespace-nowrap"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Quiet rarest indicator footer note */}
      <footer className="w-full max-w-[1520px] mx-auto px-5 sm:px-8 py-4 border-t border-white/[0.05] flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
        <span>
          BoundlessRNG
          {activeRarest && (
            <>
              {' · Rarest: '}
              <span style={{ color: activeRarest.primary }}>{activeRarest.name}</span>{' '}
              <span className="font-mono-num">({formatOdds(activeRarest.odds)})</span>
            </>
          )}
        </span>
      </footer>
    </div>
  );
}
