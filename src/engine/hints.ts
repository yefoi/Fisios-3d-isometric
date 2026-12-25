export const HINT_SESSION_STORAGE_KEY = 'fisios_n0_hint_session_v1';

/** Escalation delays in standard mode (practice mode unlocks all 3 levels immediately on demand) */
export const FIRST_HINT_DELAY_MS = 0; // Level 1 (guiding question) is available on demand
export const TIER2_HINT_DELAY_MS = 60 * 1000; // 60s before Level 2 (tool/command family) in standard mode
export const NEXT_HINT_DELAY_MS = 90 * 1000; // 90s before Level 3 (full solution) in standard mode

/** 0 = objective only, 1 = guiding question, 2 = relevant tool/command, 3 = full solution */
export type HintTier = 0 | 1 | 2 | 3;

export interface HintSessionState {
  sessionStartMs: number;
  hintsUnlockedCount: number;
  lastHintUnlockedMs: number | null;
  unlockedMissionIds: string[];
  /** Per-mission unlocked tier: 0..3 */
  missionHintTier: Record<string, HintTier>;
  /** Timestamp of last tier unlock per mission for smooth escalating cooldown */
  missionLastUnlockMs?: Record<string, number>;
  practiceMode: boolean;
}

export function createHintSession(nowMs = Date.now()): HintSessionState {
  return {
    sessionStartMs: nowMs,
    hintsUnlockedCount: 0,
    lastHintUnlockedMs: null,
    unlockedMissionIds: [],
    missionHintTier: {},
    missionLastUnlockMs: {},
    practiceMode: true, // On-demand 3-tier practice progression by default
  };
}

export function loadHintSession(nowMs = Date.now()): HintSessionState {
  if (typeof window === 'undefined' || !window.sessionStorage) {
    return createHintSession(nowMs);
  }
  try {
    const raw = window.sessionStorage.getItem(HINT_SESSION_STORAGE_KEY);
    if (!raw) {
      const fresh = createHintSession(nowMs);
      saveHintSession(fresh);
      return fresh;
    }
    const parsed = JSON.parse(raw) as Partial<HintSessionState>;
    const unlockedIds = Array.isArray(parsed.unlockedMissionIds)
      ? parsed.unlockedMissionIds
      : [];
    const tierMap: Record<string, HintTier> =
      parsed.missionHintTier && typeof parsed.missionHintTier === 'object'
        ? { ...parsed.missionHintTier }
        : {};
    for (const id of unlockedIds) {
      if (!tierMap[id]) tierMap[id] = 1;
    }
    return {
      sessionStartMs:
        typeof parsed.sessionStartMs === 'number' ? parsed.sessionStartMs : nowMs,
      hintsUnlockedCount:
        typeof parsed.hintsUnlockedCount === 'number' ? parsed.hintsUnlockedCount : 0,
      lastHintUnlockedMs:
        typeof parsed.lastHintUnlockedMs === 'number' ? parsed.lastHintUnlockedMs : null,
      unlockedMissionIds: unlockedIds,
      missionHintTier: tierMap,
      missionLastUnlockMs:
        parsed.missionLastUnlockMs && typeof parsed.missionLastUnlockMs === 'object'
          ? { ...parsed.missionLastUnlockMs }
          : {},
      practiceMode:
        typeof parsed.practiceMode === 'boolean' ? parsed.practiceMode : true,
    };
  } catch {
    return createHintSession(nowMs);
  }
}

export function saveHintSession(session: HintSessionState): void {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    window.sessionStorage.setItem(HINT_SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore sessionStorage errors
  }
}

export function resetHintSession(nowMs = Date.now()): HintSessionState {
  const fresh = createHintSession(nowMs);
  saveHintSession(fresh);
  return fresh;
}

export function getMissionHintTier(
  session: HintSessionState,
  missionId: string
): HintTier {
  const explicit = session.missionHintTier?.[missionId];
  if (explicit === 1 || explicit === 2 || explicit === 3) return explicit;
  if (session.unlockedMissionIds.includes(missionId)) return 1;
  return 0;
}

export interface HintAvailability {
  canUnlock: boolean;
  alreadyUnlocked: boolean;
  blockedByExamMode: boolean;
  remainingMs: number;
  remainingSeconds: number;
  currentTier: HintTier;
  nextTier: HintTier | null;
  reason:
    | 'already_unlocked'
    | 'max_tier'
    | 'exam_mode'
    | 'practice_mode'
    | 'ready'
    | 'cooldown';
}

/**
 * Evaluates availability for unlocking the NEXT hint tier:
 * - Tier 1: guiding question (on demand, no rigid 5-min block)
 * - Tier 2: relevant tool/command (instant in practice mode, 60s escalation in standard mode)
 * - Tier 3: full command solution (instant in practice mode, 90s escalation in standard mode)
 * Exam mode locks all hints completely.
 */
export function getNextHintAvailability(
  session: HintSessionState,
  missionId: string,
  examMode: boolean,
  nowMs = Date.now()
): HintAvailability {
  const currentTier = getMissionHintTier(session, missionId);

  if (examMode) {
    return {
      canUnlock: false,
      alreadyUnlocked: false,
      blockedByExamMode: true,
      remainingMs: 0,
      remainingSeconds: 0,
      currentTier: 0,
      nextTier: null,
      reason: 'exam_mode',
    };
  }

  if (currentTier >= 3) {
    return {
      canUnlock: true,
      alreadyUnlocked: true,
      blockedByExamMode: false,
      remainingMs: 0,
      remainingSeconds: 0,
      currentTier: 3,
      nextTier: null,
      reason: 'max_tier',
    };
  }

  const nextTier = (currentTier + 1) as HintTier;

  if (session.practiceMode) {
    return {
      canUnlock: true,
      alreadyUnlocked: false,
      blockedByExamMode: false,
      remainingMs: 0,
      remainingSeconds: 0,
      currentTier,
      nextTier,
      reason: 'practice_mode',
    };
  }

  // Standard mode: Tier 1 (guiding question) is available on demand; Tier 2 & 3 escalate gently
  if (nextTier === 1) {
    return {
      canUnlock: true,
      alreadyUnlocked: false,
      blockedByExamMode: false,
      remainingMs: 0,
      remainingSeconds: 0,
      currentTier,
      nextTier,
      reason: 'ready',
    };
  }

  const lastRef =
    session.missionLastUnlockMs?.[missionId] ??
    session.lastHintUnlockedMs ??
    session.sessionStartMs;
  const requiredDelay = nextTier === 2 ? TIER2_HINT_DELAY_MS : NEXT_HINT_DELAY_MS;
  const remainingMs = Math.max(0, lastRef + requiredDelay - nowMs);

  if (remainingMs <= 0) {
    return {
      canUnlock: true,
      alreadyUnlocked: false,
      blockedByExamMode: false,
      remainingMs: 0,
      remainingSeconds: 0,
      currentTier,
      nextTier,
      reason: 'ready',
    };
  }

  return {
    canUnlock: false,
    alreadyUnlocked: false,
    blockedByExamMode: false,
    remainingMs,
    remainingSeconds: Math.ceil(remainingMs / 1000),
    currentTier,
    nextTier,
    reason: 'cooldown',
  };
}

/**
 * Backward-compatible helper checking whether Tier 1 hint can be unlocked (or is already unlocked).
 */
export function getHintAvailability(
  session: HintSessionState,
  missionId: string,
  examMode: boolean,
  nowMs = Date.now()
): HintAvailability {
  const currentTier = getMissionHintTier(session, missionId);
  if (!examMode && currentTier >= 1) {
    return {
      canUnlock: true,
      alreadyUnlocked: true,
      blockedByExamMode: false,
      remainingMs: 0,
      remainingSeconds: 0,
      currentTier,
      nextTier: currentTier < 3 ? ((currentTier + 1) as HintTier) : null,
      reason: 'already_unlocked',
    };
  }
  return getNextHintAvailability(session, missionId, examMode, nowMs);
}

/**
 * Unlocks the next progressive hint tier for a mission (0 -> 1 -> 2 -> 3).
 */
export function unlockNextHintTierInSession(
  session: HintSessionState,
  missionId: string,
  nowMs = Date.now()
): { nextSession: HintSessionState; newlyUnlocked: boolean; newTier: HintTier } {
  const currentTier = getMissionHintTier(session, missionId);
  if (currentTier >= 3) {
    return { nextSession: session, newlyUnlocked: false, newTier: 3 };
  }
  const newTier = (currentTier + 1) as HintTier;
  const unlockedMissionIds = session.unlockedMissionIds.includes(missionId)
    ? session.unlockedMissionIds
    : [...session.unlockedMissionIds, missionId];
  const nextSession: HintSessionState = {
    ...session,
    hintsUnlockedCount: session.hintsUnlockedCount + 1,
    lastHintUnlockedMs: nowMs,
    unlockedMissionIds,
    missionHintTier: {
      ...(session.missionHintTier ?? {}),
      [missionId]: newTier,
    },
    missionLastUnlockMs: {
      ...(session.missionLastUnlockMs ?? {}),
      [missionId]: nowMs,
    },
  };
  saveHintSession(nextSession);
  return { nextSession, newlyUnlocked: true, newTier };
}

/**
 * Backward-compatible Tier 1 unlock helper.
 */
export function unlockHintInSession(
  session: HintSessionState,
  missionId: string,
  nowMs = Date.now()
): { nextSession: HintSessionState; newlyUnlocked: boolean } {
  if (getMissionHintTier(session, missionId) >= 1) {
    return { nextSession: session, newlyUnlocked: false };
  }
  const res = unlockNextHintTierInSession(session, missionId, nowMs);
  return { nextSession: res.nextSession, newlyUnlocked: res.newlyUnlocked };
}

export function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
