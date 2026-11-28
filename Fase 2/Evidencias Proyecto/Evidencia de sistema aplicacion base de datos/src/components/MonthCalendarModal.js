// flora_app/src/components/MonthCalendarModal.js
/**
 * MonthCalendarModal - Calendario del mes con los días de actividad marcados.
 * Se abre al tocar la tarjeta de racha (WeekStrip). Lee el historial de SQLite
 * (riegos + fotos de "Antes vs. Hoy"), funciona sin conexión y permite navegar:
 *   - hacia atrás: todos los meses anteriores.
 *   - hacia adelante: hasta 12 meses (p. ej. diciembre), con los días futuros atenuados.
 *
 * v2.4: cuenta las fotos de seguimiento, permite ver meses futuros, botón "Hoy" y leyenda.
 *
 * Props: visible, onClose, streak ({ current, best })
 */
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { getActivityDays } from '../services/activityDays';
import { subscribeActivity } from '../services/activityEvents';
import { colors, shadow } from '../theme/theme';
import { localDayKey } from '../utils/dates';

const MONTHS = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];
const WEEK_LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D']; // la semana empieza en lunes
const CELL = 36;
const MAX_MONTHS_AHEAD = 12;

const GREEN = colors.primary;
const GREEN_DARK = colors.primaryDark;
const BERRY = colors.accent;
const MUTED = colors.textMuted;
const LINE = colors.border;

const plural = (n, singular, pluralForm) => (n === 1 ? singular : pluralForm);

const currentMonth = () => {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() };
};

export default function MonthCalendarModal({ visible, onClose, streak }) {
  const [activity, setActivity] = useState({ water: [], photo: [] });
  const [cursor, setCursor] = useState(currentMonth);
  const [tick, setTick] = useState(0);

  useEffect(() => subscribeActivity(() => setTick((value) => value + 1)), []);

  // Al abrir: vuelve al mes actual
  useEffect(() => {
    if (visible) setCursor(currentMonth());
  }, [visible]);

  // Relee el historial al abrir y cuando cambia la actividad
  useEffect(() => {
    if (!visible) return undefined;
    let alive = true;
    getActivityDays(400)
      .then((result) => alive && setActivity({ water: result.water, photo: result.photo }))
      .catch((error) => console.warn('[MonthCalendar] no se pudo leer el historial:', error?.message));
    return () => {
      alive = false;
    };
  }, [visible, tick]);

  const water = useMemo(() => new Set(activity.water), [activity.water]);
  const photo = useMemo(() => new Set(activity.photo), [activity.photo]);
  const todayKey = localDayKey(new Date());
  const now = currentMonth();
  const monthsAhead = (cursor.year - now.year) * 12 + (cursor.month - now.month);
  const isCurrentMonth = monthsAhead === 0;
  const isFutureMonth = monthsAhead > 0;
  const canGoNext = monthsAhead < MAX_MONTHS_AHEAD;

  const { cells, doneCount, waterCount, photoCount } = useMemo(() => {
    const first = new Date(cursor.year, cursor.month, 1);
    const offset = (first.getDay() + 6) % 7; // lunes = 0
    const total = new Date(cursor.year, cursor.month + 1, 0).getDate();

    const list = [];
    for (let i = 0; i < offset; i += 1) list.push(null);

    let done = 0;
    let waters = 0;
    let photos = 0;
    for (let d = 1; d <= total; d += 1) {
      const key = localDayKey(new Date(cursor.year, cursor.month, d));
      const hasWater = water.has(key);
      const hasPhoto = photo.has(key);
      if (hasWater || hasPhoto) done += 1;
      if (hasWater) waters += 1;
      if (hasPhoto) photos += 1;
      list.push({
        key,
        num: d,
        done: hasWater || hasPhoto,
        hasPhoto,
        isToday: key === todayKey,
        future: key > todayKey,
      });
    }
    return { cells: list, doneCount: done, waterCount: waters, photoCount: photos };
  }, [cursor, water, photo, todayKey]);

  const goPrev = () =>
    setCursor(({ year, month }) => (month === 0 ? { year: year - 1, month: 11 } : { year, month: month - 1 }));
  const goNext = () => {
    if (!canGoNext) return;
    setCursor(({ year, month }) => (month === 11 ? { year: year + 1, month: 0 } : { year, month: month + 1 }));
  };

  return (
    <Modal animationType="fade" transparent visible={visible} onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable style={styles.card} onPress={(event) => event.stopPropagation()}>
          {/* Navegación de mes */}
          <View style={styles.monthRow}>
            <TouchableOpacity onPress={goPrev} style={styles.arrow} accessibilityLabel="Mes anterior">
              <Ionicons name="chevron-back" size={22} color={colors.text} />
            </TouchableOpacity>

            <View style={styles.titleWrap}>
              <Text style={styles.monthTitle}>{MONTHS[cursor.month]}</Text>
              <Text style={styles.yearTitle}>{cursor.year}</Text>
            </View>

            <TouchableOpacity
              onPress={goNext}
              disabled={!canGoNext}
              style={[styles.arrow, !canGoNext && styles.arrowDisabled]}
              accessibilityLabel="Mes siguiente"
            >
              <Ionicons name="chevron-forward" size={22} color={colors.text} />
            </TouchableOpacity>
          </View>

          {!isCurrentMonth ? (
            <TouchableOpacity
              onPress={() => setCursor(currentMonth())}
              style={styles.todayChip}
              accessibilityRole="button"
              accessibilityLabel="Volver al mes actual"
            >
              <Ionicons name="today-outline" size={14} color={BERRY} />
              <Text style={styles.todayChipText}>Ir a hoy</Text>
            </TouchableOpacity>
          ) : null}

          {/* Letras de la semana */}
          <View style={styles.grid}>
            {WEEK_LETTERS.map((letter, i) => (
              <View key={`${letter}${i}`} style={styles.gridCell}>
                <Text style={styles.letter}>{letter}</Text>
              </View>
            ))}

            {/* Días del mes */}
            {cells.map((cell, i) => (
              <View key={cell ? cell.key : `empty-${i}`} style={styles.gridCell}>
                {cell ? (
                  <View
                    style={[styles.day, cell.done && styles.dayDone, cell.isToday && styles.dayToday]}
                    accessibilityLabel={`Día ${cell.num}: ${
                      cell.done ? (cell.hasPhoto ? 'con actividad y foto' : 'con riego') : 'sin actividad'
                    }`}
                  >
                    <Text
                      style={[
                        styles.dayText,
                        cell.done && styles.dayTextDone,
                        cell.future && styles.dayTextFuture,
                        cell.isToday && !cell.done && styles.dayTextToday,
                      ]}
                    >
                      {cell.num}
                    </Text>
                    {cell.hasPhoto ? (
                      <View style={styles.photoBadge}>
                        <Ionicons name="camera" size={9} color={BERRY} />
                      </View>
                    ) : null}
                  </View>
                ) : null}
              </View>
            ))}
          </View>

          {/* Leyenda */}
          <View style={styles.legend}>
            <View style={styles.legendItem}>
              <View style={styles.legendDot} />
              <Text style={styles.legendText}>Actividad</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={styles.legendBadge}>
                <Ionicons name="camera" size={9} color={BERRY} />
              </View>
              <Text style={styles.legendText}>Con foto</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={styles.legendRing} />
              <Text style={styles.legendText}>Hoy</Text>
            </View>
          </View>

          {/* Resumen */}
          <View style={styles.summary}>
            <View style={styles.summaryItem}>
              <Ionicons name="water" size={18} color={GREEN} />
              <View style={styles.summaryTextWrap}>
                {isFutureMonth ? (
                  <Text style={styles.summaryText}>Mes por venir: aquí aparecerá tu actividad</Text>
                ) : (
                  <>
                    <Text style={styles.summaryText}>
                      {doneCount} {plural(doneCount, 'día', 'días')} con actividad en {MONTHS[cursor.month]}
                    </Text>
                    <Text style={styles.summarySub}>
                      {waterCount} con riego · {photoCount} con foto
                    </Text>
                  </>
                )}
              </View>
            </View>
            <View style={styles.summaryItem}>
              <Ionicons name="flame" size={18} color="#FF6F00" />
              <View style={styles.summaryTextWrap}>
                <Text style={styles.summaryText}>
                  Racha actual {streak?.current ?? 0} · mejor{' '}
                  {Math.max(streak?.best ?? 0, streak?.current ?? 0)}
                </Text>
              </View>
            </View>
          </View>

          <TouchableOpacity onPress={onClose} style={styles.close} accessibilityRole="button">
            <Text style={styles.closeText}>Cerrar</Text>
          </TouchableOpacity>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 18,
    ...shadow.lg,
  },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  titleWrap: { alignItems: 'center' },
  monthTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.text,
    textTransform: 'capitalize',
    lineHeight: 24,
  },
  yearTitle: { fontSize: 12, fontWeight: '700', color: BERRY },
  arrow: { padding: 8, borderRadius: 20, backgroundColor: colors.accentTint },
  arrowDisabled: { opacity: 0.3 },
  todayChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 5,
    marginBottom: 8,
    borderRadius: 999,
    backgroundColor: colors.accentTint,
  },
  todayChipText: { fontSize: 12, fontWeight: '700', color: BERRY },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  gridCell: { width: `${100 / 7}%`, alignItems: 'center', marginVertical: 3 },
  letter: { fontSize: 12, fontWeight: '700', color: MUTED },
  day: {
    width: CELL,
    height: CELL,
    borderRadius: CELL / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayDone: { backgroundColor: GREEN },
  dayToday: { borderWidth: 3, borderColor: BERRY },
  dayText: { fontSize: 13, fontWeight: '600', color: colors.text },
  dayTextDone: { color: '#FFFFFF', fontWeight: '800' },
  dayTextFuture: { color: LINE },
  dayTextToday: { color: BERRY, fontWeight: '800' },
  photoBadge: {
    position: 'absolute',
    right: -2,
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
  legend: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
    marginTop: 10,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: GREEN },
  legendBadge: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: GREEN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  legendRing: { width: 12, height: 12, borderRadius: 6, borderWidth: 2.5, borderColor: BERRY },
  legendText: { fontSize: 11, fontWeight: '600', color: MUTED },
  summary: {
    marginTop: 14,
    padding: 12,
    borderRadius: 16,
    backgroundColor: colors.accentTint,
  },
  summaryItem: { flexDirection: 'row', alignItems: 'center', marginVertical: 4 },
  summaryTextWrap: { flex: 1, marginLeft: 10 },
  summaryText: { fontSize: 13, fontWeight: '700', color: colors.text },
  summarySub: { fontSize: 11, fontWeight: '600', color: GREEN_DARK, marginTop: 1 },
  close: { alignSelf: 'center', marginTop: 12, padding: 8 },
  closeText: { fontSize: 13, fontWeight: '600', color: MUTED },
});
