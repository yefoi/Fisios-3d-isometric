import { useEffect, useRef, useState } from 'react';
import {
  CANVAS_H,
  CANVAS_W,
  hitTestHotspot,
  mapClientToLogicalCanvas,
  renderRoomFrame,
} from '../game/isoRenderer';
import { getRoomById, HotspotDef } from '../game/rooms';
import { RoomId, VirtualState } from '../types/game';

interface RoomCanvasProps {
  roomId: RoomId;
  state: VirtualState;
  selectedHotspotId: string | null;
  onSelectHotspot: (hotspot: HotspotDef | null) => void;
  interactive?: boolean;
}

export default function RoomCanvas({
  roomId,
  state,
  selectedHotspotId,
  onSelectHotspot,
  interactive = true,
}: RoomCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef(state);
  const roomRef = useRef(roomId);
  const selectedRef = useRef(selectedHotspotId);
  const hoveredRef = useRef<string | null>(null);
  const transitionRef = useRef(0);
  const prevRoomRef = useRef(roomId);
  const dirtyRef = useRef(true);
  const elapsedRef = useRef(0);
  const [cursorPointer, setCursorPointer] = useState(false);

  stateRef.current = state;
  selectedRef.current = selectedHotspotId;
  dirtyRef.current = true;

  useEffect(() => {
    if (prevRoomRef.current !== roomId) {
      transitionRef.current = 1;
      prevRoomRef.current = roomId;
    }
    roomRef.current = roomId;
    hoveredRef.current = null;
    dirtyRef.current = true;
    setCursorPointer(false);
  }, [roomId]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const paint = () => {
      renderRoomFrame(
        ctx,
        roomRef.current,
        stateRef.current,
        elapsedRef.current,
        hoveredRef.current,
        selectedRef.current,
        transitionRef.current
      );
      dirtyRef.current = false;
    };

    paint();

    // Crisp retro pixel-art animation tick (~8 FPS = 125ms) with fast transition steps
    const timer = window.setInterval(() => {
      elapsedRef.current += 0.125;
      if (transitionRef.current > 0) {
        transitionRef.current = Math.max(0, transitionRef.current - 0.34);
      }
      paint();
    }, 125);

    let rafCheck = 0;
    const syncDirty = () => {
      if (dirtyRef.current) {
        paint();
      }
    };
    const onPointerEvent = () => {
      cancelAnimationFrame(rafCheck);
      rafCheck = requestAnimationFrame(syncDirty);
    };
    canvas.addEventListener('mousemove', onPointerEvent);
    canvas.addEventListener('click', onPointerEvent);
    canvas.addEventListener('mouseleave', onPointerEvent);

    // Keep pixel buffer sharp on window/container resize
    const resizeObs =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            dirtyRef.current = true;
            paint();
          })
        : null;
    resizeObs?.observe(canvas);

    return () => {
      window.clearInterval(timer);
      cancelAnimationFrame(rafCheck);
      resizeObs?.disconnect();
      canvas.removeEventListener('mousemove', onPointerEvent);
      canvas.removeEventListener('click', onPointerEvent);
      canvas.removeEventListener('mouseleave', onPointerEvent);
    };
  }, []);

  const toCanvasCoords = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: -1, y: -1, inside: false };
    return mapClientToLogicalCanvas(
      clientX,
      clientY,
      canvas.getBoundingClientRect()
    );
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!interactive) return;
    const { x, y, inside } = toCanvasCoords(e.clientX, e.clientY);
    const hit = inside ? hitTestHotspot(roomRef.current, x, y) : null;
    const nextId = hit ? hit.id : null;
    if (hoveredRef.current !== nextId) {
      hoveredRef.current = nextId;
      dirtyRef.current = true;
      setCursorPointer(Boolean(nextId));
    }
  };

  const handleMouseLeave = () => {
    hoveredRef.current = null;
    dirtyRef.current = true;
    setCursorPointer(false);
  };

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!interactive) return;
    const { x, y, inside } = toCanvasCoords(e.clientX, e.clientY);
    const hit = inside ? hitTestHotspot(roomRef.current, x, y) : null;
    dirtyRef.current = true;
    onSelectHotspot(hit);
  };

  const room = getRoomById(roomId);

  return (
    <div className="relative w-full h-full flex items-center justify-center bg-[#1F2433] overflow-hidden select-none">
      <canvas
        ref={canvasRef}
        width={CANVAS_W}
        height={CANVAS_H}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        onClick={handleClick}
        data-testid="room-canvas"
        data-room={roomId}
        aria-label={`Escena isométrica de ${room.name}`}
        className={`pixelated w-full h-full max-w-[1280px] max-h-[720px] object-contain ${
          cursorPointer ? 'cursor-pointer' : 'cursor-default'
        }`}
        style={{ aspectRatio: '16 / 9' }}
      />
    </div>
  );
}
