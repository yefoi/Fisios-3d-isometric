import { buildBanditSeedData } from './banditLevels';
import {
  AuthLogQuizState,
  BudgetQuizState,
  Finding,
  FsNode,
  Group,
  LogEntry,
  MartaRequirement,
  Service,
  StaffMember,
  TelemetryFlags,
  User,
  VirtualState,
} from '../types/game';

export const FISIOS_STAFF: StaffMember[] = [
  {
    username: 'marta',
    fullName: 'Marta Domínguez Ruiz',
    role: 'Directora, fisioterapeuta y propietaria',
    group: 'direccion',
    notes: 'Usa portátil de dirección; copia historias los viernes en USB FAT32.',
  },
  {
    username: 'lucia',
    fullName: 'Lucía Fernández Blanco',
    role: 'Recepción (turno mañana)',
    group: 'recepcion',
    notes: 'Gestiona agenda, citas y facturas desde el mostrador.',
  },
  {
    username: 'pablo',
    fullName: 'Pablo Morales Cano',
    role: 'Recepción (turno tarde)',
    group: 'recepcion',
    notes: 'Causa baja temporal; requiere bloqueo y revocación de cuenta.',
  },
  {
    username: 'elena',
    fullName: 'Elena Castro Vázquez',
    role: 'Administrativa',
    group: 'administracion',
    notes: 'Necesita acceso remoto seguro desde casa todos los viernes.',
  },
  {
    username: 'jorge',
    fullName: 'Jorge Martín Ortega',
    role: 'Fisioterapeuta',
    group: 'fisioterapia',
    notes: 'Consulta 1.',
  },
  {
    username: 'sara',
    fullName: 'Sara Navarro Gil',
    role: 'Fisioterapeuta',
    group: 'fisioterapia',
    notes: 'Alta pendiente desde personal.csv con contraseña caducada.',
  },
  {
    username: 'andres',
    fullName: 'Andrés Molina Vega',
    role: 'Fisioterapeuta',
    group: 'fisioterapia',
    notes: 'Consulta 2.',
  },
  {
    username: 'nuria',
    fullName: 'Nuria Serrano Cruz',
    role: 'Fisioterapeuta',
    group: 'fisioterapia',
    notes: 'Sala de rehabilitación.',
  },
  {
    username: 'ivan',
    fullName: 'Iván Delgado Pérez',
    role: 'Fisioterapeuta',
    group: 'fisioterapia',
    notes: 'Consulta 1 (tarde).',
  },
  {
    username: 'raquel',
    fullName: 'Raquel Campos Soto',
    role: 'Fisioterapeuta',
    group: 'fisioterapia',
    notes: 'Consulta 2 (tarde).',
  },
  {
    username: 'tomas',
    fullName: 'Tomás Herrera León',
    role: 'Fisioterapeuta',
    group: 'fisioterapia',
    notes: 'Apoyo traumatología.',
  },
];

export const MARTA_REQUIREMENTS: MartaRequirement[] = [
  {
    id: 'req-agenda',
    title: 'Agenda parada <= media mañana (2,5 h)',
    detail: 'Si se cae la agenda más de 2,5 horas, se pierden turnos y la clínica entra en pérdidas operativas.',
  },
  {
    id: 'req-historias',
    title: 'Pérdida de historias clínicas <= 1 día',
    detail: 'RPO máximo de 24 horas: no se puede perder más de una jornada de evoluciones clínicas.',
  },
  {
    id: 'req-elena',
    title: 'Elena debe entrar desde casa los viernes',
    detail: 'Teletrabajo administrativo autorizado; requiere acceso remoto cifrado y controlado.',
  },
  {
    id: 'req-ley',
    title: 'Cumplir la ley (datos de salud · RGPD)',
    detail: 'Las historias clínicas son datos de categoría especial: exigen confidencialidad, integridad y copias seguras.',
  },
];

export const ECONOMICS_PARAMS = {
  sessionsPerDay: 60,
  pricePerSession: 40,
  hoursOpenPerDay: 12,
  openRange: '09:00–21:00',
  halfMorningHours: 2.5,
  techHourlyRate: 50,
  annualBudget: 700,
  // Stoppage costs
  costPerDay: 2400,
  costPerHour: 200,
  costHalfMorning: 500,
  // Risk A: Ransomware without daily backup (1 every 5 years)
  riskADays: 5,
  riskATechHours: 40,
  riskAFreqYears: 5,
  riskAIncident: 14000,
  riskAAnnual: 2800,
  // Risk B: Power outages without SAI (3 times/year)
  riskBHours: 2,
  riskBTechHours: 2,
  riskBFreqPerYear: 3,
  riskBIncident: 500,
  riskBAnnual: 1500,
  // Safeguard 1: Encrypted daily backup
  backupAnnualCost: 600,
  backupBudgetRemaining: 100, // 700 - 600
  backupResidualDays: 1,
  backupResidualTechHours: 8,
  backupResidualIncident: 2800,
  backupResidualAnnual: 560, // 2800 / 5
  backupGrossSavings: 2240, // 2800 - 560
  backupNetSavings: 1640, // 2240 - 600
  // Safeguard 2: SAI (UPS)
  saiTotalCost: 200,
  saiYears: 5,
  saiAnnualCost: 40, // 200 / 5
  saiNetSavings: 1460, // 1500 - 40
  // Cyber insurance (80% coverage, 20% residual + 400 EUR premium)
  insurancePremium: 400,
  insuranceCoverage: 0.8,
  insuranceResidualShare: 0.2,
  insuranceWithoutBackup: 960, // 2800 * 0.2 + 400
  insuranceWithBackup: 512, // 560 * 0.2 + 400
  // Waiting room RJ45 port vs NAC
  rj45Incident: 2800,
  rj45FreqYears: 10,
  rj45AnnualLoss: 280, // 2800 / 10
  rj45NacHardware: 1900,
  rj45NacYears: 5,
  rj45NacMonthly: 60,
  rj45NacAnnualCost: 1100, // 1900/5 + 60*12
  // Additional qualitative/operational annual savings estimates for physical controls
  nominalAccountsSavings: 320,
  windowClosedSavings: 180,
  wifiSegmentedSavings: 240,
} as const;

export const PERSONAL_CSV_CONTENT = [
  'jorge;Jorge Martín Ortega;fisioterapia',
  'sara;Sara Navarro Gil;fisioterapia',
  'andres;Andrés Molina Vega;fisioterapia',
  'nuria;Nuria Serrano Cruz;fisioterapia',
  'ivan;Iván Delgado Pérez;fisioterapia',
  'raquel;Raquel Campos Soto;fisioterapia',
  'tomas;Tomás Herrera León;fisioterapia',
].join('\n') + '\n';

export const ETC_SERVICES_CONTENT = `# Network services, Internet style (subconjunto Fisios)
ftp-data        20/tcp
ftp             21/tcp
ssh             22/tcp                          # SSH Remote Login Protocol
telnet          23/tcp
smtp            25/tcp          mail
domain          53/tcp                          # Domain Name Server
domain          53/udp
http            80/tcp          www             # WorldWideWeb HTTP
pop3            110/tcp         pop-3
ntp             123/udp                         # Network Time Protocol
imap2           143/tcp         imap
https           443/tcp                         # http protocol over TLS/SSL
microsoft-ds    445/tcp                         # Microsoft Naked CIFS
imaps           993/tcp
mysql           3306/tcp
ms-wbt-server   3389/tcp                        # Remote Desktop Protocol
icms            4486/tcp                        # IANA assigned (local fisios-agenda)
postgresql      5432/tcp        postgres
http-alt        8080/tcp        webcache
`;

export const AUTH_LOG_CONTENT = [
  'Nov 28 08:14:02 srv-fisios systemd-logind[512]: New seat seat0.',
  'Nov 28 09:02:19 srv-fisios sshd[1802]: Accepted publickey for admin-soporte from 192.168.10.15 port 51204 ssh2',
  'Nov 28 11:34:41 srv-fisios sshd[1944]: Failed password for lucia from 192.168.10.41 port 49812 ssh2',
  'Nov 28 11:34:55 srv-fisios sshd[1944]: Failed password for lucia from 192.168.10.41 port 49812 ssh2',
  'Nov 28 11:35:08 srv-fisios sshd[1944]: Accepted password for lucia from 192.168.10.41 port 49812 ssh2',
  'Nov 28 11:35:08 srv-fisios sshd[1944]: pam_unix(sshd:session): session opened for user lucia(uid=1001) by (uid=0)',
  'Nov 28 18:10:02 srv-fisios sshd[1944]: pam_unix(sshd:session): session closed for user lucia',
  'Nov 29 02:41:10 srv-fisios sshd[2310]: Invalid user admin from 203.0.113.80 port 44120',
  'Nov 29 02:41:10 srv-fisios sshd[2310]: Failed password for invalid user admin from 203.0.113.80 port 44120 ssh2',
  'Nov 29 02:41:13 srv-fisios sshd[2310]: Connection closed by invalid user admin 203.0.113.80 port 44120 [preauth]',
  'Nov 29 03:12:01 srv-fisios sshd[2401]: Failed password for root from 198.51.100.23 port 53001 ssh2',
  'Nov 29 03:12:04 srv-fisios sshd[2402]: Failed password for root from 198.51.100.23 port 53002 ssh2',
  'Nov 29 03:12:07 srv-fisios sshd[2403]: Failed password for root from 198.51.100.23 port 53003 ssh2',
  'Nov 29 03:12:10 srv-fisios sshd[2404]: Failed password for root from 198.51.100.23 port 53004 ssh2',
  'Nov 29 03:12:13 srv-fisios sshd[2405]: Failed password for root from 198.51.100.23 port 53005 ssh2',
  'Nov 29 03:12:16 srv-fisios sshd[2406]: Failed password for root from 198.51.100.23 port 53006 ssh2',
  'Nov 29 14:22:18 srv-fisios cron[2550]: pam_unix(cron:session): session opened for user root(uid=0)',
  'Nov 30 03:18:01 srv-fisios sshd[2601]: Failed password for root from 198.51.100.23 port 54111 ssh2',
  'Nov 30 03:18:04 srv-fisios sshd[2602]: Failed password for root from 198.51.100.23 port 54112 ssh2',
  'Nov 30 03:18:07 srv-fisios sshd[2603]: Failed password for root from 198.51.100.23 port 54113 ssh2',
  'Nov 30 03:18:10 srv-fisios sshd[2604]: Failed password for root from 198.51.100.23 port 54114 ssh2',
  'Nov 30 03:18:13 srv-fisios sshd[2605]: Failed password for root from 198.51.100.23 port 54115 ssh2',
  'Nov 30 03:18:16 srv-fisios sshd[2606]: Failed password for root from 198.51.100.23 port 54116 ssh2',
  'Nov 30 09:05:11 srv-fisios sshd[2712]: Accepted password for elena from 192.168.10.52 port 51002 ssh2',
].join('\n') + '\n';

function dir(
  name: string,
  owner: string,
  group: string,
  mode: number,
  children: Record<string, FsNode> = {},
  mtime = 'Nov 30 08:30'
): FsNode {
  return { name, type: 'dir', owner, group, mode, children, mtime };
}

function file(
  name: string,
  owner: string,
  group: string,
  mode: number,
  content: string,
  mtime = 'Nov 30 08:30'
): FsNode {
  return { name, type: 'file', owner, group, mode, content, mtime };
}

export function buildPasswdContent(users: Record<string, User>): string {
  return (
    Object.values(users)
      .sort((a, b) => a.uid - b.uid)
      .map(
        (u) =>
          `${u.username}:x:${u.uid}:${u.gid}:${u.fullName},,,:${u.home}:${u.shell}`
      )
      .join('\n') + '\n'
  );
}

export function buildGroupContent(groups: Record<string, Group>): string {
  return (
    Object.values(groups)
      .sort((a, b) => a.gid - b.gid)
      .map((g) => `${g.name}:x:${g.gid}:${g.members.join(',')}`)
      .join('\n') + '\n'
  );
}

export function buildShadowContent(users: Record<string, User>): string {
  return (
    Object.values(users)
      .sort((a, b) => a.uid - b.uid)
      .map((u) => {
        const prefix = u.locked ? '!' : '';
        const hash = u.password
          ? `${prefix}$y$j9T$FisiosLabSalt$${u.username.slice(0, 6)}Hash9x`
          : '*';
        const lastChg = u.passwordExpired ? '0' : '20055';
        return `${u.username}:${hash}:${lastChg}:0:99999:7:::`;
      })
      .join('\n') + '\n'
  );
}

export function createInitialFindings(): Finding[] {
  return [
    {
      id: 1,
      room: 'almacen',
      hotspotId: 'termo',
      title: 'Termo de agua caliente junto al rack srv-fisios',
      shortLabel: 'Termo junto al rack',
      severity: 'critica',
      status: 'pendiente',
      summary:
        'Un termo eléctrico con condensación y goteo está instalado a menos de 40 cm del armario de servidores Linux y Windows.',
      recommendation:
        'Reubicar el rack o aislar las conducciones de agua e instalar sensor de humedad y bandeja estanca.',
      actionTarget: 'dossier',
    },
    {
      id: 2,
      room: 'almacen',
      hotspotId: 'ventana',
      title: 'Ventana del cuarto de servidores abierta',
      shortLabel: 'Ventana abierta',
      severity: 'alta',
      status: 'pendiente',
      summary:
        'La ventana del almacén da a un patio accesible sin reja ni cierre de seguridad; entra polvo y permite acceso físico directo.',
      recommendation:
        'Cerrar y bloquear la ventana, instalar rejilla de seguridad y controlar acceso físico con cerradura.',
      actionTarget: 'dossier',
    },
    {
      id: 3,
      room: 'almacen',
      hotspotId: 'enchufe_sin_sai',
      title: 'Servidores conectados directos al enchufe sin SAI',
      shortLabel: 'Sin SAI eléctrico',
      severity: 'alta',
      status: 'pendiente',
      summary:
        'srv-fisios y dc-fisios dependen de una regleta directa a la caja de luz. Un corte eléctrico detiene la agenda y corrompe bases de datos.',
      recommendation:
        'Instalar un SAI (200 € / 5 años = 40 €/año) como salvaguarda preventiva y calcular el impacto en Presupuesto.',
      actionTarget: 'presupuesto',
    },
    {
      id: 4,
      room: 'espera',
      hotspotId: 'toma_rj45',
      title: 'Toma de red RJ45 activa en la sala de espera',
      shortLabel: 'Toma RJ45 expuesta',
      severity: 'critica',
      status: 'pendiente',
      summary:
        'Un rosetón Ethernet conectado al switch interno queda al alcance de cualquier paciente en la sala de espera.',
      recommendation:
        'Deshabilitar/desconectar el puerto del switch sin coste (0 €) en lugar de comprar equipamiento NAC sobredimensionado.',
      actionTarget: 'toggle_rj45',
    },
    {
      id: 5,
      room: 'espera',
      hotspotId: 'router_wifi',
      title: 'Router del operador con Wi-Fi única compartida',
      shortLabel: 'Wi-Fi compartida',
      severity: 'alta',
      status: 'pendiente',
      summary:
        'Pacientes y puestos internos comparten el mismo SSID y subred 192.168.10.0/24 emitida por el router del operador.',
      recommendation:
        'Crear una VLAN/red de invitados aislada (Client Isolation) para pacientes, separada de los servidores de la clínica.',
      actionTarget: 'dossier',
    },
    {
      id: 6,
      room: 'recepcion',
      hotspotId: 'monitor_posit',
      title: 'Pósit con contraseña "recepcion" pegado al monitor',
      shortLabel: 'Pósit en monitor',
      severity: 'alta',
      status: 'pendiente',
      summary:
        'El monitor del mostrador muestra un pósit amarillo con la contraseña compartida "recepcion" visible desde la cola de pacientes.',
      recommendation:
        'Retirar el pósit, eliminar cuentas genéricas y crear usuarios nominativos (lucia, pablo) con contraseñas individuales.',
      actionTarget: 'terminal',
    },
    {
      id: 7,
      room: 'recepcion',
      hotspotId: 'impresora_ftp',
      title: 'Impresora multifunción escaneando por FTP sin cifrar',
      shortLabel: 'Escaneo por FTP',
      severity: 'alta',
      status: 'pendiente',
      summary:
        'La multifunción envía volantes médicos e informes escaneados en texto claro por FTP (puerto 21) hacia el almacén.',
      recommendation:
        'Sustituir FTP por SFTP/SMB cifrado con cuenta dedicada de solo escritura en una carpeta restringida.',
      actionTarget: 'dossier',
    },
    {
      id: 8,
      room: 'recepcion',
      hotspotId: 'carpeta_documentos',
      title: 'Carpeta física de consentimientos sobre el mostrador',
      shortLabel: 'Papeles a la vista',
      severity: 'media',
      status: 'pendiente',
      summary:
        'Consentimientos firmados e informes con diagnósticos reposan abiertos sobre el mostrador de recepción (política de mesa limpia incumplida).',
      recommendation:
        'Guardar documentación clínica en archivador bajo llave y aplicar política de mesa limpia (RGPD datos de salud).',
      actionTarget: 'dossier',
    },
    {
      id: 9,
      room: 'consultas',
      hotspotId: 'pc_carpeta_todo',
      title: 'Carpeta compartida "Todo" abierta a toda la clínica',
      shortLabel: 'Carpeta "Todo"',
      severity: 'critica',
      status: 'pendiente',
      summary:
        'Todos los empleados leen y escriben en la carpeta de red "Todo" sin separación por rol; un ransomware en un PC cifraría toda la clínica.',
      recommendation:
        'Aplicar principio de mínimo privilegio mediante grupos POSIX/AD (recepcion, fisioterapia, administracion) y permisos 750/770.',
      actionTarget: 'terminal',
    },
    {
      id: 10,
      room: 'consultas',
      hotspotId: 'portatil_usb',
      title: 'Pendrive USB FAT32 sin cifrar en el portátil de Marta',
      shortLabel: 'USB FAT32 sin cifrar',
      severity: 'critica',
      status: 'pendiente',
      summary:
        'La directora copia los viernes las historias clínicas a un pendrive FAT32 sin cifrar que se lleva en el bolso.',
      recommendation:
        'Implantar copia de seguridad diaria automatizada, cifrada y probada (regla 3-2-1) para cumplir RPO <= 1 día y RGPD.',
      actionTarget: 'presupuesto',
    },
    {
      id: 11,
      room: 'almacen',
      hotspotId: 'rack_srv_fisios',
      title: 'Credenciales por defecto en V1 (kali:kali) y cuentas sin ciclo de vida',
      shortLabel: 'Credenciales y bajas',
      severity: 'alta',
      status: 'pendiente',
      summary:
        'El equipo técnico mantiene contraseña de fábrica "kali" y no hay procedimiento de bloqueo/baja para empleados salientes como Pablo.',
      recommendation:
        'Cambiar contraseña con passwd, guardar instantánea nivelacion-A05 y gestionar altas/bajas (adduser, usermod -L, deluser).',
      actionTarget: 'terminal',
    },
    {
      id: 12,
      room: 'almacen',
      hotspotId: 'rack_dc_fisios',
      title: 'Permisos laxos (777) en directorios sensibles de clínica',
      shortLabel: 'Permisos 777 / POSIX',
      severity: 'alta',
      status: 'pendiente',
      summary:
        'Carpetas de facturas y pacientes sin aislamiento de grupo ni restricción de escritura para terceros.',
      recommendation:
        'Aplicar permisos 750 a carpetas, 640 a historias de pacientes y crear /srv/recepcion (root:recepcion 770).',
      actionTarget: 'terminal',
    },
    {
      id: 13,
      room: 'almacen',
      hotspotId: 'caja_luz',
      title: 'Falta de monitoreo de auth.log y exposición de servicios locales',
      shortLabel: 'Logs SSH y puertos',
      severity: 'alta',
      status: 'pendiente',
      summary:
        'auth.log registra fuerza bruta externa contra root sin alerta, y el servicio de agenda escucha en el puerto 4486 sin inventario.',
      recommendation:
        'Auditar journalctl y auth.log, inventariar puertos con ss/nmap y mantener SSH detenido mientras no se use.',
      actionTarget: 'terminal',
    },
    {
      id: 14,
      room: 'despacho',
      hotspotId: 'hoja_presupuesto',
      title: 'Priorización económica del riesgo (presupuesto anual de 700 €)',
      shortLabel: 'Plan de 700 €',
      severity: 'media',
      status: 'pendiente',
      summary:
        'Marta necesita justificar en euros qué salvaguardas contratar con 700 € este año para cumplir sus 4 requisitos.',
      recommendation:
        'Resolver el análisis cuantitativo en el Despacho de Marta (ALE de ransomware vs. cortes de luz y coste de la toma RJ45).',
      actionTarget: 'presupuesto',
    },
  ];
}

export function createInitialState(examMode = false): VirtualState {
  const bandit = buildBanditSeedData();

  const users: Record<string, User> = {
    root: {
      username: 'root',
      uid: 0,
      gid: 0,
      fullName: 'root',
      home: '/root',
      shell: '/bin/bash',
      password: 'toor',
      locked: false,
      passwordExpired: false,
      lastPasswordChange: '2026-10-01',
    },
    kali: {
      username: 'kali',
      uid: 1000,
      gid: 1000,
      fullName: 'Técnico Auditoría Fisios',
      home: '/home/kali',
      shell: '/usr/bin/zsh',
      password: 'kali',
      locked: false,
      passwordExpired: false,
      lastPasswordChange: '2026-10-15',
    },
    ...bandit.users,
  };

  const groups: Record<string, Group> = {
    root: { name: 'root', gid: 0, members: ['root'] },
    adm: { name: 'adm', gid: 4, members: ['kali'] },
    shadow: { name: 'shadow', gid: 42, members: [] },
    sudo: { name: 'sudo', gid: 27, members: ['kali'] },
    kali: { name: 'kali', gid: 1000, members: ['kali'] },
    ...bandit.groups,
  };

  const services: Record<string, Service> = {
    'fisios-agenda': {
      name: 'fisios-agenda',
      description: 'Servicio web local de agenda clínica Fisios',
      enabled: true,
      active: true,
      pid: 1142,
      execStart: '/usr/bin/python3 -m http.server 4486 --bind 127.0.0.1',
      processName: 'python3',
      listenAddress: '127.0.0.1',
      listenPort: 4486,
      protocol: 'tcp',
      versionBanner: 'SimpleHTTPServer 0.6 (Python 3.11.9)',
      unitPath: '/etc/systemd/system/fisios-agenda.service',
      activeSince: 'Mon 2026-11-30 08:00:12 CET',
      memory: '18.4M',
    },
    'fisios-arranque': {
      name: 'fisios-arranque',
      description: 'Registro de arranque del equipo de auditoría Fisios',
      enabled: true,
      active: false,
      pid: null,
      execStart: '/usr/local/bin/fisios-boot-msg.sh',
      processName: 'fisios-boot-msg',
      unitPath: '/etc/systemd/system/fisios-arranque.service',
      activeSince: 'Mon 2026-11-30 08:00:05 CET',
      memory: '1.2M',
    },
    ssh: {
      name: 'ssh',
      description: 'OpenBSD Secure Shell server',
      enabled: false,
      active: false,
      pid: null,
      execStart: '/usr/sbin/sshd -D',
      processName: 'sshd',
      listenAddress: '0.0.0.0',
      listenPort: 22,
      protocol: 'tcp',
      versionBanner: 'OpenSSH 9.6p1 Debian 3 (protocol 2.0)',
      unitPath: '/lib/systemd/system/ssh.service',
      memory: '6.8M',
    },
    'fisios-reto-puerto': bandit.service,
  };

  const journal: LogEntry[] = [
    {
      id: 'j-1',
      timestamp: 'Nov 30 08:00:01',
      host: 'kali',
      unit: 'kernel',
      pid: 0,
      message: 'Linux version 6.8.11-amd64 (devel@kali.org) #1 SMP PREEMPT_DYNAMIC',
      bootId: 1,
      today: true,
    },
    {
      id: 'j-2',
      timestamp: 'Nov 30 08:00:05',
      host: 'kali',
      unit: 'fisios-arranque',
      pid: 612,
      message: 'Fisios: equipo arrancado',
      bootId: 1,
      today: true,
    },
    {
      id: 'j-3',
      timestamp: 'Nov 30 08:00:12',
      host: 'kali',
      unit: 'systemd',
      pid: 1,
      message: 'Started fisios-agenda.service - Servicio web local de agenda clínica Fisios.',
      bootId: 1,
      today: true,
    },
    {
      id: 'j-4',
      timestamp: 'Nov 30 08:00:13',
      host: 'kali',
      unit: 'fisios-agenda',
      pid: 1142,
      message: 'Serving HTTP on 127.0.0.1 port 4486 (http://127.0.0.1:4486/) ...',
      bootId: 1,
      today: true,
    },
    {
      id: 'j-5',
      timestamp: 'Nov 30 08:01:20',
      host: 'kali',
      unit: 'NetworkManager',
      pid: 740,
      message: 'device (eth0): state change: ip-config -> activated (192.168.10.100/24)',
      bootId: 1,
      today: true,
    },
    ...bandit.journalEntries,
  ];

  const fs: FsNode = dir('', 'root', 'root', 0o755, {
    etc: dir('etc', 'root', 'root', 0o755, {
      hostname: file('hostname', 'root', 'root', 0o644, 'kali\n'),
      passwd: file('passwd', 'root', 'root', 0o644, buildPasswdContent(users)),
      group: file('group', 'root', 'root', 0o644, buildGroupContent(groups)),
      shadow: file('shadow', 'root', 'shadow', 0o640, buildShadowContent(users)),
      services: file('services', 'root', 'root', 0o644, ETC_SERVICES_CONTENT),
      'resolv.conf': file(
        'resolv.conf',
        'root',
        'root',
        0o644,
        'nameserver 8.8.8.8\nnameserver 1.1.1.1\n'
      ),
    }),
    home: dir('home', 'root', 'root', 0o755, {
      kali: dir('kali', 'kali', 'kali', 0o755, {
        'LEEME.txt': file(
          'LEEME.txt',
          'kali',
          'kali',
          0o644,
          'Puesto V1 · Auditoría N0 Clínica Fisios\nConsejo: cambia tu contraseña inicial con passwd antes de empezar.\nPost-Game: escribe "nivel" o "su - nivel0" (clave: nivel0) para el Reto Local.\n'
        ),
      }),
      ...bandit.homeDirs,
    }),
    root: dir('root', 'root', 'root', 0o700, {}),
    srv: dir('srv', 'root', 'root', 0o755, {}),
    tmp: dir('tmp', 'root', 'root', 0o777, {}),
    usr: dir('usr', 'root', 'root', 0o755, {
      local: dir('local', 'root', 'root', 0o755, {
        share: dir('share', 'root', 'root', 0o755, {
          'fisios-retos': dir('fisios-retos', 'root', 'root', 0o755, {
            a06: dir('a06', 'root', 'root', 0o755, {
              'personal.csv': file(
                'personal.csv',
                'root',
                'root',
                0o644,
                PERSONAL_CSV_CONTENT
              ),
            }),
            a07: dir('a07', 'root', 'root', 0o755, {
              'auth.log': file(
                'auth.log',
                'root',
                'adm',
                0o644,
                AUTH_LOG_CONTENT
              ),
            }),
          }),
        }),
      }),
    }),
    var: dir('var', 'root', 'root', 0o755, {
      log: dir('log', 'root', 'adm', 0o755, {
        'auth.log': file('auth.log', 'root', 'adm', 0o640, AUTH_LOG_CONTENT),
      }),
      'fisios-reto': bandit.varRetoDir,
    }),
  });

  const authLogQuiz: AuthLogQuizState = {
    rootAttempts: '',
    attackerIp: '',
    internalUser: '',
    internalIp: '',
    solved: false,
  };

  const budgetQuiz: BudgetQuizState = {
    costDay: '',
    costHour: '',
    costHalfMorning: '',
    riskAIncident: '',
    riskAAnnual: '',
    riskBIncident: '',
    riskBAnnual: '',
    backupIncident: '',
    backupAnnual: '',
    backupSavings: '',
    backupType: '',
    saiAnnualCost: '',
    saiType: '',
    insuranceWithoutBackup: '',
    insuranceWithBackup: '',
    selectedBudgetPlan: '',
    budgetJustification: '',
    rj45AnnualLoss: '',
    rj45OptionACost: '',
    rj45Decision: '',
    section1Solved: false,
    section2Solved: false,
    section3Solved: false,
    section4Solved: false,
    allSolved: false,
  };

  const flags: TelemetryFlags = {
    suKaliRejectedOldPass: false,
    facturasWas777: false,
    kaliBlockedOnSrvRecepcion: false,
    pabloWasLocked: false,
    pabloWasDeleted: false,
    fisiosAgendaStopped: false,
    fisiosAgendaRestarted: false,
    suLuciaFailed: false,
    suLuciaSucceeded: false,
    journalCheckedWithCount: false,
    networkCheckedIp: false,
    networkCheckedPing: false,
    ssChecked4486: false,
    systemctlCheckedPid4486: false,
    sshStarted: false,
    nmapDefaultRun: false,
    nmapAllPortsRun: false,
    nmapServiceVersionRun: false,
    sshStoppedAfterScan: false,
    shutdownRun: false,
    snapshotNivelacionSaved: false,
    rj45Disabled: false,
    windowClosed: false,
    postitRemoved: false,
    wifiSegmented: false,
    saiInstalled: false,
  };

  return {
    hostname: 'kali',
    currentUser: 'kali',
    userStack: [],
    cwd: '/home/kali',
    sudoAuthenticated: false,
    fs,
    users,
    groups,
    services,
    journal,
    findings: createInitialFindings(),
    inspectedHotspots: [],
    visitedRooms: ['almacen'],
    authLogQuiz,
    budgetQuiz,
    flags,
    nextUid: 1001,
    nextGid: 1001,
    nextPid: 1480,
    sudoLostAlertDismissed: false,
    dialogueProgress: {},
    examMode,
    hintsUsed: 0,
    snapshotsUsed: 0,
    banditSolvedLevels: [],
    activeIncident: null,
    incidentHistory: [],
    blackoutActive: false,
    rj45IntruderActive: false,
    studentName: '',
    examInterventions: {},
    learnedCommands: [],
    ufwActive: false,
    ufwRules: [],
    backupEncrypted: false,
  };
}
