import {
  appendJournal,
  cloneState,
  computeSimpleSha256,
  formatMode,
  getNodeAt,
  getParentAndBase,
  getPrimaryGroupName,
  getUserGroups,
  hasNodePermission,
  inspectNode,
  isUserInGroup,
  parseChmodSpec,
  resolvePath,
  syncSystemEtcFiles,
} from './virtualState';
import { BANDIT_LEVELS, BANDIT_PASSWORDS } from '../data/banditLevels';
import {
  FsNode,
  LogEntry,
  TerminalSessionContext,
  VirtualState,
} from '../types/game';

export interface InteractivePrompt {
  kind:
    | 'sudo_password'
    | 'su_password'
    | 'passwd_current'
    | 'passwd_new'
    | 'passwd_confirm'
    | 'adduser_password'
    | 'adduser_fullname';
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

function recordBanditLevelSolved(state: VirtualState, level: number): void {
  if (level < 0 || level > 7) return;
  if (!Array.isArray(state.banditSolvedLevels)) {
    state.banditSolvedLevels = [];
  }
  if (!state.banditSolvedLevels.includes(level)) {
    state.banditSolvedLevels = [...state.banditSolvedLevels, level].sort((a, b) => a - b);
  }
}

const MAN_PAGES: Record<string, string> = {
  ls: `LS(1)                    Manual de usuario Fisios                    LS(1)

NOMBRE
       ls - listar contenido de directorios

SINOPSIS
       ls [OPCIÓN]... [ARCHIVO]...

OPCIONES CLAVE
       -a     No ocultar entradas que empiezan por .
       -d     Listar los propios directorios, no su contenido
       -h     Con -l, mostrar tamaños legibles (K, M, G)
       -l     Usar formato de listado largo (permisos, dueño, grupo, tamaño)
       -R     Listar subdirectorios de forma recursiva

EJEMPLOS
       ls -la ~/fisios
       ls -ld /srv/recepcion`,

  chmod: `CHMOD(1)                 Manual de usuario Fisios                 CHMOD(1)

NOMBRE
       chmod - cambiar los bits de modo (permisos POSIX) de archivos

SINOPSIS
       chmod [MODO-OCTAL | MODO-SIMBÓLICO] ARCHIVO...

MODO OCTAL (3 dígitos: dueño, grupo, otros)
       4 = lectura (r), 2 = escritura (w), 1 = ejecución/travesía (x)
       750 -> rwxr-x---   |   770 -> rwxrwx---   |   640 -> rw-r-----

MODO SIMBÓLICO
       [u|g|o|a][+|-|=][r|w|x]
       Ejemplo: chmod u=rw,g=r,o= ~/fisios/pacientes/paciente-001.txt`,

  ss: `SS(8)                    Manual de administración                 SS(8)

NOMBRE
       ss - utilidad para investigar sockets de red

SINOPSIS
       ss [OPCIONES]

OPCIONES CLAVE
       -t     Mostrar sockets TCP
       -u     Mostrar sockets UDP
       -l     Mostrar solo sockets en escucha (LISTEN)
       -n     No resolver nombres de servicio (mostrar puertos numéricos)
       -p     Mostrar el proceso y PID que usa el socket (requiere sudo para procesos de root)

EJEMPLO
       sudo ss -tlnp | grep 4486`,

  nmap: `NMAP(1)                  Manual de auditoría de red              NMAP(1)

NOMBRE
       nmap - herramienta de exploración de red y auditoría de puertos

AVISO LEGAL
       Solo está permitido escanear equipos propios o autorizados (127.0.0.1 / V1).

OPCIONES CLAVE
       nmap 127.0.0.1               Escanea los 1000 puertos TCP más comunes
       nmap -p- 127.0.0.1           Escanea los 65535 puertos TCP completos
       nmap -sV -p 22,4486 127.0.0.1 Detecta servicio y versión real en puertos`,

  systemctl: `SYSTEMCTL(1)             Control de servicios systemd        SYSTEMCTL(1)

NOMBRE
       systemctl - inspeccionar y controlar el gestor de servicios systemd

SUBCOMANDOS
       status <unidad|PID>   Muestra estado, PID y registros recientes
       start <unidad>        Arranca el servicio (requiere sudo)
       stop <unidad>         Detiene el servicio (requiere sudo)
       enable <unidad>       Habilita el arranque automático al iniciar el equipo
       disable <unidad>      Deshabilita el arranque automático
       is-enabled <unidad>   Consulta si arranca automáticamente`,

  journalctl: `JOURNALCTL(1)            Consulta de bitácora del sistema    JOURNALCTL(1)

NOMBRE
       journalctl - consultar el diario de eventos de systemd

OPCIONES CLAVE
       -b             Mostrar entradas del arranque actual
       -f             Seguir entradas nuevas en tiempo real (salir con Ctrl+C)
       -n <N>         Limitar salida a las últimas N líneas
       -u <unidad>    Filtrar por unidad/servicio (ej. fisios-arranque, ssh, su)
       --since today  Mostrar solo entradas registradas hoy

EJEMPLOS
       journalctl -b | grep -e "FAILED" -e "authentication failure" | wc -l
       journalctl -f  (ideal en Terminal A mientras ejecutas comandos en Terminal B)`,
};

/** Tokenize a command line preserving single/double quotes, pipes, and redirections */
function tokenizeLine(input: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  let hadTokenChars = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quote) {
      if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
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

interface ChainedCommandSegment {
  command: string;
  operatorBefore: null | '&&' | ';';
}

/** Split a command line on unquoted '&&' and ';' operators */
function splitChainedCommands(input: string): ChainedCommandSegment[] {
  const segments: ChainedCommandSegment[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  let pendingOp: null | '&&' | ';' = null;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quote) {
      current += ch;
      if (ch === quote) quote = null;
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

function serializeRemainingChain(segments: ChainedCommandSegment[]): string {
  return segments
    .map((seg, idx) =>
      idx === 0 ? seg.command : `${seg.operatorBefore ?? ';'} ${seg.command}`
    )
    .join(' ');
}

/** Expand simple {a,b,c} brace expressions */
function expandBraces(token: string): string[] {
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
function expandGlob(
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

function formatSize(bytes: number, human: boolean): string {
  if (!human) return String(bytes);
  if (bytes < 1024) return `${bytes}`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}K`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}M`;
}

function nodeSize(node: FsNode): number {
  if (node.type === 'dir') return 4096;
  return node.size ?? (node.content ? new TextEncoder().encode(node.content).length : 0);
}

function formatLsLongLine(
  state: VirtualState,
  node: FsNode,
  displayName: string,
  human: boolean
): string {
  const modeStr = formatMode(node);
  const links = node.type === 'dir' ? Object.keys(node.children ?? {}).length + 2 : 1;
  // If user or group was deleted, show numeric UID/GID
  const ownerDisplay = state.users[node.owner] ? node.owner : node.owner;
  const groupDisplay = state.groups[node.group] ? node.group : node.group;
  const sizeStr = formatSize(nodeSize(node), human).padStart(5, ' ');
  return `${modeStr} ${String(links).padStart(2, ' ')} ${ownerDisplay.padEnd(8, ' ')} ${groupDisplay.padEnd(10, ' ')} ${sizeStr} ${node.mtime} ${displayName}`;
}

function writeFileContent(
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
  // POSIX requires execute ('x') bit on parent directory to access/create any child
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

function createDirectoryPath(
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

function cloneFsNode(node: FsNode, newName: string, owner: string, group: string): FsNode {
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

function executeSingleStage(
  state: VirtualState,
  rawTokens: string[],
  stdin: string,
  actingUser: string,
  rawCommandForLog: string,
  viaSudo = false,
  isPiped = false
): CommandResult {
  if (rawTokens.length === 0) {
    return { state, output: '', exitCode: 0 };
  }

  // Handle redirection on this stage
  let redirectMode: '>' | '>>' | null = null;
  let redirectTarget: string | null = null;
  const stageTokens: string[] = [];

  for (let i = 0; i < rawTokens.length; i++) {
    if (rawTokens[i] === '>' || rawTokens[i] === '>>') {
      redirectMode = rawTokens[i] as '>' | '>>';
      redirectTarget = rawTokens[i + 1] ?? null;
      i++;
    } else {
      stageTokens.push(rawTokens[i]);
    }
  }

  if (stageTokens.length === 0) {
    return { state, output: '', exitCode: 0 };
  }

  const cmd = stageTokens[0];
  const rawArgs = stageTokens.slice(1);

  // --help support
  if (rawArgs.includes('--help') && MAN_PAGES[cmd]) {
    return { state, output: MAN_PAGES[cmd], exitCode: 0 };
  }

  // Expand braces and globs for args (except grep patterns / echo text)
  const skipGlob = cmd === 'echo' || cmd === 'grep' || cmd === 'sudo';
  const args = skipGlob
    ? rawArgs
    : rawArgs.flatMap((a) => (a.startsWith('-') ? [a] : expandGlob(state, a, actingUser)));

  let output = '';
  let exitCode = 0;
  let clear = false;
  let openNano: CommandResult['openNano'];
  let openLess: CommandResult['openLess'];
  let followJournal: CommandResult['followJournal'];
  let offerSnapshot = false;
  let prompt: InteractivePrompt | undefined;

  const finalize = (): CommandResult => {
    if (redirectMode && redirectTarget && !prompt && !openNano && !openLess && !followJournal) {
      const targetAbs = resolvePath(state, redirectTarget, actingUser);
      const err = writeFileContent(
        state,
        targetAbs,
        output.endsWith('\n') || output === '' ? output : output + '\n',
        actingUser,
        redirectMode === '>>'
      );
      if (err) {
        return { state, output: err, exitCode: 1 };
      }
      return { state, output: '', exitCode: 0 };
    }
    return {
      state,
      output,
      exitCode,
      clear,
      openNano,
      openLess,
      followJournal,
      offerSnapshot,
      prompt,
    };
  };

  switch (cmd) {
    case 'clear': {
      clear = true;
      break;
    }

    case 'help': {
      output = [
        'Comandos disponibles en V1-Terminal (Fisios · Auditoría N0):',
        '  Sistema:    whoami, hostname, id, groups, pwd, cd, ls, mkdir, touch, echo, cat,',
        '              head, tail, less, cp, mv, rm, nano, man, lsblk, df, sha256sum, clear, exit',
        '  Usuarios:   chmod, chown, adduser, addgroup, useradd, usermod, deluser, passwd, su, sudo',
        '  Servicios:  systemctl, journalctl (-f en vivo), grep, wc, shutdown now',
        '  Red:        ip a, ip -br a, ip r, ping -c <n>, ss -tlnp, nmap, nc, curl',
        '  Reto Local: nivel (instrucciones), su - nivel0 (clave: nivel0 · 8 niveles tipo Bandit)',
        '  Soporta tuberías (|), redirecciones (> y >>), comodines (*), Tab y Split View.',
      ].join('\n');
      break;
    }

    case 'whoami': {
      output = actingUser;
      break;
    }

    case 'hostname': {
      output = state.hostname;
      break;
    }

    case 'pwd': {
      output = state.cwd;
      break;
    }

    case 'groups': {
      const target = args[0] ?? actingUser;
      if (!state.users[target]) {
        output = `groups: '${target}': no existe ese usuario`;
        exitCode = 1;
      } else {
        const gs = getUserGroups(state, target);
        output = args[0] ? `${target} : ${gs.join(' ')}` : gs.join(' ');
      }
      break;
    }

    case 'id': {
      const target = args[0] ?? actingUser;
      const u = state.users[target];
      if (!u) {
        output = `id: '${target}': no existe ese usuario`;
        exitCode = 1;
      } else {
        const pGroup = getPrimaryGroupName(state, target);
        const gs = getUserGroups(state, target).map((gn) => {
          const g = state.groups[gn];
          return g ? `${g.gid}(${g.name})` : gn;
        });
        output = `uid=${u.uid}(${u.username}) gid=${u.gid}(${pGroup}) grupos=${gs.join(',')}`;
      }
      break;
    }

    case 'cd': {
      const targetRaw = args[0] ?? '~';
      const targetAbs = resolvePath(state, targetRaw, actingUser);
      const res = getNodeAt(state, targetAbs, actingUser, true);
      if (!res.node) {
        if (res.error === 'EACCES') {
          if (targetAbs.startsWith('/srv/recepcion') && actingUser === 'kali') {
            state.flags.kaliBlockedOnSrvRecepcion = true;
          }
          output = `cd: ${targetRaw}: Permiso denegado`;
        } else {
          output = `cd: ${targetRaw}: No existe el archivo o el directorio`;
        }
        exitCode = 1;
      } else if (res.node.type !== 'dir') {
        output = `cd: ${targetRaw}: No es un directorio`;
        exitCode = 1;
      } else if (!hasNodePermission(state, res.node, actingUser, 'x')) {
        if (targetAbs.startsWith('/srv/recepcion') && actingUser === 'kali') {
          state.flags.kaliBlockedOnSrvRecepcion = true;
        }
        output = `cd: ${targetRaw}: Permiso denegado`;
        exitCode = 1;
      } else {
        state.cwd = targetAbs;
      }
      break;
    }

    case 'ls': {
      let showAll = false;
      let longFmt = false;
      let dirOnly = false;
      let human = false;
      let recursive = false;
      let onePerLine = false;
      const targets: string[] = [];

      for (const a of args) {
        if (a.startsWith('-') && a.length > 1) {
          for (const flag of a.slice(1)) {
            if (flag === 'a') showAll = true;
            else if (flag === 'l') longFmt = true;
            else if (flag === 'd') dirOnly = true;
            else if (flag === 'h') human = true;
            else if (flag === 'R') recursive = true;
            else if (flag === '1') onePerLine = true;
          }
        } else {
          targets.push(a);
        }
      }
      if (targets.length === 0) targets.push('.');

      const lines: string[] = [];
      const listDir = (node: FsNode, absPath: string, header?: string) => {
        if (!hasNodePermission(state, node, actingUser, 'r')) {
          if (absPath.startsWith('/srv/recepcion') && actingUser === 'kali') {
            state.flags.kaliBlockedOnSrvRecepcion = true;
          }
          lines.push(`ls: no se puede abrir el directorio '${header ?? absPath}': Permiso denegado`);
          exitCode = 1;
          return;
        }
        // In POSIX, ls -l requires execute ('x') on the directory to stat its entries
        const canStatEntries = hasNodePermission(state, node, actingUser, 'x');
        if (longFmt && !canStatEntries) {
          if (absPath.startsWith('/srv/recepcion') && actingUser === 'kali') {
            state.flags.kaliBlockedOnSrvRecepcion = true;
          }
          lines.push(`ls: no se puede acceder a '${header ?? absPath}': Permiso denegado`);
          exitCode = 1;
          return;
        }
        if (header) lines.push(`${header}:`);
        const names = Object.keys(node.children ?? {}).sort();
        const visible = showAll ? ['.', '..', ...names] : names.filter((n) => !n.startsWith('.'));

        if (longFmt) {
          lines.push(`total ${visible.length * 4}`);
          for (const n of visible) {
            if (n === '.' || n === '..') {
              lines.push(formatLsLongLine(state, node, n, human));
            } else {
              const child = node.children![n];
              lines.push(formatLsLongLine(state, child, n, human));
            }
          }
        } else if (isPiped || onePerLine) {
          for (const n of visible) {
            lines.push(n);
          }
        } else {
          lines.push(visible.join('  '));
        }

        if (recursive && canStatEntries) {
          for (const n of names) {
            if (!showAll && n.startsWith('.')) continue;
            const child = node.children![n];
            if (child.type === 'dir') {
              const subPath = absPath === '/' ? `/${n}` : `${absPath}/${n}`;
              lines.push('');
              listDir(child, subPath, subPath);
            }
          }
        }
      };

      for (let i = 0; i < targets.length; i++) {
        const rawT = targets[i];
        const abs = resolvePath(state, rawT, actingUser);
        const res = getNodeAt(state, abs, actingUser, true);
        if (!res.node) {
          if (res.error === 'EACCES' && abs.startsWith('/srv/recepcion') && actingUser === 'kali') {
            state.flags.kaliBlockedOnSrvRecepcion = true;
          }
          lines.push(
            `ls: no se puede acceder a '${rawT}': ${
              res.error === 'EACCES' ? 'Permiso denegado' : 'No existe el archivo o el directorio'
            }`
          );
          exitCode = 1;
          continue;
        }
        if (res.node.type === 'file' || dirOnly) {
          if (longFmt) {
            lines.push(formatLsLongLine(state, res.node, rawT, human));
          } else {
            lines.push(rawT);
          }
        } else {
          if (i > 0) lines.push('');
          listDir(res.node, abs, targets.length > 1 || recursive ? rawT : undefined);
        }
      }
      output = lines.join('\n');
      break;
    }

    case 'mkdir': {
      let parents = false;
      const targets: string[] = [];
      for (const a of args) {
        if (a === '-p') parents = true;
        else targets.push(a);
      }
      if (targets.length === 0) {
        output = 'mkdir: falta un operando';
        exitCode = 1;
        break;
      }
      const errs: string[] = [];
      for (const t of targets) {
        const abs = resolvePath(state, t, actingUser);
        const err = createDirectoryPath(state, abs, actingUser, parents);
        if (err) errs.push(err);
      }
      if (errs.length > 0) {
        output = errs.join('\n');
        exitCode = 1;
      }
      break;
    }

    case 'touch': {
      if (args.length === 0) {
        output = 'touch: falta un operando de archivo';
        exitCode = 1;
        break;
      }
      const errs: string[] = [];
      for (const t of args) {
        const abs = resolvePath(state, t, actingUser);
        const existing = getNodeAt(state, abs, actingUser, true);
        if (existing.error === 'EACCES') {
          if (abs.startsWith('/srv/recepcion') && actingUser === 'kali') {
            state.flags.kaliBlockedOnSrvRecepcion = true;
          }
          errs.push(`touch: no se puede efectuar 'touch' sobre '${t}': Permiso denegado`);
        } else if (existing.node) {
          if (!hasNodePermission(state, existing.node, actingUser, 'w')) {
            if (abs.startsWith('/srv/recepcion') && actingUser === 'kali') {
              state.flags.kaliBlockedOnSrvRecepcion = true;
            }
            errs.push(`touch: no se puede efectuar 'touch' sobre '${t}': Permiso denegado`);
          } else {
            existing.node.mtime = 'Nov 30 10:18';
          }
        } else {
          const err = writeFileContent(state, abs, '', actingUser, false);
          if (err) {
            errs.push(err.replace(/^bash:/, 'touch:'));
          }
        }
      }
      if (errs.length > 0) {
        output = errs.join('\n');
        exitCode = 1;
      }
      break;
    }

    case 'echo': {
      output = args.join(' ');
      break;
    }

    case 'cat': {
      if (args.length === 0) {
        output = stdin;
        break;
      }
      const parts: string[] = [];
      for (const t of args) {
        const abs = resolvePath(state, t, actingUser);
        const res = getNodeAt(state, abs, actingUser, true);
        if (!res.node) {
          parts.push(
            `cat: ${t}: ${
              res.error === 'EACCES' ? 'Permiso denegado' : 'No existe el archivo o el directorio'
            }`
          );
          exitCode = 1;
        } else if (res.node.type === 'dir') {
          parts.push(`cat: ${t}: Es un directorio`);
          exitCode = 1;
        } else if (!hasNodePermission(state, res.node, actingUser, 'r')) {
          parts.push(`cat: ${t}: Permiso denegado`);
          exitCode = 1;
        } else {
          if (abs === '/home/nivel7/informe-B.txt') {
            recordBanditLevelSolved(state, 7);
          }
          parts.push((res.node.content ?? '').replace(/\n$/, ''));
        }
      }
      output = parts.join('\n');
      break;
    }

    case 'head':
    case 'tail': {
      let count = 10;
      const files: string[] = [];
      for (let i = 0; i < args.length; i++) {
        const a = args[i];
        if (a === '-n' && args[i + 1]) {
          count = Math.max(0, parseInt(args[i + 1], 10) || 10);
          i++;
        } else if (/^-\d+$/.test(a)) {
          count = Math.max(0, parseInt(a.slice(1), 10) || 10);
        } else if (!a.startsWith('-')) {
          files.push(a);
        }
      }

      const sliceText = (text: string) => {
        const allLines = text.replace(/\n$/, '').split('\n');
        return cmd === 'head'
          ? allLines.slice(0, count).join('\n')
          : allLines.slice(-count).join('\n');
      };

      if (files.length === 0) {
        output = stdin ? sliceText(stdin) : '';
        break;
      }
      const outParts: string[] = [];
      for (const f of files) {
        const abs = resolvePath(state, f, actingUser);
        const res = getNodeAt(state, abs, actingUser, true);
        if (!res.node || res.node.type !== 'file') {
          outParts.push(`${cmd}: no se puede abrir '${f}' para lectura: No existe el archivo`);
          exitCode = 1;
        } else if (!hasNodePermission(state, res.node, actingUser, 'r')) {
          outParts.push(`${cmd}: no se puede abrir '${f}' para lectura: Permiso denegado`);
          exitCode = 1;
        } else {
          outParts.push(sliceText(res.node.content ?? ''));
        }
      }
      output = outParts.join('\n');
      break;
    }

    case 'less': {
      if (args.length === 0 && stdin) {
        openLess = { title: 'Entrada estándar (less)', content: stdin };
        break;
      }
      const f = args[0];
      if (!f) {
        output = 'less: indica un archivo para visualizar';
        exitCode = 1;
        break;
      }
      const abs = resolvePath(state, f, actingUser);
      const res = getNodeAt(state, abs, actingUser, true);
      if (!res.node || res.node.type !== 'file') {
        output = `less: ${f}: No existe el archivo`;
        exitCode = 1;
      } else if (!hasNodePermission(state, res.node, actingUser, 'r')) {
        output = `less: ${f}: Permiso denegado`;
        exitCode = 1;
      } else {
        if (abs === '/home/nivel7/informe-B.txt') {
          recordBanditLevelSolved(state, 7);
        }
        openLess = { title: abs, content: res.node.content ?? '' };
      }
      break;
    }

    case 'nano': {
      const f = args[0];
      if (!f) {
        output = 'nano: especifica un nombre de archivo (ej. nano ~/fisios/pacientes/paciente-001.txt)';
        exitCode = 1;
        break;
      }
      const abs = resolvePath(state, f, actingUser);
      const res = getNodeAt(state, abs, actingUser, true);
      if (res.error === 'EACCES') {
        output = `nano: ${f}: Permiso denegado`;
        exitCode = 1;
        break;
      }
      if (res.node) {
        if (res.node.type === 'dir') {
          output = `nano: '${f}' es un directorio`;
          exitCode = 1;
          break;
        }
        if (!hasNodePermission(state, res.node, actingUser, 'r')) {
          output = `nano: ${f}: Permiso denegado`;
          exitCode = 1;
          break;
        }
        openNano = {
          path: abs,
          content: res.node.content ?? '',
          readOnly: !hasNodePermission(state, res.node, actingUser, 'w'),
        };
      } else {
        const { parent } = getParentAndBase(abs);
        const pRes = getNodeAt(state, parent, actingUser, true);
        if (pRes.error === 'EACCES' || (pRes.node && !hasNodePermission(state, pRes.node, actingUser, 'x'))) {
          output = `nano: ${f}: Permiso denegado`;
          exitCode = 1;
          break;
        }
        if (!pRes.node || pRes.node.type !== 'dir') {
          output = `nano: el directorio padre '${parent}' no existe`;
          exitCode = 1;
          break;
        }
        openNano = {
          path: abs,
          content: '',
          readOnly: !hasNodePermission(state, pRes.node, actingUser, 'w'),
        };
      }
      break;
    }

    case 'cp': {
      const recursive = args.includes('-r') || args.includes('-R');
      const paths = args.filter((a) => !a.startsWith('-'));
      if (paths.length < 2) {
        output = 'cp: falta el archivo de destino';
        exitCode = 1;
        break;
      }
      const destRaw = paths[paths.length - 1];
      const sources = paths.slice(0, -1);
      const destAbs = resolvePath(state, destRaw, actingUser);
      const destLookup = getNodeAt(state, destAbs, actingUser, true);

      const errs: string[] = [];
      for (const s of sources) {
        const srcAbs = resolvePath(state, s, actingUser);
        const srcRes = getNodeAt(state, srcAbs, actingUser, true);
        if (!srcRes.node) {
          errs.push(
            `cp: no se puede efectuar 'stat' sobre '${s}': ${
              srcRes.error === 'EACCES' ? 'Permiso denegado' : 'No existe el archivo'
            }`
          );
          continue;
        }
        if (srcRes.node.type === 'dir' && !recursive) {
          errs.push(`cp: omitiendo el directorio '${s}' (usa -r)`);
          continue;
        }
        if (!hasNodePermission(state, srcRes.node, actingUser, 'r')) {
          errs.push(`cp: no se puede abrir '${s}': Permiso denegado`);
          continue;
        }
        const targetAbs =
          destLookup.node?.type === 'dir'
            ? `${destAbs === '/' ? '' : destAbs}/${srcRes.node.name}`
            : destAbs;
        const { parent, base } = getParentAndBase(targetAbs);
        const pRes = getNodeAt(state, parent, actingUser, true);
        if (
          !pRes.node ||
          pRes.node.type !== 'dir' ||
          !hasNodePermission(state, pRes.node, actingUser, 'w') ||
          !hasNodePermission(state, pRes.node, actingUser, 'x')
        ) {
          errs.push(`cp: no se puede crear '${targetAbs}': Permiso denegado`);
          continue;
        }
        pRes.node.children = pRes.node.children ?? {};
        pRes.node.children[base] = cloneFsNode(
          srcRes.node,
          base,
          actingUser,
          getPrimaryGroupName(state, actingUser)
        );
      }
      if (errs.length > 0) {
        output = errs.join('\n');
        exitCode = 1;
      }
      break;
    }

    case 'mv': {
      const paths = args.filter((a) => !a.startsWith('-'));
      if (paths.length < 2) {
        output = 'mv: falta el destino';
        exitCode = 1;
        break;
      }
      const destRaw = paths[paths.length - 1];
      const sources = paths.slice(0, -1);
      const destAbs = resolvePath(state, destRaw, actingUser);
      const destLookup = getNodeAt(state, destAbs, actingUser, true);

      const errs: string[] = [];
      for (const s of sources) {
        const srcAbs = resolvePath(state, s, actingUser);
        const srcRes = getNodeAt(state, srcAbs, actingUser, true);
        if (!srcRes.node) {
          errs.push(
            `mv: no se puede efectuar 'stat' sobre '${s}': ${
              srcRes.error === 'EACCES' ? 'Permiso denegado' : 'No existe el archivo'
            }`
          );
          continue;
        }
        const { parent: srcParent, base: srcBase } = getParentAndBase(srcAbs);
        const spRes = getNodeAt(state, srcParent, actingUser, true);
        if (
          !spRes.node ||
          !hasNodePermission(state, spRes.node, actingUser, 'w') ||
          !hasNodePermission(state, spRes.node, actingUser, 'x')
        ) {
          errs.push(`mv: no se puede mover '${s}': Permiso denegado`);
          continue;
        }
        const targetAbs =
          destLookup.node?.type === 'dir'
            ? `${destAbs === '/' ? '' : destAbs}/${srcBase}`
            : destAbs;
        const { parent: dstParent, base: dstBase } = getParentAndBase(targetAbs);
        const dpRes = getNodeAt(state, dstParent, actingUser, true);
        if (
          !dpRes.node ||
          dpRes.node.type !== 'dir' ||
          !hasNodePermission(state, dpRes.node, actingUser, 'w') ||
          !hasNodePermission(state, dpRes.node, actingUser, 'x')
        ) {
          errs.push(`mv: no se puede mover a '${targetAbs}': Permiso denegado`);
          continue;
        }
        const moved = srcRes.node;
        delete spRes.node.children![srcBase];
        moved.name = dstBase;
        dpRes.node.children = dpRes.node.children ?? {};
        dpRes.node.children[dstBase] = moved;
      }
      if (errs.length > 0) {
        output = errs.join('\n');
        exitCode = 1;
      }
      break;
    }

    case 'rm': {
      let recursive = false;
      let force = false;
      const targets: string[] = [];
      for (const a of args) {
        if (a.startsWith('-') && a.length > 1) {
          if (a.includes('r') || a.includes('R')) recursive = true;
          if (a.includes('f')) force = true;
        } else {
          targets.push(a);
        }
      }
      if (targets.length === 0) {
        output = 'rm: falta un operando';
        exitCode = 1;
        break;
      }
      const errs: string[] = [];
      for (const t of targets) {
        const abs = resolvePath(state, t, actingUser);
        if (abs === '/' || abs === '/etc' || abs === '/home') {
          errs.push(`rm: operación protegida sobre '${abs}'`);
          continue;
        }
        const res = getNodeAt(state, abs, actingUser, true);
        if (!res.node) {
          if (res.error === 'EACCES') {
            errs.push(`rm: no se puede borrar '${t}': Permiso denegado`);
          } else if (!force) {
            errs.push(`rm: no se puede borrar '${t}': No existe el archivo o el directorio`);
          }
          continue;
        }
        if (res.node.type === 'dir' && !recursive) {
          errs.push(`rm: no se puede borrar '${t}': Es un directorio (usa -r)`);
          continue;
        }
        const { parent, base } = getParentAndBase(abs);
        const pRes = getNodeAt(state, parent, actingUser, true);
        if (
          !pRes.node ||
          !hasNodePermission(state, pRes.node, actingUser, 'w') ||
          !hasNodePermission(state, pRes.node, actingUser, 'x')
        ) {
          errs.push(`rm: no se puede borrar '${t}': Permiso denegado`);
          continue;
        }
        delete pRes.node.children![base];
      }
      if (errs.length > 0) {
        output = errs.join('\n');
        exitCode = 1;
      }
      break;
    }

    case 'chmod': {
      let recursive = false;
      const positional: string[] = [];
      let sawSpec = false;
      for (const a of args) {
        if (!sawSpec && (a === '-R' || a === '--recursive')) {
          recursive = true;
        } else if (!sawSpec && (a === '-v' || a === '-f' || a === '-c')) {
          continue;
        } else if (!sawSpec && a === '--') {
          sawSpec = true;
        } else {
          positional.push(a);
          sawSpec = true;
        }
      }
      if (positional.length < 2) {
        output = 'chmod: uso: chmod [-R] <modo> <archivo...>';
        exitCode = 1;
        break;
      }
      const [spec, ...targets] = positional;
      if (parseChmodSpec(0o755, spec) === null) {
        output = `chmod: modo inválido: '${spec}'`;
        exitCode = 1;
        break;
      }
      const errs: string[] = [];

      const applyNode = (node: FsNode, absPath: string) => {
        if (actingUser !== 'root' && node.owner !== actingUser) {
          errs.push(`chmod: cambiando permisos de '${absPath}': Operación no permitida`);
          return;
        }
        const nextMode = parseChmodSpec(node.mode, spec);
        if (nextMode === null) {
          errs.push(`chmod: modo inválido: '${spec}'`);
          return;
        }
        node.mode = nextMode;
        if (absPath.endsWith('/fisios/facturas') && (nextMode & 0o777) === 0o777) {
          state.flags.facturasWas777 = true;
        }
        if (recursive && node.type === 'dir' && node.children) {
          for (const [k, ch] of Object.entries(node.children)) {
            applyNode(ch, `${absPath}/${k}`);
          }
        }
      };

      for (const t of targets) {
        const abs = resolvePath(state, t, actingUser);
        const res = getNodeAt(state, abs, actingUser, true);
        if (!res.node) {
          errs.push(
            `chmod: no se puede acceder a '${t}': ${
              res.error === 'EACCES' ? 'Permiso denegado' : 'No existe el archivo o el directorio'
            }`
          );
          continue;
        }
        applyNode(res.node, abs);
      }
      if (errs.length > 0) {
        output = errs.join('\n');
        exitCode = 1;
      }
      break;
    }

    case 'chown': {
      const recursive = args.includes('-R');
      const positional = args.filter((a) => !a.startsWith('-'));
      if (positional.length < 2) {
        output = 'chown: uso: chown [-R] <dueño[:grupo]> <archivo...>';
        exitCode = 1;
        break;
      }
      if (actingUser !== 'root') {
        output = 'chown: operación no permitida (usa sudo)';
        exitCode = 1;
        break;
      }
      const [ownerSpec, ...targets] = positional;
      const [newOwner, newGroup] = ownerSpec.split(':');
      if (newOwner && !state.users[newOwner]) {
        output = `chown: usuario inválido: '${newOwner}'`;
        exitCode = 1;
        break;
      }
      if (newGroup && !state.groups[newGroup]) {
        output = `chown: grupo inválido: '${newGroup}'`;
        exitCode = 1;
        break;
      }

      const errs: string[] = [];
      const applyOwner = (node: FsNode) => {
        if (newOwner) node.owner = newOwner;
        if (newGroup) node.group = newGroup;
        if (recursive && node.type === 'dir' && node.children) {
          for (const ch of Object.values(node.children)) {
            applyOwner(ch);
          }
        }
      };

      for (const t of targets) {
        const abs = resolvePath(state, t, actingUser);
        const res = getNodeAt(state, abs, actingUser, true);
        if (!res.node) {
          errs.push(`chown: no se puede acceder a '${t}': No existe el archivo o el directorio`);
          continue;
        }
        applyOwner(res.node);
      }
      if (errs.length > 0) {
        output = errs.join('\n');
        exitCode = 1;
      }
      break;
    }

    case 'addgroup': {
      if (actingUser !== 'root') {
        output = 'addgroup: solo root puede añadir un grupo al sistema (usa sudo).';
        exitCode = 1;
        break;
      }
      const gname = args[0];
      if (!gname) {
        output = 'addgroup: especifica el nombre del grupo.';
        exitCode = 1;
        break;
      }
      if (state.groups[gname]) {
        output = `addgroup: El grupo '${gname}' ya existe.`;
        exitCode = 1;
        break;
      }
      const gid = state.nextGid++;
      state.groups[gname] = { name: gname, gid, members: [] };
      syncSystemEtcFiles(state);
      output = `Añadiendo el grupo '${gname}' (GID ${gid}) ...\nHecho.`;
      break;
    }

    case 'adduser': {
      if (actingUser !== 'root') {
        output = 'adduser: solo root puede añadir usuarios o grupos (usa sudo).';
        exitCode = 1;
        break;
      }
      if (args.length === 2) {
        const [uname, gname] = args;
        if (!state.users[uname]) {
          output = `adduser: El usuario '${uname}' no existe.`;
          exitCode = 1;
          break;
        }
        if (!state.groups[gname]) {
          output = `adduser: El grupo '${gname}' no existe.`;
          exitCode = 1;
          break;
        }
        if (!state.groups[gname].members.includes(uname)) {
          state.groups[gname].members.push(uname);
        }
        syncSystemEtcFiles(state);
        output = `Añadiendo al usuario '${uname}' al grupo '${gname}' ...\nHecho.`;
        break;
      }
      if (args.length === 1) {
        const uname = args[0];
        if (state.users[uname]) {
          output = `adduser: El usuario '${uname}' ya existe.`;
          exitCode = 1;
          break;
        }
        prompt = {
          kind: 'adduser_password',
          promptText: `Nueva contraseña para ${uname}:`,
          maskInput: true,
          payload: { username: uname },
        };
        output = `Añadiendo el usuario '${uname}' ...`;
        break;
      }
      output = 'adduser: uso: sudo adduser <usuario>  |  sudo adduser <usuario> <grupo>';
      exitCode = 1;
      break;
    }

    case 'useradd': {
      if (actingUser !== 'root') {
        output = 'useradd: Permiso denegado (usa sudo).';
        exitCode = 1;
        break;
      }
      let createHome = false;
      let comment = '';
      let extraGroups: string[] = [];
      let shell = '/bin/bash';
      let uname = '';

      for (let i = 0; i < args.length; i++) {
        const a = args[i];
        if (a === '-m') createHome = true;
        else if (a === '-c' && args[i + 1]) {
          comment = args[++i];
        } else if (a === '-G' && args[i + 1]) {
          extraGroups = args[++i].split(',').filter(Boolean);
        } else if (a === '-s' && args[i + 1]) {
          shell = args[++i];
        } else if (!a.startsWith('-')) {
          uname = a;
        }
      }

      if (!uname) {
        output = 'useradd: uso: sudo useradd [-m] [-c "Nombre"] [-G grupos] [-s shell] <usuario>';
        exitCode = 1;
        break;
      }
      if (state.users[uname]) {
        output = `useradd: el usuario '${uname}' ya existe`;
        exitCode = 1;
        break;
      }
      for (const g of extraGroups) {
        if (!state.groups[g]) {
          output = `useradd: el grupo '${g}' no existe`;
          exitCode = 1;
          return finalize();
        }
      }

      const uid = state.nextUid++;
      const gid = state.nextGid++;
      state.groups[uname] = { name: uname, gid, members: [uname] };
      for (const g of extraGroups) {
        if (!state.groups[g].members.includes(uname)) {
          state.groups[g].members.push(uname);
        }
      }
      state.users[uname] = {
        username: uname,
        uid,
        gid,
        fullName: comment || uname,
        home: `/home/${uname}`,
        shell,
        password: `${uname}123`,
        locked: false,
        passwordExpired: false,
        lastPasswordChange: '2026-11-30',
      };
      if (createHome) {
        const homeParent = inspectNode(state, '/home');
        if (homeParent?.children) {
          homeParent.children[uname] = {
            name: uname,
            type: 'dir',
            owner: uname,
            group: uname,
            mode: 0o750,
            children: {},
            mtime: 'Nov 30 10:20',
          };
        }
      }
      syncSystemEtcFiles(state);
      appendJournal(state, 'useradd', `new user: name=${uname}, UID=${uid}, GID=${gid}`, 901);
      break;
    }

    case 'usermod': {
      if (actingUser !== 'root') {
        output = 'usermod: Permiso denegado (usa sudo).';
        exitCode = 1;
        break;
      }
      let append = false;
      let groupList: string[] | null = null;
      let lock = false;
      let unlock = false;
      let uname = '';

      for (let i = 0; i < args.length; i++) {
        const a = args[i];
        if (a === '-a') append = true;
        else if ((a === '-aG' || a === '-Ga') && args[i + 1]) {
          append = true;
          groupList = args[++i].split(',').filter(Boolean);
        } else if (a === '-G' && args[i + 1]) {
          groupList = args[++i].split(',').filter(Boolean);
        } else if (a === '-L') lock = true;
        else if (a === '-U') unlock = true;
        else if (!a.startsWith('-')) uname = a;
      }

      if (!uname || !state.users[uname]) {
        output = `usermod: el usuario '${uname || '?'}' no existe`;
        exitCode = 1;
        break;
      }

      if (lock) {
        state.users[uname].locked = true;
        if (uname === 'pablo') state.flags.pabloWasLocked = true;
        appendJournal(state, 'usermod', `lock user '${uname}' password`, 904);
      }
      if (unlock) {
        state.users[uname].locked = false;
        appendJournal(state, 'usermod', `unlock user '${uname}' password`, 904);
      }
      if (groupList) {
        for (const g of groupList) {
          if (!state.groups[g]) {
            output = `usermod: el grupo '${g}' no existe`;
            exitCode = 1;
            return finalize();
          }
        }
        const primaryGid = state.users[uname].gid;
        if (!append) {
          // Real Linux trap: -G without -a replaces ALL supplementary groups (including sudo!)
          for (const g of Object.values(state.groups)) {
            if (g.gid !== primaryGid) {
              g.members = g.members.filter((m) => m !== uname);
            }
          }
        }
        for (const g of groupList) {
          if (!state.groups[g].members.includes(uname)) {
            state.groups[g].members.push(uname);
          }
        }
        if (uname === 'kali' && !isUserInGroup(state, 'kali', 'sudo')) {
          state.sudoAuthenticated = false;
        }
        appendJournal(
          state,
          'usermod',
          `change user '${uname}' groups (${append ? 'append' : 'replace'}): ${groupList.join(',')}`,
          904
        );
      }
      syncSystemEtcFiles(state);
      break;
    }

    case 'deluser': {
      if (actingUser !== 'root') {
        output = 'deluser: solo root puede eliminar usuarios (usa sudo).';
        exitCode = 1;
        break;
      }
      const uname = args.find((a) => !a.startsWith('-'));
      if (!uname || !state.users[uname]) {
        output = `deluser: El usuario '${uname || '?'}' no existe.`;
        exitCode = 1;
        break;
      }
      if (uname === 'root' || uname === 'kali') {
        output = `deluser: no se permite eliminar la cuenta de sistema '${uname}'.`;
        exitCode = 1;
        break;
      }
      const oldUid = String(state.users[uname].uid);
      const oldGid = String(state.users[uname].gid);
      // Leave /home/<uname> and any user-owned files orphaned with numeric UID/GID
      const orphanize = (n: FsNode) => {
        if (n.owner === uname) n.owner = oldUid;
        if (n.group === uname) n.group = oldGid;
        if (n.children) Object.values(n.children).forEach(orphanize);
      };
      orphanize(state.fs);
      delete state.users[uname];
      for (const g of Object.values(state.groups)) {
        g.members = g.members.filter((m) => m !== uname);
      }
      if (state.groups[uname] && state.groups[uname].members.length === 0) {
        delete state.groups[uname];
      }
      if (uname === 'pablo') state.flags.pabloWasDeleted = true;
      syncSystemEtcFiles(state);
      appendJournal(state, 'deluser', `delete user '${uname}' (UID ${oldUid})`, 908);
      output = `Eliminando al usuario '${uname}' ...\nAviso: el directorio /home/${uname} se conserva con propietario numérico ${oldUid}:${oldGid}.\nHecho.`;
      break;
    }

    case 'passwd': {
      const statusFlag = args.includes('-S');
      const expireFlag = args.includes('-e');
      const targetUser = args.find((a) => !a.startsWith('-')) ?? actingUser;
      const u = state.users[targetUser];
      if (!u) {
        output = `passwd: el usuario '${targetUser}' no existe`;
        exitCode = 1;
        break;
      }
      if (statusFlag) {
        const st = u.locked ? 'L' : 'P';
        const dt = u.passwordExpired ? '1970-01-01' : u.lastPasswordChange;
        output = `${u.username} ${st} ${dt} 0 99999 7 -1`;
        break;
      }
      if (expireFlag) {
        if (actingUser !== 'root') {
          output = 'passwd: solo root puede caducar contraseñas (usa sudo).';
          exitCode = 1;
          break;
        }
        u.passwordExpired = true;
        u.lastPasswordChange = '1970-01-01';
        syncSystemEtcFiles(state);
        output = 'passwd: la información de caducidad de la contraseña ha cambiado.';
        break;
      }
      if (targetUser !== actingUser && actingUser !== 'root') {
        output = 'passwd: no puedes ver o modificar la contraseña de otro usuario sin sudo.';
        exitCode = 1;
        break;
      }
      if (actingUser === 'root') {
        prompt = {
          kind: 'passwd_new',
          promptText: `Nueva contraseña para ${targetUser}:`,
          maskInput: true,
          payload: { targetUser },
        };
      } else {
        prompt = {
          kind: 'passwd_current',
          promptText: `Contraseña actual para ${targetUser}:`,
          maskInput: true,
          payload: { targetUser },
        };
      }
      break;
    }

    case 'su': {
      const loginShell = args.includes('-') || args.includes('-l');
      const targetUser = args.filter((a) => a !== '-' && a !== '-l')[0] ?? 'root';
      const u = state.users[targetUser];
      if (!u) {
        output = `su: el usuario ${targetUser} no existe o la entrada de usuario no contiene toda la información requerida`;
        exitCode = 1;
        break;
      }
      if (actingUser === 'root') {
        state.userStack.push({
          user: state.currentUser,
          cwd: state.cwd,
          sudoAuthenticated: state.sudoAuthenticated,
        });
        state.currentUser = targetUser;
        state.sudoAuthenticated = false;
        if (loginShell) {
          state.cwd = u.home;
        } else {
          const curNode = getNodeAt(state, state.cwd, targetUser, true).node;
          if (!curNode || !hasNodePermission(state, curNode, targetUser, 'x')) {
            state.cwd = u.home;
          }
        }
        appendJournal(
          state,
          'su',
          `pam_unix(su-l:session): session opened for user ${targetUser}(uid=${u.uid}) by root(uid=0)`,
          1201
        );
        if (targetUser === 'lucia') {
          state.flags.suLuciaSucceeded = true;
        }
        const banditMatch = targetUser.match(/^nivel([1-7])$/);
        if (banditMatch) {
          recordBanditLevelSolved(state, parseInt(banditMatch[1], 10) - 1);
        }
        break;
      }
      prompt = {
        kind: 'su_password',
        promptText: `Contraseña para ${targetUser}:`,
        maskInput: true,
        payload: { targetUser, loginShell: loginShell ? '1' : '0' },
      };
      break;
    }

    case 'exit': {
      if (state.userStack.length > 0) {
        const prev = state.userStack.pop()!;
        appendJournal(
          state,
          'su',
          `pam_unix(su-l:session): session closed for user ${state.currentUser}`,
          1202
        );
        state.currentUser = prev.user;
        state.cwd = prev.cwd;
        state.sudoAuthenticated = prev.sudoAuthenticated ?? false;
        output = 'logout';
      } else {
        output = 'Sesión principal de V1-Terminal activa (usa el botón cerrar para minimizar la ventana).';
      }
      break;
    }

    case 'sudo': {
      if (args.length === 0) {
        output = 'uso: sudo [-l | -i | -u usuario] <comando>';
        exitCode = 1;
        break;
      }
      const canSudo =
        actingUser === 'root' || isUserInGroup(state, actingUser, 'sudo');
      if (!canSudo) {
        appendJournal(
          state,
          'sudo',
          `${actingUser} : user NOT in sudoers ; TTY=pts/0 ; PWD=${state.cwd} ; COMMAND=${args.join(' ')}`,
          1305
        );
        output = `${actingUser} no está en el archivo sudoers. Se informará de este incidente.\n[Aviso Fisios] Si perdiste sudo tras usar 'usermod -G' sin '-a', abre el panel "Instantáneas" para restaurar un punto guardado.`;
        exitCode = 1;
        break;
      }

      if (actingUser !== 'root' && !state.sudoAuthenticated) {
        prompt = {
          kind: 'sudo_password',
          promptText: `[sudo] contraseña para ${actingUser}:`,
          maskInput: true,
          payload: { fullSudoCommand: rawCommandForLog },
        };
        break;
      }

      if (args[0] === '-l') {
        appendJournal(
          state,
          'sudo',
          `${actingUser} : TTY=pts/0 ; PWD=${state.cwd} ; USER=root ; COMMAND=list`,
          1310
        );
        output = [
          `Coincidencia de entradas por defecto para ${actingUser} en ${state.hostname}:`,
          '    env_reset, mail_badpass, secure_path=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin',
          '',
          `El usuario ${actingUser} puede ejecutar los siguientes comandos en ${state.hostname}:`,
          '    (ALL : ALL) ALL',
        ].join('\n');
        break;
      }

      if (args[0] === '-i') {
        appendJournal(
          state,
          'sudo',
          `${actingUser} : TTY=pts/0 ; PWD=${state.cwd} ; USER=root ; COMMAND=/bin/bash`,
          1311
        );
        state.userStack.push({
          user: state.currentUser,
          cwd: state.cwd,
          sudoAuthenticated: state.sudoAuthenticated,
        });
        state.currentUser = 'root';
        state.cwd = '/root';
        break;
      }

      let runAs = 'root';
      let subTokens = args;
      if (args[0] === '-u' && args[1]) {
        runAs = args[1];
        if (!state.users[runAs]) {
          output = `sudo: usuario desconocido: ${runAs}`;
          exitCode = 1;
          break;
        }
        subTokens = args.slice(2);
      }

      if (subTokens.length === 0) {
        output = 'sudo: falta el comando a ejecutar';
        exitCode = 1;
        break;
      }

      appendJournal(
        state,
        'sudo',
        `${actingUser} : TTY=pts/0 ; PWD=${state.cwd} ; USER=${runAs} ; COMMAND=${subTokens.join(' ')}`,
        1312
      );
      return executeSingleStage(state, subTokens, stdin, runAs, subTokens.join(' '), true, isPiped);
    }

    case 'systemctl': {
      const sub = args[0];
      const target = args[1]?.replace(/\.service$/, '');
      if (!sub || !target) {
        output = 'uso: systemctl <status|start|stop|enable|disable|is-enabled> <servicio|PID>';
        exitCode = 1;
        break;
      }

      // Status by PID
      if (sub === 'status' && /^\d+$/.test(target)) {
        const pidNum = parseInt(target, 10);
        const svc = Object.values(state.services).find((s) => s.pid === pidNum);
        if (!svc) {
          output = `No se encontró ningún servicio systemd asociado al PID ${pidNum}.`;
          exitCode = 1;
          break;
        }
        if (svc.name === 'fisios-agenda') {
          state.flags.systemctlCheckedPid4486 = true;
        }
        output = formatSystemctlStatus(svc, state.journal);
        break;
      }

      const svc = state.services[target];
      if (!svc) {
        output = `Unit ${target}.service could not be found.`;
        exitCode = 4;
        break;
      }

      if (sub === 'status') {
        output = formatSystemctlStatus(svc, state.journal);
        break;
      }

      if (sub === 'is-enabled') {
        output = svc.enabled ? 'enabled' : 'disabled';
        exitCode = svc.enabled ? 0 : 1;
        break;
      }

      if (actingUser !== 'root') {
        output = `Interactive authentication required. (Ejecuta con sudo: sudo systemctl ${sub} ${target})`;
        exitCode = 1;
        break;
      }

      if (sub === 'start') {
        if (!svc.active) {
          svc.active = true;
          svc.pid = state.nextPid++;
          svc.activeSince = 'Mon 2026-11-30 10:25:00 CET';
          appendJournal(
            state,
            'systemd',
            `Started ${svc.name}.service - ${svc.description}.`,
            1
          );
          if (svc.name === 'fisios-agenda' && state.flags.fisiosAgendaStopped) {
            state.flags.fisiosAgendaRestarted = true;
          }
          if (svc.name === 'ssh') {
            state.flags.sshStarted = true;
            appendJournal(
              state,
              'sshd',
              `Server listening on 0.0.0.0 port 22.`,
              svc.pid
            );
          }
        }
      } else if (sub === 'stop') {
        if (svc.active) {
          svc.active = false;
          svc.pid = null;
          appendJournal(
            state,
            'systemd',
            `Stopped ${svc.name}.service - ${svc.description}.`,
            1
          );
          if (svc.name === 'fisios-agenda') {
            state.flags.fisiosAgendaStopped = true;
          }
          if (
            svc.name === 'ssh' &&
            state.flags.sshStarted &&
            (state.flags.nmapDefaultRun ||
              state.flags.nmapAllPortsRun ||
              state.flags.nmapServiceVersionRun)
          ) {
            state.flags.sshStoppedAfterScan = true;
          }
        }
      } else if (sub === 'enable') {
        svc.enabled = true;
        output = `Created symlink /etc/systemd/system/multi-user.target.wants/${svc.name}.service → ${svc.unitPath}.`;
      } else if (sub === 'disable') {
        svc.enabled = false;
        output = `Removed "/etc/systemd/system/multi-user.target.wants/${svc.name}.service".`;
      } else {
        output = `systemctl: subcomando desconocido '${sub}'`;
        exitCode = 1;
      }
      break;
    }

    case 'journalctl': {
      let unitFilter: string | null = null;
      let limit: number | null = null;
      let onlyToday = false;
      let follow = false;

      for (let i = 0; i < args.length; i++) {
        const a = args[i];
        if (a === '-u' && args[i + 1]) {
          unitFilter = args[++i].replace(/\.service$/, '');
        } else if (a === '-n' && args[i + 1]) {
          limit = parseInt(args[++i], 10) || 10;
        } else if (a === '--since' && args[i + 1]) {
          const val = args[++i];
          if (val === 'today') onlyToday = true;
        } else if (a === '--since=today') {
          onlyToday = true;
        } else if (a === '-f' || a === '--follow') {
          follow = true;
        } else if (a.startsWith('-') && !a.startsWith('--') && a.includes('f')) {
          follow = true;
          if (a.includes('u') && args[i + 1]) {
            unitFilter = args[++i].replace(/\.service$/, '');
          }
        }
      }

      let entries = state.journal;
      if (onlyToday) entries = entries.filter((e) => e.today);
      if (unitFilter) {
        entries = entries.filter((e) => journalEntryMatchesUnit(e, unitFilter));
      }
      if (follow && limit === null) {
        limit = 10;
      }
      if (limit !== null) {
        entries = entries.slice(-limit);
      }

      output = entries.map(formatJournalEntry).join('\n');
      if (follow && !isPiped) {
        followJournal = { unitFilter };
      }
      break;
    }

    case 'grep': {
      const patterns: string[] = [];
      let wordBoundary = false;
      let ignoreCase = false;
      let countOnly = false;
      let invert = false;
      let extendedRegex = false;
      const rawFiles: string[] = [];

      for (let i = 0; i < args.length; i++) {
        const a = args[i];
        if (a === '-e' && args[i + 1] !== undefined) {
          patterns.push(args[++i]);
        } else if (a.startsWith('-') && a.length > 1) {
          if (a.includes('w')) wordBoundary = true;
          if (a.includes('i')) ignoreCase = true;
          if (a.includes('c')) countOnly = true;
          if (a.includes('v')) invert = true;
          if (a.includes('E')) extendedRegex = true;
        } else if (patterns.length === 0) {
          patterns.push(a);
        } else {
          rawFiles.push(a);
        }
      }

      if (patterns.length === 0) {
        output = 'grep: falta el patrón de búsqueda';
        exitCode = 1;
        break;
      }

      const files = rawFiles.flatMap((f) => expandGlob(state, f, actingUser));

      let regexes: RegExp[];
      try {
        regexes = patterns.map((p) => {
          const core = extendedRegex
            ? p
            : p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const body = wordBoundary ? `\\b(?:${core})\\b` : core;
          return new RegExp(body, ignoreCase ? 'i' : '');
        });
      } catch {
        output = 'grep: expresión regular inválida';
        exitCode = 2;
        break;
      }

      const matchText = (text: string, prefix = ''): string[] => {
        if (!text) {
          return countOnly ? [`${prefix}0`] : [];
        }
        const lines = text.replace(/\n$/, '').split('\n');
        const matched = lines.filter((line) => {
          const hit = regexes.some((re) => re.test(line));
          return invert ? !hit : hit;
        });
        if (countOnly) return [`${prefix}${matched.length}`];
        return matched.map((l) => `${prefix}${l}`);
      };

      if (files.length === 0) {
        const matched = matchText(stdin);
        output = matched.join('\n');
        exitCode = countOnly
          ? matched[0] !== '0'
            ? 0
            : 1
          : matched.length > 0
          ? 0
          : 1;
        break;
      }

      const allOut: string[] = [];
      for (const f of files) {
        const abs = resolvePath(state, f, actingUser);
        const res = getNodeAt(state, abs, actingUser, true);
        if (!res.node || res.node.type !== 'file') {
          allOut.push(
            `grep: ${f}: ${
              res.error === 'EACCES'
                ? 'Permiso denegado'
                : 'No existe el archivo o el directorio'
            }`
          );
          exitCode = 2;
        } else if (!hasNodePermission(state, res.node, actingUser, 'r')) {
          allOut.push(`grep: ${f}: Permiso denegado`);
          exitCode = 2;
        } else {
          if (abs === '/home/nivel7/informe-B.txt') {
            recordBanditLevelSolved(state, 7);
          }
          const pref = files.length > 1 ? `${f}:` : '';
          allOut.push(...matchText(res.node.content ?? '', pref));
        }
      }
      output = allOut.join('\n');
      break;
    }

    case 'wc': {
      const linesOnly = args.includes('-l');
      const wordsOnly = args.includes('-w');
      const bytesOnly = args.includes('-c');
      const files = args.filter((a) => !a.startsWith('-'));

      const countStr = (text: string) => {
        const lines = text === '' ? 0 : text.replace(/\n$/, '').split('\n').length;
        const words = text.trim() === '' ? 0 : text.trim().split(/\s+/).length;
        const bytes = new TextEncoder().encode(text).length;
        if (linesOnly) return String(lines);
        if (wordsOnly) return String(words);
        if (bytesOnly) return String(bytes);
        return `${lines} ${words} ${bytes}`;
      };

      if (files.length === 0) {
        output = countStr(stdin);
        break;
      }
      const resLines: string[] = [];
      for (const f of files) {
        const abs = resolvePath(state, f, actingUser);
        const res = getNodeAt(state, abs, actingUser, true);
        if (!res.node || res.node.type !== 'file') {
          resLines.push(`wc: ${f}: No existe el archivo`);
          exitCode = 1;
        } else if (!hasNodePermission(state, res.node, actingUser, 'r')) {
          resLines.push(`wc: ${f}: Permiso denegado`);
          exitCode = 1;
        } else {
          resLines.push(`${countStr(res.node.content ?? '')} ${f}`);
        }
      }
      output = resLines.join('\n');
      break;
    }

    case 'ip': {
      state.flags.networkCheckedIp = true;
      const brief = args.includes('-br');
      const sub = args.find((a) => !a.startsWith('-'));
      if (sub === 'r' || sub === 'route') {
        output = [
          'default via 192.168.10.1 dev eth0 proto dhcp src 192.168.10.100 metric 100',
          '192.168.10.0/24 dev eth0 proto kernel scope link src 192.168.10.100 metric 100',
        ].join('\n');
      } else if (brief) {
        output = [
          'lo               UNKNOWN        127.0.0.1/8 ::1/128',
          'eth0             UP             192.168.10.100/24 fe80::a00:27ff:fe4e:66a1/64',
          'eth1             DOWN           ',
        ].join('\n');
      } else {
        output = [
          '1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN group default',
          '    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00',
          '    inet 127.0.0.1/8 scope host lo',
          '       valid_lft forever preferred_lft forever',
          '2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc fq_codel state UP group default',
          '    link/ether 08:00:27:4e:66:a1 brd ff:ff:ff:ff:ff:ff',
          '    inet 192.168.10.100/24 brd 192.168.10.255 scope global dynamic eth0',
          '       valid_lft 84120sec preferred_lft 84120sec',
          '3: eth1: <NO-CARRIER,BROADCAST,MULTICAST,UP> mtu 1500 state DOWN group default',
          '    link/ether 08:00:27:91:c2:04 brd ff:ff:ff:ff:ff:ff',
        ].join('\n');
      }
      break;
    }

    case 'ping': {
      let count = 3;
      let host = '';
      for (let i = 0; i < args.length; i++) {
        if (args[i] === '-c' && args[i + 1]) {
          count = Math.min(6, Math.max(1, parseInt(args[++i], 10) || 3));
        } else if (!args[i].startsWith('-')) {
          host = args[i];
        }
      }
      if (!host) {
        output = 'ping: uso: ping -c <n> <destino>';
        exitCode = 1;
        break;
      }
      state.flags.networkCheckedPing = true;
      const known: Record<string, { ip: string; rtt: number; note: string }> = {
        '127.0.0.1': { ip: '127.0.0.1', rtt: 0.04, note: 'loopback local' },
        localhost: { ip: '127.0.0.1', rtt: 0.04, note: 'loopback local' },
        '192.168.10.1': { ip: '192.168.10.1', rtt: 0.62, note: 'puerta de enlace LAN' },
        '8.8.8.8': { ip: '8.8.8.8', rtt: 14.3, note: 'DNS público (salida a Internet OK)' },
        '1.1.1.1': { ip: '1.1.1.1', rtt: 12.1, note: 'DNS Cloudflare (salida a Internet OK)' },
        'www.kali.org': { ip: '104.18.103.100', rtt: 18.7, note: 'resolución DNS + salida a Internet OK' },
      };
      const entry = known[host];
      if (!entry) {
        output = `PING ${host}: 100% packet loss (destino no alcanzable desde el laboratorio aislado Fisios)`;
        exitCode = 1;
        break;
      }
      const lines = [`PING ${host} (${entry.ip}) 56(84) bytes of data.`];
      for (let seq = 1; seq <= count; seq++) {
        const ms = (entry.rtt + seq * 0.11).toFixed(2);
        lines.push(`64 bytes from ${entry.ip}: icmp_seq=${seq} ttl=64 time=${ms} ms`);
      }
      lines.push('');
      lines.push(`--- ${host} ping statistics ---`);
      lines.push(`${count} packets transmitted, ${count} received, 0% packet loss, time ${count * 1000}ms`);
      output = lines.join('\n');
      break;
    }

    case 'ss': {
      const joinedFlags = args.filter((a) => a.startsWith('-')).join('');
      const showTcp = joinedFlags.includes('t') || !joinedFlags.includes('u');
      const showUdp = joinedFlags.includes('u');
      const showProc = joinedFlags.includes('p');
      const isRoot = actingUser === 'root';

      const rows = [
        'Netid  State   Recv-Q  Send-Q   Local Address:Port     Peer Address:Port  Process',
      ];
      const agenda = state.services['fisios-agenda'];
      const ssh = state.services.ssh;

      if (showTcp) {
        if (ssh?.active) {
          const proc = showProc
            ? isRoot
              ? `users:(("sshd",pid=${ssh.pid},fd=3))`
              : ''
            : '';
          rows.push(`tcp    LISTEN  0       128      0.0.0.0:22             0.0.0.0:*          ${proc}`.trimEnd());
        }
        if (agenda?.active) {
          const proc = showProc
            ? isRoot
              ? `users:(("python3",pid=${agenda.pid},fd=3))`
              : ''
            : '';
          rows.push(`tcp    LISTEN  0       5        127.0.0.1:4486         0.0.0.0:*          ${proc}`.trimEnd());
        }
        // Local Reto service on port 30012 (also visible in nmap -p-)
        const retoSvc = state.services['fisios-reto-puerto'];
        if (!retoSvc || retoSvc.active) {
          const pid30012 = retoSvc?.pid ?? 988;
          const proc30012 =
            showProc && isRoot ? `users:(("fisios-agent",pid=${pid30012},fd=4))` : '';
          rows.push(
            `tcp    LISTEN  0       16       127.0.0.1:30012        0.0.0.0:*          ${proc30012}`.trimEnd()
          );
        }
      }
      if (showUdp) {
        const procDns = showProc && isRoot ? 'users:(("systemd-resolve",pid=518,fd=12))' : '';
        rows.push(`udp    UNCONN  0       0        127.0.0.53%lo:53       0.0.0.0:*          ${procDns}`.trimEnd());
      }

      if (showProc && isRoot) {
        state.flags.ssChecked4486 = true;
      } else if (showProc && !isRoot) {
        rows.push('# Nota: sin sudo, el kernel oculta los procesos y PIDs propiedad de root.');
      }
      output = rows.join('\n');
      break;
    }

    case 'nmap': {
      const target = args.find((a) => !a.startsWith('-') && !/^[\d,]+$/.test(a));
      if (!target) {
        output = 'nmap: indica un objetivo autorizado (ej. nmap 127.0.0.1)';
        exitCode = 1;
        break;
      }
      if (target !== '127.0.0.1' && target !== 'localhost' && target !== '192.168.10.100') {
        output = [
          `[BLOQUEO LEGAL FISIOS] Escaneo denegado sobre '${target}'.`,
          'Regla legal de auditoría: nunca escanees direcciones IP externas ni equipos sin autorización escrita.',
          'Usa el entorno local autorizado: 127.0.0.1',
        ].join('\n');
        exitCode = 1;
        break;
      }

      const allPorts = args.includes('-p-');
      const serviceVersion = args.includes('-sV');
      const pIdx = args.indexOf('-p');
      const specificPorts =
        pIdx >= 0 && args[pIdx + 1]
          ? args[pIdx + 1].split(',').map((s) => parseInt(s, 10))
          : null;

      const ssh = state.services.ssh;
      const agenda = state.services['fisios-agenda'];

      const openRows: string[] = [];
      const addPort = (port: number, service: string, version: string) => {
        if (serviceVersion) {
          openRows.push(`${`${port}/tcp`.padEnd(10)} open  ${service.padEnd(10)} ${version}`);
        } else {
          openRows.push(`${`${port}/tcp`.padEnd(10)} open  ${service}`);
        }
      };

      if (specificPorts) {
        if (specificPorts.includes(22) && ssh?.active) {
          addPort(22, 'ssh', ssh.versionBanner ?? 'OpenSSH');
        }
        if (specificPorts.includes(4486) && agenda?.active) {
          addPort(4486, 'icms', agenda.versionBanner ?? 'SimpleHTTPServer');
        }
        if (specificPorts.includes(30012)) {
          addPort(30012, 'unknown', 'fisios-telemetry?');
        }
        if (serviceVersion) state.flags.nmapServiceVersionRun = true;
      } else if (allPorts) {
        if (ssh?.active) addPort(22, 'ssh', ssh.versionBanner ?? 'OpenSSH');
        if (agenda?.active) addPort(4486, 'icms', agenda.versionBanner ?? 'SimpleHTTPServer');
        addPort(30012, 'unknown', 'fisios-telemetry?');
        state.flags.nmapAllPortsRun = true;
        if (serviceVersion) state.flags.nmapServiceVersionRun = true;
      } else {
        // Default top-1000 scan: sees 22 if ssh active, intentionally misses 4486 and 30012!
        if (ssh?.active) addPort(22, 'ssh', ssh.versionBanner ?? 'OpenSSH');
        state.flags.nmapDefaultRun = true;
        if (serviceVersion) state.flags.nmapServiceVersionRun = true;
      }

      const totalScanned = specificPorts ? specificPorts.length : allPorts ? 65535 : 1000;
      const closedCount = totalScanned - openRows.length;
      const header = serviceVersion ? 'PORT       STATE SERVICE    VERSION' : 'PORT       STATE SERVICE';

      output = [
        'Starting Nmap 7.94SVN ( https://nmap.org ) at 2026-11-30 10:30 CET',
        `Nmap scan report for localhost (${target === 'localhost' ? '127.0.0.1' : target})`,
        'Host is up (0.00012s latency).',
        closedCount > 0 ? `Not shown: ${closedCount} closed tcp ports (conn-refused)` : '',
        openRows.length > 0 ? header : 'All scanned ports on localhost are closed.',
        ...openRows,
        '',
        'Nmap done: 1 IP address (1 host up) scanned in 0.42 seconds',
      ]
        .filter((l, idx) => l !== '' || idx === openRows.length + 5)
        .join('\n');
      break;
    }

    case 'lsblk': {
      output = [
        'NAME   MAJ:MIN RM  SIZE RO TYPE MOUNTPOINTS',
        'sda      8:0    0 80.1G  0 disk ',
        '└─sda1   8:1    0 80.1G  0 part /',
        'sr0     11:0    1 1024M  0 rom  ',
      ].join('\n');
      break;
    }

    case 'df': {
      output = [
        'S.ficheros     Tipo     Tamaño Usados  Disp Uso% Montado en',
        'udev           devtmpfs   1,9G      0  1,9G   0% /dev',
        'tmpfs          tmpfs      392M   1,4M  391M   1% /run',
        '/dev/sda1      ext4        79G   8,4G   67G  12% /',
        'tmpfs          tmpfs      2,0G      0  2,0G   0% /dev/shm',
      ].join('\n');
      break;
    }

    case 'sha256sum': {
      if (args.length === 0 && stdin) {
        output = `${computeSimpleSha256(stdin)}  -`;
        break;
      }
      const lines: string[] = [];
      for (const f of args) {
        const abs = resolvePath(state, f, actingUser);
        const res = getNodeAt(state, abs, actingUser, true);
        if (!res.node || res.node.type !== 'file') {
          lines.push(`sha256sum: ${f}: No existe el archivo`);
          exitCode = 1;
        } else if (!hasNodePermission(state, res.node, actingUser, 'r')) {
          lines.push(`sha256sum: ${f}: Permiso denegado`);
          exitCode = 1;
        } else {
          lines.push(`${computeSimpleSha256(res.node.content ?? '')}  ${f}`);
        }
      }
      if (exitCode === 0 && lines.length > 0) {
        lines.push('# Pista efecto avalancha: cambia 1 sola letra con nano y repite sha256sum para ver cambiar toda la huella.');
      }
      output = lines.join('\n');
      break;
    }

    case 'man': {
      const topic = args[0];
      if (!topic) {
        output = '¿Qué página de manual quieres consultar? Disponibles: ls, chmod, ss, nmap, systemctl, journalctl';
        exitCode = 1;
      } else if (MAN_PAGES[topic]) {
        output = MAN_PAGES[topic];
      } else {
        output = `No hay entrada de manual para '${topic}'. Prueba: man ls | chmod | ss | nmap | systemctl | journalctl`;
        exitCode = 1;
      }
      break;
    }

    case 'shutdown': {
      if (actingUser !== 'root') {
        output = 'shutdown: se requieren privilegios de superusuario (usa sudo shutdown now).';
        exitCode = 1;
        break;
      }
      state.flags.shutdownRun = true;
      appendJournal(state, 'systemd', 'Powering off simulated lab host V1 for clean snapshot.', 1);
      offerSnapshot = true;
      output = [
        'Broadcast message from root@kali (pts/0):',
        'El sistema V1 se ha detenido de forma ordenada para tomar una instantánea limpia.',
        'Puedes guardar tu instantánea (ej. nivelacion-A05) en el panel Instantáneas.',
      ].join('\n');
      break;
    }

    case 'nivel': {
      const m = actingUser.match(/^nivel([0-7])$/);
      const solved = state.banditSolvedLevels?.length ?? 0;
      if (m) {
        const lvl = parseInt(m[1], 10);
        const info = BANDIT_LEVELS[lvl];
        output = [
          '==============================================================',
          `RETO LOCAL FISIOS · ${info.title}`,
          '==============================================================',
          `Usuario actual : ${actingUser} (sin privilegios sudo)`,
          `Objetivo       : ${info.objective}`,
          `Comandos útiles: ${info.commandsHint}`,
          `Progreso       : ${solved}/8 niveles resueltos`,
          'Nota           : Usa "exit" para volver al usuario anterior o guarda notas en ~/reto-local.txt (como kali).',
        ].join('\n');
      } else {
        output = [
          '==============================================================',
          'MODO POST-GAME · «RETO LOCAL» (8 niveles tipo Bandit en V1)',
          '==============================================================',
          'Pon a prueba tus comandos Linux sin privilegios sudo:',
          '  1. Entra en el reto con:  su - nivel0   (contraseña: nivel0)',
          '  2. Dentro de cada nivel, escribe "nivel" para leer la misión.',
          '  3. Cada nivel guarda la clave del siguiente (nivel0 -> nivel7).',
          '  4. Anota tus claves y avances en: ~/reto-local.txt',
          '',
          `Progreso actual: ${solved}/8 niveles completados.`,
        ].join('\n');
      }
      break;
    }

    case 'nc': {
      const positional: string[] = [];
      for (let i = 0; i < args.length; i++) {
        const a = args[i];
        if (a === '-w' && args[i + 1]) {
          i++;
        } else if (!a.startsWith('-')) {
          positional.push(a);
        }
      }
      const host = positional[0];
      const port = parseInt(positional[1] ?? '', 10);
      if (!host || Number.isNaN(port)) {
        output = 'nc: uso: nc <host> <puerto>  (ej. nc 127.0.0.1 30012)';
        exitCode = 1;
        break;
      }
      if (host !== '127.0.0.1' && host !== 'localhost' && host !== '192.168.10.100') {
        output = `nc: conexión bloqueada hacia host externo '${host}' en el laboratorio aislado Fisios.`;
        exitCode = 1;
        break;
      }
      if (port === 30012) {
        const retoSvc = state.services['fisios-reto-puerto'];
        if (retoSvc && !retoSvc.active) {
          output = `nc: connect to ${host} port 30012 (tcp) failed: Connection refused`;
          exitCode = 1;
        } else {
          output = [
            'FISIOS-RETO-AGENT v1.0 (127.0.0.1:30012)',
            'Conexión local verificada.',
            `CLAVE_NIVEL6=${BANDIT_PASSWORDS[6]}`,
          ].join('\n');
        }
      } else if (port === 4486) {
        if (state.services['fisios-agenda']?.active) {
          output = 'HTTP/1.0 200 OK\nServer: SimpleHTTP/0.6 Python/3.11.6\n\nAgenda Fisios (servicio local de pruebas)';
        } else {
          output = `nc: connect to ${host} port 4486 (tcp) failed: Connection refused`;
          exitCode = 1;
        }
      } else if (port === 22) {
        if (state.services.ssh?.active) {
          output = 'SSH-2.0-OpenSSH_9.6p1 Debian-3';
        } else {
          output = `nc: connect to ${host} port 22 (tcp) failed: Connection refused`;
          exitCode = 1;
        }
      } else {
        output = `nc: connect to ${host} port ${port} (tcp) failed: Connection refused`;
        exitCode = 1;
      }
      break;
    }

    case 'curl': {
      const urlArg = args.find((a) => !a.startsWith('-'));
      if (!urlArg) {
        output = 'curl: uso: curl http://127.0.0.1:<puerto>';
        exitCode = 1;
        break;
      }
      const normalized = /^https?:\/\//i.test(urlArg) ? urlArg : `http://${urlArg}`;
      const match = normalized.match(/^https?:\/\/([^/:]+)(?::(\d+))?/i);
      if (!match) {
        output = `curl: (3) URL mal formada: '${urlArg}'`;
        exitCode = 3;
        break;
      }
      const host = match[1].toLowerCase();
      const port = match[2] ? parseInt(match[2], 10) : 80;
      if (host !== '127.0.0.1' && host !== 'localhost' && host !== '192.168.10.100') {
        output = `curl: (7) Conexión bloqueada hacia '${host}' en el laboratorio aislado Fisios.`;
        exitCode = 7;
        break;
      }
      if (port === 30012) {
        const retoSvc = state.services['fisios-reto-puerto'];
        if (retoSvc && !retoSvc.active) {
          output = `curl: (7) Failed to connect to ${host} port 30012: Connection refused`;
          exitCode = 7;
        } else {
          output = [
            'FISIOS-RETO-AGENT v1.0 (127.0.0.1:30012)',
            `CLAVE_NIVEL6=${BANDIT_PASSWORDS[6]}`,
          ].join('\n');
        }
      } else if (port === 4486) {
        if (state.services['fisios-agenda']?.active) {
          output = [
            '<html><head><title>Directory listing for /srv/fisios-agenda</title></head>',
            '<body><h1>Agenda Provisional Fisios (Python SimpleHTTPServer)</h1>',
            '<p>Aviso: servicio sin cifrado TLS ni autenticación.</p></body></html>',
          ].join('\n');
        } else {
          output = `curl: (7) Failed to connect to ${host} port 4486: Connection refused`;
          exitCode = 7;
        }
      } else {
        output = `curl: (7) Failed to connect to ${host} port ${port}: Connection refused`;
        exitCode = 7;
      }
      break;
    }

    default: {
      output = `bash: ${cmd}: orden no encontrada (escribe 'help' para ver comandos disponibles)`;
      exitCode = 127;
    }
  }

  return finalize();
}

function executePipeline(
  inputState: VirtualState,
  pipelineRaw: string,
  remainingChainWithOp = ''
): CommandResult {
  const tokens = tokenizeLine(pipelineRaw);
  const stages: string[][] = [];
  let currentStage: string[] = [];
  for (const t of tokens) {
    if (t === '|') {
      stages.push(currentStage);
      currentStage = [];
    } else {
      currentStage.push(t);
    }
  }
  stages.push(currentStage);

  let pipeInput = '';
  let lastResult: CommandResult = { state: inputState, output: '', exitCode: 0 };

  for (let i = 0; i < stages.length; i++) {
    const stageTokens = stages[i];
    const stageCmdStr = stageTokens.join(' ');
    const isPiped = i < stages.length - 1;
    const rawForSudo =
      i === 0
        ? remainingChainWithOp
          ? `${pipelineRaw} ${remainingChainWithOp}`
          : pipelineRaw
        : stageCmdStr;
    lastResult = executeSingleStage(
      lastResult.state,
      stageTokens,
      pipeInput,
      lastResult.state.currentUser,
      rawForSudo,
      false,
      isPiped
    );
    if (
      lastResult.prompt ||
      lastResult.openNano ||
      lastResult.openLess ||
      lastResult.followJournal ||
      lastResult.clear
    ) {
      if (lastResult.prompt && remainingChainWithOp && lastResult.prompt.kind !== 'sudo_password') {
        lastResult.prompt.payload.remainingChain = remainingChainWithOp.replace(/^(?:&&|;)\s*/, '');
      }
      return lastResult;
    }
    pipeInput = lastResult.output;
  }

  // Telemetry detection for combined pipeline: journalctl ... | grep ... | wc -l (or grep -c)
  const lower = pipelineRaw.toLowerCase();
  const hasJournalGrepCount =
    lower.includes('journalctl') &&
    lower.includes('grep') &&
    (lower.includes('wc') || /\bgrep\b[^\n|]*-[a-z]*c\b/.test(lower));
  if (hasJournalGrepCount) {
    lastResult.state.flags.journalCheckedWithCount = true;
  }

  return lastResult;
}

export function executeCommand(
  inputState: VirtualState,
  rawLine: string
): CommandResult {
  const state = cloneState(inputState);
  const trimmed = rawLine.trim();
  if (!trimmed) {
    return { state, output: '', exitCode: 0 };
  }

  const chain = splitChainedCommands(trimmed);
  if (chain.length === 0) {
    return { state, output: '', exitCode: 0 };
  }

  let curState = state;
  const outputs: string[] = [];
  let lastExitCode = 0;
  let offerSnapshot = false;

  for (let idx = 0; idx < chain.length; idx++) {
    const item = chain[idx];
    if (item.operatorBefore === '&&' && lastExitCode !== 0) {
      break;
    }
    const nextSlice = chain.slice(idx + 1);
    const remainingTail =
      nextSlice.length > 0
        ? `${nextSlice[0].operatorBefore ?? ';'} ${serializeRemainingChain(nextSlice)}`
        : '';
    const res = executePipeline(curState, item.command, remainingTail);
    curState = res.state;
    lastExitCode = res.exitCode;
    if (res.offerSnapshot) offerSnapshot = true;

    if (res.clear) {
      return res;
    }
    if (res.output) {
      outputs.push(res.output);
    }
    if (res.prompt || res.openNano || res.openLess || res.followJournal) {
      return {
        ...res,
        output: outputs.join('\n'),
        offerSnapshot: offerSnapshot || res.offerSnapshot,
      };
    }
  }

  return {
    state: curState,
    output: outputs.join('\n'),
    exitCode: lastExitCode,
    offerSnapshot,
  };
}

export function resolveInteractivePrompt(
  inputState: VirtualState,
  prompt: InteractivePrompt,
  answer: string
): CommandResult {
  const state = cloneState(inputState);

  const continueIfChained = (res: CommandResult): CommandResult => {
    const tail = prompt.payload.remainingChain;
    if (!tail || res.exitCode !== 0 || res.prompt) return res;
    const nextRes = executeCommand(res.state, tail);
    const mergedOutput = [res.output, nextRes.output].filter(Boolean).join('\n');
    return {
      ...nextRes,
      output: mergedOutput,
    };
  };

  switch (prompt.kind) {
    case 'sudo_password': {
      const u = state.users[state.currentUser];
      if (!u || answer !== u.password) {
        appendJournal(
          state,
          'sudo',
          `pam_unix(sudo:auth): authentication failure; logname=${state.currentUser} uid=${u?.uid ?? 1000}`,
          1315
        );
        return {
          state,
          output: 'Lo siento, contraseña incorrecta para sudo.',
          exitCode: 1,
        };
      }
      state.sudoAuthenticated = true;
      return executeCommand(state, prompt.payload.fullSudoCommand);
    }

    case 'su_password': {
      const targetName = prompt.payload.targetUser;
      const loginShell = prompt.payload.loginShell !== '0';
      const target = state.users[targetName];
      if (!target) {
        return { state, output: `su: usuario '${targetName}' inexistente`, exitCode: 1 };
      }
      if (target.locked) {
        appendJournal(
          state,
          'su',
          `FAILED SU (account locked) for ${targetName} by ${state.currentUser}`,
          1210
        );
        return {
          state,
          output: 'su: Fallo de autenticación (la cuenta está bloqueada)',
          exitCode: 1,
        };
      }
      if (answer !== target.password) {
        appendJournal(
          state,
          'su',
          `pam_unix(su-l:auth): authentication failure; logname=${state.currentUser} user=${targetName}`,
          1211
        );
        appendJournal(
          state,
          'su',
          `FAILED SU (to ${targetName}) ${state.currentUser} on pts/0`,
          1211
        );
        if (targetName === 'kali' && answer === 'kali' && target.password !== 'kali') {
          state.flags.suKaliRejectedOldPass = true;
        }
        if (targetName === 'lucia') {
          state.flags.suLuciaFailed = true;
        }
        return {
          state,
          output: 'su: Fallo de autenticación',
          exitCode: 1,
        };
      }

      // Success
      const prevUser = state.currentUser;
      state.userStack.push({
        user: state.currentUser,
        cwd: state.cwd,
        sudoAuthenticated: state.sudoAuthenticated,
      });
      state.currentUser = targetName;
      state.sudoAuthenticated = false;
      if (loginShell) {
        state.cwd = target.home;
      } else {
        const curNode = getNodeAt(state, state.cwd, targetName, true).node;
        if (!curNode || !hasNodePermission(state, curNode, targetName, 'x')) {
          state.cwd = target.home;
        }
      }
      appendJournal(
        state,
        'su',
        `pam_unix(su-l:session): session opened for user ${targetName}(uid=${target.uid}) by ${prevUser}`,
        1212
      );
      if (targetName === 'lucia') {
        state.flags.suLuciaSucceeded = true;
      }
      const banditMatch = targetName.match(/^nivel([1-7])$/);
      if (banditMatch) {
        recordBanditLevelSolved(state, parseInt(banditMatch[1], 10) - 1);
      }
      return continueIfChained({
        state,
        output: `Sesión iniciada como ${targetName}.`,
        exitCode: 0,
      });
    }

    case 'passwd_current': {
      const targetName = prompt.payload.targetUser;
      const u = state.users[targetName];
      if (!u || answer !== u.password) {
        return {
          state,
          output: 'passwd: Error de autenticación. Contraseña sin cambios.',
          exitCode: 1,
        };
      }
      return {
        state,
        output: '',
        exitCode: 0,
        prompt: {
          kind: 'passwd_new',
          promptText: `Nueva contraseña para ${targetName}:`,
          maskInput: true,
          payload: { targetUser: targetName },
        },
      };
    }

    case 'passwd_new': {
      if (answer.trim().length < 3) {
        return {
          state,
          output: 'passwd: contraseña demasiado corta (mínimo 3 caracteres).',
          exitCode: 1,
        };
      }
      return {
        state,
        output: '',
        exitCode: 0,
        prompt: {
          kind: 'passwd_confirm',
          promptText: `Vuelva a escribir la nueva contraseña para ${prompt.payload.targetUser}:`,
          maskInput: true,
          payload: {
            targetUser: prompt.payload.targetUser,
            newPassword: answer,
          },
        },
      };
    }

    case 'passwd_confirm': {
      const { targetUser, newPassword } = prompt.payload;
      if (answer !== newPassword) {
        return {
          state,
          output: 'passwd: las contraseñas no coinciden. Contraseña sin cambios.',
          exitCode: 1,
        };
      }
      const u = state.users[targetUser];
      if (u) {
        u.password = newPassword;
        u.passwordExpired = false;
        u.lastPasswordChange = '2026-11-30';
        if (targetUser === 'kali') {
          state.sudoAuthenticated = false;
        }
        syncSystemEtcFiles(state);
        appendJournal(state, 'passwd', `password changed for ${targetUser}`, 1240);
      }
      return {
        state,
        output: 'passwd: contraseña actualizada correctamente',
        exitCode: 0,
      };
    }

    case 'adduser_password': {
      if (answer.trim().length < 2) {
        return {
          state,
          output: 'adduser: contraseña vacía no permitida. Operación cancelada.',
          exitCode: 1,
        };
      }
      return {
        state,
        output: '',
        exitCode: 0,
        prompt: {
          kind: 'adduser_fullname',
          promptText: `Nombre completo para ${prompt.payload.username} (Enter para omitir):`,
          maskInput: false,
          payload: {
            username: prompt.payload.username,
            password: answer,
            ...(prompt.payload.remainingChain
              ? { remainingChain: prompt.payload.remainingChain }
              : {}),
          },
        },
      };
    }

    case 'adduser_fullname': {
      const { username, password } = prompt.payload;
      const uid = state.nextUid++;
      const gid = state.nextGid++;
      state.groups[username] = { name: username, gid, members: [username] };
      state.users[username] = {
        username,
        uid,
        gid,
        fullName: answer.trim() || username,
        home: `/home/${username}`,
        shell: '/bin/bash',
        password,
        locked: false,
        passwordExpired: false,
        lastPasswordChange: '2026-11-30',
      };
      const homeParent = inspectNode(state, '/home');
      if (homeParent?.children) {
        homeParent.children[username] = {
          name: username,
          type: 'dir',
          owner: username,
          group: username,
          mode: 0o750,
          children: {},
          mtime: 'Nov 30 10:22',
        };
      }
      syncSystemEtcFiles(state);
      appendJournal(state, 'adduser', `created user '${username}' (UID ${uid}, GID ${gid})`, 1255);
      return continueIfChained({
        state,
        output: `Creando el directorio personal '/home/${username}' ...\nUsuario '${username}' creado correctamente.`,
        exitCode: 0,
      });
    }
  }
}

export function saveNanoFile(
  inputState: VirtualState,
  absPath: string,
  content: string
): { state: VirtualState; error?: string } {
  const state = cloneState(inputState);
  const err = writeFileContent(state, absPath, content, state.currentUser, false);
  if (err) return { state: inputState, error: err };
  return { state };
}

export function extractSessionContext(state: VirtualState): TerminalSessionContext {
  return {
    currentUser: state.currentUser,
    cwd: state.cwd,
    userStack: state.userStack.map((item) => ({ ...item })),
    sudoAuthenticated: state.sudoAuthenticated,
  };
}

function mergeSessionIntoState(
  state: VirtualState,
  session: TerminalSessionContext
): VirtualState {
  return {
    ...state,
    currentUser: session.currentUser,
    cwd: session.cwd,
    userStack: session.userStack.map((item) => ({ ...item })),
    sudoAuthenticated: session.sudoAuthenticated,
  };
}

function finalizeSharedStateAfterSessionRun(
  nextStateFromRun: VirtualState,
  primarySession: TerminalSessionContext,
  syncPrimary: boolean
): VirtualState {
  if (syncPrimary) {
    return nextStateFromRun;
  }
  const restored = mergeSessionIntoState(nextStateFromRun, primarySession);
  if (
    restored.currentUser === 'kali' &&
    !isUserInGroup(restored, 'kali', 'sudo')
  ) {
    restored.sudoAuthenticated = false;
  }
  return restored;
}

export function executeCommandInSession(
  sharedState: VirtualState,
  session: TerminalSessionContext,
  rawLine: string,
  syncPrimary = false
): {
  result: CommandResult;
  session: TerminalSessionContext;
  sharedState: VirtualState;
} {
  const primarySession = extractSessionContext(sharedState);
  const runInput = mergeSessionIntoState(sharedState, session);
  const result = executeCommand(runInput, rawLine);
  const nextSession = extractSessionContext(result.state);
  const nextShared = finalizeSharedStateAfterSessionRun(
    result.state,
    primarySession,
    syncPrimary
  );
  return {
    result: { ...result, state: nextShared },
    session: nextSession,
    sharedState: nextShared,
  };
}

export function resolveInteractivePromptInSession(
  sharedState: VirtualState,
  session: TerminalSessionContext,
  prompt: InteractivePrompt,
  answer: string,
  syncPrimary = false
): {
  result: CommandResult;
  session: TerminalSessionContext;
  sharedState: VirtualState;
} {
  const primarySession = extractSessionContext(sharedState);
  const runInput = mergeSessionIntoState(sharedState, session);
  const result = resolveInteractivePrompt(runInput, prompt, answer);
  const nextSession = extractSessionContext(result.state);
  const nextShared = finalizeSharedStateAfterSessionRun(
    result.state,
    primarySession,
    syncPrimary
  );
  return {
    result: { ...result, state: nextShared },
    session: nextSession,
    sharedState: nextShared,
  };
}

export function saveNanoFileInSession(
  sharedState: VirtualState,
  session: TerminalSessionContext,
  absPath: string,
  content: string,
  syncPrimary = false
): { sharedState: VirtualState; error?: string } {
  const primarySession = extractSessionContext(sharedState);
  const runInput = mergeSessionIntoState(sharedState, session);
  const res = saveNanoFile(runInput, absPath, content);
  if (res.error) return { sharedState, error: res.error };
  return {
    sharedState: finalizeSharedStateAfterSessionRun(
      res.state,
      primarySession,
      syncPrimary
    ),
  };
}

export function getAutocompleteSuggestionsInSession(
  sharedState: VirtualState,
  session: TerminalSessionContext,
  input: string
): { completed: string; matches: string[] } {
  return getAutocompleteSuggestions(
    mergeSessionIntoState(sharedState, session),
    input
  );
}

export function getAutocompleteSuggestions(
  state: VirtualState,
  input: string
): { completed: string; matches: string[] } {
  const commands = [
    'whoami', 'hostname', 'id', 'groups', 'pwd', 'cd', 'ls', 'mkdir', 'echo',
    'cat', 'head', 'tail', 'less', 'cp', 'mv', 'rm', 'touch', 'nano', 'man',
    'lsblk', 'df', 'clear', 'exit', 'chmod', 'chown', 'adduser', 'addgroup',
    'useradd', 'usermod', 'deluser', 'passwd', 'su', 'sudo', 'systemctl',
    'journalctl', 'grep', 'wc', 'ip', 'ping', 'ss', 'nmap', 'nc', 'curl',
    'nivel', 'shutdown', 'sha256sum', 'help',
  ];

  const parts = input.split(' ');
  const last = parts[parts.length - 1];

  // Autocomplete command name if first word
  if (parts.length === 1) {
    const matches = commands.filter((c) => c.startsWith(last)).sort();
    if (matches.length === 1) {
      return { completed: matches[0] + ' ', matches };
    }
    return { completed: input, matches };
  }

  // Autocomplete service names after systemctl <subcmd>
  if (
    (parts[0] === 'systemctl' && parts.length === 3) ||
    (parts[0] === 'sudo' && parts[1] === 'systemctl' && parts.length === 4)
  ) {
    const svcs = Object.keys(state.services).filter((s) => s.startsWith(last));
    if (svcs.length === 1) {
      parts[parts.length - 1] = svcs[0];
      return { completed: parts.join(' '), matches: svcs };
    }
    return { completed: input, matches: svcs };
  }

  // Autocomplete filesystem paths
  const slashIdx = last.lastIndexOf('/');
  const dirPart = slashIdx >= 0 ? last.slice(0, slashIdx + 1) : '';
  const prefix = slashIdx >= 0 ? last.slice(slashIdx + 1) : last;
  const dirAbs = dirPart
    ? resolvePath(state, dirPart, state.currentUser)
    : state.cwd;
  const dirRes = getNodeAt(state, dirAbs, state.currentUser, true);
  if (!dirRes.node || dirRes.node.type !== 'dir' || !dirRes.node.children) {
    return { completed: input, matches: [] };
  }

  const names = Object.keys(dirRes.node.children)
    .filter((n) => n.startsWith(prefix))
    .sort();

  if (names.length === 1) {
    const node = dirRes.node.children[names[0]];
    const suffix = node.type === 'dir' ? '/' : '';
    parts[parts.length - 1] = `${dirPart}${names[0]}${suffix}`;
    return { completed: parts.join(' '), matches: names };
  }
  return { completed: input, matches: names };
}

function formatSystemctlStatus(
  svc: VirtualState['services'][string],
  journal: VirtualState['journal']
): string {
  const activeDot = svc.active ? '●' : '○';
  const activeState = svc.active
    ? `active (running) since ${svc.activeSince ?? 'Mon 2026-11-30 08:00:12 CET'}`
    : 'inactive (dead)';
  const loadedState = svc.enabled ? 'enabled' : 'disabled';
  const recent = journal
    .filter(
      (j) =>
        j.unit === svc.name ||
        j.message.toLowerCase().includes(svc.name.toLowerCase())
    )
    .slice(-3)
    .map((j) => `${j.timestamp} ${j.host} ${j.unit}[${j.pid}]: ${j.message}`);

  return [
    `${activeDot} ${svc.name}.service - ${svc.description}`,
    `     Loaded: loaded (${svc.unitPath}; ${loadedState}; preset: ${loadedState})`,
    `     Active: ${activeState}`,
    svc.pid ? `   Main PID: ${svc.pid} (${svc.processName})` : '   Main PID: none',
    `     Memory: ${svc.memory ?? '4.0M'}`,
    `    Command: ${svc.execStart}`,
    '',
    ...recent,
  ].join('\n');
}
