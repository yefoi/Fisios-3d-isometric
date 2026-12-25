import {
  computeSimpleSha256,
  formatMode,
  getNodeAt,
  getParentAndBase,
  getPrimaryGroupName,
  hasNodePermission,
  parseChmodSpec,
  resolvePath,
} from '../virtualState';
import { FsNode } from '../../types/game';
import {
  cloneFsNode,
  createDirectoryPath,
  formatLsLongLine,
  nodeSize,
  recordBanditLevelSolved,
  StageContext,
  StageOutcome,
  writeFileContent,
} from './types';

function globToRegExp(pattern: string, caseInsensitive: boolean): RegExp {
  const escaped = pattern
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*')
    .replace(/\?/g, '.');
  return new RegExp(`^${escaped}$`, caseInsensitive ? 'i' : '');
}

export function handleFsCommand(ctx: StageContext): StageOutcome | null {
  const { cmd, args, state, stdin, actingUser, viaSudo, isPiped } = ctx;
  let output = '';
  let exitCode = 0;

  switch (cmd) {
    case 'pwd':
      return { output: state.cwd };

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
      return { output, exitCode };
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
      return { output: lines.join('\n'), exitCode };
    }

    case 'stat': {
      const targets = args.filter((a) => !a.startsWith('-'));
      if (targets.length === 0) {
        return { output: 'stat: falta un operando', exitCode: 1 };
      }
      const blocks: string[] = [];
      for (const t of targets) {
        const abs = resolvePath(state, t, actingUser);
        const res = getNodeAt(state, abs, actingUser, true);
        if (!res.node) {
          blocks.push(
            `stat: no se puede efectuar 'stat' sobre '${t}': ${
              res.error === 'EACCES' ? 'Permiso denegado' : 'No existe el archivo o el directorio'
            }`
          );
          exitCode = 1;
          continue;
        }
        const n = res.node;
        const sz = nodeSize(n);
        const blocksCount = Math.ceil(sz / 512);
        const typeLabel = n.type === 'dir' ? 'directorio' : 'fichero regular';
        const octalMode = (n.mode & 0o777).toString(8).padStart(4, '0');
        const symMode = formatMode(n);
        const ownerUser = state.users[n.owner];
        const uidNum = ownerUser ? ownerUser.uid : /^\d+$/.test(n.owner) ? n.owner : 0;
        const ownerLabel = ownerUser ? ownerUser.username : 'UNKNOWN';
        const groupObj = state.groups[n.group];
        const gidNum = groupObj ? groupObj.gid : /^\d+$/.test(n.group) ? n.group : 0;
        const groupLabel = groupObj ? groupObj.name : 'UNKNOWN';
        const links = n.type === 'dir' ? Object.keys(n.children ?? {}).length + 2 : 1;

        blocks.push(
          [
            `  Fichero: ${t}`,
            `  Tamaño: ${sz}          Bloques: ${blocksCount}          Bloque E/S: 4096   ${typeLabel}`,
            `Dispositivo: 801h/2049d   Enlaces: ${links}`,
            `Acceso: (${octalMode}/${symMode})  Uid: (${String(uidNum).padStart(5, ' ')}/${ownerLabel.padStart(8, ' ')})   Gid: (${String(gidNum).padStart(5, ' ')}/${groupLabel.padStart(8, ' ')})`,
            `Modificación: 2026 ${n.mtime}:00 +0100`,
          ].join('\n')
        );
      }
      return { output: blocks.join('\n'), exitCode };
    }

    case 'find': {
      const startPaths: string[] = [];
      let namePattern: string | null = null;
      let nameCaseInsensitive = false;
      let typeFilter: 'f' | 'd' | null = null;
      let maxDepth: number | null = null;

      for (let i = 0; i < args.length; i++) {
        const a = args[i];
        if ((a === '-name' || a === '-iname') && args[i + 1] !== undefined) {
          namePattern = args[++i];
          nameCaseInsensitive = a === '-iname';
        } else if (a === '-type' && args[i + 1] !== undefined) {
          const val = args[++i];
          if (val === 'f' || val === 'd') {
            typeFilter = val;
          } else {
            return { output: `find: argumento desconocido para -type: ${val}`, exitCode: 1 };
          }
        } else if (a === '-maxdepth' && args[i + 1] !== undefined) {
          maxDepth = Math.max(0, parseInt(args[++i], 10) || 0);
        } else if (!a.startsWith('-')) {
          startPaths.push(a);
        }
      }

      if (startPaths.length === 0) startPaths.push('.');
      const nameRegex = namePattern ? globToRegExp(namePattern, nameCaseInsensitive) : null;
      const lines: string[] = [];

      const visit = (node: FsNode, displayPath: string, depth: number) => {
        const nodeName =
          displayPath === '.' || displayPath === '/'
            ? displayPath
            : displayPath.split('/').filter(Boolean).pop() ?? node.name;
        const typeOk =
          !typeFilter ||
          (typeFilter === 'f' && node.type === 'file') ||
          (typeFilter === 'd' && node.type === 'dir');
        const nameOk = !nameRegex || nameRegex.test(nodeName);
        if (typeOk && nameOk) {
          lines.push(displayPath);
        }

        if (node.type !== 'dir') return;
        if (maxDepth !== null && depth >= maxDepth) return;
        if (
          !hasNodePermission(state, node, actingUser, 'r') ||
          !hasNodePermission(state, node, actingUser, 'x')
        ) {
          lines.push(`find: '${displayPath}': Permiso denegado`);
          exitCode = 1;
          return;
        }
        const entries = Object.keys(node.children ?? {}).sort();
        for (const childName of entries) {
          const child = node.children![childName];
          const childDisplay =
            displayPath === '/'
              ? `/${childName}`
              : displayPath.endsWith('/')
              ? `${displayPath}${childName}`
              : `${displayPath}/${childName}`;
          visit(child, childDisplay, depth + 1);
        }
      };

      for (const rawStart of startPaths) {
        const abs = resolvePath(state, rawStart, actingUser);
        const res = getNodeAt(state, abs, actingUser, true);
        if (!res.node) {
          lines.push(
            `find: '${rawStart}': ${
              res.error === 'EACCES' ? 'Permiso denegado' : 'No existe el archivo o el directorio'
            }`
          );
          exitCode = 1;
          continue;
        }
        visit(res.node, rawStart, 0);
      }
      return { output: lines.join('\n'), exitCode };
    }

    case 'mkdir': {
      let parents = false;
      const targets: string[] = [];
      for (const a of args) {
        if (a === '-p') parents = true;
        else targets.push(a);
      }
      if (targets.length === 0) {
        return { output: 'mkdir: falta un operando', exitCode: 1 };
      }
      const errs: string[] = [];
      for (const t of targets) {
        const abs = resolvePath(state, t, actingUser);
        const err = createDirectoryPath(state, abs, actingUser, parents);
        if (err) errs.push(err);
      }
      return errs.length > 0 ? { output: errs.join('\n'), exitCode: 1 } : { output: '', exitCode: 0 };
    }

    case 'touch': {
      if (args.length === 0) {
        return { output: 'touch: falta un operando de archivo', exitCode: 1 };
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
      return errs.length > 0 ? { output: errs.join('\n'), exitCode: 1 } : { output: '', exitCode: 0 };
    }

    case 'echo':
      return { output: args.join(' ') };

    case 'cat': {
      if (args.length === 0) {
        return { output: stdin };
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
          if (
            abs === '/home/nivel7/informe-B.txt' &&
            actingUser === 'nivel7' &&
            !viaSudo
          ) {
            recordBanditLevelSolved(state, 7);
          }
          parts.push((res.node.content ?? '').replace(/\n$/, ''));
        }
      }
      return { output: parts.join('\n'), exitCode };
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
        return { output: stdin ? sliceText(stdin) : '' };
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
          if (
            abs === '/home/nivel7/informe-B.txt' &&
            actingUser === 'nivel7' &&
            !viaSudo
          ) {
            recordBanditLevelSolved(state, 7);
          }
          outParts.push(sliceText(res.node.content ?? ''));
        }
      }
      return { output: outParts.join('\n'), exitCode };
    }

    case 'less': {
      if (args.length === 0 && stdin) {
        return { openLess: { title: 'Entrada estándar (less)', content: stdin } };
      }
      const f = args[0];
      if (!f) {
        return { output: 'less: indica un archivo para visualizar', exitCode: 1 };
      }
      const abs = resolvePath(state, f, actingUser);
      const res = getNodeAt(state, abs, actingUser, true);
      if (!res.node || res.node.type !== 'file') {
        return { output: `less: ${f}: No existe el archivo`, exitCode: 1 };
      }
      if (!hasNodePermission(state, res.node, actingUser, 'r')) {
        return { output: `less: ${f}: Permiso denegado`, exitCode: 1 };
      }
      if (
        abs === '/home/nivel7/informe-B.txt' &&
        actingUser === 'nivel7' &&
        !viaSudo
      ) {
        recordBanditLevelSolved(state, 7);
      }
      return { openLess: { title: abs, content: res.node.content ?? '' } };
    }

    case 'nano': {
      const f = args[0];
      if (!f) {
        return {
          output: 'nano: especifica un nombre de archivo (ej. nano ~/fisios/pacientes/paciente-001.txt)',
          exitCode: 1,
        };
      }
      const abs = resolvePath(state, f, actingUser);
      const res = getNodeAt(state, abs, actingUser, true);
      if (res.error === 'EACCES') {
        return { output: `nano: ${f}: Permiso denegado`, exitCode: 1 };
      }
      if (res.node) {
        if (res.node.type === 'dir') {
          return { output: `nano: '${f}' es un directorio`, exitCode: 1 };
        }
        if (!hasNodePermission(state, res.node, actingUser, 'r')) {
          return { output: `nano: ${f}: Permiso denegado`, exitCode: 1 };
        }
        return {
          openNano: {
            path: abs,
            content: res.node.content ?? '',
            readOnly: !hasNodePermission(state, res.node, actingUser, 'w'),
          },
        };
      }
      const { parent } = getParentAndBase(abs);
      const pRes = getNodeAt(state, parent, actingUser, true);
      if (pRes.error === 'EACCES' || (pRes.node && !hasNodePermission(state, pRes.node, actingUser, 'x'))) {
        return { output: `nano: ${f}: Permiso denegado`, exitCode: 1 };
      }
      if (!pRes.node || pRes.node.type !== 'dir') {
        return { output: `nano: el directorio padre '${parent}' no existe`, exitCode: 1 };
      }
      return {
        openNano: {
          path: abs,
          content: '',
          readOnly: !hasNodePermission(state, pRes.node, actingUser, 'w'),
        },
      };
    }

    case 'cp': {
      const recursive = args.includes('-r') || args.includes('-R');
      const paths = args.filter((a) => !a.startsWith('-'));
      if (paths.length < 2) {
        return { output: 'cp: falta el archivo de destino', exitCode: 1 };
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
      return errs.length > 0 ? { output: errs.join('\n'), exitCode: 1 } : { output: '', exitCode: 0 };
    }

    case 'mv': {
      const paths = args.filter((a) => !a.startsWith('-'));
      if (paths.length < 2) {
        return { output: 'mv: falta el destino', exitCode: 1 };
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
      return errs.length > 0 ? { output: errs.join('\n'), exitCode: 1 } : { output: '', exitCode: 0 };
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
        return { output: 'rm: falta un operando', exitCode: 1 };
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
      return errs.length > 0 ? { output: errs.join('\n'), exitCode: 1 } : { output: '', exitCode: 0 };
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
        return { output: 'chmod: uso: chmod [-R] <modo> <archivo...>', exitCode: 1 };
      }
      const [spec, ...targets] = positional;
      if (parseChmodSpec(0o755, spec) === null) {
        return { output: `chmod: modo inválido: '${spec}'`, exitCode: 1 };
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
      return errs.length > 0 ? { output: errs.join('\n'), exitCode: 1 } : { output: '', exitCode: 0 };
    }

    case 'chown': {
      const recursive = args.includes('-R');
      const positional = args.filter((a) => !a.startsWith('-'));
      if (positional.length < 2) {
        return { output: 'chown: uso: chown [-R] <dueño[:grupo]> <archivo...>', exitCode: 1 };
      }
      if (actingUser !== 'root') {
        return { output: 'chown: operación no permitida (usa sudo)', exitCode: 1 };
      }
      const [ownerSpec, ...targets] = positional;
      const [newOwner, newGroup] = ownerSpec.split(':');
      if (newOwner && !state.users[newOwner]) {
        return { output: `chown: usuario inválido: '${newOwner}'`, exitCode: 1 };
      }
      if (newGroup && !state.groups[newGroup]) {
        return { output: `chown: grupo inválido: '${newGroup}'`, exitCode: 1 };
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
      return errs.length > 0 ? { output: errs.join('\n'), exitCode: 1 } : { output: '', exitCode: 0 };
    }

    case 'lsblk':
      return {
        output: [
          'NAME   MAJ:MIN RM  SIZE RO TYPE MOUNTPOINTS',
          'sda      8:0    0 80.1G  0 disk ',
          '└─sda1   8:1    0 80.1G  0 part /',
          'sr0     11:0    1 1024M  0 rom  ',
        ].join('\n'),
      };

    case 'df':
      return {
        output: [
          'S.ficheros     Tipo     Tamaño Usados  Disp Uso% Montado en',
          'udev           devtmpfs   1,9G      0  1,9G   0% /dev',
          'tmpfs          tmpfs      392M   1,4M  391M   1% /run',
          '/dev/sda1      ext4        79G   8,4G   67G  12% /',
          'tmpfs          tmpfs      2,0G      0  2,0G   0% /dev/shm',
        ].join('\n'),
      };

    case 'sha256sum': {
      if (args.length === 0 && stdin) {
        return { output: `${computeSimpleSha256(stdin)}  -` };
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
      return { output: lines.join('\n'), exitCode };
    }

    default:
      return null;
  }
}
