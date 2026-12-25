import { RoomId } from '../../types/game';
import { getRoomById, HotspotDef, NpcDef, Point2D } from '../rooms';
import {
  CANVAS_H,
  CANVAS_W,
  drawIsoBox,
  drawPolygon,
  isoToScreen,
  PALETTE,
  pointInPolygon,
  pxRect,
  SceneHitResult,
  WaterLeakSimState,
} from './primitives';

/** Draw an animated 2.5D isometric pixel-art NPC sprite strictly within the 18-tone palette */
export function drawPixelNpc(
  ctx: CanvasRenderingContext2D,
  npc: NpcDef,
  time: number,
  hasDialogue: boolean,
  isHovered: boolean
) {
  const feet = isoToScreen(npc.gx, npc.gy, npc.seated ? 11 : 0);
  const bob = Math.sin(time * 2.4 + npc.gx * 1.7) > 0.25 ? -1 : 0;
  const blink = Math.floor(time * 1.4 + npc.gy) % 7 === 0 && (time * 4) % 1 < 0.2;
  const armMove = Math.floor(time * 2.5 + npc.gx) % 2 === 0 ? 1 : 0;

  let hairColor: string = PALETTE.woodDark;
  let outfitMain: string = PALETTE.clinicalMid;
  let outfitShade: string = PALETTE.slateMid;
  let accentColor: string = PALETTE.paper;

  if (npc.character === 'lucia') {
    hairColor = PALETTE.woodMid;
    outfitMain = PALETTE.mint;
    outfitShade = PALETTE.mintDark;
    accentColor = PALETTE.paper;
  } else if (npc.character === 'marta') {
    hairColor = PALETTE.woodLight;
    outfitMain = PALETTE.slateMid;
    outfitShade = PALETTE.slateDark;
    accentColor = PALETTE.paper;
  } else if (npc.character === 'elena') {
    hairColor = PALETTE.woodDark;
    outfitMain = PALETTE.amberDark;
    outfitShade = PALETTE.woodDark;
    accentColor = PALETTE.tileLight;
  } else {
    const alt = npc.id.endsWith('2');
    hairColor = alt ? PALETTE.steel : PALETTE.woodMid;
    outfitMain = alt ? PALETTE.woodMid : PALETTE.clinicalMid;
    outfitShade = alt ? PALETTE.woodDark : PALETTE.slateDark;
    accentColor = PALETTE.tileLight;
  }

  // Dedicated 3/4 isometric seated L-pose for sofa NPCs (hips against backrest, diagonal thighs across cushion, vertical shins to floor)
  if (npc.seated) {
    const dir = npc.facing === 'se' ? 1 : -1;
    const hx = feet.x;
    const hy = feet.y;

    // Subtle hover highlight around cushion & feet
    if (isHovered) {
      ctx.strokeStyle = PALETTE.mint;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hx + dir * 10, hy + 12);
      ctx.lineTo(hx + dir * 10 + 11, hy + 18);
      ctx.lineTo(hx + dir * 10, hy + 24);
      ctx.lineTo(hx + dir * 10 - 11, hy + 18);
      ctx.closePath();
      ctx.stroke();
    }

    // Floor shoe shadow right in front of the sofa
    const kneeBackX = hx + dir * 8;
    const kneeBackY = hy + 4;
    const kneeFrontX = hx + dir * 12;
    const kneeFrontY = hy + 7;

    ctx.fillStyle = PALETTE.ink;
    ctx.globalAlpha = 0.35;
    ctx.fillRect(Math.min(kneeBackX, kneeFrontX) - 4, kneeFrontY + 11, 14, 4);
    ctx.globalAlpha = 1;

    // 1. Far leg (thigh extending diagonally along cushion + shin down to floor + shoe)
    drawPolygon(
      ctx,
      [
        { x: hx - dir * 3, y: hy - 5 },
        { x: kneeBackX + dir * 1, y: kneeBackY - 1 },
        { x: kneeBackX - dir * 1, y: kneeBackY + 4 },
        { x: hx - dir * 4, y: hy },
      ],
      PALETTE.void,
      PALETTE.ink
    );
    pxRect(ctx, kneeBackX - 2, kneeBackY + 1, 4, 10, PALETTE.void, PALETTE.ink);
    pxRect(ctx, kneeBackX - (dir > 0 ? 1 : 4), kneeBackY + 10, 5, 3, PALETTE.ink);

    // 2. Near leg (thigh resting across cushion + bent knee + vertical shin + shoe)
    drawPolygon(
      ctx,
      [
        { x: hx - dir * 1, y: hy - 3 },
        { x: kneeFrontX + dir * 1, y: kneeFrontY - 1 },
        { x: kneeFrontX - dir * 1, y: kneeFrontY + 4 },
        { x: hx - dir * 2, y: hy + 2 },
      ],
      PALETTE.slateDark,
      PALETTE.ink
    );
    pxRect(ctx, kneeFrontX - 2, kneeFrontY + 1, 4, 10, PALETTE.slateDark, PALETTE.ink);
    ctx.fillStyle = PALETTE.slateMid;
    ctx.fillRect(kneeFrontX - 1, kneeFrontY + 2, 1, 8);
    pxRect(ctx, kneeFrontX - (dir > 0 ? 1 : 4), kneeFrontY + 10, 5, 3, PALETTE.ink);

    // 3. Far arm reaching forward toward lap/phone
    const torsoY = hy - 16 + bob;
    pxRect(
      ctx,
      hx + (dir > 0 ? 3 : -9),
      torsoY + 3,
      6,
      5,
      outfitShade,
      PALETTE.ink
    );

    // 4. Seated torso leaning comfortably against the sofa backrest (12×14)
    const torsoX = hx - 6 - dir * 1;
    pxRect(ctx, torsoX, torsoY, 12, 14, outfitMain, PALETTE.ink);
    // Side shading on the side away from the facing direction
    pxRect(
      ctx,
      dir > 0 ? torsoX + 1 : torsoX + 7,
      torsoY + 1,
      4,
      12,
      outfitShade
    );
    // Collar / shirt neck shifted slightly toward facing direction
    ctx.fillStyle = accentColor;
    ctx.fillRect(hx - 2 + dir * 1, torsoY + 1, 4, 4);
    // Waist/belt seam
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(torsoX + 1, torsoY + 12, 10, 1);

    // 5. Near arm bent at elbow (upper arm down + forearm angled forward onto lap)
    const shoulderX = dir > 0 ? torsoX - 1 : torsoX + 9;
    pxRect(ctx, shoulderX, torsoY + 2, 4, 7, outfitMain, PALETTE.ink);
    const forearmX = dir > 0 ? shoulderX + 1 : shoulderX - 5;
    pxRect(ctx, forearmX, torsoY + 7 + (armMove ? 0 : 1), 8, 4, outfitMain, PALETTE.ink);
    // Hand at end of forearm
    const handX = dir > 0 ? forearmX + 7 : forearmX - 1;
    const handY = torsoY + 8 + (armMove ? 0 : 1);
    ctx.fillStyle = PALETTE.tileLight;
    ctx.fillRect(handX, handY, 2, 2);

    // Patient 1 holds a glowing smartphone in front of their lap
    if (npc.id.endsWith('1')) {
      const phoneX = dir > 0 ? handX + 1 : handX - 4;
      pxRect(ctx, phoneX, handY - 5, 5, 7, PALETTE.void, PALETTE.ink);
      ctx.fillStyle = PALETTE.tileLight;
      ctx.fillRect(phoneX + 1, handY - 4, 3, 4);
    }

    // 6. 3/4 Seated Head (10×11) looking toward facing direction (se or sw)
    const headX = hx - 5 - dir * 1;
    const headY = torsoY - 10;
    pxRect(ctx, headX, headY, 10, 11, PALETTE.paper, PALETTE.ink);
    pxRect(ctx, headX + 1, headY + 4, 8, 6, PALETTE.tileLight);
    pxRect(ctx, headX - 1, headY - 2, 12, 5, hairColor, PALETTE.ink);
    // Back-of-head hair lock on the side away from facing
    ctx.fillStyle = hairColor;
    ctx.fillRect(dir > 0 ? headX - 1 : headX + 9, headY + 2, 2, 6);

    // Eyes shifted toward facing direction for crisp 3/4 look
    const eyeBaseX = headX + (dir > 0 ? 4 : 2);
    if (!blink) {
      ctx.fillStyle = PALETTE.ink;
      ctx.fillRect(eyeBaseX, headY + 5, 2, 2);
      ctx.fillRect(eyeBaseX + 3, headY + 5, 2, 2);
    } else {
      ctx.fillStyle = PALETTE.ink;
      ctx.fillRect(eyeBaseX, headY + 6, 2, 1);
      ctx.fillRect(eyeBaseX + 3, headY + 6, 2, 1);
    }
    return;
  }

  // Standing NPCs (Lucía, Elena, Marta) in 3/4 isometric stance matching seated patients
  const dir = npc.facing === 'se' ? 1 : -1;
  ctx.fillStyle = PALETTE.ink;
  ctx.globalAlpha = 0.36;
  ctx.fillRect(feet.x - 9, feet.y - 1, 18, 5);
  ctx.globalAlpha = 1;

  if (isHovered) {
    ctx.strokeStyle = PALETTE.mint;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(feet.x, feet.y - 6);
    ctx.lineTo(feet.x + 13, feet.y + 1);
    ctx.lineTo(feet.x, feet.y + 8);
    ctx.lineTo(feet.x - 13, feet.y + 1);
    ctx.closePath();
    ctx.stroke();
  }

  const baseY = feet.y;

  // 3/4 staggered legs & shoes (back leg slightly behind & darker, front leg slightly forward)
  const backLegX = feet.x + (dir > 0 ? 1 : -5);
  const frontLegX = feet.x + (dir > 0 ? -5 : 1);
  pxRect(ctx, backLegX, baseY - 14, 4, 13, PALETTE.void, PALETTE.ink);
  ctx.fillStyle = PALETTE.ink;
  ctx.fillRect(backLegX + (dir > 0 ? 0 : -1), baseY - 2, 5, 3);

  pxRect(ctx, frontLegX, baseY - 14, 4, 14, PALETTE.slateDark, PALETTE.ink);
  ctx.fillStyle = PALETTE.slateMid;
  ctx.fillRect(frontLegX + (dir > 0 ? 2 : 1), baseY - 13, 1, 11);
  ctx.fillStyle = PALETTE.ink;
  ctx.fillRect(frontLegX + (dir > 0 ? 0 : -1), baseY - 1, 5, 3);

  // Far arm (behind torso, shifted toward facing side)
  const torsoH = 15;
  const torsoY = baseY - 28 + bob;
  const armH = 11;
  const farArmX = dir > 0 ? feet.x + 5 : feet.x - 9;
  pxRect(ctx, farArmX, torsoY + 1 + (1 - armMove), 4, armH, outfitShade, PALETTE.ink);
  ctx.fillStyle = PALETTE.tileLight;
  ctx.fillRect(farArmX + 1, torsoY + armH + (1 - armMove) - 1, 2, 2);

  // 3/4 Torso (13px wide × 15px tall) with side shadow away from facing direction
  const torsoX = feet.x - 6 - (dir > 0 ? 1 : 0);
  pxRect(ctx, torsoX, torsoY, 13, torsoH, outfitMain, PALETTE.ink);
  pxRect(
    ctx,
    dir > 0 ? torsoX + 1 : torsoX + 8,
    torsoY + 1,
    4,
    torsoH - 2,
    outfitShade
  );
  // Collar / V-neck shifted toward facing side
  ctx.fillStyle = accentColor;
  ctx.fillRect(torsoX + (dir > 0 ? 6 : 2), torsoY + 1, 5, 4);
  // Belt line
  ctx.fillStyle = PALETTE.ink;
  ctx.fillRect(torsoX + 1, torsoY + torsoH - 2, 11, 1);
  // ID badge for Lucía / Marta on chest
  if (npc.character === 'lucia' || npc.character === 'marta') {
    ctx.fillStyle = PALETTE.amber;
    ctx.fillRect(torsoX + (dir > 0 ? 7 : 3), torsoY + 6, 3, 3);
  }

  // Near arm (foreground shoulder + hand)
  const nearArmX = dir > 0 ? torsoX - 2 : torsoX + 11;
  pxRect(ctx, nearArmX, torsoY + 1 + armMove, 4, armH, outfitMain, PALETTE.ink);
  ctx.fillStyle = PALETTE.tileLight;
  ctx.fillRect(nearArmX + 1, torsoY + armH + armMove - 1, 2, 2);

  // Elena holds an audit clipboard angled toward her facing direction
  if (npc.character === 'elena') {
    const clipX = dir > 0 ? feet.x + 6 : feet.x - 12;
    pxRect(ctx, clipX, torsoY + 5, 6, 8, PALETTE.paper, PALETTE.ink);
    ctx.fillStyle = PALETTE.mint;
    ctx.fillRect(clipX + 1, torsoY + 7, 4, 2);
    ctx.fillStyle = PALETTE.slateMid;
    ctx.fillRect(clipX + 1, torsoY + 10, 4, 1);
  }

  // 3/4 Head (10×11) + Hair volume + directional eyes
  const headX = feet.x - 5;
  const headY = torsoY - 11;
  pxRect(ctx, headX, headY, 10, 11, PALETTE.paper, PALETTE.ink);
  pxRect(ctx, headX + 1, headY + 4, 8, 6, PALETTE.tileLight);
  pxRect(ctx, headX - 1, headY - 2, 12, 5, hairColor, PALETTE.ink);
  // Hair side lock thicker on the back-of-head side
  ctx.fillStyle = hairColor;
  ctx.fillRect(dir > 0 ? headX - 1 : headX + 8, headY + 2, 3, 7);
  ctx.fillRect(dir > 0 ? headX + 9 : headX - 1, headY + 2, 2, 4);

  // 3/4 Eyes shifted toward facing direction
  const eyeBaseX = headX + (dir > 0 ? 4 : 2);
  if (!blink) {
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(eyeBaseX, headY + 5, 2, 2);
    ctx.fillRect(eyeBaseX + 3, headY + 5, 2, 2);
  } else {
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(eyeBaseX, headY + 6, 2, 1);
    ctx.fillRect(eyeBaseX + 3, headY + 6, 2, 1);
  }

  // Glasses for Marta aligned to 3/4 eyes
  if (npc.character === 'marta') {
    ctx.fillStyle = PALETTE.slateDark;
    ctx.fillRect(eyeBaseX - 1, headY + 4, 7, 1);
    ctx.fillRect(eyeBaseX + 2, headY + 5, 1, 1);
  }

  // Floating animated speech bubble when NPC has an available review dialogue
  if (hasDialogue) {
    const sbBob = Math.round(Math.sin(time * 4.2) * 1.5);
    const sx = feet.x - 8;
    const sy = headY - 16 + sbBob;
    pxRect(ctx, sx, sy, 16, 11, PALETTE.paper, PALETTE.ink);
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(feet.x - 1, sy + 11, 3, 2);
    ctx.fillStyle = PALETTE.paper;
    ctx.fillRect(feet.x, sy + 10, 2, 2);
    const activeDot = Math.floor(time * 3) % 3;
    for (let d = 0; d < 3; d++) {
      ctx.fillStyle = d === activeDot ? PALETTE.mint : PALETTE.slateMid;
      ctx.fillRect(sx + 4 + d * 3, sy + 5, 2, 2);
    }
  }
}

/** Visual water-leak consequence simulation in Almacén after choosing a Termo intervention */
export function drawWaterLeakSimulation(
  ctx: CanvasRenderingContext2D,
  sim: WaterLeakSimState,
  time: number
) {
  const termoBase = isoToScreen(1.0, 0.14, 18);
  const rackFloor = isoToScreen(1.0, 1.5, 0);
  const p = Math.min(1, Math.max(0, sim.progress));

  if (sim.mode === 'contained') {
    drawIsoBox(
      ctx,
      0.72,
      0.08,
      0.72,
      0.55,
      4,
      PALETTE.mintDark,
      PALETTE.steel,
      PALETTE.slateDark,
      0,
      false
    );
    for (let i = 0; i < 4; i++) {
      const dp = (time * 2.4 + i * 0.25) % 1;
      const dy = termoBase.y + 8 + Math.round(dp * 14);
      ctx.fillStyle = PALETTE.tileLight;
      ctx.fillRect(termoBase.x - 3 + (i % 2) * 4, dy, 2, 3);
    }
    pxRect(ctx, termoBase.x - 24, termoBase.y - 58, 56, 11, PALETTE.mintDark, PALETTE.mint);
    ctx.fillStyle = PALETTE.paper;
    ctx.font = 'bold 6px monospace';
    ctx.textBaseline = 'middle';
    ctx.fillText('FUGA CONTENIDA', termoBase.x - 21, termoBase.y - 52);
  } else {
    for (let i = 0; i < 8; i++) {
      const dp = (time * 3.2 + i * 0.14) % 1;
      const dx = termoBase.x - 4 - Math.round(dp * 16);
      const dy = termoBase.y + 8 + Math.round(dp * 34);
      ctx.fillStyle = i % 2 === 0 ? PALETTE.paper : PALETTE.clinicalMid;
      ctx.fillRect(dx, dy, 2, 4);
    }
    const spread = 12 + Math.round(p * 32);
    ctx.fillStyle = PALETTE.clinicalMid;
    ctx.globalAlpha = 0.72;
    ctx.fillRect(rackFloor.x - spread / 2, rackFloor.y - 4, spread, Math.round(spread * 0.42));
    ctx.fillStyle = PALETTE.paper;
    ctx.globalAlpha = 0.55;
    ctx.fillRect(rackFloor.x - spread / 3, rackFloor.y - 2, Math.round(spread * 0.5), 2);
    ctx.globalAlpha = 1;

    const srvSpark = isoToScreen(1.2, 1.5, 28);
    if (Math.floor(time * 10) % 2 === 0) {
      ctx.fillStyle = PALETTE.amber;
      ctx.fillRect(srvSpark.x - 6, srvSpark.y - 4, 3, 2);
      ctx.fillRect(srvSpark.x + 4, srvSpark.y + 2, 3, 2);
      ctx.fillStyle = PALETTE.red;
      ctx.fillRect(srvSpark.x - 2, srvSpark.y - 8, 2, 3);
      ctx.fillStyle = PALETTE.paper;
      ctx.fillRect(srvSpark.x + 1, srvSpark.y - 2, 2, 2);
    }

    pxRect(ctx, srvSpark.x - 28, srvSpark.y - 44, 58, 11, PALETTE.redDark, PALETTE.amber);
    ctx.fillStyle = PALETTE.paper;
    ctx.font = 'bold 6px monospace';
    ctx.textBaseline = 'middle';
    ctx.fillText('CORTO EN RACK', srvSpark.x - 24, srvSpark.y - 38);
  }
}

function isPointInBadge(x: number, y: number, badgePos?: Point2D): boolean {
  if (!badgePos) return false;
  return (
    x >= badgePos.x - 8 &&
    x <= badgePos.x + 8 &&
    y >= badgePos.y - 3 &&
    y <= badgePos.y + 15
  );
}

function isPointInHotspotBody(x: number, y: number, h: HotspotDef): boolean {
  if (h.hitPoly && h.hitPoly.length >= 3) {
    return pointInPolygon(x, y, h.hitPoly);
  }
  return (
    x >= h.rect.x &&
    x <= h.rect.x + h.rect.w &&
    y >= h.rect.y &&
    y <= h.rect.y + h.rect.h
  );
}

/**
 * Exact scene hit-test: checks floating badges first, then NPCs, then isometric
 * hotspot polygons in front-to-back order.
 */
export function hitTestScene(
  roomId: RoomId,
  canvasX: number,
  canvasY: number
): SceneHitResult | null {
  if (canvasX < 0 || canvasX > CANVAS_W || canvasY < 0 || canvasY > CANVAS_H) {
    return null;
  }
  const room = getRoomById(roomId);

  for (let i = room.hotspots.length - 1; i >= 0; i--) {
    const h = room.hotspots[i];
    if (isPointInBadge(canvasX, canvasY, h.badgePos)) {
      return { kind: 'hotspot', hotspot: h };
    }
  }

  for (let i = room.npcs.length - 1; i >= 0; i--) {
    const npc = room.npcs[i];
    const r = npc.hitRect;
    if (
      canvasX >= r.x &&
      canvasX <= r.x + r.w &&
      canvasY >= r.y - 12 &&
      canvasY <= r.y + r.h
    ) {
      return { kind: 'npc', npc };
    }
  }

  for (let i = room.hotspots.length - 1; i >= 0; i--) {
    const h = room.hotspots[i];
    if (isPointInHotspotBody(canvasX, canvasY, h)) {
      return { kind: 'hotspot', hotspot: h };
    }
  }

  return null;
}

export function hitTestHotspot(
  roomId: RoomId,
  canvasX: number,
  canvasY: number
): HotspotDef | null {
  const hit = hitTestScene(roomId, canvasX, canvasY);
  if (hit && hit.kind === 'hotspot') return hit.hotspot;
  if (canvasX < 0 || canvasX > CANVAS_W || canvasY < 0 || canvasY > CANVAS_H) {
    return null;
  }
  const room = getRoomById(roomId);
  for (let i = room.hotspots.length - 1; i >= 0; i--) {
    const h = room.hotspots[i];
    if (isPointInBadge(canvasX, canvasY, h.badgePos) || isPointInHotspotBody(canvasX, canvasY, h)) {
      return h;
    }
  }
  return null;
}
