/**
 * mascotGifLogic.js - Reglas puras de la mascota con GIF (sin React ni require de imágenes).
 *
 * Archivos: assets/mascot/gif/{emocion}_{nivel 0..3}.gif  y  {emocion}_hat{1..3}.gif
 * Hay 5 emociones con GIF; las 7 expresiones de petFsm se reparten entre ellas.
 */
export const GIF_EMOTIONS = ['neutral', 'happy', 'angry', 'sad', 'sleeping'];

// excited y blooming no tienen GIF propio: usan el feliz (las partículas del código los distinguen)
const EXPRESSION_TO_GIF = {
  neutral: 'neutral',
  happy: 'happy',
  excited: 'happy',
  blooming: 'happy',
  angry: 'angry',
  sad: 'sad',
  sleeping: 'sleeping',
};

export function gifEmotionFor(expression) {
  return EXPRESSION_TO_GIF[expression] ?? 'neutral';
}

/** Nivel de etapa (1..4) -> índice del archivo (0..3). */
export function levelIndex(level) {
  const n = Math.round(Number(level) || 1);
  return Math.min(4, Math.max(1, n)) - 1;
}

// Gorros: se desbloquean con la mejor racha (igual que las medallas y la etapa)
export const HAT_IDS = [1, 2, 3];
export const HAT_UNLOCK_DAYS = { 1: 7, 2: 14, 3: 30 };

export function isHatUnlocked(hatId, bestStreak = 0) {
  const needed = HAT_UNLOCK_DAYS[hatId];
  return needed !== undefined && bestStreak >= needed;
}

/** Gorro que realmente se muestra: 0 (ninguno) si no existe o aún no está desbloqueado. */
export function resolveHat(selected, bestStreak = 0) {
  return isHatUnlocked(selected, bestStreak) ? selected : 0;
}
