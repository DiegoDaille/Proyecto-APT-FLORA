// flora_app/src/components/WeekStrip.js
/**
 * WeekStrip - Racha de cuidado de los últimos 7 días (termina en hoy).
 *
 * Qué muestra:
 *   - Llama con los días de racha actual y la mejor racha.
 *   - Progreso hacia la siguiente etapa de Espina (Cactus Bebé, Florecido, Leyenda).
 *   - Mensaje de estado de hoy (racha en juego / ya cuidaste tus plantas).
 *   - 7 círculos: gota si se regó, cámara si solo hubo foto de "Antes vs. Hoy",
 *     gota con insignia de cámara si hubo ambas, gota con pulso si hoy falta, punto gris si se perdió.
 *   - Las barras verdes unen los días consecutivos con actividad.
 *
 * v2.4: la actividad es riego + foto de seguimiento (antes solo contaba riegos, por eso la racha
 * "no crecía" con las fotos). La racha mostrada se calcula aquí con esos mismos días.
 *
 * Animaciones (driver nativo, sin GIFs - SC-06): entrada en cascada, barras que se encienden
 * y pulso en el círculo de hoy. La barra de progreso usa el driver JS.
 *
 * Uso:
 *   <WeekStrip streak={streak} refreshKey={`${streak.current}:${lastWatering?.at ?? 0}`} />
 *
 * Props:
 *   streak      { current, best } de usePet() (se usa mientras carga el historial)
 *   days        (opcional) días 'YYYY-MM-DD' con actividad; si no se pasa, se leen de SQLite
 *   refreshKey  cambia cuando hay que releer el historial (las fotos avisan solas)
 *   style       estilo extra del contenedor
 */
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { getActivityDays } from '../services/activityDays';
import { subscribeActivity } from '../services/activityEvents';
import { colors, shadow } from '../theme/theme';
import { addDays, localDayKey } from '../utils/dates';
import { STAGES } from '../utils/petFsm';
import { computeStreak } from '../utils/streak';
import MonthCalendarModal from './MonthCalendarModal';

const LETTERS = ['D', 'L', 'M', 'M', 'J', 'V', 'S']; // índice = Date.getDay()
const DAYS_SHOWN = 7;
const CIRCLE = 40;
const FIRE = '#FF6F00';
const GOLD = '#F9A825';

const GREEN = colors.primary;
const GREEN_DARK = colors.primaryDark;
const BERRY = colors.accent;
const CARD = colors.accentTint;
const MUTED = colors.textMuted;
const LINE = colors.border;

const plural = (n, singular, pluralForm) => (n === 1 ? singular : pluralForm);

const linkStyle = (value) => ({
  opacity: value,
  transform: [{ scaleY: value.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }],
});

const EMPTY_ACTIVITY = { water: [], photo: [], all: [], loaded: false };

export default function WeekStrip({ streak, days: daysProp, refreshKey = 0, style }) {
  const [activity, setActivity] = useState(EMPTY_ACTIVITY);
  const [tick, setTick] = useState(0);
  const [monthOpen, setMonthOpen] = useState(false);

  // Una foto nueva (o cualquier cambio de actividad) vuelve a leer el historial
  useEffect(() => subscribeActivity(() => setTick((value) => value + 1)), []);

  useEffect(() => {
    if (daysProp) return undefined;
    let alive = true;
    getActivityDays(400)
      .then((result) => alive && setActivity({ ...result, loaded: true }))
      .catch((error) => console.warn('[WeekStrip] no se pudo leer el historial:', error?.message));
    return () => {
      alive = false;
    };
  }, [daysProp, refreshKey, tick]);

  const water = useMemo(() => new Set(daysProp ?? activity.water), [daysProp, activity.water]);
  const photo = useMemo(() => new Set(daysProp ? [] : activity.photo), [daysProp, activity.photo]);
  const todayKey = localDayKey(new Date());

  // Racha calculada con los mismos días que se dibujan (riego + foto)
  const local = useMemo(
    () => computeStreak(daysProp ?? activity.all, new Date()),
    // todayKey: recalcula al cambiar de día
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [daysProp, activity.all, todayKey]
  );
  const useLocal = !daysProp && activity.loaded;
  const current = useLocal ? local.current : (streak?.current ?? 0);
  const best = Math.max(useLocal ? local.best : (streak?.best ?? 0), current);

  const cells = useMemo(() => {
    const today = new Date();
    return Array.from({ length: DAYS_SHOWN }, (_, i) => {
      const date = addDays(today, i - (DAYS_SHOWN - 1));
      const key = localDayKey(date);
      const hasWater = water.has(key);
      const hasPhoto = photo.has(key);
      const kind = hasWater && hasPhoto ? 'both' : hasWater ? 'water' : hasPhoto ? 'photo' : null;
      return {
        key,
        letter: LETTERS[date.getDay()],
        num: date.getDate(),
        isToday: i === DAYS_SHOWN - 1,
        kind,
        done: kind !== null,
      };
    });
    // todayKey: recalcula al cambiar de día
  }, [water, photo, todayKey]);

  const doneCount = cells.filter((c) => c.done).length;
  const todayDone = cells[DAYS_SHOWN - 1].done;
  const todayPending = !todayDone;
  const signature = cells.map((c) => (c.done ? '1' : '0')).join('');

  // Progreso hacia la siguiente etapa de la mascota
  const next = STAGES.find((stage) => stage.min > current);
  const previous = [...STAGES].reverse().find((stage) => stage.min <= current) ?? STAGES[0];
  const progress = next ? (current - previous.min) / (next.min - previous.min) : 1;
  const remaining = next ? next.min - current : 0;

  const message = todayDone
    ? '¡Hoy ya cuidaste tus plantas!'
    : current > 0
      ? `Tu racha de ${current} ${plural(current, 'día', 'días')} sigue viva: riega o toma una foto hoy`
      : 'Riega o toma una foto hoy para empezar tu racha';

  const pops = useRef(Array.from({ length: DAYS_SHOWN }, () => new Animated.Value(0.6))).current;
  const links = useRef(Array.from({ length: DAYS_SHOWN - 1 }, () => new Animated.Value(0))).current;
  const halo = useRef(new Animated.Value(0)).current;
  const bar = useRef(new Animated.Value(0)).current;

  // Entrada: círculos en cascada y luego las barras de la racha
  useEffect(() => {
    pops.forEach((v) => v.setValue(0.6));
    links.forEach((v) => v.setValue(0));

    const entrance = Animated.parallel([
      Animated.stagger(
        70,
        pops.map((v) =>
          Animated.spring(v, { toValue: 1, friction: 5, tension: 80, useNativeDriver: true })
        )
      ),
      Animated.sequence([
        Animated.delay(350),
        Animated.stagger(
          90,
          links.map((v) => Animated.timing(v, { toValue: 1, duration: 300, useNativeDriver: true }))
        ),
      ]),
    ]);
    entrance.start();
    return () => entrance.stop();
  }, [signature, pops, links]);

  // Barra de progreso: crece hasta su valor
  useEffect(() => {
    Animated.timing(bar, {
      toValue: progress,
      duration: 700,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [progress, bar]);

  // Pulso del círculo de hoy mientras falta cuidar
  useEffect(() => {
    if (!todayPending) {
      halo.setValue(0);
      return undefined;
    }
    const pulse = Animated.loop(
      Animated.timing(halo, {
        toValue: 1,
        duration: 1400,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      })
    );
    pulse.start();
    return () => pulse.stop();
  }, [todayPending, halo]);

  const haloStyle = {
    opacity: halo.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }),
    transform: [{ scale: halo.interpolate({ inputRange: [0, 1], outputRange: [1, 1.7] }) }],
  };
  const barWidth = bar.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });

  const kindLabel = { water: 'con riego', photo: 'con foto', both: 'con riego y foto' };

  return (
    <Pressable
      style={[styles.card, style]}
      onPress={() => setMonthOpen(true)}
      accessibilityRole="button"
      accessibilityLabel="Ver el calendario del mes"
    >
      {/* Encabezado: racha actual y mejor racha */}
      <View style={styles.header}>
        <View style={styles.streakRow}>
          <View style={[styles.flameBadge, current > 0 && styles.flameBadgeOn]}>
            <Ionicons name="flame" size={24} color={current > 0 ? FIRE : LINE} />
          </View>
          <View style={styles.streakTextWrap}>
            <Text style={styles.streakNumber}>{current}</Text>
            <Text style={styles.streakLabel}>{plural(current, 'día de racha', 'días de racha')}</Text>
          </View>
        </View>
        <View style={styles.bestPill}>
          <Ionicons name="trophy" size={13} color={GOLD} />
          <Text style={styles.best}>Mejor {best}</Text>
        </View>
      </View>

      {/* Progreso hacia la siguiente etapa */}
      <View style={styles.progressTrack}>
        <Animated.View style={[styles.progressFill, { width: barWidth }]} />
      </View>
      <View style={styles.stageRow}>
        {next ? (
          <>
            <Text style={styles.progressText}>
              Faltan {remaining} {plural(remaining, 'día', 'días')} para
            </Text>
            <MaterialCommunityIcons name={next.icon} size={15} color={BERRY} />
            <Text style={styles.progressText}>{next.name}</Text>
          </>
        ) : (
          <>
            <MaterialCommunityIcons name={previous.icon} size={15} color={BERRY} />
            <Text style={styles.progressText}>{previous.name}: ¡nivel máximo!</Text>
          </>
        )}
      </View>

      {/* Últimos 7 días */}
      <View style={styles.row}>
        {cells.map((cell, i) => {
          const linkLeft = cell.done && cells[i - 1]?.done;
          const linkRight = cell.done && cells[i + 1]?.done;
          const pendingToday = cell.isToday && !cell.done;

          return (
            <View
              key={cell.key}
              style={styles.cell}
              accessibilityLabel={`Día ${cell.num}: ${cell.kind ? kindLabel[cell.kind] : 'sin actividad'}${cell.isToday ? ', hoy' : ''}`}
            >
              <Text style={[styles.letter, cell.isToday && styles.letterToday]}>{cell.letter}</Text>

              <View style={styles.circleWrap}>
                <View style={styles.baseLine} />
                {linkLeft ? (
                  <Animated.View style={[styles.link, styles.linkLeft, linkStyle(links[i - 1])]} />
                ) : null}
                {linkRight ? (
                  <Animated.View style={[styles.link, styles.linkRight, linkStyle(links[i])]} />
                ) : null}

                {pendingToday ? (
                  <Animated.View pointerEvents="none" style={[styles.halo, haloStyle]} />
                ) : null}

                <Animated.View
                  style={[
                    styles.circle,
                    cell.done ? styles.circleDone : styles.circleEmpty,
                    cell.isToday && styles.circleToday,
                    { transform: [{ scale: pops[i] }] },
                  ]}
                >
                  {cell.kind === 'photo' ? (
                    <Ionicons name="camera" size={19} color="#FFFFFF" />
                  ) : cell.done ? (
                    <Ionicons name="water" size={20} color="#FFFFFF" />
                  ) : pendingToday ? (
                    <Ionicons name="water-outline" size={20} color={BERRY} />
                  ) : (
                    <View style={styles.missDot} />
                  )}
                </Animated.View>

                {cell.kind === 'both' ? (
                  <View style={styles.photoBadge}>
                    <Ionicons name="camera" size={9} color={BERRY} />
                  </View>
                ) : null}
              </View>

              <Text style={[styles.num, cell.isToday && styles.numToday]}>{cell.num}</Text>
            </View>
          );
        })}
      </View>

      <View style={[styles.messageBox, todayDone && styles.messageBoxDone]}>
        <Ionicons
          name={todayDone ? 'checkmark-circle' : 'alert-circle-outline'}
          size={16}
          color={todayDone ? GREEN_DARK : BERRY}
        />
        <Text style={[styles.messageText, todayDone && styles.messageTextDone]}>{message}</Text>
      </View>

      <Text style={styles.footer}>
        {doneCount} de {DAYS_SHOWN} días con actividad esta semana · Toca para ver el mes
      </Text>

      <MonthCalendarModal
        visible={monthOpen}
        onClose={() => setMonthOpen(false)}
        streak={{ current, best }}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: CARD,
    borderRadius: 24,
    paddingVertical: 18,
    paddingHorizontal: 14,
    ...shadow.sm,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  streakRow: { flexDirection: 'row', alignItems: 'center' },
  flameBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  flameBadgeOn: { backgroundColor: '#FFF3E0' },
  streakTextWrap: { marginLeft: 10 },
  streakNumber: { fontSize: 28, fontWeight: '800', color: colors.text, lineHeight: 30 },
  streakLabel: { fontSize: 12, fontWeight: '600', color: MUTED },
  bestPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  best: { fontSize: 12, fontWeight: '700', color: BERRY },
  progressTrack: {
    height: 10,
    borderRadius: 5,
    backgroundColor: '#FFFFFF',
    marginTop: 14,
    marginHorizontal: 4,
    overflow: 'hidden',
  },
  progressFill: { height: 10, borderRadius: 5, backgroundColor: GREEN },
  stageRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 4,
    marginTop: 7,
    marginHorizontal: 4,
  },
  progressText: { fontSize: 12, color: MUTED, fontWeight: '600' },
  row: { flexDirection: 'row', marginTop: 16 },
  cell: { flex: 1, alignItems: 'center' },
  letter: { fontSize: 12, fontWeight: '600', color: MUTED, marginBottom: 6 },
  letterToday: { color: BERRY, fontWeight: '800' },
  circleWrap: {
    width: '100%',
    height: CIRCLE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  baseLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: CIRCLE / 2 - 1,
    height: 2,
    backgroundColor: LINE,
    opacity: 0.5,
  },
  link: {
    position: 'absolute',
    top: CIRCLE / 2 - 3,
    height: 6,
    backgroundColor: GREEN,
  },
  linkLeft: { left: 0, right: '50%' },
  linkRight: { left: '50%', right: 0 },
  halo: {
    position: 'absolute',
    width: CIRCLE,
    height: CIRCLE,
    borderRadius: CIRCLE / 2,
    backgroundColor: BERRY,
  },
  circle: {
    width: CIRCLE,
    height: CIRCLE,
    borderRadius: CIRCLE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleDone: { backgroundColor: GREEN, borderWidth: 2, borderColor: GREEN },
  circleEmpty: { backgroundColor: '#FFFFFF', borderWidth: 2, borderColor: LINE },
  circleToday: { borderColor: BERRY, borderWidth: 3 },
  missDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: LINE },
  photoBadge: {
    position: 'absolute',
    right: 2,
    bottom: -2,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: GREEN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  num: { fontSize: 11, fontWeight: '600', color: MUTED, marginTop: 6 },
  numToday: { color: BERRY, fontWeight: '800' },
  messageBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
    marginHorizontal: 2,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
  },
  messageBoxDone: { backgroundColor: colors.tint },
  messageText: { flex: 1, fontSize: 12, fontWeight: '600', color: BERRY },
  messageTextDone: { color: GREEN_DARK },
  footer: {
    fontSize: 11,
    color: MUTED,
    textAlign: 'center',
    marginTop: 10,
  },
});
