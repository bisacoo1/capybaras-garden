import { useCallback, useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import {
  Animated as RNAnimated,
  Easing as RNEasing,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ImageStyle,
  type LayoutChangeEvent,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as SplashScreen from 'expo-splash-screen';
import {
  Easing,
  interpolate,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import {
  Canvas,
  FilterMode,
  Image as SkiaImage,
  Mask,
  MipmapMode,
  useImage,
} from '@shopify/react-native-skia';
import {
  INTRO_ASSETS,
  INTRO_IMAGE_SOURCES,
  LOADING_ART,
  LOADING_BAR,
  OPENING_IMAGE_SOURCES,
  RUNNER_FRAMES,
} from './openingAssets';
import {
  INTRO_SEEN_STORAGE_KEY,
  LOADING_TIPS,
  fitCanvas,
  getLoadingArtKey,
  pickTipIndex,
  runnerFrameAt,
  smoothProgress,
  weightedProgress,
  type LoadingArtKey,
} from './openingRules';
import {
  checkLocalSave,
  checkServerStatus,
  createIntroVoicePlayer,
  preloadFonts,
  preloadSoundBank,
  retryLocalSave,
  startOpeningImagePreload,
  waitForPlayerLoaded,
} from './bootLoader';
import { useGameStore } from './gameStore';

export type OpeningCompleteInfo = {
  maintenance: boolean;
  serverOffsetMs: number;
};

const SPLASH_BACKGROUND = '#FBE3BD';
const INTRO_DURATION_MS = 3000;
const MIN_LOADING_MS = 1500;
const TITLE_FADE_MS = 400;
const MEDIA_TASK_COUNT = 3; // intro voice, sound bank, fonts

const SAMPLING = { filter: FilterMode.Nearest, mipmap: MipmapMode.None };

// Nearest-neighbor scaling for the pixel-art pieces (web honors
// image-rendering; native draws the Skia/masked layers pixel-crisp too).
const PIXEL_ART_STYLE =
  Platform.OS === 'web' ? ({ imageRendering: 'pixelated' } as unknown as ImageStyle) : undefined;

function hideNativeSplash() {
  if (Platform.OS === 'web') return;
  SplashScreen.hideAsync().catch(() => {});
}

// Runs the whole opening exactly once per app start (it lives in the root
// component, so returning from the background never replays it): native
// splash -> B-rad intro -> loading -> fade into the title screen.
export default function OpeningSequence({
  children,
}: {
  children: (info: OpeningCompleteInfo) => ReactNode;
}) {
  const [phase, setPhase] = useState<'preparing' | 'intro' | 'loading' | 'fading' | 'done'>(
    'preparing',
  );
  const [isFirstLaunch, setIsFirstLaunch] = useState(false);
  const introPlayerRef = useRef<AudioPlayer | null>(null);
  const [displayedProgress, setDisplayedProgress] = useState(0);
  const [runnerFrame, setRunnerFrame] = useState(0);
  const [saveError, setSaveError] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [artKey, setArtKey] = useState<LoadingArtKey>(() => getLoadingArtKey());
  const [serverInfo, setServerInfo] = useState<OpeningCompleteInfo>({
    maintenance: false,
    serverOffsetMs: 0,
  });

  const startedRef = useRef(false);
  const firstLaunchRef = useRef(false);
  const countsRef = useRef({ imagesDone: 0, mediaDone: 0, save: false, server: false });
  const targetRef = useRef(0);
  const displayedRef = useRef(0);
  const loadingStartedAtRef = useRef(0);
  const serverInfoRef = useRef<OpeningCompleteInfo>({ maintenance: false, serverOffsetMs: 0 });
  const retryingRef = useRef(false);

  const bumpTarget = useCallback(() => {
    const counts = countsRef.current;
    const target = weightedProgress({
      images: counts.imagesDone / OPENING_IMAGE_SOURCES.length,
      media: counts.mediaDone / MEDIA_TASK_COUNT,
      save: counts.save ? 1 : 0,
      server: counts.server ? 1 : 0,
    });
    targetRef.current = target;
  }, []);

  const enterLoading = useCallback((finishedNaturally: boolean) => {
    if (finishedNaturally && firstLaunchRef.current) {
      firstLaunchRef.current = false;
      AsyncStorage.setItem(INTRO_SEEN_STORAGE_KEY, 'true').catch(() => {});
    }
    setArtKey(getLoadingArtKey(Date.now() + serverInfoRef.current.serverOffsetMs));
    loadingStartedAtRef.current = Date.now();
    displayedRef.current = 0;
    setDisplayedProgress(0);
    setRunnerFrame(0);
    setPhase('loading');
  }, []);

  const handleIntroFinish = useCallback(() => enterLoading(true), [enterLoading]);
  const handleIntroSkip = useCallback(() => enterLoading(false), [enterLoading]);

  const handleRetrySave = useCallback(() => {
    if (retryingRef.current) return;
    retryingRef.current = true;
    setRetrying(true);
    void retryLocalSave().then((ok) => {
      retryingRef.current = false;
      setRetrying(false);
      if (!ok) return;
      countsRef.current.save = true;
      setSaveError(false);
      bumpTarget();
    });
  }, [bumpTarget]);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    let cancelled = false;

    const mediaDone = () => {
      if (countsRef.current.mediaDone >= MEDIA_TASK_COUNT) return;
      countsRef.current.mediaDone += 1;
      bumpTarget();
    };

    void (async () => {
      try {
        await setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: false });
      } catch {
        // Best effort; the title screen configures audio again on mount.
      }
      if (cancelled) return;

      const player = createIntroVoicePlayer();
      introPlayerRef.current = player;

      let firstLaunch = false;
      try {
        firstLaunch = (await AsyncStorage.getItem(INTRO_SEEN_STORAGE_KEY)) !== 'true';
      } catch {
        firstLaunch = false;
      }
      if (cancelled) return;
      firstLaunchRef.current = firstLaunch;
      setIsFirstLaunch(firstLaunch);

      // Everything loads from here, concurrently: the intro plays on top of
      // work that is already finishing underneath it.
      const introSoundReady = waitForPlayerLoaded(player).then(() => {
        mediaDone();
      });
      void preloadSoundBank().then(() => {
        mediaDone();
      });
      void preloadFonts().then(() => {
        mediaDone();
      });

      const imagePromises = startOpeningImagePreload(() => {
        countsRef.current.imagesDone += 1;
        bumpTarget();
      });
      const introImagesReady = Promise.all(imagePromises.slice(0, INTRO_IMAGE_SOURCES.length));

      void checkLocalSave().then((ok) => {
        if (cancelled) return;
        if (ok) {
          countsRef.current.save = true;
          bumpTarget();
        } else {
          setSaveError(true);
        }
      });

      void checkServerStatus().then((result) => {
        if (cancelled) return;
        countsRef.current.server = true;
        serverInfoRef.current = {
          maintenance: result.maintenance,
          serverOffsetMs: result.offsetMs,
        };
        setServerInfo(serverInfoRef.current);
        bumpTarget();
      });

      // The native splash hides once the intro's images and voice are
      // ready — but never stall on a slow asset: after 3.5s the intro plays
      // with whatever is ready and stragglers pop in when they land (the
      // voice starts as soon as its player finishes loading).
      await Promise.race([
        Promise.all([introImagesReady, introSoundReady]),
        new Promise<void>((resolve) => setTimeout(resolve, 3500)),
      ]);
      if (cancelled) return;
      hideNativeSplash();
      setPhase('intro');
    })().catch((error: unknown) => {
      console.error('Unable to finish preparing the opening sequence.', error);
      if (!cancelled) {
        hideNativeSplash();
        setPhase('intro');
      }
    });

    return () => {
      cancelled = true;
    };
  }, [bumpTarget]);

  // Stop and release the intro voice as soon as the intro is left (skip or
  // natural fade-out). The intro's own cleanup pauses it on unmount.
  useEffect(() => {
    if (phase !== 'loading' && phase !== 'fading' && phase !== 'done') return;
    const player = introPlayerRef.current;
    if (!player) return;
    introPlayerRef.current = null;
    try {
      player.pause();
      player.remove();
    } catch {
      // Already released.
    }
  }, [phase]);

  // Smooth the displayed progress toward the finished total (never backwards)
  // and hold the loading screen for at least MIN_LOADING_MS.
  useEffect(() => {
    if (phase !== 'loading' && phase !== 'fading') return;
    const interval = setInterval(() => {
      const now = Date.now();
      displayedRef.current = smoothProgress(displayedRef.current, targetRef.current, 50);
      setDisplayedProgress(displayedRef.current);
      setRunnerFrame(runnerFrameAt(now - loadingStartedAtRef.current));
      if (
        phase === 'loading' &&
        targetRef.current >= 1 &&
        now - loadingStartedAtRef.current >= MIN_LOADING_MS
      ) {
        setPhase('fading');
      }
    }, 50);
    return () => clearInterval(interval);
  }, [phase]);

  // RN's built-in Animated (not Reanimated): on web it runs through
  // requestAnimationFrame, which works everywhere, including mobile
  // Safari, where Reanimated's web animations can stay frozen.
  const [fadeOpacity] = useState(() => new RNAnimated.Value(1));
  useEffect(() => {
    if (phase !== 'fading') return;
    fadeOpacity.setValue(1);
    RNAnimated.timing(fadeOpacity, {
      toValue: 0,
      duration: TITLE_FADE_MS,
      easing: RNEasing.in(RNEasing.ease),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
    const timer = setTimeout(() => setPhase('done'), TITLE_FADE_MS + 50);
    return () => clearTimeout(timer);
  }, [fadeOpacity, phase]);

  const info: OpeningCompleteInfo = {
    maintenance: serverInfo.maintenance,
    serverOffsetMs: serverInfo.serverOffsetMs,
  };

  if (phase === 'preparing') {
    // Behind the native splash (plain on web, where there is none).
    return <View style={{ flex: 1, backgroundColor: SPLASH_BACKGROUND }} />;
  }

  if (phase === 'intro') {
    return (
      <StudioIntro
        playerRef={introPlayerRef}
        isFirstLaunch={isFirstLaunch}
        onFinish={handleIntroFinish}
        onSkip={handleIntroSkip}
      />
    );
  }

  const loadingScreen = (
    <LoadingScreen
      progress={displayedProgress}
      runnerFrame={runnerFrame}
      artKey={artKey}
      saveError={saveError}
      retrying={retrying}
      onRetry={handleRetrySave}
    />
  );

  if (phase === 'loading') return loadingScreen;

  if (phase === 'fading') {
    return (
      <View style={styles.fill}>
        {children(info)}
        <RNAnimated.View style={[StyleSheet.absoluteFill, { opacity: fadeOpacity }]} pointerEvents="none">
          {loadingScreen}
        </RNAnimated.View>
      </View>
    );
  }

  return <>{children(info)}</>;
}

// Size of the actual area the sequence is rendered into, plus the contain
// scale (min of width/1920, height/1080) used to size UI elements. Starts
// from the window size, then tracks the container's measured layout on
// every resize/rotation so the stage always fills the space it really has.
function useCanvasFit() {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const [measured, setMeasured] = useState<{ width: number; height: number } | null>(null);
  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const { width: nextWidth, height: nextHeight } = event.nativeEvent.layout;
    if (!(nextWidth > 0) || !(nextHeight > 0)) return;
    setMeasured((current) =>
      current &&
      Math.round(current.width) === Math.round(nextWidth) &&
      Math.round(current.height) === Math.round(nextHeight)
        ? current
        : { width: nextWidth, height: nextHeight },
    );
  }, []);
  const width = measured?.width ?? windowWidth;
  const height = measured?.height ?? windowHeight;
  const scale = fitCanvas(width, height).scale;
  return { width, height, scale, onLayout };
}

// Full-bleed stage: the art covers the whole screen (no letterbox bands or
// seams at any aspect ratio) and children position themselves against the
// real screen size using the contain scale for element sizes. At exactly
// 16:9 this reproduces the 1920x1080 canvas layout pixel for pixel.
function ScreenStage({
  backdropSource,
  children,
}: {
  backdropSource: number;
  children: (stage: { width: number; height: number; scale: number }) => ReactNode;
}): ReactElement {
  const { width, height, scale, onLayout } = useCanvasFit();
  return (
    <View style={[styles.fill, { backgroundColor: SPLASH_BACKGROUND }]} onLayout={onLayout}>
      {/* Explicit width/height, not inset edges: web browsers (mobile
          Safari) lay an inset-only image out at its natural size
          (1920x1080), so `cover` then zooms ~2x and crops the artwork. */}
      <Image
        source={backdropSource}
        style={{ position: 'absolute', left: 0, top: 0, width, height }}
        resizeMode="cover"
      />
      {children({ width, height, scale })}
    </View>
  );
}

function StudioIntro({
  playerRef,
  isFirstLaunch,
  onFinish,
  onSkip,
}: {
  playerRef: React.RefObject<AudioPlayer | null>;
  isFirstLaunch: boolean;
  onFinish: () => void;
  onSkip: () => void;
}) {
  const emblemSkia = useImage(INTRO_ASSETS.emblem);
  const shineSkia = useImage(INTRO_ASSETS.shine);
  const soundEnabled = useGameStore((state) => state.settings.soundEnabled);
  const { onLayout, scale: stageScale } = useCanvasFit();

  // RN Animated (RAF-driven on web) — see the intro fade note above:
  // Reanimated web animations stayed frozen on mobile Safari, leaving
  // the emblem at opacity 0.
  const [emblemScale] = useState(() => new RNAnimated.Value(0.3));
  const [emblemOpacity] = useState(() => new RNAnimated.Value(0));
  const [taglineOpacity] = useState(() => new RNAnimated.Value(0));
  const shineProgress = useSharedValue(0);
  // Shine sweep in logo-box pixels: fully off the left edge to fully off the
  // right edge. The Skia mask keeps it on the logo's opaque pixels only, so
  // the overshoot on both ends is invisible.
  const shineX = useDerivedValue(
    () => interpolate(shineProgress.value, [0, 1], [-180 * stageScale, 720 * stageScale]),
    [stageScale],
  );

  // Sound preference wins even mid-intro (e.g. the save finished hydrating
  // after the voice started): muted players play silently, not skipped.
  useEffect(() => {
    const player = playerRef.current;
    if (player) player.volume = soundEnabled ? 1 : 0;
  }, [playerRef, soundEnabled]);

  useEffect(() => {
    const player = playerRef.current;
    if (!player) return;
    player.loop = false;
    player.volume = useGameStore.getState().settings.soundEnabled ? 1 : 0;
    const startPlayback = () => {
      void player
        .seekTo(0)
        .then(() => {
          player.play();
        })
        .catch((error: unknown) => {
          console.error('Unable to play the intro voice.', error);
        });
    };
    let subscription: { remove: () => void } | null = null;
    if (player.isLoaded) {
      startPlayback();
    } else {
      subscription = player.addListener('playbackStatusUpdate', (status) => {
        if (!status.isLoaded) return;
        subscription?.remove();
        subscription = null;
        startPlayback();
      });
    }
    return () => {
      subscription?.remove();
      try {
        player.pause();
        void player.seekTo(0).catch(() => {});
      } catch {
        // Already released by the boot sequence.
      }
    };
  }, [playerRef]);

  useEffect(() => {
    const nativeDriver = Platform.OS !== 'web';
    RNAnimated.timing(emblemScale, {
      toValue: 1,
      duration: 450,
      easing: RNEasing.out(RNEasing.back(1.4)),
      useNativeDriver: nativeDriver,
    }).start();
    RNAnimated.sequence([
      RNAnimated.timing(emblemOpacity, {
        toValue: 1,
        duration: 450,
        easing: RNEasing.out(RNEasing.ease),
        useNativeDriver: nativeDriver,
      }),
      RNAnimated.delay(2150),
      RNAnimated.timing(emblemOpacity, {
        toValue: 0,
        duration: 400,
        easing: RNEasing.in(RNEasing.ease),
        useNativeDriver: nativeDriver,
      }),
    ]).start();
    RNAnimated.sequence([
      RNAnimated.delay(1350),
      RNAnimated.timing(taglineOpacity, {
        toValue: 1,
        duration: 300,
        easing: RNEasing.out(RNEasing.ease),
        useNativeDriver: nativeDriver,
      }),
      RNAnimated.delay(950),
      RNAnimated.timing(taglineOpacity, {
        toValue: 0,
        duration: 400,
        easing: RNEasing.in(RNEasing.ease),
        useNativeDriver: nativeDriver,
      }),
    ]).start();
    // Shared values are mutable handles by design; the lint rule cannot tell
    // this one apart from component props.
    // eslint-disable-next-line react-hooks/immutability
    shineProgress.value = withDelay(
      950,
      withTiming(1, { duration: 500, easing: Easing.inOut(Easing.ease) }),
    );
    const timer = setTimeout(onFinish, INTRO_DURATION_MS);
    return () => clearTimeout(timer);
  }, [emblemOpacity, emblemScale, onFinish, shineProgress, taglineOpacity]);


  return (
    <Pressable
      onLayout={onLayout}
      accessibilityRole="button"
      accessibilityLabel={isFirstLaunch ? 'B-rad intro' : 'Skip intro'}
      onPress={() => {
        if (isFirstLaunch) {
          // Browsers block un-gestured audio; a tap during the very first
          // intro still unlocks the voice, it just cannot skip ahead.
          const player = playerRef.current;
          if (player && !player.playing) {
            try {
              player.play();
            } catch {
              // Still blocked; the intro continues silently.
            }
          }
          return;
        }
        onSkip();
      }}
      style={styles.fill}
    >
      <ScreenStage backdropSource={INTRO_ASSETS.background}>
        {({ width, height, scale: s }) => (
          <>
            <RNAnimated.View
              pointerEvents="none"
              style={[
                {
                  position: 'absolute',
                  left: width / 2 - 360 * s,
                  top: height * (450 / 1080) - 278 * s,
                  transformOrigin: 'center',
                  width: 720 * s,
                  height: 556 * s,
                },
                { opacity: emblemOpacity, transform: [{ scale: emblemScale }] },
              ]}
            >
              <Image
                source={INTRO_ASSETS.emblem}
                style={{ position: 'absolute', left: 0, top: 0, width: 720 * s, height: 556 * s }}
                resizeMode="contain"
              />
              <Canvas
                style={{ position: 'absolute', left: 0, top: 0, width: 720 * s, height: 556 * s }}
                pointerEvents="none"
              >
                {emblemSkia && shineSkia ? (
                  <Mask
                    mask={
                      <SkiaImage
                        image={emblemSkia}
                        x={0}
                        y={0}
                        width={720 * s}
                        height={556 * s}
                        fit="contain"
                        sampling={SAMPLING}
                      />
                    }
                  >
                    <SkiaImage
                      image={shineSkia}
                      x={shineX}
                      y={-22 * s}
                      width={180 * s}
                      height={600 * s}
                      fit="contain"
                      sampling={SAMPLING}
                    />
                  </Mask>
                ) : null}
              </Canvas>
            </RNAnimated.View>
            <RNAnimated.View
              pointerEvents="none"
              style={[
                {
                  position: 'absolute',
                  left: width / 2 - 249 * s,
                  top: height * (900 / 1080) - 57 * s,
                  width: 498 * s,
                  height: 114 * s,
                },
                { opacity: taglineOpacity },
              ]}
            >
              <Image
                source={INTRO_ASSETS.tagline}
                style={{ position: 'absolute', left: 0, top: 0, width: 498 * s, height: 114 * s }}
                resizeMode="contain"
              />
            </RNAnimated.View>
          </>
        )}
      </ScreenStage>
    </Pressable>
  );
}

function LoadingScreen({
  progress,
  runnerFrame,
  artKey,
  saveError,
  retrying,
  onRetry,
}: {
  progress: number;
  runnerFrame: number;
  artKey: LoadingArtKey;
  saveError: boolean;
  retrying: boolean;
  onRetry: () => void;
}) {
  const [tipIndex, setTipIndex] = useState(() => Math.floor(Math.random() * LOADING_TIPS.length));

  useEffect(() => {
    const interval = setInterval(() => {
      setTipIndex((current) => pickTipIndex(current));
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  const clamped = Math.max(0, Math.min(1, progress));
  const art = LOADING_ART[artKey];

  return (
    <ScreenStage backdropSource={art}>
      {({ width: stageW, height: stageH, scale: s }) => {
        const barLeft = (stageW - 1500 * s) / 2;
        const barTop = stageH - 120 * s;
        const panelTop = stageH - 200 * s;
        return (
          <>
          <View
            style={{
              position: 'absolute',
              left: 0,
              top: panelTop,
              width: stageW,
              height: 200 * s,
              backgroundColor: 'rgba(43, 27, 20, 0.88)',
            }}
          />
          <Image
            source={LOADING_BAR.frame}
            style={[
              { position: 'absolute', left: barLeft, top: barTop, width: 1500 * s, height: 70 * s },
              PIXEL_ART_STYLE,
            ]}
            resizeMode="cover"
          />
          <View
            style={{
              position: 'absolute',
              left: barLeft,
              top: barTop,
              width: 1500 * s * clamped,
              height: 70 * s,
              overflow: 'hidden',
            }}
          >
            <Image
              source={LOADING_BAR.fill}
              style={[{ width: 1500 * s, height: 70 * s }, PIXEL_ART_STYLE]}
              resizeMode="cover"
            />
          </View>
          <Image
            source={RUNNER_FRAMES[runnerFrame % RUNNER_FRAMES.length]}
            style={[
              {
                position: 'absolute',
                left: barLeft + 1500 * s * clamped - 80 * s,
                top: panelTop - 55 * s,
                width: 160 * s,
                height: 160 * s,
                transform: [{ scaleX: -1 }],
              },
              PIXEL_ART_STYLE,
            ]}
            resizeMode="cover"
          />
          <Text
            style={{
              position: 'absolute',
              left: barLeft + 1515 * s,
              top: barTop + 9 * s,
              width: 180 * s,
              fontSize: 44 * s,
              lineHeight: 52 * s,
              fontWeight: '800',
              color: '#FFF1D6',
            }}
          >
            {`${Math.round(clamped * 100)}%`}
          </Text>
          <Text
            style={{
              position: 'absolute',
              left: 0,
              top: stageH - 92 * s,
              width: stageW,
              fontSize: 34 * s,
              lineHeight: 40 * s,
              textAlign: 'center',
              color: '#FFF1D6',
            }}
          >
            {LOADING_TIPS[tipIndex]}
          </Text>
          {saveError && (
            <View
              style={{
                position: 'absolute',
                left: stageW / 2 - 430 * s,
                top: stageH / 2 - 150 * s,
                width: 860 * s,
                paddingVertical: 36 * s,
                paddingHorizontal: 48 * s,
                borderRadius: 28 * s,
                borderWidth: Math.max(2, 4 * s),
                borderColor: '#FFF1D6',
                backgroundColor: 'rgba(43, 27, 20, 0.94)',
                alignItems: 'center',
              }}
            >
              <Text
                style={{
                  fontSize: 40 * s,
                  lineHeight: 48 * s,
                  fontWeight: '800',
                  color: '#FFF1D6',
                  textAlign: 'center',
                }}
              >
                Your garden save could not be loaded.
              </Text>
              <Text
                style={{
                  marginTop: 16 * s,
                  fontSize: 30 * s,
                  lineHeight: 38 * s,
                  color: '#FFF1D6',
                  textAlign: 'center',
                }}
              >
                It has been kept safe — nothing was overwritten.
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Retry loading your garden save"
                disabled={retrying}
                onPress={onRetry}
                style={{
                  marginTop: 32 * s,
                  minHeight: 64 * s,
                  paddingHorizontal: 72 * s,
                  borderRadius: 999,
                  borderWidth: Math.max(2, 3 * s),
                  borderColor: '#527C37',
                  backgroundColor: '#8ECF66',
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: retrying ? 0.6 : 1,
                }}
              >
                <Text
                  style={{ fontSize: 34 * s, lineHeight: 42 * s, fontWeight: '800', color: '#304720' }}
                >
                  {retrying ? 'Retrying…' : 'Retry'}
                </Text>
              </Pressable>
            </View>
          )}
          </>
        );
      }}
    </ScreenStage>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
