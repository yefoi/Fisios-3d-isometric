import { CheckCircle2, ClipboardList, Euro, ShieldAlert, Terminal, X } from 'lucide-react';
import { HotspotDef } from '../game/rooms';
import { VirtualState } from '../types/game';

interface InspectionCardProps {
  hotspot: HotspotDef;
  state: VirtualState;
  onClose: () => void;
  onAuditFinding: (findingId: number) => void;
  onPhysicalAction: (action: 'toggle_rj45' | 'close_window' | 'remove_postit' | 'segment_wifi') => void;
  onJumpToPanel: (panel: 'terminal' | 'dossier' | 'budget', prefillCmd?: string) => void;
}

export default function InspectionCard({
  hotspot,
  state,
  onClose,
  onAuditFinding,
  onPhysicalAction,
  onJumpToPanel,
}: InspectionCardProps) {
  const finding = hotspot.findingId
    ? state.findings.find((f) => f.id === hotspot.findingId)
    : undefined;

  const isResolved = hotspot.isResolved ? hotspot.isResolved(state) : false;

  const statusText = finding
    ? finding.status === 'corregido'
      ? 'CORREGIDO'
      : finding.status === 'auditado'
      ? 'AUDITADO'
      : 'PENDIENTE'
    : isResolved
    ? 'REVISADO'
    : 'INFORMACIÓN';

  const statusColor =
    statusText === 'CORREGIDO' || statusText === 'REVISADO'
      ? 'text-[#3FB892]'
      : statusText === 'AUDITADO'
      ? 'text-[#F2B84B]'
      : 'text-[#E85656]';

  return (
    <aside
      aria-label={`Inspección de ${hotspot.label}`}
      className="pixel-panel w-full max-w-[390px] p-4 text-[#E9EFF7] font-mono-ui text-xs"
      data-testid="inspection-card"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-[#3D4862]">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[11px] text-[#A4B4CC] mb-1">
            {hotspot.findingId && (
              <span className="font-pixel text-[#F2B84B]">
                Dossier #{hotspot.findingId}/14
              </span>
            )}
            {hotspot.findingId && <span aria-hidden="true">·</span>}
            <span className={`font-pixel ${statusColor}`}>{statusText}</span>
          </div>
          <h2 className="font-pixel text-xs text-[#E9EFF7] leading-snug">
            {hotspot.inspectTitle}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar tarjeta de inspección"
          className="p-1 text-[#A4B4CC] hover:text-[#E9EFF7] hover:bg-[#2B3347] cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Findings body */}
      <div className="py-3 space-y-2.5 leading-relaxed">
        <p className="text-[#CFD9E8]">{hotspot.inspectDetail}</p>

        {finding && (
          <div className="bg-[#171923] border border-[#3D4862] p-2.5 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] text-[#3FB892] font-semibold">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Medida recomendada</span>
            </div>
            <p className="text-[#A4B4CC] text-[11.5px]">{finding.recommendation}</p>
          </div>
        )}

        {hotspot.suggestedCommand && (
          <div className="bg-[#171923] border border-[#2B3347] px-2.5 py-1.5 text-[11px] text-[#A4B4CC]">
            <span className="text-[#798AA8]">Comandos útiles: </span>
            <code className="text-[#3FB892]">{hotspot.suggestedCommand}</code>
          </div>
        )}
      </div>

      {/* Contextual physical & tool actions */}
      <div className="pt-2.5 border-t border-[#3D4862] flex flex-wrap items-center gap-2">
        {finding && finding.status === 'pendiente' && (
          <button
            type="button"
            onClick={() => onAuditFinding(finding.id)}
            className="pixel-btn inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#3FB892] text-[#171923] font-pixel text-[11px] cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Registrar en Dossier</span>
          </button>
        )}

        {hotspot.id === 'toma_rj45' && (
          <button
            type="button"
            onClick={() => onPhysicalAction('toggle_rj45')}
            className={`pixel-btn inline-flex items-center gap-1.5 px-3 py-1.5 font-pixel text-[11px] cursor-pointer ${
              state.flags.rj45Disabled
                ? 'bg-[#2B3347] text-[#3FB892]'
                : 'bg-[#F2B84B] text-[#171923]'
            }`}
          >
            <span>
              {state.flags.rj45Disabled
                ? 'Toma deshabilitada (0 €)'
                : 'Deshabilitar toma RJ45 (0 €)'}
            </span>
          </button>
        )}

        {hotspot.id === 'ventana' && !state.flags.windowClosed && (
          <button
            type="button"
            onClick={() => onPhysicalAction('close_window')}
            className="pixel-btn px-3 py-1.5 bg-[#F2B84B] text-[#171923] font-pixel text-[11px] cursor-pointer"
          >
            Cerrar ventana
          </button>
        )}

        {hotspot.id === 'monitor_posit' && !state.flags.postitRemoved && (
          <button
            type="button"
            onClick={() => onPhysicalAction('remove_postit')}
            className="pixel-btn px-3 py-1.5 bg-[#F2B84B] text-[#171923] font-pixel text-[11px] cursor-pointer"
          >
            Retirar pósit
          </button>
        )}

        {hotspot.id === 'router_wifi' && !state.flags.wifiSegmented && (
          <button
            type="button"
            onClick={() => onPhysicalAction('segment_wifi')}
            className="pixel-btn px-3 py-1.5 bg-[#F2B84B] text-[#171923] font-pixel text-[11px] cursor-pointer"
          >
            Aislar Wi-Fi invitados
          </button>
        )}

        {hotspot.openModal === 'terminal' && (
          <button
            type="button"
            onClick={() =>
              onJumpToPanel(
                'terminal',
                hotspot.suggestedCommand?.split('|')[0]?.trim()
              )
            }
            className="pixel-btn inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#2B3347] text-[#E9EFF7] hover:bg-[#3D4862] font-pixel text-[11px] cursor-pointer"
          >
            <Terminal className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Abrir V1-Terminal</span>
          </button>
        )}

        {hotspot.openModal === 'presupuesto' && (
          <button
            type="button"
            onClick={() => onJumpToPanel('budget')}
            className="pixel-btn inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#2B3347] text-[#E9EFF7] hover:bg-[#3D4862] font-pixel text-[11px] cursor-pointer"
          >
            <Euro className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Ir a Presupuesto</span>
          </button>
        )}

        {hotspot.openModal === 'dossier' && (
          <button
            type="button"
            onClick={() => onJumpToPanel('dossier')}
            className="pixel-btn inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#2B3347] text-[#E9EFF7] hover:bg-[#3D4862] font-pixel text-[11px] cursor-pointer"
          >
            <ClipboardList className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Ver Dossier</span>
          </button>
        )}
      </div>
    </aside>
  );
}
