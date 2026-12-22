import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Eye, MessageSquare } from 'lucide-react';
import AuditReportModal from './components/AuditReportModal';
import BudgetModal from './components/BudgetModal';
import DialogueModal from './components/DialogueModal';
import DossierModal from './components/DossierModal';
import HudBar, { ActivePanel } from './components/HudBar';
import InspectionCard from './components/InspectionCard';
import MissionTracker from './components/MissionTracker';
import PixelPortrait from './components/PixelPortrait';
import RoomCanvas from './components/RoomCanvas';
import SnapshotModal from './components/SnapshotModal';
import TerminalWindow from './components/TerminalWindow';
import TitleScreen from './components/TitleScreen';
import {
  computeAuditIndex,
  getDialogueById,
  getPendingRoomDialogue,
  ReviewDialogueDef,
} from './data/dialogues';
import { createInitialState } from './data/seedData';
import { resetHintSession } from './engine/hints';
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
import { getRoomById, HotspotDef, ROOMS } from './game/rooms';
import { soundFx } from './game/sound';
import { RoomId, SnapshotRecord, VirtualState } from './types/game';

type AppPhase = 'title' | 'playing' | 'victory';

export default function App() {
  const savedOnBoot = useMemo(() => loadAutosave(), []);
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
  const [currentRoom, setCurrentRoom] = useState<RoomId>('almacen');
  const [activePanel, setActivePanel] = useState<ActivePanel>(null);
  const [selectedHotspot, setSelectedHotspot] = useState<HotspotDef | null>(null);
  const [prefillCommand, setPrefillCommand] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [completionToast, setCompletionToast] = useState<string | null>(null);
  const [victoryDismissed, setVictoryDismissed] = useState(false);
  const [activeDialogueId, setActiveDialogueId] = useState<
    ReviewDialogueDef['id'] | null
  >(null);
  const [terminalSplit, setTerminalSplit] = useState(false);
  const [hintSessionVersion, setHintSessionVersion] = useState(0);

  const prevCompletedCountRef = useRef<number>(0);
  const prevSudoBrokenRef = useRef<boolean>(false);

  const missionSummary = useMemo(() => getMissionSummary(state), [state]);
  const sudoBroken = useMemo(() => isKaliSudoBroken(state), [state]);
  const auditedCount = useMemo(
    () => state.findings.filter((f) => f.status !== 'pendiente').length,
    [state.findings]
  );
  const auditIndex = useMemo(() => computeAuditIndex(state), [state]);
  const pendingRoomDialogue = useMemo(
    () => getPendingRoomDialogue(state, currentRoom),
    [state, currentRoom]
  );
  const activeDialogue = useMemo(
    () => (activeDialogueId ? getDialogueById(activeDialogueId) ?? null : null),
    [activeDialogueId]
  );

  // Mirror state machine to document.body.dataset.state
  useEffect(() => {
    document.body.dataset.state = phase === 'victory' ? 'gameover' : phase;
  }, [phase]);

  // Autosave whenever virtual state updates while playing
  useEffect(() => {
    if (phase === 'playing') {
      saveAutosave(state);
    }
  }, [phase, state]);

  // Detect mission step completion & play chiptune fanfare + transient verification toast
  useEffect(() => {
    const count = missionSummary.completedIds.size;
    if (phase === 'playing' && count > prevCompletedCountRef.current) {
      soundFx.playMissionFanfare();
      setCompletionToast(
        `Paso verificado automáticamente (${missionSummary.requiredDone}/${missionSummary.requiredTotal})`
      );
      const t = window.setTimeout(() => setCompletionToast(null), 4200);
      prevCompletedCountRef.current = count;
      return () => window.clearTimeout(t);
    }
    prevCompletedCountRef.current = count;
  }, [
    missionSummary.completedIds.size,
    missionSummary.requiredDone,
    missionSummary.requiredTotal,
    phase,
  ]);

  // Play denied alert when kali loses sudo membership
  useEffect(() => {
    if (phase === 'playing' && sudoBroken && !prevSudoBrokenRef.current) {
      soundFx.playDenied();
    }
    prevSudoBrokenRef.current = sudoBroken;
  }, [phase, sudoBroken]);

  // Show victory screen once all required missions complete
  useEffect(() => {
    if (phase === 'playing' && missionSummary.allRequiredComplete && !victoryDismissed) {
      setPhase('victory');
    }
  }, [missionSummary.allRequiredComplete, phase, victoryDismissed]);

  const applyStateUpdate = useCallback((rawNext: VirtualState) => {
    const synced = syncFindingsFromState(rawNext);
    setState(synced);
  }, []);

  const handleStartNew = useCallback((examMode = false) => {
    const fresh = createInitialState(examMode);
    clearAutosave();
    resetHintSession();
    setHintSessionVersion((v) => v + 1);
    setState(fresh);
    setSnapshots(ensureInitialSnapshot(fresh));
    setCurrentRoom('almacen');
    setActivePanel(null);
    setTerminalSplit(false);
    setSelectedHotspot(null);
    setActiveDialogueId(null);
    setVictoryDismissed(false);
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

  const handleRoomChange = useCallback((roomId: RoomId) => {
    if (roomId === currentRoom) return;
    soundFx.playRoomSwitch();
    setCurrentRoom(roomId);
    setSelectedHotspot(null);
    setState((prev) => {
      if (prev.visitedRooms.includes(roomId)) return prev;
      return { ...prev, visitedRooms: [...prev.visitedRooms, roomId] };
    });
  }, [currentRoom]);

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
      }
      applyStateUpdate(next);
    },
    [applyStateUpdate, state]
  );

  const handlePhysicalAction = useCallback(
    (action: 'toggle_rj45' | 'close_window' | 'remove_postit' | 'segment_wifi') => {
      const next = cloneState(state);
      if (action === 'toggle_rj45') {
        next.flags.rj45Disabled = !next.flags.rj45Disabled;
        const f = next.findings.find((item) => item.id === 4);
        if (f) f.status = next.flags.rj45Disabled ? 'corregido' : 'auditado';
      } else if (action === 'close_window') {
        next.flags.windowClosed = true;
      } else if (action === 'remove_postit') {
        next.flags.postitRemoved = true;
      } else if (action === 'segment_wifi') {
        next.flags.wifiSegmented = true;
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

  const handleCreateSnapshot = useCallback(
    (name: string, description: string) => {
      const next = cloneState(state);
      next.snapshotsUsed = (next.snapshotsUsed ?? 0) + 1;
      if (
        name.toLowerCase().includes('nivelacion-a05') ||
        name.toLowerCase().includes('a05')
      ) {
        next.flags.snapshotNivelacionSaved = true;
      }
      const updated = saveSnapshot(name, description, next);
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
      applyStateUpdate(restored);
    },
    [applyStateUpdate, state.examMode, state.hintsUsed, state.snapshotsUsed]
  );

  const handleDeleteSnapshot = useCallback((id: string) => {
    setSnapshots(deleteSnapshot(id));
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      soundFx.muted = !prev;
      return !prev;
    });
  }, []);

  if (phase === 'title') {
    return (
      <TitleScreen
        previewState={state}
        hasSavedGame={Boolean(savedOnBoot)}
        onStartNew={handleStartNew}
        onContinue={handleContinue}
      />
    );
  }

  const activeRoomDef = getRoomById(currentRoom);

  return (
    <div className="w-full h-full flex flex-col bg-[#171923] overflow-hidden">
      {/* Compact fixed Top HUD */}
      <HudBar
        currentRoom={currentRoom}
        currentAct={missionSummary.currentAct}
        auditedCount={auditedCount}
        totalFindings={state.findings.length}
        auditIndex={auditIndex}
        examMode={state.examMode}
        activePanel={activePanel}
        onTogglePanel={(p) => {
          soundFx.playClick();
          setActivePanel(p);
          if (p) setSelectedHotspot(null);
        }}
        muted={muted}
        onToggleMute={handleToggleMute}
        sudoBroken={sudoBroken}
      />

      {/* Sudo safety-net contextual bar when kali loses sudo via usermod -G without -a */}
      {sudoBroken && (
        <div
          role="alert"
          className="bg-[#9E3232] border-b-2 border-[#E85656] px-4 py-2 flex items-center justify-between gap-3 text-xs font-mono-ui shrink-0 z-30"
        >
          <div className="flex items-center gap-2 text-[#E9EFF7]">
            <AlertTriangle className="w-4 h-4 text-[#F2B84B] shrink-0" aria-hidden="true" />
            <span>
              <strong>Red de seguridad:</strong> el usuario <code className="underline">kali</code> ya no pertenece al grupo <code className="underline">sudo</code> (efecto de <code>usermod -G</code> sin <code>-a</code>). Restaura una instantánea para continuar.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActivePanel('snapshots')}
            className="pixel-btn px-3 py-1 bg-[#F2B84B] text-[#171923] font-pixel text-[10.5px] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Restaurar instantánea
          </button>
        </div>
      )}

      {/* Main Split Workspace: Isometric Room Canvas (left/center) + Docked Tool Panel (right) */}
      <div className="relative flex-1 flex min-h-0 overflow-hidden">
        {/* Room stage column */}
        <div className="relative flex-1 flex flex-col min-w-0 bg-[#1F2433] overflow-hidden">
          <div className="relative flex-1 min-h-0">
            <RoomCanvas
              roomId={currentRoom}
              state={state}
              selectedHotspotId={selectedHotspot?.id ?? null}
              onSelectHotspot={handleSelectHotspot}
            />

            {/* Top-left collapsible mission objective & hint tracker */}
            <div className="absolute top-3 left-3 z-20 pointer-events-auto">
              <MissionTracker
                currentAct={missionSummary.currentAct}
                activeMission={missionSummary.activeMission}
                completedIds={missionSummary.completedIds}
                requiredDone={missionSummary.requiredDone}
                requiredTotal={missionSummary.requiredTotal}
                examMode={state.examMode}
                hintSessionVersion={hintSessionVersion}
                onHintUnlocked={handleHintUnlocked}
                onOpenReport={() => setPhase('victory')}
                onNavigateRoom={handleRoomChange}
              />
            </div>

            {/* Automatic step verification toast */}
            {completionToast && (
              <div
                role="status"
                className="absolute top-3 right-3 z-20 pixel-panel border-[#3FB892] px-3 py-2 flex items-center gap-2 text-xs font-pixel text-[#3FB892]"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{completionToast}</span>
              </div>
            )}

            {/* Discrete in-room review dialogue notification with 32x32 pixel portrait */}
            {pendingRoomDialogue && (
              <div
                data-testid={`room-dialogue-notice-${pendingRoomDialogue.id}`}
                className="absolute bottom-3 left-3 z-20 pixel-panel border-[#3FB892] p-2.5 flex items-center gap-3 max-w-[330px] bg-[#1F2433]/95"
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
              <div className="absolute bottom-3 right-3 z-20 max-w-[calc(100%-24px)]">
                <InspectionCard
                  hotspot={selectedHotspot}
                  state={state}
                  onClose={() => setSelectedHotspot(null)}
                  onAuditFinding={handleAuditFinding}
                  onPhysicalAction={handlePhysicalAction}
                  onJumpToPanel={handleJumpToPanel}
                />
              </div>
            )}
          </div>

          {/* Bottom Room Navigation & Accessible Hotspot Strip */}
          <footer className="bg-[#171923] border-t-2 border-[#3D4862] px-3 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0 z-20">
            {/* 5 Rooms Tabs */}
            <nav
              aria-label="Salas de la clínica Fisios"
              className="flex flex-wrap items-center gap-1.5"
            >
              {ROOMS.map((room, idx) => {
                const isCurrent = room.id === currentRoom;
                const pendingInRoom = state.findings.filter(
                  (f) => f.room === room.id && f.status === 'pendiente'
                ).length;
                const hasDialogue = Boolean(getPendingRoomDialogue(state, room.id));

                return (
                  <button
                    key={room.id}
                    type="button"
                    onClick={() => handleRoomChange(room.id)}
                    aria-current={isCurrent ? 'page' : undefined}
                    className={`pixel-btn px-2.5 py-1.5 text-[11px] font-pixel whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                      isCurrent
                        ? 'bg-[#3FB892] text-[#171923] border-[#E9EFF7]'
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
            </nav>

            {/* Accessible room-object inspector shortcuts (mirrors canvas hotspots) */}
            {!(activePanel === 'terminal' && terminalSplit) && (
              <div className="hidden xl:flex items-center gap-1.5 text-[11px] font-mono-ui text-[#A4B4CC]">
                <Eye className="w-3.5 h-3.5 text-[#798AA8] shrink-0" aria-hidden="true" />
                <span className="text-[#798AA8]">Objetos:</span>
                {activeRoomDef.hotspots.map((h) => {
                  const resolved = h.isResolved ? h.isResolved(state) : false;
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => handleSelectHotspot(h)}
                      className={`px-1.5 py-0.5 border text-[10.5px] cursor-pointer transition-colors ${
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
            )}
          </footer>
        </div>

        {/* Docked Right Tool Panel (widens smoothly for Split View terminal) */}
        {activePanel && (
          <div
            className={`${
              activePanel === 'terminal' && terminalSplit
                ? 'w-full sm:w-[680px] lg:w-[820px] xl:w-[920px]'
                : 'w-full sm:w-[440px] lg:w-[500px] xl:w-[540px]'
            } h-full shrink-0 z-30 transition-[width] duration-150`}
          >
            {activePanel === 'terminal' && (
              <TerminalWindow
                state={state}
                onStateChange={applyStateUpdate}
                onClose={() => setActivePanel(null)}
                onOfferSnapshot={() => setActivePanel('snapshots')}
                prefillCommand={prefillCommand}
                onConsumePrefill={() => setPrefillCommand(null)}
                splitView={terminalSplit}
                onSplitChange={setTerminalSplit}
              />
            )}

            {activePanel === 'snapshots' && (
              <SnapshotModal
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
                onNavigateRoom={(r) => {
                  handleRoomChange(r);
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
        )}
      </div>

      {/* Review Dialogue Modal with 32x32 procedural portrait */}
      {activeDialogue && (
        <DialogueModal
          dialogue={activeDialogue}
          state={state}
          onStateChange={applyStateUpdate}
          onClose={() => setActiveDialogueId(null)}
        />
      )}

      {/* Retro A4 Final Audit Report Modal */}
      {phase === 'victory' && (
        <AuditReportModal
          state={state}
          onClose={() => {
            setVictoryDismissed(true);
            setPhase('playing');
          }}
          onStartNew={handleStartNew}
          onLaunchBandit={() => {
            soundFx.playClick();
            setVictoryDismissed(true);
            setPhase('playing');
            setActivePanel('terminal');
            setPrefillCommand('su - nivel0');
          }}
        />
      )}
    </div>
  );
}
