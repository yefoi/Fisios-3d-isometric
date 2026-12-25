import { BANDIT_LEVELS } from '../../data/banditLevels';
import { StageContext, StageOutcome } from './types';

export const MAN_PAGES: Record<string, string> = {
  ls: `LS(1)                    Manual de usuario Fisios                    LS(1)

NOMBRE
       ls - listar contenido de directorios

SINOPSIS
       ls [OPCIÓN]... [ARCHIVO]...

OPCIONES CLAVE
       -a     No ocultar entradas que empiezan por .
       -d     Listar los propios directorios, no su contenido
       -h     Con -l, mostrar tamaños legibles (K, M, G)
       -l     Usar formato de listado largo (permisos, dueño, grupo, tamaño)
       -R     Listar subdirectorios de forma recursiva

EJEMPLOS
       ls -la ~/fisios
       ls -ld /srv/recepcion`,

  stat: `STAT(1)                  Manual de usuario Fisios                  STAT(1)

NOMBRE
       stat - mostrar metadatos detallados de archivos o directorios

SINOPSIS
       stat ARCHIVO...

MUESTRA
       Tamaño en bytes, tipo (fichero regular o directorio), modo en octal
       y simbólico (ej. 0750/drwxr-x---), UID/GID y fecha de modificación.

EJEMPLO
       stat /srv/recepcion ~/fisios/pacientes/paciente-001.txt`,

  find: `FIND(1)                  Manual de usuario Fisios                  FIND(1)

NOMBRE
       find - buscar archivos y directorios en una jerarquía

SINOPSIS
       find [RUTA] [-name PATRÓN] [-iname PATRÓN] [-type f|d] [-maxdepth N]

OPCIONES CLAVE
       -name PATRÓN   Coincide por nombre exacto o comodín (*, ?)
       -iname PATRÓN  Igual que -name sin distinguir mayúsculas/minúsculas
       -type f | d    Filtra solo ficheros regulares (f) o directorios (d)
       -maxdepth N    Limita la profundidad de búsqueda

EJEMPLOS
       find ~/fisios -type f -name "*.txt"
       find /var/fisios-reto -name "*.conf"`,

  chmod: `CHMOD(1)                 Manual de usuario Fisios                 CHMOD(1)

NOMBRE
       chmod - cambiar los bits de modo (permisos POSIX) de archivos

SINOPSIS
       chmod [-R] [MODO-OCTAL | MODO-SIMBÓLICO] ARCHIVO...

MODO OCTAL (3 dígitos: dueño, grupo, otros)
       4 = lectura (r), 2 = escritura (w), 1 = ejecución/travesía (x)
       750 -> rwxr-x---   |   770 -> rwxrwx---   |   640 -> rw-r-----

MODO SIMBÓLICO
       [u|g|o|a][+|-|=][r|w|x]
       Ejemplo: chmod u=rw,g=r,o= ~/fisios/pacientes/paciente-001.txt`,

  chown: `CHOWN(1)                 Manual de administración                 CHOWN(1)

NOMBRE
       chown - cambiar el propietario y/o grupo de archivos y directorios

SINOPSIS
       sudo chown [-R] [DUEÑO][:GRUPO] ARCHIVO...

OPCIONES CLAVE
       -R     Aplicar recursivamente a todo el árbol de subdirectorios

EJEMPLOS
       sudo chown root:recepcion /srv/recepcion
       sudo chown -R lucia:recepcion /srv/recepcion`,

  adduser: `ADDUSER(8)               Manual de administración               ADDUSER(8)

NOMBRE
       adduser - crear usuarios o añadir un usuario existente a un grupo

SINOPSIS
       sudo adduser <usuario>
       sudo adduser <usuario> <grupo>

NOTAS
       Crea el directorio /home/<usuario> con permisos 750 y solicita
       contraseña y nombre completo de forma interactiva.`,

  useradd: `USERADD(8)               Manual de administración               USERADD(8)

NOMBRE
       useradd - crear una cuenta de usuario de bajo nivel

SINOPSIS
       sudo useradd [-m] [-c "Nombre completo"] [-G g1,g2] [-s /bin/bash] <usuario>

OPCIONES CLAVE
       -m           Crear el directorio personal /home/<usuario>
       -c COMENT.   Descripción / nombre completo en /etc/passwd
       -G GRUPOS    Lista de grupos suplementarios separados por comas
       -s SHELL     Intérprete por defecto (ej. /bin/bash)`,

  usermod: `USERMOD(8)               Manual de administración               USERMOD(8)

NOMBRE
       usermod - modificar atributos, grupos o bloqueo de una cuenta

SINOPSIS
       sudo usermod [-aG grupos | -G grupos | -L | -U] <usuario>

OPCIONES CLAVE
       -aG GRUPOS   Añadir a grupos sin perder los actuales (RECOMENDADO)
       -G GRUPOS    Reemplazar TODOS los grupos suplementarios (¡cuidado con sudo!)
       -L           Bloquear contraseña de la cuenta (recomendado antes de borrar)
       -U           Desbloquear cuenta`,

  deluser: `DELUSER(8)               Manual de administración               DELUSER(8)

NOMBRE
       deluser / userdel - eliminar una cuenta de usuario del sistema

SINOPSIS
       sudo deluser <usuario>
       sudo userdel [-r] <usuario>

NOTAS
       Sin -r, /home/<usuario> y sus ficheros se conservan con UID/GID
       numéricos (huérfanos) para preservar evidencia o auditoría.`,

  userdel: `USERDEL(8)               Manual de administración               USERDEL(8)

NOMBRE
       userdel - eliminar una cuenta de usuario (alias compatible con deluser)

SINOPSIS
       sudo userdel [-r] <usuario>

OPCIONES CLAVE
       -r     Eliminar también el directorio personal /home/<usuario>

EJEMPLO
       sudo userdel pablo`,

  addgroup: `ADDGROUP(8)              Manual de administración              ADDGROUP(8)

NOMBRE
       addgroup / groupadd - crear un nuevo grupo del sistema

SINOPSIS
       sudo addgroup <grupo>
       sudo groupadd [-g GID] <grupo>

EJEMPLO
       sudo addgroup recepcion`,

  groupadd: `GROUPADD(8)              Manual de administración              GROUPADD(8)

NOMBRE
       groupadd - crear un nuevo grupo en /etc/group

SINOPSIS
       sudo groupadd [-g GID] <grupo>

EJEMPLO
       sudo groupadd recepcion`,

  delgroup: `DELGROUP(8)              Manual de administración              DELGROUP(8)

NOMBRE
       delgroup - eliminar un grupo del sistema

SINOPSIS
       sudo delgroup <grupo>

NOTAS
       No permite borrar grupos protegidos (root, sudo) ni grupos primarios
       de usuarios todavía activos.`,

  passwd: `PASSWD(1)                Manual de administración                PASSWD(1)

NOMBRE
       passwd - cambiar la contraseña o política de caducidad de un usuario

SINOPSIS
       passwd [usuario]
       sudo passwd -e <usuario>
       passwd -S [usuario]

OPCIONES CLAVE
       -e     Caducar la contraseña: en el próximo inicio con su - <usuario>
              el sistema obligará a cambiarla antes de abrir sesión
       -S     Consultar estado (P = activa, L = bloqueada) y fecha de cambio`,

  su: `SU(1)                    Manual de administración                    SU(1)

NOMBRE
       su - cambiar de identidad de usuario (switch user)

SINOPSIS
       su [-] <usuario>

NOTAS
       Con "-" (o "-l") abre sesión de login cambiando al directorio home
       del usuario destino. Si la contraseña está caducada (passwd -e),
       exigirá el cambio obligatorio antes de entrar.`,

  sudo: `SUDO(8)                  Manual de administración                  SUDO(8)

NOMBRE
       sudo - ejecutar un comando como root u otro usuario autorizado

SINOPSIS
       sudo [-l | -i | -u usuario] <comando>

OPCIONES CLAVE
       -l           Listar privilegios concedidos al usuario actual
       -i           Abrir shell interactiva como root
       -u USUARIO   Ejecutar el comando como otro usuario concreto`,

  ss: `SS(8)                    Manual de administración                 SS(8)

NOMBRE
       ss - utilidad para investigar sockets de red

SINOPSIS
       ss [OPCIONES]

OPCIONES CLAVE
       -t     Mostrar sockets TCP
       -u     Mostrar sockets UDP
       -l     Mostrar solo sockets en escucha (LISTEN)
       -n     No resolver nombres de servicio (mostrar puertos numéricos)
       -p     Mostrar el proceso y PID que usa el socket (requiere sudo para procesos de root)

EJEMPLO
       sudo ss -tlnp | grep 4486`,

  nmap: `NMAP(1)                  Manual de auditoría de red              NMAP(1)

NOMBRE
       nmap - herramienta de exploración de red y auditoría de puertos

AVISO LEGAL
       Solo está permitido escanear equipos propios o autorizados (127.0.0.1 / V1).

OPCIONES CLAVE
       nmap 127.0.0.1                Escanea los 1000 puertos TCP más comunes
       nmap -p- 127.0.0.1            Escanea los 65535 puertos TCP completos
       nmap -sV -p 22,4486 127.0.0.1 Detecta servicio y versión real en puertos`,

  ip: `IP(8)                    Manual de red Fisios                        IP(8)

NOMBRE
       ip - mostrar direcciones IP, interfaces y tabla de rutas

SINOPSIS
       ip a | ip -br a | ip r

EJEMPLOS
       ip -br a   Resumen compacto de interfaces y direcciones IPv4/IPv6
       ip r       Tabla de enrutamiento y puerta de enlace por defecto`,

  ping: `PING(8)                  Manual de red Fisios                      PING(8)

NOMBRE
       ping - comprobar conectividad ICMP con un equipo

SINOPSIS
       ping -c <cantidad> <destino>

EJEMPLOS
       ping -c 3 192.168.10.1
       ping -c 2 127.0.0.1`,

  nc: `NC(1)                    Manual de red Fisios                        NC(1)

NOMBRE
       nc - conectar directamente a un puerto TCP local para leer su banner

SINOPSIS
       nc <host> <puerto>

EJEMPLO
       nc 127.0.0.1 30012`,

  curl: `CURL(1)                  Manual de red Fisios                      CURL(1)

NOMBRE
       curl - consultar servicios HTTP locales desde terminal

SINOPSIS
       curl http://127.0.0.1:<puerto>

EJEMPLO
       curl http://127.0.0.1:4486`,

  systemctl: `SYSTEMCTL(1)             Control de servicios systemd        SYSTEMCTL(1)

NOMBRE
       systemctl - inspeccionar y controlar el gestor de servicios systemd

SUBCOMANDOS
       status <unidad|PID>   Muestra estado, PID y registros recientes
       start <unidad>        Arranca el servicio (requiere sudo)
       stop <unidad>         Detiene el servicio (requiere sudo)
       enable <unidad>       Habilita el arranque automático al iniciar el equipo
       disable <unidad>      Deshabilita el arranque automático
       is-enabled <unidad>   Consulta si arranca automáticamente`,

  journalctl: `JOURNALCTL(1)            Consulta de bitácora del sistema    JOURNALCTL(1)

NOMBRE
       journalctl - consultar el diario de eventos de systemd

OPCIONES CLAVE
       -b             Mostrar entradas del arranque actual
       -f             Seguir entradas nuevas en tiempo real (salir con Ctrl+C)
       -n <N>         Limitar salida a las últimas N líneas
       -u <unidad>    Filtrar por unidad/servicio (ej. fisios-arranque, ssh, su)
       --since today  Mostrar solo entradas registradas hoy

EJEMPLOS
       journalctl -b | grep -e "FAILED" -e "authentication failure" | wc -l
       journalctl -f  (ideal en Terminal A mientras ejecutas comandos en Terminal B)`,

  ps: `PS(1)                    Manual de administración                    PS(1)

NOMBRE
       ps - listar procesos activos del sistema

SINOPSIS
       ps [aux | -ef]

EJEMPLOS
       ps aux | grep python3
       ps -ef`,

  history: `HISTORY(1)               Manual de usuario Fisios               HISTORY(1)

NOMBRE
       history - mostrar el historial de comandos ejecutados en la sesión

SINOPSIS
       history [N]

EJEMPLOS
       history
       history 10`,

  grep: `GREP(1)                  Manual de usuario Fisios                  GREP(1)

NOMBRE
       grep - filtrar líneas que coinciden con un patrón

SINOPSIS
       grep [-i] [-w] [-c] [-v] [-E] [-e PATRÓN]... [ARCHIVO...]

EJEMPLO
       grep -i "failed" /var/log/auth.log | wc -l`,

  sort: `SORT(1)                  Manual de usuario Fisios                  SORT(1)

NOMBRE
       sort - ordenar líneas de texto

SINOPSIS
       sort [-r] [-n] [-u] [-f] [ARCHIVO...]

OPCIONES CLAVE
       -r     Orden inverso (descendente)
       -n     Orden numérico
       -u     Eliminar líneas duplicadas
       -f     Ignorar mayúsculas/minúsculas`,

  uniq: `UNIQ(1)                  Manual de usuario Fisios                  UNIQ(1)

NOMBRE
       uniq - filtrar o contar líneas adyacentes repetidas (suele ir tras sort)

SINOPSIS
       uniq [-c] [-d] [-u] [-i] [ARCHIVO]

OPCIONES CLAVE
       -c     Prefijar cada línea con el número de repeticiones
       -d     Mostrar solo líneas duplicadas
       -u     Mostrar solo líneas únicas`,

  cut: `CUT(1)                   Manual de usuario Fisios                   CUT(1)

NOMBRE
       cut - extraer campos o columnas de cada línea

SINOPSIS
       cut -d <DELIM> -f <CAMPOS> [ARCHIVO...]
       cut -c <RANGO> [ARCHIVO...]

EJEMPLOS
       cut -d: -f1 /etc/passwd | sort
       cut -d" " -f1-3 /var/log/auth.log | head -5`,

  ssh: `SSH(1)                   Manual de red Fisios                       SSH(1)

NOMBRE
       ssh - cliente de conexión remota cifrada (OpenSSH)

SINOPSIS
       ssh [-p PUERTO] [USUARIO@]127.0.0.1

NOTAS
       Requiere que el servicio ssh esté activo (sudo systemctl start ssh) y
       que el puerto 22 no esté bloqueado por UFW. Los intentos de acceso se
       registran en tiempo real en journalctl -u sshd.`,

  ufw: `UFW(8)                   Manual de cortafuegos Fisios               UFW(8)

NOMBRE
       ufw - cortafuegos simplificado (Uncomplicated Firewall)

SINOPSIS
       sudo ufw status [verbose | numbered]
       sudo ufw enable | disable | reset
       sudo ufw allow <puerto[/proto] | servicio>
       sudo ufw deny <puerto[/proto] | servicio>
       sudo ufw delete <número>

EJEMPLOS
       sudo ufw enable
       sudo ufw deny 22/tcp
       sudo ufw status numbered`,

  tar: `TAR(1)                   Manual de copias Fisios                    TAR(1)

NOMBRE
       tar - empaquetar y comprimir archivos o directorios

SINOPSIS
       tar -czf <archivo.tar.gz> <rutas...>    Crear paquete comprimido
       tar -tzf <archivo.tar.gz>               Listar contenido del paquete
       tar -xzf <archivo.tar.gz> [-C dir]      Extraer contenido

EJEMPLO
       tar -czf ~/backup-fisios.tar.gz ~/fisios`,

  gpg: `GPG(1)                   Manual de cifrado Fisios                   GPG(1)

NOMBRE
       gpg - cifrar y descifrar archivos con cifrado simétrico AES256

SINOPSIS
       gpg -c [--passphrase CLAVE] [-o SALIDA] <archivo>
       gpg -d [--passphrase CLAVE] [-o SALIDA] <archivo.gpg>

EJEMPLO
       gpg -c ~/backup-fisios.tar.gz
       gpg -d -o ~/restaurado.tar.gz ~/backup-fisios.tar.gz.gpg`,

  openssl: `OPENSSL(1)               Manual de cifrado Fisios               OPENSSL(1)

NOMBRE
       openssl - cifrado simétrico AES-256-CBC y resúmenes SHA-256

SINOPSIS
       openssl enc -aes-256-cbc -in <entrada> -out <salida> -pass pass:<clave>
       openssl enc -aes-256-cbc -d -in <cifrado> -out <salida> -pass pass:<clave>
       openssl dgst -sha256 <archivo>

EJEMPLO
       openssl enc -aes-256-cbc -in backup.tar.gz -out backup.enc -pass pass:Fisios2026!`,
};

export interface CheatsheetEntry {
  cmd: string;
  category: 'Sistema' | 'Texto' | 'Usuarios' | 'Servicios' | 'Red' | 'Cifrado';
  syntax: string;
  summary: string;
}

export const CHEATSHEET_CATALOG: CheatsheetEntry[] = [
  { cmd: 'whoami', category: 'Sistema', syntax: 'whoami', summary: 'Muestra tu usuario activo actual' },
  { cmd: 'hostname', category: 'Sistema', syntax: 'hostname', summary: 'Muestra el nombre del equipo' },
  { cmd: 'id', category: 'Usuarios', syntax: 'id [usuario]', summary: 'Muestra UID, GID y grupos de un usuario' },
  { cmd: 'groups', category: 'Usuarios', syntax: 'groups [usuario]', summary: 'Lista los grupos a los que pertenece un usuario' },
  { cmd: 'pwd', category: 'Sistema', syntax: 'pwd', summary: 'Ruta absoluta del directorio actual' },
  { cmd: 'cd', category: 'Sistema', syntax: 'cd <ruta>', summary: 'Cambiar de directorio' },
  { cmd: 'ls', category: 'Sistema', syntax: 'ls -la [ruta]', summary: 'Lista archivos, permisos, dueño y grupo' },
  { cmd: 'stat', category: 'Sistema', syntax: 'stat <ruta>', summary: 'Muestra permisos octales y metadatos exactos' },
  { cmd: 'find', category: 'Sistema', syntax: 'find <ruta> -name "*.txt"', summary: 'Busca archivos por nombre o tipo (-type f|d)' },
  { cmd: 'mkdir', category: 'Sistema', syntax: 'mkdir -p <dir>', summary: 'Crea directorios (y padres con -p)' },
  { cmd: 'touch', category: 'Sistema', syntax: 'touch <archivo>', summary: 'Crea un archivo vacío o actualiza su fecha' },
  { cmd: 'cat', category: 'Sistema', syntax: 'cat <archivo>', summary: 'Muestra el contenido completo de un archivo' },
  { cmd: 'head', category: 'Texto', syntax: 'head -n 10 <archivo>', summary: 'Muestra las primeras líneas' },
  { cmd: 'tail', category: 'Texto', syntax: 'tail -n 10 <archivo>', summary: 'Muestra las últimas líneas' },
  { cmd: 'less', category: 'Sistema', syntax: 'less <archivo>', summary: 'Visor paginado con búsqueda (/ texto)' },
  { cmd: 'nano', category: 'Sistema', syntax: 'nano <archivo>', summary: 'Editor de texto en terminal' },
  { cmd: 'cp', category: 'Sistema', syntax: 'cp [-r] <origen> <dest>', summary: 'Copia archivos o directorios' },
  { cmd: 'mv', category: 'Sistema', syntax: 'mv <origen> <dest>', summary: 'Mueve o renombra archivos' },
  { cmd: 'rm', category: 'Sistema', syntax: 'rm [-r] <ruta>', summary: 'Elimina archivos o directorios' },
  { cmd: 'echo', category: 'Texto', syntax: 'echo "texto" > archivo', summary: 'Imprime texto (útil con > o >>)' },
  { cmd: 'grep', category: 'Texto', syntax: 'grep -i "patrón" <archivo>', summary: 'Filtra líneas coincidentes (-c cuenta, -v invierte)' },
  { cmd: 'sort', category: 'Texto', syntax: 'sort [-r|-n|-u]', summary: 'Ordena líneas alfabética o numéricamente' },
  { cmd: 'uniq', category: 'Texto', syntax: 'uniq -c', summary: 'Agrupa y cuenta líneas repetidas adyacentes' },
  { cmd: 'cut', category: 'Texto', syntax: 'cut -d: -f1 /etc/passwd', summary: 'Extrae columnas delimitadas' },
  { cmd: 'wc', category: 'Texto', syntax: 'wc -l', summary: 'Cuenta líneas (-l), palabras o bytes' },
  { cmd: 'sha256sum', category: 'Cifrado', syntax: 'sha256sum <archivo>', summary: 'Calcula la huella criptográfica SHA-256' },
  { cmd: 'tar', category: 'Cifrado', syntax: 'tar -czf copia.tar.gz <dir>', summary: 'Empaqueta (-c), lista (-t) o extrae (-x) copias' },
  { cmd: 'gpg', category: 'Cifrado', syntax: 'gpg -c <archivo>', summary: 'Cifra (-c) o descifra (-d) archivos con AES256' },
  { cmd: 'openssl', category: 'Cifrado', syntax: 'openssl enc -aes-256-cbc -in a -out b -pass pass:X', summary: 'Cifra/descifra copias con AES-256-CBC' },
  { cmd: 'chmod', category: 'Usuarios', syntax: 'chmod 750 <ruta>', summary: 'Cambia permisos POSIX (octal o simbólico)' },
  { cmd: 'chown', category: 'Usuarios', syntax: 'sudo chown dueño:grupo <ruta>', summary: 'Cambia propietario y grupo' },
  { cmd: 'passwd', category: 'Usuarios', syntax: 'passwd | sudo passwd -e <usr>', summary: 'Cambia contraseña o fuerza caducidad (-e)' },
  { cmd: 'adduser', category: 'Usuarios', syntax: 'sudo adduser <usuario>', summary: 'Crea un usuario nuevo con su /home' },
  { cmd: 'addgroup', category: 'Usuarios', syntax: 'sudo addgroup <grupo>', summary: 'Crea un grupo del sistema' },
  { cmd: 'groupadd', category: 'Usuarios', syntax: 'sudo groupadd <grupo>', summary: 'Crea un grupo en /etc/group' },
  { cmd: 'delgroup', category: 'Usuarios', syntax: 'sudo delgroup <grupo>', summary: 'Elimina un grupo sin uso' },
  { cmd: 'useradd', category: 'Usuarios', syntax: 'sudo useradd -m <usuario>', summary: 'Crea usuario con opciones de bajo nivel' },
  { cmd: 'usermod', category: 'Usuarios', syntax: 'sudo usermod -aG <grp> <usr>', summary: 'Añade a grupo (-aG) o bloquea cuenta (-L)' },
  { cmd: 'deluser', category: 'Usuarios', syntax: 'sudo deluser <usuario>', summary: 'Elimina cuenta conservando /home' },
  { cmd: 'userdel', category: 'Usuarios', syntax: 'sudo userdel [-r] <usuario>', summary: 'Elimina cuenta (y /home con -r)' },
  { cmd: 'su', category: 'Usuarios', syntax: 'su - <usuario>', summary: 'Cambia a otra cuenta con sesión de login' },
  { cmd: 'sudo', category: 'Usuarios', syntax: 'sudo <comando>', summary: 'Ejecuta un comando con privilegios de root' },
  { cmd: 'systemctl', category: 'Servicios', syntax: 'sudo systemctl status|start|stop <svc>', summary: 'Gestiona servicios de systemd' },
  { cmd: 'journalctl', category: 'Servicios', syntax: 'journalctl -b | journalctl -f', summary: 'Consulta o sigue en vivo los registros del sistema' },
  { cmd: 'ps', category: 'Servicios', syntax: 'ps aux', summary: 'Lista procesos en ejecución y sus PID' },
  { cmd: 'history', category: 'Sistema', syntax: 'history [N]', summary: 'Muestra los últimos comandos ejecutados' },
  { cmd: 'ip', category: 'Red', syntax: 'ip -br a | ip r', summary: 'Consulta interfaces, IPs y tabla de rutas' },
  { cmd: 'ping', category: 'Red', syntax: 'ping -c 3 <host>', summary: 'Comprueba conectividad ICMP' },
  { cmd: 'ss', category: 'Red', syntax: 'sudo ss -tlnp', summary: 'Muestra puertos TCP en escucha y su proceso' },
  { cmd: 'nmap', category: 'Red', syntax: 'nmap -p- 127.0.0.1', summary: 'Escanea puertos y detecta versiones (-sV)' },
  { cmd: 'ufw', category: 'Red', syntax: 'sudo ufw status | enable | deny 22', summary: 'Gestiona reglas del cortafuegos local' },
  { cmd: 'ssh', category: 'Red', syntax: 'ssh usuario@127.0.0.1', summary: 'Inicia sesión remota cifrada contra SSH' },
  { cmd: 'nc', category: 'Red', syntax: 'nc 127.0.0.1 <puerto>', summary: 'Conecta a un puerto TCP para inspeccionar banners' },
  { cmd: 'curl', category: 'Red', syntax: 'curl http://127.0.0.1:<puerto>', summary: 'Consulta respuestas HTTP locales' },
  { cmd: 'man', category: 'Sistema', syntax: 'man <comando>', summary: 'Abre la página de manual del comando' },
  { cmd: 'lsblk', category: 'Sistema', syntax: 'lsblk', summary: 'Muestra discos y particiones del sistema' },
  { cmd: 'df', category: 'Sistema', syntax: 'df -h', summary: 'Muestra espacio libre en sistemas de archivos' },
  { cmd: 'shutdown', category: 'Servicios', syntax: 'sudo shutdown now', summary: 'Apaga de forma segura el sistema' },
  { cmd: 'nivel', category: 'Sistema', syntax: 'nivel', summary: 'Instrucciones del Reto Local (8 niveles)' },
];

export function handleHelpCommand(ctx: StageContext): StageOutcome | null {
  const { cmd, args, state, actingUser } = ctx;

  switch (cmd) {
    case 'clear':
      return { clear: true };

    case 'help':
      return {
        output: [
          'Comandos disponibles en V1-Terminal (Fisios · Auditoría N0):',
          '  Sistema:    whoami, hostname, id, groups, pwd, cd, ls, stat, find, mkdir, touch,',
          '              echo, cat, head, tail, less, cp, mv, rm, nano, man, lsblk, df,',
          '              ps, history, clear, exit',
          '  Texto:      grep, sort, uniq, cut, wc',
          '  Cifrado:    tar (-czf/-tzf/-xzf), gpg (-c/-d), openssl (enc/dgst), sha256sum',
          '  Usuarios:   chmod, chown, adduser, addgroup, groupadd, delgroup, useradd, usermod,',
          '              deluser, userdel, passwd, su, sudo',
          '  Servicios:  systemctl, journalctl (-f en vivo), shutdown now',
          '  Red:        ip a, ip -br a, ip r, ping -c <n>, ss -tlnp, nmap, ufw, ssh, nc, curl',
          '  Reto Local: nivel (instrucciones), su - nivel0 (clave: nivel0 · 8 niveles tipo Bandit)',
          '  Atajos:     Ctrl+C (cancelar), Ctrl+L (limpiar), Tab (autocompletar), Chuleta en cabecera.',
        ].join('\n'),
      };

    case 'man': {
      const topic = args[0];
      const available = Object.keys(MAN_PAGES).sort().join(', ');
      if (!topic) {
        return {
          output: `¿Qué página de manual quieres consultar? Disponibles: ${available}`,
          exitCode: 1,
        };
      }
      if (MAN_PAGES[topic]) {
        return { output: MAN_PAGES[topic] };
      }
      return {
        output: `No hay entrada de manual para '${topic}'. Prueba: man ls | ufw | ssh | tar | gpg | openssl | chmod | usermod | ss | nmap | journalctl`,
        exitCode: 1,
      };
    }

    case 'nivel': {
      const m = actingUser.match(/^nivel([0-7])$/);
      const solved = state.banditSolvedLevels?.length ?? 0;
      if (m) {
        const lvl = parseInt(m[1], 10);
        const info = BANDIT_LEVELS[lvl];
        return {
          output: [
            '==============================================================',
            `RETO LOCAL FISIOS · ${info.title}`,
            '==============================================================',
            `Usuario actual : ${actingUser} (sin privilegios sudo)`,
            `Objetivo       : ${info.objective}`,
            `Comandos útiles: ${info.commandsHint}`,
            `Progreso       : ${solved}/8 niveles resueltos`,
            'Nota           : Usa "exit" para volver al usuario anterior o guarda notas en ~/reto-local.txt (como kali).',
          ].join('\n'),
        };
      }
      return {
        output: [
          '==============================================================',
          'MODO POST-GAME · «RETO LOCAL» (8 niveles tipo Bandit en V1)',
          '==============================================================',
          'Pon a prueba tus comandos Linux sin privilegios sudo:',
          '  1. Entra en el reto con:  su - nivel0   (contraseña: nivel0)',
          '  2. Dentro de cada nivel, escribe "nivel" para leer la misión.',
          '  3. Cada nivel guarda la clave del siguiente (nivel0 -> nivel7).',
          '  4. Anota tus claves y avances en: ~/reto-local.txt',
          '',
          `Progreso actual: ${solved}/8 niveles completados.`,
        ].join('\n'),
      };
    }

    default:
      return null;
  }
}
