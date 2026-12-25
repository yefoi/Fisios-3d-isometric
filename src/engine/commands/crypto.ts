import {
  appendJournal,
  computeSimpleSha256,
  getNodeAt,
  hasNodePermission,
  resolvePath,
} from '../virtualState';
import { FsNode, VirtualState } from '../../types/game';
import {
  CommandResult,
  createDirectoryPath,
  InteractivePrompt,
  StageContext,
  StageOutcome,
  writeFileContent,
} from './types';

interface TarEntry {
  path: string;
  type: 'file' | 'dir';
  mode: number;
  content?: string;
}

interface TarArchivePayload {
  format: 'fisios-tar-v1';
  gzip: boolean;
  createdAt: string;
  entries: TarEntry[];
}

const TAR_HEADER_PREFIX = 'FISIOS-TAR-V1\n';

function collectTarEntries(
  state: VirtualState,
  node: FsNode,
  relPath: string,
  actingUser: string,
  out: TarEntry[]
): string | null {
  if (node.type === 'dir') {
    if (!hasNodePermission(state, node, actingUser, 'r') || !hasNodePermission(state, node, actingUser, 'x')) {
      return `tar: ${relPath}: No se puede abrir: Permiso denegado`;
    }
    out.push({ path: relPath.endsWith('/') ? relPath : `${relPath}/`, type: 'dir', mode: node.mode });
    for (const [childName, child] of Object.entries(node.children ?? {}).sort(([a], [b]) => a.localeCompare(b))) {
      const childRel = `${relPath.replace(/\/$/, '')}/${childName}`;
      const err = collectTarEntries(state, child, childRel, actingUser, out);
      if (err) return err;
    }
    return null;
  }
  if (!hasNodePermission(state, node, actingUser, 'r')) {
    return `tar: ${relPath}: No se puede abrir: Permiso denegado`;
  }
  out.push({
    path: relPath,
    type: 'file',
    mode: node.mode,
    content: node.content ?? '',
  });
  return null;
}

function parseTarArchive(raw: string): TarArchivePayload | null {
  if (!raw.startsWith(TAR_HEADER_PREFIX)) return null;
  try {
    const parsed = JSON.parse(raw.slice(TAR_HEADER_PREFIX.length)) as TarArchivePayload;
    if (parsed.format !== 'fisios-tar-v1' || !Array.isArray(parsed.entries)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function encodeBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return typeof btoa === 'function'
    ? btoa(binary)
    : Buffer.from(bytes).toString('base64');
}

function decodeBase64(b64: string): Uint8Array | null {
  try {
    const clean = b64.replace(/\s+/g, '');
    if (typeof atob === 'function') {
      const binary = atob(clean);
      const out = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        out[i] = binary.charCodeAt(i);
      }
      return out;
    }
    return new Uint8Array(Buffer.from(clean, 'base64'));
  } catch {
    return null;
  }
}

/** Deterministic symmetric cipher for simulated gpg/openssl (reversibly checks passphrase via SHA-256 tag) */
function xorStream(data: Uint8Array, keyMaterial: string): Uint8Array {
  const out = new Uint8Array(data.length);
  let blockIdx = 0;
  let blockHex = computeSimpleSha256(`${keyMaterial}:0`);
  for (let i = 0; i < data.length; i++) {
    const posInBlock = i % 32;
    if (i > 0 && posInBlock === 0) {
      blockIdx++;
      blockHex = computeSimpleSha256(`${keyMaterial}:${blockIdx}`);
    }
    const keyByte = parseInt(blockHex.slice(posInBlock * 2, posInBlock * 2 + 2), 16);
    out[i] = data[i] ^ keyByte;
  }
  return out;
}

function encryptSymmetricPayload(
  plaintext: string,
  passphrase: string,
  scheme: 'gpg' | 'openssl'
): string {
  const bytes = new TextEncoder().encode(plaintext);
  const cipherBytes = xorStream(bytes, `${scheme}:${passphrase}`);
  const mac = computeSimpleSha256(`${scheme}:${passphrase}:${plaintext}`).slice(0, 16);
  const encoded = encodeBase64(cipherBytes);
  const wrapped = encoded.match(/.{1,64}/g)?.join('\n') ?? encoded;

  if (scheme === 'gpg') {
    return [
      '-----BEGIN PGP MESSAGE-----',
      'Version: GnuPG v2.4 (Fisios Lab AES256)',
      `X-Fisios-Tag: ${mac}`,
      '',
      wrapped,
      '-----END PGP MESSAGE-----',
    ].join('\n');
  }

  return `Salted__FISIOS_AES256:${mac}:${encoded}`;
}

function decryptSymmetricPayload(
  ciphertext: string,
  passphrase: string,
  scheme: 'gpg' | 'openssl'
): { ok: true; plaintext: string } | { ok: false; error: string } {
  let mac = '';
  let body = '';

  if (scheme === 'gpg') {
    const lines = ciphertext.trim().split('\n');
    if (
      lines[0]?.trim() !== '-----BEGIN PGP MESSAGE-----' ||
      lines[lines.length - 1]?.trim() !== '-----END PGP MESSAGE-----'
    ) {
      return { ok: false, error: 'gpg: no se encontraron datos OpenPGP válidos.' };
    }
    const tagLine = lines.find((l) => l.startsWith('X-Fisios-Tag:'));
    if (!tagLine) {
      return { ok: false, error: 'gpg: formato de mensaje cifrado incompatible.' };
    }
    mac = tagLine.slice('X-Fisios-Tag:'.length).trim();
    const emptyIdx = lines.indexOf('');
    body = lines.slice(emptyIdx + 1, -1).join('');
  } else {
    const trimmed = ciphertext.trim();
    if (!trimmed.startsWith('Salted__FISIOS_AES256:')) {
      return { ok: false, error: 'bad magic number (no es un archivo cifrado con openssl enc)' };
    }
    const parts = trimmed.split(':');
    if (parts.length < 3) {
      return { ok: false, error: 'error reading input file' };
    }
    mac = parts[1];
    body = parts.slice(2).join(':');
  }

  const cipherBytes = decodeBase64(body);
  if (!cipherBytes) {
    return {
      ok: false,
      error:
        scheme === 'gpg'
          ? 'gpg: datos cifrados corruptos.'
          : 'bad decrypt',
    };
  }
  const plainBytes = xorStream(cipherBytes, `${scheme}:${passphrase}`);
  const plaintext = new TextDecoder().decode(plainBytes);
  const expectedMac = computeSimpleSha256(`${scheme}:${passphrase}:${plaintext}`).slice(0, 16);
  if (expectedMac !== mac) {
    return {
      ok: false,
      error:
        scheme === 'gpg'
          ? 'gpg: error en el descifrado: clave de sesión incorrecta (Bad session key)'
          : 'bad decrypt\n40A7E21C:error:1C800064:Provider routines:ossl_cipher_unpadblock:bad decrypt',
    };
  }
  return { ok: true, plaintext };
}

function executeGpgWithPassphrase(
  state: VirtualState,
  mode: 'encrypt' | 'decrypt',
  inputAbs: string,
  outputAbs: string | null,
  passphrase: string,
  actingUser: string
): CommandResult {
  const inRes = getNodeAt(state, inputAbs, actingUser, true);
  if (!inRes.node || inRes.node.type !== 'file') {
    return {
      state,
      output: `gpg: no se puede abrir '${inputAbs}': No existe el archivo o es un directorio`,
      exitCode: 2,
    };
  }
  if (!hasNodePermission(state, inRes.node, actingUser, 'r')) {
    return {
      state,
      output: `gpg: no se puede leer '${inputAbs}': Permiso denegado`,
      exitCode: 2,
    };
  }

  if (mode === 'encrypt') {
    if (passphrase.trim().length < 3) {
      return {
        state,
        output: 'gpg: la frase de paso debe tener al menos 3 caracteres.',
        exitCode: 2,
      };
    }
    const targetOut = outputAbs ?? `${inputAbs}.gpg`;
    const encrypted = encryptSymmetricPayload(inRes.node.content ?? '', passphrase, 'gpg');
    const err = writeFileContent(state, targetOut, encrypted, actingUser, false);
    if (err) {
      return { state, output: `gpg: ${err}`, exitCode: 2 };
    }
    state.backupEncrypted = true;
    appendJournal(
      state,
      'gpg',
      `user=${actingUser} encrypted '${inputAbs}' -> '${targetOut}' (AES256 symmetric)`,
      1460
    );
    return {
      state,
      output: `gpg: archivo cifrado con AES256 guardado en '${targetOut}'.`,
      exitCode: 0,
    };
  }

  const decrypted = decryptSymmetricPayload(inRes.node.content ?? '', passphrase, 'gpg');
  if (!decrypted.ok) {
    return { state, output: decrypted.error, exitCode: 2 };
  }
  if (outputAbs) {
    const err = writeFileContent(state, outputAbs, decrypted.plaintext, actingUser, false);
    if (err) {
      return { state, output: `gpg: ${err}`, exitCode: 2 };
    }
    return {
      state,
      output: `gpg: archivo descifrado correctamente en '${outputAbs}'.`,
      exitCode: 0,
    };
  }
  return {
    state,
    output: decrypted.plaintext,
    exitCode: 0,
  };
}

export function handleCryptoCommand(ctx: StageContext): StageOutcome | null {
  const { cmd, args, state, actingUser } = ctx;

  switch (cmd) {
    case 'tar': {
      if (args.length === 0) {
        return {
          output: 'tar: uso: tar -czf <archivo.tar.gz> <rutas...> | tar -tzf <archivo> | tar -xzf <archivo> [-C dir]',
          exitCode: 2,
        };
      }

      let mode: 'create' | 'list' | 'extract' | null = null;
      let gzip = false;
      let verbose = false;
      let archiveArg: string | null = null;
      let destDirArg: string | null = null;
      const targets: string[] = [];

      for (let i = 0; i < args.length; i++) {
        const a = args[i];
        if (a === '-C' && args[i + 1]) {
          destDirArg = args[++i];
          continue;
        }
        if (i === 0 && !a.startsWith('-') && /^[cxtzvf]+$/.test(a)) {
          // Support BSD-style flags like `tar czf backup.tar.gz dir`
          if (a.includes('c')) mode = 'create';
          if (a.includes('t')) mode = 'list';
          if (a.includes('x')) mode = 'extract';
          if (a.includes('z')) gzip = true;
          if (a.includes('v')) verbose = true;
          if (a.includes('f') && args[i + 1]) {
            archiveArg = args[++i];
          }
          continue;
        }
        if (a.startsWith('-') && a.length > 1) {
          if (a === '--create') {
            mode = 'create';
            continue;
          }
          if (a === '--list') {
            mode = 'list';
            continue;
          }
          if (a === '--extract') {
            mode = 'extract';
            continue;
          }
          if (a === '--gzip') {
            gzip = true;
            continue;
          }
          if (a === '--verbose') {
            verbose = true;
            continue;
          }
          if (a === '--file' && args[i + 1]) {
            archiveArg = args[++i];
            continue;
          }
          for (let j = 1; j < a.length; j++) {
            const ch = a[j];
            if (ch === 'c') mode = 'create';
            else if (ch === 't') mode = 'list';
            else if (ch === 'x') mode = 'extract';
            else if (ch === 'z') gzip = true;
            else if (ch === 'v') verbose = true;
            else if (ch === 'f') {
              const rest = a.slice(j + 1);
              if (rest) {
                archiveArg = rest;
                break;
              } else if (args[i + 1]) {
                archiveArg = args[++i];
              }
            }
          }
          continue;
        }
        targets.push(a);
      }

      if (!mode || !archiveArg) {
        return {
          output: 'tar: indica una acción (-c crear, -t listar, -x extraer) y -f <archivo>.',
          exitCode: 2,
        };
      }

      const archiveAbs = resolvePath(state, archiveArg, actingUser);

      if (mode === 'create') {
        if (targets.length === 0) {
          return {
            output: 'tar: se niega a crear un archivo vacío (indica al menos un fichero o directorio).',
            exitCode: 2,
          };
        }
        const entries: TarEntry[] = [];
        for (const t of targets) {
          const abs = resolvePath(state, t, actingUser);
          const lookup = getNodeAt(state, abs, actingUser, true);
          if (!lookup.node) {
            return {
              output: `tar: ${t}: No se puede efectuar stat: ${
                lookup.error === 'EACCES' ? 'Permiso denegado' : 'No existe el archivo o el directorio'
              }`,
              exitCode: 2,
            };
          }
          const cleanRel =
            t
              .replace(/^~\/+/, '')
              .replace(/^\/+/, '')
              .replace(/\/+$/, '') || lookup.node.name;
          const err = collectTarEntries(state, lookup.node, cleanRel, actingUser, entries);
          if (err) return { output: err, exitCode: 2 };
        }
        const payload: TarArchivePayload = {
          format: 'fisios-tar-v1',
          gzip,
          createdAt: '2026-11-30T10:30:00Z',
          entries,
        };
        const content = TAR_HEADER_PREFIX + JSON.stringify(payload);
        const err = writeFileContent(state, archiveAbs, content, actingUser, false);
        if (err) return { output: `tar: ${err}`, exitCode: 2 };
        appendJournal(
          state,
          'tar',
          `user=${actingUser} created archive '${archiveAbs}' (${entries.length} entries${gzip ? ', gzip' : ''})`,
          1455
        );
        return {
          output: verbose
            ? entries.map((e) => e.path).join('\n')
            : '',
        };
      }

      // list or extract
      const archiveLookup = getNodeAt(state, archiveAbs, actingUser, true);
      if (!archiveLookup.node || archiveLookup.node.type !== 'file') {
        return {
          output: `tar: ${archiveArg}: No se puede abrir: No existe el archivo o es un directorio`,
          exitCode: 2,
        };
      }
      if (!hasNodePermission(state, archiveLookup.node, actingUser, 'r')) {
        return {
          output: `tar: ${archiveArg}: No se puede abrir: Permiso denegado`,
          exitCode: 2,
        };
      }
      const parsed = parseTarArchive(archiveLookup.node.content ?? '');
      if (!parsed) {
        return {
          output: `tar: '${archiveArg}' no parece ser un archivo tar válido.`,
          exitCode: 2,
        };
      }

      if (mode === 'list') {
        return {
          output: parsed.entries
            .map((e) =>
              verbose
                ? `${e.type === 'dir' ? 'd' : '-'}${(e.mode & 0o777).toString(8).padStart(3, '0')} ${e.path}`
                : e.path
            )
            .join('\n'),
        };
      }

      // extract
      const baseDirAbs = destDirArg
        ? resolvePath(state, destDirArg, actingUser)
        : state.cwd;
      const baseLookup = getNodeAt(state, baseDirAbs, actingUser, true);
      if (!baseLookup.node || baseLookup.node.type !== 'dir') {
        return {
          output: `tar: ${destDirArg ?? baseDirAbs}: No es un directorio válido`,
          exitCode: 2,
        };
      }

      const extracted: string[] = [];
      for (const entry of parsed.entries) {
        const clean = entry.path.replace(/^\/+/, '').replace(/\/+$/, '');
        if (!clean || clean.includes('..')) continue;
        const fullTarget = baseDirAbs === '/' ? `/${clean}` : `${baseDirAbs}/${clean}`;
        if (entry.type === 'dir') {
          const err = createDirectoryPath(state, fullTarget, actingUser, true);
          if (err) return { output: `tar: ${err}`, exitCode: 2 };
          extracted.push(entry.path);
        } else {
          const parentPath = fullTarget.slice(0, fullTarget.lastIndexOf('/')) || '/';
          const dirErr = createDirectoryPath(state, parentPath, actingUser, true);
          if (dirErr) return { output: `tar: ${dirErr}`, exitCode: 2 };
          const writeErr = writeFileContent(
            state,
            fullTarget,
            entry.content ?? '',
            actingUser,
            false
          );
          if (writeErr) return { output: `tar: ${writeErr}`, exitCode: 2 };
          const created = getNodeAt(state, fullTarget, actingUser, true).node;
          if (created) created.mode = entry.mode;
          extracted.push(entry.path);
        }
      }

      return {
        output: verbose ? extracted.join('\n') : '',
      };
    }

    case 'gpg': {
      let mode: 'encrypt' | 'decrypt' | null = null;
      let passphrase: string | null = null;
      let outputArg: string | null = null;
      const positional: string[] = [];

      for (let i = 0; i < args.length; i++) {
        const a = args[i];
        if (a === '-c' || a === '--symmetric') {
          mode = 'encrypt';
        } else if (a === '-d' || a === '--decrypt') {
          mode = 'decrypt';
        } else if (a === '--passphrase' && args[i + 1] !== undefined) {
          passphrase = args[++i];
        } else if (a.startsWith('--passphrase=')) {
          passphrase = a.slice('--passphrase='.length);
        } else if ((a === '-o' || a === '--output') && args[i + 1]) {
          outputArg = args[++i];
        } else if (a === '--batch' || a === '--yes' || a === '-a' || a === '--armor' || a === '--cipher-algo') {
          if (a === '--cipher-algo' && args[i + 1]) i++;
        } else if (!a.startsWith('-')) {
          positional.push(a);
        }
      }

      if (!mode || positional.length === 0) {
        return {
          output:
            'gpg: uso:\n  gpg -c <archivo>                              (cifrar con frase de paso)\n  gpg -c --passphrase <clave> <archivo>         (cifrar sin prompt interactivo)\n  gpg -d <archivo.gpg> [-o <salida>]            (descifrar)',
          exitCode: 2,
        };
      }

      const inputAbs = resolvePath(state, positional[0], actingUser);
      const outputAbs = outputArg ? resolvePath(state, outputArg, actingUser) : null;

      if (passphrase === null) {
        return {
          prompt: {
            kind: 'gpg_passphrase',
            promptText:
              mode === 'encrypt'
                ? `Introduzca frase de paso para cifrar '${positional[0]}':`
                : `Introduzca frase de paso para descifrar '${positional[0]}':`,
            maskInput: true,
            payload: {
              mode,
              inputAbs,
              outputAbs: outputAbs ?? '',
              actingUser,
            },
          },
        };
      }

      const res = executeGpgWithPassphrase(
        state,
        mode,
        inputAbs,
        outputAbs,
        passphrase,
        actingUser
      );
      return { output: res.output, exitCode: res.exitCode };
    }

    case 'openssl': {
      const sub = args[0];
      if (!sub) {
        return {
          output:
            'openssl: uso:\n  openssl enc -aes-256-cbc -in <entrada> -out <salida> -pass pass:<clave>\n  openssl enc -aes-256-cbc -d -in <cifrado> -out <salida> -pass pass:<clave>\n  openssl dgst -sha256 <archivo>',
          exitCode: 1,
        };
      }

      if (sub === 'dgst') {
        const target = args.slice(1).find((a) => !a.startsWith('-'));
        if (!target) {
          return { output: 'openssl dgst: indica un archivo', exitCode: 1 };
        }
        const abs = resolvePath(state, target, actingUser);
        const lookup = getNodeAt(state, abs, actingUser, true);
        if (!lookup.node || lookup.node.type !== 'file') {
          return { output: `openssl: ${target}: No existe el archivo`, exitCode: 1 };
        }
        if (!hasNodePermission(state, lookup.node, actingUser, 'r')) {
          return { output: `openssl: ${target}: Permiso denegado`, exitCode: 1 };
        }
        const hash = computeSimpleSha256(lookup.node.content ?? '');
        return { output: `SHA2-256(${target})= ${hash}` };
      }

      if (sub !== 'enc') {
        return {
          output: `openssl: subcomando '${sub}' no soportado en el laboratorio. Usa 'enc' o 'dgst'.`,
          exitCode: 1,
        };
      }

      let decrypt = false;
      let inArg: string | null = null;
      let outArg: string | null = null;
      let passphrase: string | null = null;

      for (let i = 1; i < args.length; i++) {
        const a = args[i];
        if (a === '-d') decrypt = true;
        else if (a === '-in' && args[i + 1]) inArg = args[++i];
        else if (a === '-out' && args[i + 1]) outArg = args[++i];
        else if (a === '-k' && args[i + 1]) passphrase = args[++i];
        else if (a === '-pass' && args[i + 1]) {
          const val = args[++i];
          passphrase = val.startsWith('pass:') ? val.slice(5) : val;
        }
      }

      if (!inArg || passphrase === null) {
        return {
          output:
            'openssl enc: indica -in <archivo> y -pass pass:<clave> (o -k <clave>).\nEjemplo: openssl enc -aes-256-cbc -pbkdf2 -in backup.tar.gz -out backup.tar.gz.enc -pass pass:Fisios2026!',
          exitCode: 1,
        };
      }

      const inAbs = resolvePath(state, inArg, actingUser);
      const inLookup = getNodeAt(state, inAbs, actingUser, true);
      if (!inLookup.node || inLookup.node.type !== 'file') {
        return { output: `openssl: no se puede abrir '${inArg}': No existe el archivo`, exitCode: 1 };
      }
      if (!hasNodePermission(state, inLookup.node, actingUser, 'r')) {
        return { output: `openssl: '${inArg}': Permiso denegado`, exitCode: 1 };
      }

      if (!decrypt) {
        const encrypted = encryptSymmetricPayload(inLookup.node.content ?? '', passphrase, 'openssl');
        if (outArg) {
          const outAbs = resolvePath(state, outArg, actingUser);
          const err = writeFileContent(state, outAbs, encrypted, actingUser, false);
          if (err) return { output: `openssl: ${err}`, exitCode: 1 };
          state.backupEncrypted = true;
          appendJournal(
            state,
            'openssl',
            `user=${actingUser} encrypted '${inAbs}' -> '${outAbs}' (aes-256-cbc)`,
            1465
          );
          return { output: `Archivo cifrado (AES-256-CBC) guardado en '${outArg}'.` };
        }
        state.backupEncrypted = true;
        return { output: encrypted };
      }

      const decrypted = decryptSymmetricPayload(inLookup.node.content ?? '', passphrase, 'openssl');
      if (!decrypted.ok) {
        return { output: decrypted.error, exitCode: 1 };
      }
      if (outArg) {
        const outAbs = resolvePath(state, outArg, actingUser);
        const err = writeFileContent(state, outAbs, decrypted.plaintext, actingUser, false);
        if (err) return { output: `openssl: ${err}`, exitCode: 1 };
        return { output: `Archivo descifrado guardado en '${outArg}'.` };
      }
      return { output: decrypted.plaintext };
    }

    default:
      return null;
  }
}

export function resolveCryptoInteractivePrompt(
  state: VirtualState,
  prompt: InteractivePrompt,
  answer: string
): CommandResult {
  if (prompt.kind === 'gpg_passphrase') {
    const mode = prompt.payload.mode === 'decrypt' ? 'decrypt' : 'encrypt';
    const inputAbs = prompt.payload.inputAbs;
    const outputAbs = prompt.payload.outputAbs || null;
    const actingUser = prompt.payload.actingUser || state.currentUser;
    return executeGpgWithPassphrase(
      state,
      mode,
      inputAbs,
      outputAbs,
      answer,
      actingUser
    );
  }
  return { state, output: '', exitCode: 0 };
}
