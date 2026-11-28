/**
 * activityEvents.js - Aviso mínimo de "cambió la actividad" (riego o foto de seguimiento).
 * Sin dependencias, para que cualquier servicio pueda avisar sin imports circulares.
 */
const listeners = new Set();

/** @returns {() => void} función para cancelar la suscripción */
export function subscribeActivity(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function notifyActivityChanged() {
  listeners.forEach((listener) => {
    try {
      listener();
    } catch (error) {
      console.warn('[activity] listener:', error?.message);
    }
  });
}
