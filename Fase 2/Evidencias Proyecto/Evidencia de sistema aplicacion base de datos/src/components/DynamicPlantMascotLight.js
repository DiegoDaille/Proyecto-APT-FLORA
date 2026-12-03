// flora_app/src/components/DynamicPlantMascot.js
/**
 * Mascota viva (v2.5). Todo el movimiento se calcula EN CÓDIGO con la API Animated de React Native
 * (driver nativo: solo transform/opacity) y los íconos de @expo/vector-icons. Sin GIF, Lottie,
 * video ni Blender ni paquetes nuevos (SC-06).
 *
 * Qué hace:
 *   - Respiración "apoyada en el suelo": se estira y comprime desde la base (squash & stretch).
 *   - Balanceo suave tipo viento + postura propia de cada estado (triste se encorva, dormida se ladea).
 *   - Comportamientos de reposo ocasionales (saltito / meneo) en los estados tranquilos.
 *   - Partículas por estado: Zzz, gotas, rayos, corazones/notas, estrellas/flores.
 *   - Reacción al cambiar de estado: pulso + saltos / sacudida / meneo + ráfaga de partículas.
 *   - Confeti al celebrar un riego.
 *   - Brillo intermitente en feliz / emocionada / radiante.
 *   - Fundido cruzado entre imágenes al cambiar de expresión.
 *   - Opcional: toque para acariciarla (interactive).
 *   - Respeta "reducir movimiento" del sistema: queda quieta y sin partículas.
 *
 * Props originales intactas: due, overdue, streakDays, isCelebrating, resizeMode, style.
 * Nuevas (todas opcionales): petName, interactive=false, onPress, effects=true, compact=false, cornerRadius=24.
 */
import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { haptic } from '../utils/haptics';
import { getAmbientSpecs, getMotion, makeBurst } from '../utils/mascotEffects';
import { EXPRESSIONS, getEffectiveMood } from '../utils/petFsm';

// Mapeo estático de assets (Metro exige rutas literales en require)
const MASCOT_IMAGES = {
  [EXPRESSIONS.NEUTRAL]: require('../../assets/mascot/cactus_neutral.png'),
  [EXPRESSIONS.EXCITED]: require('../../assets/mascot/cactus_excited.png'),
  [EXPRESSIONS.HAPPY]: require('../../assets/mascot/cactus_happy.png'),
  [EXPRESSIONS.BLOOMING]: require('../../assets/mascot/cactus_blooming.png'),
  [EXPRESSIONS.ANGRY]: require('../../assets/mascot/cactus_angry.png'),
  [EXPRESSIONS.SAD]: require('../../assets/mascot/cactus_sad.png'),
  [EXPRESSIONS.SLEEPING]: require('../../assets/mascot/cactus_sleeping.png'),
};

const DEFAULT_W = 200;
const DEFAULT_H = 240;
const MAX_BURST_PARTICLES = 24;

// Reacción (ráfaga) al entrar en cada expresión
const MOOD_BURST = {
  [EXPRESSIONS.EXCITED]: ['star', 5],
  [EXPRESSIONS.HAPPY]: ['heart', 3],
  [EXPRESSIONS.BLOOMING]: ['star', 5],
  [EXPRESSIONS.ANGRY]: ['bolt', 3],
  [EXPRESSIONS.SLEEPING]: ['zzz', 2],
};

export function useReduceMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((value) => alive && setReduce(!!value))
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', setReduce);
    return () => {
      alive = false;
      sub?.remove?.();
    };
  }, []);
  return reduce;
}

/** Partícula ambiental: flota en bucle y se desvanece. */
function AmbientParticle({ spec, w, h }) {
  const p = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    p.setValue(0);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(spec.delay),
        Animated.timing(p, { toValue: 1, duration: spec.duration, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(p, { toValue: 0, duration: 0, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [p, spec]);

  const opacity = p.interpolate({ inputRange: [0, 0.15, 0.7, 1], outputRange: [0, spec.maxOpacity, spec.maxOpacity, 0] });
  const translateY = p.interpolate({ inputRange: [0, 1], outputRange: [0, -spec.rise * h] });
  const translateX = p.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, spec.drift * w, -spec.drift * w * 0.5] });
  const scale = p.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0.5, 1, 0.9] });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.particle,
        { left: spec.x * w - spec.size / 2, top: spec.y * h - spec.size / 2, opacity, transform: [{ translateX }, { translateY }, { scale }] },
      ]}
    >
      <MaterialCommunityIcons name={spec.icon} size={spec.size} color={spec.color} />
    </Animated.View>
  );
}

/** Partícula de ráfaga: sale disparada, cae un poco y desaparece; avisa al terminar. */
export function BurstParticle({ spec, w, h, onDone }) {
  const p = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const anim = Animated.timing(p, { toValue: 1, duration: spec.duration, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    anim.start(({ finished }) => finished && onDone(spec.id));
    return () => anim.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const opacity = p.interpolate({ inputRange: [0, 0.1, 0.7, 1], outputRange: [0, 1, 1, 0] });
  const translateX = p.interpolate({ inputRange: [0, 1], outputRange: [0, spec.dx] });
  const translateY = p.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, spec.dy, spec.dy + h * 0.15] });
  const rotate = p.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${spec.rot}deg`] });
  const scale = p.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0.4, 1.1, 0.9] });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.particle,
        { left: spec.x * w - spec.size / 2, top: spec.y * h - spec.size / 2, opacity, transform: [{ translateX }, { translateY }, { rotate }, { scale }] },
      ]}
    >
      {spec.shape === 'confetti' ? (
        <View style={{ width: spec.size * 0.6, height: spec.size, borderRadius: 2, backgroundColor: spec.color }} />
      ) : (
        <MaterialCommunityIcons name={spec.icon} size={spec.size} color={spec.color} />
      )}
    </Animated.View>
  );
}

/** Destello que aparece de vez en cuando en una esquina. */
function Glint({ w, h }) {
  const p = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(2600),
        Animated.timing(p, { toValue: 1, duration: 700, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(p, { toValue: 0, duration: 0, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [p]);

  const opacity = p.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 0] });
  const scale = p.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0.2, 1.1, 0.4] });
  const rotate = p.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '90deg'] });

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.particle, { left: w * 0.72, top: h * 0.2, opacity, transform: [{ scale }, { rotate }] }]}
    >
      <MaterialCommunityIcons name="star-four-points" size={18} color="#FFF59D" />
    </Animated.View>
  );
}

export default function LightMascot({
  due = 0,
  overdue = 0,
  streakDays = 0,
  isCelebrating = false,
  resizeMode = 'contain',
  style,
  petName = 'Tu mascota',
  interactive = false,
  onPress,
  effects = true,
  compact = false,
  cornerRadius, // opcional: si no se pasa, manda el borderRadius de `style` (v2.7)
}) {
  const currentMood = getEffectiveMood({ due, overdue, streakDays, isCelebrating });
  const motion = getMotion(currentMood);
  const reduceMotion = useReduceMotion();
  const animate = !reduceMotion;
  const showEffects = effects && animate;

  // Tamaño (para ubicar las partículas). Si el style trae porcentajes se usan los valores por defecto.
  const flat = StyleSheet.flatten([styles.image, style]) || {};
  const w = typeof flat.width === 'number' ? flat.width : DEFAULT_W;
  const h = typeof flat.height === 'number' ? flat.height : DEFAULT_H;
  const fxScale = compact ? 0.75 : 1;

  // Valores animados (todos con driver nativo)
  const breath = useRef(new Animated.Value(0)).current; // 0..1 respiración
  const sway = useRef(new Animated.Value(0)).current; // -1..1 balanceo continuo
  const jump = useRef(new Animated.Value(0)).current; // translateY de saltos
  const shake = useRef(new Animated.Value(0)).current; // translateX de sacudida
  const wobble = useRef(new Animated.Value(0)).current; // -1..1 meneo de reacción
  const pulse = useRef(new Animated.Value(1)).current; // escala de pulso
  const fade = useRef(new Animated.Value(1)).current; // fundido cruzado

  // Fundido cruzado entre expresiones
  const [shown, setShown] = useState(currentMood);
  const [previous, setPrevious] = useState(null);
  useEffect(() => {
    if (currentMood === shown) return;
    setPrevious(shown);
    setShown(currentMood);
    fade.setValue(0);
    Animated.timing(fade, { toValue: 1, duration: animate ? 260 : 0, useNativeDriver: true }).start(({ finished }) => {
      if (finished) setPrevious(null);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentMood]);

  // Ráfagas
  const [bursts, setBursts] = useState([]);
  const idRef = useRef(0);
  const nextId = useCallback(() => {
    idRef.current += 1;
    return idRef.current;
  }, []);
  const spawnBurst = useCallback(
    (kind, count) => {
      if (!showEffects) return;
      const items = makeBurst(kind, count, { w, h, scale: fxScale, nextId });
      setBursts((prev) => [...prev, ...items].slice(-MAX_BURST_PARTICLES));
    },
    [showEffects, w, h, fxScale, nextId]
  );
  const removeBurst = useCallback((id) => setBursts((prev) => prev.filter((b) => b.id !== id)), []);

  // Respiración (squash & stretch desde la base)
  useEffect(() => {
    if (!animate) {
      breath.setValue(0);
      return undefined;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breath, { toValue: 1, duration: motion.breathMs, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(breath, { toValue: 0, duration: motion.breathMs, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [animate, motion.breathMs, breath]);

  // Balanceo continuo
  useEffect(() => {
    if (!animate) {
      sway.setValue(0);
      return undefined;
    }
    sway.setValue(-1);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(sway, { toValue: 1, duration: motion.swayMs, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(sway, { toValue: -1, duration: motion.swayMs, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [animate, motion.swayMs, sway]);

  /** Animaciones puntuales reutilizables (reacción, reposo, toque). */
  const runHop = useCallback(
    (times = 1, height = 16) => {
      const hop = [
        Animated.timing(jump, { toValue: -height, duration: 160, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(jump, { toValue: 0, duration: 160, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      ];
      const anim = Animated.sequence(Array.from({ length: times }, () => hop).flat());
      anim.start();
      return anim;
    },
    [jump]
  );
  const runShake = useCallback(() => {
    const anim = Animated.sequence([-8, 8, -6, 6, -3, 0].map((toValue) => Animated.timing(shake, { toValue, duration: 50, useNativeDriver: true })));
    anim.start();
    return anim;
  }, [shake]);
  const runWobble = useCallback(() => {
    const anim = Animated.sequence(
      [1, -1, 0.6, -0.6, 0].map((toValue) => Animated.timing(wobble, { toValue, duration: 150, easing: Easing.inOut(Easing.quad), useNativeDriver: true }))
    );
    anim.start();
    return anim;
  }, [wobble]);
  const runPulse = useCallback(() => {
    const anim = Animated.sequence([
      Animated.timing(pulse, { toValue: 0.92, duration: 120, useNativeDriver: true }),
      Animated.spring(pulse, { toValue: 1, friction: 4, tension: 40, useNativeDriver: true }),
    ]);
    anim.start();
    return anim;
  }, [pulse]);

  // Reacción al entrar en una expresión
  const firstRender = useRef(true);
  useEffect(() => {
    const isFirst = firstRender.current;
    firstRender.current = false;
    if (!animate) return undefined;

    const running = [];
    if (!isFirst) running.push(runPulse());

    if (currentMood === EXPRESSIONS.EXCITED) running.push(runHop(3, 20));
    else if (currentMood === EXPRESSIONS.ANGRY) running.push(runShake());
    else if (currentMood === EXPRESSIONS.HAPPY || currentMood === EXPRESSIONS.BLOOMING) running.push(runWobble());

    const burst = MOOD_BURST[currentMood];
    if (!isFirst && burst) spawnBurst(burst[0], burst[1]);

    return () => {
      running.forEach((a) => a.stop());
      jump.setValue(0);
      shake.setValue(0);
      wobble.setValue(0);
      pulse.setValue(1);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentMood, animate]);

  // Confeti al celebrar un riego
  useEffect(() => {
    if (isCelebrating) spawnBurst('confetti', compact ? 8 : 14);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCelebrating]);

  // Comportamientos de reposo ocasionales (solo en estados tranquilos)
  useEffect(() => {
    if (!animate || !motion.idle) return undefined;
    let timer;
    let current;
    const schedule = () => {
      timer = setTimeout(() => {
        current = Math.random() < 0.5 ? runHop(1, 10) : runWobble();
        schedule();
      }, 5000 + Math.random() * 4000);
    };
    schedule();
    return () => {
      clearTimeout(timer);
      current?.stop();
    };
  }, [animate, motion.idle, runHop, runWobble]);

  // Transformaciones
  const swayRotate = sway.interpolate({ inputRange: [-1, 1], outputRange: [`${motion.tilt - motion.swayDeg}deg`, `${motion.tilt + motion.swayDeg}deg`] });
  const wobbleRotate = wobble.interpolate({ inputRange: [-1, 1], outputRange: ['-5deg', '5deg'] });
  const breathY = breath.interpolate({ inputRange: [0, 1], outputRange: [motion.sy, motion.sy * (1 + motion.breathAmp)] });
  const breathX = breath.interpolate({ inputRange: [0, 1], outputRange: [motion.sx, motion.sx * (1 - motion.breathAmp * 0.5)] });
  const scaleX = Animated.multiply(breathX, pulse);
  const scaleY = Animated.multiply(breathY, pulse);

  const ambient = useMemo(() => (showEffects ? getAmbientSpecs(currentMood, compact) : []), [showEffects, currentMood, compact]);

  const handlePress = () => {
    haptic('tap');
    if (animate) {
      runHop(1, 14);
      runWobble();
      spawnBurst(currentMood === EXPRESSIONS.ANGRY ? 'bolt' : currentMood === EXPRESSIONS.SLEEPING ? 'zzz' : 'heart', compact ? 2 : 4);
    }
    onPress?.();
  };

  const imageStyle = [styles.image, style, cornerRadius !== undefined ? { borderRadius: cornerRadius } : null];
  const body = (
    <View style={[styles.stage, { width: w, height: h }]}>
      <Animated.View
        style={[
          styles.body,
          {
            transformOrigin: '50% 100%',
            transform: [{ translateY: jump }, { translateX: shake }, { rotate: swayRotate }, { rotate: wobbleRotate }, { scaleX }, { scaleY }],
          },
        ]}
      >
        {previous ? <Animated.Image source={MASCOT_IMAGES[previous] || MASCOT_IMAGES[EXPRESSIONS.NEUTRAL]} style={imageStyle} resizeMode={resizeMode} /> : null}
        <Animated.Image
          source={MASCOT_IMAGES[shown] || MASCOT_IMAGES[EXPRESSIONS.NEUTRAL]}
          style={[imageStyle, previous ? styles.overlay : null, { opacity: fade }]}
          resizeMode={resizeMode}
        />
      </Animated.View>

      {ambient.map((spec) => (
        <AmbientParticle key={spec.key} spec={spec} w={w} h={h} />
      ))}
      {showEffects && motion.glint && !compact ? <Glint w={w} h={h} /> : null}
      {bursts.map((spec) => (
        <BurstParticle key={spec.id} spec={spec} w={w} h={h} onDone={removeBurst} />
      ))}
    </View>
  );

  const label = `${petName} está ${motion.label}`;

  if (interactive) {
    return (
      <Pressable onPress={handlePress} accessibilityRole="button" accessibilityLabel={label} accessibilityHint="Toca para acariciarla" style={styles.container}>
        {body}
      </Pressable>
    );
  }
  return (
    <View style={styles.container} accessible accessibilityRole="image" accessibilityLabel={label}>
      {body}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  stage: {
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  body: {
    width: '100%',
    height: '100%',
  },
  image: {
    width: DEFAULT_W,
    height: DEFAULT_H,
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  particle: {
    position: 'absolute',
  },
});
