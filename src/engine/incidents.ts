import {
  LiveIncident,
  LiveIncidentKind,
  RoomId,
  VirtualState,
} from '../types/game';
import { appendJournal, cloneState } from './virtualState';

export interface IncidentEvaluation {
  availableKinds: LiveIncidentKind[];
  recommendedKind: LiveIncidentKind | null;
}

/**
 * Determines which real clinic incidents can currently happen given unresolved
 * physical or operational vulnerabilities in the clinic.
 */
export function evaluateAvailableIncidents(
  state: VirtualState,
  preferredRoom?: RoomId
): IncidentEvaluation {
  const available: LiveIncidentKind[] = [];

  if (!state.flags.rj45Disabled && !state.rj45IntruderActive) {
    available.push('rj45_intrusion');
  }

  const saiMitigated =
    Boolean(state.flags.saiInstalled) ||
    state.findings.find((f) => f.id === 3)?.status === 'corregido';
  if (!saiMitigated && !state.blackoutActive) {
    available.push('blackout');
  }

  if (!state.flags.postitRemoved && !state.users.lucia) {
    const alreadyLoggedPostit = state.incidentHistory.some(
      (i) => i.kind === 'postit_breach' && !i.resolved
    );
    if (!alreadyLoggedPostit) {
      available.push('postit_breach');
    }
  }

  if (available.length === 0) {
    return { availableKinds: [], recommendedKind: null };
  }

  // Prefer an incident relevant to the room the player is currently viewing
  if (preferredRoom === 'espera' && available.includes('rj45_intrusion')) {
    return { availableKinds: available, recommendedKind: 'rj45_intrusion' };
  }
  if (preferredRoom === 'almacen' && available.includes('blackout')) {
    return { availableKinds: available, recommendedKind: 'blackout' };
  }
  if (preferredRoom === 'recepcion' && available.includes('postit_breach')) {
    return { availableKinds: available, recommendedKind: 'postit_breach' };
  }

  // Prioritize the two most visual physical consequences first
  if (available.includes('rj45_intrusion')) {
    return { availableKinds: available, recommendedKind: 'rj45_intrusion' };
  }
  if (available.includes('blackout')) {
    return { availableKinds: available, recommendedKind: 'blackout' };
  }
  return { availableKinds: available, recommendedKind: available[0] };
}

/**
 * Triggers a visible, playable consequence of an unmitigated vulnerability.
 * Mutates a cloned VirtualState: logs real journal entries, affects services/visual flags,
 * and records financial impact.
 */
export function triggerIncident(
  prevState: VirtualState,
  kind: LiveIncidentKind
): VirtualState {
  const next = cloneState(prevState);
  const nowLabel = new Date().toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const incidentId = `inc-${kind}-${Date.now()}`;

  if (kind === 'blackout') {
    next.blackoutActive = true;
    // Real operational consequence: srv-fisios loses power and drops fisios-agenda!
    if (next.services['fisios-agenda']) {
      next.services['fisios-agenda'].active = false;
      next.services['fisios-agenda'].pid = null;
    }
    appendJournal(
      next,
      'kernel',
      'AC power loss detected on srv-fisios (no UPS/SAI connected) — abrupt power cut!',
      0
    );
    appendJournal(
      next,
      'systemd',
      'fisios-agenda.service: Main process killed (power outage). Clinical schedule unavailable.',
      1
    );

    const incident: LiveIncident = {
      id: incidentId,
      kind: 'blackout',
      room: 'almacen',
      title: '¡Apagón en la clínica! Sin SAI en Almacén',
      detail:
        'Un corte de luz ha tirado srv-fisios y la agenda clínica (−500 € de parada). Revisa el enchufe en Almacén o rearranca el servicio.',
      costEur: 500,
      actionLabel: 'Ir a Almacén',
      triggeredAt: nowLabel,
    };
    next.activeIncident = incident;
    next.incidentHistory.push({
      id: incidentId,
      kind: 'blackout',
      title: 'Apagón eléctrico sin SAI (parada de agenda)',
      costEur: 500,
      resolved: false,
    });
    return next;
  }

  if (kind === 'rj45_intrusion') {
    next.rj45IntruderActive = true;
    appendJournal(
      next,
      'NetworkManager',
      'switch-port-04 (Sala de espera): link up 1000Mbps — unknown MAC 7c:d1:c3:99:4a:02 connected',
      740
    );
    appendJournal(
      next,
      'sshd',
      'Unauthorized port probe from 192.168.10.214 (espera-rj45) targeting srv-fisios:22 and :4486',
      2910
    );

    const incident: LiveIncident = {
      id: incidentId,
      kind: 'rj45_intrusion',
      room: 'espera',
      title: '¡Intruso conectado en la Sala de espera!',
      detail:
        'Alguien ha enchufado un portátil a la toma RJ45 abierta y escanea la red interna. Deshabilita la toma gratis (0 €) para expulsarlo.',
      costEur: 280,
      actionLabel: 'Ir a Sala espera',
      triggeredAt: nowLabel,
    };
    next.activeIncident = incident;
    next.incidentHistory.push({
      id: incidentId,
      kind: 'rj45_intrusion',
      title: 'Portátil desconocido conectado a la toma RJ45',
      costEur: 280,
      resolved: false,
    });
    return next;
  }

  // postit_breach
  appendJournal(
    next,
    'sshd',
    'Failed login attempt for shared account "recepcion" from waiting-room Wi-Fi 192.168.10.188 (exposed Post-It)',
    2955
  );
  const incident: LiveIncident = {
    id: incidentId,
    kind: 'postit_breach',
    room: 'recepcion',
    title: 'Intento de acceso usando la clave del pósit',
    detail:
      'Un paciente ha fotografiado la clave "recepcion" del monitor y ha intentado entrar en la red. Retira el pósit y crea cuentas nominales.',
    costEur: 150,
    actionLabel: 'Ir a Recepción',
    triggeredAt: nowLabel,
  };
  next.activeIncident = incident;
  next.incidentHistory.push({
    id: incidentId,
    kind: 'postit_breach',
    title: 'Credencial del pósit probada desde la sala',
    costEur: 150,
    resolved: false,
  });
  return next;
}

/**
 * Automatically clears active visual/operational incidents once the player takes
 * the corresponding remediation action (disabling RJ45, installing SAI or restarting
 * fisios-agenda, or removing the Post-It).
 */
export function resolveIncidentsFromState(state: VirtualState): VirtualState {
  let changed = false;
  let next = state;

  const ensureClone = () => {
    if (!changed) {
      next = cloneState(state);
      changed = true;
    }
    return next;
  };

  // RJ45 intruder immediately disconnected when RJ45 port is disabled
  if (state.flags.rj45Disabled) {
    if (state.rj45IntruderActive || state.activeIncident?.kind === 'rj45_intrusion') {
      const s = ensureClone();
      s.rj45IntruderActive = false;
      if (s.activeIncident?.kind === 'rj45_intrusion') {
        s.activeIncident = null;
      }
      for (const h of s.incidentHistory) {
        if (h.kind === 'rj45_intrusion') h.resolved = true;
      }
      appendJournal(
        s,
        'NetworkManager',
        'switch-port-04 (Sala de espera): administratively shutdown — rogue device disconnected.',
        740
      );
    }
  }

  // Blackout clears when SAI is installed OR fisios-agenda is restarted
  const saiReady = Boolean(state.flags.saiInstalled);
  const agendaBackUp = Boolean(state.services['fisios-agenda']?.active);
  if (state.blackoutActive && (saiReady || agendaBackUp)) {
    const s = ensureClone();
    s.blackoutActive = false;
    if (saiReady && !s.services['fisios-agenda'].active) {
      s.services['fisios-agenda'].active = true;
      s.services['fisios-agenda'].pid = s.nextPid++;
    }
    if (s.activeIncident?.kind === 'blackout') {
      s.activeIncident = null;
    }
    for (const h of s.incidentHistory) {
      if (h.kind === 'blackout') h.resolved = true;
    }
  }

  // Post-it breach resolves when post-it removed or lucia created
  if (state.flags.postitRemoved || Boolean(state.users.lucia)) {
    if (state.activeIncident?.kind === 'postit_breach') {
      const s = ensureClone();
      s.activeIncident = null;
      for (const h of s.incidentHistory) {
        if (h.kind === 'postit_breach') h.resolved = true;
      }
    }
  }

  return next;
}

export function getTotalIncidentLosses(state: VirtualState): number {
  return (state.incidentHistory ?? []).reduce((sum, item) => sum + item.costEur, 0);
}
