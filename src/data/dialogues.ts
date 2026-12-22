import { DialogueCharacterId, RoomId, VirtualState } from '../types/game';
import { getMissionSummary } from '../engine/missions';

export interface DialogueOption {
  id: string;
  label: string;
}

export interface DialogueQuestion {
  id: string;
  prompt: string;
  options: DialogueOption[];
  correctOptionId: string;
  explanation: string;
}

export interface ReviewDialogueDef {
  id: 'lucia-recepcion' | 'elena-almacen' | 'marta-consultas';
  character: DialogueCharacterId;
  speakerName: string;
  speakerRole: string;
  room: RoomId;
  act: 1 | 2 | 3;
  title: string;
  teaser: string;
  intro: string;
  unlockSummary: string;
  isUnlocked: (state: VirtualState) => boolean;
  questions: DialogueQuestion[];
}

export const REVIEW_DIALOGUES: ReviewDialogueDef[] = [
  {
    id: 'lucia-recepcion',
    character: 'lucia',
    speakerName: 'Lucía Fernández',
    speakerRole: 'Recepción · Turno mañana',
    room: 'recepcion',
    act: 1,
    title: 'Repaso Acto 1 · Cuentas, permisos y altas seguras',
    teaser: 'Lucía quiere comprobar 3 criterios de cuentas y permisos',
    intro:
      '«Ya hemos puesto orden en Recepción y en los usuarios. Antes de cerrar el Acto 1, necesito tener claros tres criterios para no volver a cometer errores del pasado.»',
    unlockSummary: 'Se desbloquea al corregir permisos o gestionar cuentas en el Acto 1.',
    isUnlocked: (state) => {
      const sum = getMissionSummary(state);
      return (
        sum.completedIds.has('a1-3-perms') ||
        sum.completedIds.has('a1-4-users-group') ||
        sum.completedIds.has('a1-6-offboard-pablo') ||
        sum.currentAct >= 2
      );
    },
    questions: [
      {
        id: 'lucia-q1-lock',
        prompt:
          '1. Al gestionar la baja de Pablo, ¿por qué conviene bloquear la cuenta (usermod -L) antes de eliminarla (deluser)?',
        options: [
          {
            id: 'a',
            label:
              'Porque deluser falla siempre si la cuenta no se bloquea previamente en Debian/Kali.',
          },
          {
            id: 'b',
            label:
              'Para cortar accesos de inmediato mientras se auditan o reasignan sus ficheros, evitando perder trazabilidad antes del borrado definitivo.',
          },
          {
            id: 'c',
            label:
              'Para comprimir automáticamente su carpeta /home/pablo y enviarla por correo a dirección.',
          },
        ],
        correctOptionId: 'b',
        explanation:
          'Bloquear primero impide nuevos inicios de sesión al instante sin destruir metadatos ni ficheros, dando margen para revisar su documentación y reasignar propiedad antes de dar la baja definitiva.',
      },
      {
        id: 'lucia-q2-777',
        prompt:
          '2. Si una compañera no puede abrir una carpeta clínica, ¿por qué NO debemos resolverlo con chmod 777?',
        options: [
          {
            id: 'a',
            label:
              'Porque permite lectura, escritura y ejecución a cualquier usuario o proceso local, rompiendo el mínimo privilegio y amplificando el impacto de un fallo o malware.',
          },
          {
            id: 'b',
            label:
              'Porque chmod 777 solo funciona en archivos de texto y corrompe los directorios.',
          },
          {
            id: 'c',
            label:
              'Porque bloquea el acceso a root y obliga a reiniciar el servidor srv-fisios.',
          },
        ],
        correctOptionId: 'a',
        explanation:
          'Con 777 cualquier cuenta o proceso comprometido puede leer, alterar o borrar ficheros clínicos. La solución correcta es asignar el grupo adecuado y permisos ajustados (750 o 770).',
      },
      {
        id: 'lucia-q3-expired',
        prompt:
          '3. Al dar de alta a Sara con contraseña inicial caducada (passwd -e), ¿cómo debemos entregársela sin exponer credenciales?',
        options: [
          {
            id: 'a',
            label:
              'Guardándola en /srv/recepcion/claves.txt para que Sara pueda consultarla cuando quiera.',
          },
          {
            id: 'b',
            label:
              'Pegándola en un pósit en el monitor de su consulta hasta que la memorice.',
          },
          {
            id: 'c',
            label:
              'Entregándola en mano o por canal privado efímero fuera del servidor; al estar caducada, el sistema le obligará a elegir una clave personal en el primer acceso.',
          },
        ],
        correctOptionId: 'c',
        explanation:
          'Nunca se dejan contraseñas en ficheros del servidor ni en notas visibles. La entrega fuera de banda combinada con passwd -e garantiza que solo Sara conozca su clave definitiva.',
      },
    ],
  },
  {
    id: 'elena-almacen',
    character: 'elena',
    speakerName: 'Elena Castro',
    speakerRole: 'Administración · Teletrabajo',
    room: 'almacen',
    act: 2,
    title: 'Repaso Acto 2 · Superficie expuesta y servicios',
    teaser: 'Elena tiene 2 dudas técnicas sobre nmap y la agenda web',
    intro:
      '«Estuve revisando contigo los puertos abiertos de srv-fisios. Antes de plantear el acceso remoto de los viernes, quiero validar qué implican los resultados de nmap.»',
    unlockSummary: 'Se desbloquea al investigar los logs o los servicios/puertos en el Acto 2.',
    isUnlocked: (state) => {
      const sum = getMissionSummary(state);
      return (
        sum.completedIds.has('a2-3-auth-log') ||
        sum.completedIds.has('a2-4-network-4486') ||
        sum.completedIds.has('a2-5-ssh-nmap') ||
        sum.currentAct >= 3
      );
    },
    questions: [
      {
        id: 'elena-q1-nmap-sv',
        prompt:
          '1. ¿Qué riesgo concreto abre que nmap -sV revele la versión exacta de OpenSSH expuesta en el puerto 22?',
        options: [
          {
            id: 'a',
            label:
              'Ninguno: el banner de versión es obligatorio para que funcione el cifrado SSH y no aporta información útil.',
          },
          {
            id: 'b',
            label:
              'Permite a un atacante correlacionar la versión exacta con vulnerabilidades públicas (CVEs) y elegir exploits dirigidos con mínimo ruido.',
          },
          {
            id: 'c',
            label:
              'Envía directamente el archivo /etc/shadow al equipo que ejecuta el escaneo.',
          },
        ],
        correctOptionId: 'b',
        explanation:
          'Conocer producto, versión y distribución acorta la fase de reconocimiento del atacante para buscar CVEs aplicables. Por eso cerramos servicios innecesarios y mantenemos los activos actualizados.',
      },
      {
        id: 'elena-q2-simplehttp',
        prompt:
          '2. El puerto 4486 ejecuta Python SimpleHTTPServer (http.server). ¿Por qué NO es válido para una agenda clínica en producción?',
        options: [
          {
            id: 'a',
            label:
              'Porque carece de TLS/HTTPS, autenticación, control de concurrencia y endurecimiento de seguridad; está pensado solo para pruebas locales.',
          },
          {
            id: 'b',
            label:
              'Porque Python no puede abrir puertos por encima del 1024 en sistemas Linux.',
          },
          {
            id: 'c',
            label:
              'Porque consume toda la memoria RAM de srv-fisios en menos de 5 minutos.',
          },
        ],
        correctOptionId: 'a',
        explanation:
          'El módulo http.server de Python advierte explícitamente que no debe usarse en producción: no cifra tráfico, no implementa controles de acceso ni protege frente a abusos o concurrencia real.',
      },
    ],
  },
  {
    id: 'marta-consultas',
    character: 'marta',
    speakerName: 'Marta Domínguez',
    speakerRole: 'Directora · Clínica Fisios',
    room: 'consultas',
    act: 3,
    title: 'Repaso Acto 3 · El pendrive de historias clínicas',
    teaser: 'Marta consulta cómo proteger el USB si sale de la clínica',
    intro:
      '«Me llevo los viernes las historias clínicas en este USB por si pasa algo en la clínica. Dime con criterio técnico qué lo protege de verdad si se me cae en el autobús.»',
    unlockSummary:
      'Se desbloquea al llegar al Acto 3 o al inspeccionar el portátil con USB en Consultas.',
    isUnlocked: (state) => {
      const sum = getMissionSummary(state);
      return (
        sum.currentAct >= 3 ||
        state.inspectedHotspots.includes('portatil_usb') ||
        state.budgetQuiz.section1Solved
      );
    },
    questions: [
      {
        id: 'marta-q1-fat32',
        prompt:
          '1. Si el USB con historias clínicas sale de la clínica formateado en FAT32, ¿lo protegen los permisos de archivos?',
        options: [
          {
            id: 'a',
            label:
              'Sí, porque Linux recuerda el chmod 640 original aunque se copie a FAT32.',
          },
          {
            id: 'b',
            label:
              'No: FAT32 no soporta permisos de usuario ni ACLs; cualquiera que lo conecte en otro equipo podrá leer todos los archivos.',
          },
          {
            id: 'c',
            label:
              'Sí, siempre que la carpeta lleve un punto delante para quedar oculta.',
          },
        ],
        correctOptionId: 'b',
        explanation:
          'FAT32 carece de soporte nativo de permisos POSIX/NTFS. Un archivo copiado ahí queda completamente legible para cualquiera que encuentre el pendrive.',
      },
      {
        id: 'marta-q2-ext4',
        prompt:
          '2. ¿Y si formateáramos ese mismo USB en ext4 y pusiéramos los ficheros en modo 600 solo para Marta?',
        options: [
          {
            id: 'a',
            label:
              'Tampoco protege fuera de la clínica: quien tenga acceso físico al USB puede montarlo como root en su propio equipo y leer los bloques sin restricciones.',
          },
          {
            id: 'b',
            label:
              'Sí, porque ext4 cifra automáticamente todos los archivos con permiso 600.',
          },
          {
            id: 'c',
            label:
              'Sí, porque Windows no puede leer ext4 y nadie usa Linux fuera de la clínica.',
          },
        ],
        correctOptionId: 'a',
        explanation:
          'Los permisos del sistema de archivos solo los aplica un sistema operativo que tú controlas. Con acceso físico al medio extraíble, un atacante con privilegios en su máquina lee ext4 sin obstáculo.',
      },
      {
        id: 'marta-q3-encryption',
        prompt:
          '3. Entonces, ¿qué medida técnica protege realmente las historias clínicas si un soporte o copia sale de la clínica?',
        options: [
          {
            id: 'a',
            label: 'Comprimir la carpeta en un .zip normal sin contraseña y renombrarla a "fotos".',
          },
          {
            id: 'b',
            label:
              'Cifrado fuerte en reposo (p. ej. LUKS/BitLocker o copia cifrada extremo a extremo con clave robusta), idealmente dentro de copias diarias automatizadas.',
          },
          {
            id: 'c',
            label:
              'Cambiar la extensión .txt a .bin para que no se abra con el Bloc de notas.',
          },
        ],
        correctOptionId: 'b',
        explanation:
          'Solo el cifrado fuerte protege la confidencialidad frente a pérdida o robo físico (y además exige cumplir RGPD para datos de salud). Las copias diarias cifradas eliminan además el riesgo del USB manual semanal.',
      },
    ],
  },
];

export function getDialogueById(id: string): ReviewDialogueDef | undefined {
  return REVIEW_DIALOGUES.find((d) => d.id === id);
}

export function getDialogueStats(state: VirtualState): {
  correctAnswers: number;
  totalQuestions: number;
  completedDialogues: number;
  totalDialogues: number;
} {
  let correctAnswers = 0;
  let totalQuestions = 0;
  let completedDialogues = 0;

  for (const d of REVIEW_DIALOGUES) {
    totalQuestions += d.questions.length;
    const prog = state.dialogueProgress?.[d.id];
    if (prog) {
      correctAnswers += prog.correctCount;
      if (prog.completed) completedDialogues++;
    }
  }

  return {
    correctAnswers,
    totalQuestions,
    completedDialogues,
    totalDialogues: REVIEW_DIALOGUES.length,
  };
}

/**
 * Computes the overall 0-100 Índice de Auditoría combining:
 * - Campaign required missions (55 pts)
 * - Dossier findings audited/fixed (20 pts)
 * - Technical review dialogues correct answers (25 pts)
 */
export function computeAuditIndex(state: VirtualState): number {
  const missionSummary = getMissionSummary(state);
  const missionPts =
    missionSummary.requiredTotal > 0
      ? (missionSummary.requiredDone / missionSummary.requiredTotal) * 55
      : 0;

  const totalFindings = state.findings.length || 14;
  const findingScore = state.findings.reduce((acc, f) => {
    if (f.status === 'corregido') return acc + 1;
    if (f.status === 'auditado') return acc + 0.65;
    return acc;
  }, 0);
  const findingPts = (findingScore / totalFindings) * 20;

  const dStats = getDialogueStats(state);
  const dialoguePts =
    dStats.totalQuestions > 0
      ? (dStats.correctAnswers / dStats.totalQuestions) * 25
      : 0;

  return Math.min(100, Math.round(missionPts + findingPts + dialoguePts));
}

export function getPendingRoomDialogue(
  state: VirtualState,
  room: RoomId
): ReviewDialogueDef | null {
  for (const d of REVIEW_DIALOGUES) {
    if (d.room !== room) continue;
    const prog = state.dialogueProgress?.[d.id];
    if (d.isUnlocked(state) && !prog?.completed) {
      return d;
    }
  }
  return null;
}
