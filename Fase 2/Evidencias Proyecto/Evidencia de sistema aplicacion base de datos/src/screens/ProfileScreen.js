/**
 * ProfileScreen.js - Perfil compacto: resumen arriba, accesos rápidos y logros en un modal.
 * Ubicación: src/screens/ProfileScreen.js
 *
 * Todo sale de datos reales (sin valores de relleno):
 *   - Racha y etapa de la mascota: PetContext (riegos + fotos de "Antes vs. Hoy")
 *   - Plantas, papelera y estado de sincronización: PlantsContext
 *   - Días con riego: historial local (SQLite), se relee cada vez que se abre la pestaña
 *   - Cuenta y cierre de sesión: AuthContext
 *
 * Diseño (menos scroll): cabecera y métricas arriba; una sola tarjeta de "Accesos rápidos"
 * (Recordatorios, Servidor, Papelera); los Logros y Logros secretos se ven en un modal con pestañas;
 * los Temas se despliegan al tocar.
 *
 * Panel oculto de demostración: 5 toques seguidos sobre el texto de la versión (final de la pantalla).
 * Logro secreto "Cosquillas": 7 toques seguidos sobre el avatar.
 */
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, Switch, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import DemoPanel from '../components/DemoPanel';
import MascotSettings from '../components/MascotSettings';
import SecretTapArea from '../components/Secrettaparea';
import ThemePicker from '../components/ThemePicker';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationsContext';
import { usePet } from '../context/PetContext';
import { usePlants } from '../context/PlantsContext';
import { useTheme, useThemedStyles } from '../context/ThemeContext';
import { getWateringDays } from '../services/db';
import { findSecretsFromData, SECRETS, unlockSecrets } from '../services/secretAchievements';
import { radius, shadow, spacing, typography } from '../theme/theme';
import { haptic } from '../utils/haptics';
import { STAGES } from '../utils/petFsm';

const GOLD = '#F9A825';
const WATER = '#29B6F6';
const FIRE = '#FF6F00';
const DEFAULT_PET_NAME = 'espina';
const AVATAR_TAPS = 7;
const AVATAR_TAP_WINDOW_MS = 1500;
const APP_VERSION = 'v2.0.0';
// true: los logros secretos bloqueados muestran una pista críptica. false: solo "???".
const SHOW_SECRET_RIDDLES = true;

const plural = (n, singular, pluralForm) => (n === 1 ? singular : pluralForm);

// metric: de dónde sale el avance de cada logro
const buildAchievements = (colors) => [
  { id: 'brote', title: 'Primer brote', text: 'Agrega tu primera planta', icon: 'leaf', color: colors.primary, metric: 'plants', target: 1 },
  { id: 'jardin', title: 'Jardín pequeño', text: 'Ten 3 plantas en tu jardín', icon: 'flower', color: colors.accent, metric: 'plants', target: 3 },
  { id: 'coleccion', title: 'Coleccionista', text: 'Ten 5 plantas en tu jardín', icon: 'earth', color: colors.primaryDark, metric: 'plants', target: 5 },
  { id: 'gota', title: 'Primera gota', text: 'Registra tu primer riego', icon: 'water', color: WATER, metric: 'days', target: 1 },
  { id: 'constante', title: 'Constante', text: 'Riega en 10 días distintos', icon: 'repeat', color: WATER, metric: 'days', target: 10 },
  { id: 'racha3', title: 'Buen comienzo', text: 'Llega a 3 días de racha', icon: 'flame', color: FIRE, metric: 'streak', target: 3 },
  { id: 'racha7', title: 'Una semana', text: 'Llega a 7 días de racha', icon: 'flame', color: FIRE, metric: 'streak', target: 7 },
  { id: 'racha14', title: 'Imparable', text: 'Llega a 14 días de racha', icon: 'ribbon', color: colors.accent, metric: 'streak', target: 14 },
  { id: 'racha30', title: 'Leyenda', text: 'Llega a 30 días de racha', icon: 'trophy', color: GOLD, metric: 'streak', target: 30 },
  { id: 'nombre', title: 'Mascota con nombre', text: 'Ponle un nombre propio a tu mascota', icon: 'heart', color: colors.accent, metric: 'named', target: 1 },
];

export default function ProfileScreen({ navigation }) {
  const { user, signOut } = useAuth();
  const { name, stage, streak } = usePet();
  const { plants, isOnline, pendingCount, trashCount } = usePlants();
  const { supported, enabled, hour, setReminders, sendTest } = useNotifications();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const [wateringDays, setWateringDays] = useState(0);
  const [demoOpen, setDemoOpen] = useState(false);
  const [secretIds, setSecretIds] = useState([]);
  const [logrosTab, setLogrosTab] = useState(null); // null = modal cerrado | 'normales' | 'secretos'
  const [themesOpen, setThemesOpen] = useState(false);

  const avatarTaps = useRef(0);
  const avatarTimer = useRef(null);
  useEffect(() => () => clearTimeout(avatarTimer.current), []);

  /** Busca logros secretos cumplidos, los guarda y avisa de los nuevos. */
  const checkSecrets = useCallback(
    async (extra = []) => {
      try {
        const candidates = [...(await findSecretsFromData()), ...extra];
        if (name.trim().toLowerCase() === 'groot') candidates.push('groot');

        const { all, fresh } = await unlockSecrets(candidates);
        setSecretIds(all);

        if (fresh.length > 0) {
          const items = fresh.map((id) => SECRETS.find((s) => s.id === id)).filter(Boolean);
          haptic('stageUp');
          Alert.alert(
            items.length === 1 ? '¡Logro secreto descubierto!' : '¡Logros secretos descubiertos!',
            items.map((item) => `• ${item.title}: ${item.text}`).join('\n')
          );
        }
      } catch (error) {
        console.warn('[Profile] logros secretos:', error?.message);
      }
    },
    [name]
  );

  // Cada vez que se abre la pestaña se relee el historial de riegos y se buscan secretos
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      getWateringDays(400)
        .then((rows) => alive && setWateringDays(rows.length))
        .catch((error) => console.warn('[Profile] no se pudo leer el historial:', error?.message));
      checkSecrets();
      return () => {
        alive = false;
      };
    }, [streak.current, plants.length, checkSecrets])
  );

  const handleAvatarTap = () => {
    clearTimeout(avatarTimer.current);
    avatarTaps.current += 1;
    if (avatarTaps.current >= AVATAR_TAPS) {
      avatarTaps.current = 0;
      checkSecrets(['cosquillas']);
      return;
    }
    haptic('tap');
    avatarTimer.current = setTimeout(() => {
      avatarTaps.current = 0;
    }, AVATAR_TAP_WINDOW_MS);
  };

  const bestStreak = Math.max(streak.best, streak.current);

  const achievements = useMemo(() => {
    const metrics = {
      plants: plants.length,
      days: wateringDays,
      streak: bestStreak,
      named: name.trim().toLowerCase() !== DEFAULT_PET_NAME ? 1 : 0,
    };
    return buildAchievements(colors).map((item) => {
      const value = metrics[item.metric];
      return { ...item, value: Math.min(value, item.target), unlocked: value >= item.target };
    });
  }, [plants.length, wateringDays, bestStreak, name, colors]);

  const unlockedCount = achievements.filter((a) => a.unlocked).length;
  const nextAchievement = achievements
    .filter((a) => !a.unlocked)
    .sort((a, b) => b.value / b.target - a.value / a.target)[0];

  // Progreso hacia la siguiente etapa de Espina (la etapa depende de la mejor racha)
  const nextStage = STAGES.find((item) => item.min > bestStreak);
  const stageProgress = nextStage ? (bestStreak - stage.min) / (nextStage.min - stage.min) : 1;

  const openModal = (tab) => {
    haptic('tap');
    setLogrosTab(tab);
  };

  const handleLogout = () => {
    Alert.alert(
      'Cerrar sesión',
      '¿Confirmas el cierre de sesión? Se purgará la caché local y los tokens almacenados de forma segura.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Cerrar sesión',
          style: 'destructive',
          onPress: async () => {
            try {
              await signOut();
            } catch (error) {
              Alert.alert('Error', 'No se pudo cerrar la sesión correctamente.');
            }
          },
        },
      ]
    );
  };

  const reminderSub = !supported
    ? 'Disponible en la app instalada (APK)'
    : enabled
      ? `Aviso diario a las ${String(hour).padStart(2, '0')}:00`
      : 'Desactivados';

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* 1. Identidad y etapa (compacta) */}
        <View style={styles.headerCard}>
          <View style={styles.headerRow}>
            {/* 7 toques seguidos al avatar: logro secreto */}
            <Pressable onPress={handleAvatarTap} accessible={false}>
              <View style={[styles.avatar, { borderColor: stage.color }]}>
                <Text style={styles.avatarText}>
                  {user?.nombre ? user.nombre.substring(0, 2).toUpperCase() : 'FL'}
                </Text>
              </View>
            </Pressable>
            <View style={styles.headerInfo}>
              <Text style={styles.userName} numberOfLines={1}>
                {[user?.nombre, user?.apellido].filter(Boolean).join(' ') || 'Jardinero F.L.O.R.A.'}
              </Text>
              <Text style={styles.userEmail} numberOfLines={1}>
                {user?.email || 'usuario@flora.cl'}
              </Text>
              <View style={[styles.stageTag, { backgroundColor: `${stage.color}22` }]}>
                <MaterialCommunityIcons name={stage.icon} size={14} color={colors.primaryDark} />
                <Text style={[styles.stageTagText, { color: colors.primaryDark }]}>
                  {stage.name} · Nivel {stage.level}
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.stageTrack}>
            <View style={[styles.stageFill, { width: `${Math.round(stageProgress * 100)}%`, backgroundColor: stage.color }]} />
          </View>
          {nextStage ? (
            <View style={styles.stageHintRow}>
              <Text style={styles.stageHintInline}>
                {nextStage.min - bestStreak} {plural(nextStage.min - bestStreak, 'día', 'días')} de racha para
              </Text>
              <MaterialCommunityIcons name={nextStage.icon} size={14} color={colors.primaryDark} />
              <Text style={styles.stageHintInline}>{nextStage.name}</Text>
            </View>
          ) : (
            <Text style={styles.stageHint}>¡Alcanzaste la etapa máxima!</Text>
          )}
        </View>

        {/* 2. Métricas */}
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Ionicons name="flame" size={22} color={streak.current > 0 ? FIRE : colors.border} />
            <Text style={styles.statNumber}>{streak.current}</Text>
            <Text style={styles.statLabel}>Racha actual</Text>
          </View>
          <View style={styles.statCard}>
            <Ionicons name="trophy" size={22} color={GOLD} />
            <Text style={styles.statNumber}>{bestStreak}</Text>
            <Text style={styles.statLabel}>Mejor racha</Text>
          </View>
          <View style={styles.statCard}>
            <Ionicons name="leaf" size={22} color={colors.primary} />
            <Text style={styles.statNumber}>{plants.length}</Text>
            <Text style={styles.statLabel}>{plural(plants.length, 'Planta', 'Plantas')}</Text>
          </View>
        </View>

        {/* 3. Logros (resumen; el detalle se abre en un modal) */}
        <View style={styles.card}>
          <TouchableOpacity
            style={styles.row}
            onPress={() => openModal('normales')}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel={`Logros, ${unlockedCount} de ${achievements.length}. Toca para ver el detalle`}
          >
            <View style={[styles.rowIcon, { backgroundColor: `${GOLD}26` }]}>
              <Ionicons name="trophy" size={18} color={GOLD} />
            </View>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>Logros</Text>
              <Text style={styles.rowSub} numberOfLines={1}>
                {nextAchievement
                  ? `Próximo: ${nextAchievement.title} (${nextAchievement.value}/${nextAchievement.target})`
                  : '¡Conseguiste todos!'}
              </Text>
            </View>
            <Text style={styles.rowCount}>
              {unlockedCount}/{achievements.length}
            </Text>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </TouchableOpacity>

          {/* Tira de medallas: de un vistazo qué está conseguido */}
          <View style={styles.medalRow}>
            {achievements.map((item) => (
              <View key={item.id} style={[styles.medal, { backgroundColor: item.unlocked ? item.color : '#E0E0E0' }]}>
                <Ionicons name={item.unlocked ? item.icon : 'lock-closed'} size={13} color={item.unlocked ? '#FFFFFF' : '#9E9E9E'} />
              </View>
            ))}
          </View>

          <View style={styles.divider} />

          <TouchableOpacity
            style={styles.row}
            onPress={() => openModal('secretos')}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel={`Logros secretos, ${secretIds.length} de ${SECRETS.length}. Toca para ver el detalle`}
          >
            <View style={[styles.rowIcon, { backgroundColor: colors.tint }]}>
              <Ionicons name="help" size={18} color={colors.primaryDark} />
            </View>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>Logros secretos</Text>
              <Text style={styles.rowSub}>Descubre los Easter eggs</Text>
            </View>
            <Text style={styles.rowCount}>
              {secretIds.length}/{SECRETS.length}
            </Text>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </TouchableOpacity>
        </View>

        {/* 4. Accesos rápidos: Recordatorios, Servidor y Papelera */}
        <View style={styles.card}>
          <View style={styles.row}>
            <View style={[styles.rowIcon, { backgroundColor: colors.tint }]}>
              <Ionicons
                name={supported && enabled ? 'notifications' : 'notifications-off-outline'}
                size={18}
                color={supported && enabled ? colors.accent : colors.textMuted}
              />
            </View>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>Recordatorios de riego</Text>
              <Text style={styles.rowSub} numberOfLines={1}>
                {reminderSub}
              </Text>
            </View>
            {supported && enabled ? (
              <TouchableOpacity
                onPress={sendTest}
                style={styles.iconButton}
                accessibilityRole="button"
                accessibilityLabel="Enviar notificación de prueba"
              >
                <Ionicons name="paper-plane-outline" size={16} color={colors.primaryDark} />
              </TouchableOpacity>
            ) : null}
            <Switch
              value={supported && enabled}
              onValueChange={setReminders}
              disabled={!supported}
              trackColor={{ false: '#D0D0D0', true: colors.primaryLight }}
              thumbColor={supported && enabled ? colors.primary : '#F4F4F4'}
              accessibilityLabel="Activar recordatorios de riego"
            />
          </View>

          <View style={styles.divider} />

          <View style={styles.row}>
            <View style={[styles.rowIcon, { backgroundColor: colors.tint }]}>
              <Ionicons name={isOnline ? 'cloud-done' : 'cloud-offline'} size={18} color={isOnline ? colors.success : colors.warning} />
            </View>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>Estado del servidor</Text>
              <Text style={[styles.rowSub, { color: isOnline ? colors.success : colors.warning }]} numberOfLines={1}>
                {isOnline ? 'Conectado' : 'Sin conexión (modo local)'}
                {pendingCount > 0
                  ? ` · ${pendingCount} ${plural(pendingCount, 'pendiente', 'pendientes')}`
                  : ''}
              </Text>
            </View>
          </View>

          <View style={styles.divider} />

          {/* Papelera de plantas (eliminación suave: se pueden restaurar durante 7 días) */}
          <TouchableOpacity
            style={styles.row}
            onPress={() => navigation.navigate('PlantTrash')}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel={`Papelera de plantas, ${trashCount} ${plural(trashCount, 'planta', 'plantas')}`}
          >
            <View style={[styles.rowIcon, { backgroundColor: colors.tint }]}>
              <Ionicons name="trash-outline" size={18} color={colors.textMuted} />
            </View>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>Papelera de plantas</Text>
              <Text style={styles.rowSub}>
                {trashCount > 0
                  ? `${trashCount} ${plural(trashCount, 'planta', 'plantas')} que puedes restaurar`
                  : 'Vacía'}
              </Text>
            </View>
            {trashCount > 0 ? (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{trashCount}</Text>
              </View>
            ) : null}
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </TouchableOpacity>
        </View>

        {/* 4b. Mascota: GIF o modo ligero, y gorro */}
        <MascotSettings />

        {/* 5. Temas por rango botánico (se despliega al tocar) */}
        <View style={styles.card}>
          <TouchableOpacity
            style={styles.row}
            onPress={() => {
              haptic('tap');
              setThemesOpen((open) => !open);
            }}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityState={{ expanded: themesOpen }}
            accessibilityLabel="Temas de la app"
          >
            <View style={[styles.rowIcon, { backgroundColor: colors.tint }]}>
              <Ionicons name="color-palette-outline" size={18} color={colors.primaryDark} />
            </View>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>Temas</Text>
              <Text style={styles.rowSub}>Se desbloquean con tu rango botánico</Text>
            </View>
            <Ionicons name={themesOpen ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textMuted} />
          </TouchableOpacity>
          {themesOpen ? <ThemePicker /> : null}
        </View>

        {/* 6. Cierre de sesión */}
        <TouchableOpacity
          style={styles.logoutButton}
          onPress={handleLogout}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Cerrar sesión de la cuenta"
        >
          <Ionicons name="log-out-outline" size={20} color={colors.danger} />
          <Text style={styles.logoutText}>Cerrar sesión segura</Text>
        </TouchableOpacity>

        {/* 5 toques seguidos abren el panel oculto de demostración */}
        <SecretTapArea taps={5} onUnlock={() => setDemoOpen(true)} style={styles.versionArea}>
          <Text style={styles.versionText}>F.L.O.R.A. {APP_VERSION} • Duoc UC Portafolio de Título</Text>
        </SecretTapArea>
      </ScrollView>

      {/* Modal de logros (normales y secretos) */}
      <Modal visible={logrosTab !== null} animationType="slide" onRequestClose={() => setLogrosTab(null)}>
        <SafeAreaView style={styles.container} edges={['top', 'left', 'right', 'bottom']}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Logros</Text>
            <TouchableOpacity
              onPress={() => setLogrosTab(null)}
              style={styles.closeButton}
              accessibilityRole="button"
              accessibilityLabel="Cerrar logros"
            >
              <Ionicons name="close" size={22} color={colors.text} />
            </TouchableOpacity>
          </View>

          <View style={styles.tabs}>
            {[
              { id: 'normales', label: `Logros ${unlockedCount}/${achievements.length}` },
              { id: 'secretos', label: `Secretos ${secretIds.length}/${SECRETS.length}` },
            ].map((tab) => {
              const active = logrosTab === tab.id;
              return (
                <TouchableOpacity
                  key={tab.id}
                  style={[styles.tab, active && styles.tabActive]}
                  onPress={() => setLogrosTab(tab.id)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                >
                  <Text style={[styles.tabText, active && styles.tabTextActive]}>{tab.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <ScrollView contentContainerStyle={styles.modalContent} showsVerticalScrollIndicator={false}>
            {logrosTab === 'secretos'
              ? SECRETS.map((secret) => {
                  const found = secretIds.includes(secret.id);
                  return (
                    <View
                      key={secret.id}
                      style={[styles.achRow, !found && styles.secretLocked]}
                      accessibilityLabel={found ? `${secret.title}: ${secret.text}` : 'Logro secreto por descubrir'}
                    >
                      <View style={[styles.achIcon, { backgroundColor: found ? secret.color : '#E0E0E0' }]}>
                        <Ionicons name={found ? secret.icon : 'help'} size={20} color={found ? '#FFFFFF' : '#9E9E9E'} />
                      </View>
                      <View style={styles.rowText}>
                        <Text style={styles.achTitle}>{found ? secret.title : '???'}</Text>
                        <Text style={[styles.achText, !found && styles.riddle]}>
                          {found ? secret.text : SHOW_SECRET_RIDDLES ? secret.riddle : 'Sigue cuidando tus plantas…'}
                        </Text>
                      </View>
                      {found ? <Text style={[styles.achDone, { color: colors.success }]}>¡Descubierto!</Text> : null}
                    </View>
                  );
                })
              : achievements.map((item) => (
                  <View
                    key={item.id}
                    style={[styles.achRow, !item.unlocked && styles.achRowLocked]}
                    accessibilityLabel={`${item.title}: ${item.unlocked ? 'conseguido' : `${item.value} de ${item.target}`}`}
                  >
                    <View style={[styles.achIcon, { backgroundColor: item.unlocked ? item.color : '#E0E0E0' }]}>
                      <Ionicons
                        name={item.unlocked ? item.icon : 'lock-closed'}
                        size={20}
                        color={item.unlocked ? '#FFFFFF' : '#9E9E9E'}
                      />
                    </View>
                    <View style={styles.rowText}>
                      <Text style={styles.achTitle}>{item.title}</Text>
                      <Text style={styles.achText}>{item.text}</Text>
                      {!item.unlocked ? (
                        <View style={styles.achProgressWrap}>
                          <View style={styles.achTrack}>
                            <View style={[styles.achFill, { width: `${Math.round((item.value / item.target) * 100)}%` }]} />
                          </View>
                          <Text style={styles.achProgressText}>
                            {item.value}/{item.target}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    {item.unlocked ? <Text style={[styles.achDone, { color: colors.success }]}>¡Conseguido!</Text> : null}
                  </View>
                ))}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      <DemoPanel visible={demoOpen} onClose={() => setDemoOpen(false)} />
    </SafeAreaView>
  );
}

const makeStyles = (colors) => ({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.lg },

  headerCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderColor: colors.tint,
    borderWidth: 1,
    ...shadow.sm,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center' },
  headerInfo: { flex: 1, marginLeft: spacing.md },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.primary,
    borderWidth: 3,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: { color: colors.surface, fontSize: typography.size.lg, fontWeight: typography.weight.bold },
  userName: { fontSize: typography.size.md, fontWeight: typography.weight.bold, color: colors.primaryDark },
  userEmail: { fontSize: typography.size.xs, color: colors.textMuted, marginTop: 1 },
  stageTag: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 3,
    borderRadius: radius.pill,
    marginTop: 6,
  },
  stageTagText: { fontWeight: typography.weight.semibold, fontSize: typography.size.xs },
  stageTrack: {
    alignSelf: 'stretch',
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.tint,
    marginTop: spacing.sm + 2,
    overflow: 'hidden',
  },
  stageFill: { height: 7, borderRadius: 4 },
  stageHint: { fontSize: typography.size.xs, color: colors.textMuted, fontWeight: typography.weight.medium, marginTop: 6, textAlign: 'center' },
  stageHintRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginTop: 6,
  },
  stageHintInline: { fontSize: typography.size.xs, color: colors.textMuted, fontWeight: typography.weight.medium },

  statsRow: { flexDirection: 'row', marginBottom: spacing.sm, marginHorizontal: -4 },
  statCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.sm,
    alignItems: 'center',
    marginHorizontal: 4,
    borderColor: colors.tint,
    borderWidth: 1,
    ...shadow.sm,
  },
  statNumber: { fontSize: typography.size.lg, fontWeight: typography.weight.bold, color: colors.primaryDark, marginVertical: 1 },
  statLabel: { fontSize: typography.size.xs, color: colors.textMuted, fontWeight: typography.weight.medium },

  // Tarjeta con filas (logros, accesos rápidos, temas)
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    marginBottom: spacing.sm,
    borderColor: colors.tint,
    borderWidth: 1,
    overflow: 'hidden',
    ...shadow.sm,
  },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.md, paddingVertical: spacing.sm + 2, minHeight: 56 },
  rowIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, marginHorizontal: spacing.sm + 2 },
  rowTitle: { fontSize: typography.size.sm, fontWeight: typography.weight.bold, color: colors.text },
  rowSub: { fontSize: typography.size.xs, color: colors.textMuted, marginTop: 1 },
  rowCount: { fontSize: typography.size.sm, fontWeight: typography.weight.semibold, color: colors.accent, marginRight: 6 },
  divider: { height: 1, backgroundColor: colors.tint, marginHorizontal: spacing.md },
  iconButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.tint,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  badge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    marginRight: 6,
  },
  badgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: typography.weight.bold },
  medalRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: spacing.md, paddingBottom: spacing.sm + 2 },
  medal: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },

  // Modal de logros
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: spacing.md, paddingBottom: spacing.sm },
  modalTitle: { fontSize: typography.size.lg, fontWeight: typography.weight.bold, color: colors.primaryDark },
  closeButton: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center' },
  tabs: { flexDirection: 'row', marginHorizontal: spacing.md, backgroundColor: colors.tint, borderRadius: radius.pill, padding: 3 },
  tab: { flex: 1, paddingVertical: 8, borderRadius: radius.pill, alignItems: 'center' },
  tabActive: { backgroundColor: colors.surface, ...shadow.sm },
  tabText: { fontSize: typography.size.xs, fontWeight: typography.weight.semibold, color: colors.textMuted },
  tabTextActive: { color: colors.primaryDark },
  modalContent: { padding: spacing.md, paddingBottom: spacing.xl },
  achRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.sm + 4,
    marginBottom: spacing.sm,
    borderColor: colors.tint,
    borderWidth: 1,
  },
  achRowLocked: { backgroundColor: '#FAFAFA' },
  secretLocked: { backgroundColor: colors.tint, borderStyle: 'dashed', borderColor: colors.border },
  riddle: { fontStyle: 'italic' },
  achIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  achTitle: { fontSize: typography.size.sm, fontWeight: typography.weight.bold, color: colors.text },
  achText: { fontSize: typography.size.xs, color: colors.textMuted, marginTop: 2 },
  achDone: { fontSize: typography.size.xs, fontWeight: typography.weight.bold },
  achProgressWrap: { flexDirection: 'row', alignItems: 'center', marginTop: 6 },
  achTrack: { flex: 1, height: 6, borderRadius: 3, backgroundColor: '#E8E8E8', overflow: 'hidden' },
  achFill: { height: 6, borderRadius: 3, backgroundColor: colors.primary },
  achProgressText: { fontSize: 11, fontWeight: typography.weight.semibold, color: colors.textMuted, marginLeft: 8 },

  logoutButton: {
    flexDirection: 'row',
    backgroundColor: colors.dangerTint,
    borderRadius: radius.md,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderColor: '#FFCDD2',
    borderWidth: 1,
  },
  logoutText: { color: colors.danger, fontWeight: typography.weight.bold, fontSize: typography.size.sm, marginLeft: 8 },
  versionArea: { paddingVertical: spacing.md, marginTop: spacing.xs },
  versionText: { textAlign: 'center', color: colors.textMuted, fontSize: typography.size.xs },
});
