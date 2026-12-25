import { RoomId, VirtualState } from '../types/game';

export interface Point2D {
  x: number;
  y: number;
}

export type HotspotKind = 'finding' | 'info';

export type NpcCharacter = 'lucia' | 'marta' | 'elena' | 'paciente';

export interface HotspotDef {
  id: string;
  room: RoomId;
  label: string;
  /** Bounding box in 480x270 internal canvas pixel space (used for brackets & fallback) */
  rect: { x: number; y: number; w: number; h: number };
  /** Precise isometric hit polygon in 480x270 canvas space to prevent AABB overlaps */
  hitPoly?: Point2D[];
  /** Anchor coordinates of the floating status badge so clicking the badge selects this object */
  badgePos?: Point2D;
  /** Distinguishes actionable findings from informational room objects (blue/slate [i]) */
  kind?: HotspotKind;
  findingId?: number;
  inspectTitle: string;
  inspectDetail: string;
  /** Conceptual tool area (never gives away exact copy-paste shell commands) */
  toolClue?: string;
  openModal?: 'terminal' | 'dossier' | 'presupuesto' | 'instantaneas';
  isResolved?: (state: VirtualState) => boolean;
}

export interface NpcDef {
  id: string;
  character: NpcCharacter;
  room: RoomId;
  name: string;
  role: string;
  /** Grid coordinates in the 6x6 isometric floor */
  gx: number;
  gy: number;
  /** Visual pose variant */
  seated?: boolean;
  /** Isometric facing direction for seated or 3/4 poses ('se' = down-right, 'sw' = down-left) */
  facing?: 'se' | 'sw';
  /** Clickable box in 480x270 logical canvas space */
  hitRect: { x: number; y: number; w: number; h: number };
  /** Short contextual line when NPC has no locked/unlocked review quiz (e.g. patients) */
  flavorLine?: string;
}

export interface RoomDef {
  id: RoomId;
  name: string;
  shortName: string;
  subtitle: string;
  floorPrimary: string;
  floorSecondary: string;
  wallLeft: string;
  wallRight: string;
  hotspots: HotspotDef[];
  npcs: NpcDef[];
}

export const ROOMS: RoomDef[] = [
  {
    id: 'almacen',
    name: 'Almacén · Cuarto de servidores',
    shortName: 'Almacén',
    subtitle:
      'Infraestructura central: srv-fisios, dc-fisios, acometida eléctrica y clima',
    floorPrimary: '#798AA8',
    floorSecondary: '#556482',
    wallLeft: '#3D4862',
    wallRight: '#2B3347',
    hotspots: [
      {
        id: 'termo',
        room: 'almacen',
        label: 'Termo de agua',
        rect: { x: 251, y: 46, w: 26, h: 52 },
        hitPoly: [
          { x: 251, y: 46 },
          { x: 277, y: 46 },
          { x: 277, y: 98 },
          { x: 251, y: 98 },
        ],
        badgePos: { x: 263, y: 33 },
        kind: 'finding',
        findingId: 1,
        inspectTitle: 'Situación 1 · Termo pegado al rack',
        inspectDetail:
          'Desprende vapor y posibles fugas sobre srv-fisios y el cableado de red. Riesgo físico crítico de pérdida de hardware y caída de la agenda.',
        openModal: 'dossier',
        isResolved: (s) =>
          s.findings.find((f) => f.id === 1)?.status === 'corregido',
      },
      {
        id: 'rack_srv_fisios',
        room: 'almacen',
        label: 'srv-fisios (Linux)',
        rect: { x: 196, y: 47, w: 56, h: 81 },
        hitPoly: [
          { x: 223, y: 47 },
          { x: 252, y: 61 },
          { x: 252, y: 115 },
          { x: 225, y: 128 },
          { x: 196, y: 114 },
          { x: 196, y: 60 },
        ],
        badgePos: { x: 224, y: 34 },
        kind: 'finding',
        findingId: 11,
        inspectTitle: 'Rack Linux · srv-fisios y puesto V1',
        inspectDetail:
          'Aloja la agenda local (puerto 4486) y el puesto V1. Mantiene credenciales por defecto y servicios sin auditar.',
        toolClue: 'Gestión de contraseñas, servicios systemd y escaneo local.',
        openModal: 'terminal',
        isResolved: (s) =>
          s.users.kali?.password !== 'kali' &&
          !s.services.ssh.active &&
          s.services['fisios-agenda'].active,
      },
      {
        id: 'rack_dc_fisios',
        room: 'almacen',
        label: 'dc-fisios (Win Server)',
        rect: { x: 155, y: 75, w: 55, h: 73 },
        hitPoly: [
          { x: 182, y: 75 },
          { x: 210, y: 89 },
          { x: 210, y: 135 },
          { x: 184, y: 148 },
          { x: 155, y: 134 },
          { x: 155, y: 88 },
        ],
        badgePos: { x: 183, y: 61 },
        kind: 'finding',
        findingId: 12,
        inspectTitle: 'Servidor Windows · dc-fisios',
        inspectDetail:
          'Almacenamiento compartido con permisos demasiado abiertos (equivalentes a 777) sin separación por rol.',
        toolClue: 'Permisos POSIX (propietario, grupo y terceros).',
        openModal: 'terminal',
        isResolved: (s) =>
          s.findings.find((f) => f.id === 12)?.status === 'corregido',
      },
      {
        id: 'ventana',
        room: 'almacen',
        label: 'Ventana almacén',
        rect: { x: 280, y: 48, w: 50, h: 55 },
        hitPoly: [
          { x: 280, y: 48 },
          { x: 329, y: 72 },
          { x: 329, y: 103 },
          { x: 280, y: 79 },
        ],
        badgePos: { x: 305, y: 40 },
        kind: 'finding',
        findingId: 2,
        inspectTitle: 'Situación 2 · Ventana sin cierre',
        inspectDetail:
          'Permite entrada de polvo, humedad y acceso físico directo desde el patio trasero a los servidores.',
        isResolved: (s) => s.flags.windowClosed,
      },
      {
        id: 'enchufe_sin_sai',
        room: 'almacen',
        label: 'Enchufe sin SAI',
        rect: { x: 234, y: 124, w: 50, h: 36 },
        hitPoly: [
          { x: 256, y: 124 },
          { x: 284, y: 140 },
          { x: 256, y: 158 },
          { x: 234, y: 144 },
        ],
        badgePos: { x: 257, y: 120 },
        kind: 'finding',
        findingId: 3,
        inspectTitle: 'Situación 3 · Servidores sin SAI',
        inspectDetail:
          'Sin SAI, cualquier corte eléctrico tumba la agenda clínica (500 €/corte · 3 veces/año). Puedes instalar un SAI provisional aquí.',
        openModal: 'presupuesto',
        isResolved: (s) =>
          Boolean(s.flags.saiInstalled) ||
          s.findings.find((f) => f.id === 3)?.status === 'corregido',
      },
      {
        id: 'caja_luz',
        room: 'almacen',
        label: 'Caja de luz y logs',
        rect: { x: 345, y: 85, w: 28, h: 44 },
        hitPoly: [
          { x: 346, y: 86 },
          { x: 372, y: 99 },
          { x: 372, y: 128 },
          { x: 346, y: 115 },
        ],
        badgePos: { x: 358, y: 74 },
        kind: 'finding',
        findingId: 13,
        inspectTitle: 'Cuadro eléctrico y auditoría de logs',
        inspectDetail:
          'Cuadro eléctrico sin llave y registros SSH (auth.log / journal) sin supervisión periódica frente a fuerza bruta.',
        toolClue: 'Consulta de journal del sistema y filtrado de auth.log.',
        openModal: 'terminal',
        isResolved: (s) =>
          s.findings.find((f) => f.id === 13)?.status === 'corregido',
      },
    ],
    npcs: [],
  },
  {
    id: 'recepcion',
    name: 'Recepción · Mostrador de entrada',
    shortName: 'Recepción',
    subtitle: 'Atención a pacientes, citas diarias y digitalización de volantes',
    floorPrimary: '#CFD9E8',
    floorSecondary: '#A4B4CC',
    wallLeft: '#798AA8',
    wallRight: '#556482',
    hotspots: [
      {
        id: 'monitor_posit',
        room: 'recepcion',
        label: 'Monitor con pósit',
        rect: { x: 211, y: 94, w: 34, h: 30 },
        hitPoly: [
          { x: 211, y: 94 },
          { x: 245, y: 94 },
          { x: 245, y: 124 },
          { x: 211, y: 124 },
        ],
        badgePos: { x: 227, y: 84 },
        kind: 'finding',
        findingId: 6,
        inspectTitle: 'Situación 6 · Pósit con clave compartida',
        inspectDetail:
          'La clave "recepcion" es visible desde la cola de pacientes e impide saber quién consulta cada historia clínica.',
        toolClue: 'Creación de grupos y cuentas nominativas de usuario.',
        openModal: 'terminal',
        isResolved: (s) =>
          s.flags.postitRemoved &&
          Boolean(s.users.lucia) &&
          Boolean(s.groups.recepcion),
      },
      {
        id: 'impresora_ftp',
        room: 'recepcion',
        label: 'Multifunción (FTP)',
        rect: { x: 274, y: 118, w: 62, h: 64 },
        hitPoly: [
          { x: 302, y: 118 },
          { x: 336, y: 135 },
          { x: 336, y: 169 },
          { x: 308, y: 183 },
          { x: 274, y: 166 },
          { x: 274, y: 134 },
        ],
        badgePos: { x: 307, y: 112 },
        kind: 'finding',
        findingId: 7,
        inspectTitle: 'Situación 7 · Escaneo por FTP sin cifrar',
        inspectDetail:
          'Envía informes médicos escaneados en texto claro por puerto 21 hacia el almacén, expuestos a captura en red local.',
        openModal: 'dossier',
        isResolved: (s) =>
          s.findings.find((f) => f.id === 7)?.status === 'corregido',
      },
      {
        id: 'carpeta_documentos',
        room: 'recepcion',
        label: 'Carpeta clínica',
        rect: { x: 166, y: 120, w: 26, h: 18 },
        hitPoly: [
          { x: 166, y: 120 },
          { x: 192, y: 120 },
          { x: 192, y: 138 },
          { x: 166, y: 138 },
        ],
        badgePos: { x: 178, y: 108 },
        kind: 'finding',
        findingId: 8,
        inspectTitle: 'Situación 8 · Papeles expuestos',
        inspectDetail:
          'Consentimientos firmados y diagnósticos abiertos al alcance visual de otros pacientes (incumple mesa limpia / RGPD).',
        openModal: 'dossier',
        isResolved: (s) =>
          s.findings.find((f) => f.id === 8)?.status === 'corregido',
      },
    ],
    npcs: [
      {
        id: 'npc_lucia',
        character: 'lucia',
        room: 'recepcion',
        name: 'Lucía',
        role: 'Recepción',
        gx: 2.2,
        gy: 1.35,
        facing: 'sw',
        hitRect: { x: 248, y: 82, w: 28, h: 48 },
      },
    ],
  },
  {
    id: 'espera',
    name: 'Sala de espera · Pacientes',
    shortName: 'Sala espera',
    subtitle: 'Zona pública sin supervisión constante del personal',
    floorPrimary: '#CFD9E8',
    floorSecondary: '#A4B4CC',
    wallLeft: '#798AA8',
    wallRight: '#556482',
    hotspots: [
      {
        id: 'toma_rj45',
        room: 'espera',
        label: 'Toma RJ45',
        rect: { x: 171, y: 78, w: 26, h: 26 },
        hitPoly: [
          { x: 171, y: 78 },
          { x: 197, y: 78 },
          { x: 197, y: 104 },
          { x: 171, y: 104 },
        ],
        badgePos: { x: 187, y: 69 },
        kind: 'finding',
        findingId: 4,
        inspectTitle: 'Situación 4 · Toma RJ45 expuesta al público',
        inspectDetail:
          'Roseta Ethernet conectada al switch interno: cualquiera en espera puede enchufar un portátil. Deshabilitarla cuesta 0 €.',
        isResolved: (s) => s.flags.rj45Disabled,
      },
      {
        id: 'router_wifi',
        room: 'espera',
        label: 'Router Wi-Fi único',
        rect: { x: 338, y: 92, w: 38, h: 30 },
        hitPoly: [
          { x: 338, y: 92 },
          { x: 376, y: 92 },
          { x: 376, y: 122 },
          { x: 338, y: 122 },
        ],
        badgePos: { x: 357, y: 83 },
        kind: 'finding',
        findingId: 5,
        inspectTitle: 'Situación 5 · Wi-Fi compartida sin aislar',
        inspectDetail:
          'Pacientes y puestos internos comparten el mismo SSID y subred 192.168.10.0/24 sin red de invitados aislada.',
        openModal: 'dossier',
        isResolved: (s) =>
          s.flags.wifiSegmented ||
          s.findings.find((f) => f.id === 5)?.status === 'corregido',
      },
    ],
    npcs: [
      {
        id: 'npc_paciente_1',
        character: 'paciente',
        room: 'espera',
        name: 'Paciente (esperando turno)',
        role: 'Sala de espera',
        gx: 3.55,
        gy: 0.88,
        seated: true,
        facing: 'sw',
        hitRect: { x: 292, y: 98, w: 30, h: 48 },
        flavorLine:
          '«Me conecté a la Wi-Fi de la clínica mientras espero a mi fisio y el móvil me detectó la impresora de recepción y varios ordenadores.»',
      },
      {
        id: 'npc_paciente_2',
        character: 'paciente',
        room: 'espera',
        name: 'Paciente (sillón)',
        role: 'Sala de espera',
        gx: 0.96,
        gy: 4.78,
        seated: true,
        facing: 'se',
        hitRect: { x: 128, y: 114, w: 32, h: 48 },
        flavorLine:
          '«Ayer otro paciente se sentó junto a la pared y comentó que esa toma de red RJ45 tenía luz encendida. ¿No debería estar desconectada?»',
      },
    ],
  },
  {
    id: 'consultas',
    name: 'Consultas y Administración',
    shortName: 'Consultas',
    subtitle:
      'Puestos de fisioterapeutas, administración de Elena y copias de los viernes',
    floorPrimary: '#CFD9E8',
    floorSecondary: '#A4B4CC',
    wallLeft: '#798AA8',
    wallRight: '#556482',
    hotspots: [
      {
        id: 'pc_carpeta_todo',
        room: 'consultas',
        label: 'PC · Carpeta "Todo"',
        rect: { x: 172, y: 82, w: 66, h: 56 },
        hitPoly: [
          { x: 204, y: 82 },
          { x: 236, y: 98 },
          { x: 236, y: 126 },
          { x: 206, y: 140 },
          { x: 172, y: 122 },
          { x: 172, y: 96 },
        ],
        badgePos: { x: 211, y: 70 },
        kind: 'finding',
        findingId: 9,
        inspectTitle: 'Situación 9 · Carpeta "Todo" sin límites',
        inspectDetail:
          'Todo el personal lee y borra la misma carpeta compartida. Un ransomware en una consulta cifraría toda la clínica.',
        toolClue:
          'Creación de carpetas compartidas por grupo y propiedad POSIX.',
        openModal: 'terminal',
        isResolved: (s) =>
          s.findings.find((f) => f.id === 9)?.status === 'corregido',
      },
      {
        id: 'portatil_usb',
        room: 'consultas',
        label: 'Portátil + USB FAT32',
        rect: { x: 274, y: 98, w: 72, h: 54 },
        hitPoly: [
          { x: 306, y: 98 },
          { x: 346, y: 118 },
          { x: 346, y: 142 },
          { x: 314, y: 154 },
          { x: 274, y: 134 },
          { x: 274, y: 112 },
        ],
        badgePos: { x: 310, y: 93 },
        kind: 'finding',
        findingId: 10,
        inspectTitle: 'Situación 10 · USB FAT32 sin cifrar',
        inspectDetail:
          'Copia semanal de historias clínicas en un pendrive FAT32 sin cifrar. Riesgo grave RGPD y hasta 7 días de pérdida (RPO).',
        openModal: 'presupuesto',
        isResolved: (s) =>
          s.findings.find((f) => f.id === 10)?.status === 'corregido' ||
          s.budgetQuiz.section3Solved,
      },
    ],
    npcs: [
      {
        id: 'npc_elena',
        character: 'elena',
        room: 'consultas',
        name: 'Elena',
        role: 'Administración',
        gx: 2.35,
        gy: 3.35,
        facing: 'se',
        hitRect: { x: 200, y: 114, w: 28, h: 45 },
      },
    ],
  },
  {
    id: 'despacho',
    name: 'Despacho de Marta · Dirección',
    shortName: 'Despacho Marta',
    subtitle:
      'Requisitos de negocio, dossier de 14 situaciones y presupuesto anual de 700 €',
    floorPrimary: '#A87956',
    floorSecondary: '#78523A',
    wallLeft: '#556482',
    wallRight: '#3D4862',
    hotspots: [
      {
        id: 'pizarra_requisitos',
        room: 'despacho',
        label: 'Pizarra de requisitos',
        rect: { x: 144, y: 38, w: 74, h: 70 },
        hitPoly: [
          { x: 217, y: 38 },
          { x: 217, y: 72 },
          { x: 144, y: 108 },
          { x: 144, y: 74 },
        ],
        badgePos: { x: 180, y: 36 },
        kind: 'info',
        inspectTitle: 'Requisitos de Marta (Directora)',
        inspectDetail:
          '1) Parada <= 2,5 h. 2) Pérdida historias <= 1 día. 3) Teletrabajo de Elena los viernes. 4) Cumplir RGPD (datos de salud).',
        openModal: 'dossier',
        isResolved: (s) => s.authLogQuiz.solved,
      },
      {
        id: 'archivador_dossier',
        room: 'despacho',
        label: 'Archivador · Dossier',
        rect: { x: 279, y: 79, w: 52, h: 70 },
        hitPoly: [
          { x: 302, y: 79 },
          { x: 331, y: 93 },
          { x: 331, y: 137 },
          { x: 308, y: 149 },
          { x: 279, y: 135 },
          { x: 279, y: 91 },
        ],
        badgePos: { x: 305, y: 66 },
        kind: 'info',
        inspectTitle: 'Dossier de Auditoría (14 situaciones)',
        inspectDetail:
          'Inventario de vulnerabilidades físicas, técnicas y organizativas detectadas en Fisios y análisis de auth.log.',
        openModal: 'dossier',
        isResolved: (s) =>
          s.findings.filter((f) => f.status !== 'pendiente').length >= 10,
      },
      {
        id: 'hoja_presupuesto',
        room: 'despacho',
        label: 'Presupuesto (700 €)',
        rect: { x: 193, y: 118, w: 86, h: 64 },
        hitPoly: [
          { x: 224, y: 118 },
          { x: 279, y: 145 },
          { x: 279, y: 166 },
          { x: 248, y: 182 },
          { x: 193, y: 155 },
          { x: 193, y: 134 },
        ],
        badgePos: { x: 235, y: 112 },
        kind: 'finding',
        findingId: 14,
        inspectTitle: 'Situación 14 · Presupuesto anual (700 €)',
        inspectDetail:
          'Calcula el impacto real de parada, ransomware vs. cortes de luz y decide qué salvaguarda priorizar con 700 €.',
        openModal: 'presupuesto',
        isResolved: (s) => s.budgetQuiz.allSolved,
      },
    ],
    npcs: [
      {
        id: 'npc_marta',
        character: 'marta',
        room: 'despacho',
        name: 'Marta',
        role: 'Directora de Fisios',
        gx: 3.85,
        gy: 2.35,
        facing: 'sw',
        hitRect: { x: 265, y: 120, w: 28, h: 46 },
      },
    ],
  },
];

export function getRoomById(id: RoomId): RoomDef {
  return ROOMS.find((r) => r.id === id) ?? ROOMS[0];
}
