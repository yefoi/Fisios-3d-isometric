import {
  appendJournal,
  getNodeAt,
  getPrimaryGroupName,
  getUserGroups,
  hasNodePermission,
  inspectNode,
  isUserInGroup,
  syncSystemEtcFiles,
} from '../virtualState';
import { FsNode, VirtualState } from '../../types/game';
import {
  CommandResult,
  InteractivePrompt,
  recordBanditLevelSolved,
  StageContext,
  StageOutcome,
} from './types';

function openSuSession(
  state: VirtualState,
  targetName: string,
  loginShell: boolean,
  prevUser: string,
  viaRoot: boolean
): void {
  const target = state.users[targetName];
  if (!target) return;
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
    `pam_unix(su-l:session): session opened for user ${targetName}(uid=${target.uid}) by ${
      viaRoot ? 'root(uid=0)' : prevUser
    }`,
    viaRoot ? 1201 : 1212
  );
  if (targetName === 'lucia') {
    state.flags.suLuciaSucceeded = true;
  }
  if (!viaRoot) {
    const banditMatch = targetName.match(/^nivel([1-7])$/);
    if (banditMatch) {
      recordBanditLevelSolved(state, parseInt(banditMatch[1], 10) - 1);
    }
  }
}

export function handleUserCommand(ctx: StageContext): StageOutcome | null {
  const { cmd, args, state, stdin, actingUser, rawCommandForLog, isPiped, executeSubStage } = ctx;

  switch (cmd) {
    case 'whoami':
      return { output: actingUser };

    case 'hostname':
      return { output: state.hostname };

    case 'groups': {
      const target = args[0] ?? actingUser;
      if (!state.users[target]) {
        return { output: `groups: '${target}': no existe ese usuario`, exitCode: 1 };
      }
      const gs = getUserGroups(state, target);
      return { output: args[0] ? `${target} : ${gs.join(' ')}` : gs.join(' ') };
    }

    case 'id': {
      const target = args[0] ?? actingUser;
      const u = state.users[target];
      if (!u) {
        return { output: `id: '${target}': no existe ese usuario`, exitCode: 1 };
      }
      const pGroup = getPrimaryGroupName(state, target);
      const gs = getUserGroups(state, target).map((gn) => {
        const g = state.groups[gn];
        return g ? `${g.gid}(${g.name})` : gn;
      });
      return {
        output: `uid=${u.uid}(${u.username}) gid=${u.gid}(${pGroup}) grupos=${gs.join(',')}`,
      };
    }

    case 'addgroup':
    case 'groupadd': {
      if (actingUser !== 'root') {
        return {
          output: `${cmd}: solo root puede añadir un grupo al sistema (usa sudo).`,
          exitCode: 1,
        };
      }
      let forcedGid: number | null = null;
      let gname = '';
      for (let i = 0; i < args.length; i++) {
        const a = args[i];
        if (a === '-g' && args[i + 1]) {
          const parsed = parseInt(args[++i], 10);
          if (!Number.isNaN(parsed) && parsed > 0) forcedGid = parsed;
        } else if (!a.startsWith('-')) {
          gname = a;
        }
      }
      if (!gname) {
        return { output: `${cmd}: especifica el nombre del grupo.`, exitCode: 1 };
      }
      if (state.groups[gname]) {
        return { output: `${cmd}: El grupo '${gname}' ya existe.`, exitCode: 1 };
      }
      const gid = forcedGid ?? state.nextGid++;
      if (forcedGid && forcedGid >= state.nextGid) {
        state.nextGid = forcedGid + 1;
      }
      state.groups[gname] = { name: gname, gid, members: [] };
      syncSystemEtcFiles(state);
      appendJournal(state, cmd, `new group: name=${gname}, GID=${gid}`, 902);
      return {
        output:
          cmd === 'groupadd'
            ? ''
            : `Añadiendo el grupo '${gname}' (GID ${gid}) ...\nHecho.`,
      };
    }

    case 'delgroup': {
      if (actingUser !== 'root') {
        return { output: 'delgroup: solo root puede eliminar un grupo (usa sudo).', exitCode: 1 };
      }
      const gname = args.find((a) => !a.startsWith('-'));
      if (!gname) {
        return { output: 'delgroup: especifica el nombre del grupo.', exitCode: 1 };
      }
      const grp = state.groups[gname];
      if (!grp) {
        return { output: `delgroup: El grupo '${gname}' no existe.`, exitCode: 1 };
      }
      if (gname === 'root' || gname === 'sudo' || gname === 'kali') {
        return { output: `delgroup: no se puede eliminar el grupo de sistema '${gname}'.`, exitCode: 1 };
      }
      const primaryHolder = Object.values(state.users).find((u) => u.gid === grp.gid);
      if (primaryHolder) {
        return {
          output: `delgroup: '${primaryHolder.username}' todavía tiene '${gname}' como grupo primario; no se puede eliminar.`,
          exitCode: 1,
        };
      }
      delete state.groups[gname];
      syncSystemEtcFiles(state);
      appendJournal(state, 'delgroup', `delete group '${gname}' (GID ${grp.gid})`, 909);
      return { output: `Eliminando el grupo '${gname}' ...\nHecho.` };
    }

    case 'adduser': {
      if (actingUser !== 'root') {
        return {
          output: 'adduser: solo root puede añadir usuarios o grupos (usa sudo).',
          exitCode: 1,
        };
      }
      if (args.length === 2) {
        const [uname, gname] = args;
        if (!state.users[uname]) {
          return { output: `adduser: El usuario '${uname}' no existe.`, exitCode: 1 };
        }
        if (!state.groups[gname]) {
          return { output: `adduser: El grupo '${gname}' no existe.`, exitCode: 1 };
        }
        if (!state.groups[gname].members.includes(uname)) {
          state.groups[gname].members.push(uname);
        }
        syncSystemEtcFiles(state);
        return { output: `Añadiendo al usuario '${uname}' al grupo '${gname}' ...\nHecho.` };
      }
      if (args.length === 1) {
        const uname = args[0];
        if (state.users[uname]) {
          return { output: `adduser: El usuario '${uname}' ya existe.`, exitCode: 1 };
        }
        return {
          output: `Añadiendo el usuario '${uname}' ...`,
          prompt: {
            kind: 'adduser_password',
            promptText: `Nueva contraseña para ${uname}:`,
            maskInput: true,
            payload: { username: uname },
          },
        };
      }
      return {
        output: 'adduser: uso: sudo adduser <usuario>  |  sudo adduser <usuario> <grupo>',
        exitCode: 1,
      };
    }

    case 'useradd': {
      if (actingUser !== 'root') {
        return { output: 'useradd: Permiso denegado (usa sudo).', exitCode: 1 };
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
        return {
          output: 'useradd: uso: sudo useradd [-m] [-c "Nombre"] [-G grupos] [-s shell] <usuario>',
          exitCode: 1,
        };
      }
      if (state.users[uname]) {
        return { output: `useradd: el usuario '${uname}' ya existe`, exitCode: 1 };
      }
      for (const g of extraGroups) {
        if (!state.groups[g]) {
          return { output: `useradd: el grupo '${g}' no existe`, exitCode: 1 };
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
      return { output: '' };
    }

    case 'usermod': {
      if (actingUser !== 'root') {
        return { output: 'usermod: Permiso denegado (usa sudo).', exitCode: 1 };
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
        return { output: `usermod: el usuario '${uname || '?'}' no existe`, exitCode: 1 };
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
            return { output: `usermod: el grupo '${g}' no existe`, exitCode: 1 };
          }
        }
        const primaryGid = state.users[uname].gid;
        if (!append) {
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
      return { output: '' };
    }

    case 'deluser':
    case 'userdel': {
      if (actingUser !== 'root') {
        return { output: `${cmd}: solo root puede eliminar usuarios (usa sudo).`, exitCode: 1 };
      }
      const removeHome = args.includes('-r') || args.includes('--remove-home');
      const uname = args.find((a) => !a.startsWith('-'));
      if (!uname || !state.users[uname]) {
        return { output: `${cmd}: El usuario '${uname || '?'}' no existe.`, exitCode: 1 };
      }
      if (uname === 'root' || uname === 'kali') {
        return {
          output: `${cmd}: no se permite eliminar la cuenta de sistema '${uname}'.`,
          exitCode: 1,
        };
      }
      const oldUid = String(state.users[uname].uid);
      const oldGid = String(state.users[uname].gid);
      const orphanize = (n: FsNode) => {
        if (n.owner === uname) n.owner = oldUid;
        if (n.group === uname) n.group = oldGid;
        if (n.children) Object.values(n.children).forEach(orphanize);
      };
      orphanize(state.fs);
      if (removeHome) {
        const homeParent = inspectNode(state, '/home');
        if (homeParent?.children && homeParent.children[uname]) {
          delete homeParent.children[uname];
        }
      }
      delete state.users[uname];
      for (const g of Object.values(state.groups)) {
        g.members = g.members.filter((m) => m !== uname);
      }
      if (state.groups[uname] && state.groups[uname].members.length === 0) {
        delete state.groups[uname];
      }
      if (uname === 'pablo') state.flags.pabloWasDeleted = true;
      syncSystemEtcFiles(state);
      appendJournal(state, cmd, `delete user '${uname}' (UID ${oldUid})`, 908);
      if (cmd === 'userdel') {
        return {
          output: removeHome
            ? ''
            : `userdel: el directorio /home/${uname} se conserva con propietario numérico ${oldUid}:${oldGid}.`,
        };
      }
      return {
        output: removeHome
          ? `Eliminando al usuario '${uname}' y su directorio /home/${uname} ...\nHecho.`
          : `Eliminando al usuario '${uname}' ...\nAviso: el directorio /home/${uname} se conserva con propietario numérico ${oldUid}:${oldGid}.\nHecho.`,
      };
    }

    case 'passwd': {
      const statusFlag = args.includes('-S');
      const expireFlag = args.includes('-e');
      const targetUser = args.find((a) => !a.startsWith('-')) ?? actingUser;
      const u = state.users[targetUser];
      if (!u) {
        return { output: `passwd: el usuario '${targetUser}' no existe`, exitCode: 1 };
      }
      if (statusFlag) {
        const st = u.locked ? 'L' : 'P';
        const dt = u.passwordExpired ? '1970-01-01' : u.lastPasswordChange;
        return { output: `${u.username} ${st} ${dt} 0 99999 7 -1` };
      }
      if (expireFlag) {
        if (actingUser !== 'root') {
          return {
            output: 'passwd: solo root puede caducar contraseñas (usa sudo).',
            exitCode: 1,
          };
        }
        u.passwordExpired = true;
        u.lastPasswordChange = '1970-01-01';
        syncSystemEtcFiles(state);
        return { output: 'passwd: la información de caducidad de la contraseña ha cambiado.' };
      }
      if (targetUser !== actingUser && actingUser !== 'root') {
        return {
          output: 'passwd: no puedes ver o modificar la contraseña de otro usuario sin sudo.',
          exitCode: 1,
        };
      }
      if (actingUser === 'root') {
        return {
          prompt: {
            kind: 'passwd_new',
            promptText: `Nueva contraseña para ${targetUser}:`,
            maskInput: true,
            payload: { targetUser },
          },
        };
      }
      return {
        prompt: {
          kind: 'passwd_current',
          promptText: `Contraseña actual para ${targetUser}:`,
          maskInput: true,
          payload: { targetUser },
        },
      };
    }

    case 'su': {
      const loginShell = args.includes('-') || args.includes('-l');
      const targetUser = args.filter((a) => a !== '-' && a !== '-l')[0] ?? 'root';
      const u = state.users[targetUser];
      if (!u) {
        return {
          output: `su: el usuario ${targetUser} no existe o la entrada de usuario no contiene toda la información requerida`,
          exitCode: 1,
        };
      }
      if (actingUser === 'root') {
        openSuSession(state, targetUser, loginShell, 'root', true);
        if (/^nivel[0-7]$/.test(targetUser)) {
          return {
            output: `Sesión iniciada como ${targetUser} (acceso con privilegios root/sudo: no puntúa en el Reto Local; usa su - ${targetUser} sin sudo).`,
          };
        }
        return { output: '' };
      }
      return {
        prompt: {
          kind: 'su_password',
          promptText: `Contraseña para ${targetUser}:`,
          maskInput: true,
          payload: { targetUser, loginShell: loginShell ? '1' : '0' },
        },
      };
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
        return { output: 'logout' };
      }
      return {
        output:
          'Sesión principal de V1-Terminal activa (usa el botón cerrar para minimizar la ventana).',
      };
    }

    case 'sudo': {
      if (args.length === 0) {
        return { output: 'uso: sudo [-l | -i | -u usuario] <comando>', exitCode: 1 };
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
        return {
          output: `${actingUser} no está en el archivo sudoers. Se informará de este incidente.\n[Aviso Fisios] Si perdiste sudo tras usar 'usermod -G' sin '-a', abre el panel "Instantáneas" para restaurar un punto guardado.`,
          exitCode: 1,
        };
      }

      if (actingUser !== 'root' && !state.sudoAuthenticated) {
        return {
          prompt: {
            kind: 'sudo_password',
            promptText: `[sudo] contraseña para ${actingUser}:`,
            maskInput: true,
            payload: { fullSudoCommand: rawCommandForLog },
          },
        };
      }

      if (args[0] === '-l') {
        appendJournal(
          state,
          'sudo',
          `${actingUser} : TTY=pts/0 ; PWD=${state.cwd} ; USER=root ; COMMAND=list`,
          1310
        );
        return {
          output: [
            `Coincidencia de entradas por defecto para ${actingUser} en ${state.hostname}:`,
            '    env_reset, mail_badpass, secure_path=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin',
            '',
            `El usuario ${actingUser} puede ejecutar los siguientes comandos en ${state.hostname}:`,
            '    (ALL : ALL) ALL',
          ].join('\n'),
        };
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
        return { output: '' };
      }

      let runAs = 'root';
      let subTokens = args;
      if (args[0] === '-u' && args[1]) {
        runAs = args[1];
        if (!state.users[runAs]) {
          return { output: `sudo: usuario desconocido: ${runAs}`, exitCode: 1 };
        }
        subTokens = args.slice(2);
      }

      if (subTokens.length === 0) {
        return { output: 'sudo: falta el comando a ejecutar', exitCode: 1 };
      }

      appendJournal(
        state,
        'sudo',
        `${actingUser} : TTY=pts/0 ; PWD=${state.cwd} ; USER=${runAs} ; COMMAND=${subTokens.join(' ')}`,
        1312
      );
      return {
        delegatedResult: executeSubStage(
          subTokens,
          stdin,
          runAs,
          subTokens.join(' '),
          true,
          isPiped
        ),
      };
    }

    default:
      return null;
  }
}

export function resolveUserInteractivePrompt(
  state: VirtualState,
  prompt: InteractivePrompt,
  answer: string,
  executeChained: (st: VirtualState, cmd: string) => CommandResult
): CommandResult {
  const continueIfChained = (res: CommandResult): CommandResult => {
    const tail = prompt.payload.remainingChain;
    if (!tail || res.exitCode !== 0 || res.prompt) return res;
    const nextRes = executeChained(res.state, tail);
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
      return executeChained(state, prompt.payload.fullSudoCommand);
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

      // Real Linux PAM flow for passwd -e: force interactive password change before opening session
      if (target.passwordExpired) {
        return {
          state,
          output: [
            'Se requiere cambiar su contraseña inmediatamente (el administrador ha forzado el cambio).',
            `Cambiando la contraseña de ${targetName}.`,
          ].join('\n'),
          exitCode: 0,
          prompt: {
            kind: 'su_expired_current',
            promptText: `Contraseña actual para ${targetName}:`,
            maskInput: true,
            payload: {
              targetUser: targetName,
              loginShell: loginShell ? '1' : '0',
              ...(prompt.payload.remainingChain
                ? { remainingChain: prompt.payload.remainingChain }
                : {}),
            },
          },
        };
      }

      const prevUser = state.currentUser;
      openSuSession(state, targetName, loginShell, prevUser, false);
      return continueIfChained({
        state,
        output: `Sesión iniciada como ${targetName}.`,
        exitCode: 0,
      });
    }

    case 'su_expired_current': {
      const targetName = prompt.payload.targetUser;
      const target = state.users[targetName];
      if (!target || answer !== target.password) {
        appendJournal(
          state,
          'su',
          `pam_unix(su-l:chauthtok): password change failed (wrong current password) for ${targetName}`,
          1215
        );
        return {
          state,
          output: 'passwd: Error de autenticación. No se pudo abrir sesión.',
          exitCode: 1,
        };
      }
      return {
        state,
        output: '',
        exitCode: 0,
        prompt: {
          kind: 'su_expired_new',
          promptText: `Nueva contraseña para ${targetName}:`,
          maskInput: true,
          payload: { ...prompt.payload },
        },
      };
    }

    case 'su_expired_new': {
      const targetName = prompt.payload.targetUser;
      const target = state.users[targetName];
      if (answer.trim().length < 3) {
        return {
          state,
          output: 'passwd: contraseña demasiado corta (mínimo 3 caracteres). Inicio de sesión cancelado.',
          exitCode: 1,
        };
      }
      if (target && answer === target.password) {
        return {
          state,
          output: 'passwd: la nueva contraseña no puede ser igual a la contraseña caducada.',
          exitCode: 1,
        };
      }
      return {
        state,
        output: '',
        exitCode: 0,
        prompt: {
          kind: 'su_expired_confirm',
          promptText: `Vuelva a escribir la nueva contraseña para ${targetName}:`,
          maskInput: true,
          payload: {
            ...prompt.payload,
            newPassword: answer,
          },
        },
      };
    }

    case 'su_expired_confirm': {
      const { targetUser, newPassword } = prompt.payload;
      const loginShell = prompt.payload.loginShell !== '0';
      if (answer !== newPassword) {
        return {
          state,
          output: 'passwd: las contraseñas no coinciden. Inicio de sesión cancelado.',
          exitCode: 1,
        };
      }
      const target = state.users[targetUser];
      if (!target) {
        return { state, output: `su: usuario '${targetUser}' inexistente`, exitCode: 1 };
      }
      target.password = newPassword;
      target.passwordExpired = false;
      target.lastPasswordChange = '2026-11-30';
      syncSystemEtcFiles(state);
      appendJournal(state, 'passwd', `password changed for ${targetUser} (forced expiration)`, 1241);

      const prevUser = state.currentUser;
      openSuSession(state, targetUser, loginShell, prevUser, false);
      return continueIfChained({
        state,
        output: `passwd: contraseña actualizada correctamente\nSesión iniciada como ${targetUser}.`,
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

    default:
      return { state, output: '', exitCode: 1 };
  }
}
