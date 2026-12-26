import { useRef } from 'react';
import { Clock, Flame, ShieldAlert, Siren, Trophy, X } from 'lucide-react';
import { INCIDENT_DRILL_SCENARIOS } from '../engine/incidentDrill';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { IncidentDrillBest, IncidentDrillScenarioId } from '../types/game';

interface DrillPickerModalProps {
  records?: Partial<Record<IncidentDrillScenarioId, IncidentDrillBest>>;
  onSelectScenario: (scenarioId: IncidentDrillScenarioId) => void;
  onClose: () => void;
}

export default function DrillPickerModal({
  records,
  onSelectScenario,
  onClose,
}: DrillPickerModalProps) {
  const modalRef = useRef<HTMLDivElement>(null);
  useFocusTrap(modalRef, true);

  const solvedCount = INCIDENT_DRILL_SCENARIOS.filter((s) =>
    Boolean(records?.[s.id])
  ).length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Selector de simulacros contrarreloj"
      data-testid="drill-picker-modal"
      className="fixed inset-0 z-50 bg-[#171923]/85 flex items-center justify-center p-4"
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="pixel-panel max-w-2xl w-full max-h-[88vh] flex flex-col bg-[#1F2433] text-[#E9EFF7] font-mono-ui overflow-hidden focus:outline-none"
      >
        {/* Header */}
        <div className="p-4 bg-[#171923] border-b-2 border-[#3D4862] flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 font-pixel text-xs text-[#F2B84B]">
              <Siren className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>SIMULACROS CONTRARRELOJ ({solvedCount}/{INCIDENT_DRILL_SCENARIOS.length})</span>
            </div>
            <p className="text-[11.5px] text-[#A4B4CC] mt-1 leading-relaxed">
              Elige un incidente real en entorno aislado (180 s). Tu campaña principal se guarda intacta y se restaura al salir.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar selector de simulacros"
            className="p-1.5 text-[#A4B4CC] hover:text-[#E9EFF7] hover:bg-[#2B3347] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* 3 Scenario Cards */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 fisios-scroll">
          {INCIDENT_DRILL_SCENARIOS.map((sc) => {
            const best = records?.[sc.id];
            const diffBadge =
              sc.difficulty === 'Crítico'
                ? 'border-[#E85656] bg-[#9E3232]/30 text-[#F2B84B]'
                : sc.difficulty === 'Alto'
                ? 'border-[#C77D26] bg-[#C77D26]/20 text-[#F2B84B]'
                : 'border-[#3FB892] bg-[#2A6B5C]/25 text-[#3FB892]';

            return (
              <div
                key={sc.id}
                data-testid={`drill-card-${sc.id}`}
                className={`border-2 p-3.5 bg-[#171923] space-y-2.5 ${
                  best ? 'border-[#3FB892]' : 'border-[#3D4862]'
                }`}
              >
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-pixel text-[11px] text-[#E9EFF7]">
                        {sc.title}
                      </span>
                      <span className={`px-1.5 py-0.5 border text-[9.5px] font-pixel ${diffBadge}`}>
                        {sc.difficulty}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-[10.5px] text-[#A4B4CC] flex-wrap">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 text-[#F2B84B]" aria-hidden="true" />
                        {sc.durationSec} s
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Flame className="w-3 h-3 text-[#E85656]" aria-hidden="true" />
                        Tope: {sc.lossLimitEur.toLocaleString('es-ES')} € ({sc.baseEurPerSec} €/s)
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <ShieldAlert className="w-3 h-3 text-[#3FB892]" aria-hidden="true" />
                        Sala: {sc.roomLabel}
                      </span>
                    </div>
                  </div>

                  {best && (
                    <span
                      data-testid={`drill-best-${sc.id}`}
                      className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#2A6B5C]/30 border border-[#3FB892] text-[#3FB892] text-[10.5px] shrink-0"
                    >
                      <Trophy className="w-3 h-3" aria-hidden="true" />
                      <span>
                        Récord: {best.elapsedSec} s · {best.lossEur.toLocaleString('es-ES')} €
                      </span>
                    </span>
                  )}
                </div>

                <p className="text-[11.5px] text-[#CFD9E8] leading-relaxed">
                  {sc.briefing}
                </p>

                <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                  <div className="flex items-center gap-1.5 flex-wrap text-[10px]">
                    {sc.skills.map((skill) => (
                      <span
                        key={skill}
                        className="px-1.5 py-0.5 bg-[#1F2433] border border-[#2B3347] text-[#A4B4CC]"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>

                  <button
                    type="button"
                    data-testid={`launch-drill-${sc.id}`}
                    onClick={() => onSelectScenario(sc.id)}
                    className="pixel-btn inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#F2B84B] text-[#171923] hover:bg-[#E9EFF7] font-pixel text-[10px] cursor-pointer shrink-0"
                  >
                    <Siren className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{best ? 'Repetir simulacro' : 'Iniciar simulacro'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 bg-[#171923] border-t-2 border-[#3D4862] flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="pixel-btn px-4 py-1.5 bg-[#2B3347] text-[#E9EFF7] hover:bg-[#3D4862] font-pixel text-[10.5px] cursor-pointer"
          >
            Volver a la clínica
          </button>
        </div>
      </div>
    </div>
  );
}
