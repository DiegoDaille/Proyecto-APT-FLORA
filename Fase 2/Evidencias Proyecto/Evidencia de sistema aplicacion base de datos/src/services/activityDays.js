/**
 * activityDays.js - Días con actividad de cuidado: riegos + fotos de seguimiento ("Antes vs. Hoy").
 * Fuente única para la tira semanal y el calendario del mes (misma regla que la racha).
 */
import { getWateringDays } from './db';
import { getPhotoDays } from './plantPhotosDb';

/**
 * @returns {Promise<{water: string[], photo: string[], all: string[]}>}
 *   Días 'YYYY-MM-DD' (hora local). `all` es la unión sin repetidos.
 */
export async function getActivityDays(limit = 400) {
  const [water, photo] = await Promise.all([
    getWateringDays(limit),
    getPhotoDays(limit).catch((error) => {
      console.warn('[activity] fotos:', error?.message);
      return [];
    }),
  ]);
  return { water, photo, all: [...new Set([...water, ...photo])] };
}
