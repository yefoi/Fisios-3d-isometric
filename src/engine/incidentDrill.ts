import { createInitialState } from '../data/seedData';
import {
  appendJournal,
  cloneState,
  inspectNode,
  syncSystemEtcFiles,
} from './virtualState';
import { isPortBlockedByUfw } from './commands/network';
import {
  IncidentDrillScenarioId,
  RoomId,
  VirtualState,
} from '../types/game';

export interface IncidentDrillStep {
  id: string;
  label: string;
  hint: string;
  done: boolean;
}

export interface IncidentDrillScenarioMeta {
  id: IncidentDrillScenarioId;
  title: string;
  shortTitle: string;
  room: RoomId;
  roomLabel: string;
  difficulty: 'Estándar' | 'Alto' | 'Crítico';
  durationSec: number;
  lossLimitEur: number;
  baseEurPerSec: number;
  briefing: string;
  skills: string[];
}

export interface IncidentDrillState {
  active: boolean;
  scenarioId: IncidentDrillScenarioId;
  title: string;
  room: RoomId;
  roomLabel: string;
  durationSec: number;
  lossLimitEur: number;
  baseEurPerSec: number;
  elapsedSec: number;
  lossEur: number;
  outcome: 'running' | 'won' | 'failed';
  steps: IncidentDrillStep[];
  backupCampaignState: VirtualState;
}

export const DRILL_DURATION_SEC = 180;
export const DRILL_LOSS_LIMIT_EUR = 1500;
export const DRILL_BASE_EUR_PER_SEC = 9;

export const INCIDENT_DRILL_SCENARIOS: IncidentDrillScenarioMeta[] = [
  {
    id: 'rj45_intrusion',
    title: 'Intrusión desde Sala de espera',
    shortTitle: 'Intrusión RJ45',
    room: 'espera',
    roomLabel: 'Sala espera',
    difficulty: 'Estándar',
    durationSec: DRILL_DURATION_SEC,
    lossLimitEur: DRILL_LOSS_LIMIT_EUR,
    baseEurPerSec: DRILL_BASE_EUR_PER_SEC,
    briefing:
      'Un equipo no autorizado se ha conectado a la toma RJ45 de Sala de espera, entró por SSH, dejó ~/fisios/facturas en modo 777 y tumbó fisios-agenda.',
    skills: ['RJ45 / systemctl / UFW', 'chmod', 'Servicios'],
  },
  {
    id: 'ransomware_recepcion',
    title: 'Ransomware activo en Recepción',
    shortTitle: 'Ransomware',
    room: 'recepcion',
    roomLabel: 'Recepción',
    difficulty: 'Crítico',
    durationSec: 180,
    lossLimitEur: 2200,
    baseEurPerSec: 13,
    briefing:
      'La cuenta sin dar de baja de pablo está cifrando ficheros en /srv/recepcion (permisos 777). Bloquea la cuenta, cierra el recurso compartido y restaura la copia limpia.',
    skills: ['usermod -L', 'chmod', 'tar -xzf'],
  },
  {
    id: 'data_exfil',
    title: 'Fuga de historias clínicas en Consultas',
    shortTitle: 'Fuga de datos',
    room: 'consultas',
    roomLabel: 'Consultas',
    difficulty: 'Alto',
    durationSec: 180,
    lossLimitEur: 1800,
    baseEurPerSec: 11,
    briefing:
      'Se ha detectado una exportación sin cifrar (~/fuga/historias_clinicas.csv) expuesta a lectura global y lista para salir por red/USB sin cortafuegos UFW.',
    skills: ['ufw deny', 'chmod 600', 'gpg / openssl'],
  },
];

export function getDrillScenarioMeta(
  scenarioId: IncidentDrillScenarioId
): IncidentDrillScenarioMeta {
  return (
    INCIDENT_DRILL_SCENARIOS.find((s) => s.id === scenarioId) ??
    INCIDENT_DRILL_SCENARIOS[0]
  );
}

function buildCleanBackupTarContent(): string {
  const payload = {
    format: 'fisios-tar-v1',
    gzip: true,
    createdAt: '2026-11-30T07:30:00Z',
    entries: [
      {
        path: 'citas_restauradas.csv',
        type: 'file',
        mode: 0o640,
        content:
          'hora,paciente,fisio,estado\n09:00,Maria Garcia,Ana,confirmada\n10:30,Javier Lopez,Carlos,confirmada\n12:00,Elena Ruiz,Ana,confirmada\n',
      },
    ],
  };
  return 'FISIOS-TAR-V1\n' + JSON.stringify(payload);
}

/**
 * Prepares a self-contained crisis scenario without mutating the player's
 * ongoing campaign state (which is safely preserved in `backupCampaignState`).
 */
export function startIncidentDrill(
  campaignState: VirtualState,
  scenarioId: IncidentDrillScenarioId = 'rj45_intrusion'
): {
  drill: IncidentDrillState;
  crisisState: VirtualState;
} {
  const meta = getDrillScenarioMeta(scenarioId);
  const backupCampaignState = cloneState(campaignState);
  const crisis = createInitialState(campaignState.examMode);

  // Preserve student identity, drill records & unlocked cheatsheet
  crisis.studentName = campaignState.studentName;
  crisis.learnedCommands = [...(campaignState.learnedCommands ?? [])];
  crisis.incidentDrillBest = campaignState.incidentDrillBest;
  crisis.incidentDrillRecords = { ...(campaignState.incidentDrillRecords ?? {}) };
  crisis.ufwActive = false;
  crisis.ufwRules = [];
  crisis.backupEncrypted = false;

  const kaliHome = inspectNode(crisis, '/home/kali');

  if (scenarioId === 'rj45_intrusion') {
    crisis.services.ssh.active = true;
    crisis.services.ssh.pid = 1666;
    crisis.flags.rj45Disabled = false;
    crisis.rj45IntruderActive = true;

    if (kaliHome?.type === 'dir') {
      kaliHome.children = kaliHome.children ?? {};
      if (!kaliHome.children.fisios) {
        kaliHome.children.fisios = {
          name: 'fisios',
          type: 'dir',
          owner: 'kali',
          group: 'kali',
          mode: 0o755,
          children: {},
          mtime: 'Nov 30 09:00',
        };
      }
      const fisiosDir = kaliHome.children.fisios;
      fisiosDir.children = fisiosDir.children ?? {};
      fisiosDir.children.facturas = {
        name: 'facturas',
        type: 'dir',
        owner: 'kali',
        group: 'kali',
        mode: 0o777,
        children: {
          'facturas_noviembre.csv': {
            name: 'facturas_noviembre.csv',
            type: 'file',
            owner: 'kali',
            group: 'kali',
            mode: 0o666,
            content:
              'id,fecha,importe_eur,estado\nF-2026-101,2026-11-28,60,emitida\nF-2026-102,2026-11-29,45,emitida\n',
            mtime: 'Nov 30 09:01',
          },
        },
        mtime: 'Nov 30 09:01',
      };
    }

    crisis.services['fisios-agenda'].active = false;
    crisis.services['fisios-agenda'].pid = null;

    appendJournal(
      crisis,
      'sshd',
      'ALERTA SIMULACRO: Accepted password for root from 192.168.10.214 port 55412 ssh2 (toma RJ45 Sala de espera)',
      1666
    );
    appendJournal(
      crisis,
      'fisios-agenda',
      'Main process exited, code=killed, status=9/KILL (agenda clínica caída)',
      842
    );
    appendJournal(
      crisis,
      'kernel',
      'AUDIT: Escritura masiva sospechosa detectada sobre /home/kali/fisios/facturas (modo 0777)',
      0
    );
  } else if (scenarioId === 'ransomware_recepcion') {
    // Ensure compromised user 'pablo' exists and is UNLOCKED
    if (!crisis.groups.recepcion) {
      crisis.groups.recepcion = { name: 'recepcion', gid: 1050, members: ['pablo'] };
    }
    if (!crisis.users.pablo) {
      crisis.users.pablo = {
        username: 'pablo',
        uid: 1051,
        gid: 1050,
        fullName: 'Pablo Martín (Baja sin bloquear)',
        home: '/home/pablo',
        shell: '/bin/bash',
        password: 'pablo2026',
        locked: false,
        passwordExpired: false,
        lastPasswordChange: '2026-10-12',
      };
    } else {
      crisis.users.pablo.locked = false;
    }
    syncSystemEtcFiles(crisis);

    // Ensure /srv/recepcion exists in dangerous 0777 mode with ransom note
    const rootChildren = crisis.fs.children ?? {};
    if (!rootChildren.srv) {
      rootChildren.srv = {
        name: 'srv',
        type: 'dir',
        owner: 'root',
        group: 'root',
        mode: 0o755,
        children: {},
        mtime: 'Nov 30 08:00',
      };
    }
    rootChildren.srv.children = rootChildren.srv.children ?? {};
    rootChildren.srv.children.recepcion = {
      name: 'recepcion',
      type: 'dir',
      owner: 'root',
      group: 'recepcion',
      mode: 0o777,
      children: {
        'NOTA_RESCATE.txt': {
          name: 'NOTA_RESCATE.txt',
          type: 'file',
          owner: 'pablo',
          group: 'recepcion',
          mode: 0o644,
          content:
            '=== AVISO RANSOMWARE SIMULACRO ===\nTodos los archivos de /srv/recepcion han sido cifrados desde la cuenta pablo.\n',
          mtime: 'Nov 30 10:42',
        },
        'agenda_hoy.csv.locked': {
          name: 'agenda_hoy.csv.locked',
          type: 'file',
          owner: 'pablo',
          group: 'recepcion',
          mode: 0o644,
          content: 'LOCKED_PAYLOAD_SIMULATION',
          mtime: 'Nov 30 10:42',
        },
      },
      mtime: 'Nov 30 10:42',
    };

    // Place clean recovery archive at /var/backups/recepcion-limpio.tar.gz
    const varDir = inspectNode(crisis, '/var');
    if (varDir?.type === 'dir') {
      varDir.children = varDir.children ?? {};
      if (!varDir.children.backups) {
        varDir.children.backups = {
          name: 'backups',
          type: 'dir',
          owner: 'root',
          group: 'root',
          mode: 0o755,
          children: {},
          mtime: 'Nov 30 07:30',
        };
      }
      varDir.children.backups.children = varDir.children.backups.children ?? {};
      varDir.children.backups.children['recepcion-limpio.tar.gz'] = {
        name: 'recepcion-limpio.tar.gz',
        type: 'file',
        owner: 'root',
        group: 'root',
        mode: 0o644,
        content: buildCleanBackupTarContent(),
        mtime: 'Nov 30 07:30',
      };
    }

    appendJournal(
      crisis,
      'sshd',
      'ALERTA RANSOMWARE: Sesión activa de usuario en baja "pablo" cifrando /srv/recepcion',
      1701
    );
    appendJournal(
      crisis,
      'auditd',
      'CRÍTICO: /srv/recepcion tiene permisos 0777 — propagación lateral en curso',
      1702
    );
    appendJournal(
      crisis,
      'backupd',
      'Respaldo limpio disponible en /var/backups/recepcion-limpio.tar.gz',
      1703
    );
  } else if (scenarioId === 'data_exfil') {
    crisis.services.ssh.active = true;
    crisis.services.ssh.pid = 1802;
    crisis.services['fisios-agenda'].active = true;
    crisis.services['fisios-agenda'].pid = 842;

    if (kaliHome?.type === 'dir') {
      kaliHome.children = kaliHome.children ?? {};
      kaliHome.children.fuga = {
        name: 'fuga',
        type: 'dir',
        owner: 'kali',
        group: 'kali',
        mode: 0o755,
        children: {
          'historias_clinicas.csv': {
            name: 'historias_clinicas.csv',
            type: 'file',
            owner: 'kali',
            group: 'kali',
            mode: 0o644,
            content:
              'id_paciente,diagnostico,tratamiento\nP-101,Tendinitis supraespinoso,Terapia manual + punción\nP-102,Lumbalgia aguda,Ejercicios control motor\n',
            mtime: 'Nov 30 11:05',
          },
        },
        mtime: 'Nov 30 11:05',
      };
    }

    appendJournal(
      crisis,
      'kernel',
      'ALERTA FUGA RGPD: Exportación en texto claro detectada en /home/kali/fuga/historias_clinicas.csv (modo 0644)',
      1801
    );
    appendJournal(
      crisis,
      'ufw',
      'AVISO: Cortafuegos inactivo — puertos 22/tcp y 4486/tcp expuestos a exfiltración',
      1802
    );
  }

  const initialDrill: IncidentDrillState = {
    active: true,
    scenarioId: meta.id,
    title: meta.title,
    room: meta.room,
    roomLabel: meta.roomLabel,
    durationSec: meta.durationSec,
    lossLimitEur: meta.lossLimitEur,
    baseEurPerSec: meta.baseEurPerSec,
    elapsedSec: 0,
    lossEur: 0,
    outcome: 'running',
    steps: evaluateDrillSteps(crisis, meta.id),
    backupCampaignState,
  };

  return { drill: initialDrill, crisisState: crisis };
}

export function evaluateDrillSteps(
  state: VirtualState,
  scenarioId: IncidentDrillScenarioId = 'rj45_intrusion'
): IncidentDrillStep[] {
  if (scenarioId === 'ransomware_recepcion') {
    const pabloAccount = state.users.pablo;
    const accountContained = !pabloAccount || Boolean(pabloAccount.locked);

    const srvRec = inspectNode(state, '/srv/recepcion');
    const shareHardened = Boolean(srvRec && (srvRec.mode & 0o007) === 0);

    const restoredCsv = inspectNode(state, '/srv/recepcion/citas_restauradas.csv');
    const backupRestored = Boolean(restoredCsv && restoredCsv.type === 'file');

    return [
      {
        id: 'lock_compromised',
        label: 'Bloquear o eliminar la cuenta comprometida "pablo"',
        hint: 'En V1-Terminal: sudo usermod -L pablo',
        done: accountContained,
      },
      {
        id: 'harden_share',
        label: 'Cerrar permisos 777 en /srv/recepcion (quitar acceso a otros)',
        hint: 'En V1-Terminal: sudo chmod 770 /srv/recepcion',
        done: shareHardened,
      },
      {
        id: 'restore_backup',
        label: 'Restaurar /var/backups/recepcion-limpio.tar.gz en /srv/recepcion',
        hint: 'En V1-Terminal: sudo tar -xzf /var/backups/recepcion-limpio.tar.gz -C /srv/recepcion',
        done: backupRestored,
      },
    ];
  }

  if (scenarioId === 'data_exfil') {
    const ufwBlocking =
      Boolean(state.ufwActive) &&
      (isPortBlockedByUfw(state, 22, 'tcp') || isPortBlockedByUfw(state, 4486, 'tcp'));

    const csv = inspectNode(state, '/home/kali/fuga/historias_clinicas.csv');
    const csvRestricted = Boolean(csv && (csv.mode & 0o007) === 0);

    const encrypted = Boolean(state.backupEncrypted);

    return [
      {
        id: 'block_exfil_ufw',
        label: 'Activar UFW y bloquear puerto de salida (22/tcp o 4486/tcp)',
        hint: 'En V1-Terminal: sudo ufw enable && sudo ufw deny 22/tcp',
        done: ufwBlocking,
      },
      {
        id: 'lock_csv_perms',
        label: 'Restringir permisos de ~/fuga/historias_clinicas.csv (sin lectura a otros)',
        hint: 'En V1-Terminal: chmod 600 ~/fuga/historias_clinicas.csv',
        done: csvRestricted,
      },
      {
        id: 'encrypt_export',
        label: 'Cifrar el fichero clínico antes de trasladarlo (gpg -c u openssl enc)',
        hint: 'En V1-Terminal: gpg -c --passphrase ClaveFisios ~/fuga/historias_clinicas.csv',
        done: encrypted,
      },
    ];
  }

  // Default: rj45_intrusion
  const sshContained =
    !state.services.ssh?.active || isPortBlockedByUfw(state, 22, 'tcp');
  const networkContained = Boolean(state.flags.rj45Disabled) || sshContained;

  const facturas = inspectNode(state, '/home/kali/fisios/facturas');
  const facturasHardened = Boolean(facturas && (facturas.mode & 0o007) === 0);

  const agendaRestored = Boolean(state.services['fisios-agenda']?.active);

  return [
    {
      id: 'network_contain',
      label: 'Cortar vector de intrusión (desactivar RJ45, parar ssh o activar UFW deny 22)',
      hint: 'Sala de espera → Toma RJ45, o en V1: sudo systemctl stop ssh / sudo ufw enable',
      done: networkContained,
    },
    {
      id: 'permissions_harden',
      label: 'Cerrar permisos abiertos en ~/fisios/facturas (quitar acceso a otros)',
      hint: 'En V1-Terminal: chmod 750 ~/fisios/facturas (o 700)',
      done: facturasHardened,
    },
    {
      id: 'agenda_restore',
      label: 'Restablecer el servicio fisios-agenda para retomar las citas',
      hint: 'En V1-Terminal: sudo systemctl start fisios-agenda',
      done: agendaRestored,
    },
  ];
}

/**
 * Pure tick/evaluation step for the timed incident drill.
 * Each contained step reduces the €/sec damage bleed rate by ~30%.
 */
export function advanceIncidentDrill(
  drill: IncidentDrillState,
  currentState: VirtualState,
  deltaSec: number
): IncidentDrillState {
  if (!drill.active || drill.outcome !== 'running') {
    return drill;
  }

  const steps = evaluateDrillSteps(currentState, drill.scenarioId);
  const doneCount = steps.filter((s) => s.done).length;

  if (doneCount === steps.length) {
    return {
      ...drill,
      steps,
      outcome: 'won',
    };
  }

  const nextElapsed = Math.min(drill.durationSec, drill.elapsedSec + Math.max(0, deltaSec));
  const bleedMultiplier = Math.max(0.25, 1 - doneCount * 0.3);
  const addedLoss = Math.round(drill.baseEurPerSec * bleedMultiplier * Math.max(0, deltaSec));
  const nextLoss = Math.min(drill.lossLimitEur, drill.lossEur + addedLoss);

  const failed = nextElapsed >= drill.durationSec || nextLoss >= drill.lossLimitEur;

  return {
    ...drill,
    steps,
    elapsedSec: nextElapsed,
    lossEur: nextLoss,
    outcome: failed ? 'failed' : 'running',
  };
}
