import { createInitialState } from '../data/seedData';
import { appendJournal, cloneState, inspectNode } from './virtualState';
import { isPortBlockedByUfw } from './commands/network';
import { VirtualState } from '../types/game';

export interface IncidentDrillStep {
  id: 'network_contain' | 'permissions_harden' | 'agenda_restore';
  label: string;
  hint: string;
  done: boolean;
}

export interface IncidentDrillState {
  active: boolean;
  durationSec: number;
  lossLimitEur: number;
  elapsedSec: number;
  lossEur: number;
  outcome: 'running' | 'won' | 'failed';
  steps: IncidentDrillStep[];
  backupCampaignState: VirtualState;
}

export const DRILL_DURATION_SEC = 180;
export const DRILL_LOSS_LIMIT_EUR = 1500;
export const DRILL_BASE_EUR_PER_SEC = 9;

/**
 * Prepares a self-contained crisis scenario without mutating the player's
 * ongoing campaign state (which is safely preserved in `backupCampaignState`).
 */
export function startIncidentDrill(campaignState: VirtualState): {
  drill: IncidentDrillState;
  crisisState: VirtualState;
} {
  const backupCampaignState = cloneState(campaignState);
  const crisis = createInitialState(campaignState.examMode);

  // Preserve student identity & unlocked cheatsheet so the player can use their learned commands
  crisis.studentName = campaignState.studentName;
  crisis.learnedCommands = [...(campaignState.learnedCommands ?? [])];
  crisis.incidentDrillBest = campaignState.incidentDrillBest;

  // Crisis conditions:
  // 1) Rogue SSH daemon active + open RJ45 intruder in Sala de espera + UFW inactive
  crisis.services.ssh.active = true;
  crisis.services.ssh.pid = 1666;
  crisis.flags.rj45Disabled = false;
  crisis.rj45IntruderActive = true;
  crisis.ufwActive = false;
  crisis.ufwRules = [];

  // 2) Facturas directory exposed world-writable (777) under ransomware risk
  const kaliHome = inspectNode(crisis, '/home/kali');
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
          content: 'id,fecha,importe_eur,estado\nF-2026-101,2026-11-28,60,emitida\nF-2026-102,2026-11-29,45,emitida\n',
          mtime: 'Nov 30 09:01',
        },
      },
      mtime: 'Nov 30 09:01',
    };
  }

  // 3) Clinic agenda service knocked offline
  crisis.services['fisios-agenda'].active = false;
  crisis.services['fisios-agenda'].pid = null;

  // Inject realistic live intrusion logs into journal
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

  const initialDrill: IncidentDrillState = {
    active: true,
    durationSec: DRILL_DURATION_SEC,
    lossLimitEur: DRILL_LOSS_LIMIT_EUR,
    elapsedSec: 0,
    lossEur: 0,
    outcome: 'running',
    steps: evaluateDrillSteps(crisis),
    backupCampaignState,
  };

  return { drill: initialDrill, crisisState: crisis };
}

export function evaluateDrillSteps(state: VirtualState): IncidentDrillStep[] {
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

  const steps = evaluateDrillSteps(currentState);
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
  const addedLoss = Math.round(DRILL_BASE_EUR_PER_SEC * bleedMultiplier * Math.max(0, deltaSec));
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
