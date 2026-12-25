import { VirtualState } from '../../types/game';
import {
  drawIsoBox,
  drawIsoRug,
  drawPlant,
  drawPolygon,
  isoToScreen,
  PALETTE,
  pxRect,
} from './primitives';

export function drawEsperaRoom(
  ctx: CanvasRenderingContext2D,
  state: VirtualState,
  time: number
) {
  drawIsoRug(ctx, 1.5, 1.8, 3.0, 2.5, PALETTE.mintDark, PALETTE.slateMid);

  for (let i = 0; i < 3; i++) {
    const gx = 2.0 + i * 1.15;
    const gy = 0.5;
    drawIsoBox(ctx, gx, gy, 0.9, 0.8, 11, PALETTE.mint, PALETTE.mintDark, PALETTE.slateDark);
    drawIsoBox(ctx, gx, gy, 0.9, 0.24, 13, PALETTE.mint, PALETTE.mintDark, PALETTE.slateDark, 11, false);
  }

  for (let i = 0; i < 2; i++) {
    const gx = 0.6;
    const gy = 3.2 + i * 1.15;
    drawIsoBox(ctx, gx, gy, 0.85, 0.9, 11, PALETTE.mint, PALETTE.mintDark, PALETTE.slateDark);
    drawIsoBox(ctx, gx, gy, 0.24, 0.9, 13, PALETTE.mint, PALETTE.mintDark, PALETTE.slateDark, 11, false);
  }

  drawIsoBox(ctx, 2.5, 2.6, 1.3, 0.9, 11, PALETTE.woodLight, PALETTE.woodMid, PALETTE.woodDark);
  const magPos = isoToScreen(3.1, 3.0, 12);
  pxRect(ctx, magPos.x - 6, magPos.y - 3, 12, 7, PALETTE.paper, PALETTE.ink);
  ctx.fillStyle = PALETTE.clinicalMid;
  ctx.fillRect(magPos.x - 4, magPos.y - 1, 8, 2);

  // Exposed RJ45 wall jack with pulsing red ring until disabled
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
  if (state.flags.rj45Disabled) {
    // Physical RJ45 port blocker cap + lock bar
    pxRect(ctx, rjPos.x - 2, rjPos.y - 2, 4, 4, PALETTE.mint);
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(rjPos.x - 1, rjPos.y - 1, 2, 2);
  }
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

    if (state.rj45IntruderActive) {
      const roguePos = isoToScreen(1.0, 2.4, 5);
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(rjPos.x, rjPos.y + 2);
      ctx.quadraticCurveTo(rjPos.x + 12, rjPos.y + 22, roguePos.x - 8, roguePos.y);
      ctx.stroke();
      ctx.strokeStyle = PALETTE.red;
      ctx.lineWidth = 1;
      ctx.stroke();

      for (let p = 0; p < 3; p++) {
        const t = (time * 1.4 + p / 3) % 1;
        const px = Math.round(roguePos.x - 8 + (rjPos.x - (roguePos.x - 8)) * t);
        const py = Math.round(roguePos.y + (rjPos.y + 2 - roguePos.y) * t - Math.sin(t * Math.PI) * 5);
        ctx.fillStyle = PALETTE.paper;
        ctx.fillRect(px - 1, py - 1, 3, 3);
        ctx.fillStyle = PALETTE.red;
        ctx.fillRect(px, py, 2, 2);
      }

      pxRect(ctx, roguePos.x - 10, roguePos.y - 12, 20, 12, PALETTE.void, PALETTE.ink);
      pxRect(ctx, roguePos.x - 8, roguePos.y - 10, 16, 8, PALETTE.redDark);
      ctx.fillStyle = Math.floor(time * 8) % 2 === 0 ? PALETTE.amber : PALETTE.red;
      ctx.fillRect(roguePos.x - 6, roguePos.y - 8, 9, 1);
      ctx.fillRect(roguePos.x - 6, roguePos.y - 6, 12, 1);
      ctx.fillRect(roguePos.x - 6, roguePos.y - 4, 7, 1);
      pxRect(ctx, roguePos.x - 11, roguePos.y, 22, 4, PALETTE.slateMid, PALETTE.ink);
      pxRect(ctx, roguePos.x - 17, roguePos.y - 23, 34, 9, PALETTE.red, PALETTE.ink);
      ctx.fillStyle = PALETTE.paper;
      ctx.font = 'bold 6px monospace';
      ctx.textBaseline = 'middle';
      ctx.fillText('INTRUSO', roguePos.x - 13, roguePos.y - 18);
    }
  }

  // ISP Router on high shelf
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
  if (wifiFixed) {
    // Segmented dual-SSID VLAN shield badge
    pxRect(ctx, rPos.x - 10, rPos.y - 14, 14, 6, PALETTE.mintDark, PALETTE.ink);
    ctx.fillStyle = PALETTE.paper;
    ctx.fillRect(rPos.x - 8, rPos.y - 12, 4, 2);
    ctx.fillStyle = PALETTE.mint;
    ctx.fillRect(rPos.x - 2, rPos.y - 12, 4, 2);
  }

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

  drawPlant(ctx, 4.9, 4.7);
}

export function drawConsultasRoom(
  ctx: CanvasRenderingContext2D,
  state: VirtualState,
  time: number
) {
  // 1. Desk 1 (PC · Carpeta "Todo") at (0.6, 1.5) — back-left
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

  // 2. Desk 2 (Portátil + USB FAT32) at (2.8, 0.7) — back-right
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
    Boolean(state.backupEncrypted) ||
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
  if (usbFixed) {
    // Green encryption padlock over the USB stick
    pxRect(ctx, lap2.x + 16, lap2.y - 11, 6, 6, PALETTE.mintDark, PALETTE.ink);
    ctx.fillStyle = PALETTE.paper;
    ctx.fillRect(lap2.x + 18, lap2.y - 9, 2, 2);
  } else if (Math.floor(time * 5) % 2 === 0) {
    ctx.fillStyle = PALETTE.amber;
    ctx.fillRect(lap2.x + 20, lap2.y - 3, 2, 2);
  }
  pxRect(ctx, lap2.x - 24, lap2.y - 9, 9, 10, PALETTE.paper, PALETTE.ink);
  pxRect(ctx, lap2.x - 24, lap2.y - 9, 9, 3, PALETTE.red, PALETTE.ink);

  // 3. Mid-room stools
  drawIsoBox(ctx, 2.0, 2.3, 0.7, 0.7, 11, PALETTE.slateMid, PALETTE.slateDark, PALETTE.void);
  drawIsoBox(ctx, 3.4, 2.1, 0.7, 0.7, 11, PALETTE.slateMid, PALETTE.slateDark, PALETTE.void);

  // 4. Physio examination bed at (3.6, 3.4) — frontmost
  drawIsoBox(ctx, 3.6, 3.4, 1.9, 0.95, 16, PALETTE.mint, PALETTE.mintDark, PALETTE.slateDark);
  drawIsoBox(ctx, 3.7, 3.5, 0.45, 0.75, 4, PALETTE.paper, PALETTE.tileLight, PALETTE.clinicalMid, 16, false);
}

export function drawDespachoRoom(
  ctx: CanvasRenderingContext2D,
  state: VirtualState,
  _time: number
) {
  drawIsoRug(ctx, 1.3, 1.8, 3.2, 2.6, PALETTE.slateMid, PALETTE.mintDark);

  // 1. Whiteboard on left wall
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

  // 2. Filing cabinet (Archivador) against back-right wall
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

  // 3. Office chair behind the desk (drawn BEFORE desk so desk cleanly occludes chair front)
  drawIsoBox(ctx, 2.4, 1.5, 0.85, 0.75, 14, PALETTE.mintDark, PALETTE.slateDark, PALETTE.void);
  drawIsoBox(ctx, 2.4, 1.5, 0.85, 0.25, 15, PALETTE.mint, PALETTE.mintDark, PALETTE.void, 14, false);

  // 4. Director desk & budget sheet (in front of chair)
  drawIsoBox(ctx, 1.8, 2.4, 2.1, 1.2, 21, PALETTE.woodLight, PALETTE.woodMid, PALETTE.woodDark);

  const sheetPos = isoToScreen(2.7, 2.9, 22);
  pxRect(ctx, sheetPos.x - 14, sheetPos.y - 6, 22, 15, PALETTE.paper, PALETTE.ink);
  ctx.fillStyle = state.budgetQuiz.allSolved ? PALETTE.mint : PALETTE.amberDark;
  ctx.fillRect(sheetPos.x - 11, sheetPos.y - 3, 14, 2);
  ctx.fillStyle = PALETTE.slateMid;
  ctx.fillRect(sheetPos.x - 11, sheetPos.y + 1, 16, 1);
  ctx.fillRect(sheetPos.x - 11, sheetPos.y + 4, 12, 1);
  pxRect(ctx, sheetPos.x + 10, sheetPos.y - 4, 9, 11, PALETTE.slateDark, PALETTE.ink);
  pxRect(ctx, sheetPos.x + 11, sheetPos.y - 3, 7, 3, PALETTE.mint);

  // 5. Frontmost plant
  drawPlant(ctx, 4.9, 4.4);
}
