import { useEffect, useRef } from 'react';
import { PORTRAIT_SIZE, renderCharacterPortrait } from '../game/portraits';
import { DialogueCharacterId } from '../types/game';

interface PixelPortraitProps {
  character: DialogueCharacterId;
  size?: number;
  className?: string;
}

const ALT_NAMES: Record<DialogueCharacterId, string> = {
  marta: 'Retrato pixel art de Marta Domínguez',
  lucia: 'Retrato pixel art de Lucía Fernández',
  elena: 'Retrato pixel art de Elena Castro',
};

export default function PixelPortrait({
  character,
  size = 48,
  className = '',
}: PixelPortraitProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderCharacterPortrait(ctx, character);
  }, [character]);

  return (
    <canvas
      ref={canvasRef}
      width={PORTRAIT_SIZE}
      height={PORTRAIT_SIZE}
      role="img"
      aria-label={ALT_NAMES[character]}
      style={{ width: size, height: size }}
      className={`pixelated border-2 border-[#171923] bg-[#1F2433] shrink-0 ${className}`}
    />
  );
}
