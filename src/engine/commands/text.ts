import {
  getNodeAt,
  hasNodePermission,
  resolvePath,
} from '../virtualState';
import {
  expandGlob,
  recordBanditLevelSolved,
  StageContext,
  StageOutcome,
} from './types';

function readTextSources(
  ctx: StageContext,
  files: string[],
  cmdName: string
): { lines: string[]; errors: string[]; exitCode: number } {
  const { state, stdin, actingUser, viaSudo } = ctx;
  if (files.length === 0) {
    if (!stdin) return { lines: [], errors: [], exitCode: 0 };
    return {
      lines: stdin.replace(/\n$/, '').split('\n'),
      errors: [],
      exitCode: 0,
    };
  }

  const lines: string[] = [];
  const errors: string[] = [];
  let exitCode = 0;

  for (const f of files) {
    const abs = resolvePath(state, f, actingUser);
    const res = getNodeAt(state, abs, actingUser, true);
    if (!res.node || res.node.type !== 'file') {
      errors.push(
        `${cmdName}: ${f}: ${
          res.error === 'EACCES'
            ? 'Permiso denegado'
            : 'No existe el archivo o el directorio'
        }`
      );
      exitCode = 1;
    } else if (!hasNodePermission(state, res.node, actingUser, 'r')) {
      errors.push(`${cmdName}: ${f}: Permiso denegado`);
      exitCode = 1;
    } else {
      if (
        abs === '/home/nivel7/informe-B.txt' &&
        actingUser === 'nivel7' &&
        !viaSudo
      ) {
        recordBanditLevelSolved(state, 7);
      }
      const content = (res.node.content ?? '').replace(/\n$/, '');
      if (content !== '') {
        lines.push(...content.split('\n'));
      }
    }
  }
  return { lines, errors, exitCode };
}

function parseFieldSpec(spec: string, total: number): number[] {
  const indices: number[] = [];
  const seen = new Set<number>();
  for (const part of spec.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const rangeMatch = trimmed.match(/^(\d*)-(\d*)$/);
    if (rangeMatch) {
      const start = rangeMatch[1] ? Math.max(1, parseInt(rangeMatch[1], 10)) : 1;
      const end = rangeMatch[2] ? Math.min(total, parseInt(rangeMatch[2], 10)) : total;
      for (let i = start; i <= end; i++) {
        if (!seen.has(i)) {
          seen.add(i);
          indices.push(i);
        }
      }
    } else if (/^\d+$/.test(trimmed)) {
      const idx = parseInt(trimmed, 10);
      if (idx >= 1 && idx <= total && !seen.has(idx)) {
        seen.add(idx);
        indices.push(idx);
      }
    }
  }
  return indices.sort((a, b) => a - b);
}

export function handleTextCommand(ctx: StageContext): StageOutcome | null {
  const { cmd, args, state, stdin, actingUser, viaSudo } = ctx;

  switch (cmd) {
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
        return { output: 'grep: falta el patrón de búsqueda', exitCode: 1 };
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
        return { output: 'grep: expresión regular inválida', exitCode: 2 };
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
        const exitCode = countOnly
          ? matched[0] !== '0'
            ? 0
            : 1
          : matched.length > 0
          ? 0
          : 1;
        return { output: matched.join('\n'), exitCode };
      }

      const allOut: string[] = [];
      let exitCode = 0;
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
          if (
            abs === '/home/nivel7/informe-B.txt' &&
            actingUser === 'nivel7' &&
            !viaSudo
          ) {
            recordBanditLevelSolved(state, 7);
          }
          const pref = files.length > 1 ? `${f}:` : '';
          allOut.push(...matchText(res.node.content ?? '', pref));
        }
      }
      return { output: allOut.join('\n'), exitCode };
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
        return { output: countStr(stdin) };
      }
      const resLines: string[] = [];
      let exitCode = 0;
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
      return { output: resLines.join('\n'), exitCode };
    }

    case 'sort': {
      let reverse = false;
      let numeric = false;
      let unique = false;
      let ignoreCase = false;
      const files: string[] = [];

      for (const a of args) {
        if (a.startsWith('-') && a.length > 1) {
          for (const flag of a.slice(1)) {
            if (flag === 'r') reverse = true;
            else if (flag === 'n') numeric = true;
            else if (flag === 'u') unique = true;
            else if (flag === 'f') ignoreCase = true;
          }
        } else {
          files.push(a);
        }
      }

      const { lines, errors, exitCode } = readTextSources(ctx, files, 'sort');
      const sorted = [...lines].sort((a, b) => {
        if (numeric) {
          const na = parseFloat(a.trim());
          const nb = parseFloat(b.trim());
          const aValid = !Number.isNaN(na);
          const bValid = !Number.isNaN(nb);
          if (aValid && bValid && na !== nb) {
            return reverse ? nb - na : na - nb;
          }
        }
        const sa = ignoreCase ? a.toLowerCase() : a;
        const sb = ignoreCase ? b.toLowerCase() : b;
        const cmp = sa < sb ? -1 : sa > sb ? 1 : 0;
        return reverse ? -cmp : cmp;
      });

      const finalLines = unique
        ? sorted.filter((line, idx) => {
            if (idx === 0) return true;
            const prev = sorted[idx - 1];
            return ignoreCase
              ? line.toLowerCase() !== prev.toLowerCase()
              : line !== prev;
          })
        : sorted;

      return {
        output: [...errors, ...finalLines].join('\n'),
        exitCode,
      };
    }

    case 'uniq': {
      let count = false;
      let onlyDuplicates = false;
      let onlyUnique = false;
      let ignoreCase = false;
      const files: string[] = [];

      for (const a of args) {
        if (a.startsWith('-') && a.length > 1) {
          for (const flag of a.slice(1)) {
            if (flag === 'c') count = true;
            else if (flag === 'd') onlyDuplicates = true;
            else if (flag === 'u') onlyUnique = true;
            else if (flag === 'i') ignoreCase = true;
          }
        } else {
          files.push(a);
        }
      }

      const { lines, errors, exitCode } = readTextSources(ctx, files, 'uniq');
      const groups: Array<{ text: string; n: number }> = [];
      for (const line of lines) {
        const last = groups[groups.length - 1];
        const eq =
          last &&
          (ignoreCase
            ? last.text.toLowerCase() === line.toLowerCase()
            : last.text === line);
        if (eq) {
          last.n += 1;
        } else {
          groups.push({ text: line, n: 1 });
        }
      }

      const out: string[] = [];
      for (const g of groups) {
        if (onlyDuplicates && g.n < 2) continue;
        if (onlyUnique && g.n > 1) continue;
        out.push(count ? `${String(g.n).padStart(7, ' ')} ${g.text}` : g.text);
      }

      return {
        output: [...errors, ...out].join('\n'),
        exitCode,
      };
    }

    case 'cut': {
      let delimiter = '\t';
      let fieldSpec: string | null = null;
      let charSpec: string | null = null;
      const files: string[] = [];

      for (let i = 0; i < args.length; i++) {
        const a = args[i];
        if (a === '-d' && args[i + 1] !== undefined) {
          delimiter = args[++i];
        } else if (a.startsWith('-d') && a.length > 2) {
          delimiter = a.slice(2);
        } else if (a === '-f' && args[i + 1] !== undefined) {
          fieldSpec = args[++i];
        } else if (a.startsWith('-f') && a.length > 2) {
          fieldSpec = a.slice(2);
        } else if (a === '-c' && args[i + 1] !== undefined) {
          charSpec = args[++i];
        } else if (a.startsWith('-c') && a.length > 2) {
          charSpec = a.slice(2);
        } else if (!a.startsWith('-')) {
          files.push(a);
        }
      }

      if (!fieldSpec && !charSpec) {
        return {
          output: 'cut: debes indicar una lista de campos (-f) o caracteres (-c), ej. cut -d: -f1 /etc/passwd',
          exitCode: 1,
        };
      }

      const { lines, errors, exitCode } = readTextSources(ctx, files, 'cut');
      const out = lines.map((line) => {
        if (charSpec) {
          const cols = parseFieldSpec(charSpec, line.length);
          return cols.map((idx) => line[idx - 1] ?? '').join('');
        }
        if (!line.includes(delimiter)) {
          return line;
        }
        const parts = line.split(delimiter);
        const cols = parseFieldSpec(fieldSpec!, parts.length);
        return cols.map((idx) => parts[idx - 1] ?? '').join(delimiter);
      });

      return {
        output: [...errors, ...out].join('\n'),
        exitCode,
      };
    }

    default:
      return null;
  }
}
