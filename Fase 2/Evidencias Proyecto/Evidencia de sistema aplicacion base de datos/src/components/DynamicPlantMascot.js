/**
 * Mascota (v2.9): GIF por emoción y nivel + gorro encima, con red de seguridad.
 */
import { NavigationContext } from '@react-navigation/native';
import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, Image, Pressable, StyleSheet, View } from 'react-native';
import PetContext from '../context/PetContext';
import { mascotPrefs, useMascotPrefs } from '../services/mascotPrefs';
import { haptic } from '../utils/haptics';
import { CACTUS_GIFS, GIFS_AVAILABLE, HAT_GIFS } from '../utils/mascotGifAssets';
import { gifEmotionFor, levelIndex, resolveHat } from '../utils/mascotGifLogic';
import { getMotion, makeBurst } from '../utils/mascotEffects';
import { getEffectiveMood } from '../utils/petFsm';
import LightMascot, { BurstParticle, useReduceMotion } from './DynamicPlantMascotLight';

const DEFAULT_W = 200;
const DEFAULT_H = 240;
const MAX_BURST_PARTICLES = 24;
const LOAD_TIMEOUT_MS = 6000;

function extractVisualStyle(style) {
  const flat = StyleSheet.flatten(style) || {};
  const w = typeof flat.width === 'number' ? flat.width : DEFAULT_W;
  const h = typeof flat.height === 'number' ? flat.height : DEFAULT_H;
  const frameStyle = {};

  if (typeof flat.borderRadius === 'number') frameStyle.borderRadius = flat.borderRadius;
  if (typeof flat.borderWidth === 'number') frameStyle.borderWidth = flat.borderWidth;
  if (flat.borderColor !== undefined) frameStyle.borderColor = flat.borderColor;
  if (flat.backgroundColor !== undefined) frameStyle.backgroundColor = flat.backgroundColor;

  return { w, h, frameStyle };
}

function useAppActive() {
  const [active, setActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => setActive(next === 'active'));
    return () => sub.remove();
  }, []);
  return active;
}

function useScreenFocused() {
  const navigation = useContext(NavigationContext);
  const [focused, setFocused] = useState(() => (navigation?.isFocused ? navigation.isFocused() : true));
  useEffect(() => {
    if (!navigation) return undefined;
    setFocused(navigation.isFocused());
    const offFocus = navigation.addListener('focus', () => setFocused(true));
    const offBlur = navigation.addListener('blur', () => setFocused(false));
    return () => {
      offFocus();
      offBlur();
    };
  }, [navigation]);
  return focused;
}

class GifBoundary extends React.Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.warn('[Mascota] error al dibujar el GIF, uso el modo ligero:', error?.message);
    this.props.onError?.(error?.message || 'error al dibujar el GIF');
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function GifMascot({
  expression,
  level,
  hatId,
  syncKey,
  w,
  h,
  frameStyle,
  resizeMode,
  label,
  interactive,
  onPress,
  isCelebrating,
  compact,
  onFailure,
  onLoaded,
}) {
  const emotion = gifEmotionFor(expression);
  const index = levelIndex(level);
  const cactusSource = CACTUS_GIFS[emotion]?.[index];
  const hatSource = hatId ? HAT_GIFS[emotion]?.[hatId] : null;

  useEffect(() => {
    mascotPrefs.armGuard();
    return () => {
      mascotPrefs.disarmGuard();
    };
  }, []);

  const [bursts, setBursts] = useState([]);
  const idRef = useRef(0);
  const nextId = useCallback(() => {
    idRef.current += 1;
    return idRef.current;
  }, []);
  const spawn = useCallback(
    (kind, count) => {
      const items = makeBurst(kind, count, { w, h, scale: compact ? 0.75 : 1, nextId });
      setBursts((prev) => [...prev, ...items].slice(-MAX_BURST_PARTICLES));
    },
    [w, h, compact, nextId]
  );
  const removeBurst = useCallback((id) => setBursts((prev) => prev.filter((b) => b.id !== id)), []);

  useEffect(() => {
    if (isCelebrating) spawn('confetti', compact ? 8 : 14);
  }, [isCelebrating]); // eslint-disable-line react-hooks/exhaustive-deps

  const handlePress = () => {
    haptic('tap');
    spawn(expression === 'angry' ? 'bolt' : expression === 'sleeping' ? 'zzz' : 'heart', compact ? 2 : 4);
    onPress?.();
  };

  useEffect(() => {
    if (!cactusSource) onFailure(`no hay archivo GIF para ${syncKey}`);
  }, [cactusSource, syncKey, onFailure]);

  if (!cactusSource) return null;

  const imageError = (event) =>
    onFailure(`error de imagen en ${syncKey}: ${event?.nativeEvent?.error ?? 'desconocido'}`);

  const resolvedResizeMode = resizeMode || 'contain';

  const body = (
    <View style={{ width: w, height: h }}>
      <View style={[styles.frame, frameStyle, { width: w, height: h }]}>
        <Image
          key={`c-${syncKey}`}
          source={cactusSource}
          style={{ width: '100%', height: '100%' }}
          resizeMode={resolvedResizeMode}
          fadeDuration={0}
          onLoad={onLoaded}
          onError={imageError}
        />
        {hatSource ? (
          <Image
            key={`h-${syncKey}`}
            source={hatSource}
            style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]}
            resizeMode={resolvedResizeMode}
            fadeDuration={0}
            onError={imageError}
          />
        ) : null}
      </View>
      {bursts.map((spec) => (
        <BurstParticle key={spec.id} spec={spec} w={w} h={h} onDone={removeBurst} />
      ))}
    </View>
  );

  if (interactive) {
    return (
      <Pressable
        onPress={handlePress}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint="Toca para acariciarla"
        style={styles.container}
      >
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

export default function DynamicPlantMascot(props) {
  const {
    due = 0,
    overdue = 0,
    streakDays = 0,
    isCelebrating = false,
    resizeMode = 'contain',
    style,
    petName = 'Tu mascota',
    interactive = false,
    onPress,
    compact = false,
    level,
    hat,
  } = props;

  const prefs = useMascotPrefs();
  const pet = useContext(PetContext);
  const reduceMotion = useReduceMotion();
  const appActive = useAppActive();
  const focused = useScreenFocused();
  const [failed, setFailed] = useState(false);
  const [loadedKey, setLoadedKey] = useState(null);

  useEffect(() => {
    const sub = AppState.addEventListener('memoryWarning', () => {
      mascotPrefs.markSessionLight('poca memoria (aviso de iOS)');
    });
    return () => sub.remove();
  }, []);

  const handleFailure = useCallback((reason) => {
    console.warn('[Mascota] modo ligero:', reason);
    setFailed(true);
    mascotPrefs.markSessionLight(typeof reason === 'string' ? reason : 'error desconocido');
  }, []);

  useEffect(() => {
    if (!GIFS_AVAILABLE) {
      mascotPrefs.setDiagnosticNote('GIFS_AVAILABLE=false: mapa sin archivos GIF compilados');
    } else if (reduceMotion) {
      mascotPrefs.setDiagnosticNote('reducir movimiento activado en el sistema');
    }
  }, [reduceMotion]);

  // Si el usuario vuelve a elegir GIF en Perfil (o se limpian los avisos), se reintenta
  useEffect(() => {
    if (prefs.gifActive) setFailed(false);
  }, [prefs.gifActive]);

  const expression = getEffectiveMood({ due, overdue, streakDays, isCelebrating });
  const best = pet ? Math.max(pet.streak?.best ?? 0, pet.streak?.current ?? 0) : streakDays;
  const hatId = resolveHat(hat ?? prefs.hat, best);
  const stageLevel = level ?? pet?.stage?.level ?? 1;
  const syncKey = `${gifEmotionFor(expression)}-${levelIndex(stageLevel)}-${hatId}`;
  const loaded = loadedKey === syncKey;

  const gifMode = GIFS_AVAILABLE && prefs.gifActive && !failed && !reduceMotion;
  const gifVisible = gifMode && appActive && focused;

  useEffect(() => {
    if (!gifVisible || loaded) return undefined;
    const timer = setTimeout(
      () => handleFailure(`el GIF ${syncKey} no cargó en 6 segundos`),
      LOAD_TIMEOUT_MS
    );
    return () => clearTimeout(timer);
  }, [gifVisible, loaded, syncKey, handleFailure]);

  if (!gifMode) return <LightMascot {...props} />;

  const { w, h, frameStyle } = extractVisualStyle([styles.image, style]);
  if (!gifVisible) return <View style={[styles.container, { width: w, height: h }]} />;

  return (
    <View style={[styles.container, { width: w, height: h }]}>
      {!loaded ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <LightMascot {...props} />
        </View>
      ) : null}
      <View
        style={[StyleSheet.absoluteFill, { opacity: loaded ? 1 : 0 }]}
        pointerEvents={loaded ? 'auto' : 'none'}
      >
        <GifBoundary
          onError={(msg) => handleFailure(`error al dibujar el GIF: ${msg}`)}
          fallback={<LightMascot {...props} />}
        >
          <GifMascot
            expression={expression}
            level={stageLevel}
            hatId={hatId}
            syncKey={syncKey}
            w={w}
            h={h}
            frameStyle={frameStyle}
            resizeMode={resizeMode}
            label={`${petName} está ${getMotion(expression).label}`}
            interactive={interactive}
            onPress={onPress}
            isCelebrating={isCelebrating}
            compact={compact}
            onFailure={handleFailure}
            onLoaded={() => setLoadedKey(syncKey)}
          />
        </GifBoundary>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  frame: {
    overflow: 'hidden',
  },
  image: {
    width: DEFAULT_W,
    height: DEFAULT_H,
  },
});
