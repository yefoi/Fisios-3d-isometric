import { BudgetQuizState, Mission, VirtualState } from '../types/game';
import { inspectNode, isUserInGroup } from './virtualState';

export const CAMPAIGN_MISSIONS: Mission[] = [
  // --- ACTO 1: Puesto seguro y permisos ---
  {
    id: 'a1-1-passwd',
    act: 1,
    order: 1,
    title: 'Cambiar contraseña de fábrica (kali) e instantánea',
    description:
      'Cambia la contraseña por defecto de kali con passwd, comprueba que su - kali rechaza "kali" y guarda la instantánea nivelacion-A05.',
    hint: 'En V1-Terminal ejecuta: passwd (actual: kali -> nueva: distinta). Luego prueba su - kali con "kali" y guarda la instantánea "nivelacion-A05".',
    recommendedRoom: 'almacen',
    check: (s) =>
      s.users.kali?.password !== 'kali' &&
      s.flags.suKaliRejectedOldPass &&
      s.flags.snapshotNivelacionSaved,
  },
  {
    id: 'a1-2-structure',
    act: 1,
    order: 2,
    title: 'Crear estructura ~/fisios y ficheros clínicos',
    description:
      'Crea ~/fisios/{pacientes,citas,facturas,papelera} y los archivos pacientes/paciente-001.txt, pacientes/paciente-002.txt y citas/2026-11-30.txt.',
    hint: 'mkdir -p ~/fisios/{pacientes,citas,facturas,papelera} && touch ~/fisios/pacientes/paciente-001.txt ~/fisios/pacientes/paciente-002.txt ~/fisios/citas/2026-11-30.txt',
    recommendedRoom: 'almacen',
    check: (s) => {
      const p1 = inspectNode(s, '/home/kali/fisios/pacientes/paciente-001.txt');
      const p2 = inspectNode(s, '/home/kali/fisios/pacientes/paciente-002.txt');
      const c1 = inspectNode(s, '/home/kali/fisios/citas/2026-11-30.txt');
      const fac = inspectNode(s, '/home/kali/fisios/facturas');
      const pap = inspectNode(s, '/home/kali/fisios/papelera');
      return Boolean(
        p1?.type === 'file' &&
          p2?.type === 'file' &&
          c1?.type === 'file' &&
          fac?.type === 'dir' &&
          pap?.type === 'dir'
      );
    },
  },
  {
    id: 'a1-3-perms',
    act: 1,
    order: 3,
    title: 'Corregir permisos POSIX (750 y 640)',
    description:
      'Deja ~/fisios/facturas y ~/fisios/pacientes en 750 y todos los ~/fisios/pacientes/*.txt en 640 (tras comprobar el riesgo de 777).',
    hint: 'chmod 777 ~/fisios/facturas (para reproducir el fallo), luego chmod 750 ~/fisios/facturas ~/fisios/pacientes && chmod 640 ~/fisios/pacientes/*.txt',
    recommendedRoom: 'almacen',
    check: (s) => {
      const fac = inspectNode(s, '/home/kali/fisios/facturas');
      const pac = inspectNode(s, '/home/kali/fisios/pacientes');
      const p1 = inspectNode(s, '/home/kali/fisios/pacientes/paciente-001.txt');
      const p2 = inspectNode(s, '/home/kali/fisios/pacientes/paciente-002.txt');
      return Boolean(
        fac &&
          (fac.mode & 0o777) === 0o750 &&
          pac &&
          (pac.mode & 0o777) === 0o750 &&
          p1 &&
          (p1.mode & 0o777) === 0o640 &&
          p2 &&
          (p2.mode & 0o777) === 0o640
      );
    },
  },
  {
    id: 'a1-4-users-group',
    act: 1,
    order: 4,
    title: 'Alta de lucia, pablo y grupo recepcion',
    description:
      'Crea el grupo recepcion, da de alta las cuentas lucia y pablo e inclúyelas en recepcion.',
    hint: 'sudo addgroup recepcion && sudo adduser lucia && sudo adduser pablo && sudo adduser lucia recepcion && sudo adduser pablo recepcion',
    recommendedRoom: 'recepcion',
    check: (s) => {
      const hasGroup = Boolean(s.groups.recepcion);
      const hasLucia = Boolean(s.users.lucia) && isUserInGroup(s, 'lucia', 'recepcion');
      const pabloHandled =
        (Boolean(s.users.pablo) && isUserInGroup(s, 'pablo', 'recepcion')) ||
        s.flags.pabloWasDeleted;
      return hasGroup && hasLucia && pabloHandled;
    },
  },
  {
    id: 'a1-5-srv-recepcion',
    act: 1,
    order: 5,
    title: 'Carpeta compartida /srv/recepcion (770)',
    description:
      'Crea /srv/recepcion con propietario root:recepcion y modo 770, crea agenda.txt como lucia y comprueba que kali no puede escribir.',
    hint: 'sudo mkdir -p /srv/recepcion && sudo chown root:recepcion /srv/recepcion && sudo chmod 770 /srv/recepcion && sudo -u lucia touch /srv/recepcion/agenda.txt && touch /srv/recepcion/prueba.txt',
    recommendedRoom: 'consultas',
    check: (s) => {
      const dir = inspectNode(s, '/srv/recepcion');
      const agenda = inspectNode(s, '/srv/recepcion/agenda.txt');
      return Boolean(
        dir?.type === 'dir' &&
          dir.owner === 'root' &&
          dir.group === 'recepcion' &&
          (dir.mode & 0o777) === 0o770 &&
          agenda?.type === 'file' &&
          agenda.owner === 'lucia' &&
          s.flags.kaliBlockedOnSrvRecepcion
      );
    },
  },
  {
    id: 'a1-6-offboard-pablo',
    act: 1,
    order: 6,
    title: 'Bloquear y dar de baja a pablo',
    description:
      'Bloquea la cuenta de pablo con usermod -L y elimínala con deluser (dejando /home/pablo con UID huérfano).',
    hint: 'sudo usermod -L pablo && sudo deluser pablo',
    recommendedRoom: 'almacen',
    check: (s) => s.flags.pabloWasLocked && s.flags.pabloWasDeleted && !s.users.pablo,
  },
  {
    id: 'a1-7-bonus-sara',
    act: 1,
    order: 7,
    optional: true,
    title: '(Bonus) Alta de sara desde personal.csv',
    description:
      'Crea el grupo fisioterapia y da de alta a sara con useradd y contraseña caducada (passwd -e sara).',
    hint: 'cat /usr/local/share/fisios-retos/a06/personal.csv -> sudo addgroup fisioterapia && sudo useradd -m -c "Sara Navarro Gil" -G fisioterapia -s /bin/bash sara && sudo passwd -e sara',
    recommendedRoom: 'almacen',
    check: (s) =>
      Boolean(s.groups.fisioterapia) &&
      Boolean(s.users.sara) &&
      isUserInGroup(s, 'sara', 'fisioterapia') &&
      s.users.sara.passwordExpired,
  },

  // --- ACTO 2: Incidentes y superficie expuesta ---
  {
    id: 'a2-1-agenda-service',
    act: 2,
    order: 1,
    title: 'Auditar el servicio fisios-agenda',
    description:
      'Detén y vuelve a arrancar fisios-agenda verificando que quede activo (running) y habilitado (enabled).',
    hint: 'systemctl status fisios-agenda -> sudo systemctl stop fisios-agenda -> sudo systemctl start fisios-agenda',
    recommendedRoom: 'almacen',
    check: (s) =>
      s.flags.fisiosAgendaStopped &&
      s.flags.fisiosAgendaRestarted &&
      s.services['fisios-agenda'].active &&
      s.services['fisios-agenda'].enabled,
  },
  {
    id: 'a2-2-journal-su',
    act: 2,
    order: 2,
    title: 'Rastrear accesos su en journalctl',
    description:
      'Provoca un fallo de su - lucia y luego un acceso válido; cuenta los fallos en journalctl -b usando grep y wc -l.',
    hint: 'su - lucia (clave errónea) -> su - lucia (clave correcta) -> exit -> journalctl -b | grep FAILED | wc -l',
    recommendedRoom: 'almacen',
    check: (s) =>
      s.flags.suLuciaFailed &&
      s.flags.suLuciaSucceeded &&
      s.flags.journalCheckedWithCount,
  },
  {
    id: 'a2-3-auth-log',
    act: 2,
    order: 3,
    title: 'Analizar auth.log en el Dossier',
    description:
      'Examina /usr/local/share/fisios-retos/a07/auth.log y responde en el Dossier cuántos intentos sufrió root, qué IP atacó y el despiste interno.',
    hint: 'grep "for root" /usr/local/share/fisios-retos/a07/auth.log | wc -l y luego completa la ficha en el botón Dossier.',
    recommendedRoom: 'almacen',
    check: (s) => s.authLogQuiz.solved,
  },
  {
    id: 'a2-4-network-4486',
    act: 2,
    order: 4,
    title: 'Red local y proceso del puerto 4486',
    description:
      'Comprueba red (ip a / ip r / ping -c 3), identifica el PID del puerto 4486 con sudo ss -tlnp y consúltalo con systemctl status <PID>.',
    hint: 'ip a && ping -c 3 192.168.10.1 && sudo ss -tlnp | grep 4486 && systemctl status <PID>',
    recommendedRoom: 'almacen',
    check: (s) =>
      s.flags.networkCheckedIp &&
      s.flags.networkCheckedPing &&
      s.flags.ssChecked4486 &&
      s.flags.systemctlCheckedPid4486,
  },
  {
    id: 'a2-5-ssh-nmap',
    act: 2,
    order: 5,
    title: 'Escaneo nmap de superficie y cierre de SSH',
    description:
      'Arranca ssh, ejecuta nmap 127.0.0.1, nmap -p- 127.0.0.1 y nmap -sV -p 22,4486 127.0.0.1, y vuelve a detener ssh.',
    hint: 'sudo systemctl start ssh -> nmap 127.0.0.1 -> nmap -p- 127.0.0.1 -> nmap -sV -p 22,4486 127.0.0.1 -> sudo systemctl stop ssh',
    recommendedRoom: 'almacen',
    check: (s) =>
      s.flags.sshStarted &&
      s.flags.nmapDefaultRun &&
      s.flags.nmapAllPortsRun &&
      s.flags.nmapServiceVersionRun &&
      s.flags.sshStoppedAfterScan &&
      !s.services.ssh.active,
  },

  // --- ACTO 3: Auditoría física + Despacho de Marta ---
  {
    id: 'a3-1-physical-audit',
    act: 3,
    order: 1,
    title: 'Inspección física de salas y toma RJ45 (0 €)',
    description:
      'Inspecciona las situaciones físicas 1–4 y las pistas visuales de Recepción y Consultas; deshabilita la toma RJ45 de la sala de espera.',
    hint: 'Recorre Almacén, Recepción, Sala de espera y Consultas haciendo clic en los objetos con alerta y desactiva la toma RJ45.',
    recommendedRoom: 'espera',
    check: (s) => {
      const f1 = s.findings.find((f) => f.id === 1)?.status !== 'pendiente';
      const f2 = s.findings.find((f) => f.id === 2)?.status !== 'pendiente';
      const f3 = s.findings.find((f) => f.id === 3)?.status !== 'pendiente';
      const f4 = s.flags.rj45Disabled;
      const auditedAtLeast8 = s.findings.filter((f) => f.status !== 'pendiente').length >= 8;
      return f1 && f2 && f3 && f4 && auditedAtLeast8;
    },
  },
  {
    id: 'a3-2-budget-marta',
    act: 3,
    order: 2,
    title: 'Resolver presupuesto de Marta (700 €)',
    description:
      'Completa el cálculo de pérdidas anuales esperadas (ALE), salvaguardas, asignación de 700 € y análisis de la toma de red en el Despacho.',
    hint: 'Entra al Despacho de Marta o pulsa el botón Presupuesto en la barra superior para completar las 4 pestañas financieras.',
    recommendedRoom: 'despacho',
    check: (s) => s.budgetQuiz.allSolved,
  },
];

export function getMissionSummary(state: VirtualState): {
  completedIds: Set<string>;
  currentAct: 1 | 2 | 3;
  activeMission: Mission | null;
  requiredDone: number;
  requiredTotal: number;
  allRequiredComplete: boolean;
} {
  const completedIds = new Set<string>();
  for (const m of CAMPAIGN_MISSIONS) {
    if (m.check(state)) completedIds.add(m.id);
  }

  const required = CAMPAIGN_MISSIONS.filter((m) => !m.optional);
  const requiredDone = required.filter((m) => completedIds.has(m.id)).length;
  const nextRequired = required.find((m) => !completedIds.has(m.id)) ?? null;

  let currentAct: 1 | 2 | 3 = 1;
  if (nextRequired) {
    currentAct = nextRequired.act;
  } else {
    currentAct = 3;
  }

  return {
    completedIds,
    currentAct,
    activeMission: nextRequired,
    requiredDone,
    requiredTotal: required.length,
    allRequiredComplete: requiredDone === required.length,
  };
}

/**
 * Synchronizes the 14 Dossier findings with real actions performed in rooms,
 * terminal, dossier quiz, and budget calculator.
 */
export function syncFindingsFromState(state: VirtualState): VirtualState {
  const missionState = getMissionSummary(state);

  const nextFindings = state.findings.map((f) => {
    let status = f.status;

    // Physical fixes
    if (f.id === 2 && state.flags.windowClosed) status = 'corregido';
    if (f.id === 4 && state.flags.rj45Disabled) status = 'corregido';
    if (f.id === 5 && state.flags.wifiSegmented) status = 'corregido';
    if (f.id === 6 && state.flags.postitRemoved) status = 'corregido';

    // Technical fixes from Act 1 & 2
    if (f.id === 9 && missionState.completedIds.has('a1-5-srv-recepcion')) {
      status = 'corregido';
    }
    if (
      f.id === 11 &&
      missionState.completedIds.has('a1-1-passwd') &&
      missionState.completedIds.has('a1-6-offboard-pablo')
    ) {
      status = 'corregido';
    }
    if (
      f.id === 12 &&
      missionState.completedIds.has('a1-3-perms') &&
      missionState.completedIds.has('a1-5-srv-recepcion')
    ) {
      status = 'corregido';
    }
    if (
      f.id === 13 &&
      missionState.completedIds.has('a2-3-auth-log') &&
      missionState.completedIds.has('a2-5-ssh-nmap')
    ) {
      status = 'corregido';
    }
    if (f.id === 3 && state.budgetQuiz.section2Solved && status === 'pendiente') {
      status = 'auditado';
    }
    if (f.id === 10 && state.budgetQuiz.section3Solved && status === 'pendiente') {
      status = 'auditado';
    }
    if (f.id === 14 && state.budgetQuiz.allSolved) {
      status = 'corregido';
    }

    return status === f.status ? f : { ...f, status };
  });

  return {
    ...state,
    findings: nextFindings,
  };
}

// --- Pure numeric & quiz evaluators for Act 2 auth.log & Act 3 Budget ---

function cleanNumber(raw: string): number {
  const normalized = raw.replace(/[€\s.]/g, '').replace(',', '.');
  return Number(normalized);
}

export function evaluateAuthLogQuiz(
  rootAttempts: string,
  attackerIp: string,
  internalUser: string,
  internalIp: string
): {
  validRootAttempts: boolean;
  validAttackerIp: boolean;
  validInternalUser: boolean;
  validInternalIp: boolean;
  solved: boolean;
} {
  const validRootAttempts = cleanNumber(rootAttempts) === 12;
  const validAttackerIp = attackerIp.trim() === '198.51.100.23';
  const validInternalUser = internalUser.trim().toLowerCase() === 'lucia';
  const validInternalIp = internalIp.trim() === '192.168.10.41';
  return {
    validRootAttempts,
    validAttackerIp,
    validInternalUser,
    validInternalIp,
    solved: validRootAttempts && validAttackerIp && validInternalUser && validInternalIp,
  };
}

export function evaluateBudgetQuiz(q: BudgetQuizState): {
  section1Solved: boolean;
  section2Solved: boolean;
  section3Solved: boolean;
  section4Solved: boolean;
  allSolved: boolean;
} {
  // Section 1: 60 sessions/day * 40 EUR = 2400/day; 12h/day => 200/h; 2.5h => 500
  const section1Solved =
    cleanNumber(q.costDay) === 2400 &&
    cleanNumber(q.costHour) === 200 &&
    cleanNumber(q.costHalfMorning) === 500;

  // Section 2: Risk A (5*2400 + 40*50 = 14000, /5 = 2800), Risk B (2*200 + 2*50 = 500, *3 = 1500)
  const section2Solved =
    cleanNumber(q.riskAIncident) === 14000 &&
    cleanNumber(q.riskAAnnual) === 2800 &&
    cleanNumber(q.riskBIncident) === 500 &&
    cleanNumber(q.riskBAnnual) === 1500;

  // Section 3: Backup (1*2400 + 8*50 = 2800, /5 = 560, savings = 2240, correctiva),
  // SAI (200/5 = 40, preventiva), Insurance (no backup: 2800*0.2 + 400 = 960; with backup: 560*0.2 + 400 = 512)
  const section3Solved =
    cleanNumber(q.backupIncident) === 2800 &&
    cleanNumber(q.backupAnnual) === 560 &&
    cleanNumber(q.backupSavings) === 2240 &&
    q.backupType === 'correctiva' &&
    cleanNumber(q.saiAnnualCost) === 40 &&
    q.saiType === 'preventiva' &&
    cleanNumber(q.insuranceWithoutBackup) === 960 &&
    cleanNumber(q.insuranceWithBackup) === 512;

  // Section 4: 700 EUR decision + waiting room RJ45 (2800/10 = 280/yr vs 1900/5 + 60*12 = 380 + 720 = 1100/yr -> disable free)
  const section4Solved =
    q.selectedBudgetPlan === 'backup_only' &&
    q.budgetJustification === 'data_health_and_ale' &&
    cleanNumber(q.rj45AnnualLoss) === 280 &&
    cleanNumber(q.rj45OptionACost) === 1100 &&
    q.rj45Decision === 'disable_port_free';

  return {
    section1Solved,
    section2Solved,
    section3Solved,
    section4Solved,
    allSolved: section1Solved && section2Solved && section3Solved && section4Solved,
  };
}
