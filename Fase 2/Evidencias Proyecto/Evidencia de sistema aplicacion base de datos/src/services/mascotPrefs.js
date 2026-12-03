/**
 * mascotPrefs.js - Preferencias de la mascota (GIF o modo ligero, gorro) guardadas en app_meta.
 * Sin Provider: es un almacén global con hook, así no hay que tocar App.js.
 *
 * En desarrollo (Expo Go) el detector de caídas se apaga: recargar la app con "r" mataría el
 * proceso con el GIF en pantalla y lo confundiría con una caída real.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { getMeta, setMeta } from './db';
import { createMascotPrefsCore, isGifActive } from './mascotPrefsCore';

export const mascotPrefs = createMascotPrefsCore({ get: getMeta, set: setMeta }, { trackCrashes: !__DEV__ });

export function useMascotPrefs() {
  const state = useSyncExternalStore(mascotPrefs.subscribe, mascotPrefs.getState, mascotPrefs.getState);
  useEffect(() => {
    mascotPrefs.load();
  }, []);
  return {
    ...state,
    gifActive: isGifActive(state),
    setGifEnabled: mascotPrefs.setGifEnabled,
    setHat: mascotPrefs.setHat,
  };
}
