/**
 * mascotEffects.js - Datos y generadores PUROS de los efectos de la mascota (sin React ni nativo).
 *
 * Todo el movimiento de DynamicPlantMascot se calcula en código con la API Animated de React Native
 * (incluida en Expo). Aquí solo viven los números: pose y ritmo por expresión, partículas
 * ambientales y ráfagas. Las claves son los valores de EXPRESSIONS en petFsm.js.
 *
 * Posiciones x/y: fracción (0..1) del ancho/alto de la mascota.
 * rise/drift: fracción del alto/ancho que recorre la partícula (rise negativo = cae).
 */

export const MOOD_MOTION = {
  neutral: { label: 'tranquila', tilt: 0, sx: 1, sy: 1, breathMs: 2000, breathAmp: 0.025, swayDeg: 1.2, swayMs: 3600, glint: false, idle: true },
  happy: { label: 'feliz', tilt: 0, sx: 1.01, sy: 1.01, breathMs: 1700, breathAmp: 0.03, swayDeg: 2, swayMs: 2800, glint: true, idle: true },
  excited: { label: 'emocionada', tilt: 0, sx: 1.03, sy: 1.04, breathMs: 900, breathAmp: 0.04, swayDeg: 3, swayMs: 900, glint: true, idle: false },
  blooming: { label: 'radiante', tilt: 0, sx: 1.02, sy: 1.03, breathMs: 2100, breathAmp: 0.03, swayDeg: 1.6, swayMs: 3200, glint: true, idle: true },
  angry: { label: 'enojada', tilt: 0, sx: 1.04, sy: 1.04, breathMs: 700, breathAmp: 0.02, swayDeg: 0.4, swayMs: 1200, glint: false, idle: false },
  sad: { label: 'triste', tilt: -3, sx: 1.01, sy: 0.95, breathMs: 3200, breathAmp: 0.015, swayDeg: 0.5, swayMs: 4200, glint: false, idle: false },
  sleeping: { label: 'dormida', tilt: 4, sx: 1.01, sy: 0.97, breathMs: 3400, breathAmp: 0.035, swayDeg: 0.5, swayMs: 5200, glint: false, idle: false },
};

export function getMotion(expression) {
  return MOOD_MOTION[expression] ?? MOOD_MOTION.neutral;
}

const AMBIENT = {
  neutral: [],
  sleeping: [
    { icon: 'sleep', color: '#5C6BC0', size: 16, x: 0.7, y: 0.28, rise: 0.22, drift: 0.05, delay: 0, duration: 3400, maxOpacity: 0.9 },
    { icon: 'sleep', color: '#7986CB', size: 22, x: 0.78, y: 0.22, rise: 0.22, drift: 0.05, delay: 1700, duration: 3400, maxOpacity: 0.9 },
  ],
  sad: [
    { icon: 'water', color: '#4FC3F7', size: 13, x: 0.38, y: 0.32, rise: -0.3, drift: 0.01, delay: 0, duration: 1700, maxOpacity: 0.9 },
    { icon: 'water', color: '#4FC3F7', size: 11, x: 0.62, y: 0.3, rise: -0.3, drift: 0.01, delay: 850, duration: 1700, maxOpacity: 0.8 },
  ],
  angry: [
    { icon: 'lightning-bolt', color: '#C62828', size: 18, x: 0.22, y: 0.22, rise: 0.04, drift: 0.01, delay: 0, duration: 800, maxOpacity: 0.95 },
    { icon: 'lightning-bolt', color: '#EF6C00', size: 16, x: 0.78, y: 0.24, rise: 0.04, drift: 0.01, delay: 400, duration: 800, maxOpacity: 0.95 },
  ],
  happy: [
    { icon: 'heart', color: '#E91E63', size: 15, x: 0.74, y: 0.3, rise: 0.28, drift: 0.05, delay: 0, duration: 3000, maxOpacity: 0.9 },
    { icon: 'music-note', color: '#2E7D32', size: 16, x: 0.24, y: 0.34, rise: 0.26, drift: 0.04, delay: 1500, duration: 3200, maxOpacity: 0.85 },
  ],
  blooming: [
    { icon: 'star-four-points', color: '#F9A825', size: 14, x: 0.22, y: 0.3, rise: 0.26, drift: 0.04, delay: 0, duration: 2600, maxOpacity: 0.95 },
    { icon: 'flower', color: '#E91E63', size: 15, x: 0.78, y: 0.26, rise: 0.3, drift: 0.06, delay: 900, duration: 3000, maxOpacity: 0.9 },
    { icon: 'star-four-points', color: '#FFD700', size: 12, x: 0.5, y: 0.14, rise: 0.2, drift: 0.03, delay: 1800, duration: 2400, maxOpacity: 0.95 },
  ],
  excited: [
    { icon: 'star-four-points', color: '#FFD700', size: 15, x: 0.2, y: 0.36, rise: 0.3, drift: 0.04, delay: 0, duration: 1300, maxOpacity: 0.95 },
    { icon: 'star-four-points', color: '#F9A825', size: 15, x: 0.8, y: 0.36, rise: 0.3, drift: 0.04, delay: 650, duration: 1300, maxOpacity: 0.95 },
    { icon: 'heart', color: '#E91E63', size: 14, x: 0.5, y: 0.2, rise: 0.22, drift: 0.03, delay: 300, duration: 1500, maxOpacity: 0.9 },
  ],
};

/** Partículas que flotan en bucle según la expresión. En tamaño compacto: una sola y más pequeña. */
export function getAmbientSpecs(expression, compact = false) {
  const list = AMBIENT[expression] ?? [];
  return (compact ? list.slice(0, 1) : list).map((spec, index) => ({
    ...spec,
    key: `${expression}-${index}`,
    size: compact ? Math.round(spec.size * 0.75) : spec.size,
  }));
}

const BURSTS = {
  heart: { icon: 'heart', colors: ['#E91E63', '#F06292', '#EC407A'], size: [14, 20] },
  star: { icon: 'star-four-points', colors: ['#F9A825', '#FFD700', '#FFB300'], size: [13, 19] },
  bolt: { icon: 'lightning-bolt', colors: ['#C62828', '#EF6C00'], size: [16, 22] },
  zzz: { icon: 'sleep', colors: ['#5C6BC0', '#7986CB'], size: [16, 22] },
  confetti: { shape: 'confetti', colors: ['#E91E63', '#F9A825', '#7BA44D', '#29B6F6', '#A84B7B'], size: [10, 14] },
};

const rand = (min, max) => min + Math.random() * (max - min);

/**
 * Ráfaga de partículas de una sola vez (toque, celebración).
 * @param {'heart'|'star'|'bolt'|'zzz'|'confetti'} kind
 * @param {number} count
 * @param {{w: number, h: number, scale?: number, nextId: () => number}} ctx
 */
export function makeBurst(kind, count, { w, h, scale = 1, nextId }) {
  const cfg = BURSTS[kind] ?? BURSTS.heart;
  return Array.from({ length: Math.max(0, count) }, () => ({
    id: nextId(),
    icon: cfg.icon,
    shape: cfg.shape,
    color: cfg.colors[Math.floor(Math.random() * cfg.colors.length)],
    size: Math.round(rand(cfg.size[0], cfg.size[1]) * scale),
    x: rand(0.38, 0.62),
    y: rand(0.35, 0.5),
    dx: rand(-0.42, 0.42) * w,
    dy: -rand(0.22, 0.5) * h,
    rot: Math.round(rand(-200, 200)),
    duration: Math.round(rand(850, 1400)),
  }));
}
