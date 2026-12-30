// Lanzador de desarrollo: `ng serve` sin servidores huérfanos.
// Uso: npm start   (o Visual Studio, configuración "Front (puerto 4200)"). Los argumentos pasan a ng serve.
//
// Problema que resuelve: si se cierra Visual Studio sin detener el front, el proceso de node con
// `ng serve` puede quedar vivo y sin dueño ocupando el puerto 4200. Por eso este lanzador:
//  1. Al arrancar, cierra un `ng serve` anterior de ESTE proyecto que siga vivo (lo reconoce por el
//     archivo de PIDs que deja en node_modules/.cache, no por el puerto, para no tocar otros proyectos).
//  2. Mientras corre, si muere el programa que lo inició (Visual Studio, la terminal…), cierra
//     `ng serve` y termina.
//  3. Si se cierra él mismo (Ctrl+C, Detener), cierra `ng serve` con todos sus subprocesos.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, join } from 'node:path';

const PROYECTO = join(import.meta.dirname, '..');
const NG = join(PROYECTO, 'node_modules', '@angular', 'cli', 'bin', 'ng.js');
const ARCHIVO_PIDS = join(PROYECTO, 'node_modules', '.cache', 'servir-pids.json');
const WINDOWS = process.platform === 'win32';

/** Procesos de Windows como { pid, padre, nombre, linea }. */
function procesos() {
  const json = execFileSync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command',
     'Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,Name,CommandLine | ConvertTo-Json -Compress'],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, windowsHide: true },
  );
  return JSON.parse(json).map((p) => ({ pid: p.ProcessId, padre: p.ParentProcessId, nombre: p.Name, linea: p.CommandLine ?? '' }));
}

function vivo(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    // EPERM: existe, pero es de Windows o de otro usuario y no se puede consultar. No es que haya muerto.
    return e.code === 'EPERM';
  }
}

function cerrarArbol(pid) {
  try {
    if (WINDOWS) execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
    else process.kill(pid, 'SIGTERM');
  } catch {
    // Ya no existía.
  }
}

/** Espera (hasta ~8 s) a que Windows suelte el puerto tras cerrar el servidor anterior. */
async function esperarPuertoLibre(puerto) {
  for (let i = 0; i < 32; i++) {
    const libre = await new Promise((ok) => {
      const s = createServer().once('error', () => ok(false)).once('listening', () => s.close(() => ok(true)));
      s.listen(puerto, 'localhost');
    });
    if (libre) return;
    await new Promise((r) => setTimeout(r, 250));
  }
}

/** 1. Cierra lo que dejó un arranque anterior de este proyecto, si sigue vivo. Devuelve si cerró algo. */
function limpiarAnterior(lista) {
  let anterior;
  let cerro = false;
  try {
    anterior = JSON.parse(readFileSync(ARCHIVO_PIDS, 'utf8'));
  } catch {
    return cerro;
  }
  for (const pid of [anterior.lanzador, anterior.ng].filter(Boolean)) {
    const p = lista.find((x) => x.pid === pid);
    // Solo si ese PID sigue siendo un node de este lanzador o de ng serve (no un PID reutilizado).
    if (p && /node/i.test(p.nombre) && /servir\.mjs|ng\.js.*serve/i.test(p.linea) && pid !== process.pid) {
      console.log(`[servir] Cerrando un front anterior que seguía abierto (PID ${pid}).`);
      cerrarArbol(pid);
      cerro = true;
    }
  }
  return cerro;
}

/** Antepasados de este proceso (IDE, terminal, npm…). */
function antepasados(lista) {
  const porPid = new Map(lista.map((p) => [p.pid, p]));
  const cadena = [];
  let actual = porPid.get(process.pid)?.padre;
  while (actual && porPid.has(actual) && !cadena.includes(actual)) {
    cadena.push(actual);
    actual = porPid.get(actual).padre;
  }
  return cadena;
}

// Si la consola muere con el IDE, escribir en ella no debe tumbar el lanzador antes de cerrar ng serve.
process.stdout.on('error', () => {});
process.stderr.on('error', () => {});

const lista = WINDOWS ? procesos() : [];
if (WINDOWS && limpiarAnterior(lista)) {
  const i = process.argv.indexOf('--port');
  await esperarPuertoLibre(Number(i > 0 ? process.argv[i + 1] : 4200));
}

const ng = spawn(process.execPath, [NG, 'serve', ...process.argv.slice(2)], { cwd: PROYECTO, stdio: 'inherit' });

mkdirSync(dirname(ARCHIVO_PIDS), { recursive: true });
writeFileSync(ARCHIVO_PIDS, JSON.stringify({ lanzador: process.pid, ng: ng.pid }));

function terminar(codigo = 0) {
  cerrarArbol(ng.pid);
  rmSync(ARCHIVO_PIDS, { force: true });
  process.exit(codigo);
}

// 3. Cierre propio: Ctrl+C, Detener del IDE, cierre de la consola.
for (const senal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) process.on(senal, () => terminar(0));
ng.on('exit', (codigo) => {
  rmSync(ARCHIVO_PIDS, { force: true });
  process.exit(codigo ?? 0);
});

// 2. Vigilar a quien lo inició.
if (WINDOWS) {
  const duenos = antepasados(lista);
  setInterval(() => {
    const muerto = duenos.find((pid) => !vivo(pid));
    if (muerto) {
      try {
        console.log(`[servir] Se cerró el programa que inició el front (PID ${muerto}): el front se cierra también.`);
      } catch {
        // La consola puede haber muerto con el IDE.
      }
      terminar(0);
    }
  }, 2000).unref();
}
