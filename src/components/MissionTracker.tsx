import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Clock,
  FileText,
  HelpCircle,
  Lightbulb,
  Lock,
  Terminal,
  Wrench,
} from 'lucide-react';
import {
  formatCountdown,
  getMissionHintTier,
  getNextHintAvailability,
  HintSessionState,
  loadHintSession,
  saveHintSession,
  unlockNextHintTierInSession,
} from '../engine/hints';
import { CAMPAIGN_MISSIONS, getMissionSummary } from '../engine/missions';
import { getRoomById } from '../game/rooms';
import { MissionActionTarget, RoomId, VirtualState } from '../types/game';

interface MissionTrackerProps {
  state: VirtualState;
  collapsed?: boolean;
  onCollapsedChange?: (next: boolean) => void;
  onNavigateRoom: (room: RoomId) => void;
  onPrimaryAction: (target: MissionActionTarget, room: RoomId) => void;
  onHintUnlocked: () => void;
  onOpenReport: () => void;
}

const ACT_LABELS: Record<1 | 2 | 3, string> = {
  1: 'Acto 1 · Puesto V1, permisos y cuentas',
  2: 'Acto 2 · Servicios, logs y puertos',
  3: 'Acto 3 · Auditoría física y presupuesto',
};

export default function MissionTracker({
  state,
  collapsed: controlledCollapsed,
  onCollapsedChange,
  onNavigateRoom,
  onPrimaryAction,
  onHintUnlocked,
  onOpenReport,
}: MissionTrackerProps) {
  const [internalCollapsed, setInternalCollapsed] = useState(false);
  const collapsed =
    controlledCollapsed !== undefined ? controlledCollapsed : internalCollapsed;
  const setCollapsed = (updater: boolean | ((v: boolean) => boolean)) => {
    const next = typeof updater === 'function' ? updater(collapsed) : updater;
    if (onCollapsedChange) onCollapsedChange(next);
    else setInternalCollapsed(next);
  };
  const [expandedList, setExpandedList] = useState(false);
  const [expandedActs, setExpandedActs] = useState<Record<1 | 2 | 3, boolean>>({
    1: true,
    2: true,
    3: true,
  });
  const [showHintsPanel, setShowHintsPanel] = useState(false);
  const [hintSession, setHintSession] = useState<HintSessionState>(() =>
    loadHintSession()
  );
  const [nowMs, setNowMs] = useState(() => Date.now());

  const {
    completedIds,
    requiredDone,
    requiredTotal,
    currentAct,
    actProgress,
    activeMission,
  } = getMissionSummary(state);
  const examMode = Boolean(state.examMode);
  const currentActStats = actProgress[currentAct];

  // Refresh countdown clock every second only while visible & needed
  useEffect(() => {
    if (examMode || hintSession.practiceMode || collapsed) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [examMode, hintSession.practiceMode, collapsed]);

  // Collapse hint reveal when moving to a new active mission
  useEffect(() => {
    setShowHintsPanel(false);
  }, [activeMission?.id]);

  const currentTier = activeMission
    ? getMissionHintTier(hintSession, activeMission.id)
    : 0;

  const nextAvail = activeMission
    ? getNextHintAvailability(hintSession, activeMission.id, examMode, nowMs)
    : null;

  const handleUnlockNextTier = () => {
    if (!activeMission || !nextAvail || !nextAvail.canUnlock || examMode) return;
    const { nextSession, newlyUnlocked } = unlockNextHintTierInSession(
      hintSession,
      activeMission.id,
      Date.now()
    );
    setHintSession(nextSession);
    setShowHintsPanel(true);
    if (newlyUnlocked) {
      onHintUnlocked();
    }
  };

  const handleTogglePractice = () => {
    const next: HintSessionState = {
      ...hintSession,
      practiceMode: !hintSession.practiceMode,
    };
    saveHintSession(next);
    setHintSession(next);
  };

  const toggleActSection = (act: 1 | 2 | 3) => {
    setExpandedActs((prev) => ({ ...prev, [act]: !prev[act] }));
  };

  const nextTierLabel =
    nextAvail?.nextTier === 1
      ? 'Nivel 1 · Pregunta orientativa'
      : nextAvail?.nextTier === 2
      ? 'Nivel 2 · Comando / herramienta'
      : 'Nivel 3 · Solución completa';

  return (
    <aside
      aria-label="Tarea actual de auditoría"
      className="pixel-panel w-[252px] sm:w-[274px] text-[#E9EFF7] font-mono-ui text-xs select-none"
      data-testid="mission-tracker"
    >
      {/* Compact Header with separate Act & Total progress counters */}
      <div className="px-2.5 py-2 bg-[#171923] border-b border-[#3D4862] flex items-center justify-between gap-1.5">
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          aria-expanded={!collapsed}
          data-testid="mission-progress-header"
          className="font-pixel text-[9.5px] text-[#3FB892] hover:text-[#E9EFF7] cursor-pointer text-left truncate"
          title={`Acto ${currentAct}: ${currentActStats.done}/${currentActStats.total} · Total: ${requiredDone}/${requiredTotal}`}
        >
          Acto {currentAct}: {currentActStats.done}/{currentActStats.total} · Total: {requiredDone}/{requiredTotal}
        </button>
        <div className="flex items-center gap-1.5 shrink-0">
          {!collapsed && (
            <button
              type="button"
              onClick={() => setExpandedList((v) => !v)}
              aria-expanded={expandedList}
              data-testid="mission-steps-toggle"
              aria-label={
                expandedList
                  ? 'Ocultar lista de pasos de los 3 actos'
                  : 'Ver pasos de los 3 actos'
              }
              className="inline-flex items-center gap-0.5 text-[10px] text-[#A4B4CC] hover:text-[#E9EFF7] cursor-pointer"
            >
              <span>Pasos</span>
              {expandedList ? (
                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? 'Expandir objetivo' : 'Plegar objetivo'}
            className="text-[11px] text-[#798AA8] hover:text-[#E9EFF7] cursor-pointer px-1"
          >
            {collapsed ? '+' : '−'}
          </button>
        </div>
      </div>

      {/* Focused Single-Task Body */}
      {!collapsed && (
        <>
          {activeMission && nextAvail ? (
            <div className="p-2.5 space-y-2">
              {/* Step title + concise Level-0 goal (zero command spoilers) */}
              <div>
                <div className="font-pixel text-[10.5px] text-[#E9EFF7] leading-snug">
                  {activeMission.title}
                </div>
                <p
                  data-testid="mission-objective-text"
                  className="text-[11px] text-[#CFD9E8] leading-relaxed mt-1"
                >
                  {activeMission.description}
                </p>
              </div>

              {/* Verifiable sub-checkboxes for composite missions */}
              {activeMission.subSteps && activeMission.subSteps.length > 0 && (
                <ul
                  data-testid="mission-substeps"
                  className="bg-[#171923] border border-[#2B3347] px-2 py-1.5 space-y-1 text-[10.5px]"
                >
                  {activeMission.subSteps.map((st) => {
                    const done = st.check(state);
                    return (
                      <li
                        key={st.id}
                        className={`flex items-start gap-1.5 leading-snug ${
                          done ? 'text-[#3FB892]' : 'text-[#A4B4CC]'
                        }`}
                      >
                        {done ? (
                          <CheckCircle2
                            className="w-3 h-3 text-[#3FB892] shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                        ) : (
                          <Circle
                            className="w-3 h-3 text-[#556482] shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                        )}
                        <span className={done ? 'line-through opacity-80' : ''}>
                          {st.label}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}

              {/* Single direct CTA for "Now do this" */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onPrimaryAction(
                      activeMission.actionTarget,
                      activeMission.recommendedRoom
                    )
                  }
                  data-testid="mission-primary-cta"
                  className="pixel-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#3FB892] text-[#171923] hover:bg-[#E9EFF7] font-pixel text-[10px] cursor-pointer shrink-0"
                >
                  <span>{activeMission.actionLabel}</span>
                  <ArrowRight className="w-3 h-3" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => onNavigateRoom(activeMission.recommendedRoom)}
                  className="text-[10.5px] text-[#A4B4CC] hover:text-[#3FB892] cursor-pointer whitespace-nowrap"
                >
                  Sala: {getRoomById(activeMission.recommendedRoom).shortName}
                </button>
              </div>

              {/* Progressive 3-Level On-Demand Hint Strip (N1 Pregunta -> N2 Herramienta -> N3 Solución) */}
              <div className="pt-2 border-t border-[#2B3347] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  {examMode ? (
                    <span
                      className="inline-flex items-center gap-1 text-[10.5px] text-[#F2B84B]"
                      data-testid="hint-exam-locked"
                    >
                      <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>Sin pistas (Examen)</span>
                    </span>
                  ) : currentTier === 0 ? (
                    <button
                      type="button"
                      onClick={handleUnlockNextTier}
                      data-testid="hint-toggle-btn"
                      className="inline-flex items-center gap-1 text-[10.5px] text-[#F2B84B] hover:underline cursor-pointer"
                    >
                      <Lightbulb className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Nivel 1 · Pista orientativa</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowHintsPanel((v) => !v)}
                      aria-expanded={showHintsPanel}
                      data-testid="hint-toggle-btn"
                      className="inline-flex items-center gap-1 text-[10.5px] text-[#F2B84B] hover:underline cursor-pointer"
                    >
                      <Lightbulb className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        {showHintsPanel
                          ? `Ocultar pistas (N${currentTier}/3)`
                          : `Ver pistas (N${currentTier}/3)`}
                      </span>
                    </button>
                  )}

                  {!examMode && (
                    <label
                      className="inline-flex items-center gap-1 text-[10px] text-[#798AA8] hover:text-[#CFD9E8] cursor-pointer shrink-0"
                      title="En modo práctica los 3 niveles de pista se desbloquean a demanda al instante"
                    >
                      <input
                        type="checkbox"
                        checked={hintSession.practiceMode}
                        onChange={handleTogglePractice}
                        data-testid="practice-mode-toggle"
                        className="w-3 h-3 accent-[#3FB892] cursor-pointer"
                      />
                      <span>Práctica</span>
                    </label>
                  )}
                </div>

                {/* Revealed 3-Level Progressive Hints */}
                {showHintsPanel && !examMode && currentTier >= 1 && (
                  <div
                    data-testid="mission-hint-box"
                    className="space-y-2 bg-[#171923] border border-[#C77D26] p-2 text-[10.5px]"
                  >
                    {/* Level 1: Guiding question */}
                    <div
                      data-testid="mission-hint-question"
                      className="text-[#F2B84B] leading-relaxed"
                    >
                      <strong className="font-pixel text-[9px] uppercase flex items-center gap-1 mb-0.5 text-[#E9EFF7]">
                        <HelpCircle className="w-3 h-3 text-[#F2B84B]" aria-hidden="true" />
                        <span>Nivel 1 · Pregunta orientativa</span>
                      </strong>
                      {activeMission.hintQuestion}
                    </div>

                    {/* Level 2: Tool / command family */}
                    {currentTier >= 2 && (
                      <div
                        data-testid="mission-hint-tool"
                        className="pt-1.5 border-t border-[#2B3347] text-[#CFD9E8] leading-relaxed"
                      >
                        <strong className="font-pixel text-[9px] uppercase flex items-center gap-1 mb-0.5 text-[#E9EFF7]">
                          <Wrench className="w-3 h-3 text-[#3FB892]" aria-hidden="true" />
                          <span>Nivel 2 · Herramienta / comando</span>
                        </strong>
                        {activeMission.hintTool}
                      </div>
                    )}

                    {/* Level 3: Full solution */}
                    {currentTier >= 3 && (
                      <div
                        data-testid="mission-hint-command"
                        className="pt-1.5 border-t border-[#2B3347] text-[#3FB892] leading-relaxed break-words"
                      >
                        <strong className="font-pixel text-[9px] uppercase flex items-center gap-1 mb-0.5 text-[#E9EFF7]">
                          <Terminal className="w-3 h-3 text-[#3FB892]" aria-hidden="true" />
                          <span>Nivel 3 · Solución completa</span>
                        </strong>
                        <code>{activeMission.hintCommand}</code>
                      </div>
                    )}

                    {/* Next tier escalation CTA */}
                    {currentTier < 3 && nextAvail.nextTier && (
                      <div className="pt-1.5 border-t border-[#2B3347]">
                        {nextAvail.reason === 'cooldown' ? (
                          <span
                            data-testid="hint-next-cooldown"
                            className="inline-flex items-center gap-1 text-[10px] text-[#A4B4CC]"
                          >
                            <Clock className="w-3 h-3 text-[#F2B84B]" aria-hidden="true" />
                            <span>
                              Nivel {nextAvail.nextTier} en{' '}
                              {formatCountdown(nextAvail.remainingSeconds)}
                            </span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={handleUnlockNextTier}
                            data-testid={`hint-tier${nextAvail.nextTier}-btn`}
                            className="inline-flex items-center gap-1 text-[10.5px] text-[#3FB892] hover:underline cursor-pointer"
                          >
                            <Terminal className="w-3 h-3" aria-hidden="true" />
                            <span>{nextTierLabel}</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="p-3 space-y-2">
              <div className="text-[#3FB892] font-pixel text-[11px]">
                ¡Auditoría N0 completada!
              </div>
              <p className="text-[11px] text-[#A4B4CC] leading-relaxed">
                Entrega tu informe final o entra al Reto Local con{' '}
                <code className="text-[#3FB892]">su - nivel0</code>.
              </p>
              <button
                type="button"
                onClick={onOpenReport}
                className="pixel-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#3FB892] text-[#171923] font-pixel text-[10px] cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Abrir Informe A4</span>
              </button>
            </div>
          )}

          {/* Expandable 3-Act Steps Checklist */}
          {expandedList && (
            <div
              data-testid="mission-all-acts-list"
              className="max-h-60 overflow-y-auto border-t border-[#3D4862] bg-[#171923] fisios-scroll"
            >
              {([1, 2, 3] as const).map((act) => {
                const missionsInAct = CAMPAIGN_MISSIONS.filter((m) => m.act === act);
                const stats = actProgress[act];
                const isOpen = expandedActs[act];
                return (
                  <div key={act} className="border-b border-[#2B3347] last:border-b-0">
                    <button
                      type="button"
                      onClick={() => toggleActSection(act)}
                      aria-expanded={isOpen}
                      className="w-full px-2.5 py-1.5 bg-[#1F2433] hover:bg-[#2B3347] flex items-center justify-between gap-2 text-left cursor-pointer"
                    >
                      <span className="font-pixel text-[9px] text-[#3FB892] truncate">
                        {ACT_LABELS[act]}
                      </span>
                      <span className="text-[10px] text-[#A4B4CC] shrink-0">
                        {stats.done}/{stats.total} {isOpen ? '▾' : '▸'}
                      </span>
                    </button>
                    {isOpen && (
                      <div className="divide-y divide-[#2B3347]/60">
                        {missionsInAct.map((m) => {
                          const done = completedIds.has(m.id);
                          const isCurrent = activeMission?.id === m.id;
                          return (
                            <div
                              key={m.id}
                              className={`px-3 py-1.5 flex items-start gap-1.5 text-[10.5px] ${
                                isCurrent ? 'bg-[#2B3347]/40' : ''
                              }`}
                            >
                              {done ? (
                                <CheckCircle2
                                  className="w-3.5 h-3.5 text-[#3FB892] shrink-0 mt-0.5"
                                  aria-hidden="true"
                                />
                              ) : (
                                <Circle
                                  className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                                    isCurrent ? 'text-[#F2B84B]' : 'text-[#556482]'
                                  }`}
                                  aria-hidden="true"
                                />
                              )}
                              <span
                                className={
                                  done
                                    ? 'text-[#798AA8] line-through'
                                    : isCurrent
                                    ? 'text-[#E9EFF7] font-semibold'
                                    : 'text-[#CFD9E8]'
                                }
                              >
                                {m.title}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </aside>
  );
}
