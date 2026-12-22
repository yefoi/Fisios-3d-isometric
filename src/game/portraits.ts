import { DialogueCharacterId } from '../types/game';
import { PALETTE } from './isoRenderer';

export const PORTRAIT_SIZE = 32;

// Cohesive portrait skin/hair tones harmonizing with the 18-tone clinical palette
const SKIN = {
  light: '#E9CBB5',
  mid: '#D4A586',
  shadow: '#A87956',
  blush: '#E85656',
};

function px(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
}

function drawPortraitBackdrop(
  ctx: CanvasRenderingContext2D,
  bgMain: string,
  bgBand: string,
  accent: string
) {
  px(ctx, 0, 0, 32, 32, bgMain);
  // Subtle clinical tiled backdrop bands
  px(ctx, 0, 22, 32, 10, bgBand);
  px(ctx, 0, 21, 32, 1, PALETTE.ink);
  // Corner subtle clinical cross/accent
  px(ctx, 2, 2, 3, 1, accent);
  px(ctx, 3, 1, 1, 3, accent);
  // Subtle Bayer dither in upper corners
  ctx.fillStyle = bgBand;
  for (let y = 1; y < 8; y += 2) {
    for (let x = 24; x < 31; x += 2) {
      ctx.fillRect(x + ((y >> 1) & 1), y, 1, 1);
    }
  }
}

function drawHeadBase(ctx: CanvasRenderingContext2D) {
  // Neck + shadow under chin
  px(ctx, 13, 20, 6, 4, SKIN.mid);
  px(ctx, 13, 20, 6, 1, SKIN.shadow);
  px(ctx, 12, 20, 1, 4, PALETTE.ink);
  px(ctx, 19, 20, 1, 4, PALETTE.ink);

  // Face silhouette with dark pixel outline
  px(ctx, 10, 8, 12, 12, PALETTE.ink);
  px(ctx, 11, 7, 10, 14, PALETTE.ink);
  px(ctx, 11, 8, 10, 12, SKIN.light);
  // Right-side cheek shadow (matching top-left lighting of isometric rooms)
  px(ctx, 19, 9, 2, 10, SKIN.mid);
  px(ctx, 12, 19, 8, 1, SKIN.mid);
  // Ears
  px(ctx, 9, 13, 2, 3, SKIN.mid);
  px(ctx, 9, 13, 1, 3, PALETTE.ink);
  px(ctx, 21, 13, 2, 3, SKIN.shadow);
  px(ctx, 22, 13, 1, 3, PALETTE.ink);
}

/**
 * Draws a procedural 32x32 pixel-art portrait for Marta, Lucía, or Elena
 * onto the given 32x32 canvas context (with smoothing disabled).
 */
export function renderCharacterPortrait(
  ctx: CanvasRenderingContext2D,
  character: DialogueCharacterId
): void {
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, PORTRAIT_SIZE, PORTRAIT_SIZE);

  if (character === 'marta') {
    // Marta Domínguez · Directora (slate blazer, crisp white collar, hair bun, glasses)
    drawPortraitBackdrop(ctx, PALETTE.slateDark, PALETTE.void, PALETTE.amber);

    // Hair bun behind head
    px(ctx, 12, 2, 8, 4, PALETTE.ink);
    px(ctx, 13, 3, 6, 3, PALETTE.woodDark);
    px(ctx, 14, 3, 3, 1, PALETTE.woodMid);

    // Shoulders & director blazer
    px(ctx, 4, 24, 24, 8, PALETTE.ink);
    px(ctx, 5, 25, 22, 7, PALETTE.slateMid);
    px(ctx, 19, 25, 8, 7, PALETTE.slateDark);
    // Crisp white clinical shirt & lapels
    px(ctx, 12, 24, 8, 8, PALETTE.paper);
    px(ctx, 11, 24, 2, 6, PALETTE.steel);
    px(ctx, 19, 24, 2, 6, PALETTE.steel);
    // Small amber director lapel pin
    px(ctx, 9, 27, 2, 2, PALETTE.amber);

    drawHeadBase(ctx);

    // Pulled-back chestnut hair
    px(ctx, 9, 5, 14, 5, PALETTE.ink);
    px(ctx, 10, 6, 12, 4, PALETTE.woodDark);
    px(ctx, 11, 6, 7, 2, PALETTE.woodMid);
    px(ctx, 10, 9, 2, 4, PALETTE.woodDark);
    px(ctx, 20, 9, 2, 4, PALETTE.woodDark);

    // Rectangular executive glasses & eyes
    px(ctx, 11, 12, 4, 3, PALETTE.ink);
    px(ctx, 17, 12, 4, 3, PALETTE.ink);
    px(ctx, 15, 13, 2, 1, PALETTE.ink);
    px(ctx, 12, 13, 2, 1, PALETTE.paper);
    px(ctx, 18, 13, 2, 1, PALETTE.paper);
    px(ctx, 13, 13, 1, 1, PALETTE.void);
    px(ctx, 19, 13, 1, 1, PALETTE.void);
    // Composed smile
    px(ctx, 14, 17, 4, 1, PALETTE.woodDark);
    px(ctx, 18, 16, 1, 1, PALETTE.woodDark);
    return;
  }

  if (character === 'lucia') {
    // Lucía Fernández · Recepción (mint clinical scrubs, warm bob hair, headset & badge)
    drawPortraitBackdrop(ctx, PALETTE.slateDark, PALETTE.void, PALETTE.mint);

    // Back hair volume (warm bob)
    px(ctx, 8, 7, 16, 14, PALETTE.ink);
    px(ctx, 9, 8, 14, 12, PALETTE.woodMid);
    px(ctx, 19, 9, 4, 11, PALETTE.woodDark);

    // Shoulders & clinical mint uniform
    px(ctx, 4, 24, 24, 8, PALETTE.ink);
    px(ctx, 5, 25, 22, 7, PALETTE.mint);
    px(ctx, 19, 25, 8, 7, PALETTE.mintDark);
    // V-neck collar trim
    px(ctx, 13, 24, 6, 3, PALETTE.paper);
    px(ctx, 14, 25, 4, 2, SKIN.mid);
    // Reception ID badge
    px(ctx, 8, 27, 4, 3, PALETTE.paper);
    px(ctx, 9, 28, 2, 1, PALETTE.red);

    drawHeadBase(ctx);

    // Bangs / fringe
    px(ctx, 10, 6, 12, 4, PALETTE.woodMid);
    px(ctx, 11, 6, 6, 2, PALETTE.woodLight);
    px(ctx, 10, 9, 3, 2, PALETTE.woodMid);
    px(ctx, 19, 9, 3, 3, PALETTE.woodDark);

    // Friendly bright eyes + subtle cheek tint
    px(ctx, 12, 13, 2, 2, PALETTE.ink);
    px(ctx, 12, 13, 1, 1, PALETTE.paper);
    px(ctx, 18, 13, 2, 2, PALETTE.ink);
    px(ctx, 18, 13, 1, 1, PALETTE.paper);
    // Reception headset mic on left ear
    px(ctx, 9, 12, 2, 4, PALETTE.steel);
    px(ctx, 10, 16, 3, 1, PALETTE.ink);
    px(ctx, 12, 16, 1, 1, PALETTE.mint);
    // Warm smile
    px(ctx, 14, 17, 4, 1, PALETTE.woodDark);
    px(ctx, 13, 16, 1, 1, PALETTE.woodDark);
    px(ctx, 18, 16, 1, 1, PALETTE.woodDark);
    return;
  }

  // Elena Castro · Administración (steel cardigan, amber scarf, dark shoulder hair, glasses)
  drawPortraitBackdrop(ctx, PALETTE.slateDark, PALETTE.void, PALETTE.clinicalMid);

  // Dark shoulder-length hair behind head
  px(ctx, 8, 6, 16, 16, PALETTE.ink);
  px(ctx, 9, 7, 14, 14, PALETTE.void);
  px(ctx, 10, 7, 6, 3, PALETTE.slateDark);

  // Shoulders & steel-blue cardigan
  px(ctx, 4, 24, 24, 8, PALETTE.ink);
  px(ctx, 5, 25, 22, 7, PALETTE.steel);
  px(ctx, 19, 25, 8, 7, PALETTE.slateMid);
  // Warm amber scarf accent at collar
  px(ctx, 11, 23, 10, 4, PALETTE.ink);
  px(ctx, 12, 24, 8, 3, PALETTE.amber);
  px(ctx, 16, 24, 4, 3, PALETTE.amberDark);
  px(ctx, 14, 27, 4, 4, PALETTE.amber);

  drawHeadBase(ctx);

  // Side-parted dark hair
  px(ctx, 10, 6, 12, 4, PALETTE.void);
  px(ctx, 11, 6, 5, 2, PALETTE.slateDark);
  px(ctx, 10, 9, 2, 5, PALETTE.void);
  px(ctx, 20, 9, 2, 6, PALETTE.void);

  // Round analytical glasses
  px(ctx, 11, 12, 4, 3, PALETTE.clinicalMid);
  px(ctx, 17, 12, 4, 3, PALETTE.clinicalMid);
  px(ctx, 15, 13, 2, 1, PALETTE.clinicalMid);
  px(ctx, 12, 13, 2, 1, PALETTE.ink);
  px(ctx, 18, 13, 2, 1, PALETTE.ink);
  px(ctx, 12, 12, 1, 1, PALETTE.paper);
  px(ctx, 18, 12, 1, 1, PALETTE.paper);
  // Focused expression
  px(ctx, 14, 17, 4, 1, PALETTE.woodDark);
}
