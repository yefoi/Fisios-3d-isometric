import { buildBanditSeedData } from '../data/banditLevels';
import {
  buildGroupContent,
  buildPasswdContent,
  buildShadowContent,
} from '../data/seedData';
import {
  FsNode,
  SnapshotEvidenceCondition,
  SnapshotRecord,
  VirtualState,
} from '../types/game';

export const AUTOSAVE_STORAGE_KEY = 'fisios_n0_autosave_v1';
export const SNAPSHOTS_STORAGE_KEY = 'fisios_n0_snapshots_v1';

export function cloneState(state: VirtualState): VirtualState {
  return JSON.parse(JSON.stringify(state)) as VirtualState;
}

export function getUserGroups(state: VirtualState, username: string): string[] {
  const user = state.users[username];
  if (!user) return [];
  const names = new Set<string>();
  for (const g of Object.values(state.groups)) {
    if (g.gid === user.gid || g.members.includes(username)) {
      names.add(g.name);
    }
  }
  return Array.from(names);
}

export function getPrimaryGroupName(state: VirtualState, username: string): string {
  const user = state.users[username];
  if (!user) return 'root';
  const found = Object.values(state.groups).find((g) => g.gid === user.gid);
  return found ? found.name : String(user.gid);
}

export function isUserInGroup(
  state: VirtualState,
  username: string,
  groupName: string
): boolean {
  return getUserGroups(state, username).includes(groupName);
}

export function isKaliSudoBroken(state: VirtualState): boolean {
  return !isUserInGroup(state, 'kali', 'sudo');
}

export function resolvePath(
  state: VirtualState,
  rawPath: string,
  actingUser = state.currentUser,
  cwd = state.cwd
): string {
  if (!rawPath || rawPath === '~') {
    return state.users[actingUser]?.home ?? '/home/kali';
  }
  let expanded = rawPath;
  if (expanded.startsWith('~/')) {
    const home = state.users[actingUser]?.home ?? '/home/kali';
    expanded = home + expanded.slice(1);
  }
  const combined = expanded.startsWith('/') ? expanded : `${cwd}/${expanded}`;
  const parts = combined.split('/');
  const stack: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      stack.pop();
    } else {
      stack.push(part);
    }
  }
  return '/' + stack.join('/');
}

export function getParentAndBase(absPath: string): { parent: string; base: string } {
  const clean = absPath === '/' ? '/' : absPath.replace(/\/+$/, '');
  if (clean === '/') return { parent: '/', base: '' };
  const idx = clean.lastIndexOf('/');
  const parent = idx === 0 ? '/' : clean.slice(0, idx);
  const base = clean.slice(idx + 1);
  return { parent, base };
}

export function formatMode(node: FsNode): string {
  const typeChar = node.type === 'dir' ? 'd' : '-';
  const bits = node.mode & 0o777;
  const triad = (shift: number) => {
    const v = (bits >> shift) & 0o7;
    return `${v & 4 ? 'r' : '-'}${v & 2 ? 'w' : '-'}${v & 1 ? 'x' : '-'}`;
  };
  return `${typeChar}${triad(6)}${triad(3)}${triad(0)}`;
}

export function formatModeOctal(mode: number): string {
  return (mode & 0o777).toString(8).padStart(3, '0');
}

/**
 * Evaluate POSIX r/w/x permissions for a given user on a node.
 * root always has full read/write/exec permissions (for files, exec checks any x bit if needed, but for dir traversal root always passes).
 */
export function hasNodePermission(
  state: VirtualState,
  node: FsNode,
  user: string,
  perm: 'r' | 'w' | 'x'
): boolean {
  if (user === 'root') return true;
  const bit = perm === 'r' ? 4 : perm === 'w' ? 2 : 1;
  const userGroups = getUserGroups(state, user);

  if (node.owner === user) {
    return Boolean(((node.mode >> 6) & 7) & bit);
  }
  if (userGroups.includes(node.group)) {
    return Boolean(((node.mode >> 3) & 7) & bit);
  }
  return Boolean((node.mode & 7) & bit);
}

export interface NodeLookupResult {
  node: FsNode | null;
  error?: 'ENOENT' | 'EACCES' | 'ENOTDIR';
  errorPath?: string;
}

/**
 * Resolve a path in the virtual filesystem while strictly enforcing execute ('x')
 * permission on every intermediate directory traversed.
 */
export function getNodeAt(
  state: VirtualState,
  absPath: string,
  actingUser = state.currentUser,
  enforceTraversal = true
): NodeLookupResult {
  if (absPath === '/') {
    return { node: state.fs };
  }
  const segments = absPath.split('/').filter(Boolean);
  let current: FsNode = state.fs;
  let walked = '';

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (current.type !== 'dir') {
      return { node: null, error: 'ENOTDIR', errorPath: walked || '/' };
    }
    if (enforceTraversal && !hasNodePermission(state, current, actingUser, 'x')) {
      return { node: null, error: 'EACCES', errorPath: absPath };
    }
    const next = current.children?.[seg];
    walked += '/' + seg;
    if (!next) {
      return { node: null, error: 'ENOENT', errorPath: absPath };
    }
    current = next;
  }
  return { node: current };
}

/** Direct lookup without permission checks (used by mission predicates & system internals) */
export function inspectNode(state: VirtualState, absPath: string): FsNode | null {
  return getNodeAt(state, absPath, 'root', false).node;
}

export function syncSystemEtcFiles(state: VirtualState): void {
  const etc = inspectNode(state, '/etc');
  if (!etc || etc.type !== 'dir' || !etc.children) return;
  if (etc.children.passwd) {
    etc.children.passwd.content = buildPasswdContent(state.users);
  }
  if (etc.children.group) {
    etc.children.group.content = buildGroupContent(state.groups);
  }
  if (etc.children.shadow) {
    etc.children.shadow.content = buildShadowContent(state.users);
  }
}

export function appendJournal(
  state: VirtualState,
  unit: string,
  message: string,
  pid = 1
): void {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  state.journal.push({
    id: `j-${state.journal.length + 1}-${Date.now()}`,
    timestamp: `Nov 30 ${hh}:${mm}:${ss}`,
    host: state.hostname,
    unit,
    pid,
    message,
    bootId: 1,
    today: true,
  });
}

export function parseChmodSpec(currentMode: number, spec: string): number | null {
  // 3-digit or 4-digit octal
  if (/^[0-7]{3,4}$/.test(spec)) {
    return parseInt(spec.slice(-3), 8);
  }

  // Symbolic syntax: e.g. u=rw,g=r,o= or g+w or a-x or +x
  let mode = currentMode & 0o777;
  const clauses = spec.split(',');
  for (const clause of clauses) {
    const match = clause.match(/^([ugoa]*)([+\-=])([rwx]*)$/);
    if (!match) return null;
    const [, whoRaw, op, permsRaw] = match;
    const who = whoRaw || 'a';
    let permBits = 0;
    if (permsRaw.includes('r')) permBits |= 4;
    if (permsRaw.includes('w')) permBits |= 2;
    if (permsRaw.includes('x')) permBits |= 1;

    const shifts: number[] = [];
    if (who.includes('u') || who.includes('a')) shifts.push(6);
    if (who.includes('g') || who.includes('a')) shifts.push(3);
    if (who.includes('o') || who.includes('a')) shifts.push(0);

    for (const shift of shifts) {
      const shifted = permBits << shift;
      const mask = 7 << shift;
      if (op === '+') {
        mode |= shifted;
      } else if (op === '-') {
        mode &= ~shifted;
      } else if (op === '=') {
        mode = (mode & ~mask) | shifted;
      }
    }
  }
  return mode;
}

export function computeSimpleSha256(input: string): string {
  // Deterministic SHA-256 implementation in pure JS (synchronous, works in browser & Node tests)
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  const bytes = new TextEncoder().encode(input);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const buf = new Uint8Array(paddedLen);
  buf.set(bytes);
  buf[bytes.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const rotr = (n: number, x: number) => (x >>> n) | (x << (32 - n));
  const w = new Uint32Array(64);

  for (let i = 0; i < paddedLen; i += 64) {
    for (let j = 0; j < 16; j++) {
      w[j] = view.getUint32(i + j * 4, false);
    }
    for (let j = 16; j < 64; j++) {
      const s0 = rotr(7, w[j - 15]) ^ rotr(18, w[j - 15]) ^ (w[j - 15] >>> 3);
      const s1 = rotr(17, w[j - 2]) ^ rotr(19, w[j - 2]) ^ (w[j - 2] >>> 10);
      w[j] = (w[j - 16] + s0 + w[j - 7] + s1) >>> 0;
    }
    let a = h0,
      b = h1,
      c = h2,
      d = h3,
      e = h4,
      f = h5,
      g = h6,
      h = h7;

    for (let j = 0; j < 64; j++) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[j] + w[j]) >>> 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((v) => v.toString(16).padStart(8, '0'))
    .join('');
}

// --- LocalStorage persistence for autosave & snapshots ---

export interface AutosaveResult {
  ok: boolean;
  reason?: 'quota' | 'blocked' | 'unavailable';
  message?: string;
}

export function saveAutosave(state: VirtualState): AutosaveResult {
  if (typeof window === 'undefined') {
    return { ok: true };
  }
  try {
    if (!window.localStorage) {
      return {
        ok: false,
        reason: 'unavailable',
        message: 'Almacenamiento local no disponible en este navegador.',
      };
    }
    window.localStorage.setItem(AUTOSAVE_STORAGE_KEY, JSON.stringify(state));
    return { ok: true };
  } catch (err) {
    const domErr = err as { name?: string; code?: number } | null;
    const isQuota =
      domErr?.name === 'QuotaExceededError' ||
      domErr?.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      domErr?.code === 22 ||
      domErr?.code === 1014;
    if (isQuota) {
      return {
        ok: false,
        reason: 'quota',
        message:
          'Cuota de almacenamiento llena: borra instantáneas antiguas para conservar el autoguardado.',
      };
    }
    return {
      ok: false,
      reason: 'blocked',
      message:
        'Almacenamiento local bloqueado (modo privado o permisos): tu progreso no se guardará al cerrar.',
    };
  }
}

/**
 * Backward-compatible hydration so previously saved VirtualState objects automatically
 * receive expansion fields and Post-Game Bandit levels without resetting campaign progress.
 */
export function hydrateVirtualState(raw: VirtualState): VirtualState {
  const state = cloneState(raw);
  state.dialogueProgress = state.dialogueProgress ?? {};
  state.examMode = Boolean(state.examMode);
  state.hintsUsed = typeof state.hintsUsed === 'number' ? state.hintsUsed : 0;
  state.lastScoredAction =
    typeof state.lastScoredAction === 'string' ? state.lastScoredAction : undefined;
  state.commandHistory = Array.isArray(state.commandHistory)
    ? state.commandHistory.filter((item): item is string => typeof item === 'string').slice(-100)
    : [];
  state.snapshotsUsed =
    typeof state.snapshotsUsed === 'number' ? state.snapshotsUsed : 0;
  state.banditSolvedLevels = Array.isArray(state.banditSolvedLevels)
    ? state.banditSolvedLevels
    : [];
  state.activeIncident = state.activeIncident ?? null;
  state.incidentHistory = Array.isArray(state.incidentHistory)
    ? state.incidentHistory
    : [];
  state.blackoutActive = Boolean(state.blackoutActive);
  state.rj45IntruderActive = Boolean(state.rj45IntruderActive);
  state.studentName = typeof state.studentName === 'string' ? state.studentName : '';
  state.examInterventions =
    state.examInterventions && typeof state.examInterventions === 'object'
      ? state.examInterventions
      : {};
  if (state.flags && typeof state.flags.saiInstalled !== 'boolean') {
    state.flags.saiInstalled = false;
  }
  state.learnedCommands = Array.isArray(state.learnedCommands)
    ? Array.from(new Set(state.learnedCommands.filter((c): c is string => typeof c === 'string')))
    : [];
  state.ufwActive = Boolean(state.ufwActive);
  state.ufwRules = Array.isArray(state.ufwRules) ? state.ufwRules : [];
  state.backupEncrypted = Boolean(state.backupEncrypted);
  if (
    !state.incidentDrillBest ||
    typeof state.incidentDrillBest.elapsedSec !== 'number' ||
    typeof state.incidentDrillBest.lossEur !== 'number'
  ) {
    state.incidentDrillBest = undefined;
  }
  state.incidentDrillRecords =
    state.incidentDrillRecords && typeof state.incidentDrillRecords === 'object'
      ? { ...state.incidentDrillRecords }
      : {};
  if (state.incidentDrillBest && !state.incidentDrillRecords.rj45_intrusion) {
    state.incidentDrillRecords.rj45_intrusion = state.incidentDrillBest;
  }

  // Ensure Bandit Reto Local users, groups, homes, service, and journal entries exist
  if (!state.users.nivel0) {
    const bandit = buildBanditSeedData();
    Object.assign(state.users, bandit.users);
    Object.assign(state.groups, bandit.groups);
    const homeDir = inspectNode(state, '/home');
    if (homeDir?.children) {
      for (const [k, v] of Object.entries(bandit.homeDirs)) {
        if (!homeDir.children[k]) homeDir.children[k] = v;
      }
    }
    const varDir = inspectNode(state, '/var');
    if (varDir?.children && !varDir.children['fisios-reto']) {
      varDir.children['fisios-reto'] = bandit.varRetoDir;
    }
    if (!state.services['fisios-reto-puerto']) {
      state.services['fisios-reto-puerto'] = bandit.service;
    }
    const hasRetoLog = state.journal.some((e) => e.unit === 'fisios-reto-daemon');
    if (!hasRetoLog) {
      state.journal.push(...bandit.journalEntries);
    }
    syncSystemEtcFiles(state);
  }
  return state;
}

export function loadAutosave(): VirtualState | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(AUTOSAVE_STORAGE_KEY);
    if (!raw) return null;
    return hydrateVirtualState(JSON.parse(raw) as VirtualState);
  } catch {
    return null;
  }
}

export function clearAutosave(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(AUTOSAVE_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function listSnapshots(): SnapshotRecord[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(SNAPSHOTS_STORAGE_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as SnapshotRecord[];
    return list.map((s) => ({ ...s, state: hydrateVirtualState(s.state) }));
  } catch {
    return [];
  }
}

export function saveSnapshot(
  name: string,
  description: string,
  state: VirtualState,
  evidence?: {
    missionId?: string;
    evidenceConditions?: SnapshotEvidenceCondition[];
    verifyMission1?: boolean;
  }
): SnapshotRecord[] {
  const existing = listSnapshots();
  const nextState = cloneState(state);
  const kaliSecured =
    nextState.users.kali?.password !== 'kali' &&
    Boolean(nextState.flags.suKaliRejectedOldPass);

  if (evidence?.verifyMission1 && kaliSecured) {
    nextState.flags.snapshotNivelacionSaved = true;
  } else if (
    kaliSecured &&
    (name.toLowerCase().includes('nivelacion-a05') ||
      name.toLowerCase().includes('a05'))
  ) {
    nextState.flags.snapshotNivelacionSaved = true;
  }

  const record: SnapshotRecord = {
    id: `snap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim() || `instantanea-${existing.length + 1}`,
    createdAt: new Date().toLocaleString('es-ES', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
    }),
    description: description.trim() || 'Punto de restauración del laboratorio V1',
    missionId: evidence?.missionId,
    evidenceConditions: evidence?.evidenceConditions,
    state: nextState,
  };
  const updated = [record, ...existing.filter((s) => s.name !== record.name)];
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(SNAPSHOTS_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Ignore
    }
  }
  return updated;
}

export function deleteSnapshot(id: string): SnapshotRecord[] {
  const updated = listSnapshots().filter((s) => s.id !== id);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(SNAPSHOTS_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Ignore
    }
  }
  return updated;
}

export function ensureInitialSnapshot(initialState: VirtualState): SnapshotRecord[] {
  const existing = listSnapshots();
  if (existing.length > 0) return existing;
  return saveSnapshot(
    'A03-importada',
    'Estado base recién importado de V1 (usuario kali con sudo activo)',
    initialState
  );
}
