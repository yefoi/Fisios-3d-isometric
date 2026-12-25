import { appendJournal } from '../virtualState';
import { VirtualState } from '../../types/game';
import {
  formatJournalEntry,
  journalEntryMatchesUnit,
  StageContext,
  StageOutcome,
} from './types';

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

export function handleSystemdCommand(ctx: StageContext): StageOutcome | null {
  const { cmd, args, state, actingUser, isPiped } = ctx;

  switch (cmd) {
    case 'systemctl': {
      const sub = args[0];
      const target = args[1]?.replace(/\.service$/, '');
      if (!sub || !target) {
        return {
          output: 'uso: systemctl <status|start|stop|enable|disable|is-enabled> <servicio|PID>',
          exitCode: 1,
        };
      }

      if (sub === 'status' && /^\d+$/.test(target)) {
        const pidNum = parseInt(target, 10);
        const svc = Object.values(state.services).find((s) => s.pid === pidNum);
        if (!svc) {
          return {
            output: `No se encontró ningún servicio systemd asociado al PID ${pidNum}.`,
            exitCode: 1,
          };
        }
        if (svc.name === 'fisios-agenda') {
          state.flags.systemctlCheckedPid4486 = true;
        }
        return { output: formatSystemctlStatus(svc, state.journal) };
      }

      const svc = state.services[target];
      if (!svc) {
        return { output: `Unit ${target}.service could not be found.`, exitCode: 4 };
      }

      if (sub === 'status') {
        return { output: formatSystemctlStatus(svc, state.journal) };
      }

      if (sub === 'is-enabled') {
        return { output: svc.enabled ? 'enabled' : 'disabled', exitCode: svc.enabled ? 0 : 1 };
      }

      if (actingUser !== 'root') {
        return {
          output: `Interactive authentication required. (Ejecuta con sudo: sudo systemctl ${sub} ${target})`,
          exitCode: 1,
        };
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
        return { output: '' };
      }
      if (sub === 'stop') {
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
        return { output: '' };
      }
      if (sub === 'enable') {
        svc.enabled = true;
        return {
          output: `Created symlink /etc/systemd/system/multi-user.target.wants/${svc.name}.service → ${svc.unitPath}.`,
        };
      }
      if (sub === 'disable') {
        svc.enabled = false;
        return {
          output: `Removed "/etc/systemd/system/multi-user.target.wants/${svc.name}.service".`,
        };
      }
      return { output: `systemctl: subcomando desconocido '${sub}'`, exitCode: 1 };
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

      return {
        output: entries.map(formatJournalEntry).join('\n'),
        followJournal: follow && !isPiped ? { unitFilter } : undefined,
      };
    }

    case 'ps': {
      const joined = args.join(' ');
      const showAll =
        joined.includes('a') ||
        joined.includes('u') ||
        joined.includes('x') ||
        joined.includes('-e') ||
        joined.includes('-f');

      const activeServices = Object.values(state.services).filter(
        (s) => s.active && s.pid !== null
      );

      if (!showAll) {
        return {
          output: [
            '    PID TTY          TIME CMD',
            '   1420 pts/0    00:00:00 bash',
            `   ${String(state.nextPid + 2).padStart(4, ' ')} pts/0    00:00:00 ps`,
          ].join('\n'),
        };
      }

      if (joined.includes('-ef') || (joined.includes('-e') && joined.includes('-f'))) {
        const rows = [
          'UID        PID  PPID  C STIME TTY          TIME CMD',
          'root         1     0  0 08:00 ?        00:00:02 /sbin/init',
          'root       518     1  0 08:00 ?        00:00:00 /lib/systemd/systemd-resolved',
          ...activeServices.map(
            (s) =>
              `${'root'.padEnd(8)} ${String(s.pid).padStart(5)}     1  0 08:00 ?        00:00:00 ${s.execStart}`
          ),
          `${actingUser.padEnd(8)}  1420     1  0 09:50 pts/0    00:00:00 -bash`,
          `${actingUser.padEnd(8)} ${String(state.nextPid + 2).padStart(5)}  1420  0 10:25 pts/0    00:00:00 ps ${joined}`,
        ];
        return { output: rows.join('\n') };
      }

      const rows = [
        'USER       PID %CPU %MEM    VSZ   RSS TTY      STAT START   TIME COMMAND',
        'root         1  0.0  0.3 166420 12480 ?        Ss   08:00   0:02 /sbin/init',
        'root       518  0.0  0.2  25340  8120 ?        Ss   08:00   0:00 /lib/systemd/systemd-resolved',
        ...activeServices.map(
          (s) =>
            `${'root'.padEnd(8)} ${String(s.pid).padStart(5)}  0.0  0.4  42180  9840 ?        Ss   08:00   0:00 ${s.execStart}`
        ),
        `${actingUser.padEnd(8)}  1420  0.0  0.1  10420  5120 pts/0    Ss   09:50   0:00 -bash`,
        `${actingUser.padEnd(8)} ${String(state.nextPid + 2).padStart(5)}  0.0  0.0   9240  3210 pts/0    R+   10:25   0:00 ps ${joined || 'aux'}`,
      ];
      return { output: rows.join('\n') };
    }

    case 'history': {
      if (args.includes('-c')) {
        state.commandHistory = [];
        return { output: '' };
      }
      const hist = state.commandHistory ?? [];
      const limitArg = args.find((a) => /^\d+$/.test(a));
      const limit = limitArg ? Math.max(0, parseInt(limitArg, 10)) : hist.length;
      const start = Math.max(0, hist.length - limit);
      const slice = hist.slice(start);
      return {
        output: slice
          .map((line, i) => `${String(start + i + 1).padStart(5, ' ')}  ${line}`)
          .join('\n'),
      };
    }

    case 'shutdown': {
      if (actingUser !== 'root') {
        return {
          output: 'shutdown: se requieren privilegios de superusuario (usa sudo shutdown now).',
          exitCode: 1,
        };
      }
      state.flags.shutdownRun = true;
      appendJournal(
        state,
        'systemd',
        'Powering off simulated lab host V1 for clean snapshot.',
        1
      );
      return {
        offerSnapshot: true,
        output: [
          'Broadcast message from root@kali (pts/0):',
          'El sistema V1 se ha detenido de forma ordenada para tomar una instantánea limpia.',
          'Puedes guardar tu instantánea (ej. nivelacion-A05) en el panel Instantáneas.',
        ].join('\n'),
      };
    }

    default:
      return null;
  }
}
