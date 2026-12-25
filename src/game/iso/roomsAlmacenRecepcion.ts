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

export function drawAlmacenRoom(
  ctx: CanvasRenderingContext2D,
  state: VirtualState,
  time: number
) {
  drawIsoRug(ctx, 1.5, 2.2, 2.2, 2.0, PALETTE.slateMid, PALETTE.slateDark);

  // 1. Back-right wall fixtures first (strictly behind floor racks)
  // 1a. Ventana on the right back wall (x: 1.6..3.35)
  const wTL = isoToScreen(1.6, 0, 56);
  const wTR = isoToScreen(3.35, 0, 56);
  const wBR = isoToScreen(3.35, 0, 26);
  const wBL = isoToScreen(1.6, 0, 26);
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
    const sashOut = { x: wTL.x + 14, y: wTL.y + 14 };
    const sashBot = { x: wBL.x + 14, y: wBL.y + 14 };
    drawPolygon(ctx, [wTL, sashOut, sashBot, wBL], PALETTE.wallLight, PALETTE.ink);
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
    const mx = Math.round((wTL.x + wTR.x) / 2);
    const myTop = Math.round((wTL.y + wTR.y) / 2);
    const myBot = Math.round((wBL.y + wBR.y) / 2);
    ctx.strokeStyle = PALETTE.paper;
    ctx.beginPath();
    ctx.moveTo(mx, myTop);
    ctx.lineTo(mx, myBot);
    ctx.stroke();
    // Closed security latch & green lock badge
    const myMid = Math.round((myTop + myBot) / 2);
    pxRect(ctx, mx - 3, myMid - 2, 6, 5, PALETTE.mint, PALETTE.ink);
    ctx.fillStyle = PALETTE.paper;
    ctx.fillRect(mx - 1, myMid - 1, 2, 2);
  }

  // 1b. Caja de luz (electrical breaker box)
  const boxTL = isoToScreen(4.1, 0, 50);
  const boxTR = isoToScreen(5.0, 0, 50);
  const boxBR = isoToScreen(5.0, 0, 22);
  const boxBL = isoToScreen(4.1, 0, 22);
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
  const breakerLocked = state.findings.find((f) => f.id === 13)?.status === 'corregido';
  pxRect(ctx, bcx - 4, bcy - 5, 8, 10, breakerLocked ? PALETTE.mint : PALETTE.amber, PALETTE.ink);
  ctx.fillStyle = PALETTE.ink;
  ctx.fillRect(bcx - 1, bcy - 3, 2, 3);
  ctx.fillRect(bcx, bcy, 2, 3);
  if (breakerLocked) {
    pxRect(ctx, bcx + 3, bcy + 3, 5, 5, PALETTE.mintDark, PALETTE.ink);
    ctx.fillStyle = PALETTE.paper;
    ctx.fillRect(bcx + 5, bcy + 5, 1, 2);
  }

  // 1c. Termo de agua mounted on the back-right wall right next to srv-fisios (1.0, 0.14)
  const termoFixed = state.findings.find((f) => f.id === 1)?.status === 'corregido';
  const termoBase = isoToScreen(1.0, 0.14, 18);
  pxRect(ctx, termoBase.x + 10, termoBase.y - 29, 4, 38, PALETTE.ink);
  pxRect(ctx, termoBase.x - 4, termoBase.y + 8, 2, 16, PALETTE.red);
  pxRect(ctx, termoBase.x + 2, termoBase.y + 8, 2, 16, PALETTE.clinicalMid);
  pxRect(ctx, termoBase.x - 10, termoBase.y - 32, 20, 40, PALETTE.paper, PALETTE.ink);
  pxRect(ctx, termoBase.x + 2, termoBase.y - 31, 7, 38, PALETTE.tileLight);
  pxRect(ctx, termoBase.x - 9, termoBase.y - 31, 3, 38, PALETTE.wallLight);
  pxRect(ctx, termoBase.x - 4, termoBase.y - 10, 8, 6, PALETTE.slateDark, PALETTE.ink);
  ctx.fillStyle = termoFixed ? PALETTE.mint : PALETTE.red;
  ctx.fillRect(termoBase.x - 2, termoBase.y - 8, 4, 2);

  if (termoFixed) {
    // Containment drip tray + moisture sensor installed below Termo
    pxRect(ctx, termoBase.x - 12, termoBase.y + 18, 24, 5, PALETTE.mintDark, PALETTE.ink);
    ctx.fillStyle = PALETTE.mint;
    ctx.fillRect(termoBase.x - 10, termoBase.y + 19, 16, 2);
    ctx.fillStyle = PALETTE.paper;
    ctx.fillRect(termoBase.x + 8, termoBase.y + 20, 2, 2);
  } else {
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

    const dripPhase = (time * 1.8) % 1;
    const dripY = termoBase.y + 10 + Math.round(dripPhase * 18);
    ctx.fillStyle = PALETTE.tileLight;
    ctx.fillRect(termoBase.x - 5, dripY, 2, 3);
    if (dripPhase > 0.8) {
      ctx.fillStyle = PALETTE.paper;
      ctx.fillRect(termoBase.x - 7, termoBase.y + 28, 6, 1);
    }
  }

  // 2. srv-fisios (Linux Rack) at (0.28, 0.92) — drawn BEFORE dc-fisios (further back)
  drawIsoBox(
    ctx,
    0.28,
    0.92,
    1.08,
    1.02,
    52,
    PALETTE.tileLight,
    PALETTE.clinicalMid,
    PALETTE.slateDark
  );
  const srvFace = isoToScreen(1.36, 1.43, 40);
  const srvSecured =
    state.users.kali?.password !== 'kali' &&
    !state.services.ssh.active &&
    state.services['fisios-agenda'].active;
  const sshActive = state.services.ssh.active;
  const srvRates = [3.1, 5.2, 2.4, 4.7, 3.9];
  for (let u = 0; u < 5; u++) {
    pxRect(ctx, srvFace.x - 11, srvFace.y + u * 8, 16, 6, PALETTE.void, PALETTE.ink);
    if (state.blackoutActive) {
      if (u === 0 && Math.floor(time * 3) % 2 === 0) {
        ctx.fillStyle = PALETTE.red;
        ctx.fillRect(srvFace.x - 9, srvFace.y + u * 8 + 2, 2, 2);
      }
      continue;
    }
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

  // 3. dc-fisios (Windows Server rack) at (0.28, 2.52) — drawn AFTER srv-fisios (closer to camera)
  drawIsoBox(
    ctx,
    0.28,
    2.52,
    1.06,
    0.98,
    44,
    PALETTE.wallLight,
    PALETTE.clinicalMid,
    PALETTE.slateMid
  );
  const dcFace = isoToScreen(1.34, 3.01, 33);
  const dcOk = state.findings.find((f) => f.id === 12)?.status === 'corregido';
  const dcRates = [2.1, 3.7, 1.6, 4.3];
  for (let row = 0; row < 4; row++) {
    pxRect(ctx, dcFace.x - 10, dcFace.y + row * 8, 14, 5, PALETTE.void, PALETTE.ink);
    if (state.blackoutActive) {
      ctx.fillStyle = PALETTE.slateDark;
      ctx.fillRect(dcFace.x - 8, dcFace.y + row * 8 + 2, 2, 2);
      continue;
    }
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

  // 4. Enchufe sin SAI + regleta / UPS
  const plugOrigin = isoToScreen(1.36, 1.95, 4);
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

  const saiInstalled = Boolean(state.flags.saiInstalled);
  const saiResolved =
    saiInstalled ||
    state.findings.find((f) => f.id === 3)?.status === 'corregido';

  if (saiInstalled) {
    drawIsoBox(ctx, 2.35, 1.9, 0.85, 0.55, 15, PALETTE.slateMid, PALETTE.slateDark, PALETTE.void);
    const saiLed = isoToScreen(2.95, 2.2, 11);
    pxRect(ctx, saiLed.x - 6, saiLed.y - 3, 10, 4, PALETTE.void, PALETTE.ink);
    ctx.fillStyle = PALETTE.mint;
    ctx.fillRect(saiLed.x - 5, saiLed.y - 2, 6, 2);
    ctx.fillStyle = PALETTE.paper;
    ctx.fillRect(saiLed.x + 2, saiLed.y - 2, 1, 2);
  } else {
    drawIsoBox(ctx, 2.4, 2.0, 0.9, 0.4, 4, PALETTE.paper, PALETTE.tileLight, PALETTE.clinicalMid);
    const sparkFreq = state.blackoutActive ? 10 : 6;
    if (!saiResolved && Math.floor(time * sparkFreq) % 2 === 0) {
      ctx.fillStyle = PALETTE.red;
      ctx.fillRect(stripPos.x - 3, stripPos.y - 8, 2, 2);
      ctx.fillStyle = PALETTE.amber;
      ctx.fillRect(stripPos.x + 2, stripPos.y - 11, 2, 2);
      if (state.blackoutActive) {
        ctx.fillStyle = PALETTE.paper;
        ctx.fillRect(stripPos.x, stripPos.y - 13, 2, 2);
      }
    }
  }

  // 5. Technical laptop V1 on folding stool (frontmost, clear of dc-fisios)
  drawIsoBox(ctx, 2.1, 4.3, 1.0, 0.8, 16, PALETTE.woodLight, PALETTE.woodMid, PALETTE.woodDark);
  const lapPos = isoToScreen(2.6, 4.6, 17);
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

export function drawRecepcionRoom(
  ctx: CanvasRenderingContext2D,
  state: VirtualState,
  time: number,
  drawBehindCounterNpc?: () => void
) {
  const signTL = isoToScreen(0, 1.2, 54);
  const signTR = isoToScreen(0, 3.6, 54);
  const signBR = isoToScreen(0, 3.6, 36);
  const signBL = isoToScreen(0, 1.2, 36);
  drawPolygon(ctx, [signTL, signTR, signBR, signBL], PALETTE.mintDark, PALETTE.ink);
  const scx = Math.round((signTL.x + signBR.x) / 2);
  const scy = Math.round((signTL.y + signBR.y) / 2);
  pxRect(ctx, scx - 2, scy - 5, 4, 10, PALETTE.paper);
  pxRect(ctx, scx - 5, scy - 2, 10, 4, PALETTE.paper);

  const dTL = isoToScreen(0.5, 0, 52);
  const dTR = isoToScreen(1.7, 0, 52);
  const dBR = isoToScreen(1.7, 0, 0);
  const dBL = isoToScreen(0.5, 0, 0);
  drawPolygon(ctx, [dTL, dTR, dBR, dBL], PALETTE.slateMid, PALETTE.ink);
  pxRect(ctx, dTL.x + 8, dTL.y + 24, 3, 3, PALETTE.amber);

  // Draw Lucía in front of the back wall & door, but behind the reception counter
  drawBehindCounterNpc?.();

  drawIsoBox(ctx, 1.0, 2.2, 2.6, 0.9, 24, PALETTE.woodLight, PALETTE.woodMid, PALETTE.woodDark);
  drawIsoBox(ctx, 1.0, 3.1, 0.9, 1.6, 24, PALETTE.woodLight, PALETTE.woodMid, PALETTE.woodDark);

  const monBase = isoToScreen(2.0, 2.5, 25);
  ctx.fillStyle = PALETTE.mint;
  ctx.globalAlpha = 0.16;
  ctx.fillRect(monBase.x - 10, monBase.y - 1, 20, 4);
  ctx.globalAlpha = 1;

  pxRect(ctx, monBase.x - 14, monBase.y - 22, 28, 19, PALETTE.slateMid, PALETTE.ink);
  pxRect(ctx, monBase.x - 12, monBase.y - 20, 24, 14, PALETTE.void);
  pxRect(ctx, monBase.x - 11, monBase.y - 19, 22, 12, PALETTE.slateDark);
  ctx.fillStyle = PALETTE.mint;
  ctx.fillRect(monBase.x - 10, monBase.y - 18, 14, 2);
  ctx.fillStyle = PALETTE.tileLight;
  ctx.fillRect(monBase.x - 10, monBase.y - 14, 16, 2);
  ctx.fillStyle = PALETTE.clinicalMid;
  ctx.fillRect(monBase.x - 10, monBase.y - 10, 10, 2);
  if (Math.floor(time * 2.5) % 2 === 0) {
    ctx.fillStyle = PALETTE.paper;
    ctx.fillRect(monBase.x + 2, monBase.y - 10, 2, 2);
  }
  ctx.fillStyle = PALETTE.mint;
  ctx.fillRect(monBase.x - 12, monBase.y - 5, 2, 1);
  pxRect(ctx, monBase.x - 3, monBase.y - 3, 6, 4, PALETTE.slateDark, PALETTE.ink);

  const positFixed = state.flags.postitRemoved || Boolean(state.users.lucia);
  if (!positFixed) {
    pxRect(ctx, monBase.x + 7, monBase.y - 9, 9, 9, PALETTE.amber, PALETTE.ink);
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(monBase.x + 9, monBase.y - 6, 5, 1);
    ctx.fillRect(monBase.x + 9, monBase.y - 4, 4, 1);
  }

  const folPos = isoToScreen(1.4, 3.8, 25);
  const folderFixed = state.findings.find((f) => f.id === 8)?.status === 'corregido';
  if (folderFixed) {
    // Clean-desk locked privacy tray instead of exposed open clinical sheets
    pxRect(ctx, folPos.x - 10, folPos.y - 5, 20, 11, PALETTE.slateDark, PALETTE.ink);
    pxRect(ctx, folPos.x - 8, folPos.y - 3, 16, 7, PALETTE.mintDark);
    pxRect(ctx, folPos.x - 2, folPos.y - 2, 4, 5, PALETTE.mint, PALETTE.ink);
  } else {
    pxRect(ctx, folPos.x - 9, folPos.y - 3, 21, 12, PALETTE.ink);
    pxRect(ctx, folPos.x - 10, folPos.y - 5, 20, 12, PALETTE.paper, PALETTE.ink);
    pxRect(ctx, folPos.x - 8, folPos.y - 3, 7, 8, PALETTE.tileLight);
    ctx.fillStyle = PALETTE.red;
    ctx.fillRect(folPos.x + 2, folPos.y - 2, 5, 2);
    ctx.fillStyle = PALETTE.slateMid;
    ctx.fillRect(folPos.x + 2, folPos.y + 2, 6, 1);
  }

  drawIsoBox(ctx, 3.8, 1.4, 1.3, 1.1, 18, PALETTE.tileLight, PALETTE.wallLight, PALETTE.clinicalMid);
  drawIsoBox(ctx, 3.9, 1.5, 1.1, 0.9, 14, PALETTE.paper, PALETTE.tileLight, PALETTE.steel, 18, false);
  const prTop = isoToScreen(4.45, 1.95, 32);
  pxRect(ctx, prTop.x - 10, prTop.y - 4, 20, 4, PALETTE.slateMid, PALETTE.ink);
  ctx.fillStyle = Math.floor(time * 4) % 2 === 0 ? PALETTE.mint : PALETTE.paper;
  ctx.fillRect(prTop.x + 6, prTop.y - 3, 2, 2);

  const doorTarget = isoToScreen(1.1, 0.1, 26);
  const ftpAudited = state.findings.find((f) => f.id === 7)?.status !== 'pendiente';
  if (ftpAudited) {
    // SFTP/SMB encrypted lock shield on multifunción
    pxRect(ctx, prTop.x - 3, prTop.y - 12, 7, 7, PALETTE.mint, PALETTE.ink);
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(prTop.x - 1, prTop.y - 10, 3, 3);
  }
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

  drawPlant(ctx, 4.9, 4.6);
}
