import { VirtualState } from '../../types/game';
import { HotspotDef, NpcDef, Point2D } from '../rooms';

export type BadgeVariant = 'pending' | 'audited' | 'fixed' | 'info';

export interface RoomCamera {
  zoom: number;
  panX: number;
  panY: number;
}

export interface WaterLeakSimState {
  mode: 'contained' | 'flooding';
  /** 0..1 animation progress */
  progress: number;
}

export interface RenderRoomEffects {
  hoveredNpcId?: string | null;
  highlightedHotspotId?: string | null;
  /** Smooth 60fps time (seconds) for pulses, transitions & particles */
  smoothTime?: number;
  /** Hotspots currently displaying a green remediation flash */
  flashHotspotIds?: string[];
  /** 0..1 progress of green flash */
  flashProgress?: number;
  /** Visual water leak test in Almacén after Termo intervention */
  waterLeakSim?: WaterLeakSimState | null;
  /** Optional zoom & pan camera */
  camera?: RoomCamera;
  /** Map of NPC id -> whether NPC currently has a pending/available dialogue */
  npcHasDialogue?: Record<string, boolean>;
}

export type SceneHitResult =
  | { kind: 'npc'; npc: NpcDef }
  | { kind: 'hotspot'; hotspot: HotspotDef };

export const CANVAS_W = 480;
export const CANVAS_H = 270;

/** Strict 18-tone cohesive clinical pixel-art palette */
export const PALETTE = {
  ink: '#171923',         // 1. Dark outline & deep shadow
  void: '#1F2433',        // 2. Background slate / chassis
  slateDark: '#2B3347',   // 3. Dark wall / shadow steel
  slateMid: '#3D4862',    // 4. Mid slate / server casing
  steel: '#556482',       // 5. Highlight steel / monitor frame
  clinicalMid: '#798AA8', // 6. Clinical blue-grey midtone
  wallLight: '#A4B4CC',   // 7. Light clinical wall
  tileLight: '#CFD9E8',   // 8. Light clinical floor tile
  paper: '#E9EFF7',       // 9. Crisp white / paper / whiteboard
  woodDark: '#4A3326',    // 10. Warm wood dark (right face)
  woodMid: '#78523A',     // 11. Warm wood mid (left face)
  woodLight: '#A87956',   // 12. Warm wood top (lit face)
  mintDark: '#2A6B5C',    // 13. Mint shadow / fixed dark
  mint: '#3FB892',        // 14. Mint bright / fixed LED / clinical upholstery
  redDark: '#9E3232',     // 15. Coral red shadow
  red: '#E85656',         // 16. Coral red alert / vulnerability / FTP
  amberDark: '#C77D26',   // 17. Amber shadow
  amber: '#F2B84B',       // 18. Amber warning / post-it / caution
} as const;

export const ORIGIN_X = 240;
export const ORIGIN_Y = 84;
export const TILE_HW = 26; // 2:1 isometric half-width
export const TILE_HH = 13; // 2:1 isometric half-height
export const GRID_SIZE = 6;
export const WALL_H = 68;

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
  rect: { left: number; top: number; width: number; height: number },
  camera?: RoomCamera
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
    drawW = rect.height * targetAspect;
    offsetX = (rect.width - drawW) / 2;
  } else if (rectAspect < targetAspect) {
    drawH = rect.width / targetAspect;
    offsetY = (rect.height - drawH) / 2;
  }

  const localX = clientX - rect.left - offsetX;
  const localY = clientY - rect.top - offsetY;
  const screenX = (localX / drawW) * CANVAS_W;
  const screenY = (localY / drawH) * CANVAS_H;
  const insideViewport =
    screenX >= 0 && screenX <= CANVAS_W && screenY >= 0 && screenY <= CANVAS_H;

  if (!camera || (camera.zoom === 1 && camera.panX === 0 && camera.panY === 0)) {
    return { x: screenX, y: screenY, inside: insideViewport };
  }

  const zoom = Math.max(1, camera.zoom);
  const cx = CANVAS_W / 2;
  const cy = CANVAS_H / 2;
  const worldX = (screenX - cx - camera.panX) / zoom + cx;
  const worldY = (screenY - cy - camera.panY) / zoom + cy;
  return { x: worldX, y: worldY, inside: insideViewport };
}

/** Ray-casting point-in-polygon check in 480x270 logical coordinates */
export function pointInPolygon(x: number, y: number, poly: Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > y !== yj > y &&
      x < ((xj - xi) * (y - yi)) / (yj - yi + Number.EPSILON) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/** Pure helper returning the 4 differentiated badge states for any room hotspot */
export function getHotspotBadgeVariant(
  hotspot: HotspotDef,
  state: VirtualState
): BadgeVariant {
  if (hotspot.kind === 'info') {
    return 'info';
  }
  if (hotspot.findingId !== undefined) {
    const finding = state.findings.find((f) => f.id === hotspot.findingId);
    if (finding) {
      if (finding.status === 'corregido') return 'fixed';
      if (finding.status === 'auditado') return 'audited';
      return 'pending';
    }
  }
  if (hotspot.isResolved && hotspot.isResolved(state)) {
    return 'fixed';
  }
  return 'info';
}

export function drawPolygon(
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

export function pxRect(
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
export function drawFurnitureShadow(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  gw: number,
  gd: number,
  heightPx: number
) {
  const reachX = Math.min(1.15, Math.max(0.22, heightPx / 46));
  const reachY = reachX * 0.25;

  const b10 = isoToScreen(gx + gw, gy, 0);
  const b11 = isoToScreen(gx + gw, gy + gd, 0);
  const b01 = isoToScreen(gx, gy + gd, 0);
  const s10 = isoToScreen(gx + gw + reachX, gy + reachY, 0);
  const s11 = isoToScreen(gx + gw + reachX, gy + gd + reachY, 0);
  const s01 = isoToScreen(gx + reachX * 0.4, gy + gd + reachY, 0);

  drawPolygon(ctx, [b10, s10, s11, s01, b01, b11], PALETTE.ink, undefined, 0.28);

  ctx.fillStyle = PALETTE.ink;
  ctx.globalAlpha = 0.22;
  for (let i = 0; i < 4; i++) {
    const t = i / 3;
    const sx = Math.round(s10.x + (s11.x - s10.x) * t);
    const sy = Math.round(s10.y + (s11.y - s10.y) * t);
    ctx.fillRect(sx + 1, sy, 2, 1);
  }
  ctx.globalAlpha = 1;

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
      ctx.globalAlpha = 0.55;
      ctx.fillRect(cx - 10, cy - 2, 6, 1);
      ctx.fillRect(cx - 2, cy + 2, 8, 1);
      ctx.fillRect(cx + 4, cy - 4, 5, 1);
      ctx.fillRect(cx - 6, cy + 5, 6, 1);
      ctx.fillRect(cx - 1, cy - 6, 3, 1);
      ctx.globalAlpha = 1;
    } else {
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

  drawPolygon(ctx, [p01, p11, t11, t01], leftColor, PALETTE.ink);
  drawPolygon(ctx, [p11, p10, t10, t11], rightColor, PALETTE.ink);
  drawPolygon(ctx, [t00, t10, t11, t01], topColor, PALETTE.ink);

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

  drawPolygon(ctx, [cMid, lBot, lTop, cTop], wallLeftColor, PALETTE.ink);
  drawPolygon(ctx, [cMid, rBot, rTop, cTop], wallRightColor, PALETTE.ink);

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

  const lSkirt = isoToScreen(0, GRID_SIZE, 6);
  const cSkirt = isoToScreen(0, 0, 6);
  const rSkirt = isoToScreen(GRID_SIZE, 0, 6);
  drawPolygon(ctx, [cMid, lBot, lSkirt, cSkirt], PALETTE.slateDark, PALETTE.ink);
  drawPolygon(ctx, [cMid, rBot, rSkirt, cSkirt], PALETTE.void, PALETTE.ink);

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

  const aoLeftInner = isoToScreen(0.28, GRID_SIZE, 0);
  const aoCornerInner = isoToScreen(0.28, 0.28, 0);
  const aoRightInner = isoToScreen(GRID_SIZE, 0.28, 0);
  drawPolygon(ctx, [cMid, lBot, aoLeftInner, aoCornerInner], PALETTE.ink, undefined, 0.28);
  drawPolygon(ctx, [cMid, rBot, aoRightInner, aoCornerInner], PALETTE.ink, undefined, 0.34);

  ctx.fillStyle = PALETTE.ink;
  ctx.globalAlpha = 0.22;
  for (let i = 0; i < 18; i++) {
    const pL = isoToScreen(0.32 + (i % 2) * 0.08, (i / 18) * GRID_SIZE, 0);
    ctx.fillRect(pL.x, pL.y, 2, 1);
    const pR = isoToScreen((i / 18) * GRID_SIZE, 0.32 + (i % 2) * 0.08, 0);
    ctx.fillRect(pR.x, pR.y, 2, 1);
  }
  ctx.globalAlpha = 1;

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

/** Draw a small pixel rug/mat with stitched border dithering */
export function drawIsoRug(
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
export function drawPlant(ctx: CanvasRenderingContext2D, gx: number, gy: number) {
  drawIsoBox(ctx, gx, gy, 0.55, 0.55, 11, PALETTE.woodLight, PALETTE.woodMid, PALETTE.woodDark);
  const top = isoToScreen(gx + 0.28, gy + 0.28, 12);
  pxRect(ctx, top.x - 5, top.y - 10, 10, 8, PALETTE.mintDark, PALETTE.ink);
  pxRect(ctx, top.x - 7, top.y - 7, 5, 5, PALETTE.mint, PALETTE.ink);
  pxRect(ctx, top.x + 2, top.y - 8, 5, 5, PALETTE.mint, PALETTE.ink);
  pxRect(ctx, top.x - 2, top.y - 13, 5, 5, PALETTE.mint, PALETTE.ink);
}

/**
 * Procedural pixel-art floating status badge:
 * - 'pending': red [!] (pendiente)
 * - 'audited': amber [!] (auditado sin corregir)
 * - 'fixed':   mint [✓] (corregido)
 * - 'info':    steel/slate [i] (objeto informativo)
 */
export function drawSpriteAlertBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  variantOrOk: BadgeVariant | boolean,
  time: number
) {
  const variant: BadgeVariant =
    typeof variantOrOk === 'boolean'
      ? variantOrOk
        ? 'fixed'
        : 'pending'
      : variantOrOk;

  const bob = Math.round(Math.sin(time * 3.6 + x * 0.05) * 1.3);
  const bx = Math.round(x - 6);
  const by = Math.round(y + bob);

  const fill =
    variant === 'fixed'
      ? PALETTE.mint
      : variant === 'audited'
      ? PALETTE.amber
      : variant === 'info'
      ? PALETTE.steel
      : PALETTE.red;
  const topRim =
    variant === 'fixed'
      ? PALETTE.paper
      : variant === 'audited'
      ? PALETTE.paper
      : variant === 'info'
      ? PALETTE.tileLight
      : PALETTE.amber;

  pxRect(ctx, bx, by, 12, 12, fill, PALETTE.ink);
  pxRect(ctx, bx + 1, by + 1, 10, 2, topRim);

  if (variant === 'fixed') {
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(bx + 3, by + 6, 2, 2);
    ctx.fillRect(bx + 5, by + 7, 2, 2);
    ctx.fillRect(bx + 7, by + 5, 2, 2);
    ctx.fillRect(bx + 8, by + 4, 2, 2);
  } else if (variant === 'info') {
    ctx.fillStyle = PALETTE.paper;
    ctx.fillRect(bx + 5, by + 4, 2, 1);
    ctx.fillRect(bx + 5, by + 6, 2, 4);
  } else {
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(bx + 5, by + 4, 2, 4);
    ctx.fillRect(bx + 5, by + 9, 2, 2);
  }
}
