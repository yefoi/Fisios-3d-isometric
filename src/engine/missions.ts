import { ECONOMICS_PARAMS } from '../data/seedData';
import {
  BudgetQuizState,
  Mission,
  SnapshotEvidenceCondition,
  VirtualState,
} from '../types/game';
import { inspectNode, isUserInGroup } from './virtualState';

export interface FindingSubCheck {
  id: string;
  label: string;
  done: boolean;
}

/**
 * Returns explicit sub-checks for composite findings that require more than one
 * corrective measure before being marked "corregido".
 */
export function getFindingChecklist(
  state: VirtualState,
  findingId: number
): FindingSubCheck[] {
  if (findingId === 6) {
    return [
      {
        id: 'postit_removed',
        label: 'Nota con clave retirada del monitor',
        done: Boolean(state.flags.postitRemoved),
      },
      {
        id: 'individual_accounts',
        label: 'Cuentas individuales y grupo recepcion creados',
        done: Boolean(state.users.lucia) && Boolean(state.groups.recepcion),
      },
    ];
  }
  if (findingId === 11) {
    return [
      {
        id: 'kali_passwd',
        label: 'Contraseña de fábrica de kali cambiada',
        done: state.users.kali?.password !== 'kali',
      },
      {
        id: 'snapshot_a05',
        label: 'Instantánea verificada de nivelación guardada',
        done: Boolean(state.flags.snapshotNivelacionSaved),
      },
      {
        id: 'pablo_offboarded',
        label: 'Baja segura de Pablo (bloqueo + borrado)',
        done:
          Boolean(state.flags.pabloWasLocked) &&
          Boolean(state.flags.pabloWasDeleted) &&
          !state.users.pablo,
      },
    ];
  }
  if (findingId === 13) {
    return [
      {
        id: 'auth_log_audited',
        label: 'Análisis de auth.log validado en Dossier',
        done: Boolean(state.authLogQuiz.solved),
      },
      {
        id: 'nmap_sv',
        label: 'Versiones de puertos identificadas con nmap -sV',
        done: Boolean(state.flags.nmapServiceVersionRun),
      },
      {
        id: 'ssh_stopped',
        label: 'Servicio SSH detenido tras el escaneo',
        done: Boolean(state.flags.sshStoppedAfterScan) && !state.services.ssh.active,
      },
    ];
  }
  return [];
}

export const CAMPAIGN_MISSIONS: Mission[] = [
  // --- ACTO 1: Puesta a punto de V1, Permisos y Usuarios ---
  {
    id: 'a1-1-sec-kali',
    act: 1,
    order: 1,
    title: 'Asegura el puesto V1 y guarda instantánea',
    description:
      'Sustituye la contraseña de fábrica de tu usuario técnico, comprueba que la antigua deja de funcionar y guarda una instantánea verificada de esta misión.',
    hintQuestion:
      '¿Qué tres pasos confirman que una cuenta con clave por defecto queda asegurada y con punto de respaldo antes de tocar permisos?',
    hintTool:
      'Usa passwd para cambiar tu clave, su - kali para comprobar el rechazo de "kali" y el botón Instantáneas > Guardar evidencia de esta misión.',
    hintConcept:
      'Necesitas cambiar tu propia clave interactivamente, probar un cambio de sesión contra tu propia cuenta con la contraseña vieja ("kali") y guardar una evidencia en el gestor de Instantáneas.',
    hintCommand:
      'passwd  →  su - kali (introduce "kali" para ver el rechazo)  →  Instantáneas: Guardar evidencia de esta misión',
    hint: 'passwd  →  su - kali (introduce "kali" para ver el rechazo)  →  Instantáneas: Guardar evidencia de esta misión',
    subSteps: [
      {
        id: 'kali-passwd-changed',
        label: 'Contraseña de kali cambiada',
        check: (s) => s.users.kali?.password !== 'kali',
      },
      {
        id: 'kali-old-rejected',
        label: 'Contraseña anterior rechazada en su - kali',
        check: (s) => s.flags.suKaliRejectedOldPass,
      },
      {
        id: 'snapshot-saved',
        label: 'Instantánea de evidencia guardada',
        check: (s) => s.flags.snapshotNivelacionSaved,
      },
    ],
    actionLabel: 'Abrir V1-Terminal',
    actionTarget: 'terminal',
    recommendedRoom: 'almacen',
    check: (s) =>
      s.users.kali?.password !== 'kali' &&
      s.flags.suKaliRejectedOldPass &&
      s.flags.snapshotNivelacionSaved,
  },
  {
    id: 'a1-2-structure',
    act: 1,
    order: 2,
    title: 'Organiza el árbol clínico ~/fisios',
    description:
      'Crea bajo tu carpeta personal el árbol fisios con las subcarpetas pacientes, citas, facturas y papelera, y añade los archivos iniciales de dos pacientes y la cita del 2026-11-30.',
    hintQuestion:
      '¿Cómo creas varias subcarpetas anidadas de una sola vez y ficheros vacíos sin abrir un editor?',
    hintTool:
      'Utiliza mkdir -p para el árbol de carpetas (pacientes, citas, facturas, papelera) y touch para paciente-001.txt, paciente-002.txt y 2026-11-30.txt.',
    hintConcept:
      'Usa el comando de creación de directorios con la opción recursiva y crea ficheros vacíos: paciente-001.txt, paciente-002.txt dentro de pacientes, y 2026-11-30.txt dentro de citas.',
    hintCommand:
      'mkdir -p ~/fisios/{pacientes,citas,facturas,papelera} && touch ~/fisios/pacientes/paciente-001.txt ~/fisios/pacientes/paciente-002.txt ~/fisios/citas/2026-11-30.txt',
    hint: 'mkdir -p ~/fisios/{pacientes,citas,facturas,papelera} && touch ~/fisios/pacientes/paciente-001.txt ~/fisios/pacientes/paciente-002.txt ~/fisios/citas/2026-11-30.txt',
    subSteps: [
      {
        id: 'dirs-created',
        label: 'Carpetas pacientes, citas, facturas y papelera creadas',
        check: (s) =>
          Boolean(inspectNode(s, '/home/kali/fisios/pacientes')) &&
          Boolean(inspectNode(s, '/home/kali/fisios/citas')) &&
          Boolean(inspectNode(s, '/home/kali/fisios/facturas')) &&
          Boolean(inspectNode(s, '/home/kali/fisios/papelera')),
      },
      {
        id: 'patients-created',
        label: 'Ficheros paciente-001.txt y paciente-002.txt creados',
        check: (s) =>
          Boolean(inspectNode(s, '/home/kali/fisios/pacientes/paciente-001.txt')) &&
          Boolean(inspectNode(s, '/home/kali/fisios/pacientes/paciente-002.txt')),
      },
      {
        id: 'cita-created',
        label: 'Cita 2026-11-30.txt creada en citas',
        check: (s) => Boolean(inspectNode(s, '/home/kali/fisios/citas/2026-11-30.txt')),
      },
    ],
    actionLabel: 'Abrir V1-Terminal',
    actionTarget: 'terminal',
    recommendedRoom: 'consultas',
    check: (s) =>
      Boolean(inspectNode(s, '/home/kali/fisios/pacientes/paciente-001.txt')) &&
      Boolean(inspectNode(s, '/home/kali/fisios/pacientes/paciente-002.txt')) &&
      Boolean(inspectNode(s, '/home/kali/fisios/citas/2026-11-30.txt')) &&
      Boolean(inspectNode(s, '/home/kali/fisios/facturas')) &&
      Boolean(inspectNode(s, '/home/kali/fisios/papelera')),
  },
  {
    id: 'a1-3-perms',
    act: 1,
    order: 3,
    title: 'Corrige permisos laxos (de 777 a mínimo privilegio)',
    description:
      'Reproduce brevemente el fallo de acceso total en la carpeta de facturas, luego restringe facturas y pacientes para que terceros no puedan entrar y protege las fichas de pacientes contra lectura pública.',
    hintQuestion:
      'En permisos POSIX octales, ¿qué dígito impide cualquier acceso a «otros» y qué diferencia hay entre el permiso de un directorio y el de un fichero de texto?',
    hintTool:
      'Usa chmod en ~/fisios/facturas, ~/fisios/pacientes (750) y en ~/fisios/pacientes/*.txt (640), tras probar primero el caso laxo (777) en facturas.',
    hintConcept:
      'Piensa en permisos octales POSIX: 777 abre todo; para directorios internos basta propietario completo y lectura/acceso de grupo (750), y para ficheros clínicos lectura/escritura de dueño y solo lectura de grupo (640).',
    hintCommand:
      'chmod 777 ~/fisios/facturas && chmod 750 ~/fisios/facturas ~/fisios/pacientes && chmod 640 ~/fisios/pacientes/*.txt',
    hint: 'chmod 777 ~/fisios/facturas && chmod 750 ~/fisios/facturas ~/fisios/pacientes && chmod 640 ~/fisios/pacientes/*.txt',
    subSteps: [
      {
        id: 'facturas-777',
        label: 'Escenario laxo 777 reproducido en facturas',
        check: (s) => s.flags.facturasWas777,
      },
      {
        id: 'dirs-750',
        label: 'Carpetas facturas y pacientes en modo 750',
        check: (s) => {
          const f = inspectNode(s, '/home/kali/fisios/facturas');
          const p = inspectNode(s, '/home/kali/fisios/pacientes');
          return (
            f !== null &&
            (f.mode & 0o777) === 0o750 &&
            p !== null &&
            (p.mode & 0o777) === 0o750
          );
        },
      },
      {
        id: 'files-640',
        label: 'Fichas de pacientes en modo 640',
        check: (s) => {
          const p1 = inspectNode(s, '/home/kali/fisios/pacientes/paciente-001.txt');
          return p1 !== null && (p1.mode & 0o777) === 0o640;
        },
      },
    ],
    actionLabel: 'Abrir V1-Terminal',
    actionTarget: 'terminal',
    recommendedRoom: 'almacen',
    check: (s) => {
      const f = inspectNode(s, '/home/kali/fisios/facturas');
      const p = inspectNode(s, '/home/kali/fisios/pacientes');
      const p1 = inspectNode(s, '/home/kali/fisios/pacientes/paciente-001.txt');
      return (
        s.flags.facturasWas777 &&
        f !== null &&
        (f.mode & 0o777) === 0o750 &&
        p !== null &&
        (p.mode & 0o777) === 0o750 &&
        p1 !== null &&
        (p1.mode & 0o777) === 0o640
      );
    },
  },
  {
    id: 'a1-4-users-group',
    act: 1,
    order: 4,
    title: 'Crea cuentas nominales para Recepción',
    description:
      'Para jubilar la contraseña compartida del mostrador, crea el grupo recepcion, da de alta cuentas individuales para lucia y pablo y añádelos a ese grupo.',
    hintQuestion:
      '¿Por qué necesitamos crear un grupo propio antes de dar permisos compartidos y qué comando añade usuarios sin sobrescribir sus grupos actuales?',
    hintTool:
      'Usa sudo con addgroup para recepcion, adduser (o useradd -m) para lucia y pablo, y adduser <usuario> recepcion o usermod -aG recepcion <usuario>.',
    hintConcept:
      'Con privilegios de administrador puedes crear un grupo nuevo, dar de alta cuentas interactivas con contraseña propia y asignarles pertenencia secundaria al grupo sin borrar sus grupos actuales.',
    hintCommand:
      'sudo addgroup recepcion && sudo adduser lucia && sudo adduser pablo && sudo adduser lucia recepcion && sudo adduser pablo recepcion',
    hint: 'sudo addgroup recepcion && sudo adduser lucia && sudo adduser pablo && sudo adduser lucia recepcion && sudo adduser pablo recepcion',
    subSteps: [
      {
        id: 'group-recepcion',
        label: 'Grupo recepcion creado',
        check: (s) => Boolean(s.groups.recepcion),
      },
      {
        id: 'lucia-in-group',
        label: 'Cuenta lucia creada y en recepcion',
        check: (s) => Boolean(s.users.lucia) && isUserInGroup(s, 'lucia', 'recepcion'),
      },
      {
        id: 'pablo-in-group',
        label: 'Cuenta pablo creada y en recepcion',
        check: (s) => isUserInGroup(s, 'pablo', 'recepcion') || s.flags.pabloWasDeleted,
      },
    ],
    actionLabel: 'Abrir V1-Terminal',
    actionTarget: 'terminal',
    recommendedRoom: 'recepcion',
    check: (s) =>
      Boolean(s.groups.recepcion) &&
      Boolean(s.users.lucia) &&
      isUserInGroup(s, 'lucia', 'recepcion') &&
      (isUserInGroup(s, 'pablo', 'recepcion') || s.flags.pabloWasDeleted),
  },
  {
    id: 'a1-5-shared-folder',
    act: 1,
    order: 5,
    title: 'Aísla la carpeta compartida /srv/recepcion',
    description:
      'Crea /srv/recepcion con acceso exclusivo para root y el grupo recepcion, genera dentro agenda.txt como lucia y verifica que kali no puede escribir ahí.',
    hintQuestion:
      '¿Qué propietario, grupo y permiso octal permiten que solo root y el grupo recepcion trabajen en /srv/recepcion bloqueando a kali?',
    hintTool:
      'Combina sudo mkdir, sudo chown root:recepcion, sudo chmod 770, sudo -u lucia touch y una prueba de escritura directa con touch como kali.',
    hintConcept:
      'Asigna propietario y grupo adecuados a /srv/recepcion, aplica permisos rwx solo a dueño y grupo (770), ejecuta la creación de agenda.txt suplantando a lucia y prueba a crear un fichero como kali.',
    hintCommand:
      'sudo mkdir -p /srv/recepcion && sudo chown root:recepcion /srv/recepcion && sudo chmod 770 /srv/recepcion && sudo -u lucia touch /srv/recepcion/agenda.txt && touch /srv/recepcion/test.txt',
    hint: 'sudo mkdir -p /srv/recepcion && sudo chown root:recepcion /srv/recepcion && sudo chmod 770 /srv/recepcion && sudo -u lucia touch /srv/recepcion/agenda.txt && touch /srv/recepcion/test.txt',
    subSteps: [
      {
        id: 'srv-ownership-770',
        label: '/srv/recepcion propiedad de root:recepcion en modo 770',
        check: (s) => {
          const srv = inspectNode(s, '/srv/recepcion');
          return (
            srv !== null &&
            srv.owner === 'root' &&
            srv.group === 'recepcion' &&
            (srv.mode & 0o777) === 0o770
          );
        },
      },
      {
        id: 'agenda-lucia',
        label: 'agenda.txt creado con propietaria lucia',
        check: (s) => inspectNode(s, '/srv/recepcion/agenda.txt')?.owner === 'lucia',
      },
      {
        id: 'kali-denied',
        label: 'Escritura denegada verificada como kali',
        check: (s) => s.flags.kaliBlockedOnSrvRecepcion,
      },
    ],
    actionLabel: 'Abrir V1-Terminal',
    actionTarget: 'terminal',
    recommendedRoom: 'consultas',
    check: (s) => {
      const srv = inspectNode(s, '/srv/recepcion');
      const agenda = inspectNode(s, '/srv/recepcion/agenda.txt');
      return (
        srv !== null &&
        srv.owner === 'root' &&
        srv.group === 'recepcion' &&
        (srv.mode & 0o777) === 0o770 &&
        agenda !== null &&
        agenda.owner === 'lucia' &&
        s.flags.kaliBlockedOnSrvRecepcion
      );
    },
  },
  {
    id: 'a1-6-offboard-pablo',
    act: 1,
    order: 6,
    title: 'Gestiona la baja segura de Pablo',
    description:
      'Pablo causa baja en recepción: primero bloquea su cuenta para cortar el acceso sin perder trazabilidad y después elimínala conservando su carpeta personal.',
    hintQuestion:
      '¿En qué orden se ejecuta una baja controlada para cortar accesos de inmediato y preservar el directorio /home para auditoría?',
    hintTool:
      'Utiliza usermod -L para bloquear la contraseña de pablo y luego deluser (sin --remove-home) para eliminar la cuenta conservando su carpeta.',
    hintConcept:
      'Hay una opción de modificación de usuario que bloquea la contraseña antes del borrado definitivo, y un comando de eliminación de usuario que por defecto deja /home intacto (verás el UID numérico).',
    hintCommand: 'sudo usermod -L pablo && sudo deluser pablo',
    hint: 'sudo usermod -L pablo && sudo deluser pablo',
    subSteps: [
      {
        id: 'pablo-locked',
        label: 'Cuenta pablo bloqueada antes del borrado',
        check: (s) => s.flags.pabloWasLocked,
      },
      {
        id: 'pablo-deleted',
        label: 'Cuenta pablo eliminada conservando /home/pablo',
        check: (s) => s.flags.pabloWasDeleted && !s.users.pablo,
      },
    ],
    actionLabel: 'Abrir V1-Terminal',
    actionTarget: 'terminal',
    recommendedRoom: 'recepcion',
    check: (s) =>
      s.flags.pabloWasLocked && s.flags.pabloWasDeleted && !s.users.pablo,
  },
  {
    id: 'a1-7-bonus-sara',
    act: 1,
    order: 7,
    optional: true,
    title: 'Bonus: Alta de Sara con clave caducada',
    description:
      'Consulta los datos de Sara en /usr/local/share/fisios-retos/a06/personal.csv, créala en el grupo fisioterapia y fuerza que deba cambiar su clave al iniciar sesión.',
    hintQuestion:
      '¿Cómo puedes automatizar un alta con grupo y nombre completo y obligar al usuario a elegir su propia contraseña en el primer acceso?',
    hintTool:
      'Lee personal.csv con cat/grep, usa addgroup fisioterapia, useradd -m -c ... -G fisioterapia -s /bin/bash sara y caduca su clave con passwd -e.',
    hintConcept:
      'Revisa el CSV con cat/grep, crea el grupo fisioterapia, usa el alta no interactiva con directorio home y comentario, y busca la opción de passwd que caduca una contraseña.',
    hintCommand:
      'sudo addgroup fisioterapia && sudo useradd -m -c "Sara Navarro Gil" -G fisioterapia -s /bin/bash sara && sudo passwd -e sara',
    hint: 'sudo addgroup fisioterapia && sudo useradd -m -c "Sara Navarro Gil" -G fisioterapia -s /bin/bash sara && sudo passwd -e sara',
    subSteps: [
      {
        id: 'sara-created-group',
        label: 'Cuenta sara en grupo fisioterapia',
        check: (s) => Boolean(s.users.sara) && isUserInGroup(s, 'sara', 'fisioterapia'),
      },
      {
        id: 'sara-expired',
        label: 'Contraseña inicial marcada como caducada',
        check: (s) => Boolean(s.users.sara?.passwordExpired),
      },
    ],
    actionLabel: 'Abrir V1-Terminal',
    actionTarget: 'terminal',
    recommendedRoom: 'consultas',
    check: (s) =>
      Boolean(s.users.sara) &&
      isUserInGroup(s, 'sara', 'fisioterapia') &&
      Boolean(s.users.sara?.passwordExpired),
  },

  // --- ACTO 2: Servicios, Registros (Logs) y Puertos de Red ---
  {
    id: 'a2-1-service-agenda',
    act: 2,
    order: 8,
    title: 'Comprueba la recuperación de fisios-agenda',
    description:
      'Verifica el estado del servicio de la agenda clínica, deténlo para simular una incidencia controlada y vuelve a levantarlo comprobando que cambia su PID.',
    hintQuestion:
      '¿Qué utilidad de systemd controla el ciclo de vida de un servicio (detener, arrancar y consultar su PID)?',
    hintTool:
      'Ejecuta systemctl status/stop/start sobre el servicio fisios-agenda usando sudo.',
    hintConcept:
      'Administra la unidad systemd "fisios-agenda" con subcomandos de parada y arranque (necesitarás elevación de privilegios).',
    hintCommand:
      'sudo systemctl stop fisios-agenda && sudo systemctl start fisios-agenda',
    hint: 'sudo systemctl stop fisios-agenda && sudo systemctl start fisios-agenda',
    subSteps: [
      {
        id: 'agenda-stopped',
        label: 'Servicio fisios-agenda detenido',
        check: (s) => s.flags.fisiosAgendaStopped,
      },
      {
        id: 'agenda-restarted',
        label: 'Servicio reiniciado y activo con nuevo PID',
        check: (s) =>
          s.flags.fisiosAgendaRestarted && Boolean(s.services['fisios-agenda']?.active),
      },
    ],
    actionLabel: 'Abrir V1-Terminal',
    actionTarget: 'terminal',
    recommendedRoom: 'almacen',
    check: (s) =>
      s.flags.fisiosAgendaStopped &&
      s.flags.fisiosAgendaRestarted &&
      Boolean(s.services['fisios-agenda']?.active),
  },
  {
    id: 'a2-2-logs-journal',
    act: 2,
    order: 9,
    title: 'Genera rastros de acceso y audita el journal',
    description:
      'Provoca un intento fallido y otro correcto al cambiar de sesión a lucia, vuelve a tu usuario y cuenta cuántos fallos de autenticación aparecen en el registro de este arranque.',
    hintQuestion:
      '¿Cómo encadenas la salida del diario del sistema con un filtro de texto y un contador de líneas en Linux?',
    hintTool:
      'Usa su - lucia (un fallo y un acierto, luego exit) y encadena journalctl -b | grep "authentication failure" | wc -l.',
    hintConcept:
      'Tras probar los accesos con su y volver con exit, consulta el registro del arranque actual de systemd y encadena un filtro de texto ("authentication failure") con un contador de líneas.',
    hintCommand:
      'su - lucia (falla 1 vez y acierta otra, luego exit)  →  journalctl -b | grep "authentication failure" | wc -l',
    hint: 'su - lucia (falla 1 vez y acierta otra, luego exit)  →  journalctl -b | grep "authentication failure" | wc -l',
    subSteps: [
      {
        id: 'su-fail',
        label: 'Intento fallido registrado con su - lucia',
        check: (s) => s.flags.suLuciaFailed,
      },
      {
        id: 'su-ok',
        label: 'Acceso válido completado con su - lucia',
        check: (s) => s.flags.suLuciaSucceeded,
      },
      {
        id: 'journal-count',
        label: 'Fallos contados con journalctl + grep + wc -l',
        check: (s) => s.flags.journalCheckedWithCount,
      },
    ],
    actionLabel: 'Abrir V1-Terminal',
    actionTarget: 'terminal',
    recommendedRoom: 'almacen',
    check: (s) =>
      s.flags.suLuciaFailed &&
      s.flags.suLuciaSucceeded &&
      s.flags.journalCheckedWithCount,
  },
  {
    id: 'a2-3-auth-log',
    act: 2,
    order: 10,
    title: 'Investiga el ataque en auth.log',
    description:
      'Analiza /usr/local/share/fisios-retos/a07/auth.log desde la terminal para contar intentos contra root, identificar la IP atacante y la interna, y registra tus hallazgos en el Dossier.',
    hintQuestion:
      '¿Qué patrones de texto en auth.log diferencian un ataque de fuerza bruta externo contra root de un despiste puntual de personal interno?',
    hintTool:
      'Usa grep con "Failed password for root" y "Accepted password" sobre /usr/local/share/fisios-retos/a07/auth.log y registra los 4 valores en Dossier > auth.log.',
    hintConcept:
      'Filtra el fichero auth.log buscando "Failed password for root" y "Accepted password" para distinguir el atacante externo del personal interno; luego introduce los 4 datos en la pestaña auth.log del Dossier.',
    hintCommand:
      'grep "Failed password for root" /usr/local/share/fisios-retos/a07/auth.log | wc -l  →  Dossier > auth.log (12, 198.51.100.23, lucia, 192.168.10.41)',
    hint: 'grep "Failed password for root" /usr/local/share/fisios-retos/a07/auth.log | wc -l  →  Dossier > auth.log (12, 198.51.100.23, lucia, 192.168.10.41)',
    subSteps: [
      {
        id: 'auth-log-validated',
        label: '4 evidencias de auth.log validadas en Dossier',
        check: (s) => s.authLogQuiz.solved,
      },
    ],
    actionLabel: 'Abrir Dossier',
    actionTarget: 'dossier',
    recommendedRoom: 'despacho',
    check: (s) => s.authLogQuiz.solved,
  },
  {
    id: 'a2-4-network-4486',
    act: 2,
    order: 11,
    title: 'Identifica el servicio oculto en el puerto 4486',
    description:
      'Comprueba tu configuración IP y conectividad con la puerta de enlace, descubre qué proceso escucha en el puerto TCP 4486 y averigua a qué servicio systemd pertenece su PID.',
    hintQuestion:
      '¿Por qué hace falta elevar privilegios al inspeccionar sockets abiertos si queremos ver qué PID y proceso propietario escuchan en cada puerto?',
    hintTool:
      'Ejecuta ip a, ping -c 3 192.168.10.1, sudo ss -tlnp (filtrado por 4486) y consulta el PID hallado con systemctl status <PID>.',
    hintConcept:
      'Inspecciona interfaces y haz ping a 192.168.10.1; luego lista sockets TCP en escucha con procesos (como root para ver el PID) y consulta el estado de ese PID en systemd.',
    hintCommand:
      'ip a && ping -c 3 192.168.10.1 && sudo ss -tlnp | grep 4486  →  systemctl status <PID>',
    hint: 'ip a && ping -c 3 192.168.10.1 && sudo ss -tlnp | grep 4486  →  systemctl status <PID>',
    subSteps: [
      {
        id: 'net-ip-ping',
        label: 'Interfaces (ip a) y puerta de enlace (ping) comprobadas',
        check: (s) => s.flags.networkCheckedIp && s.flags.networkCheckedPing,
      },
      {
        id: 'ss-4486',
        label: 'Puerto 4486 inspeccionado con PID vía sudo ss -tlnp',
        check: (s) => s.flags.ssChecked4486,
      },
      {
        id: 'pid-systemd',
        label: 'Servicio del PID identificado con systemctl status',
        check: (s) => s.flags.systemctlCheckedPid4486,
      },
    ],
    actionLabel: 'Abrir V1-Terminal',
    actionTarget: 'terminal',
    recommendedRoom: 'almacen',
    check: (s) =>
      s.flags.networkCheckedIp &&
      s.flags.networkCheckedPing &&
      s.flags.ssChecked4486 &&
      s.flags.systemctlCheckedPid4486,
  },
  {
    id: 'a2-5-ssh-nmap',
    act: 2,
    order: 12,
    title: 'Escanea tu propio equipo con nmap y cierra SSH',
    description:
      'Activa temporalmente SSH, realiza un escaneo rápido de 127.0.0.1, otro completo de todos los puertos TCP, identifica las versiones de los puertos hallados y detén SSH al terminar.',
    hintQuestion:
      '¿Por qué el escaneo rápido de nmap no detecta el puerto 4486 y qué opción obliga a revisar el rango completo 1–65535 y sus versiones?',
    hintTool:
      'Arranca ssh con systemctl, lanza nmap 127.0.0.1, nmap -p-, nmap -sV sobre 22 y 4486, y recuerda parar ssh al concluir.',
    hintConcept:
      'En nmap, el escaneo básico solo revisa los 1000 puertos más comunes; busca las opciones para barrer todos los puertos (1–65535) y detectar banners de versión en 22 y 4486. Recuerda parar SSH después.',
    hintCommand:
      'sudo systemctl start ssh && nmap 127.0.0.1 && nmap -p- 127.0.0.1 && nmap -sV -p 22,4486 127.0.0.1 && sudo systemctl stop ssh',
    hint: 'sudo systemctl start ssh && nmap 127.0.0.1 && nmap -p- 127.0.0.1 && nmap -sV -p 22,4486 127.0.0.1 && sudo systemctl stop ssh',
    subSteps: [
      {
        id: 'ssh-started',
        label: 'Servicio SSH arrancado para prueba local',
        check: (s) => s.flags.sshStarted,
      },
      {
        id: 'nmap-scans',
        label: 'Escaneos nmap rápido, completo (-p-) y versiones (-sV)',
        check: (s) =>
          s.flags.nmapDefaultRun &&
          s.flags.nmapAllPortsRun &&
          s.flags.nmapServiceVersionRun,
      },
      {
        id: 'ssh-stopped',
        label: 'Servicio SSH detenido al finalizar',
        check: (s) => s.flags.sshStoppedAfterScan && !s.services.ssh.active,
      },
    ],
    actionLabel: 'Abrir V1-Terminal',
    actionTarget: 'terminal',
    recommendedRoom: 'almacen',
    check: (s) =>
      s.flags.sshStarted &&
      s.flags.nmapDefaultRun &&
      s.flags.nmapAllPortsRun &&
      s.flags.nmapServiceVersionRun &&
      s.flags.sshStoppedAfterScan &&
      !s.services.ssh.active,
  },

  // --- ACTO 3: Auditoría Física y Presupuesto (700 €) ---
  {
    id: 'a3-1-physical-audit',
    act: 3,
    order: 13,
    title: 'Mitiga los riesgos físicos en las salas',
    description:
      'Recorre la clínica para cerrar la ventana del almacén, deshabilitar la toma RJ45 de la sala de espera (0 €), retirar el pósit de recepción y registrar al menos 10 situaciones en el Dossier.',
    hintQuestion:
      '¿Qué vulnerabilidades físicas de la clínica pueden neutralizarse de inmediato a coste cero recorriendo las salas?',
    hintTool:
      'Visita Almacén (Ventana), Sala de espera (Toma RJ45), Recepción (Monitor con pósit) y registra las evidencias inspeccionadas en el Dossier.',
    hintConcept:
      'Navega por las pestañas inferiores a Sala espera, Almacén y Recepción, haz clic sobre cada objeto vulnerable del mapa isométrico y aplica las medidas sin coste directo.',
    hintCommand:
      'Sala espera → Toma RJ45 (Deshabilitar) · Almacén → Ventana (Cerrar) · Recepción → Monitor con pósit (Retirar) · Registra ≥10 situaciones',
    hint: 'Sala espera → Toma RJ45 (Deshabilitar) · Almacén → Ventana (Cerrar) · Recepción → Monitor con pósit (Retirar) · Registra ≥10 situaciones',
    subSteps: [
      {
        id: 'phys-window',
        label: 'Ventana del almacén cerrada',
        check: (s) => s.flags.windowClosed,
      },
      {
        id: 'phys-rj45',
        label: 'Toma RJ45 de Sala espera deshabilitada',
        check: (s) => s.flags.rj45Disabled,
      },
      {
        id: 'phys-postit',
        label: 'Pósit con clave retirado en Recepción',
        check: (s) => s.flags.postitRemoved,
      },
      {
        id: 'phys-dossier-10',
        label: 'Al menos 10 situaciones registradas en Dossier',
        check: (s) => s.findings.filter((f) => f.status !== 'pendiente').length >= 10,
      },
    ],
    actionLabel: 'Ir a Sala espera',
    actionTarget: 'room',
    recommendedRoom: 'espera',
    check: (s) =>
      s.flags.rj45Disabled &&
      s.flags.windowClosed &&
      s.flags.postitRemoved &&
      s.findings.filter((f) => f.status !== 'pendiente').length >= 10,
  },
  {
    id: 'a3-2-budget-700',
    act: 3,
    order: 14,
    title: 'Cierra el plan de 700 € con Marta',
    description:
      'Abre la hoja de Presupuesto en el Despacho de Marta, calcula el coste de parada y las pérdidas anuales esperadas (ALE), y justifica cómo invertir los 700 € y qué hacer con la toma RJ45.',
    hintQuestion:
      '¿Cómo se calcula la pérdida anual esperada (ALE) a partir del coste de un incidente y su frecuencia, y qué salvaguarda aporta mayor reducción dentro de 700 €?',
    hintTool:
      'En Presupuesto completa los Bloques 1 (parada), 2 (Riesgos A y B) y 3 (salvaguardas), luego prueba combinaciones en el simulador del Bloque 4.',
    hintConcept:
      'Calcula primero la facturación diaria (60×40 €) y por hora (÷12 h). Luego multiplica impacto por frecuencia anual (ALE) para comparar copias diarias, SAI, ciberseguro y NAC.',
    hintCommand:
      'Bloque 1: 2400, 200, 500 · Bloque 2: 14000/2800 y 500/1500 · Bloque 3: 2800/560/2240 (correctiva), 40 (preventiva), 960/512 · Bloque 4: Copia diaria + 280/1100 + deshabilitar gratis',
    hint: 'Bloque 1: 2400, 200, 500 · Bloque 2: 14000/2800 y 500/1500 · Bloque 3: 2800/560/2240 (correctiva), 40 (preventiva), 960/512 · Bloque 4: Copia diaria + 280/1100 + deshabilitar gratis',
    subSteps: [
      {
        id: 'budget-b1',
        label: 'Bloque 1 · Coste de parada validado',
        check: (s) => s.budgetQuiz.section1Solved,
      },
      {
        id: 'budget-b2',
        label: 'Bloque 2 · Riesgos A y B validados',
        check: (s) => s.budgetQuiz.section2Solved,
      },
      {
        id: 'budget-b3',
        label: 'Bloque 3 · Salvaguardas y seguro validados',
        check: (s) => s.budgetQuiz.section3Solved,
      },
      {
        id: 'budget-b4',
        label: 'Bloque 4 · Plan de 700 € y RJ45 aprobados',
        check: (s) => s.budgetQuiz.section4Solved,
      },
    ],
    actionLabel: 'Abrir Presupuesto',
    actionTarget: 'budget',
    recommendedRoom: 'despacho',
    check: (s) => s.budgetQuiz.allSolved,
  },
];

export interface ActProgressCount {
  done: number;
  total: number;
}

export interface MissionSummary {
  completedIds: Set<string>;
  requiredDone: number;
  requiredTotal: number;
  currentAct: 1 | 2 | 3;
  actProgress: Record<1 | 2 | 3, ActProgressCount>;
  activeMission: Mission | null;
  allRequiredComplete: boolean;
}

export function getMissionSummary(state: VirtualState): MissionSummary {
  const completedIds = new Set<string>();
  for (const m of CAMPAIGN_MISSIONS) {
    if (m.check(state)) completedIds.add(m.id);
  }
  const required = CAMPAIGN_MISSIONS.filter((m) => !m.optional);
  const requiredDone = required.filter((m) => completedIds.has(m.id)).length;
  const activeMission =
    required.find((m) => !completedIds.has(m.id)) ??
    CAMPAIGN_MISSIONS.find((m) => !completedIds.has(m.id)) ??
    null;

  const countAct = (act: 1 | 2 | 3): ActProgressCount => {
    const list = required.filter((m) => m.act === act);
    return {
      done: list.filter((m) => completedIds.has(m.id)).length,
      total: list.length,
    };
  };

  const actProgress: Record<1 | 2 | 3, ActProgressCount> = {
    1: countAct(1),
    2: countAct(2),
    3: countAct(3),
  };

  const act1Done = actProgress[1].done === actProgress[1].total;
  const act2Done = actProgress[2].done === actProgress[2].total;

  let currentAct: 1 | 2 | 3 = 1;
  if (act1Done && !act2Done) currentAct = 2;
  else if (act1Done && act2Done) currentAct = 3;

  return {
    completedIds,
    requiredDone,
    requiredTotal: required.length,
    currentAct,
    actProgress,
    activeMission,
    allRequiredComplete: requiredDone === required.length,
  };
}

/**
 * Computes real verified evidence conditions for the active mission when taking a snapshot,
 * replacing fragile string-matching checks on snapshot names.
 */
export function buildSnapshotEvidence(
  state: VirtualState,
  missionOverrideId?: string
): {
  missionId: string;
  missionTitle: string;
  suggestedName: string;
  suggestedDescription: string;
  conditions: SnapshotEvidenceCondition[];
  a1Ready: boolean;
} {
  const summary = getMissionSummary(state);
  const targetMission =
    CAMPAIGN_MISSIONS.find((m) => m.id === missionOverrideId) ??
    summary.activeMission ??
    CAMPAIGN_MISSIONS[0];

  const kaliChanged = state.users.kali?.password !== 'kali';
  const oldPassRejected = Boolean(state.flags.suKaliRejectedOldPass);
  const sudoHealthy =
    state.groups.sudo?.members.includes('kali') ?? false;

  const a1Conditions: SnapshotEvidenceCondition[] = [
    {
      id: 'kali_password_changed',
      label: 'Contraseña por defecto de kali sustituida',
      met: kaliChanged,
    },
    {
      id: 'old_password_rejected',
      label: 'Rechazo de clave anterior ("kali") verificado con su - kali',
      met: oldPassRejected,
    },
    {
      id: 'sudo_intact',
      label: 'Privilegios sudo de kali operativos',
      met: sudoHealthy,
    },
  ];

  // If currently on Mission 1 or Mission 1 not yet completed, prioritize Mission 1 evidence
  if (targetMission.id === 'a1-1-sec-kali') {
    return {
      missionId: targetMission.id,
      missionTitle: targetMission.title,
      suggestedName: 'nivelacion-A05',
      suggestedDescription:
        kaliChanged && oldPassRejected
          ? 'Evidencia verificada: clave de kali cambiada y rechazo de clave antigua comprobado'
          : 'Punto de control previo a completar la nivelación de V1',
      conditions: a1Conditions,
      a1Ready: kaliChanged && oldPassRejected,
    };
  }

  const missionSubConditions: SnapshotEvidenceCondition[] = (
    targetMission.subSteps ?? []
  ).map((st) => ({
    id: st.id,
    label: st.label,
    met: st.check(state),
  }));

  const slug = targetMission.id.replace(/[^a-z0-9-]/gi, '');
  return {
    missionId: targetMission.id,
    missionTitle: targetMission.title,
    suggestedName: `evidencia-${slug}`,
    suggestedDescription: `Evidencia de estado para: ${targetMission.title}`,
    conditions: [
      ...missionSubConditions,
      {
        id: 'sudo_intact',
        label: 'Privilegios sudo de kali operativos',
        met: sudoHealthy,
      },
    ],
    a1Ready: kaliChanged && oldPassRejected,
  };
}

/**
 * Automatically updates Dossier finding statuses when the player completes the
 * corresponding real actions in V1-Terminal, rooms, or the budget calculator.
 */
export function syncFindingsFromState(state: VirtualState): VirtualState {
  const findings = state.findings.map((f) => {
    let status = f.status;
    if (f.id === 2 && state.flags.windowClosed) status = 'corregido';
    if (f.id === 3 && (state.flags.saiInstalled || state.budgetQuiz.section2Solved)) {
      status = state.flags.saiInstalled
        ? 'corregido'
        : status === 'pendiente'
        ? 'auditado'
        : status;
    }
    if (f.id === 4 && state.flags.rj45Disabled) status = 'corregido';
    if (f.id === 5 && state.flags.wifiSegmented) status = 'corregido';
    if (f.id === 6) {
      const checks = getFindingChecklist(state, 6);
      const doneCount = checks.filter((c) => c.done).length;
      if (doneCount === checks.length) {
        status = 'corregido';
      } else if (doneCount > 0) {
        status = 'auditado';
      }
    }
    if (f.id === 9) {
      const srv = inspectNode(state, '/srv/recepcion');
      if (srv && srv.group === 'recepcion' && (srv.mode & 0o777) === 0o770) {
        status = 'corregido';
      }
    }
    if (f.id === 10 && state.budgetQuiz.section3Solved) {
      status = 'auditado';
    }
    if (f.id === 11) {
      const checks = getFindingChecklist(state, 11);
      const doneCount = checks.filter((c) => c.done).length;
      if (doneCount === checks.length) {
        status = 'corregido';
      } else if (doneCount > 0) {
        status = status === 'pendiente' ? 'auditado' : status;
      }
    }
    if (f.id === 12) {
      const fac = inspectNode(state, '/home/kali/fisios/facturas');
      if (fac && (fac.mode & 0o777) === 0o750) {
        status = 'corregido';
      }
    }
    if (f.id === 13) {
      const checks = getFindingChecklist(state, 13);
      const doneCount = checks.filter((c) => c.done).length;
      if (doneCount === checks.length) {
        status = 'corregido';
      } else if (doneCount > 0 || state.flags.ssChecked4486) {
        status = status === 'pendiente' ? 'auditado' : status;
      }
    }
    if (f.id === 14 && state.budgetQuiz.allSolved) {
      status = 'corregido';
    }
    return status === f.status ? f : { ...f, status };
  });

  return { ...state, findings };
}

export function parseEurNumber(raw: string): number {
  const cleaned = raw
    .trim()
    .replace(/€/g, '')
    .replace(/\s+/g, '')
    .replace(/\.(?=\d{3}\b)/g, '')
    .replace(',', '.');
  return Number(cleaned);
}

export interface BudgetFieldCheck {
  ok: boolean;
  hint: string;
}

export type BudgetFieldKey =
  | 'costDay'
  | 'costHour'
  | 'costHalfMorning'
  | 'riskAIncident'
  | 'riskAAnnual'
  | 'riskBIncident'
  | 'riskBAnnual'
  | 'backupIncident'
  | 'backupAnnual'
  | 'backupSavings'
  | 'backupType'
  | 'saiAnnualCost'
  | 'saiType'
  | 'insuranceWithoutBackup'
  | 'insuranceWithBackup'
  | 'selectedBudgetPlan'
  | 'budgetJustification'
  | 'rj45AnnualLoss'
  | 'rj45OptionACost'
  | 'rj45Decision';

export function evaluateBudgetFieldFeedback(
  q: BudgetQuizState
): Record<BudgetFieldKey, BudgetFieldCheck> {
  const E = ECONOMICS_PARAMS;
  const near = (raw: string, expected: number) => {
    if (!raw.trim()) return false;
    const n = parseEurNumber(raw);
    return Number.isFinite(n) && Math.abs(n - expected) <= 0.5;
  };

  return {
    costDay: {
      ok: near(q.costDay, E.costPerDay),
      hint: `Multiplica las ${E.sessionsPerDay} sesiones diarias por ${E.pricePerSession} € cada sesión.`,
    },
    costHour: {
      ok: near(q.costHour, E.costPerHour),
      hint: `Divide la facturación diaria entre las ${E.hoursOpenPerDay} horas de apertura (${E.openRange}).`,
    },
    costHalfMorning: {
      ok: near(q.costHalfMorning, E.costHalfMorning),
      hint: `Si una hora cuesta ${E.costPerHour} €, ¿cuánto cuestan dos horas y media (2,5 h)?`,
    },
    riskAIncident: {
      ok: near(q.riskAIncident, E.riskAIncident),
      hint: `Suma ${E.riskADays} días de parada (5 × coste/día) más ${E.riskATechHours} h de soporte técnico a ${E.techHourlyRate} €/h.`,
    },
    riskAAnnual: {
      ok: near(q.riskAAnnual, E.riskAAnnual),
      hint: `Si ocurre 1 vez cada ${E.riskAFreqYears} años, divide el coste por incidente entre ${E.riskAFreqYears}.`,
    },
    riskBIncident: {
      ok: near(q.riskBIncident, E.riskBIncident),
      hint: `Suma ${E.riskBHours} h de parada (${E.riskBHours} × coste/hora) más ${E.riskBTechHours} h de técnico (${E.techHourlyRate} €/h).`,
    },
    riskBAnnual: {
      ok: near(q.riskBAnnual, E.riskBAnnual),
      hint: `Multiplica el coste de un corte por su frecuencia anual (${E.riskBFreqPerYear} veces al año).`,
    },
    backupIncident: {
      ok: near(q.backupIncident, E.backupResidualIncident),
      hint: `Con copia diaria solo se pierde ${E.backupResidualDays} día de actividad más ${E.backupResidualTechHours} h de restauración a ${E.techHourlyRate} €/h.`,
    },
    backupAnnual: {
      ok: near(q.backupAnnual, E.backupResidualAnnual),
      hint: `Divide el nuevo coste por incidente con copia entre ${E.riskAFreqYears} años.`,
    },
    backupSavings: {
      ok: near(q.backupSavings, E.backupGrossSavings),
      hint: `Resta la nueva ALE con copia a la ALE original de Riesgo A sin copia.`,
    },
    backupType: {
      ok: q.backupType === 'correctiva',
      hint: 'Una copia no evita que entre el ransomware, sino que permite recuperarse tras el golpe: es correctiva.',
    },
    saiAnnualCost: {
      ok: near(q.saiAnnualCost, E.saiAnnualCost),
      hint: `Divide el precio del SAI (${E.saiTotalCost} €) entre sus ${E.saiYears} años de vida útil.`,
    },
    saiType: {
      ok: q.saiType === 'preventiva',
      hint: 'El SAI mantiene la alimentación para impedir la caída brusca antes de que ocurra: es preventiva.',
    },
    insuranceWithoutBackup: {
      ok: near(q.insuranceWithoutBackup, E.insuranceWithoutBackup),
      hint: `Calcula el ${Math.round(E.insuranceResidualShare * 100)} % que no cubre la póliza sobre la ALE de Riesgo A sin copia y suma ${E.insurancePremium} € de prima.`,
    },
    insuranceWithBackup: {
      ok: near(q.insuranceWithBackup, E.insuranceWithBackup),
      hint: `Calcula el ${Math.round(E.insuranceResidualShare * 100)} % residual sobre la ALE de Riesgo A CON copia y suma ${E.insurancePremium} € de prima.`,
    },
    selectedBudgetPlan: {
      ok: q.selectedBudgetPlan === 'backup_only',
      hint: 'Usa el simulador: solo la copia diaria cifrada cabe en 700 € y cubre el mayor riesgo anual y la integridad de historias clínicas.',
    },
    budgetJustification: {
      ok: q.budgetJustification === 'data_health_and_ale',
      hint: 'Recuerda el requisito de Marta: el ciberseguro indemniza dinero, pero no devuelve las historias clínicas ni cumple el RPO exigido.',
    },
    rj45AnnualLoss: {
      ok: near(q.rj45AnnualLoss, E.rj45AnnualLoss),
      hint: `Divide el coste del incidente (${E.rj45Incident.toLocaleString('es-ES')} €) entre ${E.rj45FreqYears} años.`,
    },
    rj45OptionACost: {
      ok: near(q.rj45OptionACost, E.rj45NacAnnualCost),
      hint: `Suma la amortización anual del equipo (${E.rj45NacHardware} € ÷ ${E.rj45NacYears}) y el mantenimiento anual (${E.rj45NacMonthly} € × 12 meses).`,
    },
    rj45Decision: {
      ok: q.rj45Decision === 'disable_port_free',
      hint: 'Compara el coste anual de NAC con la pérdida anual esperada (ALE): nunca inviertas más de lo que cuesta el riesgo si existe una medida gratuita.',
    },
  };
}

export function evaluateBudgetQuiz(q: BudgetQuizState): {
  section1Solved: boolean;
  section2Solved: boolean;
  section3Solved: boolean;
  section4Solved: boolean;
  allSolved: boolean;
} {
  const f = evaluateBudgetFieldFeedback(q);

  const section1Solved = f.costDay.ok && f.costHour.ok && f.costHalfMorning.ok;

  const section2Solved =
    f.riskAIncident.ok &&
    f.riskAAnnual.ok &&
    f.riskBIncident.ok &&
    f.riskBAnnual.ok;

  const section3Solved =
    f.backupIncident.ok &&
    f.backupAnnual.ok &&
    f.backupSavings.ok &&
    f.backupType.ok &&
    f.saiAnnualCost.ok &&
    f.saiType.ok &&
    f.insuranceWithoutBackup.ok &&
    f.insuranceWithBackup.ok;

  const section4Solved =
    f.selectedBudgetPlan.ok &&
    f.budgetJustification.ok &&
    f.rj45AnnualLoss.ok &&
    f.rj45OptionACost.ok &&
    f.rj45Decision.ok;

  return {
    section1Solved,
    section2Solved,
    section3Solved,
    section4Solved,
    allSolved: section1Solved && section2Solved && section3Solved && section4Solved,
  };
}

export type AuthLogFieldKey =
  | 'rootAttempts'
  | 'attackerIp'
  | 'internalUser'
  | 'internalIp';

export interface AuthLogFieldCheck {
  ok: boolean;
  hint: string;
}

const AUTH_LOG_EXPECTED: Record<AuthLogFieldKey, string> = {
  rootAttempts: '12',
  attackerIp: '198.51.100.23',
  internalUser: 'lucia',
  internalIp: '192.168.10.41',
};

export function evaluateAuthLogFieldFeedback(
  quiz: Pick<VirtualState['authLogQuiz'], AuthLogFieldKey>
): Record<AuthLogFieldKey, AuthLogFieldCheck> {
  return {
    rootAttempts: {
      ok: quiz.rootAttempts.trim() === AUTH_LOG_EXPECTED.rootAttempts,
      hint: 'Cuenta las líneas con: grep "Failed password for root" /usr/local/share/fisios-retos/a07/auth.log | wc -l (suma los dos días del ataque).',
    },
    attackerIp: {
      ok: quiz.attackerIp.trim() === AUTH_LOG_EXPECTED.attackerIp,
      hint: 'Fíjate en el campo "from <IP>" dentro de las líneas "Failed password for root": es una IP pública externa, distinta de 192.168.x.x.',
    },
    internalUser: {
      ok:
        quiz.internalUser.trim().toLowerCase() ===
        AUTH_LOG_EXPECTED.internalUser,
      hint: 'Filtra con grep "Accepted password" en auth.log para identificar qué usuario interno falló antes de conseguir acceder.',
    },
    internalIp: {
      ok: quiz.internalIp.trim() === AUTH_LOG_EXPECTED.internalIp,
      hint: 'Revisa el campo "from <IP>" en la línea "Accepted password" de ese usuario interno dentro de la subred de la clínica.',
    },
  };
}

export function evaluateAuthLogQuiz(
  rootAttempts: string,
  attackerIp: string,
  internalUser: string,
  internalIp: string
): {
  validRootAttempts: boolean;
  validAttackerIp: boolean;
  validInternalUser: boolean;
  validInternalIp: boolean;
  solved: boolean;
  errors: string[];
} {
  const fields = evaluateAuthLogFieldFeedback({
    rootAttempts,
    attackerIp,
    internalUser,
    internalIp,
  });
  const validRootAttempts = fields.rootAttempts.ok;
  const validAttackerIp = fields.attackerIp.ok;
  const validInternalUser = fields.internalUser.ok;
  const validInternalIp = fields.internalIp.ok;

  const errors: string[] = [];
  if (!validRootAttempts) {
    errors.push(
      'Número de intentos fallidos contra root incorrecto (cuenta los registros de ambos días con grep y wc -l).'
    );
  }
  if (!validAttackerIp) {
    errors.push(
      'IP atacante externa incorrecta (revisa el campo "from" en los intentos "Failed password for root").'
    );
  }
  if (!validInternalUser) {
    errors.push(
      'Usuario interno con fallos previos antes de entrar: revisa los registros del Nov 28.'
    );
  }
  if (!validInternalIp) {
    errors.push('IP interna del usuario que falló y luego acertó incorrecta.');
  }
  return {
    validRootAttempts,
    validAttackerIp,
    validInternalUser,
    validInternalIp,
    solved: errors.length === 0,
    errors,
  };
}
