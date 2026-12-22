import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Clock,
  FileText,
  Lightbulb,
  Lock,
  MapPin,
} from 'lucide-react';
import {
  formatCountdown,
  getHintAvailability,
  HintSessionState,
  loadHintSession,
  saveHintSession,
  unlockHintInSession,
} from '../engine/hints';
import { CAMPAIGN_MISSIONS } from '../engine/missions';
import { getRoomById } from '../game/rooms';
import { soundFx } from '../game/sound';
import { Mission, RoomId } from '../types/game';

interface MissionTrackerProps {
  currentAct: 1 | 2 | 3;
  activeMission: Mission | null;
  completedIds: Set<string>;
  requiredDone: number;
  requiredTotal: number;
  examMode: boolean;
  hintSessionVersion: number;
  onHintUnlocked: () => void;
  onOpenReport: () => void;
  onNavigateRoom: (room: RoomId) => void;
}

export default function MissionTracker({
  currentAct,
  activeMission,
  completedIds,
  requiredDone,
  requiredTotal,
  examMode,
  hintSessionVersion,
  onHintUnlocked,
  onOpenReport,
  onNavigateRoom,
}: MissionTrackerProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [expandedList, setExpandedList] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [hintSession, setHintSession] = useState<HintSessionState>(() =>
    loadHintSession()
  );
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Reload hint session when starting a fresh audit
  useEffect(() => {
    setHintSession(loadHintSession());
    setNowMs(Date.now());
    setShowHint(false);
  }, [hintSessionVersion]);

  // Collapse hint text when moving to a new mission
  useEffect(() => {
    setShowHint(false);
  }, [activeMission?.id]);

  const availability = activeMission
    ? getHintAvailability(hintSession, activeMission.id, examMode, nowMs)
    : null;

  // Live 1s countdown while waiting for cooldown
  useEffect(() => {
    if (!availability || availability.reason !== 'cooldown') return;
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [availability?.reason]);

  const handleToggleHint = () => {
    if (!activeMission || !availability) return;
    if (availability.blockedByExamMode) {
      soundFx.playDenied();
      return;
    }
    if (!availability.canUnlock) {
      soundFx.playDenied();
      return;
    }
    if (!showHint) {
      const { nextSession, newlyUnlocked } = unlockHintInSession(
        hintSession,
        activeMission.id,
        Date.now()
      );
      setHintSession(nextSession);
      if (newlyUnlocked) {
        onHintUnlocked();
      }
      soundFx.playClick();
    }
    setShowHint((v) => !v);
  };

  const handleTogglePractice = () => {
    if (examMode) return;
    soundFx.playClick();
    const next: HintSessionState = {
      ...hintSession,
      practiceMode: !hintSession.practiceMode,
    };
    saveHintSession(next);
    setHintSession(next);
    setNowMs(Date.now());
  };

  const actMissions = CAMPAIGN_MISSIONS.filter((m) => m.act === currentAct);

  return (
    <aside
      aria-label="Misión activa de auditoría"
      className="pixel-panel w-[274px] sm:w-[306px] text-[#E9EFF7] font-mono-ui text-xs select-none"
      data-testid="mission-tracker"
    >
      {/* Compact header */}
      <div className="px-3 py-2 bg-[#171923] border-b border-[#3D4862] flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          aria-expanded={!collapsed}
          className="font-pixel text-[10px] text-[#3FB892] hover:text-[#E9EFF7] cursor-pointer text-left truncate"
        >
          Acto {currentAct}/3 · Objetivo ({requiredDone}/{requiredTotal})
        </button>
        <div className="flex items-center gap-2 shrink-0">
          {!collapsed && (
            <button
              type="button"
              onClick={() => setExpandedList((v) => !v)}
              aria-expanded={expandedList}
              aria-label={
                expandedList
                  ? 'Ocultar lista de pasos'
                  : 'Ver todos los pasos del acto'
              }
              className="inline-flex items-center gap-1 text-[10.5px] text-[#A4B4CC] hover:text-[#E9EFF7] cursor-pointer"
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

      {/* Active mission card */}
      {!collapsed && (
        <>
          {activeMission && availability ? (
            <div className="p-3 space-y-2">
              <div className="font-pixel text-[11px] text-[#E9EFF7] leading-snug">
                {activeMission.title}
              </div>
              <p className="text-[11px] text-[#A4B4CC] leading-relaxed">
                {activeMission.description}
              </p>

              <div className="flex items-center justify-between gap-2 pt-0.5">
                {availability.blockedByExamMode ? (
                  <span
                    className="inline-flex items-center gap-1 text-[10.5px] text-[#F2B84B]"
                    data-testid="hint-exam-locked"
                  >
                    <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>Sin pistas (Examen)</span>
                  </span>
                ) : availability.reason === 'cooldown' ? (
                  <span
                    className="inline-flex items-center gap-1 text-[10.5px] text-[#A4B4CC]"
                    data-testid="hint-cooldown-timer"
                  >
                    <Clock className="w-3 h-3 text-[#F2B84B] shrink-0" aria-hidden="true" />
                    <span>Pista en {formatCountdown(availability.remainingSeconds)}</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={handleToggleHint}
                    aria-expanded={showHint}
                    data-testid="hint-toggle-btn"
                    className="inline-flex items-center gap-1 text-[11px] text-[#F2B84B] hover:underline cursor-pointer"
                  >
                    <Lightbulb className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{showHint ? 'Ocultar pista' : 'Ver pista'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onNavigateRoom(activeMission.recommendedRoom)}
                  className="inline-flex items-center gap-1 text-[10.5px] text-[#CFD9E8] hover:text-[#3FB892] cursor-pointer"
                >
                  <MapPin className="w-3 h-3" aria-hidden="true" />
                  <span>{getRoomById(activeMission.recommendedRoom).shortName}</span>
                </button>
              </div>

              {/* Discrete Modo Práctica toggle (hidden in Exam Mode) */}
              {!examMode && (
                <div className="flex items-center justify-between pt-1 border-t border-[#2B3347] text-[10.5px]">
                  <label className="inline-flex items-center gap-1.5 text-[#798AA8] hover:text-[#CFD9E8] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hintSession.practiceMode}
                      onChange={handleTogglePractice}
                      data-testid="practice-mode-toggle"
                      className="w-3 h-3 accent-[#3FB892] cursor-pointer"
                    />
                    <span>Modo Práctica (pistas al instante)</span>
                  </label>
                </div>
              )}

              {showHint && !examMode && (
                <div
                  data-testid="mission-hint-box"
                  className="p-2 bg-[#171923] border border-[#C77D26] text-[11px] text-[#F2B84B] leading-relaxed break-words"
                >
                  {activeMission.hint}
                </div>
              )}
            </div>
          ) : (
            <div className="p-3 space-y-2">
              <div className="text-[#3FB892] font-pixel text-[11px]">
                ¡Auditoría N0 completada!
              </div>
              <p className="text-[11px] text-[#A4B4CC] leading-relaxed">
                Prueba el Post-Game «Reto Local» en V1-Terminal con{' '}
                <code className="text-[#3FB892]">su - nivel0</code> (clave{' '}
                <code className="text-[#3FB892]">nivel0</code>).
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

          {/* Collapsible Act checklist */}
          {expandedList && (
            <div className="max-h-56 overflow-y-auto border-t border-[#3D4862] bg-[#171923] divide-y divide-[#2B3347] fisios-scroll">
              {actMissions.map((m) => {
                const done = completedIds.has(m.id);
                return (
                  <div
                    key={m.id}
                    className="px-3 py-2 flex items-start gap-2 text-[11px]"
                  >
                    {done ? (
                      <CheckCircle2
                        className="w-3.5 h-3.5 text-[#3FB892] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    ) : (
                      <Circle
                        className="w-3.5 h-3.5 text-[#556482] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    )}
                    <span
                      className={
                        done ? 'text-[#798AA8] line-through' : 'text-[#CFD9E8]'
                      }
                    >
                      {m.title}
                    </span>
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
