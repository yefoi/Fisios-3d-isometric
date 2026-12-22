import {
  Camera,
  ClipboardList,
  Euro,
  Terminal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { RoomId } from '../types/game';
import { getRoomById } from '../game/rooms';

export type ActivePanel =
  | null
  | 'terminal'
  | 'snapshots'
  | 'dossier'
  | 'budget';

interface HudBarProps {
  currentRoom: RoomId;
  currentAct: 1 | 2 | 3;
  auditedCount: number;
  totalFindings: number;
  auditIndex: number;
  examMode: boolean;
  activePanel: ActivePanel;
  onTogglePanel: (panel: ActivePanel) => void;
  muted: boolean;
  onToggleMute: () => void;
  sudoBroken: boolean;
}

export default function HudBar({
  currentRoom,
  currentAct,
  auditedCount,
  totalFindings,
  auditIndex,
  examMode,
  activePanel,
  onTogglePanel,
  muted,
  onToggleMute,
  sudoBroken,
}: HudBarProps) {
  const room = getRoomById(currentRoom);

  const navBtnClass = (panel: ActivePanel, highlightDanger = false) => {
    const isActive = activePanel === panel;
    return [
      'pixel-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-pixel whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#3FB892]',
      isActive
        ? 'bg-[#3FB892] text-[#171923] border-[#E9EFF7]'
        : highlightDanger
        ? 'bg-[#9E3232] text-[#E9EFF7] hover:bg-[#E85656]'
        : 'bg-[#2B3347] text-[#E9EFF7] hover:bg-[#3D4862]',
    ].join(' ');
  };

  return (
    <header
      className="h-12 w-full bg-[#171923] border-b-2 border-[#3D4862] px-3 flex items-center justify-between gap-3 shrink-0 z-30 select-none"
      aria-label="Barra de control de auditoría"
    >
      {/* Left: Active room title & clean unboxed progress metadata */}
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="font-pixel text-xs sm:text-sm text-[#E9EFF7] tracking-tight truncate">
          {room.name}
        </span>
        <span className="hidden md:inline text-[#556482]" aria-hidden="true">
          ·
        </span>
        <span className="hidden md:inline font-pixel text-[11px] text-[#3FB892] whitespace-nowrap shrink-0">
          Acto {currentAct}/3
        </span>
        <span className="hidden sm:inline text-[#556482]" aria-hidden="true">
          ·
        </span>
        <span
          className="hidden sm:inline font-mono-ui text-xs text-[#CFD9E8] whitespace-nowrap shrink-0"
          data-testid="hud-findings-counter"
        >
          Situaciones: {auditedCount}/{totalFindings}
        </span>
        <span className="hidden lg:inline text-[#556482]" aria-hidden="true">
          ·
        </span>
        <span
          className="hidden lg:inline font-mono-ui text-xs text-[#3FB892] whitespace-nowrap shrink-0"
          data-testid="hud-audit-index"
        >
          Índice: {auditIndex}/100
        </span>
        {examMode && (
          <>
            <span className="hidden xl:inline text-[#556482]" aria-hidden="true">
              ·
            </span>
            <span
              className="hidden xl:inline font-pixel text-[10px] text-[#F2B84B] whitespace-nowrap shrink-0"
              data-testid="hud-exam-badge"
            >
              EXAMEN
            </span>
          </>
        )}
      </div>

      {/* Right: Functional audit tool buttons */}
      <nav className="flex items-center gap-1.5 shrink-0" aria-label="Herramientas de auditoría">
        <button
          type="button"
          onClick={() =>
            onTogglePanel(activePanel === 'terminal' ? null : 'terminal')
          }
          className={navBtnClass('terminal')}
          aria-pressed={activePanel === 'terminal'}
        >
          <Terminal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>V1-Terminal</span>
        </button>

        <button
          type="button"
          onClick={() =>
            onTogglePanel(activePanel === 'snapshots' ? null : 'snapshots')
          }
          className={navBtnClass('snapshots', sudoBroken)}
          aria-pressed={activePanel === 'snapshots'}
        >
          <Camera className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Instantáneas</span>
        </button>

        <button
          type="button"
          onClick={() =>
            onTogglePanel(activePanel === 'dossier' ? null : 'dossier')
          }
          className={navBtnClass('dossier')}
          aria-pressed={activePanel === 'dossier'}
        >
          <ClipboardList className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Dossier</span>
        </button>

        <button
          type="button"
          onClick={() =>
            onTogglePanel(activePanel === 'budget' ? null : 'budget')
          }
          className={navBtnClass('budget')}
          aria-pressed={activePanel === 'budget'}
        >
          <Euro className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Presupuesto</span>
        </button>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Activar sonido' : 'Silenciar sonido'}
          title={muted ? 'Activar sonido' : 'Silenciar sonido'}
          className="pixel-btn p-1.5 bg-[#2B3347] text-[#CFD9E8] hover:bg-[#3D4862] cursor-pointer shrink-0"
        >
          {muted ? (
            <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
          )}
        </button>
      </nav>
    </header>
  );
}
