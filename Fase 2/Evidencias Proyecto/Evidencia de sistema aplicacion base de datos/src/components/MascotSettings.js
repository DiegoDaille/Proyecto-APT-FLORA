/**
 * MascotSettings.js - Tarjeta del Perfil: elegir cómo se ve la mascota (GIF o imágenes) y el gorro.
 * Ubicación: src/components/MascotSettings.js
 *
 *   GIF       -> los GIF animados (con gorros)
 *   Imágenes  -> las imágenes del cactus animadas en código (gasta menos memoria)
 */
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { usePet } from '../context/PetContext';
import { useTheme, useThemedStyles } from '../context/ThemeContext';
import { useMascotPrefs } from '../services/mascotPrefs';
import { radius, shadow, spacing, typography } from '../theme/theme';
import { haptic } from '../utils/haptics';
import { GIFS_AVAILABLE } from '../utils/mascotGifAssets';
import { HAT_IDS, HAT_UNLOCK_DAYS, isHatUnlocked, resolveHat } from '../utils/mascotGifLogic';

const OPTIONS = [
  { id: 'gif', label: 'GIF animado', icon: 'movie-open-play-outline' },
  { id: 'images', label: 'Imágenes', icon: 'image-outline' },
];

export default function MascotSettings() {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const { streak } = usePet();
  const prefs = useMascotPrefs();
  const best = Math.max(streak.best, streak.current);
  const current = resolveHat(prefs.hat, best);

  // Lo que el usuario eligió (no necesariamente lo que se está mostrando si el GIF falló)
  const choice = GIFS_AVAILABLE && prefs.gifEnabled ? 'gif' : 'images';

  const status = !GIFS_AVAILABLE
    ? 'Esta versión no incluye los GIF: se muestran las imágenes.'
    : !prefs.ready
      ? 'Cargando…'
      : !prefs.gifEnabled
        ? 'Se muestran las imágenes del cactus (animadas en código, gastan menos memoria).'
        : prefs.forcedLight
          ? 'La app se cerró inesperadamente con el GIF, así que se muestran las imágenes. Toca "GIF animado" para reintentar.'
          : prefs.sessionLight
            ? `El GIF no se pudo mostrar${prefs.lastError ? ` (${prefs.lastError})` : ''}. Se muestran las imágenes. Toca "GIF animado" para reintentar.`
            : 'Se muestra el GIF animado.';

  const choose = (id) => {
    if (id === 'gif' && !GIFS_AVAILABLE) {
      haptic('alert');
      return;
    }
    haptic('tap');
    prefs.setGifEnabled(id === 'gif');
  };

  const pickHat = (hatId) => {
    if (hatId !== 0 && !isHatUnlocked(hatId, best)) {
      haptic('alert');
      return;
    }
    haptic('tap');
    prefs.setHat(hatId);
  };

  const showHats = GIFS_AVAILABLE && prefs.gifActive;

  return (
    <View style={styles.card}>
      <View style={styles.block}>
        <View style={styles.titleRow}>
          <View style={styles.rowIcon}>
            <MaterialCommunityIcons name="cactus" size={18} color={colors.primaryDark} />
          </View>
          <View style={styles.titleText}>
            <Text style={styles.rowTitle}>Mi mascota</Text>
            <Text style={styles.rowSub}>Elige cómo quieres verla</Text>
          </View>
        </View>

        <View style={styles.segment} accessibilityRole="radiogroup">
          {OPTIONS.map((option) => {
            const selected = choice === option.id;
            const disabled = option.id === 'gif' && !GIFS_AVAILABLE;
            return (
              <TouchableOpacity
                key={option.id}
                style={[styles.segmentItem, selected && styles.segmentItemSelected, disabled && styles.segmentItemDisabled]}
                onPress={() => choose(option.id)}
                activeOpacity={0.8}
                accessibilityRole="radio"
                accessibilityState={{ selected, disabled }}
                accessibilityLabel={option.label}
              >
                <MaterialCommunityIcons
                  name={option.icon}
                  size={17}
                  color={selected ? '#FFFFFF' : disabled ? '#9E9E9E' : colors.primaryDark}
                />
                <Text style={[styles.segmentText, selected && styles.segmentTextSelected, disabled && styles.segmentTextDisabled]}>
                  {option.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.status}>{status}</Text>
      </View>

      <View style={styles.divider} />

      <View style={styles.block}>
        <Text style={styles.rowTitle}>Gorro</Text>
        {showHats ? (
          <View style={styles.chips}>
            {[0, ...HAT_IDS].map((hatId) => {
              const unlocked = hatId === 0 || isHatUnlocked(hatId, best);
              const selected = current === hatId;
              return (
                <TouchableOpacity
                  key={hatId}
                  onPress={() => pickHat(hatId)}
                  activeOpacity={0.8}
                  style={[styles.chip, selected && styles.chipSelected, !unlocked && styles.chipLocked]}
                  accessibilityRole="button"
                  accessibilityState={{ selected, disabled: !unlocked }}
                  accessibilityLabel={
                    hatId === 0
                      ? 'Sin gorro'
                      : unlocked
                        ? `Gorro ${hatId}`
                        : `Gorro ${hatId}, se desbloquea con ${HAT_UNLOCK_DAYS[hatId]} días de racha`
                  }
                >
                  {unlocked ? (
                    <MaterialCommunityIcons
                      name={hatId === 0 ? 'close' : 'hat-fedora'}
                      size={18}
                      color={selected ? '#FFFFFF' : colors.primaryDark}
                    />
                  ) : (
                    <Ionicons name="lock-closed" size={15} color="#9E9E9E" />
                  )}
                  <Text style={[styles.chipText, selected && styles.chipTextSelected, !unlocked && styles.chipTextLocked]}>
                    {hatId === 0 ? 'Ninguno' : unlocked ? `Gorro ${hatId}` : `${HAT_UNLOCK_DAYS[hatId]} días`}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        ) : (
          <Text style={styles.rowSub}>Los gorros solo se ven con el GIF animado.</Text>
        )}
      </View>
    </View>
  );
}

const makeStyles = (colors) => ({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    marginBottom: spacing.sm,
    borderColor: colors.tint,
    borderWidth: 1,
    overflow: 'hidden',
    ...shadow.sm,
  },
  block: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm + 4 },
  titleRow: { flexDirection: 'row', alignItems: 'center' },
  titleText: { flex: 1, marginLeft: spacing.sm + 2 },
  rowIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.tint },
  rowTitle: { fontSize: typography.size.sm, fontWeight: typography.weight.bold, color: colors.text },
  rowSub: { fontSize: typography.size.xs, color: colors.textMuted, marginTop: 2 },
  divider: { height: 1, backgroundColor: colors.tint, marginHorizontal: spacing.md },

  segment: { flexDirection: 'row', backgroundColor: colors.tint, borderRadius: radius.pill, padding: 3, marginTop: spacing.sm + 2 },
  segmentItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: radius.pill,
  },
  segmentItemSelected: { backgroundColor: colors.primary },
  segmentItemDisabled: { opacity: 0.6 },
  segmentText: { fontSize: typography.size.xs, fontWeight: typography.weight.semibold, color: colors.primaryDark },
  segmentTextSelected: { color: '#FFFFFF' },
  segmentTextDisabled: { color: '#9E9E9E' },
  status: { fontSize: typography.size.xs, color: colors.textMuted, marginTop: spacing.sm },

  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.tint,
  },
  chipSelected: { backgroundColor: colors.primary },
  chipLocked: { backgroundColor: '#F0F0F0' },
  chipText: { fontSize: typography.size.xs, fontWeight: typography.weight.semibold, color: colors.primaryDark },
  chipTextSelected: { color: '#FFFFFF' },
  chipTextLocked: { color: '#9E9E9E' },
});
