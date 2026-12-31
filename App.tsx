import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  AppState,
  BackHandler,
  Image,
  Modal,
  Platform,
  PixelRatio,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import OpeningSequence from './OpeningSequence';
import * as ScreenOrientation from 'expo-screen-orientation';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import AccountPanel from './AccountPanel';
import {
  Canvas,
  FilterMode,
  Image as SkiaImage,
  MipmapMode,
  useImage,
} from '@shopify/react-native-skia';
import GardenScreen from './GardenScreen';
import Snowfall from './Snowfall';
import SnowConfettiOverlay from './SnowConfettiOverlay';
import { NEW_YEAR_MENU_ASSETS } from './newYearAssets';
import FireworksEvent from './FireworksEvent';
import { useSupabaseSession } from './eventTickets';
import { useAccountSaveAutosync } from './accountSave';
import MusicVolumeControl from './MusicVolumeControl';
import { useGameStore } from './gameStore';
import HowToPlay, { hasSeenTutorial, markTutorialSeen } from './HowToPlay';
import {
  cancelGardenAlerts,
  getGardenAlertsPreference,
  scheduleGardenAlertsForBackground,
  setGardenAlertsPreference,
} from './gardenAlerts';
import {
  clearDeferredInstallPrompt,
  getDeferredInstallPrompt,
  INSTALL_PROMPT_CHANGE_EVENT,
} from './webInstall';
import { setWebChromeColor } from './webChrome';
import {
  isChristmasSeason,
  isMaintenanceNoteWindow,
  isNewYearSeason,
  NEW_YEAR_2027_START_MS,
} from './seasonalTheme';
import { useIsTestingAccount } from './accountAuth';
import {
  disposeSoundEffects,
  playSoundEffect,
  preloadSoundEffects,
  stopAllSoundEffects,
} from './soundEffects';

// Hold the plain native splash (#FBE3BD, configured in app.json) until the
// opening sequence reports the intro images and voice are ready.
if (Platform.OS !== 'web') {
  SplashScreen.setOptions({ duration: 300, fade: true });
  SplashScreen.preventAutoHideAsync().catch(() => {});
}

type MenuPanel = 'play' | 'settings' | 'about' | null;
type MenuButton = 'play' | 'settings' | 'about' | 'quit';

const MENU_BUTTON_WIDTH = 104;
const MENU_BUTTON_HEIGHT = 34;
const LOGO_WIDTH = 160;
const LOGO_HEIGHT = 92;
const MAX_MENU_SCALE = 2.25;
const LOGO_BUTTON_GAP = 12;
const BUTTON_GAP = 6;

const BUTTONS: { id: MenuButton; label: string }[] = [
  { id: 'play', label: 'Play' },
  { id: 'settings', label: 'Settings' },
  { id: 'about', label: 'About' },
  { id: 'quit', label: 'Quit' },
];

const BUTTON_ASSETS = {
  play: require('./assets_new/ui/btn_play.png'),
  settings: require('./assets_new/ui/btn_settings.png'),
  about: require('./assets_new/ui/btn_about.png'),
  quit: require('./assets_new/ui/btn_quit.png'),
};

const SAMPLING = { filter: FilterMode.Nearest, mipmap: MipmapMode.None };

export default function App() {
  return (
    <SafeAreaProvider>
      <OpeningSequence>
        {({ maintenance, serverOffsetMs }) => (
          <MemoAppContent
            bootComplete
            serverMaintenance={maintenance}
            serverOffsetMs={serverOffsetMs}
          />
        )}
      </OpeningSequence>
    </SafeAreaProvider>
  );
}

function AppContent({
  bootComplete,
  serverMaintenance,
  serverOffsetMs,
}: {
  bootComplete: boolean;
  serverMaintenance: boolean;
  serverOffsetMs: number;
}) {
  const musicPlayerRef = useRef<AudioPlayer | null>(null);
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isTestingAccount = useIsTestingAccount();
  // Ticking clock so time-based gates (maintenance window, season themes)
  // flip on their own at the boundary — e.g. at 8 PM launch the app moves
  // from the maintenance screen to the menu without a relaunch or a tap.
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  // Seasonal and maintenance gates run on server time when the opening
  // sequence learned it (offset from the server check), else device time.
  const now = new Date(nowMs + serverOffsetMs);
  const christmasTheme = isChristmasSeason(now);
  // BRAD001 can preview the New Year menu before the public 8 PM launch.
  const newYearTheme =
    isNewYearSeason(now) ||
    (isTestingAccount && now.getTime() < NEW_YEAR_2027_START_MS);
  const [holidayMusicSeason, setHolidayMusicSeason] = useState(() =>
    isChristmasSeason(new Date()),
  );
  const [appIsActive, setAppIsActive] = useState(
    AppState.currentState !== 'background' && AppState.currentState !== 'inactive',
  );
  const [audioModeReady, setAudioModeReady] = useState(false);
  const [snowPreference, setSnowPreference] = useState<boolean | null>(null);
  const [alertsEnabled, setAlertsEnabled] = useState(false);
  const [tutorialVisible, setTutorialVisible] = useState(false);
  const tutorialCheckedRef = useRef(false);
  const snowEnabled = snowPreference ?? (christmasTheme || newYearTheme);
  const [saveLoaded, setSaveLoaded] = useState(useGameStore.persist.hasHydrated());
  const [screen, setScreen] = useState<'menu' | 'garden' | 'events'>('menu');
  // Tint the mobile browser chrome to match the top of the menu art so no
  // pale band shows above the scene on phones.
  useEffect(() => {
    if (screen !== 'menu') return;
    setWebChromeColor(
      newYearTheme ? '#2e3462' : christmasTheme ? '#92bae4' : '#aaddf5',
    );
  }, [screen, newYearTheme, christmasTheme]);
  // The garden wants true fullscreen on mobile web (hides browser bars so
  // the scene fills the screen). The bootstrap shell requests it on tap.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    (window as unknown as { __capyWantFullscreen?: boolean }).__capyWantFullscreen =
      screen === 'garden';
    if (screen === 'garden') {
      window.dispatchEvent(new CustomEvent('capy:want-fullscreen'));
    }
  }, [screen]);
  const [maintenanceDismissed, setMaintenanceDismissed] = useState(false);
  const maintenanceBlocksEntry =
    (serverMaintenance || isMaintenanceNoteWindow(now.getTime())) && !isTestingAccount;
  const showMaintenanceNote = maintenanceBlocksEntry && !maintenanceDismissed;
  // Fit the 1920x1080 maintenance art inside any screen (never crop the panel):
  // scale to the tighter dimension and center it on a matching navy backdrop.
  const maintenanceFitScale = Math.min(width / 1920, height / 1080);
  const maintenanceImageWidth = 1920 * maintenanceFitScale;
  const maintenanceImageHeight = 1080 * maintenanceFitScale;
  const maintenanceButtonBottom = Math.max(8, (height - maintenanceImageHeight) / 2 + 10);
  const closeMaintenanceApp = () => {
    playSoundEffect('button_tap');
    if (Platform.OS === 'web') {
      window.close();
      // Browsers block closing tabs they did not open; fall back to the menu
      // (Play stays gated until 8 PM) instead of trapping the player.
      setMaintenanceDismissed(true);
      return;
    }
    BackHandler.exitApp();
  };
  // On mobile web, hide the browser bars when entering the garden so the game
  // truly fills the screen. Best-effort: iOS Safari and denied requests just
  // keep the normal viewport (the CSS/theme fixes above avoid the blue bar).
  const requestWebFullscreen = () => {
    if (typeof window !== 'undefined') {
      (window as unknown as { __capyWantFullscreen?: boolean }).__capyWantFullscreen = true;
    }
    if (
      Platform.OS !== 'web' ||
      typeof document === 'undefined' ||
      typeof window === 'undefined' ||
      document.fullscreenElement ||
      !window.matchMedia('(pointer: coarse)').matches
    ) {
      return;
    }
    const element = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    try {
      const request = element.requestFullscreen?.() ?? element.webkitRequestFullscreen?.();
      if (request instanceof Promise) void request.catch(() => undefined);
    } catch {
      // Fullscreen is optional; ignore browsers that refuse it.
    }
  };
  const [panel, setPanel] = useState<MenuPanel>(null);
  const [showInstallPrompt, setShowInstallPrompt] = useState(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
    return (
      !window.matchMedia('(display-mode: standalone)').matches &&
      !('standalone' in navigator && Boolean(navigator.standalone))
    );
  });
  const [installPromptEvent, setInstallPromptEvent] = useState(getDeferredInstallPrompt);
  const [pressedButton, setPressedButton] = useState<MenuButton | null>(null);
  const [showTicketPrompt, setShowTicketPrompt] = useState(false);
  const eventTickets = useGameStore((state) => state.eventTickets);
  const selectedCapybara = useGameStore((state) => state.selectedCapybara);
  const { user: fireworksUser } = useSupabaseSession();
  useAccountSaveAutosync(fireworksUser?.id);
  const settings = useGameStore((state) => state.settings);
  const toggleMusic = useGameStore((state) => state.toggleMusic);
  const setMusicVolume = useGameStore((state) => state.setMusicVolume);
  const toggleSound = useGameStore((state) => state.toggleSound);
  const resetSave = useGameStore((state) => state.resetSave);
  const previewMusicVolume = (volume: number) => {
    const player = musicPlayerRef.current;
    if (player) player.volume = volume;
  };

  useEffect(() => {
    const player = createAudioPlayer(require('./assets/audio/xmas_garden_loop.mp3'));
    player.loop = true;
    player.volume = 0.4;
    musicPlayerRef.current = player;
    return () => {
      player.pause();
      player.remove();
      musicPlayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    preloadSoundEffects();
    void setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: false,
    })
      .then(() => {
        if (mounted) setAudioModeReady(true);
      })
      .catch((error: unknown) => {
        console.error('Unable to configure background music playback.', error);
      });
    return () => {
      mounted = false;
      disposeSoundEffects();
    };
  }, []);

  // Show the guide the first time the garden opens. Later it is opened from Settings.
  useEffect(() => {
    if (screen !== 'garden' || !saveLoaded || tutorialCheckedRef.current) return;
    tutorialCheckedRef.current = true;
    hasSeenTutorial()
      .then((seen) => {
        if (!seen) setTutorialVisible(true);
      })
      .catch(() => {});
  }, [screen, saveLoaded]);

  const openTutorial = () => {
    playSoundEffect('panel_open');
    setPanel(null);
    setTutorialVisible(true);
  };
  const closeTutorial = () => {
    setTutorialVisible(false);
    markTutorialSeen().catch(() => {});
  };

  useEffect(() => {
    getGardenAlertsPreference()
      .then(setAlertsEnabled)
      .catch(() => setAlertsEnabled(false));
  }, []);

  // Alerts are scheduled only while the app is in the background, so they never fire over live play.
  useEffect(() => {
    const task = appIsActive
      ? cancelGardenAlerts()
      : scheduleGardenAlertsForBackground();
    task.catch(() => {});
  }, [appIsActive]);

  useEffect(() => {
    if (!settings.soundEnabled || !appIsActive) stopAllSoundEffects();
  }, [appIsActive, settings.soundEnabled]);

  useEffect(() => {
    const updateHolidayMusicSeason = () =>
      setHolidayMusicSeason(isChristmasSeason(new Date()));
    const interval = setInterval(updateHolidayMusicSeason, 60_000);
    const subscription = AppState.addEventListener('change', (nextState) => {
      setAppIsActive(nextState === 'active');
      if (nextState === 'active') updateHolidayMusicSeason();
    });
    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    const player = musicPlayerRef.current;
    if (!player) return;
    player.volume = settings.musicVolume;
    const shouldPlay =
      bootComplete &&
      saveLoaded &&
      audioModeReady &&
      settings.musicEnabled &&
      holidayMusicSeason &&
      appIsActive;
    if (!shouldPlay) {
      player.pause();
      return;
    }
    if (player.isLoaded) {
      player.play();
      return;
    }
    // The title screen mounts right after the loading fade, possibly before
    // the music player has finished loading — start as soon as it can.
    const subscription = player.addListener('playbackStatusUpdate', (status) => {
      if (!status.isLoaded) return;
      subscription.remove();
      player.play();
    });
    return () => subscription.remove();
  }, [
    appIsActive,
    audioModeReady,
    bootComplete,
    holidayMusicSeason,
    saveLoaded,
    settings.musicEnabled,
    settings.musicVolume,
  ]);

  useEffect(() => {
    const unsubscribe = useGameStore.persist.onFinishHydration(() => setSaveLoaded(true));
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web') return;

    const updateInstallPrompt = () => setInstallPromptEvent(getDeferredInstallPrompt());
    const handleAppInstalled = () => {
      setShowInstallPrompt(false);
    };
    window.addEventListener(INSTALL_PROMPT_CHANGE_EVENT, updateInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener(INSTALL_PROMPT_CHANGE_EVENT, updateInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const background = useImage(
    newYearTheme
      ? NEW_YEAR_MENU_ASSETS.background
      : christmasTheme
        ? require('./assets_new/xmas/menu/menu_background_xmas.png')
        : require('./assets_new/menu/menu_background.png'),
  );
  const logo = useImage(
    newYearTheme
      ? NEW_YEAR_MENU_ASSETS.logo
      : christmasTheme
        ? require('./assets_new/xmas/menu/logo_xmas.png')
        : require('./assets_new/ui/logo.png'),
  );
  const close = useImage(require('./assets_new/ui/btn_close.png'));
  const play = useImage(BUTTON_ASSETS.play);
  const settingsButton = useImage(BUTTON_ASSETS.settings);
  const about = useImage(BUTTON_ASSETS.about);
  const quit = useImage(BUTTON_ASSETS.quit);

  const hasQuitButton = Platform.OS === 'android';
  const layout = useMemo(() => {
    const visibleButtons = BUTTONS.filter(({ id }) => id !== 'quit' || hasQuitButton);
    const safeWidth = Math.max(0, width - insets.left - insets.right);
    const safeHeight = Math.max(0, height - insets.top - insets.bottom);
    const totalHeight =
      LOGO_HEIGHT +
      LOGO_BUTTON_GAP +
      visibleButtons.length * MENU_BUTTON_HEIGHT +
      Math.max(0, visibleButtons.length - 1) * BUTTON_GAP;
    const scale = Math.min(
      MAX_MENU_SCALE,
      safeWidth / LOGO_WIDTH,
      (safeHeight * 0.9) / totalHeight,
    );
    const pixelAlign = (value: number) => PixelRatio.roundToNearestPixel(value);
    const left = insets.left + (safeWidth - LOGO_WIDTH * scale) / 2;
    const top = insets.top + (safeHeight - totalHeight * scale) / 2;
    return {
      scale,
      logoX: pixelAlign(left),
      logoY: pixelAlign(top),
      buttons: visibleButtons.map(({ id, label }, index) => ({
        id,
        label,
        x: pixelAlign(insets.left + (safeWidth - MENU_BUTTON_WIDTH * scale) / 2),
        y: pixelAlign(
          top +
            (LOGO_HEIGHT + LOGO_BUTTON_GAP + index * (MENU_BUTTON_HEIGHT + BUTTON_GAP)) * scale,
        ),
      })),
    };
  }, [hasQuitButton, height, insets.bottom, insets.left, insets.right, insets.top, width]);
  const panelWidth = Math.min(width * 0.88, 420);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch((error: unknown) => {
      console.error('Unable to lock the game to landscape orientation.', error);
    });
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (panel) {
        playSoundEffect('panel_close');
        setPanel(null);
        return true;
      }
      if (screen === 'events') {
        setScreen('garden');
        return true;
      }
      if (screen === 'garden') {
        setScreen('menu');
        return true;
      }
      BackHandler.exitApp();
      return true;
    });
    return () => subscription.remove();
  }, [panel, screen]);

  const openEvents = () => {
    playSoundEffect('button_tap');
    if (fireworksUser || eventTickets > 0) {
      setScreen('events');
    } else {
      setShowTicketPrompt(true);
    }
  };
  const openButton = (button: MenuButton) => {
    if (button === 'quit') {
      playSoundEffect('button_tap');
      BackHandler.exitApp();
    } else if (button === 'play') {
      if (maintenanceBlocksEntry) {
        playSoundEffect('error');
        setMaintenanceDismissed(false);
        return;
      }
      playSoundEffect('button_tap');
      setPanel('play');
    } else {
      if (maintenanceBlocksEntry) {
        playSoundEffect('error');
        setMaintenanceDismissed(false);
        return;
      }
      playSoundEffect('panel_open');
      setPanel(button);
    }
  };
  const closePanel = () => {
    playSoundEffect('panel_close');
    setPanel(null);
  };
  const installApp = async () => {
    if (!installPromptEvent) return;
    try {
      await installPromptEvent.prompt();
      await installPromptEvent.userChoice;
      clearDeferredInstallPrompt();
      setShowInstallPrompt(false);
    } catch (error) {
      console.error('Unable to open the browser install prompt.', error);
    }
  };
  const toggleMenuMusic = (enabled: boolean) => {
    playSoundEffect('button_tap');
    toggleMusic(enabled);
  };
  const toggleMenuAlerts = async (enabled: boolean) => {
    playSoundEffect('button_tap');
    try {
      setAlertsEnabled(await setGardenAlertsPreference(enabled));
    } catch {
      setAlertsEnabled(false);
    }
  };
  const toggleMenuSound = (enabled: boolean) => {
    toggleSound(enabled);
    if (enabled) playSoundEffect('button_tap');
  };

  const showResetConfirmation = () => {
    if (Platform.OS === 'web') {
      if (globalThis.confirm('This will restart your garden and clear its saved progress.')) resetSave();
      return;
    }
    Alert.alert('Reset save?', 'This will restart your garden and clear its saved progress.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Reset',
        style: 'destructive',
        onPress: () => resetSave(),
      },
    ]);
  };

  const panelTitle =
    panel === 'play' ? 'Welcome' : panel === 'settings' ? 'Settings' : 'About';

  if (!saveLoaded) {
    return (
      <View style={styles.loadingScreen}>
        <StatusBar hidden />
        <Text style={styles.loadingText}>Opening your garden...</Text>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
        <StatusBar hidden />
        <HowToPlay
          visible={tutorialVisible && selectedCapybara !== null}
          onClose={closeTutorial}
        />
        {screen === 'events' ? (
          <FireworksEvent onClose={() => setScreen('garden')} onVisitGarden={() => setScreen('garden')} />
        ) : screen === 'garden' ? (
          <GardenScreen
            onOpenEvents={openEvents}
            snowEnabled={snowEnabled}
            onToggleSnow={setSnowPreference}
            onPreviewMusicVolume={previewMusicVolume}
            onOpenTutorial={openTutorial}
          />
        ) : (
          <>
            <Canvas style={StyleSheet.absoluteFill}>
              {background && (
                <SkiaImage
                  image={background}
                  x={0}
                  y={0}
                  width={width}
                  height={height}
                  fit="cover"
                  sampling={SAMPLING}
                />
              )}
            </Canvas>

            {newYearTheme ? (
              <SnowConfettiOverlay width={width} height={height} />
            ) : (
              snowEnabled && <Snowfall width={width} height={height} />
            )}

            <Canvas pointerEvents="none" style={StyleSheet.absoluteFill}>
              {logo && (
                <SkiaImage
                  image={logo}
                  x={layout.logoX}
                  y={layout.logoY}
                  width={LOGO_WIDTH * layout.scale}
                  height={LOGO_HEIGHT * layout.scale}
                  fit="contain"
                  sampling={SAMPLING}
                />
              )}
              {layout.buttons.map(({ id, x, y }) => {
                const image =
                  id === 'play'
                    ? play
                    : id === 'settings'
                      ? settingsButton
                      : id === 'about'
                        ? about
                        : id === 'quit'
                          ? quit
                          : null;
                return image ? (
                  <SkiaImage
                    key={id}
                    image={image}
                    x={x}
                    y={y}
                    width={MENU_BUTTON_WIDTH * layout.scale}
                    height={MENU_BUTTON_HEIGHT * layout.scale}
                    fit="contain"
                    opacity={pressedButton === id ? 0.75 : 1}
                    sampling={SAMPLING}
                  />
                ) : null;
              })}
            </Canvas>

            {layout.buttons.map(({ id, label, x, y }) => {
              return (
                <Pressable
                  key={id}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  onPressIn={() => setPressedButton(id)}
                  onPressOut={() => setPressedButton(null)}
                  onPress={() => openButton(id)}
                  style={[
                    styles.menuHitTarget,
                    {
                      left: x,
                      top: y,
                      width: MENU_BUTTON_WIDTH * layout.scale,
                      height: MENU_BUTTON_HEIGHT * layout.scale,
                    },
                  ]}
                >
                </Pressable>
              );
            })}
          </>
        )}

        {screen === 'menu' && showMaintenanceNote && (
          <View style={styles.maintenanceOverlay}>
            <Image
              source={require('./assets_new/capybara_newyear/maintenance_screen.png')}
              style={{ width: maintenanceImageWidth, height: maintenanceImageHeight }}
              resizeMode="contain"
            />
            <View
              style={[styles.maintenanceGotItWrap, { bottom: maintenanceButtonBottom }]}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Got it, close the app"
                onPress={closeMaintenanceApp}
                style={styles.maintenanceButton}
              >
                <Text style={styles.maintenanceButtonText}>Got it</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Tester sign-in"
                onPress={() => {
                  playSoundEffect('button_tap');
                  setMaintenanceDismissed(true);
                  setPanel('settings');
                }}
                style={styles.maintenanceTesterButton}
              >
                <Text style={styles.maintenanceTesterButtonText}>Tester sign-in</Text>
              </Pressable>
            </View>
          </View>
        )}

        <Modal
          transparent
          visible={panel !== null}
          animationType="fade"
          onRequestClose={closePanel}
        >
          <View style={styles.modalScrim}>
            <View style={[styles.panel, { width: panelWidth }]}>
              <View style={styles.panelHeader}>
                <Text style={styles.panelTitle}>{panelTitle}</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close"
                  onPress={closePanel}
                  style={styles.closeButton}
                >
                  <Canvas style={{ width: 30, height: 30 }}>
                    {close && (
                      <SkiaImage
                        image={close}
                        x={0}
                        y={0}
                        width={30}
                        height={30}
                        fit="contain"
                        sampling={SAMPLING}
                      />
                    )}
                  </Canvas>
                </Pressable>
              </View>

              {panel === 'settings' && (
                <ScrollView
                  style={{ maxHeight: height * 0.72 }}
                  contentContainerStyle={styles.settingsContent}
                >
                  <SettingRow label="Music" enabled={settings.musicEnabled} onToggle={toggleMenuMusic} />
                  <MusicVolumeControl
                    volume={settings.musicVolume}
                    onPreview={previewMusicVolume}
                    onChange={setMusicVolume}
                  />
                  <SettingRow label="Sound" enabled={settings.soundEnabled} onToggle={toggleMenuSound} />
                  {Platform.OS !== 'web' && (
                    <SettingRow label="Alerts" enabled={alertsEnabled} onToggle={toggleMenuAlerts} />
                  )}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Open how to play"
                    onPress={openTutorial}
                    style={styles.helpButton}
                  >
                    <Text style={styles.helpText}>How to play</Text>
                  </Pressable>
                  <SettingRow
                    label="Snow"
                    enabled={snowEnabled}
                    onToggle={(enabled) => {
                      playSoundEffect('button_tap');
                      setSnowPreference(enabled);
                    }}
                  />
                  <Pressable accessibilityRole="button" onPress={() => {
                    playSoundEffect('button_tap');
                    showResetConfirmation();
                  }} style={styles.resetButton}>
                    <Text style={styles.resetText}>Reset Save</Text>
                  </Pressable>
                  <AccountPanel />
                </ScrollView>
              )}

              {panel === 'play' && (
                <ScrollView
                  style={{ maxHeight: height * 0.72 }}
                  contentContainerStyle={styles.settingsContent}
                >
                  <AccountPanel
                    onContinue={() => {
                      if (maintenanceBlocksEntry) {
                        setPanel(null);
                        setMaintenanceDismissed(false);
                        return;
                      }
                      requestWebFullscreen();
                      playSoundEffect('button_tap');
                      setPanel(null);
                      setScreen('garden');
                    }}
                    onContinueAsGuest={() => {
                      if (maintenanceBlocksEntry) {
                        setPanel(null);
                        setMaintenanceDismissed(false);
                        return;
                      }
                      requestWebFullscreen();
                      playSoundEffect('button_tap');
                      setPanel(null);
                      setScreen('garden');
                    }}
                  />
                </ScrollView>
              )}

              {panel === 'about' && (
                <View>
                  <Text style={styles.bodyText}>
                    Welcome to Capybara&apos;s Garden, a cozy little place to grow, explore, and relax.
                  </Text>
                  <Text style={styles.bodyLegal}>
                    Announcer voice generated with Piper, trained on LibriTTS (openslr.org/60), CC BY
                    4.0.
                  </Text>
                </View>
              )}

            </View>
          </View>
        </Modal>

        <Modal
          transparent
          visible={showTicketPrompt}
          animationType="fade"
          onRequestClose={() => setShowTicketPrompt(false)}
        >
          <View style={styles.installScrim}>
            <View style={styles.installPanel}>
              <Image
                source={require('./assets_new/fireworks/fw_ticket.png')}
                accessibilityLabel="Fireworks Night ticket"
                style={styles.ticketPromptImage}
                resizeMode="contain"
              />
              <Text style={styles.installTitle}>You need a ticket</Text>
              <Text style={styles.installDescription}>
                Fireworks Night is a one-ticket show. The Frog at the Seed Stall sells tickets for
                150 coins, and every show uses one.
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  playSoundEffect('button_tap');
                  setShowTicketPrompt(false);
                  setScreen('garden');
                }}
                style={styles.installButton}
              >
                <Text style={styles.installButtonText}>Visit the Frog</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  playSoundEffect('panel_close');
                  setShowTicketPrompt(false);
                }}
                style={styles.installLaterButton}
              >
                <Text style={styles.installLaterText}>Not now</Text>
              </Pressable>
            </View>
          </View>
        </Modal>

        <Modal
          transparent
          visible={showInstallPrompt}
          animationType="fade"
          onRequestClose={() => setShowInstallPrompt(false)}
        >
          <View style={styles.installScrim}>
            <View style={styles.installPanel}>
              <Image
                source={require('./assets/icon.png')}
                accessibilityLabel="Capybara's Garden app icon"
                style={styles.installIcon}
              />
              <Text style={styles.installTitle}>Take your garden with you</Text>
              <Text style={styles.installDescription}>
                Add Capybara&apos;s Garden to your device for easy access anytime.
              </Text>
              {installPromptEvent ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void installApp()}
                  style={styles.installButton}
                >
                  <Text style={styles.installButtonText}>Install to device</Text>
                </Pressable>
              ) : (
                <Text style={styles.installInstructions}>
                  Open your browser&apos;s menu and choose “Install app” or “Add to Home Screen.”
                </Text>
              )}
              <Pressable
                accessibilityRole="button"
                onPress={() => setShowInstallPrompt(false)}
                style={styles.installLaterButton}
              >
                <Text style={styles.installLaterText}>Not now</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
    </View>
  );
}

// The loading screen re-renders as progress ticks; the title screen beneath
// the fade should not re-render with it.
const MemoAppContent = memo(AppContent);

function SettingRow({
  label,
  enabled,
  onToggle,
}: {
  label: string;
  enabled: boolean;
  onToggle: (value: boolean) => void;
}) {
  return (
    <View style={styles.settingRow}>
      <Text style={styles.settingLabel}>{label}</Text>
      <Switch
        accessibilityLabel={`${label} ${enabled ? 'on' : 'off'}`}
        value={enabled}
        onValueChange={onToggle}
        trackColor={{ false: '#b98a69', true: '#8ecf66' }}
        thumbColor="#fff4d8"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, overflow: 'hidden', backgroundColor: '#eff8ff' },
  loadingScreen: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FBE3BD' },
  loadingText: { color: '#573722', fontSize: 20, fontWeight: '800' },
  menuHitTarget: { position: 'absolute' },
  modalScrim: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    backgroundColor: 'rgba(42, 43, 35, 0.48)',
  },
  maintenanceOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#20264e',
    zIndex: 50,
  },
  maintenanceGotItWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 14,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
  },
  maintenancePanel: {
    backgroundColor: '#fff0d6',
    borderWidth: 4,
    borderColor: '#8b5135',
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    gap: 14,
  },
  maintenanceTitle: {
    color: '#573722',
    fontSize: 24,
    fontWeight: '900',
    textAlign: 'center',
  },
  maintenanceBody: {
    color: '#7a5a3a',
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 23,
    textAlign: 'center',
  },
  maintenanceButton: {
    backgroundColor: '#f2a541',
    borderRadius: 999,
    paddingHorizontal: 34,
    paddingVertical: 10,
  },
  maintenanceButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '900',
  },
  maintenanceTesterButton: {
    backgroundColor: 'rgba(32, 38, 78, 0.88)',
    borderWidth: 2,
    borderColor: '#fff0d6',
    borderRadius: 999,
    paddingHorizontal: 24,
    paddingVertical: 9,
  },
  maintenanceTesterButtonText: {
    color: '#fff0d6',
    fontSize: 15,
    fontWeight: '900',
  },
  panel: {
    padding: 20,
    borderWidth: 4,
    borderColor: '#8b5135',
    borderRadius: 22,
    backgroundColor: '#fff0d6',
    shadowColor: '#3e281b',
    shadowOpacity: 0.3,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 5 },
    elevation: 8,
  },
  panelHeader: {
    minHeight: 42,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 2,
    borderBottomColor: '#e5c4a0',
  },
  panelTitle: { color: '#573722', fontSize: 24, fontWeight: '800' },
  settingsContent: { paddingBottom: 4 },
  helpButton: {
    minHeight: 42,
    marginTop: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#c29a69',
    borderRadius: 14,
    backgroundColor: '#f4e6c8',
  },
  helpText: { color: '#573722', fontSize: 16, fontWeight: '800' },
  closeButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingRow: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#ead4b5',
  },
  settingLabel: { color: '#573722', fontSize: 18, fontWeight: '700' },
  resetButton: {
    minHeight: 44,
    marginTop: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#9e4439',
    borderRadius: 14,
    backgroundColor: '#f4a39a',
  },
  resetText: { color: '#573722', fontSize: 16, fontWeight: '800' },
  bodyText: { marginVertical: 8, color: '#63452f', fontSize: 17, lineHeight: 25, textAlign: 'center' },
  bodyLegal: { marginTop: 14, color: '#8b6f52', fontSize: 13, lineHeight: 19, textAlign: 'center' },
  installScrim: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    backgroundColor: 'rgba(42, 43, 35, 0.56)',
  },
  installPanel: {
    width: '100%',
    maxWidth: 380,
    alignItems: 'center',
    padding: 24,
    borderWidth: 4,
    borderColor: '#8b5135',
    borderRadius: 22,
    backgroundColor: '#fff0d6',
    shadowColor: '#3e281b',
    shadowOpacity: 0.3,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 5 },
    elevation: 8,
  },
  installIcon: { width: 96, height: 96, marginBottom: 12, borderRadius: 20 },
  ticketPromptImage: { width: 150, height: 75, marginBottom: 12 },
  installTitle: {
    color: '#573722',
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
  },
  installDescription: {
    marginTop: 8,
    color: '#63452f',
    fontSize: 16,
    lineHeight: 23,
    textAlign: 'center',
  },
  installInstructions: {
    marginTop: 14,
    color: '#63452f',
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
  },
  installButton: {
    minHeight: 48,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
    borderWidth: 2,
    borderColor: '#527c37',
    borderRadius: 14,
    backgroundColor: '#8ecf66',
  },
  installButtonText: { color: '#304720', fontSize: 17, fontWeight: '800' },
  installLaterButton: { paddingHorizontal: 18, paddingVertical: 12 },
  installLaterText: { color: '#8b5135', fontSize: 15, fontWeight: '700' },
});
