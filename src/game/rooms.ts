import { RoomId, VirtualState } from '../types/game';

export interface HotspotDef {
  id: string;
  room: RoomId;
  label: string;
  /** Bounding box in 480x270 internal canvas pixel space */
  rect: { x: number; y: number; w: number; h: number };
  findingId?: number;
  inspectTitle: string;
  inspectDetail: string;
  suggestedCommand?: string;
  openModal?: 'terminal' | 'dossier' | 'presupuesto' | 'instantaneas';
  isResolved?: (state: VirtualState) => boolean;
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
}

export const ROOMS: RoomDef[] = [
  {
    id: 'almacen',
    name: 'Almacén · Cuarto de servidores',
    shortName: 'Almacén',
    subtitle: 'Infraestructura central: srv-fisios, dc-fisios, acometida eléctrica y clima',
    floorPrimary: '#798AA8',
    floorSecondary: '#556482',
    wallLeft: '#3D4862',
    wallRight: '#2B3347',
    hotspots: [
      {
        id: 'rack_srv_fisios',
        room: 'almacen',
        label: 'srv-fisios (Linux)',
        rect: { x: 196, y: 52, w: 54, h: 78 },
        findingId: 11,
        inspectTitle: 'Rack Linux · srv-fisios y puesto V1',
        inspectDetail:
          'Aloja la agenda local (puerto 4486) y da soporte al laboratorio V1. Requiere cambiar la contraseña inicial de kali, ajustar permisos POSIX y controlar SSH.',
        suggestedCommand: 'passwd  |  systemctl status fisios-agenda',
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
        rect: { x: 162, y: 74, w: 56, h: 72 },
        findingId: 12,
        inspectTitle: 'Servidor Windows · dc-fisios',
        inspectDetail:
          'Controlador de dominio y almacenamiento de clínica. Las carpetas compartidas arrastran permisos excesivos (equivalentes a 777) sin separación estricta por rol.',
        suggestedCommand: 'chmod 750 ~/fisios/facturas  |  ls -ld /srv/recepcion',
        openModal: 'terminal',
        isResolved: (s) => s.findings.find((f) => f.id === 12)?.status === 'corregido',
      },
      {
        id: 'termo',
        room: 'almacen',
        label: 'Termo de agua',
        rect: { x: 235, y: 36, w: 28, h: 58 },
        findingId: 1,
        inspectTitle: 'Situación 1 · Termo de agua pegado al rack',
        inspectDetail:
          'El termo eléctrico desprende vapor y puede sufrir fugas directamente sobre srv-fisios y el cableado de red. Riesgo físico crítico de pérdida de hardware y datos.',
        openModal: 'dossier',
        isResolved: (s) => s.findings.find((f) => f.id === 1)?.status !== 'pendiente',
      },
      {
        id: 'ventana',
        room: 'almacen',
        label: 'Ventana almacén',
        rect: { x: 274, y: 44, w: 56, h: 60 },
        findingId: 2,
        inspectTitle: 'Situación 2 · Ventana sin cierre en cuarto técnico',
        inspectDetail:
          'La ventana abierta deja entrar polvo, humedad y facilita acceso físico no autorizado desde el patio trasero directamente a los servidores.',
        isResolved: (s) => s.flags.windowClosed,
      },
      {
        id: 'enchufe_sin_sai',
        room: 'almacen',
        label: 'Enchufe sin SAI',
        rect: { x: 232, y: 120, w: 52, h: 40 },
        findingId: 3,
        inspectTitle: 'Situación 3 · Servidores directos al enchufe sin SAI',
        inspectDetail:
          'Sin Sistema de Alimentación Ininterrumpida (SAI), los 3 cortes de luz al año paralizan la clínica 2 h + 2 h de técnico cada vez (1.500 €/año de pérdida).',
        openModal: 'presupuesto',
        isResolved: (s) =>
          s.findings.find((f) => f.id === 3)?.status !== 'pendiente' ||
          s.budgetQuiz.section2Solved,
      },
      {
        id: 'caja_luz',
        room: 'almacen',
        label: 'Caja de luz y logs',
        rect: { x: 342, y: 84, w: 34, h: 46 },
        findingId: 13,
        inspectTitle: 'Cuadro eléctrico y auditoría de registros',
        inspectDetail:
          'Cuadro eléctrico sin llave junto al panel de parcheo. Además, los registros SSH (auth.log) y el journal de srv-fisios no se revisan periódicamente.',
        suggestedCommand: 'journalctl -b  |  grep "for root" /usr/local/share/fisios-retos/a07/auth.log',
        openModal: 'terminal',
        isResolved: (s) => s.findings.find((f) => f.id === 13)?.status === 'corregido',
      },
    ],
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
        rect: { x: 205, y: 84, w: 46, h: 42 },
        findingId: 6,
        inspectTitle: 'Situación 6 · Pósit "recepcion" en el monitor',
        inspectDetail:
          'La contraseña compartida "recepcion" está escrita en un pósit amarillo visible desde el otro lado del mostrador. Impide saber quién accede a cada ficha.',
        suggestedCommand: 'sudo adduser lucia  |  sudo addgroup recepcion',
        openModal: 'terminal',
        isResolved: (s) => s.flags.postitRemoved || Boolean(s.users.lucia),
      },
      {
        id: 'impresora_ftp',
        room: 'recepcion',
        label: 'Multifunción (FTP)',
        rect: { x: 272, y: 112, w: 66, h: 62 },
        findingId: 7,
        inspectTitle: 'Situación 7 · Escaneo por FTP en texto claro',
        inspectDetail:
          'La impresora multifunción envía informes médicos escaneados al almacén mediante FTP sin cifrar (puerto 21). Cualquiera en la red podría capturar las imágenes.',
        openModal: 'dossier',
        isResolved: (s) => s.findings.find((f) => f.id === 7)?.status !== 'pendiente',
      },
      {
        id: 'carpeta_documentos',
        room: 'recepcion',
        label: 'Carpeta clínica',
        rect: { x: 158, y: 106, w: 42, h: 36 },
        findingId: 8,
        inspectTitle: 'Situación 8 · Documentación expuesta sobre mostrador',
        inspectDetail:
          'Carpetas con consentimientos firmados y diagnósticos quedan abiertas al alcance visual de los pacientes en espera. Incumple el principio de confidencialidad RGPD.',
        openModal: 'dossier',
        isResolved: (s) => s.findings.find((f) => f.id === 8)?.status !== 'pendiente',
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
        rect: { x: 162, y: 66, w: 44, h: 44 },
        findingId: 4,
        inspectTitle: 'Situación 4 · Toma de red RJ45 expuesta al público',
        inspectDetail:
          'Una roseta Ethernet conectada directamente al switch interno permite que cualquiera conecte un portátil en la sala de espera. Deshabilitar el puerto cuesta 0 €.',
        isResolved: (s) => s.flags.rj45Disabled,
      },
      {
        id: 'router_wifi',
        room: 'espera',
        label: 'Router Wi-Fi único',
        rect: { x: 328, y: 78, w: 58, h: 52 },
        findingId: 5,
        inspectTitle: 'Situación 5 · Wi-Fi compartida por pacientes y clínica',
        inspectDetail:
          'El router del operador emite una única red inalámbrica para móviles de pacientes y equipos de trabajo, rompiendo el aislamiento de red interna.',
        openModal: 'dossier',
        isResolved: (s) =>
          s.flags.wifiSegmented ||
          s.findings.find((f) => f.id === 5)?.status !== 'pendiente',
      },
    ],
  },
  {
    id: 'consultas',
    name: 'Consultas y Administración',
    shortName: 'Consultas',
    subtitle: 'Puestos de fisioterapeutas, administración de Elena y copias de los viernes',
    floorPrimary: '#CFD9E8',
    floorSecondary: '#A4B4CC',
    wallLeft: '#798AA8',
    wallRight: '#556482',
    hotspots: [
      {
        id: 'pc_carpeta_todo',
        room: 'consultas',
        label: 'PC · Carpeta "Todo"',
        rect: { x: 170, y: 74, w: 68, h: 60 },
        findingId: 9,
        inspectTitle: 'Situación 9 · Carpeta compartida "Todo" sin límites',
        inspectDetail:
          'Todo el personal lee y modifica la misma carpeta compartida. Un ransomware o borrado accidental desde cualquier consulta comprometería facturación e historias clínicas.',
        suggestedCommand: 'sudo mkdir -p /srv/recepcion && sudo chown root:recepcion /srv/recepcion && sudo chmod 770 /srv/recepcion',
        openModal: 'terminal',
        isResolved: (s) => s.findings.find((f) => f.id === 9)?.status === 'corregido',
      },
      {
        id: 'portatil_usb',
        room: 'consultas',
        label: 'Portátil + USB FAT32',
        rect: { x: 270, y: 92, w: 72, h: 58 },
        findingId: 10,
        inspectTitle: 'Situación 10 · Pendrive USB FAT32 sin cifrar (viernes)',
        inspectDetail:
          'Los viernes Marta copia las historias clínicas a un USB FAT32 sin cifrar que se lleva a casa. Si se pierde o roba, hay brecha grave de datos de salud y RPO de hasta 7 días.',
        openModal: 'presupuesto',
        isResolved: (s) =>
          s.findings.find((f) => f.id === 10)?.status !== 'pendiente' ||
          s.budgetQuiz.section3Solved,
      },
    ],
  },
  {
    id: 'despacho',
    name: 'Despacho de Marta · Dirección',
    shortName: 'Despacho Marta',
    subtitle: 'Requisitos de negocio, dossier de 14 situaciones y presupuesto anual de 700 €',
    floorPrimary: '#A87956',
    floorSecondary: '#78523A',
    wallLeft: '#556482',
    wallRight: '#3D4862',
    hotspots: [
      {
        id: 'pizarra_requisitos',
        room: 'despacho',
        label: 'Pizarra de requisitos',
        rect: { x: 142, y: 38, w: 78, h: 72 },
        inspectTitle: 'Requisitos innegociables de Marta (Directora)',
        inspectDetail:
          '1) Agenda parada <= 2,5 h (media mañana). 2) Pérdida de historias <= 1 día. 3) Elena debe teletrabajar los viernes. 4) Cumplir RGPD (datos de salud).',
        openModal: 'dossier',
        isResolved: (s) => s.authLogQuiz.solved,
      },
      {
        id: 'archivador_dossier',
        room: 'despacho',
        label: 'Archivador · Dossier',
        rect: { x: 266, y: 76, w: 56, h: 72 },
        inspectTitle: 'Dossier de Auditoría N0 (14 situaciones)',
        inspectDetail:
          'Recoge el inventario completo de vulnerabilidades físicas, técnicas y organizativas detectadas en la clínica Fisios y el análisis forense de auth.log.',
        openModal: 'dossier',
        isResolved: (s) =>
          s.findings.filter((f) => f.status !== 'pendiente').length >= 10,
      },
      {
        id: 'hoja_presupuesto',
        room: 'despacho',
        label: 'Presupuesto (700 €)',
        rect: { x: 196, y: 112, w: 82, h: 58 },
        findingId: 14,
        inspectTitle: 'Situación 14 · Hoja de presupuesto y riesgo en euros',
        inspectDetail:
          'Calcula el impacto real de parada (60 sesiones × 40 €), ransomware vs. cortes de luz, eficacia de copias diarias, SAI, ciberseguro y cómo invertir los 700 € disponibles.',
        openModal: 'presupuesto',
        isResolved: (s) => s.budgetQuiz.allSolved,
      },
    ],
  },
];

export function getRoomById(id: RoomId): RoomDef {
  return ROOMS.find((r) => r.id === id) ?? ROOMS[0];
}
