/**
 * preparar_gifs.mjs - Ordena los GIF del cactus y genera el mapa que usa la app (solo Node).
 *
 * Metro exige nombres exactos y, en el build de EAS (Linux), las mayúsculas importan:
 * por eso todo queda en minúsculas.
 *
 * Uso (desde la carpeta de tu proyecto flora_app):
 *   node scripts/preparar_gifs.mjs "C:\ruta\a\Cactus_Gifs" --size 400     (copia + reduce + mapa)
 *   node scripts/preparar_gifs.mjs "C:\ruta\a\Cactus_Gifs"                (copia + mapa)
 *   node scripts/preparar_gifs.mjs --mapa                                  (solo regenera el mapa)
 *
 * Entrada:  Cactus_Gifs/Dormir/Dormir_0.gif ... Dormir_3.gif, Dormir_G1.gif ... Dormir_G3.gif
 *           (y lo mismo para Enojado, Feliz, Neutral, Triste)
 * Salida:   assets/mascot/gif/sleeping_0.gif ... sleeping_hat1.gif ...
 *           src/utils/mascotGifAssets.js  (el mapa: SOLO incluye los archivos que existen)
 *
 * Si falta algún GIF, la app igual compila: esa combinación usa la mascota animada en código.
 *
 * --size N (recomendado 400): reduce cada GIF a N x N. Usa gifsicle si está instalado o, si no,
 *           lo descarga con "npx gifsicle" (necesita internet solo esa vez). Si ninguno
 *           funciona, copia el GIF sin reducir y te lo avisa.
 *           Los GIF de 800x800 se muestran a ~116-200 px: 400 pesa y gasta unas 4 veces menos
 *           memoria, que es lo que más ayuda a que no se caiga en celulares modestos.
 * --destino RUTA   (por defecto assets/mascot/gif)
 * --salida-mapa RUTA   (por defecto src/utils/mascotGifAssets.js)
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const EMOTIONS = {
  Dormir: 'sleeping',
  Enojado: 'angry',
  Feliz: 'happy',
  Neutral: 'neutral',
  Triste: 'sad',
};
const LEVELS = [0, 1, 2, 3];
const HATS = [1, 2, 3];

export function expectedFiles() {
  const pairs = [];
  for (const [es, en] of Object.entries(EMOTIONS)) {
    for (const level of LEVELS) pairs.push([`${es}_${level}.gif`, `${en}_${level}.gif`]);
    for (const hat of HATS) pairs.push([`${es}_G${hat}.gif`, `${en}_hat${hat}.gif`]);
  }
  return pairs;
}

/** Busca el archivo ignorando mayúsculas, en la raíz o en cualquier subcarpeta. */
function findSource(dir, wanted) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const found = findSource(full, wanted);
      if (found) return found;
    } else if (entry.name.toLowerCase() === wanted) {
      return full;
    }
  }
  return null;
}

/**
 * Escribe src/utils/mascotGifAssets.js con require() SOLO de los archivos que existen en `destDir`;
 * el resto queda en null. Así Metro nunca falla por un GIF ausente.
 */
export function writeAssetMap(destDir, mapFile) {
  const rel = path.relative(path.dirname(mapFile), destDir).split(path.sep).join('/');
  const have = (name) => fs.existsSync(path.join(destDir, name));
  const ref = (name) => (have(name) ? `require('${rel}/${name}')` : 'null');
  const emotions = Object.values(EMOTIONS);

  const cactusFiles = emotions.flatMap((e) => LEVELS.map((l) => `${e}_${l}.gif`));
  const cactusPresent = cactusFiles.filter(have).length;
  const available = cactusPresent > 0;

  const lines = [
    '/**',
    ' * mascotGifAssets.js - Mapa estático de los GIF. GENERADO por scripts/preparar_gifs.mjs: no lo edites.',
    ' * Solo lleva require() de los archivos que existen; los que faltan quedan en null y esa combinación',
    ' * usa la mascota animada en código (así el build nunca falla por un GIF ausente).',
    ' *   CACTUS_GIFS[emocion][0..3]   (nivel de etapa 1..4)',
    ' *   HAT_GIFS[emocion][1..3]      (gorros transparentes, mismo tamaño y movimiento que el cactus)',
    ' */',
    '',
    `export const GIFS_AVAILABLE = ${available};`,
    '',
    'export const CACTUS_GIFS = {',
    ...emotions.map((e) => `  ${e}: [${LEVELS.map((l) => ref(`${e}_${l}.gif`)).join(', ')}],`),
    '};',
    '',
    'export const HAT_GIFS = {',
    ...emotions.map((e) => `  ${e}: { ${HATS.map((h) => `${h}: ${ref(`${e}_hat${h}.gif`)}`).join(', ')} },`),
    '};',
    '',
  ];
  fs.mkdirSync(path.dirname(mapFile), { recursive: true });
  fs.writeFileSync(mapFile, lines.join('\n'));
  const total = expectedFiles().length;
  const present = expectedFiles().filter(([, n]) => have(n)).length;
  return { present, total, cactusPresent, cactusTotal: cactusFiles.length };
}

const isWin = process.platform === 'win32';
const quote = (value) => `"${String(value).replace(/"/g, '\\"')}"`;

/** Devuelve una función (entrada, salida, lado) -> boolean, o null si no hay forma de reducir. */
function findResizer() {
  const candidates = [
    { cmd: 'gifsicle', prefix: [], shell: false },
    { cmd: 'npx', prefix: ['--yes', 'gifsicle'], shell: isWin },
  ];
  for (const { cmd, prefix, shell } of candidates) {
    const run = (args) => {
      const finalArgs = shell ? [...prefix, ...args].map(quote) : [...prefix, ...args];
      return spawnSync(cmd, finalArgs, { shell, stdio: 'pipe' });
    };
    const probe = run(['--version']);
    if (probe.status === 0) {
      return (input, output, size) =>
        run(['--resize-fit', `${size}x${size}`, '--colors', '128', '-O3', input, '-o', output]).status === 0;
    }
  }
  return null;
}

function main() {
  const argv = process.argv.slice(2);
  const option = (name, fallback) => {
    const i = argv.indexOf(name);
    return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
  };
  const onlyMap = argv.includes('--mapa');
  const withValue = new Set(['--destino', '--size', '--salida-mapa']);
  const root = argv.find((a, i) => !a.startsWith('--') && !withValue.has(argv[i - 1] || ''));
  const dest = option('--destino', 'assets/mascot/gif');
  const mapFile = option('--salida-mapa', 'src/utils/mascotGifAssets.js');
  const size = Number(option('--size', 0)) || 0;

  const finish = (missingCount) => {
    const info = writeAssetMap(dest, mapFile);
    console.log(`\nMapa generado: ${mapFile}`);
    console.log(`GIF presentes: ${info.present}/${info.total} (cactus ${info.cactusPresent}/${info.cactusTotal})`);
    if (info.cactusPresent === 0) {
      console.log('No hay ningún GIF del cactus: la app compilará y usará la mascota animada en código.');
    } else if (info.present < info.total) {
      console.log('Faltan algunos: esas combinaciones usarán la mascota animada en código.');
    }
    process.exit(missingCount > 0 ? 1 : 0);
  };

  if (onlyMap) {
    fs.mkdirSync(dest, { recursive: true });
    finish(0);
    return;
  }

  if (!root || !fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
    console.error('Uso: node scripts/preparar_gifs.mjs "<carpeta Cactus_Gifs>" [--size 400] [--destino ruta]');
    console.error('     node scripts/preparar_gifs.mjs --mapa        (solo regenera el mapa con lo que haya)');
    process.exit(1);
  }
  fs.mkdirSync(dest, { recursive: true });

  const resize = size ? findResizer() : null;
  if (size && !resize) {
    console.log('AVISO: no se pudo usar gifsicle (ni instalado ni con npx): se copian sin reducir.');
    console.log('       Puedes reducirlos antes en ezgif.com (Resize) y volver a correr este script.\n');
  }

  const missing = [];
  let totalBytes = 0;
  let notResized = 0;
  const pairs = expectedFiles();
  for (const [original, renamed] of pairs) {
    const source = findSource(root, original.toLowerCase());
    if (!source) {
      missing.push(original);
      continue;
    }
    const output = path.join(dest, renamed);
    let done = false;
    if (resize) done = resize(source, output, size);
    if (!done) {
      fs.copyFileSync(source, output);
      if (resize) notResized += 1;
    }
    totalBytes += fs.statSync(output).size;
    console.log(`${original.padEnd(16)} -> ${renamed}`);
  }

  console.log(`\nCopiados: ${pairs.length - missing.length}/${pairs.length} archivos, ${(totalBytes / 1024 / 1024).toFixed(1)} MB en ${dest}`);
  if (notResized) console.log(`AVISO: ${notResized} archivos no se pudieron reducir y se copiaron tal cual.`);
  if (missing.length) {
    console.log('No se encontraron en la carpeta de origen:');
    missing.forEach((name) => console.log('  -', name));
  }
  finish(missing.length);
}

main();
