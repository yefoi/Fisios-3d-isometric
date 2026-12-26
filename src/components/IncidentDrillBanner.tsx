import { CheckCircle2, Circle, RotateCcw, Siren, Terminal, Trophy, X } from 'lucide-react';
import { IncidentDrillState } from '../engine/incidentDrill';

interface IncidentDrillBannerProps {
  drill: IncidentDrillState;
  examMode: boolean;
  onOpenTerminal: () => void;
  onJumpToRoom: () => void;
  onRetry: () => void;
  onExit: () => void;
}

function formatClock(totalSec: number): string {
  const clamped = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function IncidentDrillBanner({
  drill,
  examMode,
  onOpenTerminal,
  onJumpToRoom,
  onRetry,
  onExit,
}: IncidentDrillBannerProps) {
  const remainingSec = Math.max(0, drill.durationSec - drill.elapsedSec);
  const doneCount = drill.steps.filter((s) => s.done).length;
  const lossPct = Math.min(100, Math.round((drill.lossEur / drill.lossLimitEur) * 100));

  const isWon = drill.outcome === 'won';
  const isFailed = drill.outcome === 'failed';

  const containerStyle = isWon
    ? 'bg-[#17362D] border-b-2 border-[#3FB892]'
    : isFailed
    ? 'bg-[#5A1E24] border-b-2 border-[#E85656]'
    : 'bg-[#431922] border-b-2 border-[#F2B84B]';

  return (
    <section
      role="status"
      aria-label="Simulacro de incidente contrarreloj"
      data-testid="incident-drill-banner"
      data-drill-scenario={drill.scenarioId}
      data-drill-outcome={drill.outcome}
      className={`no-print ${containerStyle} px-3 sm:px-4 py-2 shrink-0 z-30 font-mono-ui text-xs`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Left: Status badge + Timer + Ticking loss */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 min-w-0">
          <div className="flex items-center gap-1.5 font-pixel text-[10.5px] sm:text-[11px]">
            {isWon ? (
              <>
                <Trophy className="w-4 h-4 text-[#3FB892] shrink-0" aria-hidden="true" />
                <span className="text-[#3FB892]">CONTENIDO · {drill.title}</span>
              </>
            ) : isFailed ? (
              <>
                <Siren className="w-4 h-4 text-[#E85656] shrink-0" aria-hidden="true" />
                <span className="text-[#F2B84B]">FALLIDO · {drill.title}</span>
              </>
            ) : (
              <>
                <Siren className="w-4 h-4 text-[#F2B84B] shrink-0 animate-pulse" aria-hidden="true" />
                <span className="text-[#F2B84B]">SIMULACRO · {drill.title}</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 text-[11px]">
            <span
              data-testid="drill-timer"
              className={`px-1.5 py-0.5 border font-pixel text-[10px] ${
                remainingSec <= 30 && !isWon
                  ? 'border-[#E85656] bg-[#9E3232] text-[#E9EFF7]'
                  : 'border-[#3D4862] bg-[#171923] text-[#E9EFF7]'
              }`}
            >
              ⏱ {formatClock(remainingSec)}
            </span>

            <span
              data-testid="drill-loss"
              className={`px-1.5 py-0.5 border font-pixel text-[10px] ${
                lossPct >= 75 && !isWon
                  ? 'border-[#E85656] bg-[#9E3232] text-[#F2B84B]'
                  : 'border-[#3D4862] bg-[#171923] text-[#F2B84B]'
              }`}
            >
              {drill.lossEur.toLocaleString('es-ES')} € /{' '}
              {drill.lossLimitEur.toLocaleString('es-ES')} €
            </span>

            <span className="hidden sm:inline-block text-[#CFD9E8] text-[11px]">
              Contención: <strong className="text-[#3FB892]">{doneCount}/{drill.steps.length}</strong>
            </span>
          </div>
        </div>

        {/* Right: Action buttons */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {!isWon && !isFailed && (
            <>
              <button
                type="button"
                onClick={onJumpToRoom}
                className="pixel-btn px-2 py-1 bg-[#2B3347] text-[#E9EFF7] hover:bg-[#3D4862] font-pixel text-[9.5px] cursor-pointer"
              >
                {drill.roomLabel}
              </button>
              <button
                type="button"
                onClick={onOpenTerminal}
                className="pixel-btn inline-flex items-center gap-1 px-2 py-1 bg-[#3FB892] text-[#171923] hover:bg-[#E9EFF7] font-pixel text-[9.5px] cursor-pointer"
              >
                <Terminal className="w-3 h-3" aria-hidden="true" />
                <span>V1-Terminal</span>
              </button>
            </>
          )}

          {(isWon || isFailed) && (
            <button
              type="button"
              data-testid="drill-retry-btn"
              onClick={onRetry}
              className="pixel-btn inline-flex items-center gap-1 px-2.5 py-1 bg-[#F2B84B] text-[#171923] hover:bg-[#E9EFF7] font-pixel text-[9.5px] cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>Reintentar</span>
            </button>
          )}

          <button
            type="button"
            data-testid="drill-exit-btn"
            onClick={onExit}
            className="pixel-btn inline-flex items-center gap-1 px-2.5 py-1 bg-[#171923] border-[#E9EFF7] text-[#E9EFF7] hover:bg-[#2B3347] font-pixel text-[9.5px] cursor-pointer"
          >
            <X className="w-3 h-3" aria-hidden="true" />
            <span>{isWon ? 'Guardar récord y volver' : 'Salir y restaurar'}</span>
          </button>
        </div>
      </div>

      {/* Live loss bar */}
      <div className="mt-1.5 h-1.5 w-full bg-[#171923] border border-[#3D4862] overflow-hidden">
        <div
          className={`h-full transition-all duration-300 ${
            isWon ? 'bg-[#3FB892]' : lossPct >= 70 ? 'bg-[#E85656]' : 'bg-[#F2B84B]'
          }`}
          style={{ width: `${lossPct}%` }}
        />
      </div>

      {/* 3 live containment checklist steps */}
      <div className="mt-1.5 grid grid-cols-1 md:grid-cols-3 gap-1.5">
        {drill.steps.map((step, idx) => (
          <div
            key={step.id}
            data-testid={`drill-step-${step.id}`}
            data-done={step.done ? 'true' : 'false'}
            title={!examMode && !step.done ? `Pista: ${step.hint}` : undefined}
            className={`px-2 py-1 border flex items-start gap-1.5 text-[11px] leading-snug ${
              step.done
                ? 'border-[#3FB892] bg-[#172C26]/90 text-[#3FB892]'
                : 'border-[#52303A] bg-[#171923]/85 text-[#E9EFF7]'
            }`}
          >
            {step.done ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-[#3FB892] shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <Circle className="w-3.5 h-3.5 text-[#F2B84B] shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <div className="min-w-0">
              <div className={step.done ? 'line-through opacity-85' : ''}>
                <strong>{idx + 1}.</strong> {step.label}
              </div>
              {!examMode && !step.done && (
                <div className="text-[10px] text-[#A4B4CC] mt-0.5 truncate">
                  {step.hint}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {isWon && (
        <div className="mt-1.5 text-[11px] text-[#3FB892]">
          Incidente contenido en <strong>{drill.elapsedSec} s</strong> con pérdidas limitadas a{' '}
          <strong>{drill.lossEur.toLocaleString('es-ES')} €</strong>. Tu campaña principal está intacta y guardaremos este récord al volver.
        </div>
      )}
      {isFailed && (
        <div className="mt-1.5 text-[11px] text-[#F2B84B]">
          El ataque superó el límite operativo ({drill.lossEur.toLocaleString('es-ES')} € / {drill.elapsedSec} s). Tu campaña principal no ha sufrido daños: pulsa «Reintentar» o «Salir y restaurar».
        </div>
      )}
    </section>
  );
}
