export const HINT_SESSION_STORAGE_KEY = 'fisios_n0_hint_session_v1';

export const FIRST_HINT_DELAY_MS = 5 * 60 * 1000; // 5 minutes
export const NEXT_HINT_DELAY_MS = 2 * 60 * 1000; // 2 minutes

export interface HintSessionState {
  sessionStartMs: number;
  hintsUnlockedCount: number;
  lastHintUnlockedMs: number | null;
  unlockedMissionIds: string[];
  practiceMode: boolean;
}

export function createHintSession(nowMs = Date.now()): HintSessionState {
  return {
    sessionStartMs: nowMs,
    hintsUnlockedCount: 0,
    lastHintUnlockedMs: null,
    unlockedMissionIds: [],
    practiceMode: false,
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
    return {
      sessionStartMs:
        typeof parsed.sessionStartMs === 'number' ? parsed.sessionStartMs : nowMs,
      hintsUnlockedCount:
        typeof parsed.hintsUnlockedCount === 'number' ? parsed.hintsUnlockedCount : 0,
      lastHintUnlockedMs:
        typeof parsed.lastHintUnlockedMs === 'number' ? parsed.lastHintUnlockedMs : null,
      unlockedMissionIds: Array.isArray(parsed.unlockedMissionIds)
        ? parsed.unlockedMissionIds
        : [],
      practiceMode: Boolean(parsed.practiceMode),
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

export interface HintAvailability {
  canUnlock: boolean;
  alreadyUnlocked: boolean;
  blockedByExamMode: boolean;
  remainingMs: number;
  remainingSeconds: number;
  reason: 'already_unlocked' | 'exam_mode' | 'practice_mode' | 'ready' | 'cooldown';
}

export function getHintAvailability(
  session: HintSessionState,
  missionId: string,
  examMode: boolean,
  nowMs = Date.now()
): HintAvailability {
  if (examMode) {
    return {
      canUnlock: false,
      alreadyUnlocked: false,
      blockedByExamMode: true,
      remainingMs: 0,
      remainingSeconds: 0,
      reason: 'exam_mode',
    };
  }

  if (session.unlockedMissionIds.includes(missionId)) {
    return {
      canUnlock: true,
      alreadyUnlocked: true,
      blockedByExamMode: false,
      remainingMs: 0,
      remainingSeconds: 0,
      reason: 'already_unlocked',
    };
  }

  if (session.practiceMode) {
    return {
      canUnlock: true,
      alreadyUnlocked: false,
      blockedByExamMode: false,
      remainingMs: 0,
      remainingSeconds: 0,
      reason: 'practice_mode',
    };
  }

  const unlockAt =
    session.hintsUnlockedCount === 0
      ? session.sessionStartMs + FIRST_HINT_DELAY_MS
      : (session.lastHintUnlockedMs ?? session.sessionStartMs) + NEXT_HINT_DELAY_MS;

  const remainingMs = Math.max(0, unlockAt - nowMs);
  if (remainingMs <= 0) {
    return {
      canUnlock: true,
      alreadyUnlocked: false,
      blockedByExamMode: false,
      remainingMs: 0,
      remainingSeconds: 0,
      reason: 'ready',
    };
  }

  return {
    canUnlock: false,
    alreadyUnlocked: false,
    blockedByExamMode: false,
    remainingMs,
    remainingSeconds: Math.ceil(remainingMs / 1000),
    reason: 'cooldown',
  };
}

export function unlockHintInSession(
  session: HintSessionState,
  missionId: string,
  nowMs = Date.now()
): { nextSession: HintSessionState; newlyUnlocked: boolean } {
  if (session.unlockedMissionIds.includes(missionId)) {
    return { nextSession: session, newlyUnlocked: false };
  }
  const nextSession: HintSessionState = {
    ...session,
    hintsUnlockedCount: session.hintsUnlockedCount + 1,
    lastHintUnlockedMs: nowMs,
    unlockedMissionIds: [...session.unlockedMissionIds, missionId],
  };
  saveHintSession(nextSession);
  return { nextSession, newlyUnlocked: true };
}

export function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
