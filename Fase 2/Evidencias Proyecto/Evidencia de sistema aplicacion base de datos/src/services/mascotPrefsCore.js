/**
 * mascotPrefsCore.js - Preferencias de la mascota y detector de caídas (lógica pura, sin React).
 *
 * Modo seguro: si la app se cierra "de golpe" mientras el GIF está en pantalla (por ejemplo falta de
 * memoria en un celular modesto), en el siguiente arranque se vuelve solo al modo ligero (la mascota
 * animada en código). El usuario puede volver a activar el GIF desde el Perfil.
 *
 *   armGuard()    -> el GIF se montó; guarda "1" en la base
 *   disarmGuard() -> el GIF se desmontó o la app pasó a segundo plano; guarda "0"
 *   load()        -> si al arrancar el guard seguía en "1", hubo un cierre inesperado
 *
 * storage = { get(key) -> Promise<string|null>, set(key, value) -> Promise }
 */
export const KEYS = {
  gif: 'mascot_gif_enabled',
  hat: 'mascot_hat',
  guard: 'mascot_gif_guard',
  forced: 'mascot_gif_forced_light',
};

export function isGifActive(state) {
  return !!state && state.ready && state.gifEnabled && !state.forcedLight && !state.sessionLight;
}

export function createMascotPrefsCore(storage, { trackCrashes = true } = {}) {
  let state = { ready: false, gifEnabled: true, hat: 0, forcedLight: false, sessionLight: false, lastError: null };
  let guardArmed = false;
  let loading = null;
  const listeners = new Set();

  const safeGet = async (key) => {
    try {
      return await storage.get(key);
    } catch {
      return null;
    }
  };
  const safeSet = async (key, value) => {
    try {
      await storage.set(key, String(value));
    } catch {
      /* la preferencia es opcional: nunca debe romper la app */
    }
  };
  const emit = (patch) => {
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener());
  };

  function load() {
    if (!loading) {
      loading = (async () => {
        const [gif, hat, guard, forced] = await Promise.all([
          safeGet(KEYS.gif),
          safeGet(KEYS.hat),
          safeGet(KEYS.guard),
          safeGet(KEYS.forced),
        ]);
        let forcedLight = forced === '1';
        if (guard === '1') {
          await safeSet(KEYS.guard, '0');
          if (trackCrashes) {
            forcedLight = true;
            await safeSet(KEYS.forced, '1');
          }
        }
        emit({ ready: true, gifEnabled: gif !== '0', hat: Number(hat) || 0, forcedLight });
      })();
    }
    return loading;
  }

  return {
    load,
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async setGifEnabled(enabled) {
      await safeSet(KEYS.gif, enabled ? '1' : '0');
      if (enabled) {
        await safeSet(KEYS.forced, '0');
        emit({ gifEnabled: true, forcedLight: false, sessionLight: false });
      } else {
        emit({ gifEnabled: false });
      }
    },
    async setHat(hatId) {
      const value = Number(hatId) || 0;
      await safeSet(KEYS.hat, value);
      emit({ hat: value });
    },
    async armGuard() {
      if (!trackCrashes || guardArmed) return;
      guardArmed = true;
      await safeSet(KEYS.guard, '1');
    },
    async disarmGuard() {
      if (!guardArmed) return;
      guardArmed = false;
      await safeSet(KEYS.guard, '0');
    },
    /** Un fallo en esta sesión (imagen que no carga, aviso de memoria): modo ligero hasta cerrar la app. */
    async markSessionLight(reason = null) {
      emit({ sessionLight: true, lastError: reason });
      if (guardArmed) {
        guardArmed = false;
        await safeSet(KEYS.guard, '0');
      }
    },
      /** Registra un motivo diagnóstico cuando aún no existe lastError. */
    async setDiagnosticNote(reason) {
      if (!state.lastError && reason) {
        emit({ lastError: reason });
      }
    },
  };
}