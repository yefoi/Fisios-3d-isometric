import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Droplets,
  Eye,
  MessageSquare,
  Siren,
  X,
  Zap,
} from 'lucide-react';
import AuditReportModal from './components/AuditReportModal';
import BudgetModal from './components/BudgetModal';
import DialogueModal from './components/DialogueModal';
import DossierModal from './components/DossierModal';
import DrillPickerModal from './components/DrillPickerModal';
import HudBar, { ActivePanel } from './components/HudBar';
import IncidentDrillBanner from './components/IncidentDrillBanner';
import InspectionCard, { PhysicalActionKind } from './components/InspectionCard';
import MissionTracker from './components/MissionTracker';
import PixelPortrait from './components/PixelPortrait';
import RoomCanvas from './components/RoomCanvas';
import SnapshotModal from './components/SnapshotModal';
import TerminalWindow from './components/TerminalWindow';
import TitleScreen from './components/TitleScreen';
import {
  computeAuditIndex,
  computeAuditIndexBreakdown,
  getDialogueById,
  getDialogueForNpc,
  getPendingRoomDialogue,
  ReviewDialogueDef,
} from './data/dialogues';
import { createInitialState } from './data/seedData';
import { resetHintSession } from './engine/hints';
import {
  advanceIncidentDrill,
  IncidentDrillState,
  startIncidentDrill,
} from './engine/incidentDrill';
import {
  evaluateAvailableIncidents,
  resolveIncidentsFromState,
  triggerIncident,
} from './engine/incidents';
import { getMissionSummary, syncFindingsFromState } from './engine/missions';
import {
  clearAutosave,
  cloneState,
  deleteSnapshot,
  ensureInitialSnapshot,
  isKaliSudoBroken,
  loadAutosave,
  saveAutosave,
  saveSnapshot,
} from './engine/virtualState';
import { WaterLeakSimState } from './game/isoRenderer';
import { getRoomById, HotspotDef, NpcDef, ROOMS } from './game/rooms';
import { soundFx } from './game/sound';
import {
  DialogueCharacterId,
  ExamInterventionRecord,
  IncidentDrillScenarioId,
  MissionActionTarget,
  RoomId,
  SnapshotEvidenceCondition,
  SnapshotRecord,
  VirtualState,
} from './types/game';

type AppPhase = 'title' | 'playing' | 'victory';
type TextSizeMode = 'normal' | 'large';

export const UI_PREFS_STORAGE_KEY = 'fisios_n0_ui_prefs_v1';
const ONBOARDING_STORAGE_KEY = 'fisios_n0_onboarding_done_v1';

interface NpcSpeechToast {
  character?: DialogueCharacterId;
  speaker: string;
  role: string;
  text: string;
}

interface WaterLeakBanner {
  mode: 'contained' | 'flooding';
  headline: string;
  detail: string;
}

function isOnboardingDismissed(): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    return window.localStorage.getItem(ONBOARDING_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function markOnboardingDismissed(done: boolean): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    if (done) window.localStorage.setItem(ONBOARDING_STORAGE_KEY, '1');
    else window.localStorage.removeItem(ONBOARDING_STORAGE_KEY);
  } catch {
    // Ignore storage quota errors
  }
}

interface UiPrefs {
  lastRoom: RoomId;
  lastPanel: ActivePanel;
  textSize: TextSizeMode;
}

const VALID_ROOMS: RoomId[] = [
  'almacen',
  'recepcion',
  'espera',
  'consultas',
  'despacho',
];
const VALID_PANELS: Array<ActivePanel> = [
  null,
  'terminal',
  'snapshots',
  'dossier',
  'budget',
];

function loadUiPrefs(): UiPrefs {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { lastRoom: 'almacen', lastPanel: null, textSize: 'normal' };
  }
  try {
    const raw = window.localStorage.getItem(UI_PREFS_STORAGE_KEY);
    if (!raw) return { lastRoom: 'almacen', lastPanel: null, textSize: 'normal' };
    const parsed = JSON.parse(raw) as Partial<UiPrefs>;
    return {
      lastRoom: VALID_ROOMS.includes(parsed.lastRoom as RoomId)
        ? (parsed.lastRoom as RoomId)
        : 'almacen',
      lastPanel: VALID_PANELS.includes(parsed.lastPanel as ActivePanel)
        ? (parsed.lastPanel as ActivePanel)
        : null,
      textSize: parsed.textSize === 'large' ? 'large' : 'normal',
    };
  } catch {
    return { lastRoom: 'almacen', lastPanel: null, textSize: 'normal' };
  }
}

function saveUiPrefs(prefs: UiPrefs): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(UI_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return false;
}

export default function App() {
  const savedOnBoot = useMemo(() => loadAutosave(), []);
  const initialUiPrefs = useMemo(() => loadUiPrefs(), []);
  const autostart = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  }, []);

  const [phase, setPhase] = useState<AppPhase>(autostart ? 'playing' : 'title');
  const [state, setState] = useState<VirtualState>(() => {
    const base = savedOnBoot ? savedOnBoot : createInitialState();
    return syncFindingsFromState(base);
  });
  const [snapshots, setSnapshots] = useState<SnapshotRecord[]>(() =>
    ensureInitialSnapshot(createInitialState())
  );
  const [currentRoom, setCurrentRoom] = useState<RoomId>(() =>
    savedOnBoot ? initialUiPrefs.lastRoom : 'almacen'
  );
  const [activePanel, setActivePanel] = useState<ActivePanel>(() =>
    savedOnBoot ? initialUiPrefs.lastPanel : null
  );
  const [textSize, setTextSize] = useState<TextSizeMode>(initialUiPrefs.textSize);
  const [selectedHotspot, setSelectedHotspot] = useState<HotspotDef | null>(null);
  const [prefillCommand, setPrefillCommand] = useState<string | null>(null);
  const [muted, setMuted] = useState<boolean>(() => soundFx.muted);
  const [volume, setVolume] = useState<number>(() => soundFx.volume);
  const [completionToast, setCompletionToast] = useState<string | null>(null);
  const [victoryDismissed, setVictoryDismissed] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [activeDialogueId, setActiveDialogueId] = useState<
    ReviewDialogueDef['id'] | null
  >(null);
  const [terminalSplit, setTerminalSplit] = useState(false);
  const [terminalResetKey, setTerminalResetKey] = useState(0);
  const [hintSessionVersion, setHintSessionVersion] = useState(0);
  const [missionCollapsed, setMissionCollapsed] = useState(false);

  // Bloque 4 interactive visual states: onboarding, Dossier jump beacon, remediation flash, NPC toast & water leak sim
  const [onboardingStep, setOnboardingStep] = useState<0 | 1 | 2 | null>(() =>
    savedOnBoot || isOnboardingDismissed() ? null : 0
  );
  const [highlightedHotspotId, setHighlightedHotspotId] = useState<string | null>(null);
  const [flashHotspotIds, setFlashHotspotIds] = useState<string[]>([]);
  const [npcSpeechToast, setNpcSpeechToast] = useState<NpcSpeechToast | null>(null);
  const [waterLeakSim, setWaterLeakSim] = useState<WaterLeakSimState | null>(null);
  const [waterLeakBanner, setWaterLeakBanner] = useState<WaterLeakBanner | null>(null);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [incidentDrill, setIncidentDrill] = useState<IncidentDrillState | null>(null);
  const [drillPickerOpen, setDrillPickerOpen] = useState(false);

  // Desktop resizable right panel width (px)
  const [panelWidthSingle, setPanelWidthSingle] = useState(490);
  const [panelWidthSplit, setPanelWidthSplit] = useState(780);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [isResizingPanel, setIsResizingPanel] = useState(false);

  const prevCompletedCountRef = useRef<number>(0);
  const prevSudoBrokenRef = useRef<boolean>(false);
  const autoTriggeredRef = useRef<Set<string>>(new Set());
  const prevFindingStatusRef = useRef<Record<number, string>>({});
  const pendingFlashByRoomRef = useRef<Record<RoomId, string[]>>({
    almacen: [],
    recepcion: [],
    espera: [],
    consultas: [],
    despacho: [],
  });
  const highlightTimerRef = useRef<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const leakIntervalRef = useRef<number | null>(null);
  const leakBannerTimerRef = useRef<number | null>(null);
  const npcToastTimerRef = useRef<number | null>(null);

  const missionSummary = useMemo(() => getMissionSummary(state), [state]);
  const sudoBroken = useMemo(() => isKaliSudoBroken(state), [state]);
  const auditedCount = useMemo(
    () => state.findings.filter((f) => f.status !== 'pendiente').length,
    [state.findings]
  );
  const auditIndex = useMemo(() => computeAuditIndex(state), [state]);
  const auditBreakdown = useMemo(() => computeAuditIndexBreakdown(state), [state]);
  const pendingRoomDialogue = useMemo(
    () => getPendingRoomDialogue(state, currentRoom),
    [state, currentRoom]
  );
  const activeDialogue = useMemo(
    () => (activeDialogueId ? getDialogueById(activeDialogueId) ?? null : null),
    [activeDialogueId]
  );
  const availableIncidents = useMemo(
    () => evaluateAvailableIncidents(state, currentRoom),
    [state, currentRoom]
  );
  const npcHasDialogueMap = useMemo(() => {
    const room = getRoomById(currentRoom);
    const map: Record<string, boolean> = {};
    for (const npc of room.npcs) {
      if (npc.character === 'paciente') continue;
      const res = getDialogueForNpc(state, npc.character);
      if (res.dialogue) {
        const completed = Boolean(
          state.dialogueProgress?.[res.dialogue.id]?.completed
        );
        if (!completed) {
          map[npc.id] = true;
        }
      }
    }
    return map;
  }, [currentRoom, state]);

  // Track responsive desktop breakpoint (md = 768px)
  useEffect(() => {
    const onResize = () => setIsDesktop(window.innerWidth >= 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Mirror state machine to document.body.dataset.state
  useEffect(() => {
    document.body.dataset.state = phase === 'victory' ? 'gameover' : phase;
  }, [phase]);

  // Debounced autosave whenever virtual state updates while playing (+ flush on pagehide)
  // Paused during Incident Drill so the temporary crisis never overwrites the real campaign.
  const latestStateRef = useRef<VirtualState>(state);
  latestStateRef.current = state;
  const incidentDrillRef = useRef<IncidentDrillState | null>(incidentDrill);
  incidentDrillRef.current = incidentDrill;

  useEffect(() => {
    if (phase !== 'playing' || incidentDrill?.active) return;

    const persistNow = (target: VirtualState) => {
      const res = saveAutosave(target);
      if (!res.ok) {
        setStorageWarning(
          res.message ??
            'No se pudo guardar el progreso en el navegador (almacenamiento lleno o bloqueado).'
        );
      } else {
        setStorageWarning(null);
      }
    };

    const timer = window.setTimeout(() => {
      persistNow(state);
    }, 450);

    return () => {
      window.clearTimeout(timer);
    };
  }, [incidentDrill?.active, phase, state]);

  useEffect(() => {
    if (phase !== 'playing') return;
    const flushOnHide = () => {
      if (incidentDrillRef.current?.active) return;
      saveAutosave(latestStateRef.current);
    };
    window.addEventListener('pagehide', flushOnHide);
    return () => {
      window.removeEventListener('pagehide', flushOnHide);
    };
  }, [phase]);

  // Persist UI preferences (lastRoom, lastPanel, textSize)
  useEffect(() => {
    saveUiPrefs({
      lastRoom: currentRoom,
      lastPanel: activePanel,
      textSize,
    });
  }, [activePanel, currentRoom, textSize]);

  // Auto-collapse MissionTracker whenever InspectionCard opens, Split View activates,
  // or a right panel opens on viewports < 1440px (prevents overlap over isometric room)
  useEffect(() => {
    const compactDesktop =
      typeof window !== 'undefined' ? window.innerWidth < 1440 : false;
    if (
      selectedHotspot ||
      (activePanel === 'terminal' && terminalSplit) ||
      (activePanel !== null && compactDesktop)
    ) {
      setMissionCollapsed(true);
    }
  }, [activePanel, selectedHotspot, terminalSplit]);

  // Detect mission step completion & play chiptune fanfare + transient verification toast
  useEffect(() => {
    const count = missionSummary.completedIds.size;
    if (phase === 'playing' && !incidentDrill?.active && count > prevCompletedCountRef.current) {
      soundFx.playMissionFanfare();
      setCompletionToast(
        `Objetivo superado (${missionSummary.requiredDone}/${missionSummary.requiredTotal})`
      );
      const t = window.setTimeout(() => setCompletionToast(null), 4000);
      prevCompletedCountRef.current = count;
      return () => window.clearTimeout(t);
    }
    prevCompletedCountRef.current = count;
  }, [
    incidentDrill?.active,
    missionSummary.completedIds.size,
    missionSummary.requiredDone,
    missionSummary.requiredTotal,
    phase,
  ]);

  // Queue green remediation sparkles whenever any finding transitions to 'corregido'
  useEffect(() => {
    const prevMap = prevFindingStatusRef.current;
    const isInitial = Object.keys(prevMap).length === 0;
    const newlyFixed: Array<{ room: RoomId; hotspotId: string }> = [];

    for (const f of state.findings) {
      const prevStatus = prevMap[f.id];
      if (!isInitial && prevStatus && prevStatus !== 'corregido' && f.status === 'corregido' && f.hotspotId) {
        newlyFixed.push({ room: f.room, hotspotId: f.hotspotId });
      }
      prevMap[f.id] = f.status;
    }

    if (newlyFixed.length > 0 && phase === 'playing') {
      for (const item of newlyFixed) {
        const list = pendingFlashByRoomRef.current[item.room];
        if (!list.includes(item.hotspotId)) {
          list.push(item.hotspotId);
        }
      }
    }
  }, [phase, state.findings]);

  // Trigger queued green remediation sparkles when viewing the room (immediately or upon returning)
  useEffect(() => {
    if (phase !== 'playing') return;
    if (!isDesktop && activePanel !== null) return;
    const queued = pendingFlashByRoomRef.current[currentRoom];
    if (!queued || queued.length === 0) return;

    const toFlash = [...queued];
    pendingFlashByRoomRef.current[currentRoom] = [];
    setFlashHotspotIds(toFlash);
    if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => {
      setFlashHotspotIds([]);
    }, 1750);
  }, [activePanel, currentRoom, isDesktop, phase, state.findings]);

  // Advance Marta's skippable guided onboarding automatically as player completes each Almacén step
  useEffect(() => {
    if (phase !== 'playing' || onboardingStep === null) return;
    if (state.examMode) {
      setOnboardingStep(null);
      return;
    }
    const termoFinding = state.findings.find((f) => f.id === 1);
    const termoAudited = Boolean(termoFinding && termoFinding.status !== 'pendiente');

    if (onboardingStep === 0) {
      if (selectedHotspot?.id === 'termo' || state.inspectedHotspots.includes('termo')) {
        setOnboardingStep(termoAudited ? 2 : 1);
      }
    } else if (onboardingStep === 1) {
      if (termoAudited) {
        setOnboardingStep(2);
      }
    } else if (onboardingStep === 2) {
      if (activePanel === 'dossier') {
        markOnboardingDismissed(true);
        setOnboardingStep(null);
      }
    }
  }, [
    activePanel,
    onboardingStep,
    phase,
    selectedHotspot?.id,
    state.examMode,
    state.findings,
    state.inspectedHotspots,
  ]);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current);
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
      if (leakIntervalRef.current) window.clearInterval(leakIntervalRef.current);
      if (leakBannerTimerRef.current) window.clearTimeout(leakBannerTimerRef.current);
      if (npcToastTimerRef.current) window.clearTimeout(npcToastTimerRef.current);
    };
  }, []);

  // Play denied alert when kali loses sudo membership
  useEffect(() => {
    if (phase === 'playing' && sudoBroken && !prevSudoBrokenRef.current) {
      soundFx.playDenied();
    }
    prevSudoBrokenRef.current = sudoBroken;
  }, [phase, sudoBroken]);

  // Show victory report modal once all required missions complete
  useEffect(() => {
    if (
      phase === 'playing' &&
      !incidentDrill?.active &&
      missionSummary.allRequiredComplete &&
      !victoryDismissed
    ) {
      setPhase('victory');
      setReportOpen(true);
    }
  }, [incidentDrill?.active, missionSummary.allRequiredComplete, phase, victoryDismissed]);

  // Live clinic consequence timer: leaving RJ45 open or no SAI triggers a real visible incident
  useEffect(() => {
    if (phase !== 'playing' || state.activeIncident || incidentDrill?.active) return;
    const candidate = availableIncidents.recommendedKind;
    if (!candidate || autoTriggeredRef.current.has(candidate)) return;

    const inVulnerableRoom =
      (candidate === 'rj45_intrusion' && currentRoom === 'espera') ||
      (candidate === 'blackout' && currentRoom === 'almacen') ||
      (candidate === 'postit_breach' && currentRoom === 'recepcion');

    const delayMs = inVulnerableRoom ? 11_000 : 34_000;
    const timer = window.setTimeout(() => {
      autoTriggeredRef.current.add(candidate);
      soundFx.playIncidentAlert();
      setState((prev) => {
        if (prev.activeIncident) return prev;
        return syncFindingsFromState(triggerIncident(prev, candidate));
      });
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [
    availableIncidents.recommendedKind,
    currentRoom,
    incidentDrill?.active,
    phase,
    state.activeIncident,
  ]);

  // Incident Response timed drill 1-second tick loop
  useEffect(() => {
    if (!incidentDrill?.active || incidentDrill.outcome !== 'running') return;
    const id = window.setInterval(() => {
      setIncidentDrill((prev) => {
        if (!prev || !prev.active || prev.outcome !== 'running') return prev;
        return advanceIncidentDrill(prev, latestStateRef.current, 1);
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [incidentDrill?.active, incidentDrill?.outcome]);

  // Immediately re-evaluate drill containment steps whenever virtual state changes
  useEffect(() => {
    if (!incidentDrill?.active || incidentDrill.outcome !== 'running') return;
    setIncidentDrill((prev) => {
      if (!prev || !prev.active || prev.outcome !== 'running') return prev;
      return advanceIncidentDrill(prev, state, 0);
    });
  }, [incidentDrill?.active, incidentDrill?.outcome, state]);

  // Audio feedback when drill transitions to won or failed
  const prevDrillOutcomeRef = useRef<IncidentDrillState['outcome'] | null>(null);
  useEffect(() => {
    const cur = incidentDrill?.outcome ?? null;
    if (prevDrillOutcomeRef.current === 'running') {
      if (cur === 'won') {
        soundFx.playMissionFanfare();
      } else if (cur === 'failed') {
        soundFx.playDenied();
      }
    }
    prevDrillOutcomeRef.current = cur;
  }, [incidentDrill?.outcome]);

  const applyStateUpdate = useCallback((rawNext: VirtualState) => {
    const resolved = resolveIncidentsFromState(rawNext);
    const synced = syncFindingsFromState(resolved);
    setState(synced);
  }, []);

  const handleRoomChange = useCallback(
    (roomId: RoomId) => {
      if (roomId === currentRoom) return;
      soundFx.playRoomSwitch();
      setCurrentRoom(roomId);
      setSelectedHotspot(null);
      setNpcSpeechToast(null);
      setState((prev) => {
        if (prev.visitedRooms.includes(roomId)) return prev;
        return { ...prev, visitedRooms: [...prev.visitedRooms, roomId] };
      });
    },
    [currentRoom]
  );

  // Dossier "Ir" exact object jump: switch room, auto-open InspectionCard & pulse canvas beacon
  const handleJumpToHotspot = useCallback(
    (roomId: RoomId, hotspotId?: string) => {
      soundFx.playRoomSwitch();
      setCurrentRoom(roomId);
      setNpcSpeechToast(null);
      if (!isDesktop) {
        setActivePanel(null);
      }

      const targetRoom = getRoomById(roomId);
      const targetHotspot = hotspotId
        ? targetRoom.hotspots.find((h) => h.id === hotspotId) ?? null
        : null;

      setSelectedHotspot(targetHotspot);
      setState((prev) => {
        const visited = prev.visitedRooms.includes(roomId)
          ? prev.visitedRooms
          : [...prev.visitedRooms, roomId];
        const inspected =
          targetHotspot && !prev.inspectedHotspots.includes(targetHotspot.id)
            ? [...prev.inspectedHotspots, targetHotspot.id]
            : prev.inspectedHotspots;
        return { ...prev, visitedRooms: visited, inspectedHotspots: inspected };
      });

      if (targetHotspot) {
        setHighlightedHotspotId(targetHotspot.id);
        if (highlightTimerRef.current) {
          window.clearTimeout(highlightTimerRef.current);
        }
        highlightTimerRef.current = window.setTimeout(() => {
          setHighlightedHotspotId(null);
        }, 2800);
      }
    },
    [isDesktop]
  );

  // Clicking animated isometric NPCs directly on the 2.5D scene
  const handleSelectNpc = useCallback(
    (npc: NpcDef) => {
      soundFx.playClick();
      if (npc.character === 'paciente') {
        setNpcSpeechToast({
          speaker: npc.name,
          role: npc.role,
          text:
            npc.flavorLine ??
            '«Estoy esperando mi sesión de fisioterapia.»',
        });
        if (npcToastTimerRef.current) window.clearTimeout(npcToastTimerRef.current);
        npcToastTimerRef.current = window.setTimeout(() => {
          setNpcSpeechToast(null);
        }, 6500);
        return;
      }

      const res = getDialogueForNpc(state, npc.character);
      if (res.dialogue) {
        setNpcSpeechToast(null);
        setActiveDialogueId(res.dialogue.id);
      } else {
        setNpcSpeechToast({
          character: npc.character,
          speaker: npc.name,
          role: npc.role,
          text:
            res.lockedMessage ??
            '«Ahora estoy atendiendo la clínica; vuelve cuando avances en la auditoría.»',
        });
        if (npcToastTimerRef.current) window.clearTimeout(npcToastTimerRef.current);
        npcToastTimerRef.current = window.setTimeout(() => {
          setNpcSpeechToast(null);
        }, 6500);
      }
    },
    [state]
  );

  // Physical intervention on Finding #1 (Termo) triggers visual water-leak simulation in Almacén
  const handleTermoIntervention = useCallback(
    (safe: boolean) => {
      const next = cloneState(state);
      const f = next.findings.find((item) => item.id === 1);
      if (f) {
        f.status = safe ? 'corregido' : 'auditado';
      }
      next.lastScoredAction = safe
        ? 'Termo #1 protegido (bandeja estanca / reubicación) — agenda operativa'
        : 'Termo #1 auditado con medida insuficiente — riesgo de fuga activo';
      applyStateUpdate(next);

      if (safe) {
        soundFx.playSuccess();
      } else {
        soundFx.playIncidentAlert();
      }

      if (leakIntervalRef.current) window.clearInterval(leakIntervalRef.current);
      if (leakBannerTimerRef.current) window.clearTimeout(leakBannerTimerRef.current);

      const mode: 'contained' | 'flooding' = safe ? 'contained' : 'flooding';
      let prog = 0;
      setWaterLeakSim({ mode, progress: 0 });
      setWaterLeakBanner(
        safe
          ? {
              mode: 'contained',
              headline: 'Fuga contenida · Agenda en Recepción: OPERATIVA',
              detail:
                'La bandeja estanca y el sensor de humedad detienen el goteo antes de alcanzar srv-fisios. Recepción sigue dando citas sin parada.',
            }
          : {
              mode: 'flooding',
              headline: 'Fuga sobre srv-fisios · Agenda en Recepción: INTERRUMPIDA',
              detail:
                'La lona no impide que el agua entre por el suelo y el cableado del rack: el servidor cae y Recepción queda bloqueada.',
            }
      );

      leakIntervalRef.current = window.setInterval(() => {
        prog = Math.min(1, prog + 0.08);
        setWaterLeakSim({ mode, progress: prog });
        if (prog >= 1 && leakIntervalRef.current) {
          window.clearInterval(leakIntervalRef.current);
          leakIntervalRef.current = null;
        }
      }, 120);

      leakBannerTimerRef.current = window.setTimeout(() => {
        setWaterLeakSim(null);
      }, 4500);
    },
    [applyStateUpdate, state]
  );

  const handleSkipOnboarding = useCallback(() => {
    soundFx.playClick();
    markOnboardingDismissed(true);
    setOnboardingStep(null);
  }, []);

  // Global keyboard shortcuts while playing: 1–5 switch rooms, Esc closes active modal/card/panel
  useEffect(() => {
    if (phase === 'title') return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (drillPickerOpen) {
          e.preventDefault();
          setDrillPickerOpen(false);
          return;
        }
        if (activeDialogueId) {
          e.preventDefault();
          setActiveDialogueId(null);
          return;
        }
        if (reportOpen || phase === 'victory') {
          e.preventDefault();
          setReportOpen(false);
          if (phase === 'victory') {
            setVictoryDismissed(true);
            setPhase('playing');
          }
          return;
        }
        if (selectedHotspot) {
          e.preventDefault();
          setSelectedHotspot(null);
          return;
        }
        if (activePanel) {
          e.preventDefault();
          setActivePanel(null);
          return;
        }
        return;
      }

      if (
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        isTypingTarget(e.target) ||
        drillPickerOpen ||
        activeDialogueId ||
        reportOpen ||
        phase === 'victory'
      ) {
        return;
      }

      if (e.key >= '1' && e.key <= '5') {
        const idx = parseInt(e.key, 10) - 1;
        const targetRoom = ROOMS[idx];
        if (targetRoom) {
          e.preventDefault();
          handleRoomChange(targetRoom.id);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeDialogueId,
    activePanel,
    drillPickerOpen,
    handleRoomChange,
    phase,
    reportOpen,
    selectedHotspot,
  ]);

  // Desktop draggable resize divider for right tool panel
  const handleStartPanelResize = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isDesktop) return;
      e.preventDefault();
      setIsResizingPanel(true);
      const isSplit = activePanel === 'terminal' && terminalSplit;
      const minW = isSplit ? 560 : 360;
      const maxW = Math.min(
        window.innerWidth - 260,
        isSplit ? 1020 : 720
      );

      const onMove = (ev: PointerEvent) => {
        const nextWidth = Math.round(
          Math.min(maxW, Math.max(minW, window.innerWidth - ev.clientX))
        );
        if (isSplit) {
          setPanelWidthSplit(nextWidth);
        } else {
          setPanelWidthSingle(nextWidth);
        }
      };

      const onUp = () => {
        setIsResizingPanel(false);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [activePanel, isDesktop, terminalSplit]
  );

  const handleTriggerClinicEvent = useCallback(() => {
    const evalRes = evaluateAvailableIncidents(state, currentRoom);
    if (!evalRes.recommendedKind) {
      soundFx.playSuccess();
      setCompletionToast('Sin riesgos físicos activos: la clínica resistió la jornada.');
      window.setTimeout(() => setCompletionToast(null), 3500);
      return;
    }
    const kind = evalRes.recommendedKind;
    autoTriggeredRef.current.add(kind);
    soundFx.playIncidentAlert();
    const updated = triggerIncident(state, kind);
    applyStateUpdate(updated);
    if (updated.activeIncident) {
      setCurrentRoom(updated.activeIncident.room);
      setSelectedHotspot(null);
    }
  }, [applyStateUpdate, currentRoom, state]);

  const handleStartDrill = useCallback(
    (scenarioId: IncidentDrillScenarioId = 'rj45_intrusion') => {
      const baseCampaign = incidentDrill?.active
        ? incidentDrill.backupCampaignState
        : state;
      const { drill, crisisState } = startIncidentDrill(baseCampaign, scenarioId);
      soundFx.playIncidentAlert();
      setDrillPickerOpen(false);
      setReportOpen(false);
      setVictoryDismissed(true);
      setPhase('playing');
      setSelectedHotspot(null);
      setActiveDialogueId(null);
      setNpcSpeechToast(null);
      setCurrentRoom(drill.room);
      setActivePanel(isDesktop ? 'terminal' : null);
      setTerminalSplit(false);
      setTerminalResetKey((k) => k + 1);
      setState(syncFindingsFromState(crisisState));
      setIncidentDrill(drill);
    },
    [incidentDrill, isDesktop, state]
  );

  const handleExitDrill = useCallback(() => {
    if (!incidentDrill) return;
    const restored = cloneState(incidentDrill.backupCampaignState);
    // Preserve any commands newly discovered during the drill in the player's cheatsheet
    const mergedLearned = Array.from(
      new Set([...(restored.learnedCommands ?? []), ...(state.learnedCommands ?? [])])
    );
    restored.learnedCommands = mergedLearned;

    if (incidentDrill.outcome === 'won') {
      const record = {
        elapsedSec: incidentDrill.elapsedSec,
        lossEur: incidentDrill.lossEur,
        completedAt: new Date().toISOString(),
      };
      const prevScenarioBest = restored.incidentDrillRecords?.[incidentDrill.scenarioId];
      const isScenarioBetter =
        !prevScenarioBest ||
        record.lossEur < prevScenarioBest.lossEur ||
        (record.lossEur === prevScenarioBest.lossEur &&
          record.elapsedSec < prevScenarioBest.elapsedSec);
      if (isScenarioBetter) {
        restored.incidentDrillRecords = {
          ...(restored.incidentDrillRecords ?? {}),
          [incidentDrill.scenarioId]: record,
        };
      }

      const prevBest = restored.incidentDrillBest;
      const isOverallBetter =
        !prevBest ||
        record.lossEur < prevBest.lossEur ||
        (record.lossEur === prevBest.lossEur &&
          record.elapsedSec < prevBest.elapsedSec);
      if (isOverallBetter) {
        restored.incidentDrillBest = record;
      }
      restored.lastScoredAction = `Simulacro (${incidentDrill.title}) contenido en ${incidentDrill.elapsedSec} s (${incidentDrill.lossEur} €)`;
    }

    setIncidentDrill(null);
    setSelectedHotspot(null);
    setTerminalResetKey((k) => k + 1);
    applyStateUpdate(restored);
    soundFx.playRoomSwitch();
  }, [applyStateUpdate, incidentDrill, state.learnedCommands]);

  const handleStartNew = useCallback((examMode = false) => {
    const fresh = createInitialState(examMode);
    clearAutosave();
    resetHintSession();
    autoTriggeredRef.current.clear();
    prevFindingStatusRef.current = {};
    pendingFlashByRoomRef.current = {
      almacen: [],
      recepcion: [],
      espera: [],
      consultas: [],
      despacho: [],
    };
    markOnboardingDismissed(examMode);
    setOnboardingStep(examMode ? null : 0);
    setHighlightedHotspotId(null);
    setFlashHotspotIds([]);
    setNpcSpeechToast(null);
    setWaterLeakSim(null);
    setWaterLeakBanner(null);
    setIncidentDrill(null);
    setHintSessionVersion((v) => v + 1);
    setTerminalResetKey((k) => k + 1);
    setState(fresh);
    setSnapshots(ensureInitialSnapshot(fresh));
    setCurrentRoom('almacen');
    setActivePanel(null);
    setTerminalSplit(false);
    setSelectedHotspot(null);
    setActiveDialogueId(null);
    setVictoryDismissed(false);
    setReportOpen(false);
    setMissionCollapsed(false);
    prevCompletedCountRef.current = 0;
    soundFx.playSuccess();
    setPhase('playing');
  }, []);

  const handleContinue = useCallback(() => {
    soundFx.playClick();
    setPhase('playing');
  }, []);

  const handleHintUnlocked = useCallback(() => {
    setState((prev) => ({
      ...prev,
      hintsUsed: (prev.hintsUsed ?? 0) + 1,
    }));
  }, []);

  const handleSelectHotspot = useCallback((hotspot: HotspotDef | null) => {
    setSelectedHotspot(hotspot);
    if (!hotspot) return;
    soundFx.playClick();
    setState((prev) => {
      const inspected = prev.inspectedHotspots.includes(hotspot.id)
        ? prev.inspectedHotspots
        : [...prev.inspectedHotspots, hotspot.id];
      return { ...prev, inspectedHotspots: inspected };
    });
  }, []);

  const handleAuditFinding = useCallback(
    (findingId: number) => {
      soundFx.playSuccess();
      const next = cloneState(state);
      const target = next.findings.find((f) => f.id === findingId);
      if (target && target.status === 'pendiente') {
        target.status = 'auditado';
        next.lastScoredAction = `Hallazgo #${findingId} (${target.title}) registrado en Dossier`;
      }
      applyStateUpdate(next);
    },
    [applyStateUpdate, state]
  );

  const handleSubmitExamIntervention = useCallback(
    (findingId: number, record: ExamInterventionRecord) => {
      if (record.correct) {
        soundFx.playSuccess();
      } else {
        soundFx.playClick();
      }
      const next = cloneState(state);
      next.examInterventions = {
        ...(next.examInterventions ?? {}),
        [findingId]: record,
      };
      const target = next.findings.find((f) => f.id === findingId);
      if (target && target.status === 'pendiente') {
        target.status = 'auditado';
      }
      next.lastScoredAction = `Dictamen Modo Examen registrado en hallazgo #${findingId}`;
      applyStateUpdate(next);
    },
    [applyStateUpdate, state]
  );

  const handlePhysicalAction = useCallback(
    (action: PhysicalActionKind) => {
      const next = cloneState(state);
      if (action === 'toggle_rj45') {
        next.flags.rj45Disabled = !next.flags.rj45Disabled;
        const f = next.findings.find((item) => item.id === 4);
        if (f) f.status = next.flags.rj45Disabled ? 'corregido' : 'auditado';
        next.lastScoredAction = next.flags.rj45Disabled
          ? 'Toma RJ45 de Sala de espera deshabilitada (0 €)'
          : 'Toma RJ45 reactivada';
      } else if (action === 'close_window') {
        next.flags.windowClosed = true;
        const f = next.findings.find((item) => item.id === 2);
        if (f) f.status = 'corregido';
        next.lastScoredAction = 'Ventana del Almacén cerrada y bloqueada';
      } else if (action === 'remove_postit') {
        next.flags.postitRemoved = true;
        next.lastScoredAction = 'Pósit retirado del monitor de Recepción';
      } else if (action === 'segment_wifi') {
        next.flags.wifiSegmented = true;
        const f = next.findings.find((item) => item.id === 5);
        if (f) f.status = 'corregido';
        next.lastScoredAction = 'Wi-Fi de invitados aislada de la red clínica';
      } else if (action === 'install_sai') {
        next.flags.saiInstalled = true;
        const f = next.findings.find((item) => item.id === 3);
        if (f) f.status = 'corregido';
        next.lastScoredAction = 'SAI de protección instalado en Almacén';
      }
      soundFx.playSuccess();
      applyStateUpdate(next);
    },
    [applyStateUpdate, state]
  );

  const handleJumpToPanel = useCallback(
    (panel: 'terminal' | 'dossier' | 'budget', prefill?: string) => {
      soundFx.playClick();
      setActivePanel(panel);
      setSelectedHotspot(null);
      if (prefill) setPrefillCommand(prefill);
    },
    []
  );

  const handleMissionPrimaryAction = useCallback(
    (target: MissionActionTarget, room: RoomId) => {
      soundFx.playClick();
      if (target === 'room') {
        handleRoomChange(room);
        setActivePanel(null);
        return;
      }
      setActivePanel(target);
      setSelectedHotspot(null);
    },
    [handleRoomChange]
  );

  const handleCreateSnapshot = useCallback(
    (
      name: string,
      description: string,
      evidence?: {
        missionId?: string;
        evidenceConditions?: SnapshotEvidenceCondition[];
        verifyMission1?: boolean;
      }
    ) => {
      const next = cloneState(state);
      next.snapshotsUsed = (next.snapshotsUsed ?? 0) + 1;
      const verifiedM1 =
        next.users.kali?.password !== 'kali' &&
        next.flags.suKaliRejectedOldPass;
      if (
        verifiedM1 &&
        (evidence?.verifyMission1 ||
          name.toLowerCase().includes('nivelacion-a05') ||
          name.toLowerCase().includes('a05'))
      ) {
        next.flags.snapshotNivelacionSaved = true;
        next.lastScoredAction = `Evidencia "${name}" verificada (Misión 1 completada)`;
      } else {
        next.lastScoredAction = `Instantánea "${name}" guardada`;
      }
      const updated = saveSnapshot(name, description, next, evidence);
      setSnapshots(updated);
      applyStateUpdate(next);
      soundFx.playSuccess();
    },
    [applyStateUpdate, state]
  );

  const handleRestoreSnapshot = useCallback(
    (snap: SnapshotRecord) => {
      soundFx.playRoomSwitch();
      const restored = cloneState(snap.state);
      restored.snapshotsUsed = (state.snapshotsUsed ?? 0) + 1;
      restored.examMode = state.examMode;
      restored.hintsUsed = Math.max(state.hintsUsed ?? 0, restored.hintsUsed ?? 0);
      restored.studentName = state.studentName;
      applyStateUpdate(restored);
    },
    [
      applyStateUpdate,
      state.examMode,
      state.hintsUsed,
      state.snapshotsUsed,
      state.studentName,
    ]
  );

  const handleDeleteSnapshot = useCallback((id: string) => {
    setSnapshots(deleteSnapshot(id));
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const nextMuted = !prev;
      soundFx.setMuted(nextMuted);
      return nextMuted;
    });
  }, []);

  const handleVolumeChange = useCallback((nextVol: number) => {
    soundFx.setVolume(nextVol);
    setVolume(soundFx.volume);
    setMuted(soundFx.muted);
  }, []);

  const handleToggleTextSize = useCallback(() => {
    soundFx.playClick();
    setTextSize((prev) => (prev === 'normal' ? 'large' : 'normal'));
  }, []);

  const handleUpdateStudentName = useCallback((name: string) => {
    setState((prev) => ({ ...prev, studentName: name }));
  }, []);

  if (phase === 'title') {
    return (
      <TitleScreen
        previewState={state}
        hasSavedGame={Boolean(savedOnBoot)}
        savedRoomId={currentRoom}
        onStartNew={handleStartNew}
        onContinue={handleContinue}
      />
    );
  }

  const activeRoomDef = getRoomById(currentRoom);
  const desktopPanelWidth =
    activePanel === 'terminal' && terminalSplit
      ? panelWidthSplit
      : panelWidthSingle;

  const panelTitleLabel: Record<Exclude<ActivePanel, null>, string> = {
    terminal: 'V1-Terminal',
    dossier: 'Dossier',
    budget: 'Presupuesto',
    snapshots: 'Instantáneas',
  };

  return (
    <div
      data-text-size={textSize}
      className={`w-full h-full flex flex-col bg-[#171923] overflow-hidden ${
        isResizingPanel ? 'select-none cursor-col-resize' : ''
      }`}
    >
      {/* Compact fixed Top HUD */}
      <HudBar
        currentRoom={currentRoom}
        currentAct={missionSummary.currentAct}
        auditedCount={auditedCount}
        totalFindings={state.findings.length}
        auditIndex={auditIndex}
        auditBreakdown={auditBreakdown}
        lastScoredAction={state.lastScoredAction}
        examMode={state.examMode}
        activePanel={activePanel}
        onTogglePanel={(p) => {
          soundFx.playClick();
          setActivePanel(p);
          if (p) setSelectedHotspot(null);
        }}
        onOpenReport={() => {
          soundFx.playClick();
          setReportOpen(true);
        }}
        muted={muted}
        volume={volume}
        onToggleMute={handleToggleMute}
        onVolumeChange={handleVolumeChange}
        textSize={textSize}
        onToggleTextSize={handleToggleTextSize}
        sudoBroken={sudoBroken}
      />

      {/* Sudo safety-net contextual bar when kali loses sudo via usermod -G without -a */}
      {sudoBroken && (
        <div
          role="alert"
          className="no-print bg-[#9E3232] border-b-2 border-[#E85656] px-3 sm:px-4 py-2 flex items-center justify-between gap-2 sm:gap-3 text-xs font-mono-ui shrink-0 z-30"
        >
          <div className="flex items-center gap-2 text-[#E9EFF7] min-w-0">
            <AlertTriangle className="w-4 h-4 text-[#F2B84B] shrink-0" aria-hidden="true" />
            <span className="truncate sm:whitespace-normal">
              <strong>Red de seguridad:</strong> <code className="underline">kali</code> perdió el grupo <code className="underline">sudo</code>. Restaura una instantánea.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActivePanel('snapshots')}
            className="pixel-btn px-2.5 py-1 bg-[#F2B84B] text-[#171923] font-pixel text-[10px] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Restaurar
          </button>
        </div>
      )}

      {/* Timed Incident Response Drill Banner (safe isolated crisis) */}
      {incidentDrill?.active && (
        <IncidentDrillBanner
          drill={incidentDrill}
          examMode={state.examMode}
          onOpenTerminal={() => {
            soundFx.playClick();
            setActivePanel('terminal');
            setSelectedHotspot(null);
          }}
          onJumpToRoom={() => {
            handleRoomChange(incidentDrill.room);
            if (!isDesktop) setActivePanel(null);
          }}
          onRetry={() => handleStartDrill(incidentDrill.scenarioId)}
          onExit={handleExitDrill}
        />
      )}

      {/* Live Clinic Consequence Banner */}
      {state.activeIncident && !incidentDrill?.active && (
        <div
          role="alert"
          data-testid={`live-incident-${state.activeIncident.kind}`}
          className="no-print bg-[#9E3232] border-b-2 border-[#F2B84B] px-3 sm:px-4 py-2 flex items-center justify-between gap-2 sm:gap-3 text-xs font-mono-ui shrink-0 z-30"
        >
          <div className="flex items-center gap-2 text-[#E9EFF7] flex-1 min-w-0">
            <Zap className="w-4 h-4 text-[#F2B84B] shrink-0" aria-hidden="true" />
            <div className="min-w-0 truncate">
              <strong className="font-pixel text-[10px] sm:text-[10.5px] text-[#F2B84B] mr-2">
                {state.activeIncident.title}
              </strong>
              <span className="text-[11px] sm:text-[11.5px] text-[#E9EFF7]">
                {state.activeIncident.detail}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="incident-goto-btn"
              onClick={() => {
                const inc = state.activeIncident;
                if (!inc) return;
                handleRoomChange(inc.room);
                const targetHotspotId =
                  inc.kind === 'rj45_intrusion'
                    ? 'toma_rj45'
                    : inc.kind === 'blackout'
                    ? 'enchufe_sin_sai'
                    : 'monitor_posit';
                const targetHotspot =
                  getRoomById(inc.room).hotspots.find(
                    (h) => h.id === targetHotspotId
                  ) ?? null;
                if (targetHotspot) setSelectedHotspot(targetHotspot);
              }}
              className="pixel-btn px-2.5 sm:px-3 py-1 bg-[#F2B84B] text-[#171923] font-pixel text-[10px] whitespace-nowrap cursor-pointer"
            >
              {state.activeIncident.actionLabel}
            </button>
          </div>
        </div>
      )}

      {/* Main Split Workspace: Isometric Room Canvas + Docked / Mobile Overlay Tool Panel */}
      <div className="no-print relative flex-1 flex min-h-0 overflow-hidden">
        {/* Room stage column */}
        <div className="relative flex-1 flex flex-col min-w-0 bg-[#1F2433] overflow-hidden">
          <div className="relative flex-1 min-h-0">
            <RoomCanvas
              roomId={currentRoom}
              state={state}
              selectedHotspotId={selectedHotspot?.id ?? null}
              onSelectHotspot={handleSelectHotspot}
              onSelectNpc={handleSelectNpc}
              highlightedHotspotId={
                highlightedHotspotId ??
                (onboardingStep === 0 && currentRoom === 'almacen' ? 'termo' : null)
              }
              flashHotspotIds={flashHotspotIds}
              waterLeakSim={waterLeakSim}
              npcHasDialogue={npcHasDialogueMap}
            />

            {/* Top-left focused single-task tracker ("Ahora haz esto") — hidden during isolated Incident Drill */}
            {!incidentDrill?.active && (
              <div className="absolute top-2.5 left-2.5 z-20 pointer-events-auto fisios-readable max-w-[calc(100%-150px)]">
                <MissionTracker
                  key={hintSessionVersion}
                  state={state}
                  collapsed={missionCollapsed}
                  onCollapsedChange={setMissionCollapsed}
                  onHintUnlocked={handleHintUnlocked}
                  onOpenReport={() => setReportOpen(true)}
                  onNavigateRoom={handleRoomChange}
                  onPrimaryAction={handleMissionPrimaryAction}
                />
              </div>
            )}

            {/* Automatic step verification toast (positioned below zoom controls) */}
            {completionToast && (
              <div
                role="status"
                className="absolute top-12 right-2.5 z-20 pixel-panel border-[#3FB892] px-3 py-2 flex items-center gap-2 text-xs font-pixel text-[#3FB892]"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{completionToast}</span>
              </div>
            )}

            {/* Non-intrusive browser storage warning when autosave quota is full or blocked */}
            {storageWarning && (
              <div
                role="status"
                data-testid="storage-warning-banner"
                className="absolute top-24 right-2.5 z-20 pixel-panel border-[#F2B84B] bg-[#1F2433]/95 px-3 py-2 max-w-[360px] flex items-start gap-2 text-[11px] font-mono-ui text-[#F2B84B]"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span className="leading-snug flex-1">{storageWarning}</span>
                <button
                  type="button"
                  onClick={() => setStorageWarning(null)}
                  aria-label="Ocultar aviso de almacenamiento"
                  className="p-0.5 text-[#CFD9E8] hover:text-[#E9EFF7] cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            )}

            {/* Termo water-leak consequence status banner */}
            {waterLeakBanner && currentRoom === 'almacen' && (
              <div
                role="status"
                data-testid={`water-leak-banner-${waterLeakBanner.mode}`}
                className={`absolute bottom-2.5 left-2.5 z-30 pixel-panel px-3 py-2 max-w-[420px] w-[calc(100%-24px)] font-mono-ui text-xs flex items-start gap-2.5 ${
                  waterLeakBanner.mode === 'contained'
                    ? 'border-[#3FB892] bg-[#1F2433]/95'
                    : 'border-[#E85656] bg-[#9E3232]/95'
                }`}
              >
                <Droplets
                  className={`w-4 h-4 mt-0.5 shrink-0 ${
                    waterLeakBanner.mode === 'contained'
                      ? 'text-[#3FB892]'
                      : 'text-[#F2B84B]'
                  }`}
                  aria-hidden="true"
                />
                <div className="flex-1 min-w-0">
                  <div className="font-pixel text-[10px] text-[#E9EFF7]">
                    {waterLeakBanner.headline}
                  </div>
                  <p className="text-[11px] text-[#CFD9E8] mt-0.5 leading-snug">
                    {waterLeakBanner.detail}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setWaterLeakBanner(null)}
                  aria-label="Cerrar resultado de fuga"
                  className="p-0.5 text-[#CFD9E8] hover:text-[#E9EFF7] cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            )}

            {/* Marta's skippable guided initial onboarding (first minute in Almacén) */}
            {!incidentDrill?.active &&
              onboardingStep !== null &&
              (currentRoom === 'almacen' || onboardingStep === 2) &&
              !selectedHotspot &&
              !npcSpeechToast && (
              <aside
                aria-label="Guía inicial de Marta"
                data-testid="marta-onboarding-banner"
                className="absolute bottom-2.5 left-2.5 z-20 pixel-panel border-[#F2B84B] p-2.5 flex items-start gap-3 max-w-[410px] w-[calc(100%-20px)] bg-[#1F2433]/95 fisios-readable font-mono-ui"
              >
                <PixelPortrait character="marta" size={40} />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-pixel text-[10px] text-[#F2B84B]">
                      Marta · Guía rápida ({onboardingStep + 1}/3)
                    </span>
                    <button
                      type="button"
                      data-testid="onboarding-skip-btn"
                      onClick={handleSkipOnboarding}
                      className="text-[10px] text-[#A4B4CC] hover:text-[#E9EFF7] underline cursor-pointer"
                    >
                      Saltar guía
                    </button>
                  </div>
                  <p className="text-[11px] text-[#E9EFF7] leading-snug">
                    {onboardingStep === 0
                      ? 'Empieza en el Almacén: haz clic en el Termo de agua pegado al rack srv-fisios (señalado con pulso).'
                      : onboardingStep === 1
                      ? 'Revisa el riesgo físico del Termo: elige una intervención o pulsa «Anotar en Dossier».'
                      : 'Evidencia anotada. Abre el Dossier arriba para revisar las 14 situaciones de la clínica.'}
                  </p>
                  <div className="flex items-center gap-2 pt-0.5">
                    {onboardingStep === 0 && (
                      <button
                        type="button"
                        onClick={() => handleJumpToHotspot('almacen', 'termo')}
                        className="pixel-btn px-2 py-1 bg-[#F2B84B] text-[#171923] font-pixel text-[9.5px] cursor-pointer"
                      >
                        Ver Termo
                      </button>
                    )}
                    {onboardingStep === 2 && (
                      <button
                        type="button"
                        onClick={() => {
                          markOnboardingDismissed(true);
                          setOnboardingStep(null);
                          setActivePanel('dossier');
                        }}
                        className="pixel-btn px-2 py-1 bg-[#3FB892] text-[#171923] font-pixel text-[9.5px] cursor-pointer"
                      >
                        Abrir Dossier
                      </button>
                    )}
                  </div>
                </div>
              </aside>
            )}

            {/* In-room NPC contextual speech bubble (patients or locked review quiz hint) */}
            {npcSpeechToast && !selectedHotspot && (
              <div
                role="status"
                data-testid="npc-speech-toast"
                className="absolute bottom-2.5 left-2.5 z-20 pixel-panel border-[#3FB892] p-2.5 flex items-start gap-3 max-w-[380px] w-[calc(100%-20px)] bg-[#1F2433]/95 fisios-readable font-mono-ui"
              >
                {npcSpeechToast.character && (
                  <PixelPortrait character={npcSpeechToast.character} size={40} />
                )}
                <div className="min-w-0 flex-1">
                  <div className="font-pixel text-[10px] text-[#3FB892]">
                    {npcSpeechToast.speaker} · {npcSpeechToast.role}
                  </div>
                  <p className="text-[11px] text-[#E9EFF7] leading-snug mt-0.5">
                    {npcSpeechToast.text}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setNpcSpeechToast(null)}
                  aria-label="Cerrar mensaje"
                  className="p-0.5 text-[#A4B4CC] hover:text-[#E9EFF7] cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            )}

            {/* Discrete in-room review dialogue notification with 32x32 pixel portrait */}
            {pendingRoomDialogue &&
              !selectedHotspot &&
              !npcSpeechToast &&
              !(onboardingStep !== null && (currentRoom === 'almacen' || onboardingStep === 2)) && (
              <div
                data-testid={`room-dialogue-notice-${pendingRoomDialogue.id}`}
                className="absolute bottom-2.5 left-2.5 z-20 pixel-panel border-[#3FB892] p-2.5 flex items-center gap-3 max-w-[330px] bg-[#1F2433]/95 fisios-readable"
              >
                <PixelPortrait character={pendingRoomDialogue.character} size={40} />
                <div className="min-w-0 flex-1 font-mono-ui">
                  <div className="font-pixel text-[10px] text-[#3FB892] truncate">
                    {pendingRoomDialogue.speakerName}
                  </div>
                  <p className="text-[11px] text-[#CFD9E8] leading-snug mt-0.5">
                    {pendingRoomDialogue.teaser}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    setActiveDialogueId(pendingRoomDialogue.id);
                  }}
                  className="pixel-btn inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#3FB892] text-[#171923] hover:bg-[#E9EFF7] font-pixel text-[10px] shrink-0 cursor-pointer"
                >
                  <MessageSquare className="w-3 h-3" aria-hidden="true" />
                  <span>Hablar</span>
                </button>
              </div>
            )}

            {/* Floating Inspection Card when clicking a room hotspot */}
            {selectedHotspot && (
              <div className="absolute bottom-2.5 right-2.5 left-2.5 sm:left-auto z-20 flex justify-end fisios-readable">
                <InspectionCard
                  hotspot={selectedHotspot}
                  state={state}
                  onClose={() => setSelectedHotspot(null)}
                  onAuditFinding={handleAuditFinding}
                  onSubmitExamIntervention={handleSubmitExamIntervention}
                  onPhysicalAction={handlePhysicalAction}
                  onTermoIntervention={handleTermoIntervention}
                  onJumpToPanel={handleJumpToPanel}
                />
              </div>
            )}
          </div>

          {/* Bottom Room Navigation & Always-Accessible Hotspot Selector Strip */}
          <footer className="bg-[#171923] border-t-2 border-[#3D4862] px-2.5 sm:px-3 py-1.5 space-y-1.5 shrink-0 z-20">
            {/* 5 Rooms Tabs + Simulate Workday */}
            <nav
              aria-label="Salas de la clínica Fisios"
              className="flex items-center md:flex-wrap gap-1.5 overflow-x-auto md:overflow-x-visible fisios-scroll pb-0.5"
            >
              {ROOMS.map((room, idx) => {
                const isCurrent = room.id === currentRoom;
                const pendingInRoom = state.findings.filter(
                  (f) => f.room === room.id && f.status === 'pendiente'
                ).length;
                const hasDialogue = Boolean(getPendingRoomDialogue(state, room.id));
                const roomUnderAttack =
                  (room.id === 'espera' && state.rj45IntruderActive) ||
                  (room.id === 'almacen' && state.blackoutActive);

                return (
                  <button
                    key={room.id}
                    type="button"
                    onClick={() => handleRoomChange(room.id)}
                    aria-current={isCurrent ? 'page' : undefined}
                    className={`pixel-btn fisios-readable-chip px-2 sm:px-2.5 py-1 text-[10.5px] font-pixel whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1 ${
                      isCurrent
                        ? 'bg-[#3FB892] text-[#171923] border-[#E9EFF7]'
                        : roomUnderAttack
                        ? 'bg-[#9E3232] text-[#E9EFF7] border-[#F2B84B]'
                        : 'bg-[#2B3347] text-[#CFD9E8] hover:bg-[#3D4862]'
                    }`}
                  >
                    <span>
                      {idx + 1}. {room.shortName}
                    </span>
                    {pendingInRoom > 0 && (
                      <span
                        className={`font-mono-ui text-[10px] ${
                          isCurrent ? 'text-[#171923] font-bold' : 'text-[#F2B84B]'
                        }`}
                      >
                        ({pendingInRoom})
                      </span>
                    )}
                    {hasDialogue && (
                      <span
                        title="Diálogo de repaso disponible"
                        className={`w-2 h-2 inline-block ${
                          isCurrent ? 'bg-[#171923]' : 'bg-[#3FB892]'
                        }`}
                        aria-label="Diálogo disponible"
                      />
                    )}
                  </button>
                );
              })}

              {/* Interactive clinic workday stress-test button */}
              <button
                type="button"
                onClick={handleTriggerClinicEvent}
                disabled={Boolean(incidentDrill?.active)}
                data-testid="simulate-workday-btn"
                title="Simula una jornada real en la clínica para comprobar si tus defensas aguantan"
                className="pixel-btn inline-flex items-center gap-1 px-2 py-1 bg-[#1F2433] border-[#C77D26] text-[#F2B84B] hover:bg-[#2B3347] disabled:opacity-45 font-pixel text-[10px] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Zap className="w-3 h-3" aria-hidden="true" />
                <span>Simular jornada</span>
              </button>

              {/* Post-campaign / anytime Timed Incident Response Drill selector */}
              {!incidentDrill?.active && (
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    setDrillPickerOpen(true);
                  }}
                  data-testid="start-incident-drill-btn"
                  title="Elige entre 3 simulacros contrarreloj (Intrusión, Ransomware o Fuga de datos) en entorno aislado"
                  className="pixel-btn inline-flex items-center gap-1 px-2 py-1 bg-[#3A1922] border-[#E85656] text-[#F2B84B] hover:bg-[#522230] font-pixel text-[10px] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Siren className="w-3 h-3" aria-hidden="true" />
                  <span>Simulacros (3)</span>
                </button>
              )}
            </nav>

            {/* Always-accessible room-object inspector shortcuts (visible on mobile, tablet, desktop & Split View) */}
            <div
              data-testid="room-objects-strip"
              className="flex items-center md:flex-wrap gap-1.5 text-[11px] font-mono-ui text-[#A4B4CC] overflow-x-auto md:overflow-x-visible fisios-scroll"
            >
              <Eye className="w-3.5 h-3.5 text-[#798AA8] shrink-0" aria-hidden="true" />
              <span className="text-[#798AA8] shrink-0">Objetos:</span>
              {activeRoomDef.hotspots.map((h) => {
                const resolved = h.isResolved ? h.isResolved(state) : false;
                return (
                  <button
                    key={h.id}
                    type="button"
                    data-testid={`object-chip-${h.id}`}
                    onClick={() => handleSelectHotspot(h)}
                    className={`fisios-readable-chip px-1.5 py-0.5 border text-[10.5px] whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      selectedHotspot?.id === h.id
                        ? 'border-[#3FB892] bg-[#2B3347] text-[#E9EFF7]'
                        : resolved
                        ? 'border-[#2A6B5C] text-[#3FB892] hover:bg-[#2B3347]'
                        : 'border-[#3D4862] text-[#CFD9E8] hover:border-[#F2B84B] hover:text-[#F2B84B]'
                    }`}
                  >
                    {h.label}
                  </button>
                );
              })}
            </div>
          </footer>
        </div>

        {/* Right Tool Panel: Persistent mount for V1-Terminal (never loses session!), desktop resizable, mobile full-width overlay with "Volver a la sala" */}
        <div
          style={isDesktop && activePanel ? { width: `${desktopPanelWidth}px` } : undefined}
          className={
            activePanel
              ? isDesktop
                ? 'relative h-full shrink-0 z-30 flex fisios-readable'
                : 'fixed inset-0 top-12 z-40 flex flex-col bg-[#1F2433] fisios-readable'
              : 'hidden'
          }
        >
          {/* Desktop Draggable Resize Divider */}
          {isDesktop && activePanel && (
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Redimensionar panel de herramientas"
              data-testid="panel-resize-handle"
              onPointerDown={handleStartPanelResize}
              title="Arrastra para ajustar el ancho del panel"
              className="w-2 -ml-1 h-full cursor-col-resize z-40 flex items-center justify-center group shrink-0 bg-transparent hover:bg-[#3FB892]/25"
            >
              <div className="w-0.5 h-10 bg-[#3D4862] group-hover:bg-[#3FB892]" />
            </div>
          )}

          {/* Mobile fixed "Volver a la sala" bar (< md) */}
          {!isDesktop && activePanel && (
            <div
              data-testid="mobile-panel-backbar"
              className="px-3 py-2 bg-[#171923] border-b-2 border-[#3D4862] flex items-center justify-between gap-2 shrink-0"
            >
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setActivePanel(null);
                }}
                data-testid="mobile-back-to-room"
                className="pixel-btn inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#2B3347] text-[#E9EFF7] hover:bg-[#3D4862] font-pixel text-[10.5px] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-[#3FB892]" aria-hidden="true" />
                <span>Volver a {activeRoomDef.shortName}</span>
              </button>
              <span className="font-pixel text-[10.5px] text-[#3FB892] truncate">
                {panelTitleLabel[activePanel]}
              </span>
            </div>
          )}

          <div className="flex-1 min-w-0 min-h-0 h-full overflow-hidden">
            {/* Persistent V1-Terminal: stays mounted while playing so scrollback, history, split session & journalctl -f survive panel switches */}
            <div className={activePanel === 'terminal' ? 'w-full h-full' : 'hidden'}>
              <TerminalWindow
                key={terminalResetKey}
                state={state}
                onStateChange={applyStateUpdate}
                onClose={() => setActivePanel(null)}
                onOfferSnapshot={() => setActivePanel('snapshots')}
                prefillCommand={prefillCommand}
                onConsumePrefill={() => setPrefillCommand(null)}
                splitView={terminalSplit}
                onSplitChange={setTerminalSplit}
              />
            </div>

            {activePanel === 'snapshots' && (
              <SnapshotModal
                state={state}
                snapshots={snapshots}
                sudoBroken={sudoBroken}
                onCreateSnapshot={handleCreateSnapshot}
                onRestoreSnapshot={handleRestoreSnapshot}
                onDeleteSnapshot={handleDeleteSnapshot}
                onClose={() => setActivePanel(null)}
              />
            )}

            {activePanel === 'dossier' && (
              <DossierModal
                state={state}
                onStateChange={applyStateUpdate}
                onNavigateRoom={handleJumpToHotspot}
                onOpenTerminal={() => {
                  soundFx.playClick();
                  setActivePanel('terminal');
                  setSelectedHotspot(null);
                }}
                onOpenDialogue={(dialogueId) => {
                  soundFx.playClick();
                  setActiveDialogueId(dialogueId);
                }}
                onClose={() => setActivePanel(null)}
              />
            )}

            {activePanel === 'budget' && (
              <BudgetModal
                state={state}
                onStateChange={applyStateUpdate}
                onClose={() => setActivePanel(null)}
              />
            )}
          </div>
        </div>
      </div>

      {/* Review Dialogue Modal with 32x32 procedural portrait */}
      {activeDialogue && (
        <div className="fisios-readable">
          <DialogueModal
            dialogue={activeDialogue}
            state={state}
            onStateChange={applyStateUpdate}
            onClose={() => setActiveDialogueId(null)}
          />
        </div>
      )}

      {/* 3-Scenario Timed Incident Drill Selector Modal */}
      {drillPickerOpen && (
        <div className="fisios-readable">
          <DrillPickerModal
            records={state.incidentDrillRecords}
            onSelectScenario={handleStartDrill}
            onClose={() => setDrillPickerOpen(false)}
          />
        </div>
      )}

      {/* Retro A4 Shareable Audit Report Modal (accessible anytime & on victory) */}
      {(reportOpen || phase === 'victory') && (
        <div className="fisios-readable">
          <AuditReportModal
            state={state}
            onUpdateStudentName={handleUpdateStudentName}
            onClose={() => {
              setReportOpen(false);
              if (phase === 'victory') {
                setVictoryDismissed(true);
                setPhase('playing');
              }
            }}
            onStartNew={handleStartNew}
            onLaunchBandit={() => {
              soundFx.playClick();
              setReportOpen(false);
              setVictoryDismissed(true);
              setPhase('playing');
              setActivePanel('terminal');
              setPrefillCommand('su - nivel0');
            }}
            onLaunchDrill={() => {
              soundFx.playClick();
              setReportOpen(false);
              setVictoryDismissed(true);
              setPhase('playing');
              setDrillPickerOpen(true);
            }}
          />
        </div>
      )}
    </div>
  );
}
