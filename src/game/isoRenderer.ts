import { RoomId, VirtualState } from '../types/game';
import { getRoomById } from './rooms';
import {
  BadgeVariant,
  CANVAS_H,
  CANVAS_W,
  drawIsoBox,
  drawIsoTile,
  drawPolygon,
  drawSpriteAlertBadge,
  drawWall,
  getHotspotBadgeVariant,
  GRID_SIZE,
  isoToScreen,
  mapClientToLogicalCanvas,
  PALETTE,
  pointInPolygon,
  pxRect,
  RenderRoomEffects,
  RoomCamera,
  SceneHitResult,
  WaterLeakSimState,
} from './iso/primitives';
import {
  drawPixelNpc,
  drawWaterLeakSimulation,
  hitTestHotspot,
  hitTestScene,
} from './iso/actors';
import { drawAlmacenRoom, drawRecepcionRoom } from './iso/roomsAlmacenRecepcion';
import {
  drawConsultasRoom,
  drawDespachoRoom,
  drawEsperaRoom,
} from './iso/roomsEsperaConsultasDespacho';

export type {
  BadgeVariant,
  RoomCamera,
  WaterLeakSimState,
  RenderRoomEffects,
  SceneHitResult,
};

export {
  CANVAS_W,
  CANVAS_H,
  PALETTE,
  isoToScreen,
  mapClientToLogicalCanvas,
  pointInPolygon,
  getHotspotBadgeVariant,
  drawIsoTile,
  drawIsoBox,
  drawWall,
  drawSpriteAlertBadge,
  hitTestScene,
  hitTestHotspot,
};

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
  transitionAlpha = 0,
  effects?: RenderRoomEffects
) {
  ctx.imageSmoothingEnabled = false;
  const room = getRoomById(roomId);
  const smoothTime = effects?.smoothTime ?? time;
  const cam = effects?.camera ?? { zoom: 1, panX: 0, panY: 0 };

  ctx.fillStyle = PALETTE.void;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  ctx.save();
  if (cam.zoom > 1 || cam.panX !== 0 || cam.panY !== 0) {
    const cx = CANVAS_W / 2;
    const cy = CANVAS_H / 2;
    ctx.translate(Math.round(cx + cam.panX), Math.round(cy + cam.panY));
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cx, -cy);
  }

  const staticLayer = getStaticRoomLayer(roomId);
  if (staticLayer) {
    ctx.drawImage(staticLayer, 0, 0);
  } else {
    drawWall(
      ctx,
      room.wallLeft,
      room.wallRight,
      room.floorPrimary,
      room.floorSecondary,
      roomId === 'despacho'
    );
  }

  const drawLuciaBehindCounter = () => {
    for (const npc of room.npcs) {
      if (npc.id === 'npc_lucia') {
        drawPixelNpc(
          ctx,
          npc,
          time,
          Boolean(effects?.npcHasDialogue?.[npc.id]),
          effects?.hoveredNpcId === npc.id
        );
      }
    }
  };

  switch (roomId) {
    case 'almacen':
      drawAlmacenRoom(ctx, state, time);
      break;
    case 'recepcion':
      drawRecepcionRoom(ctx, state, time, drawLuciaBehindCounter);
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

  for (const npc of room.npcs) {
    if (npc.id !== 'npc_lucia') {
      drawPixelNpc(
        ctx,
        npc,
        time,
        Boolean(effects?.npcHasDialogue?.[npc.id]),
        effects?.hoveredNpcId === npc.id
      );
    }
  }

  if (roomId === 'almacen' && effects?.waterLeakSim) {
    drawWaterLeakSimulation(ctx, effects.waterLeakSim, smoothTime);
  }

  for (const h of room.hotspots) {
    if (!h.badgePos) continue;
    const variant = getHotspotBadgeVariant(h, state);
    drawSpriteAlertBadge(ctx, h.badgePos.x, h.badgePos.y, variant, time);
  }

  if (effects?.flashHotspotIds && effects.flashHotspotIds.length > 0) {
    const fp = effects.flashProgress ?? 0.5;
    const alpha = Math.max(0, 1 - fp);
    for (const h of room.hotspots) {
      if (!effects.flashHotspotIds.includes(h.id)) continue;
      const cx = Math.round(h.rect.x + h.rect.w / 2);
      const cy = Math.round(h.rect.y + h.rect.h / 2);
      const ringR = Math.round(10 + fp * 26);

      ctx.save();
      ctx.globalAlpha = alpha * 0.9;
      ctx.strokeStyle = PALETTE.mint;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
      ctx.stroke();

      for (let s = 0; s < 8; s++) {
        const ang = (s / 8) * Math.PI * 2 + fp * 0.8;
        const dist = 8 + fp * 24;
        const sx = Math.round(cx + Math.cos(ang) * dist);
        const sy = Math.round(cy + Math.sin(ang) * dist);
        ctx.fillStyle = s % 2 === 0 ? PALETTE.mint : PALETTE.paper;
        ctx.fillRect(sx - 1, sy - 1, 3, 3);
      }
      ctx.restore();
    }
  }

  if (effects?.highlightedHotspotId) {
    const target = room.hotspots.find(
      (h) => h.id === effects.highlightedHotspotId
    );
    if (target) {
      const cx = Math.round(target.rect.x + target.rect.w / 2);
      const cy = Math.round(target.rect.y + target.rect.h / 2);
      const pulse = (smoothTime * 1.8) % 1;
      const rad = Math.round(12 + pulse * 22);
      ctx.save();
      ctx.strokeStyle = PALETTE.amber;
      ctx.globalAlpha = 1 - pulse * 0.85;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.stroke();

      const innerR = Math.round(8 + ((pulse + 0.5) % 1) * 16);
      ctx.strokeStyle = PALETTE.mint;
      ctx.globalAlpha = 1 - ((pulse + 0.5) % 1) * 0.85;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  if (state.blackoutActive) {
    const flicker = 0.52 + Math.sin(time * 9) * 0.04;
    ctx.fillStyle = PALETTE.void;
    ctx.globalAlpha = flicker;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.globalAlpha = 1;
    if (Math.floor(time * 2.5) % 2 === 0) {
      pxRect(ctx, CANVAS_W - 62, 10, 52, 12, PALETTE.redDark, PALETTE.red);
      ctx.fillStyle = PALETTE.paper;
      ctx.font = 'bold 7px monospace';
      ctx.textBaseline = 'middle';
      ctx.fillText('SIN LUZ', CANVAS_W - 55, 16);
    }
  }

  for (const h of room.hotspots) {
    const isHovered = h.id === hoveredHotspotId;
    const isSelected = h.id === selectedHotspotId;
    if (!isHovered && !isSelected) continue;

    const variant = getHotspotBadgeVariant(h, state);
    const highlightColor =
      variant === 'fixed'
        ? PALETTE.mint
        : variant === 'info'
        ? PALETTE.tileLight
        : PALETTE.amber;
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
      const tx = Math.max(
        8,
        Math.min(CANVAS_W - tw - 8, Math.round(x + w / 2 - tw / 2))
      );
      const ty = Math.max(8, y - th - 4);

      pxRect(ctx, tx, ty, tw, th, PALETTE.ink, highlightColor);
      ctx.fillStyle = PALETTE.paper;
      ctx.textBaseline = 'middle';
      ctx.fillText(label, tx + 5, ty + 7);
    }
  }

  if (effects?.hoveredNpcId) {
    const npc = room.npcs.find((n) => n.id === effects.hoveredNpcId);
    if (npc) {
      const hasDlg = Boolean(effects.npcHasDialogue?.[npc.id]);
      const label = hasDlg
        ? `${npc.name} · ${npc.role} (Hablar)`
        : `${npc.name} · ${npc.role}`;
      ctx.font = 'bold 8px monospace';
      const tw = Math.ceil(ctx.measureText(label).width) + 10;
      const th = 14;
      const tx = Math.max(
        8,
        Math.min(
          CANVAS_W - tw - 8,
          Math.round(npc.hitRect.x + npc.hitRect.w / 2 - tw / 2)
        )
      );
      const ty = Math.max(8, npc.hitRect.y - th - 14);
      pxRect(ctx, tx, ty, tw, th, PALETTE.ink, PALETTE.mint);
      ctx.fillStyle = PALETTE.paper;
      ctx.textBaseline = 'middle';
      ctx.fillText(label, tx + 5, ty + 7);
    }
  }

  ctx.restore();

  if (transitionAlpha > 0.01) {
    ctx.fillStyle = PALETTE.ink;
    const step = 12;
    for (let y = 0; y < CANVAS_H; y += step) {
      const barH = Math.ceil(step * transitionAlpha);
      ctx.fillRect(0, y, CANVAS_W, barH);
    }
  }
}
