import {
  getNodeAt,
  hasNodePermission,
  resolvePath,
} from '../virtualState';
import { VirtualState } from '../../types/game';

export const SUPPORTED_COMMANDS: string[] = [
  'whoami', 'hostname', 'id', 'groups', 'pwd', 'cd', 'ls', 'stat', 'find',
  'mkdir', 'echo', 'cat', 'head', 'tail', 'less', 'cp', 'mv', 'rm', 'touch',
  'nano', 'man', 'lsblk', 'df', 'clear', 'exit', 'chmod', 'chown', 'adduser',
  'addgroup', 'groupadd', 'delgroup', 'useradd', 'usermod', 'deluser',
  'userdel', 'passwd', 'su', 'sudo', 'systemctl', 'journalctl', 'ps',
  'history', 'grep', 'sort', 'uniq', 'cut', 'wc', 'ip', 'ping', 'ss', 'nmap',
  'ufw', 'ssh', 'nc', 'curl', 'tar', 'gpg', 'openssl', 'nivel', 'shutdown',
  'sha256sum', 'help',
];

function longestCommonPrefix(items: string[]): string {
  if (items.length === 0) return '';
  let prefix = items[0];
  for (let i = 1; i < items.length; i++) {
    while (!items[i].startsWith(prefix)) {
      prefix = prefix.slice(0, -1);
      if (!prefix) return '';
    }
  }
  return prefix;
}

interface ActiveTokenSpan {
  start: number;
  raw: string;
  unquoted: string;
  quoteChar: '"' | "'" | null;
  priorTokens: string[];
}

/** Parse input into completed prior tokens + the trailing active token (respecting quotes) */
function parseActiveToken(input: string): ActiveTokenSpan {
  const priorTokens: string[] = [];
  let tokenStart = 0;
  let current = '';
  let quote: '"' | "'" | null = null;
  let inToken = false;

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
      if (!inToken) {
        tokenStart = i;
        inToken = true;
      }
      current += input[++i];
      continue;
    }
    if (ch === '"' || ch === "'") {
      if (!inToken) {
        tokenStart = i;
        inToken = true;
      }
      quote = ch;
      continue;
    }
    if (/\s/.test(ch)) {
      if (inToken) {
        priorTokens.push(current);
        current = '';
        inToken = false;
      }
      tokenStart = i + 1;
      continue;
    }
    if (!inToken) {
      tokenStart = i;
      inToken = true;
    }
    current += ch;
  }

  return {
    start: inToken ? tokenStart : input.length,
    raw: inToken ? input.slice(tokenStart) : '',
    unquoted: inToken ? current : '',
    quoteChar: quote,
    priorTokens,
  };
}

function formatCompletedToken(
  value: string,
  existingQuote: '"' | "'" | null,
  closed: boolean
): string {
  const needsQuotes = /\s/.test(value) || existingQuote !== null;
  if (!needsQuotes) return value;
  const q = existingQuote ?? '"';
  return closed ? `${q}${value}${q}` : `${q}${value}`;
}

function applyCompletion(
  input: string,
  span: ActiveTokenSpan,
  replacement: string,
  trailingSpace = false
): string {
  return `${input.slice(0, span.start)}${replacement}${trailingSpace ? ' ' : ''}`;
}

/**
 * Secure, POSIX-aware Tab completion:
 * - Enforces hasNodePermission(..., 'r') & ('x') before listing directory contents
 * - Completes commands after `sudo ` (and `sudo -u <user> `)
 * - Completes longest common prefix on multiple matches
 * - Auto-quotes filenames containing spaces (critical for Bandit Level 2)
 */
export function getAutocompleteSuggestions(
  state: VirtualState,
  input: string
): { completed: string; matches: string[] } {
  const span = parseActiveToken(input);
  const { priorTokens, unquoted, quoteChar } = span;

  // Determine whether we are completing a command name:
  // 1) first word
  // 2) immediately after `sudo`
  // 3) immediately after `sudo -u <user>`
  // 4) immediately after a pipe `|` or `&&` or `;`
  const lastPrior = priorTokens[priorTokens.length - 1];
  const completingCommand =
    priorTokens.length === 0 ||
    (priorTokens.length === 1 && priorTokens[0] === 'sudo') ||
    (priorTokens.length === 3 && priorTokens[0] === 'sudo' && priorTokens[1] === '-u') ||
    lastPrior === '|' ||
    lastPrior === '&&' ||
    lastPrior === ';';

  if (completingCommand && !unquoted.includes('/')) {
    const matches = SUPPORTED_COMMANDS.filter((c) => c.startsWith(unquoted)).sort();
    if (matches.length === 1) {
      return {
        completed: applyCompletion(input, span, matches[0], true),
        matches,
      };
    }
    if (matches.length > 1) {
      const lcp = longestCommonPrefix(matches);
      if (lcp.length > unquoted.length) {
        return { completed: applyCompletion(input, span, lcp, false), matches };
      }
    }
    return { completed: input, matches };
  }

  // Normalize command tokens ignoring leading `sudo` (or `sudo -u <user>`)
  let cmdOffset = 0;
  if (priorTokens[0] === 'sudo') {
    cmdOffset = priorTokens[1] === '-u' && priorTokens.length >= 3 ? 3 : 1;
  }
  const activeCmd = priorTokens[cmdOffset];
  const argPosition = priorTokens.length - cmdOffset; // 1 = first arg after activeCmd

  // Autocomplete service names after `systemctl <subcmd>`
  if (activeCmd === 'systemctl' && argPosition === 2) {
    const svcs = Object.keys(state.services)
      .filter((s) => s.startsWith(unquoted))
      .sort();
    if (svcs.length === 1) {
      return { completed: applyCompletion(input, span, svcs[0], false), matches: svcs };
    }
    if (svcs.length > 1) {
      const lcp = longestCommonPrefix(svcs);
      if (lcp.length > unquoted.length) {
        return { completed: applyCompletion(input, span, lcp, false), matches: svcs };
      }
    }
    return { completed: input, matches: svcs };
  }

  // Autocomplete usernames for `su - <user>` / `su <user>` / `passwd <user>` / `deluser <user>` / `userdel <user>`
  const userArgCmds = ['su', 'passwd', 'deluser', 'userdel', 'id', 'groups'];
  if (
    userArgCmds.includes(activeCmd) &&
    !unquoted.startsWith('-') &&
    !unquoted.includes('/') &&
    (argPosition === 1 || (activeCmd === 'su' && argPosition === 2 && priorTokens[cmdOffset + 1] === '-'))
  ) {
    const users = Object.keys(state.users)
      .filter((u) => u.startsWith(unquoted))
      .sort();
    if (users.length === 1) {
      return { completed: applyCompletion(input, span, users[0], false), matches: users };
    }
    if (users.length > 1) {
      const lcp = longestCommonPrefix(users);
      if (lcp.length > unquoted.length) {
        return { completed: applyCompletion(input, span, lcp, false), matches: users };
      }
    }
    return { completed: input, matches: users };
  }

  // Autocomplete filesystem paths WITH strict POSIX read + traverse permission checks
  const slashIdx = unquoted.lastIndexOf('/');
  const dirPart = slashIdx >= 0 ? unquoted.slice(0, slashIdx + 1) : '';
  const prefix = slashIdx >= 0 ? unquoted.slice(slashIdx + 1) : unquoted;
  const dirAbs = dirPart
    ? resolvePath(state, dirPart, state.currentUser)
    : state.cwd;
  const dirRes = getNodeAt(state, dirAbs, state.currentUser, true);
  if (
    !dirRes.node ||
    dirRes.node.type !== 'dir' ||
    !dirRes.node.children ||
    !hasNodePermission(state, dirRes.node, state.currentUser, 'r') ||
    !hasNodePermission(state, dirRes.node, state.currentUser, 'x')
  ) {
    return { completed: input, matches: [] };
  }

  const names = Object.keys(dirRes.node.children)
    .filter((n) => {
      if (n.startsWith('.') && !prefix.startsWith('.')) return false;
      return n.startsWith(prefix);
    })
    .sort();

  if (names.length === 1) {
    const node = dirRes.node.children[names[0]];
    const suffix = node.type === 'dir' ? '/' : '';
    const fullPath = `${dirPart}${names[0]}${suffix}`;
    const formatted = formatCompletedToken(fullPath, quoteChar, node.type !== 'dir');
    return {
      completed: applyCompletion(input, span, formatted, false),
      matches: names,
    };
  }

  if (names.length > 1) {
    const lcp = longestCommonPrefix(names);
    if (lcp.length > prefix.length) {
      const partialPath = `${dirPart}${lcp}`;
      const formatted = formatCompletedToken(partialPath, quoteChar, false);
      return {
        completed: applyCompletion(input, span, formatted, false),
        matches: names,
      };
    }
  }

  return { completed: input, matches: names };
}
