import { useCallback, useEffect, useRef, useState } from 'react';
import { Move, RotateCcw, ZoomIn } from 'lucide-react';
import {
  CANVAS_H,
  CANVAS_W,
  hitTestScene,
  mapClientToLogicalCanvas,
  renderRoomFrame,
  RoomCamera,
  WaterLeakSimState,
} from '../game/isoRenderer';
import { getRoomById, HotspotDef, NpcDef } from '../game/rooms';
import { RoomId, VirtualState } from '../types/game';

export type ZoomLevel = 1 | 1.5 | 2;

const ZOOM_LEVELS: ZoomLevel[] = [1, 1.5, 2];

function clampPan(
  panX: number,
  panY: number,
  zoom: number
): { panX: number; panY: number } {
  if (zoom <= 1) return { panX: 0, panY: 0 };
  const maxX = ((zoom - 1) * CANVAS_W) / 2;
  const maxY = ((zoom - 1) * CANVAS_H) / 2;
  return {
    panX: Math.max(-maxX, Math.min(maxX, panX)),
    panY: Math.max(-maxY, Math.min(maxY, panY)),
  };
}

interface RoomCanvasProps {
  roomId: RoomId;
  state: VirtualState;
  selectedHotspotId: string | null;
  onSelectHotspot: (hotspot: HotspotDef | null) => void;
  onSelectNpc?: (npc: NpcDef) => void;
  interactive?: boolean;
  /** Highlighted object from Dossier "Ir" or Marta's guided onboarding */
  highlightedHotspotId?: string | null;
  /** Hotspots currently celebrating remediation with a green sparkle burst */
  flashHotspotIds?: string[];
  /** Visual water leak test state in Almacén */
  waterLeakSim?: WaterLeakSimState | null;
  /** Map of npcId -> whether that NPC currently has an available dialogue */
  npcHasDialogue?: Record<string, boolean>;
}

export default function RoomCanvas({
  roomId,
  state,
  selectedHotspotId,
  onSelectHotspot,
  onSelectNpc,
  interactive = true,
  highlightedHotspotId = null,
  flashHotspotIds = [],
  waterLeakSim = null,
  npcHasDialogue = {},
}: RoomCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef(state);
  const roomRef = useRef(roomId);
  const selectedRef = useRef(selectedHotspotId);
  const hoveredHotspotRef = useRef<string | null>(null);
  const hoveredNpcRef = useRef<string | null>(null);
  const highlightedRef = useRef<string | null>(highlightedHotspotId);
  const flashIdsRef = useRef<string[]>(flashHotspotIds);
  const flashStartRef = useRef<number>(0);
  const waterLeakRef = useRef<WaterLeakSimState | null>(waterLeakSim);
  const npcHasDialogueRef = useRef<Record<string, boolean>>(npcHasDialogue);

  const [zoom, setZoom] = useState<ZoomLevel>(1);
  const [isDragging, setIsDragging] = useState(false);
  const [isPanned, setIsPanned] = useState(false);
  const [cursorKind, setCursorKind] = useState<'default' | 'pointer' | 'grab' | 'grabbing'>('default');

  const cameraRef = useRef<RoomCamera>({ zoom: 1, panX: 0, panY: 0 });
  const dragStateRef = useRef<{
    active: boolean;
    moved: boolean;
    startClientX: number;
    startClientY: number;
    startPanX: number;
    startPanY: number;
  }>({
    active: false,
    moved: false,
    startClientX: 0,
    startClientY: 0,
    startPanX: 0,
    startPanY: 0,
  });

  const transitionRef = useRef(0);
  const prevRoomRef = useRef(roomId);
  const spriteTimeRef = useRef(0);
  const spriteAccumRef = useRef(0);
  const smoothTimeRef = useRef(0);
  const smoothPaintAccumRef = useRef(0);
  const dirtyRef = useRef(true);

  stateRef.current = state;
  selectedRef.current = selectedHotspotId;
  highlightedRef.current = highlightedHotspotId;
  waterLeakRef.current = waterLeakSim;
  npcHasDialogueRef.current = npcHasDialogue;
  dirtyRef.current = true;

  // Reset flash animation clock whenever a new set of remediated hotspots starts flashing
  const flashKey = flashHotspotIds.join(',');
  useEffect(() => {
    flashIdsRef.current = flashHotspotIds;
    if (flashHotspotIds.length > 0) {
      flashStartRef.current = smoothTimeRef.current;
    }
    dirtyRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flashKey]);

  // Reset hover & pan gently when changing rooms
  useEffect(() => {
    if (prevRoomRef.current !== roomId) {
      transitionRef.current = 1;
      prevRoomRef.current = roomId;
    }
    roomRef.current = roomId;
    hoveredHotspotRef.current = null;
    hoveredNpcRef.current = null;
    cameraRef.current = { zoom: cameraRef.current.zoom, panX: 0, panY: 0 };
    dirtyRef.current = true;
    setIsPanned(false);
    setCursorKind(cameraRef.current.zoom > 1 ? 'grab' : 'default');
  }, [roomId]);

  const applyZoom = useCallback((nextZoom: ZoomLevel) => {
    const clamped = clampPan(
      cameraRef.current.panX,
      cameraRef.current.panY,
      nextZoom
    );
    cameraRef.current = {
      zoom: nextZoom,
      panX: nextZoom === 1 ? 0 : clamped.panX,
      panY: nextZoom === 1 ? 0 : clamped.panY,
    };
    dirtyRef.current = true;
    setZoom(nextZoom);
    setIsPanned(
      nextZoom > 1 &&
        (Math.abs(cameraRef.current.panX) > 1 ||
          Math.abs(cameraRef.current.panY) > 1)
    );
    setCursorKind(nextZoom > 1 ? 'grab' : 'default');
  }, []);

  const handleResetView = useCallback(() => {
    cameraRef.current = { zoom: 1, panX: 0, panY: 0 };
    dirtyRef.current = true;
    setZoom(1);
    setIsPanned(false);
    setCursorKind('default');
  }, []);

  // Main requestAnimationFrame loop: smooth hover/transitions/pulses decoupled from ~8 FPS pixel cadence,
  // and cleanly paused whenever document.hidden === true.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTs = 0;
    let running = !document.hidden;

    const drawCurrent = () => {
      const flashIds = flashIdsRef.current;
      const flashElapsed = smoothTimeRef.current - flashStartRef.current;
      const flashProgress =
        flashIds.length > 0 ? Math.min(1, Math.max(0, flashElapsed / 1.6)) : 0;

      renderRoomFrame(
        ctx,
        roomRef.current,
        stateRef.current,
        spriteTimeRef.current,
        hoveredHotspotRef.current,
        selectedRef.current,
        transitionRef.current,
        {
          hoveredNpcId: hoveredNpcRef.current,
          highlightedHotspotId: highlightedRef.current,
          smoothTime: smoothTimeRef.current,
          flashHotspotIds: flashIds,
          flashProgress,
          waterLeakSim: waterLeakRef.current,
          camera: cameraRef.current,
          npcHasDialogue: npcHasDialogueRef.current,
        }
      );
      dirtyRef.current = false;
    };

    const tick = (ts: number) => {
      if (!running) return;
      if (lastTs === 0) lastTs = ts;
      const dt = Math.min(0.1, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;

      smoothTimeRef.current += dt;
      spriteAccumRef.current += dt;

      // Discrete ~8 FPS sprite animation clock for crisp retro pixel art motion
      let spriteTicked = false;
      while (spriteAccumRef.current >= 0.125) {
        spriteAccumRef.current -= 0.125;
        spriteTimeRef.current += 0.125;
        spriteTicked = true;
      }

      // Smooth room curtain transition
      const transitioning = transitionRef.current > 0;
      if (transitioning) {
        transitionRef.current = Math.max(0, transitionRef.current - dt * 3.8);
      }

      const hasSmoothAnim =
        transitioning ||
        highlightedRef.current !== null ||
        flashIdsRef.current.length > 0 ||
        waterLeakRef.current !== null;

      let smoothTicked = false;
      if (hasSmoothAnim) {
        smoothPaintAccumRef.current += dt;
        if (smoothPaintAccumRef.current >= 0.042) {
          smoothPaintAccumRef.current = 0;
          smoothTicked = true;
        }
      } else {
        smoothPaintAccumRef.current = 0;
      }

      if (dirtyRef.current || spriteTicked || smoothTicked) {
        drawCurrent();
      }
      rafId = window.requestAnimationFrame(tick);
    };

    const handleVisibility = () => {
      if (document.hidden) {
        running = false;
        window.cancelAnimationFrame(rafId);
      } else {
        running = true;
        lastTs = 0;
        dirtyRef.current = true;
        rafId = window.requestAnimationFrame(tick);
      }
    };

    drawCurrent();
    if (running) {
      rafId = window.requestAnimationFrame(tick);
    }

    document.addEventListener('visibilitychange', handleVisibility);

    const resizeObs =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            dirtyRef.current = true;
            drawCurrent();
          })
        : null;
    resizeObs?.observe(canvas);

    return () => {
      running = false;
      window.cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', handleVisibility);
      resizeObs?.disconnect();
    };
  }, []);

  const toCanvasCoords = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: -1, y: -1, inside: false };
    return mapClientToLogicalCanvas(
      clientX,
      clientY,
      canvas.getBoundingClientRect(),
      cameraRef.current
    );
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!interactive) return;
    dragStateRef.current = {
      active: true,
      moved: false,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPanX: cameraRef.current.panX,
      startPanY: cameraRef.current.panY,
    };
    if (cameraRef.current.zoom > 1) {
      setIsDragging(true);
      setCursorKind('grabbing');
      e.currentTarget.setPointerCapture?.(e.pointerId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!interactive) return;

    const drag = dragStateRef.current;
    if (drag.active && cameraRef.current.zoom > 1) {
      const dxCss = e.clientX - drag.startClientX;
      const dyCss = e.clientY - drag.startClientY;
      if (Math.hypot(dxCss, dyCss) > 4) {
        drag.moved = true;
      }
      if (drag.moved && canvasRef.current) {
        const rect = canvasRef.current.getBoundingClientRect();
        const scaleX = rect.width > 0 ? CANVAS_W / rect.width : 1;
        const scaleY = rect.height > 0 ? CANVAS_H / rect.height : 1;
        const clamped = clampPan(
          drag.startPanX + dxCss * scaleX,
          drag.startPanY + dyCss * scaleY,
          cameraRef.current.zoom
        );
        cameraRef.current = {
          ...cameraRef.current,
          panX: clamped.panX,
          panY: clamped.panY,
        };
        dirtyRef.current = true;
        setIsPanned(
          Math.abs(clamped.panX) > 1 || Math.abs(clamped.panY) > 1
        );
        return;
      }
    }

    const { x, y, inside } = toCanvasCoords(e.clientX, e.clientY);
    const hit = inside ? hitTestScene(roomRef.current, x, y) : null;
    const nextHotspotId = hit?.kind === 'hotspot' ? hit.hotspot.id : null;
    const nextNpcId = hit?.kind === 'npc' ? hit.npc.id : null;

    if (
      hoveredHotspotRef.current !== nextHotspotId ||
      hoveredNpcRef.current !== nextNpcId
    ) {
      hoveredHotspotRef.current = nextHotspotId;
      hoveredNpcRef.current = nextNpcId;
      dirtyRef.current = true;
    }

    if (nextHotspotId || nextNpcId) {
      setCursorKind('pointer');
    } else if (cameraRef.current.zoom > 1) {
      setCursorKind('grab');
    } else {
      setCursorKind('default');
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!interactive) return;
    const drag = dragStateRef.current;
    const wasDragged = drag.moved;
    drag.active = false;
    drag.moved = false;
    if (isDragging) {
      setIsDragging(false);
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    }

    if (wasDragged) {
      setCursorKind(cameraRef.current.zoom > 1 ? 'grab' : 'default');
      return;
    }

    const { x, y, inside } = toCanvasCoords(e.clientX, e.clientY);
    const hit = inside ? hitTestScene(roomRef.current, x, y) : null;
    dirtyRef.current = true;
    if (hit?.kind === 'npc') {
      onSelectHotspot(null);
      onSelectNpc?.(hit.npc);
    } else if (hit?.kind === 'hotspot') {
      onSelectHotspot(hit.hotspot);
    } else {
      onSelectHotspot(null);
    }
  };

  const handlePointerLeave = () => {
    if (!dragStateRef.current.active) {
      hoveredHotspotRef.current = null;
      hoveredNpcRef.current = null;
      dirtyRef.current = true;
      setCursorKind(cameraRef.current.zoom > 1 ? 'grab' : 'default');
    }
  };

  const room = getRoomById(roomId);
  const cursorClass =
    cursorKind === 'pointer'
      ? 'cursor-pointer'
      : cursorKind === 'grabbing'
      ? 'cursor-grabbing'
      : cursorKind === 'grab'
      ? 'cursor-grab'
      : 'cursor-default';

  return (
    <div className="relative w-full h-full flex items-center justify-center bg-[#1F2433] overflow-hidden select-none">
      <canvas
        ref={canvasRef}
        width={CANVAS_W}
        height={CANVAS_H}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerLeave}
        data-testid="room-canvas"
        data-room={roomId}
        data-zoom={zoom}
        aria-label={`Escena 2.5D pixel-art isométrica de ${room.name}`}
        className={`pixelated w-full h-full max-w-[1280px] max-h-[720px] object-contain touch-none ${cursorClass}`}
        style={{ aspectRatio: '16 / 9' }}
      />

      {/* Discrete 2.5D camera zoom controls (1× / 1.5× / 2×) + drag-pan hint */}
      {interactive && (
        <div
          aria-label="Controles de cámara 2.5D"
          data-testid="canvas-zoom-controls"
          className="absolute top-2.5 right-2.5 z-10 flex items-center gap-1 bg-[#171923]/90 border border-[#3D4862] p-1 font-mono-ui text-[10px]"
        >
          <ZoomIn className="w-3 h-3 text-[#798AA8] ml-0.5 mr-0.5 hidden sm:block" aria-hidden="true" />
          {ZOOM_LEVELS.map((lvl) => (
            <button
              key={lvl}
              type="button"
              data-testid={`zoom-btn-${lvl}`}
              aria-pressed={zoom === lvl}
              aria-label={`Zoom ${lvl}x`}
              onClick={() => applyZoom(lvl)}
              className={`px-1.5 py-0.5 font-pixel text-[9.5px] cursor-pointer transition-colors ${
                zoom === lvl
                  ? 'bg-[#3FB892] text-[#171923]'
                  : 'bg-[#2B3347] text-[#CFD9E8] hover:bg-[#3D4862]'
              }`}
            >
              {lvl}×
            </button>
          ))}
          {zoom > 1 && (
            <button
              type="button"
              onClick={handleResetView}
              aria-label="Centrar cámara"
              title="Restablecer zoom y encuadre"
              className="px-1.5 py-0.5 bg-[#2B3347] text-[#F2B84B] hover:bg-[#3D4862] inline-flex items-center gap-1 cursor-pointer"
            >
              {isPanned ? (
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
              ) : (
                <Move className="w-3 h-3" aria-hidden="true" />
              )}
              <span className="hidden sm:inline text-[9.5px]">
                {isPanned ? 'Centrar' : 'Arrastra'}
              </span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
