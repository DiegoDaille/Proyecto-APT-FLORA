/**
 * badges.js - Medallas de constancia (v2.7). Datos puros, sin React, sin archivos de imagen.
 * Se desbloquean con la MEJOR racha (igual que la etapa de la mascota, que no retrocede).
 * icon: nombre de MaterialCommunityIcons.
 */
export const MILESTONES = [
  { days: 3, icon: 'water', color: '#29B6F6', title: 'Buen comienzo' },
  { days: 7, icon: 'fire', color: '#FF6F00', title: 'Una semana' },
  { days: 14, icon: 'ribbon', color: '#A84B7B', title: 'Imparable' },
  { days: 30, icon: 'trophy', color: '#F9A825', title: 'Leyenda' },
];

/** Medallas con su estado y la siguiente por conseguir. */
export function getMilestones(bestStreak = 0) {
  const items = MILESTONES.map((item) => ({ ...item, unlocked: bestStreak >= item.days }));
  const next = items.find((item) => !item.unlocked) ?? null;
  return { items, next, unlockedCount: items.filter((item) => item.unlocked).length };
}
