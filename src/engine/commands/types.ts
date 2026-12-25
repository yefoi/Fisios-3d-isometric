import {
  formatMode,
  getNodeAt,
  getParentAndBase,
  getPrimaryGroupName,
  hasNodePermission,
  resolvePath,
} from '../virtualState';
import { FsNode, LogEntry, VirtualState } from '../../types/game';

export interface InteractivePrompt {
  kind:
    | 'sudo_password'
    | 'su_password'
    | 'su_expired_current'
    | 'su_expired_new'
    | 'su_expired_confirm'
    | 'passwd_current'
    | 'passwd_new'
    | 'passwd_confirm'
    | 'adduser_password'
    | 'adduser_fullname'
    | 'ssh_password'
    | 'gpg_passphrase';
  promptText: string;
  maskInput: boolean;
  payload: Record<string, string>;
}

export interface CommandResult {
  state: VirtualState;
  output: string;
  exitCode: number;
  clear?: boolean;
  openNano?: {
    path: string;
    content: string;
    readOnly: boolean;
  };
  openLess?: {
    title: string;
    content: string;
  };
  followJournal?: {
    unitFilter: string | null;
  };
  offerSnapshot?: boolean;
  prompt?: InteractivePrompt;
}

export interface StageOutcome {
  output?: string;
  exitCode?: number;
  clear?: boolean;
  openNano?: CommandResult['openNano'];
  openLess?: CommandResult['openLess'];
  followJournal?: CommandResult['followJournal'];
  offerSnapshot?: boolean;
  prompt?: InteractivePrompt;
  /** Used when a command delegates to another stage (e.g. sudo) */
  delegatedResult?: CommandResult;
}

export interface StageContext {
  state: VirtualState;
  cmd: string;
  args: string[];
  rawArgs: string[];
  stdin: string;
  actingUser: string;
  rawCommandForLog: string;
  viaSudo: boolean;
  isPiped: boolean;
  executeSubStage: (
    subTokens: string[],
    subStdin: string,
    subUser: string,
    subRaw: string,
    subViaSudo: boolean,
    subIsPiped: boolean
  ) => CommandResult;
}

export function formatJournalEntry(e: LogEntry): string {
  return `${e.timestamp} ${e.host} ${e.unit}[${e.pid}]: ${e.message}`;
}

export function journalEntryMatchesUnit(
  e: LogEntry,
  unitFilter: string | null
): boolean {
  if (!unitFilter) return true;
  const normalized = unitFilter.replace(/\.service$/, '').toLowerCase();
  return (
    e.unit.toLowerCase() === normalized ||
    e.message.toLowerCase().includes(normalized)
  );
}

export function recordBanditLevelSolved(state: VirtualState, level: number): void {
  if (level < 0 || level > 7) return;
  if (!Array.isArray(state.banditSolvedLevels)) {
    state.banditSolvedLevels = [];
  }
  if (!state.banditSolvedLevels.includes(level)) {
    state.banditSolvedLevels = [...state.banditSolvedLevels, level].sort((a, b) => a - b);
  }
}

/** Tokenize a command line preserving single/double quotes, backslash escapes, pipes, and redirections */
export function tokenizeLine(input: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  let hadTokenChars = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quote) {
      if (ch === '\\' && quote === '"' && i + 1 < input.length) {
        current += input[++i];
      } else if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
      continue;
    }
    if (ch === '\\' && i + 1 < input.length) {
      current += input[++i];
      hadTokenChars = true;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      hadTokenChars = true;
      continue;
    }
    if (ch === '|') {
      if (hadTokenChars) {
        tokens.push(current);
        current = '';
        hadTokenChars = false;
      }
      tokens.push('|');
      continue;
    }
    if (ch === '>') {
      if (hadTokenChars) {
        tokens.push(current);
        current = '';
        hadTokenChars = false;
      }
      if (input[i + 1] === '>') {
        tokens.push('>>');
        i++;
      } else {
        tokens.push('>');
      }
      continue;
    }
    if (/\s/.test(ch)) {
      if (hadTokenChars) {
        tokens.push(current);
        current = '';
        hadTokenChars = false;
      }
      continue;
    }
    current += ch;
    hadTokenChars = true;
  }
  if (hadTokenChars) tokens.push(current);
  return tokens;
}

export interface ChainedCommandSegment {
  command: string;
  operatorBefore: null | '&&' | ';';
}

/** Split a command line on unquoted '&&' and ';' operators */
export function splitChainedCommands(input: string): ChainedCommandSegment[] {
  const segments: ChainedCommandSegment[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  let pendingOp: null | '&&' | ';' = null;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quote) {
      current += ch;
      if (ch === '\\' && quote === '"' && i + 1 < input.length) {
        current += input[++i];
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === '\\' && i + 1 < input.length) {
      current += ch + input[++i];
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === '&' && input[i + 1] === '&') {
      const trimmed = current.trim();
      if (trimmed) {
        segments.push({ command: trimmed, operatorBefore: pendingOp });
      }
      pendingOp = '&&';
      current = '';
      i++;
      continue;
    }
    if (ch === ';') {
      const trimmed = current.trim();
      if (trimmed) {
        segments.push({ command: trimmed, operatorBefore: pendingOp });
      }
      pendingOp = ';';
      current = '';
      continue;
    }
    current += ch;
  }
  const tail = current.trim();
  if (tail) {
    segments.push({ command: tail, operatorBefore: pendingOp });
  }
  return segments;
}

export function serializeRemainingChain(segments: ChainedCommandSegment[]): string {
  return segments
    .map((seg, idx) =>
      idx === 0 ? seg.command : `${seg.operatorBefore ?? ';'} ${seg.command}`
    )
    .join(' ');
}

/** Expand simple {a,b,c} brace expressions */
export function expandBraces(token: string): string[] {
  const match = token.match(/^(.*)\{([^{}]+)\}(.*)$/);
  if (!match) return [token];
  const [, prefix, inner, suffix] = match;
  if (!inner.includes(',')) return [token];
  const items = inner.split(',');
  const result: string[] = [];
  for (const item of items) {
    for (const expanded of expandBraces(`${prefix}${item}${suffix}`)) {
      result.push(expanded);
    }
  }
  return result;
}

/** Expand wildcard '*' against current virtual filesystem */
export function expandGlob(
  state: VirtualState,
  token: string,
  actingUser: string
): string[] {
  const braceExpanded = expandBraces(token);
  const out: string[] = [];
  for (const raw of braceExpanded) {
    if (!raw.includes('*')) {
      out.push(raw);
      continue;
    }
    const resolved = resolvePath(state, raw, actingUser);
    const { parent, base } = getParentAndBase(resolved);
    const parentLookup = getNodeAt(state, parent, actingUser, true);
    if (
      !parentLookup.node ||
      parentLookup.node.type !== 'dir' ||
      !parentLookup.node.children ||
      !hasNodePermission(state, parentLookup.node, actingUser, 'r')
    ) {
      out.push(raw);
      continue;
    }
    const escaped = base
      .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
      .replace(/\*/g, '.*');
    const regex = new RegExp(`^${escaped}$`);
    const matches = Object.keys(parentLookup.node.children)
      .filter((name) => {
        if (name.startsWith('.') && !base.startsWith('.')) return false;
        return regex.test(name);
      })
      .sort()
      .map((name) => (parent === '/' ? `/${name}` : `${parent}/${name}`));

    if (matches.length > 0) {
      out.push(...matches);
    } else {
      out.push(raw);
    }
  }
  return out;
}

export function formatSize(bytes: number, human: boolean): string {
  if (!human) return String(bytes);
  if (bytes < 1024) return `${bytes}`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}K`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}M`;
}

export function nodeSize(node: FsNode): number {
  if (node.type === 'dir') return 4096;
  return node.size ?? (node.content ? new TextEncoder().encode(node.content).length : 0);
}

export function formatLsLongLine(
  state: VirtualState,
  node: FsNode,
  displayName: string,
  human: boolean
): string {
  const modeStr = formatMode(node);
  const links = node.type === 'dir' ? Object.keys(node.children ?? {}).length + 2 : 1;
  const ownerDisplay = state.users[node.owner] ? node.owner : node.owner;
  const groupDisplay = state.groups[node.group] ? node.group : node.group;
  const sizeStr = formatSize(nodeSize(node), human).padStart(5, ' ');
  return `${modeStr} ${String(links).padStart(2, ' ')} ${ownerDisplay.padEnd(8, ' ')} ${groupDisplay.padEnd(10, ' ')} ${sizeStr} ${node.mtime} ${displayName}`;
}

export function writeFileContent(
  state: VirtualState,
  absPath: string,
  content: string,
  actingUser: string,
  append: boolean
): string | null {
  const { parent, base } = getParentAndBase(absPath);
  if (!base) return `bash: ${absPath}: Es un directorio`;
  const parentRes = getNodeAt(state, parent, actingUser, true);
  if (!parentRes.node) {
    if (parentRes.error === 'EACCES') {
      if (absPath.startsWith('/srv/recepcion') && actingUser === 'kali') {
        state.flags.kaliBlockedOnSrvRecepcion = true;
      }
      return `bash: ${absPath}: Permiso denegado`;
    }
    return `bash: ${absPath}: No existe el archivo o el directorio`;
  }
  if (parentRes.node.type !== 'dir') {
    return `bash: ${absPath}: No es un directorio`;
  }
  if (!hasNodePermission(state, parentRes.node, actingUser, 'x')) {
    if (absPath.startsWith('/srv/recepcion') && actingUser === 'kali') {
      state.flags.kaliBlockedOnSrvRecepcion = true;
    }
    return `bash: ${absPath}: Permiso denegado`;
  }

  const existing = parentRes.node.children?.[base];
  if (existing) {
    if (existing.type === 'dir') {
      return `bash: ${absPath}: Es un directorio`;
    }
    if (!hasNodePermission(state, existing, actingUser, 'w')) {
      if (absPath.startsWith('/srv/recepcion') && actingUser === 'kali') {
        state.flags.kaliBlockedOnSrvRecepcion = true;
      }
      return `bash: ${absPath}: Permiso denegado`;
    }
    existing.content = append ? (existing.content ?? '') + content : content;
    existing.mtime = 'Nov 30 10:15';
    return null;
  }

  if (!hasNodePermission(state, parentRes.node, actingUser, 'w')) {
    if (absPath.startsWith('/srv/recepcion') && actingUser === 'kali') {
      state.flags.kaliBlockedOnSrvRecepcion = true;
    }
    return `bash: ${absPath}: Permiso denegado`;
  }

  parentRes.node.children = parentRes.node.children ?? {};
  parentRes.node.children[base] = {
    name: base,
    type: 'file',
    owner: actingUser,
    group: getPrimaryGroupName(state, actingUser),
    mode: 0o644,
    content,
    mtime: 'Nov 30 10:15',
  };
  return null;
}

export function createDirectoryPath(
  state: VirtualState,
  absPath: string,
  actingUser: string,
  parents: boolean
): string | null {
  if (absPath === '/') return null;
  const segments = absPath.split('/').filter(Boolean);
  let cur: FsNode = state.fs;
  let walked = '';

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const isLast = i === segments.length - 1;
    walked += '/' + seg;

    if (cur.type !== 'dir') {
      return `mkdir: no se puede crear el directorio '${absPath}': No es un directorio`;
    }
    if (!hasNodePermission(state, cur, actingUser, 'x')) {
      return `mkdir: no se puede crear el directorio '${absPath}': Permiso denegado`;
    }

    const existing = cur.children?.[seg];
    if (existing) {
      if (isLast && !parents) {
        return `mkdir: no se puede crear el directorio '${absPath}': El archivo ya existe`;
      }
      if (existing.type !== 'dir') {
        return `mkdir: no se puede crear el directorio '${absPath}': El archivo ya existe`;
      }
      cur = existing;
      continue;
    }

    if (!isLast && !parents) {
      return `mkdir: no se puede crear el directorio '${absPath}': No existe el archivo o el directorio`;
    }
    if (!hasNodePermission(state, cur, actingUser, 'w')) {
      if (absPath.startsWith('/srv/recepcion') && actingUser === 'kali') {
        state.flags.kaliBlockedOnSrvRecepcion = true;
      }
      return `mkdir: no se puede crear el directorio '${walked}': Permiso denegado`;
    }

    cur.children = cur.children ?? {};
    const nextDir: FsNode = {
      name: seg,
      type: 'dir',
      owner: actingUser,
      group: getPrimaryGroupName(state, actingUser),
      mode: 0o755,
      children: {},
      mtime: 'Nov 30 10:15',
    };
    cur.children[seg] = nextDir;
    cur = nextDir;
  }
  return null;
}

export function cloneFsNode(
  node: FsNode,
  newName: string,
  owner: string,
  group: string
): FsNode {
  const copy: FsNode = {
    ...node,
    name: newName,
    owner,
    group,
  };
  if (node.children) {
    copy.children = {};
    for (const [k, child] of Object.entries(node.children)) {
      copy.children[k] = cloneFsNode(child, k, owner, group);
    }
  }
  return copy;
}
