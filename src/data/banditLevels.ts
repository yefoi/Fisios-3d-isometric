import { computeSimpleSha256 } from '../engine/virtualState';
import { FsNode, Group, LogEntry, Service, User } from '../types/game';

export const BANDIT_PASSWORDS: Record<number, string> = {
  0: 'nivel0',
  1: 'F1s10s-N1-h0m3',
  2: 'F1s10s-N2-h1dd3n',
  3: 'F1s10s-N3-sp4c3s',
  4: 'F1s10s-N4-gr3p99',
  5: 'F1s10s-N5-grp440',
  6: 'F1s10s-N6-p30012',
  7: 'F1s10s-N7-jrn10g',
};

export const BANDIT_FINAL_FLAG = 'FISIOS{AUDITORIA_N0_RETO_LOCAL_COMPLETADO}';

export interface BanditLevelInfo {
  level: number;
  username: string;
  title: string;
  objective: string;
  commandsHint: string;
}

export const BANDIT_LEVELS: BanditLevelInfo[] = [
  {
    level: 0,
    username: 'nivel0',
    title: 'Nivel 0 · Lectura básica en el directorio personal',
    objective:
      'Encuentra el fichero de texto normal dentro de tu directorio personal (~) y lee la contraseña de nivel1.',
    commandsHint: 'ls, cat, su - nivel1',
  },
  {
    level: 1,
    username: 'nivel1',
    title: 'Nivel 1 · Ficheros ocultos',
    objective:
      'La contraseña para nivel2 está guardada en un fichero oculto (empieza por ".") dentro de tu home.',
    commandsHint: 'ls -la, cat .<archivo>, su - nivel2',
  },
  {
    level: 2,
    username: 'nivel2',
    title: 'Nivel 2 · Rutas con espacios y subcarpetas',
    objective:
      'Localiza la subcarpeta de tu home y lee un fichero cuyo nombre contiene espacios usando comillas.',
    commandsHint: 'ls -la, cat "carpeta secreta/clave con espacios.txt", su - nivel3',
  },
  {
    level: 3,
    username: 'nivel3',
    title: 'Nivel 3 · Filtrado de logs largos con grep',
    objective:
      'Inspecciona el archivo registro-clinica.log en tu home y extrae la línea exacta que contiene CLAVE_NIVEL4.',
    commandsHint: 'grep "CLAVE_NIVEL4" ~/registro-clinica.log, su - nivel4',
  },
  {
    level: 4,
    username: 'nivel4',
    title: 'Nivel 4 · Permisos de grupo en /var/fisios-reto/nivel4',
    objective:
      'Explora /var/fisios-reto/nivel4 con ls -l e identifica cuál de los ficheros puede leer tu usuario gracias a su pertenencia de grupo.',
    commandsHint: 'id, ls -l /var/fisios-reto/nivel4, cat ..., su - nivel5',
  },
  {
    level: 5,
    username: 'nivel5',
    title: 'Nivel 5 · Puerto local 127.0.0.1:30012',
    objective:
      'Comprueba qué servicio escucha en el puerto local 127.0.0.1:30012 con ss y consulta su respuesta con nc 127.0.0.1 30012 o curl http://127.0.0.1:30012.',
    commandsHint: 'ss -tln, nc 127.0.0.1 30012 (o curl http://127.0.0.1:30012), su - nivel6',
  },
  {
    level: 6,
    username: 'nivel6',
    title: 'Nivel 6 · Rastro en el journal del sistema',
    objective:
      'Consulta la bitácora del servicio del reto (fisios-reto-daemon) con journalctl para localizar la clave de nivel7.',
    commandsHint: 'journalctl -u fisios-reto-daemon, su - nivel7',
  },
  {
    level: 7,
    username: 'nivel7',
    title: 'Nivel 7 · Integridad SHA-256 y bandera final',
    objective:
      'Compara el hash SHA-256 de informe-A.txt, informe-B.txt e informe-C.txt contra SHA256SUMS.ref con sha256sum. El único archivo íntegro contiene la bandera final.',
    commandsHint: 'cat SHA256SUMS.ref, sha256sum informe-*.txt, cat <archivo_integro>',
  },
];

function mkDir(
  name: string,
  owner: string,
  group: string,
  mode: number,
  children: Record<string, FsNode> = {}
): FsNode {
  return { name, type: 'dir', owner, group, mode, children, mtime: 'Nov 30 09:00' };
}

function mkFile(
  name: string,
  owner: string,
  group: string,
  mode: number,
  content: string
): FsNode {
  return { name, type: 'file', owner, group, mode, content, mtime: 'Nov 30 09:00' };
}

function buildNivel3Log(): string {
  const lines: string[] = [];
  for (let i = 1; i <= 60; i++) {
    const min = String(i % 60).padStart(2, '0');
    if (i === 42) {
      lines.push(
        `Nov 30 09:${min}:14 srv-fisios reto-audit[2042]: VERIFICADO CLAVE_NIVEL4=${BANDIT_PASSWORDS[4]} token=ok`
      );
    } else if (i % 7 === 0) {
      lines.push(
        `Nov 30 09:${min}:08 srv-fisios reto-audit[20${i}]: AVISO señuelo=F1s10s-FALSO-${i} descartado`
      );
    } else {
      lines.push(
        `Nov 30 09:${min}:02 srv-fisios reto-audit[20${i}]: INFO comprobacion rutinaria bloque #${i} estado=OK`
      );
    }
  }
  return lines.join('\n') + '\n';
}

export const NIVEL7_GOOD_CONTENT = [
  '=== INFORME CLÍNICO ÍNTEGRO · VERIFICACIÓN SHA-256 ===',
  'Estado: SIN ALTERACIONES (integridad verificada).',
  `BANDERA FINAL: ${BANDIT_FINAL_FLAG}`,
  '¡Enhorabuena! Puedes anotar tu progreso en ~/reto-local.txt.',
].join('\n') + '\n';

export const NIVEL7_TAMPERED_A = [
  '=== INFORME CLÍNICO A ===',
  'Estado: ALTERADO (1 carácter modificado en tránsito).',
  'BANDERA: NO_VALIDA_ARCHIVO_MANIPULADO',
].join('\n') + '\n';

export const NIVEL7_TAMPERED_C = [
  '=== INFORME CLÍNICO C ===',
  'Estado: ALTERADO (firma de copia corrompida).',
  'BANDERA: NO_VALIDA_COPIA_CORRUPTA',
].join('\n') + '\n';

export function buildBanditSeedData(): {
  users: Record<string, User>;
  groups: Record<string, Group>;
  homeDirs: Record<string, FsNode>;
  varRetoDir: FsNode;
  service: Service;
  journalEntries: LogEntry[];
} {
  const users: Record<string, User> = {};
  const groups: Record<string, Group> = {};

  for (let lvl = 0; lvl <= 7; lvl++) {
    const uname = `nivel${lvl}`;
    const uid = 2000 + lvl;
    users[uname] = {
      username: uname,
      uid,
      gid: uid,
      fullName: `Reto Local · Nivel ${lvl}`,
      home: `/home/${uname}`,
      shell: '/bin/bash',
      password: BANDIT_PASSWORDS[lvl],
      locked: false,
      passwordExpired: false,
      lastPasswordChange: '2026-11-30',
    };
    groups[uname] = {
      name: uname,
      gid: uid,
      members: [uname],
    };
  }

  // Dedicated group for Level 4 permission puzzle
  groups.reto4 = {
    name: 'reto4',
    gid: 2040,
    members: ['nivel4'],
  };

  const goodHash = computeSimpleSha256(NIVEL7_GOOD_CONTENT);
  const expectedAHash = computeSimpleSha256(NIVEL7_TAMPERED_A + 'original');
  const expectedCHash = computeSimpleSha256(NIVEL7_TAMPERED_C + 'original');

  const sha256Refs = [
    '# Huellas SHA-256 de referencia emitidas antes de la transferencia:',
    `${expectedAHash}  informe-A.txt`,
    `${goodHash}  informe-B.txt`,
    `${expectedCHash}  informe-C.txt`,
  ].join('\n') + '\n';

  const homeDirs: Record<string, FsNode> = {
    nivel0: mkDir('nivel0', 'nivel0', 'nivel0', 0o750, {
      'clave.txt': mkFile(
        'clave.txt',
        'nivel0',
        'nivel0',
        0o640,
        `Bienvenida al Reto Local de Fisios.\nContraseña para nivel1: ${BANDIT_PASSWORDS[1]}\n`
      ),
    }),
    nivel1: mkDir('nivel1', 'nivel1', 'nivel1', 0o750, {
      'LEEME.txt': mkFile(
        'LEEME.txt',
        'nivel1',
        'nivel1',
        0o640,
        'Aquí no está la clave... prueba a listar también los ficheros ocultos (ls -la).\n'
      ),
      '.clave_oculta': mkFile(
        '.clave_oculta',
        'nivel1',
        'nivel1',
        0o640,
        `Contraseña para nivel2: ${BANDIT_PASSWORDS[2]}\n`
      ),
    }),
    nivel2: mkDir('nivel2', 'nivel2', 'nivel2', 0o750, {
      'carpeta secreta': mkDir('carpeta secreta', 'nivel2', 'nivel2', 0o750, {
        'clave con espacios.txt': mkFile(
          'clave con espacios.txt',
          'nivel2',
          'nivel2',
          0o640,
          `Bien hecho citando nombres con espacios.\nContraseña para nivel3: ${BANDIT_PASSWORDS[3]}\n`
        ),
      }),
    }),
    nivel3: mkDir('nivel3', 'nivel3', 'nivel3', 0o750, {
      'registro-clinica.log': mkFile(
        'registro-clinica.log',
        'nivel3',
        'nivel3',
        0o640,
        buildNivel3Log()
      ),
    }),
    nivel4: mkDir('nivel4', 'nivel4', 'nivel4', 0o750, {
      'pista.txt': mkFile(
        'pista.txt',
        'nivel4',
        'nivel4',
        0o640,
        'Comprueba tus grupos con "id" y revisa /var/fisios-reto/nivel4 con "ls -l".\n'
      ),
    }),
    nivel5: mkDir('nivel5', 'nivel5', 'nivel5', 0o750, {
      'pista.txt': mkFile(
        'pista.txt',
        'nivel5',
        'nivel5',
        0o640,
        'Hay un servicio del reto escuchando en 127.0.0.1:30012. Compruebalo con ss -tln y leelo con nc 127.0.0.1 30012 (o curl http://127.0.0.1:30012).\n'
      ),
    }),
    nivel6: mkDir('nivel6', 'nivel6', 'nivel6', 0o750, {
      'pista.txt': mkFile(
        'pista.txt',
        'nivel6',
        'nivel6',
        0o640,
        'El servicio fisios-reto-daemon dejó un mensaje en el journal. Consulta: journalctl -u fisios-reto-daemon\n'
      ),
    }),
    nivel7: mkDir('nivel7', 'nivel7', 'nivel7', 0o750, {
      'SHA256SUMS.ref': mkFile('SHA256SUMS.ref', 'nivel7', 'nivel7', 0o640, sha256Refs),
      'informe-A.txt': mkFile('informe-A.txt', 'nivel7', 'nivel7', 0o640, NIVEL7_TAMPERED_A),
      'informe-B.txt': mkFile('informe-B.txt', 'nivel7', 'nivel7', 0o640, NIVEL7_GOOD_CONTENT),
      'informe-C.txt': mkFile('informe-C.txt', 'nivel7', 'nivel7', 0o640, NIVEL7_TAMPERED_C),
    }),
  };

  const varRetoDir = mkDir('fisios-reto', 'root', 'root', 0o755, {
    nivel4: mkDir('nivel4', 'root', 'root', 0o755, {
      'expediente-01.dat': mkFile(
        'expediente-01.dat',
        'root',
        'root',
        0o600,
        'Solo lectura para root.\n'
      ),
      'expediente-02.dat': mkFile(
        'expediente-02.dat',
        'root',
        'shadow',
        0o640,
        'Solo lectura para root y grupo shadow.\n'
      ),
      'ficha-grupo.dat': mkFile(
        'ficha-grupo.dat',
        'root',
        'reto4',
        0o640,
        `Lectura autorizada por pertenencia al grupo reto4.\nContraseña para nivel5: ${BANDIT_PASSWORDS[5]}\n`
      ),
      'expediente-04.dat': mkFile(
        'expediente-04.dat',
        'root',
        'adm',
        0o640,
        'Solo lectura para root y grupo adm.\n'
      ),
    }),
  });

  const service: Service = {
    name: 'fisios-reto-puerto',
    description: 'Servicio local del Reto Local (Nivel 5 · puerto 30012)',
    enabled: true,
    active: true,
    pid: 988,
    execStart: '/usr/local/bin/fisios-reto-banner --port 30012',
    processName: 'fisios-agent',
    listenAddress: '127.0.0.1',
    listenPort: 30012,
    protocol: 'tcp',
    versionBanner: 'fisios-reto-banner 1.0',
    unitPath: '/etc/systemd/system/fisios-reto-puerto.service',
    activeSince: 'Mon 2026-11-30 08:00:15 CET',
    memory: '3.1M',
  };

  const journalEntries: LogEntry[] = [
    {
      id: 'j-reto-1',
      timestamp: 'Nov 30 08:02:10',
      host: 'kali',
      unit: 'fisios-reto-daemon',
      pid: 992,
      message: 'Iniciando comprobación de auditoría local Fisios...',
      bootId: 1,
      today: true,
    },
    {
      id: 'j-reto-2',
      timestamp: 'Nov 30 08:02:12',
      host: 'kali',
      unit: 'fisios-reto-daemon',
      pid: 992,
      message: `RETO_NIVEL6 OK -> Contraseña para nivel7: ${BANDIT_PASSWORDS[7]}`,
      bootId: 1,
      today: true,
    },
  ];

  return { users, groups, homeDirs, varRetoDir, service, journalEntries };
}
