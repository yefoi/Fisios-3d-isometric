import { BANDIT_PASSWORDS } from '../../data/banditLevels';
import { appendJournal } from '../virtualState';
import { UfwRule, VirtualState } from '../../types/game';
import {
  CommandResult,
  InteractivePrompt,
  StageContext,
  StageOutcome,
} from './types';

const SERVICE_PORT_MAP: Record<string, { port: number; proto: 'tcp' | 'udp' | 'any'; label: string }> = {
  ssh: { port: 22, proto: 'tcp', label: '22/tcp (ssh)' },
  http: { port: 80, proto: 'tcp', label: '80/tcp (http)' },
  https: { port: 443, proto: 'tcp', label: '443/tcp (https)' },
  agenda: { port: 4486, proto: 'tcp', label: '4486/tcp (fisios-agenda)' },
};

function parseUfwRuleTarget(spec: string): { port: number; proto: 'tcp' | 'udp' | 'any'; label: string } | null {
  const lower = spec.toLowerCase();
  if (SERVICE_PORT_MAP[lower]) {
    return SERVICE_PORT_MAP[lower];
  }
  const match = lower.match(/^(\d{1,5})(?:\/(tcp|udp))?$/);
  if (!match) return null;
  const port = parseInt(match[1], 10);
  if (port < 1 || port > 65535) return null;
  const proto = (match[2] as 'tcp' | 'udp' | undefined) ?? 'any';
  const label = proto === 'any' ? `${port}` : `${port}/${proto}`;
  return { port, proto, label };
}

export function isPortBlockedByUfw(
  state: VirtualState,
  port: number,
  proto: 'tcp' | 'udp' = 'tcp'
): boolean {
  if (!state.ufwActive) return false;
  const rules = Array.isArray(state.ufwRules) ? state.ufwRules : [];
  for (const r of rules) {
    if (r.port === port && (r.proto === 'any' || r.proto === proto)) {
      return r.action === 'DENY';
    }
  }
  // Default UFW incoming policy when active: deny incoming
  return true;
}

export function handleNetworkCommand(ctx: StageContext): StageOutcome | null {
  const { cmd, args, state, actingUser } = ctx;

  switch (cmd) {
    case 'ip': {
      state.flags.networkCheckedIp = true;
      const brief = args.includes('-br');
      const sub = args.find((a) => !a.startsWith('-'));
      if (sub === 'r' || sub === 'route') {
        return {
          output: [
            'default via 192.168.10.1 dev eth0 proto dhcp src 192.168.10.100 metric 100',
            '192.168.10.0/24 dev eth0 proto kernel scope link src 192.168.10.100 metric 100',
          ].join('\n'),
        };
      }
      if (brief) {
        return {
          output: [
            'lo               UNKNOWN        127.0.0.1/8 ::1/128',
            'eth0             UP             192.168.10.100/24 fe80::a00:27ff:fe4e:66a1/64',
            'eth1             DOWN           ',
          ].join('\n'),
        };
      }
      return {
        output: [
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
        ].join('\n'),
      };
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
        return { output: 'ping: uso: ping -c <n> <destino>', exitCode: 1 };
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
        return {
          output: `PING ${host}: 100% packet loss (destino no alcanzable desde el laboratorio aislado Fisios)`,
          exitCode: 1,
        };
      }
      const lines = [`PING ${host} (${entry.ip}) 56(84) bytes of data.`];
      for (let seq = 1; seq <= count; seq++) {
        const ms = (entry.rtt + seq * 0.11).toFixed(2);
        lines.push(`64 bytes from ${entry.ip}: icmp_seq=${seq} ttl=64 time=${ms} ms`);
      }
      lines.push('');
      lines.push(`--- ${host} ping statistics ---`);
      lines.push(`${count} packets transmitted, ${count} received, 0% packet loss, time ${count * 1000}ms`);
      return { output: lines.join('\n') };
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
          const proc =
            showProc && isRoot ? `users:(("sshd",pid=${ssh.pid},fd=3))` : '';
          rows.push(`tcp    LISTEN  0       128      0.0.0.0:22             0.0.0.0:*          ${proc}`.trimEnd());
        }
        if (agenda?.active) {
          const proc =
            showProc && isRoot ? `users:(("python3",pid=${agenda.pid},fd=3))` : '';
          rows.push(`tcp    LISTEN  0       5        127.0.0.1:4486         0.0.0.0:*          ${proc}`.trimEnd());
        }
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
      return { output: rows.join('\n') };
    }

    case 'nmap': {
      const target = args.find((a) => !a.startsWith('-') && !/^[\d,]+$/.test(a));
      if (!target) {
        return { output: 'nmap: indica un objetivo autorizado (ej. nmap 127.0.0.1)', exitCode: 1 };
      }
      if (target !== '127.0.0.1' && target !== 'localhost' && target !== '192.168.10.100') {
        return {
          output: [
            `[BLOQUEO LEGAL FISIOS] Escaneo denegado sobre '${target}'.`,
            'Regla legal de auditoría: nunca escanees direcciones IP externas ni equipos sin autorización escrita.',
            'Usa el entorno local autorizado: 127.0.0.1',
          ].join('\n'),
          exitCode: 1,
        };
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
        const filtered = target === '192.168.10.100' && isPortBlockedByUfw(state, port, 'tcp');
        const st = filtered ? 'filtered' : 'open';
        if (serviceVersion) {
          openRows.push(`${`${port}/tcp`.padEnd(10)} ${st.padEnd(8)} ${service.padEnd(10)} ${filtered ? '' : version}`.trimEnd());
        } else {
          openRows.push(`${`${port}/tcp`.padEnd(10)} ${st.padEnd(8)} ${service}`);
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
        // Default top-1000 scan: sees 22 if ssh active, intentionally misses 4486 and 30012
        if (ssh?.active) addPort(22, 'ssh', ssh.versionBanner ?? 'OpenSSH');
        state.flags.nmapDefaultRun = true;
        if (serviceVersion) state.flags.nmapServiceVersionRun = true;
      }

      const totalScanned = specificPorts ? specificPorts.length : allPorts ? 65535 : 1000;
      const closedCount = totalScanned - openRows.length;
      const header = serviceVersion ? 'PORT       STATE    SERVICE    VERSION' : 'PORT       STATE    SERVICE';

      const lines = [
        'Starting Nmap 7.94SVN ( https://nmap.org ) at 2026-11-30 10:30 CET',
        `Nmap scan report for localhost (${target === 'localhost' ? '127.0.0.1' : target})`,
        'Host is up (0.00012s latency).',
      ];
      if (closedCount > 0) {
        lines.push(`Not shown: ${closedCount} closed tcp ports (conn-refused)`);
      }
      if (openRows.length > 0) {
        lines.push(header);
        lines.push(...openRows);
      } else {
        lines.push('All scanned ports on localhost are closed.');
        if (!allPorts && !specificPorts) {
          lines.push(
            `# Nota educativa: el escaneo por defecto solo revisa los 1000 puertos más comunes. Para comprobar los 65535 puertos TCP (ej. 4486 o 30012), ejecuta: nmap -p- ${target}`
          );
        }
      }
      lines.push('');
      lines.push('Nmap done: 1 IP address (1 host up) scanned in 0.42 seconds');
      return { output: lines.join('\n') };
    }

    case 'ufw': {
      if (actingUser !== 'root') {
        return {
          output: 'ERROR: You need to be root to run this script (usa: sudo ufw ...)',
          exitCode: 1,
        };
      }
      const sub = args[0]?.toLowerCase();
      if (!sub) {
        return {
          output:
            'Uso: sudo ufw status [verbose|numbered] | enable | disable | allow <puerto|servicio> | deny <puerto|servicio> | delete <n>',
          exitCode: 1,
        };
      }
      const rules: UfwRule[] = Array.isArray(state.ufwRules) ? state.ufwRules : [];
      state.ufwRules = rules;

      if (sub === 'status') {
        const mode = args[1]?.toLowerCase();
        if (!state.ufwActive) {
          return { output: 'Estado: inactivo' };
        }
        const lines = ['Estado: activo'];
        if (mode === 'verbose') {
          lines.push('Registro: on (low)');
          lines.push('Por defecto: deny (incoming), allow (outgoing), disabled (routed)');
        }
        if (rules.length > 0) {
          lines.push('');
          if (mode === 'numbered') {
            lines.push('     Hacia                      Acción      Desde');
            lines.push('     -----                      ------      -----');
            rules.forEach((r, idx) => {
              const targetCol = (r.label ?? `${r.port}/${r.proto}`).padEnd(26);
              lines.push(`[ ${idx + 1}] ${targetCol} ${r.action.padEnd(11)} Anywhere`);
            });
          } else {
            lines.push('Hacia                      Acción      Desde');
            lines.push('-----                      ------      -----');
            rules.forEach((r) => {
              const targetCol = (r.label ?? `${r.port}/${r.proto}`).padEnd(26);
              lines.push(`${targetCol} ${r.action.padEnd(11)} Anywhere`);
            });
          }
        }
        return { output: lines.join('\n') };
      }

      if (sub === 'enable') {
        state.ufwActive = true;
        appendJournal(state, 'ufw', 'Firewall is active and enabled on system startup (default: deny incoming)', 1401);
        return {
          output: 'El cortafuegos está activo y habilitado en el arranque del sistema.',
        };
      }

      if (sub === 'disable') {
        state.ufwActive = false;
        appendJournal(state, 'ufw', 'Firewall stopped and disabled on system startup', 1402);
        return {
          output: 'Cortafuegos detenido y deshabilitado en el arranque del sistema.',
        };
      }

      if (sub === 'allow' || sub === 'deny') {
        const spec = args[1];
        if (!spec) {
          return { output: `ufw: indica un puerto o servicio (ej. sudo ufw ${sub} 22/tcp)`, exitCode: 1 };
        }
        const parsed = parseUfwRuleTarget(spec);
        if (!parsed) {
          return { output: `ERROR: puerto o servicio no válido: '${spec}'`, exitCode: 1 };
        }
        const action: 'ALLOW' | 'DENY' = sub === 'allow' ? 'ALLOW' : 'DENY';
        const existingIdx = rules.findIndex(
          (r) => r.port === parsed.port && r.proto === parsed.proto
        );
        const newRule: UfwRule = {
          port: parsed.port,
          proto: parsed.proto,
          action,
          label: parsed.label,
        };
        if (existingIdx >= 0) {
          rules[existingIdx] = newRule;
        } else {
          rules.push(newRule);
        }
        appendJournal(state, 'ufw', `Rule updated: ${action} ${parsed.label} from Anywhere`, 1403);
        return {
          output: existingIdx >= 0 ? `Regla actualizada (${action} ${parsed.label})` : `Regla añadida (${action} ${parsed.label})`,
        };
      }

      if (sub === 'delete') {
        const arg = args[1];
        if (!arg) {
          return { output: 'ufw: indica el número de regla (consulta sudo ufw status numbered)', exitCode: 1 };
        }
        const num = parseInt(arg, 10);
        if (!Number.isNaN(num) && num >= 1 && num <= rules.length) {
          const [removed] = rules.splice(num - 1, 1);
          appendJournal(state, 'ufw', `Rule deleted: ${removed.action} ${removed.label ?? removed.port}`, 1404);
          return { output: `Regla eliminada: ${removed.action} ${removed.label ?? removed.port}` };
        }
        return { output: `ERROR: no existe la regla número '${arg}'`, exitCode: 1 };
      }

      if (sub === 'reset') {
        state.ufwActive = false;
        state.ufwRules = [];
        appendJournal(state, 'ufw', 'Firewall reset to defaults (inactive, 0 rules)', 1405);
        return { output: 'Reglas de UFW restablecidas y cortafuegos desactivado.' };
      }

      return {
        output: `ERROR: subcomando ufw no reconocido: '${sub}'`,
        exitCode: 1,
      };
    }

    case 'ssh': {
      let port = 22;
      let targetArg = '';
      for (let i = 0; i < args.length; i++) {
        if (args[i] === '-p' && args[i + 1]) {
          port = parseInt(args[++i], 10) || 22;
        } else if (!args[i].startsWith('-')) {
          targetArg = args[i];
        }
      }
      if (!targetArg) {
        return { output: 'uso: ssh [-p puerto] [usuario@]127.0.0.1', exitCode: 255 };
      }

      let targetUser = actingUser;
      let host = targetArg;
      if (targetArg.includes('@')) {
        const [u, h] = targetArg.split('@');
        targetUser = u || actingUser;
        host = h || '';
      }

      if (host !== '127.0.0.1' && host !== 'localhost' && host !== '192.168.10.100') {
        return {
          output: `ssh: conexión bloqueada hacia host externo '${host}' en el laboratorio aislado Fisios (usa 127.0.0.1 o 192.168.10.100).`,
          exitCode: 255,
        };
      }

      if (port !== 22 || !state.services.ssh?.active) {
        return {
          output: `ssh: connect to host ${host} port ${port}: Connection refused`,
          exitCode: 255,
        };
      }

      if (isPortBlockedByUfw(state, 22, 'tcp')) {
        appendJournal(
          state,
          'kernel',
          `[UFW BLOCK] IN=eth0 SRC=${host} DST=192.168.10.100 PROTO=TCP DPT=22`,
          0
        );
        return {
          output: `ssh: connect to host ${host} port ${port}: Connection timed out (bloqueado por cortafuegos UFW)`,
          exitCode: 255,
        };
      }

      return {
        prompt: {
          kind: 'ssh_password',
          promptText: `${targetUser}@${host}'s password:`,
          maskInput: true,
          payload: { targetUser, host, port: String(port) },
        },
      };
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
        return { output: 'nc: uso: nc <host> <puerto>  (ej. nc 127.0.0.1 30012)', exitCode: 1 };
      }
      if (host !== '127.0.0.1' && host !== 'localhost' && host !== '192.168.10.100') {
        return {
          output: `nc: conexión bloqueada hacia host externo '${host}' en el laboratorio aislado Fisios.`,
          exitCode: 1,
        };
      }
      if (port === 30012) {
        const retoSvc = state.services['fisios-reto-puerto'];
        if (retoSvc && !retoSvc.active) {
          return {
            output: `nc: connect to ${host} port 30012 (tcp) failed: Connection refused`,
            exitCode: 1,
          };
        }
        return {
          output: [
            'FISIOS-RETO-AGENT v1.0 (127.0.0.1:30012)',
            'Conexión local verificada.',
            `CLAVE_NIVEL6=${BANDIT_PASSWORDS[6]}`,
          ].join('\n'),
        };
      }
      if (port === 4486) {
        if (state.services['fisios-agenda']?.active) {
          return {
            output:
              'HTTP/1.0 200 OK\nServer: SimpleHTTP/0.6 Python/3.11.6\n\nAgenda Fisios (servicio local de pruebas)',
          };
        }
        return {
          output: `nc: connect to ${host} port 4486 (tcp) failed: Connection refused`,
          exitCode: 1,
        };
      }
      if (port === 22) {
        if (state.services.ssh?.active && !isPortBlockedByUfw(state, 22, 'tcp')) {
          return { output: 'SSH-2.0-OpenSSH_9.6p1 Debian-3' };
        }
        return {
          output: `nc: connect to ${host} port 22 (tcp) failed: Connection refused`,
          exitCode: 1,
        };
      }
      return {
        output: `nc: connect to ${host} port ${port} (tcp) failed: Connection refused`,
        exitCode: 1,
      };
    }

    case 'curl': {
      const urlArg = args.find((a) => !a.startsWith('-'));
      if (!urlArg) {
        return { output: 'curl: uso: curl http://127.0.0.1:<puerto>', exitCode: 1 };
      }
      const normalized = /^https?:\/\//i.test(urlArg) ? urlArg : `http://${urlArg}`;
      const match = normalized.match(/^https?:\/\/([^/:]+)(?::(\d+))?/i);
      if (!match) {
        return { output: `curl: (3) URL mal formada: '${urlArg}'`, exitCode: 3 };
      }
      const host = match[1].toLowerCase();
      const port = match[2] ? parseInt(match[2], 10) : 80;
      if (host !== '127.0.0.1' && host !== 'localhost' && host !== '192.168.10.100') {
        return {
          output: `curl: (7) Conexión bloqueada hacia '${host}' en el laboratorio aislado Fisios.`,
          exitCode: 7,
        };
      }
      if (port === 30012) {
        const retoSvc = state.services['fisios-reto-puerto'];
        if (retoSvc && !retoSvc.active) {
          return {
            output: `curl: (7) Failed to connect to ${host} port 30012: Connection refused`,
            exitCode: 7,
          };
        }
        return {
          output: [
            'FISIOS-RETO-AGENT v1.0 (127.0.0.1:30012)',
            `CLAVE_NIVEL6=${BANDIT_PASSWORDS[6]}`,
          ].join('\n'),
        };
      }
      if (port === 4486) {
        if (state.services['fisios-agenda']?.active) {
          return {
            output: [
              '<html><head><title>Directory listing for /srv/fisios-agenda</title></head>',
              '<body><h1>Agenda Provisional Fisios (Python SimpleHTTPServer)</h1>',
              '<p>Aviso: servicio sin cifrado TLS ni autenticación.</p></body></html>',
            ].join('\n'),
          };
        }
        return {
          output: `curl: (7) Failed to connect to ${host} port 4486: Connection refused`,
          exitCode: 7,
        };
      }
      return {
        output: `curl: (7) Failed to connect to ${host} port ${port}: Connection refused`,
        exitCode: 7,
      };
    }

    default:
      return null;
  }
}

export function resolveNetworkInteractivePrompt(
  state: VirtualState,
  prompt: InteractivePrompt,
  answer: string
): CommandResult {
  if (prompt.kind !== 'ssh_password') {
    return { state, output: '', exitCode: 0 };
  }
  const { targetUser, host, port } = prompt.payload;
  const sshPid = state.services.ssh?.pid ?? 1380;
  const user = state.users[targetUser];
  const srcPort = 49210 + (state.journal.length % 900);

  if (!user || user.locked || answer !== user.password) {
    appendJournal(
      state,
      'sshd',
      `Failed password for ${user ? '' : 'invalid user '}${targetUser} from ${host} port ${srcPort} ssh2`,
      sshPid
    );
    return {
      state,
      output: `Permission denied, please try again (${targetUser}@${host}).`,
      exitCode: 255,
    };
  }

  if (user.passwordExpired) {
    appendJournal(
      state,
      'sshd',
      `pam_unix(sshd:account): expired password for user ${targetUser}`,
      sshPid
    );
    return {
      state,
      output: `ssh: la contraseña de '${targetUser}' ha caducado. Cámbiala primero con 'su - ${targetUser}' o 'passwd'.`,
      exitCode: 255,
    };
  }

  appendJournal(
    state,
    'sshd',
    `Accepted password for ${targetUser} from ${host} port ${srcPort} ssh2`,
    sshPid
  );
  appendJournal(
    state,
    'sshd',
    `pam_unix(sshd:session): session opened for user ${targetUser}(uid=${user.uid})`,
    sshPid
  );

  state.userStack.push({
    user: state.currentUser,
    cwd: state.cwd,
    sudoAuthenticated: state.sudoAuthenticated,
  });
  state.currentUser = targetUser;
  state.cwd = user.home;
  state.sudoAuthenticated = false;

  return {
    state,
    output: [
      `Welcome to Kali GNU/Linux Rolling (SSH ${host}:${port})`,
      `Sesión SSH abierta como ${targetUser}@${state.hostname}. Escribe 'exit' para cerrar la conexión.`,
    ].join('\n'),
    exitCode: 0,
  };
}
