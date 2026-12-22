export type RoomId =
  | 'almacen'
  | 'recepcion'
  | 'espera'
  | 'consultas'
  | 'despacho';

export type NodeType = 'file' | 'dir';

export interface FsNode {
  name: string;
  type: NodeType;
  owner: string;
  group: string;
  /** Numeric POSIX mode, e.g. 0o755, 0o640 */
  mode: number;
  content?: string;
  children?: Record<string, FsNode>;
  mtime: string;
  size?: number;
}

export interface User {
  username: string;
  uid: number;
  gid: number;
  fullName: string;
  home: string;
  shell: string;
  password: string;
  locked: boolean;
  passwordExpired: boolean;
  lastPasswordChange: string;
}

export interface Group {
  name: string;
  gid: number;
  members: string[];
}

export interface Service {
  name: string;
  description: string;
  enabled: boolean;
  active: boolean;
  pid: number | null;
  execStart: string;
  processName: string;
  listenAddress?: string;
  listenPort?: number;
  protocol?: 'tcp' | 'udp';
  versionBanner?: string;
  unitPath: string;
  activeSince?: string;
  memory?: string;
}

export interface LogEntry {
  id: string;
  timestamp: string;
  host: string;
  unit: string;
  pid: number;
  message: string;
  bootId: number;
  today: boolean;
}

export type FindingStatus = 'pendiente' | 'auditado' | 'corregido';

export interface Finding {
  id: number;
  room: RoomId;
  hotspotId?: string;
  title: string;
  shortLabel: string;
  severity: 'alta' | 'media' | 'critica';
  status: FindingStatus;
  summary: string;
  recommendation: string;
  actionTarget?: 'terminal' | 'presupuesto' | 'dossier' | 'toggle_rj45';
}

export interface AuthLogQuizState {
  rootAttempts: string;
  attackerIp: string;
  internalUser: string;
  internalIp: string;
  solved: boolean;
}

export interface BudgetQuizState {
  // Q1: Stoppage costs
  costDay: string; // 2400
  costHour: string; // 200
  costHalfMorning: string; // 500
  // Risk A: Ransomware
  riskAIncident: string; // 14000
  riskAAnnual: string; // 2800
  // Risk B: Power outage
  riskBIncident: string; // 500
  riskBAnnual: string; // 1500
  // Safeguard: Daily backup
  backupIncident: string; // 2800
  backupAnnual: string; // 560
  backupSavings: string; // 2240
  backupType: '' | 'preventiva' | 'detectiva' | 'correctiva'; // correctiva
  // Safeguard: UPS (SAI)
  saiAnnualCost: string; // 40
  saiType: '' | 'preventiva' | 'detectiva' | 'correctiva'; // preventiva
  // Cyber insurance
  insuranceWithoutBackup: string; // 960
  insuranceWithBackup: string; // 512
  // 700 EUR allocation decision
  selectedBudgetPlan: '' | 'backup_only' | 'sai_and_insurance' | 'insurance_only';
  budgetJustification: '' | 'data_health_and_ale' | 'cheaper_hardware' | 'insurance_covers_all';
  // Waiting room RJ45 analysis
  rj45AnnualLoss: string; // 280
  rj45OptionACost: string; // 1100
  rj45Decision: '' | 'buy_nac' | 'disable_port_free';
  // Completion flags per section
  section1Solved: boolean;
  section2Solved: boolean;
  section3Solved: boolean;
  section4Solved: boolean;
  allSolved: boolean;
}

export interface TelemetryFlags {
  suKaliRejectedOldPass: boolean;
  facturasWas777: boolean;
  kaliBlockedOnSrvRecepcion: boolean;
  pabloWasLocked: boolean;
  pabloWasDeleted: boolean;
  fisiosAgendaStopped: boolean;
  fisiosAgendaRestarted: boolean;
  suLuciaFailed: boolean;
  suLuciaSucceeded: boolean;
  journalCheckedWithCount: boolean;
  networkCheckedIp: boolean;
  networkCheckedPing: boolean;
  ssChecked4486: boolean;
  systemctlCheckedPid4486: boolean;
  sshStarted: boolean;
  nmapDefaultRun: boolean;
  nmapAllPortsRun: boolean;
  nmapServiceVersionRun: boolean;
  sshStoppedAfterScan: boolean;
  shutdownRun: boolean;
  snapshotNivelacionSaved: boolean;
  rj45Disabled: boolean;
  windowClosed: boolean;
  postitRemoved: boolean;
  wifiSegmented: boolean;
}

export type DialogueCharacterId = 'marta' | 'lucia' | 'elena';

export interface DialogueProgress {
  answers: Record<string, string>;
  completed: boolean;
  correctCount: number;
  totalQuestions: number;
}

export interface TerminalSessionContext {
  currentUser: string;
  cwd: string;
  userStack: Array<{ user: string; cwd: string; sudoAuthenticated?: boolean }>;
  sudoAuthenticated: boolean;
}

export interface VirtualState {
  hostname: string;
  currentUser: string;
  userStack: Array<{ user: string; cwd: string; sudoAuthenticated?: boolean }>;
  cwd: string;
  sudoAuthenticated: boolean;
  fs: FsNode;
  users: Record<string, User>;
  groups: Record<string, Group>;
  services: Record<string, Service>;
  journal: LogEntry[];
  findings: Finding[];
  inspectedHotspots: string[];
  visitedRooms: RoomId[];
  authLogQuiz: AuthLogQuizState;
  budgetQuiz: BudgetQuizState;
  flags: TelemetryFlags;
  nextUid: number;
  nextGid: number;
  nextPid: number;
  sudoLostAlertDismissed: boolean;
  // Expansion fields (all safely hydrated for backward compatibility)
  dialogueProgress: Record<string, DialogueProgress>;
  examMode: boolean;
  hintsUsed: number;
  snapshotsUsed: number;
  banditSolvedLevels: number[];
}

export interface Mission {
  id: string;
  act: 1 | 2 | 3;
  order: number;
  title: string;
  description: string;
  hint: string;
  optional?: boolean;
  recommendedRoom: RoomId;
  check: (state: VirtualState) => boolean;
}

export interface SnapshotRecord {
  id: string;
  name: string;
  createdAt: string;
  description: string;
  state: VirtualState;
}

export interface StaffMember {
  username: string;
  fullName: string;
  role: string;
  group: string;
  notes: string;
}

export interface MartaRequirement {
  id: string;
  title: string;
  detail: string;
}
