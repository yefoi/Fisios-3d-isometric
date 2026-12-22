import { RoomId, VirtualState } from '../types/game';
import { getRoomById, HotspotDef } from './rooms';

export const CANVAS_W = 480;
export const CANVAS_H = 270;

/** Strict 18-tone cohesive clinical pixel-art palette */
export const PALETTE = {
  ink: '#171923',        // 1. Dark outline & deep shadow
  void: '#1F2433',       // 2. Background slate / chassis
  slateDark: '#2B3347',  // 3. Dark wall / shadow steel
  slateMid: '#3D4862',   // 4. Mid slate / server casing
  steel: '#556482',      // 5. Highlight steel / monitor frame
  clinicalMid: '#798AA8',// 6. Clinical blue-grey midtone
  wallLight: '#A4B4CC',  // 7. Light clinical wall
  tileLight: '#CFD9E8',  // 8. Light clinical floor tile
  paper: '#E9EFF7',      // 9. Crisp white / paper / whiteboard
  woodDark: '#4A3326',   // 10. Warm wood dark (right face)
  woodMid: '#78523A',    // 11. Warm wood mid (left face)
  woodLight: '#A87956',  // 12. Warm wood top (lit face)
  mintDark: '#2A6B5C',   // 13. Mint shadow / fixed dark
  mint: '#3FB892',       // 14. Mint bright / fixed LED / clinical upholstery
  redDark: '#9E3232',    // 15. Coral red shadow
  red: '#E85656',        // 16. Coral red alert / vulnerability / FTP
  amberDark: '#C77D26',  // 17. Amber shadow
  amber: '#F2B84B',      // 18. Amber warning / post-it / caution
} as const;

const ORIGIN_X = 240;
const ORIGIN_Y = 84;
const TILE_HW = 26; // 2:1 isometric half-width
const TILE_HH = 13; // 2:1 isometric half-height
const GRID_SIZE = 6;
const WALL_H = 68;

export function isoToScreen(gx: number, gy: number, gz = 0): { x: number; y: number } {
  return {
    x: Math.round(ORIGIN_X + (gx - gy) * TILE_HW),
    y: Math.round(ORIGIN_Y + (gx + gy) * TILE_HH - gz),
  };
}

/**
 * Pure coordinate mapper converting viewport CSS pointer coordinates into logical
 * 480x270 canvas coordinates while strictly respecting `object-contain` letterboxing,
 * arbitrary container aspect ratios, window resizing, and devicePixelRatio > 1.
 */
export function mapClientToLogicalCanvas(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number }
): { x: number; y: number; inside: boolean } {
  if (rect.width <= 0 || rect.height <= 0) {
    return { x: -1, y: -1, inside: false };
  }
  const targetAspect = CANVAS_W / CANVAS_H;
  const rectAspect = rect.width / rect.height;

  let drawW = rect.width;
  let drawH = rect.height;
  let offsetX = 0;
  let offsetY = 0;

  if (rectAspect > targetAspect) {
    // Pillarboxed left/right
    drawW = rect.height * targetAspect;
    offsetX = (rect.width - drawW) / 2;
  } else if (rectAspect < targetAspect) {
    // Letterboxed top/bottom
    drawH = rect.width / targetAspect;
    offsetY = (rect.height - drawH) / 2;
  }

  const localX = clientX - rect.left - offsetX;
  const localY = clientY - rect.top - offsetY;
  const x = (localX / drawW) * CANVAS_W;
  const y = (localY / drawH) * CANVAS_H;
  const inside = x >= 0 && x <= CANVAS_W && y >= 0 && y <= CANVAS_H;
  return { x, y, inside };
}

function drawPolygon(
  ctx: CanvasRenderingContext2D,
  pts: Array<{ x: number; y: number }>,
  fill: string,
  stroke?: string,
  alpha = 1
) {
  const prevAlpha = ctx.globalAlpha;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.moveTo(Math.round(pts[0].x), Math.round(pts[0].y));
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(Math.round(pts[i].x), Math.round(pts[i].y));
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.globalAlpha = prevAlpha;
}

function pxRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  outline?: string
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  ctx.fillStyle = fill;
  ctx.fillRect(rx, ry, rw, rh);
  if (outline) {
    ctx.fillStyle = outline;
    ctx.fillRect(rx, ry, rw, 1);
    ctx.fillRect(rx, ry + rh - 1, rw, 1);
    ctx.fillRect(rx, ry, 1, rh);
    ctx.fillRect(rx + rw - 1, ry, 1, rh);
  }
}

/** Draw subtle contact AO + diagonal cast shadow to the right on the floor */
function drawFurnitureShadow(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  gw: number,
  gd: number,
  heightPx: number
) {
  // Diagonal cast shadow projecting right (+gx) and slightly forward (+gy)
  const reachX = Math.min(1.15, Math.max(0.22, heightPx / 46));
  const reachY = reachX * 0.25;

  const b10 = isoToScreen(gx + gw, gy, 0);
  const b11 = isoToScreen(gx + gw, gy + gd, 0);
  const b01 = isoToScreen(gx, gy + gd, 0);
  const s10 = isoToScreen(gx + gw + reachX, gy + reachY, 0);
  const s11 = isoToScreen(gx + gw + reachX, gy + gd + reachY, 0);
  const s01 = isoToScreen(gx + reachX * 0.4, gy + gd + reachY, 0);

  // Projected diagonal shadow body
  drawPolygon(ctx, [b10, s10, s11, s01, b01, b11], PALETTE.ink, undefined, 0.28);

  // Subtle dithered pixel edge along shadow tip
  ctx.fillStyle = PALETTE.ink;
  ctx.globalAlpha = 0.22;
  for (let i = 0; i < 4; i++) {
    const t = i / 3;
    const sx = Math.round(s10.x + (s11.x - s10.x) * t);
    const sy = Math.round(s10.y + (s11.y - s10.y) * t);
    ctx.fillRect(sx + 1, sy, 2, 1);
  }
  ctx.globalAlpha = 1;

  // Tight contact Ambient Occlusion rim directly under furniture base
  const ao00 = isoToScreen(gx - 0.05, gy - 0.05, 0);
  const ao10 = isoToScreen(gx + gw + 0.08, gy - 0.05, 0);
  const ao11 = isoToScreen(gx + gw + 0.08, gy + gd + 0.08, 0);
  const ao01 = isoToScreen(gx - 0.05, gy + gd + 0.08, 0);
  drawPolygon(ctx, [ao00, ao10, ao11, ao01], PALETTE.ink, undefined, 0.36);
}

/** Draw an isometric 2:1 floor tile with ceramic bevel or wood-plank dithering */
export function drawIsoTile(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  fill: string,
  ditherColor?: string,
  isWood = false
) {
  const top = isoToScreen(gx, gy);
  const right = isoToScreen(gx + 1, gy);
  const bottom = isoToScreen(gx + 1, gy + 1);
  const left = isoToScreen(gx, gy + 1);
  drawPolygon(ctx, [top, right, bottom, left], fill, PALETTE.ink);

  // Subtle top-left tile bevel highlight
  ctx.fillStyle = PALETTE.paper;
  ctx.globalAlpha = isWood ? 0.09 : 0.14;
  ctx.fillRect(top.x - 4, top.y + 3, 2, 1);
  ctx.fillRect(top.x - 8, top.y + 5, 2, 1);
  ctx.fillRect(top.x + 2, top.y + 3, 2, 1);
  ctx.globalAlpha = 1;

  if (ditherColor) {
    ctx.fillStyle = ditherColor;
    const cx = top.x;
    const cy = top.y + TILE_HH;
    if (isWood) {
      // Parquet plank grain & staggered knots
      ctx.globalAlpha = 0.55;
      ctx.fillRect(cx - 10, cy - 2, 6, 1);
      ctx.fillRect(cx - 2, cy + 2, 8, 1);
      ctx.fillRect(cx + 4, cy - 4, 5, 1);
      ctx.fillRect(cx - 6, cy + 5, 6, 1);
      ctx.fillRect(cx - 1, cy - 6, 3, 1);
      ctx.globalAlpha = 1;
    } else {
      // Ordered Bayer-style clinical ceramic speckle dithering
      ctx.globalAlpha = 0.45;
      ctx.fillRect(cx - 10, cy, 2, 1);
      ctx.fillRect(cx - 4, cy - 3, 2, 1);
      ctx.fillRect(cx + 2, cy + 2, 2, 1);
      ctx.fillRect(cx + 8, cy - 1, 2, 1);
      ctx.fillRect(cx - 2, cy + 5, 2, 1);
      ctx.fillRect(cx + 4, cy - 5, 2, 1);
      ctx.globalAlpha = 1;
    }
  }
}

/** Draw a 3-tone shaded isometric box with dark pixel outline, optional floor shadow & wood grain */
export function drawIsoBox(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  gw: number,
  gd: number,
  gh: number,
  topColor: string,
  leftColor: string,
  rightColor: string,
  baseZ = 0,
  castShadow = true
) {
  if (castShadow && baseZ === 0) {
    drawFurnitureShadow(ctx, gx, gy, gw, gd, gh);
  }

  const p00 = isoToScreen(gx, gy, baseZ);
  const p10 = isoToScreen(gx + gw, gy, baseZ);
  const p11 = isoToScreen(gx + gw, gy + gd, baseZ);
  const p01 = isoToScreen(gx, gy + gd, baseZ);

  const t00 = isoToScreen(gx, gy, baseZ + gh);
  const t10 = isoToScreen(gx + gw, gy, baseZ + gh);
  const t11 = isoToScreen(gx + gw, gy + gd, baseZ + gh);
  const t01 = isoToScreen(gx, gy + gd, baseZ + gh);

  // Left visible face (gy + gd side)
  drawPolygon(ctx, [p01, p11, t11, t01], leftColor, PALETTE.ink);
  // Right visible face (gx + gw side, deepest shadow)
  drawPolygon(ctx, [p11, p10, t10, t11], rightColor, PALETTE.ink);
  // Top lit face
  drawPolygon(ctx, [t00, t10, t11, t01], topColor, PALETTE.ink);

  // Wood grain pixel dithering when using warm wood palette
  if (topColor === PALETTE.woodLight) {
    ctx.fillStyle = PALETTE.woodMid;
    ctx.globalAlpha = 0.45;
    const midX = Math.round((t00.x + t11.x) / 2);
    const midY = Math.round((t00.y + t11.y) / 2);
    ctx.fillRect(midX - 6, midY - 1, 5, 1);
    ctx.fillRect(midX + 2, midY + 1, 4, 1);
    ctx.fillRect(midX - 2, midY + 3, 5, 1);
    ctx.globalAlpha = 1;
  }

  // Crisp top specular pixel highlight
  ctx.fillStyle = PALETTE.paper;
  ctx.globalAlpha = 0.16;
  ctx.fillRect(t00.x - 1, t00.y + 1, 3, 1);
  ctx.fillRect(t01.x + 2, t01.y, 2, 1);
  ctx.globalAlpha = 1;
  void p00;
}

/** Draw the two cutaway back walls, baseboards, wall-floor ambient occlusion, and floor slab */
export function drawWall(
  ctx: CanvasRenderingContext2D,
  wallLeftColor: string,
  wallRightColor: string,
  floorPrimary: string,
  floorSecondary: string,
  isWoodFloor = false
) {
  const cTop = isoToScreen(0, 0, WALL_H);
  const cMid = isoToScreen(0, 0, 0);
  const lTop = isoToScreen(0, GRID_SIZE, WALL_H);
  const lBot = isoToScreen(0, GRID_SIZE, 0);
  const rTop = isoToScreen(GRID_SIZE, 0, WALL_H);
  const rBot = isoToScreen(GRID_SIZE, 0, 0);
  const fBot = isoToScreen(GRID_SIZE, GRID_SIZE, 0);

  // Left back wall (brighter side)
  drawPolygon(ctx, [cMid, lBot, lTop, cTop], wallLeftColor, PALETTE.ink);
  // Right back wall (darker side)
  drawPolygon(ctx, [cMid, rBot, rTop, cTop], wallRightColor, PALETTE.ink);

  // Subtle vertical corner ambient occlusion at the inner wall seam (0,0)
  for (let z = 6; z < WALL_H - 2; z += 2) {
    const p = isoToScreen(0, 0, z);
    ctx.fillStyle = PALETTE.ink;
    ctx.globalAlpha = 0.25;
    ctx.fillRect(p.x - 2, p.y, 4, 2);
    ctx.globalAlpha = 0.12;
    ctx.fillRect(p.x - 4, p.y, 2, 1);
    ctx.fillRect(p.x + 2, p.y, 2, 1);
  }
  ctx.globalAlpha = 1;

  // Subtle horizontal wall panel molding trim
  const lRail = isoToScreen(0, GRID_SIZE, 34);
  const cRail = isoToScreen(0, 0, 34);
  const rRail = isoToScreen(GRID_SIZE, 0, 34);
  ctx.strokeStyle = PALETTE.ink;
  ctx.globalAlpha = 0.18;
  ctx.beginPath();
  ctx.moveTo(lRail.x, lRail.y);
  ctx.lineTo(cRail.x, cRail.y);
  ctx.lineTo(rRail.x, rRail.y);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Baseboard trim
  const lSkirt = isoToScreen(0, GRID_SIZE, 6);
  const cSkirt = isoToScreen(0, 0, 6);
  const rSkirt = isoToScreen(GRID_SIZE, 0, 6);
  drawPolygon(ctx, [cMid, lBot, lSkirt, cSkirt], PALETTE.slateDark, PALETTE.ink);
  drawPolygon(ctx, [cMid, rBot, rSkirt, cSkirt], PALETTE.void, PALETTE.ink);

  // Wall top thickness cap
  const wallThick = 5;
  drawPolygon(
    ctx,
    [
      { x: cTop.x, y: cTop.y - wallThick },
      { x: rTop.x, y: rTop.y - wallThick },
      rTop,
      cTop,
    ],
    PALETTE.steel,
    PALETTE.ink
  );
  drawPolygon(
    ctx,
    [
      { x: cTop.x, y: cTop.y - wallThick },
      { x: lTop.x, y: lTop.y - wallThick },
      lTop,
      cTop,
    ],
    PALETTE.clinicalMid,
    PALETTE.ink
  );

  // Floor tiles with checkerboard + texture dithering
  for (let gx = 0; gx < GRID_SIZE; gx++) {
    for (let gy = 0; gy < GRID_SIZE; gy++) {
      const even = (gx + gy) % 2 === 0;
      const fill = even ? floorPrimary : floorSecondary;
      const dither = isWoodFloor
        ? even
          ? PALETTE.woodMid
          : PALETTE.woodDark
        : even
        ? floorSecondary
        : PALETTE.steel;
      drawIsoTile(ctx, gx, gy, fill, dither, isWoodFloor);
    }
  }

  // Subtle Ambient Occlusion strip along wall-floor junction (both walls)
  const aoLeftInner = isoToScreen(0.28, GRID_SIZE, 0);
  const aoCornerInner = isoToScreen(0.28, 0.28, 0);
  const aoRightInner = isoToScreen(GRID_SIZE, 0.28, 0);
  drawPolygon(ctx, [cMid, lBot, aoLeftInner, aoCornerInner], PALETTE.ink, undefined, 0.28);
  drawPolygon(ctx, [cMid, rBot, aoRightInner, aoCornerInner], PALETTE.ink, undefined, 0.34);

  // Dithered pixel AO falloff dots along the wall-floor perimeter
  ctx.fillStyle = PALETTE.ink;
  ctx.globalAlpha = 0.22;
  for (let i = 0; i < 18; i++) {
    const pL = isoToScreen(0.32 + (i % 2) * 0.08, (i / 18) * GRID_SIZE, 0);
    ctx.fillRect(pL.x, pL.y, 2, 1);
    const pR = isoToScreen((i / 18) * GRID_SIZE, 0.32 + (i % 2) * 0.08, 0);
    ctx.fillRect(pR.x, pR.y, 2, 1);
  }
  ctx.globalAlpha = 1;

  // Cutaway floor slab thickness beneath front edges
  const slabH = 10;
  drawPolygon(
    ctx,
    [
      lBot,
      fBot,
      { x: fBot.x, y: fBot.y + slabH },
      { x: lBot.x, y: lBot.y + slabH },
    ],
    PALETTE.slateMid,
    PALETTE.ink
  );
  drawPolygon(
    ctx,
    [
      fBot,
      rBot,
      { x: rBot.x, y: rBot.y + slabH },
      { x: fBot.x, y: fBot.y + slabH },
    ],
    PALETTE.slateDark,
    PALETTE.ink
  );
}

/** Generic procedural pixel-art alert/ok badge floating above an object */
export function drawSpriteAlertBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  ok: boolean,
  time: number
) {
  const bob = Math.round(Math.sin(time * 4) * 1.5);
  const bx = Math.round(x - 6);
  const by = Math.round(y + bob);
  pxRect(ctx, bx, by, 12, 12, ok ? PALETTE.mint : PALETTE.red, PALETTE.ink);
  pxRect(ctx, bx + 1, by + 1, 10, 2, ok ? PALETTE.paper : PALETTE.amber);
  ctx.fillStyle = PALETTE.ink;
  if (ok) {
    // Crisp pixel checkmark
    ctx.fillRect(bx + 3, by + 6, 2, 2);
    ctx.fillRect(bx + 5, by + 7, 2, 2);
    ctx.fillRect(bx + 7, by + 5, 2, 2);
    ctx.fillRect(bx + 8, by + 4, 2, 2);
  } else {
    // Crisp pixel exclamation mark
    ctx.fillRect(bx + 5, by + 4, 2, 4);
    ctx.fillRect(bx + 5, by + 9, 2, 2);
  }
}

/** Draw a small pixel rug/mat with stitched border dithering */
function drawIsoRug(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  gw: number,
  gd: number,
  mainColor: string,
  borderColor: string
) {
  const p00 = isoToScreen(gx, gy, 1);
  const p10 = isoToScreen(gx + gw, gy, 1);
  const p11 = isoToScreen(gx + gw, gy + gd, 1);
  const p01 = isoToScreen(gx, gy + gd, 1);
  drawPolygon(ctx, [p00, p10, p11, p01], borderColor, PALETTE.ink);

  const i00 = isoToScreen(gx + 0.15, gy + 0.15, 1);
  const i10 = isoToScreen(gx + gw - 0.15, gy + 0.15, 1);
  const i11 = isoToScreen(gx + gw - 0.15, gy + gd - 0.15, 1);
  const i01 = isoToScreen(gx + 0.15, gy + gd - 0.15, 1);
  drawPolygon(ctx, [i00, i10, i11, i01], mainColor);

  // Subtle woven rug dither pixels
  const center = isoToScreen(gx + gw / 2, gy + gd / 2, 1);
  ctx.fillStyle = PALETTE.ink;
  ctx.globalAlpha = 0.2;
  for (let dx = -16; dx <= 16; dx += 8) {
    ctx.fillRect(center.x + dx, center.y - 3, 2, 1);
    ctx.fillRect(center.x + dx + 4, center.y + 3, 2, 1);
  }
  ctx.globalAlpha = 1;
}

/** Draw a pixel potted plant for clinical warmth */
function drawPlant(ctx: CanvasRenderingContext2D, gx: number, gy: number) {
  drawIsoBox(ctx, gx, gy, 0.55, 0.55, 11, PALETTE.woodLight, PALETTE.woodMid, PALETTE.woodDark);
  const top = isoToScreen(gx + 0.28, gy + 0.28, 12);
  pxRect(ctx, top.x - 5, top.y - 10, 10, 8, PALETTE.mintDark, PALETTE.ink);
  pxRect(ctx, top.x - 7, top.y - 7, 5, 5, PALETTE.mint, PALETTE.ink);
  pxRect(ctx, top.x + 2, top.y - 8, 5, 5, PALETTE.mint, PALETTE.ink);
  pxRect(ctx, top.x - 2, top.y - 13, 5, 5, PALETTE.mint, PALETTE.ink);
}

// =========================================================================
// ROOM-SPECIFIC PROCEDURAL PIXEL ART RENDERERS
// =========================================================================

function drawAlmacenRoom(ctx: CanvasRenderingContext2D, state: VirtualState, time: number) {
  // Subtle anti-static mat in front of racks
  drawIsoRug(ctx, 1.5, 2.2, 2.2, 2.0, PALETTE.slateMid, PALETTE.slateDark);

  // 1. dc-fisios (Windows Server rack) at (0.3, 2.4)
  drawIsoBox(
    ctx,
    0.3,
    2.4,
    1.1,
    1.0,
    46,
    PALETTE.wallLight,
    PALETTE.clinicalMid,
    PALETTE.slateMid
  );
  // Front server slots & asynchronous blinking LEDs on dc-fisios
  const dcFace = isoToScreen(1.4, 2.9, 34);
  const dcOk = state.findings.find((f) => f.id === 12)?.status === 'corregido';
  const dcRates = [2.1, 3.7, 1.6, 4.3];
  for (let row = 0; row < 4; row++) {
    pxRect(ctx, dcFace.x - 10, dcFace.y + row * 8, 14, 5, PALETTE.void, PALETTE.ink);
    const phase = Math.sin(time * dcRates[row] + row * 1.9);
    const ledOn = phase > 0;
    const actBlink = Math.sin(time * (dcRates[row] * 1.8) + row) > 0.35;
    ctx.fillStyle = dcOk
      ? ledOn
        ? PALETTE.mint
        : PALETTE.mintDark
      : ledOn
      ? PALETTE.amber
      : PALETTE.red;
    ctx.fillRect(dcFace.x - 8, dcFace.y + row * 8 + 2, 2, 2);
    ctx.fillStyle = actBlink ? PALETTE.mint : PALETTE.steel;
    ctx.fillRect(dcFace.x - 4, dcFace.y + row * 8 + 2, 2, 1);
    ctx.fillStyle = PALETTE.steel;
    ctx.fillRect(dcFace.x - 1, dcFace.y + row * 8 + 2, 3, 1);
  }

  // 2. srv-fisios (Linux Rack) at (0.3, 1.0)
  drawIsoBox(
    ctx,
    0.3,
    1.0,
    1.15,
    1.1,
    54,
    PALETTE.tileLight,
    PALETTE.clinicalMid,
    PALETTE.slateDark
  );
  const srvFace = isoToScreen(1.45, 1.55, 42);
  const srvSecured =
    state.users.kali?.password !== 'kali' &&
    !state.services.ssh.active &&
    state.services['fisios-agenda'].active;
  const sshActive = state.services.ssh.active;
  const srvRates = [3.1, 5.2, 2.4, 4.7, 3.9];
  for (let u = 0; u < 5; u++) {
    pxRect(ctx, srvFace.x - 11, srvFace.y + u * 8, 16, 6, PALETTE.void, PALETTE.ink);
    const blink = Math.sin(time * srvRates[u] + u * 2.3) > 0;
    const diskActivity = Math.sin(time * (srvRates[u] * 2.1) + u * 1.1) > 0.45;
    const ledColor = sshActive
      ? blink
        ? PALETTE.amber
        : PALETTE.amberDark
      : srvSecured
      ? blink
        ? PALETTE.mint
        : PALETTE.mintDark
      : blink
      ? PALETTE.red
      : PALETTE.redDark;
    ctx.fillStyle = ledColor;
    ctx.fillRect(srvFace.x - 9, srvFace.y + u * 8 + 2, 2, 2);
    ctx.fillStyle = state.services['fisios-agenda'].active
      ? diskActivity
        ? PALETTE.paper
        : PALETTE.mint
      : PALETTE.red;
    ctx.fillRect(srvFace.x - 5, srvFace.y + u * 8 + 2, 2, 2);
    ctx.fillStyle = PALETTE.clinicalMid;
    ctx.fillRect(srvFace.x - 1, srvFace.y + u * 8 + 2, 4, 1);
  }

  // 3. Termo de agua (hot water heater) mounted right beside srv-fisios at (0.3, 0.1)
  const termoBase = isoToScreen(0.65, 0.3, 18);
  // Wall cast shadow behind/right of termo
  pxRect(ctx, termoBase.x + 10, termoBase.y - 29, 4, 38, PALETTE.ink);
  // Pipes going down
  pxRect(ctx, termoBase.x - 4, termoBase.y + 8, 2, 16, PALETTE.red);
  pxRect(ctx, termoBase.x + 2, termoBase.y + 8, 2, 16, PALETTE.clinicalMid);
  // Cylinder body (pixel art shaded)
  pxRect(ctx, termoBase.x - 10, termoBase.y - 32, 20, 40, PALETTE.paper, PALETTE.ink);
  pxRect(ctx, termoBase.x + 2, termoBase.y - 31, 7, 38, PALETTE.tileLight);
  pxRect(ctx, termoBase.x - 9, termoBase.y - 31, 3, 38, PALETTE.wallLight);
  // Temperature gauge
  pxRect(ctx, termoBase.x - 4, termoBase.y - 10, 8, 6, PALETTE.slateDark, PALETTE.ink);
  ctx.fillStyle = PALETTE.red;
  ctx.fillRect(termoBase.x - 2, termoBase.y - 8, 4, 2);

  // Animated steam particles rising from the termo!
  for (let i = 0; i < 6; i++) {
    const phase = (time * 0.95 + i * 0.18) % 1;
    const sx =
      termoBase.x - 7 + (i % 3) * 5 + Math.round(Math.sin(time * 2.8 + i * 1.4) * 2.5);
    const sy = termoBase.y - 34 - Math.round(phase * 22);
    ctx.fillStyle = phase < 0.45 ? PALETTE.paper : PALETTE.wallLight;
    ctx.globalAlpha = 1 - phase * 0.7;
    ctx.fillRect(sx, sy, phase < 0.5 ? 3 : 2, 2);
  }
  ctx.globalAlpha = 1;

  // Water drip onto floor + tiny wet puddle
  const dripPhase = (time * 1.8) % 1;
  const dripY = termoBase.y + 10 + Math.round(dripPhase * 18);
  ctx.fillStyle = PALETTE.tileLight;
  ctx.fillRect(termoBase.x - 5, dripY, 2, 3);
  if (dripPhase > 0.8) {
    ctx.fillStyle = PALETTE.paper;
    ctx.fillRect(termoBase.x - 7, termoBase.y + 28, 6, 1);
  }
  drawSpriteAlertBadge(
    ctx,
    termoBase.x,
    termoBase.y - 46,
    state.findings.find((f) => f.id === 1)?.status !== 'pendiente',
    time
  );

  // 4. Ventana on the right back wall (gx=1.5..3.3, gy=0)
  const wTL = isoToScreen(1.5, 0, 56);
  const wTR = isoToScreen(3.3, 0, 56);
  const wBR = isoToScreen(3.3, 0, 26);
  const wBL = isoToScreen(1.5, 0, 26);
  drawPolygon(ctx, [wTL, wTR, wBR, wBL], PALETTE.ink);
  const skyColor = state.flags.windowClosed ? PALETTE.steel : PALETTE.clinicalMid;
  drawPolygon(
    ctx,
    [
      { x: wTL.x + 2, y: wTL.y + 2 },
      { x: wTR.x - 2, y: wTR.y + 2 },
      { x: wBR.x - 2, y: wBR.y - 2 },
      { x: wBL.x + 2, y: wBL.y - 2 },
    ],
    skyColor,
    PALETTE.paper
  );
  if (!state.flags.windowClosed) {
    // Open angled sash sticking into the room
    const sashOut = { x: wTL.x + 14, y: wTL.y + 14 };
    const sashBot = { x: wBL.x + 14, y: wBL.y + 14 };
    drawPolygon(ctx, [wTL, sashOut, sashBot, wBL], PALETTE.wallLight, PALETTE.ink);
    // Drifting dust pixels blowing inside
    for (let d = 0; d < 3; d++) {
      const p = (time * 0.9 + d * 0.33) % 1;
      ctx.fillStyle = PALETTE.amber;
      ctx.fillRect(
        Math.round(wTL.x + 12 + p * 18),
        Math.round(wTL.y + 18 + d * 6 + Math.sin(time * 4 + d) * 2),
        2,
        2
      );
    }
  } else {
    // Closed window crossbar
    ctx.strokeStyle = PALETTE.paper;
    ctx.beginPath();
    ctx.moveTo(Math.round((wTL.x + wTR.x) / 2), Math.round((wTL.y + wTR.y) / 2));
    ctx.lineTo(Math.round((wBL.x + wBR.x) / 2), Math.round((wBL.y + wBR.y) / 2));
    ctx.stroke();
  }
  drawSpriteAlertBadge(ctx, (wTL.x + wTR.x) / 2, wTL.y - 8, state.flags.windowClosed, time);

  // 5. Caja de luz (electrical breaker box) on right wall at gx=4.1..5.0
  const boxTL = isoToScreen(4.1, 0, 50);
  const boxTR = isoToScreen(5.0, 0, 50);
  const boxBR = isoToScreen(5.0, 0, 22);
  const boxBL = isoToScreen(4.1, 0, 22);
  // Subtle drop shadow right of box
  drawPolygon(
    ctx,
    [
      { x: boxTR.x, y: boxTR.y + 2 },
      { x: boxTR.x + 3, y: boxTR.y + 3 },
      { x: boxBR.x + 3, y: boxBR.y + 2 },
      boxBR,
    ],
    PALETTE.ink,
    undefined,
    0.45
  );
  drawPolygon(ctx, [boxTL, boxTR, boxBR, boxBL], PALETTE.wallLight, PALETTE.ink);
  const bcx = Math.round((boxTL.x + boxBR.x) / 2);
  const bcy = Math.round((boxTL.y + boxBR.y) / 2);
  pxRect(ctx, bcx - 4, bcy - 5, 8, 10, PALETTE.amber, PALETTE.ink);
  ctx.fillStyle = PALETTE.ink;
  ctx.fillRect(bcx - 1, bcy - 3, 2, 3);
  ctx.fillRect(bcx, bcy, 2, 3);

  // 6. Enchufe sin SAI + regleta y cables en el suelo (gx=2.4, gy=2.0)
  const plugOrigin = isoToScreen(1.4, 2.0, 4);
  const stripPos = isoToScreen(2.7, 2.2, 2);
  const wallOutlet = isoToScreen(3.8, 0.2, 12);
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(plugOrigin.x, plugOrigin.y);
  ctx.lineTo(stripPos.x, stripPos.y);
  ctx.lineTo(wallOutlet.x, wallOutlet.y);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.amber;
  ctx.lineWidth = 1;
  ctx.stroke();

  drawIsoBox(ctx, 2.4, 2.0, 0.9, 0.4, 4, PALETTE.paper, PALETTE.tileLight, PALETTE.clinicalMid);
  const saiAudited =
    state.findings.find((f) => f.id === 3)?.status !== 'pendiente' ||
    state.budgetQuiz.section2Solved;
  if (!saiAudited && Math.floor(time * 6) % 3 === 0) {
    ctx.fillStyle = PALETTE.red;
    ctx.fillRect(stripPos.x - 2, stripPos.y - 8, 2, 2);
    ctx.fillStyle = PALETTE.amber;
    ctx.fillRect(stripPos.x + 2, stripPos.y - 10, 2, 2);
  }
  drawSpriteAlertBadge(ctx, stripPos.x + 4, stripPos.y - 24, saiAudited, time);

  // Technical laptop V1 resting on a folding stool (foreground left) with blinking terminal cursor
  drawIsoBox(ctx, 1.8, 4.2, 1.0, 0.8, 16, PALETTE.woodLight, PALETTE.woodMid, PALETTE.woodDark);
  const lapPos = isoToScreen(2.3, 4.5, 17);
  pxRect(ctx, lapPos.x - 9, lapPos.y - 10, 18, 11, PALETTE.void, PALETTE.ink);
  pxRect(ctx, lapPos.x - 7, lapPos.y - 8, 14, 7, PALETTE.slateDark);
  ctx.fillStyle = PALETTE.mint;
  ctx.fillRect(lapPos.x - 5, lapPos.y - 6, 6, 1);
  ctx.fillRect(lapPos.x - 5, lapPos.y - 4, 8, 1);
  if (Math.floor(time * 3) % 2 === 0) {
    ctx.fillStyle = PALETTE.paper;
    ctx.fillRect(lapPos.x + 4, lapPos.y - 4, 2, 2);
  }
}

function drawRecepcionRoom(ctx: CanvasRenderingContext2D, state: VirtualState, time: number) {
  // Clinic logo plaque on left wall ("FISIOS")
  const signTL = isoToScreen(0, 1.2, 54);
  const signTR = isoToScreen(0, 3.6, 54);
  const signBR = isoToScreen(0, 3.6, 36);
  const signBL = isoToScreen(0, 1.2, 36);
  drawPolygon(ctx, [signTL, signTR, signBR, signBL], PALETTE.mintDark, PALETTE.ink);
  const scx = Math.round((signTL.x + signBR.x) / 2);
  const scy = Math.round((signTL.y + signBR.y) / 2);
  pxRect(ctx, scx - 2, scy - 5, 4, 10, PALETTE.paper);
  pxRect(ctx, scx - 5, scy - 2, 10, 4, PALETTE.paper);

  // Door to Almacén on right back wall
  const dTL = isoToScreen(0.5, 0, 52);
  const dTR = isoToScreen(1.7, 0, 52);
  const dBR = isoToScreen(1.7, 0, 0);
  const dBL = isoToScreen(0.5, 0, 0);
  drawPolygon(ctx, [dTL, dTR, dBR, dBL], PALETTE.slateMid, PALETTE.ink);
  pxRect(ctx, dTL.x + 8, dTL.y + 24, 3, 3, PALETTE.amber);

  // Reception warm wooden L-counter with cast shadows & AO
  drawIsoBox(ctx, 1.0, 2.2, 2.6, 0.9, 24, PALETTE.woodLight, PALETTE.woodMid, PALETTE.woodDark);
  drawIsoBox(ctx, 1.0, 3.1, 0.9, 1.6, 24, PALETTE.woodLight, PALETTE.woodMid, PALETTE.woodDark);

  // 1. Monitor with lit animated screen, blinking cursor & yellow Post-It ("recepcion")
  const monBase = isoToScreen(2.0, 2.5, 25);
  // Soft screen glow cast onto wooden counter in front of monitor
  ctx.fillStyle = PALETTE.mint;
  ctx.globalAlpha = 0.16;
  ctx.fillRect(monBase.x - 10, monBase.y - 1, 20, 4);
  ctx.globalAlpha = 1;

  pxRect(ctx, monBase.x - 14, monBase.y - 22, 28, 19, PALETTE.slateMid, PALETTE.ink);
  pxRect(ctx, monBase.x - 12, monBase.y - 20, 24, 14, PALETTE.void);
  // Subtle lit screen tint + animated calendar lines & blinking cursor
  pxRect(ctx, monBase.x - 11, monBase.y - 19, 22, 12, PALETTE.slateDark);
  ctx.fillStyle = PALETTE.mint;
  ctx.fillRect(monBase.x - 10, monBase.y - 18, 14, 2);
  ctx.fillStyle = PALETTE.tileLight;
  ctx.fillRect(monBase.x - 10, monBase.y - 14, 16, 2);
  ctx.fillStyle = PALETTE.clinicalMid;
  ctx.fillRect(monBase.x - 10, monBase.y - 10, 10, 2);
  // Blinking pixel cursor on reception screen
  if (Math.floor(time * 2.5) % 2 === 0) {
    ctx.fillStyle = PALETTE.paper;
    ctx.fillRect(monBase.x + 2, monBase.y - 10, 2, 2);
  }
  // Power LED on bezel
  ctx.fillStyle = PALETTE.mint;
  ctx.fillRect(monBase.x - 12, monBase.y - 5, 2, 1);
  // Monitor stand
  pxRect(ctx, monBase.x - 3, monBase.y - 3, 6, 4, PALETTE.slateDark, PALETTE.ink);

  const positFixed = state.flags.postitRemoved || Boolean(state.users.lucia);
  if (!positFixed) {
    pxRect(ctx, monBase.x + 7, monBase.y - 9, 9, 9, PALETTE.amber, PALETTE.ink);
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(monBase.x + 9, monBase.y - 6, 5, 1);
    ctx.fillRect(monBase.x + 9, monBase.y - 4, 4, 1);
  }
  drawSpriteAlertBadge(ctx, monBase.x, monBase.y - 34, positFixed, time);

  // 2. Exposed clinical folder on left wing of counter
  const folPos = isoToScreen(1.4, 3.8, 25);
  pxRect(ctx, folPos.x - 9, folPos.y - 3, 21, 12, PALETTE.ink);
  pxRect(ctx, folPos.x - 10, folPos.y - 5, 20, 12, PALETTE.paper, PALETTE.ink);
  pxRect(ctx, folPos.x - 8, folPos.y - 3, 7, 8, PALETTE.tileLight);
  ctx.fillStyle = PALETTE.red;
  ctx.fillRect(folPos.x + 2, folPos.y - 2, 5, 2);
  ctx.fillStyle = PALETTE.slateMid;
  ctx.fillRect(folPos.x + 2, folPos.y + 2, 6, 1);
  const folderAudited = state.findings.find((f) => f.id === 8)?.status !== 'pendiente';
  drawSpriteAlertBadge(ctx, folPos.x, folPos.y - 19, folderAudited, time);

  // 3. Multifunction printer on right cabinet sending animated RED FTP packets toward Almacén door
  drawIsoBox(ctx, 3.8, 1.4, 1.3, 1.1, 18, PALETTE.tileLight, PALETTE.wallLight, PALETTE.clinicalMid);
  drawIsoBox(ctx, 3.9, 1.5, 1.1, 0.9, 14, PALETTE.paper, PALETTE.tileLight, PALETTE.steel, 18, false);
  const prTop = isoToScreen(4.45, 1.95, 32);
  pxRect(ctx, prTop.x - 10, prTop.y - 4, 20, 4, PALETTE.slateMid, PALETTE.ink);
  ctx.fillStyle = Math.floor(time * 4) % 2 === 0 ? PALETTE.mint : PALETTE.paper;
  ctx.fillRect(prTop.x + 6, prTop.y - 3, 2, 2);

  const doorTarget = isoToScreen(1.1, 0.1, 26);
  const ftpAudited = state.findings.find((f) => f.id === 7)?.status !== 'pendiente';
  ctx.strokeStyle = ftpAudited ? PALETTE.mintDark : PALETTE.redDark;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(prTop.x - 4, prTop.y - 6);
  ctx.lineTo(doorTarget.x, doorTarget.y);
  ctx.stroke();
  ctx.setLineDash([]);

  for (let i = 0; i < 3; i++) {
    const t = (time * 0.55 + i / 3) % 1;
    const px = Math.round(prTop.x - 4 + (doorTarget.x - (prTop.x - 4)) * t);
    const py = Math.round(prTop.y - 6 + (doorTarget.y - (prTop.y - 6)) * t - Math.sin(t * Math.PI) * 14);
    pxRect(
      ctx,
      px - 4,
      py - 3,
      8,
      6,
      ftpAudited ? PALETTE.mint : PALETTE.red,
      PALETTE.ink
    );
    ctx.fillStyle = PALETTE.paper;
    ctx.fillRect(px - 2, py - 1, 4, 2);
  }
  drawSpriteAlertBadge(ctx, prTop.x + 2, prTop.y - 20, ftpAudited, time);

  drawPlant(ctx, 4.9, 4.6);
}

function drawEsperaRoom(ctx: CanvasRenderingContext2D, state: VirtualState, time: number) {
  // Soft mint waiting room rug
  drawIsoRug(ctx, 1.5, 1.8, 3.0, 2.5, PALETTE.mintDark, PALETTE.slateMid);

  // Clinical waiting chairs along back right wall (3 seats)
  for (let i = 0; i < 3; i++) {
    const gx = 2.0 + i * 1.15;
    const gy = 0.5;
    drawIsoBox(ctx, gx, gy, 0.9, 0.8, 12, PALETTE.mint, PALETTE.mintDark, PALETTE.slateDark);
    drawIsoBox(ctx, gx, gy, 0.9, 0.25, 16, PALETTE.mint, PALETTE.mintDark, PALETTE.slateDark, 12, false);
  }

  // Two armchairs on front-left
  for (let i = 0; i < 2; i++) {
    const gx = 0.6;
    const gy = 3.2 + i * 1.15;
    drawIsoBox(ctx, gx, gy, 0.85, 0.9, 12, PALETTE.mint, PALETTE.mintDark, PALETTE.slateDark);
    drawIsoBox(ctx, gx, gy, 0.25, 0.9, 16, PALETTE.mint, PALETTE.mintDark, PALETTE.slateDark, 12, false);
  }

  // Coffee table in center with magazine
  drawIsoBox(ctx, 2.5, 2.6, 1.3, 0.9, 11, PALETTE.woodLight, PALETTE.woodMid, PALETTE.woodDark);
  const magPos = isoToScreen(3.1, 3.0, 12);
  pxRect(ctx, magPos.x - 6, magPos.y - 3, 12, 7, PALETTE.paper, PALETTE.ink);
  ctx.fillStyle = PALETTE.clinicalMid;
  ctx.fillRect(magPos.x - 4, magPos.y - 1, 8, 2);

  // 1. Exposed RJ45 wall jack on left wall (gx=0, gy=2.2) with pulsing red ring until disabled
  const rjPos = isoToScreen(0, 2.2, 22);
  if (!state.flags.rj45Disabled) {
    const pulseRad = 10 + Math.round(((time * 1.4) % 1) * 10);
    ctx.strokeStyle = PALETTE.red;
    ctx.globalAlpha = 1 - ((time * 1.4) % 1) * 0.75;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(rjPos.x, rjPos.y, pulseRad, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  pxRect(ctx, rjPos.x - 7, rjPos.y - 7, 14, 14, PALETTE.paper, PALETTE.ink);
  pxRect(
    ctx,
    rjPos.x - 3,
    rjPos.y - 3,
    6,
    6,
    state.flags.rj45Disabled ? PALETTE.mintDark : PALETTE.void,
    PALETTE.ink
  );
  if (!state.flags.rj45Disabled) {
    const pulse = Math.floor(time * 5) % 2 === 0;
    ctx.fillStyle = pulse ? PALETTE.red : PALETTE.amber;
    ctx.fillRect(rjPos.x - 1, rjPos.y - 1, 2, 2);
    if (pulse) {
      ctx.fillStyle = PALETTE.amber;
      ctx.fillRect(rjPos.x + 8, rjPos.y - 5, 3, 2);
      ctx.fillRect(rjPos.x + 10, rjPos.y + 1, 3, 2);
      ctx.fillRect(rjPos.x + 7, rjPos.y + 6, 3, 2);
    }
  }
  drawSpriteAlertBadge(ctx, rjPos.x + 4, rjPos.y - 22, state.flags.rj45Disabled, time);

  // 2. ISP Router perched on high corner shelf at (gx=4.3, gy=0.1) emitting concentric WiFi waves
  drawIsoBox(ctx, 4.3, 0.1, 1.2, 0.6, 5, PALETTE.woodLight, PALETTE.woodMid, PALETTE.woodDark, 38, false);
  const rPos = isoToScreen(4.9, 0.4, 44);
  pxRect(ctx, rPos.x - 11, rPos.y - 5, 22, 9, PALETTE.void, PALETTE.ink);
  pxRect(ctx, rPos.x - 8, rPos.y - 15, 2, 10, PALETTE.slateMid);
  pxRect(ctx, rPos.x + 6, rPos.y - 15, 2, 10, PALETTE.slateMid);

  const wifiFixed =
    state.flags.wifiSegmented ||
    state.findings.find((f) => f.id === 5)?.status !== 'pendiente';
  ctx.fillStyle = PALETTE.mint;
  ctx.fillRect(rPos.x - 6, rPos.y - 1, 2, 2);
  ctx.fillStyle = wifiFixed ? PALETTE.mint : Math.floor(time * 4) % 2 === 0 ? PALETTE.amber : PALETTE.amberDark;
  ctx.fillRect(rPos.x - 2, rPos.y - 1, 2, 2);
  ctx.fillStyle = wifiFixed ? PALETTE.clinicalMid : Math.floor(time * 3) % 2 === 0 ? PALETTE.red : PALETTE.redDark;
  ctx.fillRect(rPos.x + 2, rPos.y - 1, 2, 2);

  for (let w = 0; w < 3; w++) {
    const phase = (time * 0.8 + w / 3) % 1;
    const rad = 10 + phase * 36;
    ctx.strokeStyle = wifiFixed
      ? phase < 0.5
        ? PALETTE.mint
        : PALETTE.clinicalMid
      : phase < 0.5
      ? PALETTE.amber
      : PALETTE.red;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(rPos.x - 4, rPos.y - 6, Math.round(rad), Math.PI * 0.65, Math.PI * 1.15);
    ctx.stroke();
  }
  drawSpriteAlertBadge(ctx, rPos.x, rPos.y - 26, wifiFixed, time);

  drawPlant(ctx, 4.9, 4.7);
}

function drawConsultasRoom(ctx: CanvasRenderingContext2D, state: VirtualState, time: number) {
  // Physiotherapy examination table (camilla clínica) in foreground right
  drawIsoBox(ctx, 3.6, 3.4, 1.9, 0.95, 16, PALETTE.mint, PALETTE.mintDark, PALETTE.slateDark);
  drawIsoBox(ctx, 3.7, 3.5, 0.45, 0.75, 4, PALETTE.paper, PALETTE.tileLight, PALETTE.clinicalMid, 16, false);

  // Desk 1 (Left): Shared folder "Todo" PC
  drawIsoBox(ctx, 0.6, 1.5, 1.3, 1.7, 20, PALETTE.woodLight, PALETTE.woodMid, PALETTE.woodDark);
  const pc1 = isoToScreen(1.1, 2.2, 21);
  pxRect(ctx, pc1.x - 15, pc1.y - 23, 30, 20, PALETTE.slateMid, PALETTE.ink);
  pxRect(ctx, pc1.x - 13, pc1.y - 21, 26, 15, PALETTE.void);
  const todoFixed = state.findings.find((f) => f.id === 9)?.status === 'corregido';
  pxRect(ctx, pc1.x - 8, pc1.y - 17, 7, 3, todoFixed ? PALETTE.mint : PALETTE.amber);
  pxRect(ctx, pc1.x - 8, pc1.y - 15, 16, 8, todoFixed ? PALETTE.mint : PALETTE.amber, PALETTE.ink);
  if (!todoFixed && Math.floor(time * 4) % 2 === 0) {
    pxRect(ctx, pc1.x + 2, pc1.y - 19, 8, 8, PALETTE.red, PALETTE.ink);
    ctx.fillStyle = PALETTE.paper;
    ctx.fillRect(pc1.x + 5, pc1.y - 17, 2, 4);
  }
  drawSpriteAlertBadge(ctx, pc1.x, pc1.y - 36, todoFixed, time);

  // Desk 2 (Right back): Marta's laptop with FAT32 USB stick plugged in on Fridays
  drawIsoBox(ctx, 2.8, 0.7, 1.8, 1.2, 20, PALETTE.woodLight, PALETTE.woodMid, PALETTE.woodDark);
  const lap2 = isoToScreen(3.6, 1.2, 21);
  pxRect(ctx, lap2.x - 14, lap2.y - 20, 26, 16, PALETTE.slateDark, PALETTE.ink);
  pxRect(ctx, lap2.x - 12, lap2.y - 18, 22, 12, PALETTE.void);
  ctx.fillStyle = PALETTE.clinicalMid;
  ctx.fillRect(lap2.x - 10, lap2.y - 15, 12, 2);
  ctx.fillRect(lap2.x - 10, lap2.y - 11, 16, 2);
  if (Math.floor(time * 2.5) % 2 === 0) {
    ctx.fillStyle = PALETTE.mint;
    ctx.fillRect(lap2.x + 7, lap2.y - 11, 2, 2);
  }
  pxRect(ctx, lap2.x - 15, lap2.y - 4, 28, 5, PALETTE.steel, PALETTE.ink);

  const usbFixed =
    state.findings.find((f) => f.id === 10)?.status !== 'pendiente' ||
    state.budgetQuiz.section3Solved;
  pxRect(
    ctx,
    lap2.x + 13,
    lap2.y - 4,
    11,
    5,
    usbFixed ? PALETTE.mint : PALETTE.red,
    PALETTE.ink
  );
  if (!usbFixed && Math.floor(time * 5) % 2 === 0) {
    ctx.fillStyle = PALETTE.amber;
    ctx.fillRect(lap2.x + 20, lap2.y - 3, 2, 2);
  }
  pxRect(ctx, lap2.x - 24, lap2.y - 9, 9, 10, PALETTE.paper, PALETTE.ink);
  pxRect(ctx, lap2.x - 24, lap2.y - 9, 9, 3, PALETTE.red, PALETTE.ink);
  drawSpriteAlertBadge(ctx, lap2.x + 8, lap2.y - 32, usbFixed, time);

  // Office chairs
  drawIsoBox(ctx, 2.0, 2.3, 0.7, 0.7, 11, PALETTE.slateMid, PALETTE.slateDark, PALETTE.void);
  drawIsoBox(ctx, 3.4, 2.1, 0.7, 0.7, 11, PALETTE.slateMid, PALETTE.slateDark, PALETTE.void);
}

function drawDespachoRoom(ctx: CanvasRenderingContext2D, state: VirtualState, time: number) {
  // Executive rug
  drawIsoRug(ctx, 1.3, 1.8, 3.2, 2.6, PALETTE.slateMid, PALETTE.mintDark);

  // 1. Whiteboard on left wall with Marta's 4 requirements
  const wbTL = isoToScreen(0, 0.9, 58);
  const wbTR = isoToScreen(0, 3.7, 58);
  const wbBR = isoToScreen(0, 3.7, 24);
  const wbBL = isoToScreen(0, 0.9, 24);
  drawPolygon(ctx, [wbTL, wbTR, wbBR, wbBL], PALETTE.paper, PALETTE.ink);
  const lineColors = [PALETTE.red, PALETTE.amber, PALETTE.clinicalMid, PALETTE.mint];
  for (let i = 0; i < 4; i++) {
    const lx = Math.round(wbTL.x - 10 - i * 2);
    const ly = Math.round(wbTL.y + 10 + i * 7);
    ctx.fillStyle = lineColors[i];
    ctx.fillRect(lx - 24, ly + 8, 22, 2);
  }

  // 2. Filing cabinet (Archivador) on right wall holding the 14-situation dossier
  drawIsoBox(ctx, 2.7, 0.3, 1.1, 0.9, 44, PALETTE.steel, PALETTE.clinicalMid, PALETTE.slateDark);
  const cabFace = isoToScreen(3.25, 1.2, 34);
  for (let dr = 0; dr < 3; dr++) {
    pxRect(ctx, cabFace.x - 12, cabFace.y + dr * 11, 16, 8, PALETTE.slateMid, PALETTE.ink);
    pxRect(ctx, cabFace.x - 6, cabFace.y + dr * 11 + 3, 5, 2, PALETTE.paper);
  }
  const auditedCount = state.findings.filter((f) => f.status !== 'pendiente').length;
  pxRect(
    ctx,
    cabFace.x - 10,
    cabFace.y - 8,
    14,
    8,
    auditedCount >= 10 ? PALETTE.mint : PALETTE.amber,
    PALETTE.ink
  );
  drawSpriteAlertBadge(ctx, cabFace.x - 2, cabFace.y - 22, auditedCount >= 10, time);

  // 3. Marta's executive desk with 700 € Budget sheet
  drawIsoBox(ctx, 1.8, 2.4, 2.1, 1.2, 21, PALETTE.woodLight, PALETTE.woodMid, PALETTE.woodDark);
  drawIsoBox(ctx, 2.4, 1.5, 0.85, 0.75, 14, PALETTE.mintDark, PALETTE.slateDark, PALETTE.void);
  drawIsoBox(ctx, 2.4, 1.5, 0.85, 0.25, 15, PALETTE.mint, PALETTE.mintDark, PALETTE.void, 14, false);

  const sheetPos = isoToScreen(2.7, 2.9, 22);
  pxRect(ctx, sheetPos.x - 14, sheetPos.y - 6, 22, 15, PALETTE.paper, PALETTE.ink);
  ctx.fillStyle = state.budgetQuiz.allSolved ? PALETTE.mint : PALETTE.amberDark;
  ctx.fillRect(sheetPos.x - 11, sheetPos.y - 3, 14, 2);
  ctx.fillStyle = PALETTE.slateMid;
  ctx.fillRect(sheetPos.x - 11, sheetPos.y + 1, 16, 1);
  ctx.fillRect(sheetPos.x - 11, sheetPos.y + 4, 12, 1);
  pxRect(ctx, sheetPos.x + 10, sheetPos.y - 4, 9, 11, PALETTE.slateDark, PALETTE.ink);
  pxRect(ctx, sheetPos.x + 11, sheetPos.y - 3, 7, 3, PALETTE.mint);
  drawSpriteAlertBadge(ctx, sheetPos.x, sheetPos.y - 22, state.budgetQuiz.allSolved, time);

  drawPlant(ctx, 4.9, 4.4);
}

// =========================================================================
// MAIN FRAME RENDERER & EXACT HIT-TESTING
// =========================================================================

export function hitTestHotspot(
  roomId: RoomId,
  canvasX: number,
  canvasY: number
): HotspotDef | null {
  if (canvasX < 0 || canvasX > CANVAS_W || canvasY < 0 || canvasY > CANVAS_H) {
    return null;
  }
  const room = getRoomById(roomId);
  for (let i = room.hotspots.length - 1; i >= 0; i--) {
    const h = room.hotspots[i];
    if (
      canvasX >= h.rect.x &&
      canvasX <= h.rect.x + h.rect.w &&
      canvasY >= h.rect.y &&
      canvasY <= h.rect.y + h.rect.h
    ) {
      return h;
    }
  }
  return null;
}

const staticRoomCache = new Map<RoomId, HTMLCanvasElement>();

function getStaticRoomLayer(roomId: RoomId): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const cached = staticRoomCache.get(roomId);
  if (cached) return cached;

  const off = document.createElement('canvas');
  off.width = CANVAS_W;
  off.height = CANVAS_H;
  const octx = off.getContext('2d');
  if (!octx) return null;
  octx.imageSmoothingEnabled = false;

  const room = getRoomById(roomId);

  octx.fillStyle = PALETTE.void;
  octx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  octx.fillStyle = PALETTE.slateDark;
  for (let gx = 16; gx < CANVAS_W; gx += 24) {
    for (let gy = 16; gy < CANVAS_H; gy += 24) {
      octx.fillRect(gx, gy, 1, 1);
    }
  }

  // Deep grounded floor shadow beneath cutaway diorama
  const sL = isoToScreen(0, GRID_SIZE, -12);
  const sB = isoToScreen(GRID_SIZE, GRID_SIZE, -12);
  const sR = isoToScreen(GRID_SIZE, 0, -12);
  const sT = isoToScreen(0, 0, -12);
  drawPolygon(octx, [sT, sR, sB, sL], PALETTE.ink);

  drawWall(
    octx,
    room.wallLeft,
    room.wallRight,
    room.floorPrimary,
    room.floorSecondary,
    roomId === 'despacho'
  );

  staticRoomCache.set(roomId, off);
  return off;
}

export function renderRoomFrame(
  ctx: CanvasRenderingContext2D,
  roomId: RoomId,
  state: VirtualState,
  time: number,
  hoveredHotspotId: string | null,
  selectedHotspotId: string | null,
  transitionAlpha = 0
): void {
  ctx.imageSmoothingEnabled = false;
  const room = getRoomById(roomId);

  const staticLayer = getStaticRoomLayer(roomId);
  if (staticLayer) {
    ctx.drawImage(staticLayer, 0, 0);
  } else {
    ctx.fillStyle = PALETTE.void;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    drawWall(
      ctx,
      room.wallLeft,
      room.wallRight,
      room.floorPrimary,
      room.floorSecondary,
      roomId === 'despacho'
    );
  }

  switch (roomId) {
    case 'almacen':
      drawAlmacenRoom(ctx, state, time);
      break;
    case 'recepcion':
      drawRecepcionRoom(ctx, state, time);
      break;
    case 'espera':
      drawEsperaRoom(ctx, state, time);
      break;
    case 'consultas':
      drawConsultasRoom(ctx, state, time);
      break;
    case 'despacho':
      drawDespachoRoom(ctx, state, time);
      break;
  }

  // Hotspot hover & selection crisp pixel brackets + floating pixel label
  for (const h of room.hotspots) {
    const isHovered = h.id === hoveredHotspotId;
    const isSelected = h.id === selectedHotspotId;
    if (!isHovered && !isSelected) continue;

    const resolved = h.isResolved ? h.isResolved(state) : false;
    const highlightColor = resolved ? PALETTE.mint : PALETTE.amber;
    const { x, y, w, h: bh } = h.rect;

    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(x - 1, y - 1, 9, 3);
    ctx.fillRect(x - 1, y - 1, 3, 9);
    ctx.fillRect(x + w - 8, y - 1, 9, 3);
    ctx.fillRect(x + w - 2, y - 1, 3, 9);
    ctx.fillRect(x - 1, y + bh - 2, 9, 3);
    ctx.fillRect(x - 1, y + bh - 8, 3, 9);
    ctx.fillRect(x + w - 8, y + bh - 2, 9, 3);
    ctx.fillRect(x + w - 2, y + bh - 8, 3, 9);

    ctx.fillStyle = highlightColor;
    ctx.fillRect(x, y, 7, 1);
    ctx.fillRect(x, y, 1, 7);
    ctx.fillRect(x + w - 7, y, 7, 1);
    ctx.fillRect(x + w - 1, y, 1, 7);
    ctx.fillRect(x, y + bh - 1, 7, 1);
    ctx.fillRect(x, y + bh - 7, 1, 7);
    ctx.fillRect(x + w - 7, y + bh - 1, 7, 1);
    ctx.fillRect(x + w - 1, y + bh - 7, 1, 7);

    if (isHovered) {
      const label = h.findingId ? `#${h.findingId} ${h.label}` : h.label;
      ctx.font = 'bold 8px monospace';
      const tw = Math.ceil(ctx.measureText(label).width) + 10;
      const th = 14;
      const tx = Math.max(8, Math.min(CANVAS_W - tw - 8, Math.round(x + w / 2 - tw / 2)));
      const ty = Math.max(8, y - th - 4);

      pxRect(ctx, tx, ty, tw, th, PALETTE.ink, highlightColor);
      ctx.fillStyle = PALETTE.paper;
      ctx.textBaseline = 'middle';
      ctx.fillText(label, tx + 5, ty + 7);
    }
  }

  // Pixel-curtain transition fade when switching rooms
  if (transitionAlpha > 0.01) {
    ctx.fillStyle = PALETTE.ink;
    const step = 12;
    for (let y = 0; y < CANVAS_H; y += step) {
      const barH = Math.ceil(step * transitionAlpha);
      ctx.fillRect(0, y, CANVAS_W, barH);
    }
  }
}
