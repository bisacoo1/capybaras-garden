import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  Animated,
  Image,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {
  Canvas,
  FilterMode,
  Group,
  Image as SkiaImage,
  MipmapMode,
  useImage,
} from '@shopify/react-native-skia';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import HeroCharacter from './HeroCharacter';
import { getHeroFrame, HERO_ANIMATION_FRAME_MS } from './heroRules';
import { CROPS, CROP_TYPES_LIST, type CropType } from './gameRules';
import { useGameStore } from './gameStore';
import {
  getWardrobeItem,
  WARDROBE_OUTFITS,
  WARDROBE_SLOTS,
  type WardrobeItem,
} from './wardrobe';
import { WARDROBE_ICON_ASSETS, WARDROBE_ITEM_ASSETS } from './wardrobeAssets';
import {
  GIRL_WARDROBE_OUTFITS,
  GIRL_WARDROBE_SLOTS,
  getGirlWardrobeItem,
  type GirlWardrobeItem,
} from './girlWardrobe';
import {
  GIRL_WARDROBE_BODY_ASSETS,
  GIRL_WARDROBE_ICON_ASSETS,
  GIRL_WARDROBE_ITEM_ASSETS,
} from './girlWardrobeAssets';
import { isHolidayDecoration, isHolidayDecorationOnSale } from './decorationRules';
import {
  DECORATION_ASSETS,
  DECORATION_ITEMS,
  DECORATION_SPOTS,
  type DecorationCategory,
  type DecorationItem,
} from './decoration';
import {
  playSoundEffect,
  startLoopingSoundEffect,
  stopSoundEffect,
} from './soundEffects';

const SCENE_WIDTH = 1920;
// The hint stays left of this scene x-coordinate so it never covers the bed (x 820) or food bowl (x 560).
const HINT_RIGHT_LIMIT_SCENE_X = 540;
const SCENE_HEIGHT = 1080;
const ART_SCALE = 5 / 6;
const SAMPLING = { filter: FilterMode.Nearest, mipmap: MipmapMode.None };
const CROP_ORDER: CropType[] = CROP_TYPES_LIST;
const CROP_ART: Record<CropType, number> = {
  carrot: require('./assets_new/items/carrot.png'),
  daisy: require('./assets_new/items/daisy.png'),
  strawberry: require('./assets_new/items/strawberry.png'),
  sunflower: require('./assets_new/items/sunflower.png'),
  cabbage: require('./assets_new/items/cabbage.png'),
  corn: require('./assets_new/items/corn.png'),
  eggplant: require('./assets_new/items/eggplant.png'),
  pumpkin: require('./assets_new/items/pumpkin.png'),
  watermelon: require('./assets_new/items/watermelon.png'),
  pineapple: require('./assets_new/items/pineapple.png'),
};
const wardrobeLabel = (id: string) =>
  id.split('_').map((word) => word[0].toUpperCase() + word.slice(1)).join(' ');
const CARE_STATS = [
  {
    key: 'hunger',
    label: 'Hunger',
    icon: require('./assets_new/house/ui/stat_hunger.png'),
    color: '#ff9d2e',
  },
  {
    key: 'cleanliness',
    label: 'Clean',
    icon: require('./assets_new/house/ui/stat_clean.png'),
    color: '#58b9e7',
  },
  {
    key: 'energy',
    label: 'Energy',
    icon: require('./assets_new/house/ui/stat_energy.png'),
    color: '#ffd13e',
  },
  {
    key: 'mood',
    label: 'Mood',
    icon: require('./assets_new/house/ui/stat_mood.png'),
    color: '#ed5a68',
  },
] as const;

type CappyMotion = 'idle' | 'eat' | 'bath' | 'sleep' | 'happy';

export default function HouseScreen({ onExit }: { onExit: () => void }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [opacity] = useState(() => new Animated.Value(0));
  const [nightTintOpacity] = useState(() => new Animated.Value(0));
  const isExiting = useRef(false);
  const [sleeping, setSleeping] = useState(false);
  const [bathing, setBathing] = useState(false);
  const [bubbleCount, setBubbleCount] = useState(0);
  const [motion, setMotion] = useState<CappyMotion>('idle');
  const [motionFrame, setMotionFrame] = useState(0);
  const [bowlFull, setBowlFull] = useState(false);
  const [heartsVisible, setHeartsVisible] = useState(false);
  const [sparklesVisible, setSparklesVisible] = useState(false);
  const [hint, setHint] = useState('');
  const [wardrobeOpen, setWardrobeOpen] = useState(false);
  const [wardrobeMessage, setWardrobeMessage] = useState('');
  const [decorateOpen, setDecorateOpen] = useState(false);
  const [decorationSpot, setDecorationSpot] = useState<DecorationCategory | null>(null);
  const [decorationMessage, setDecorationMessage] = useState('');
  const [flyingWardrobeItem, setFlyingWardrobeItem] = useState<string | null>(null);
  const [flightToCappy, setFlightToCappy] = useState(true);
  const [wardrobePanelProgress] = useState(() => new Animated.Value(0));
  const [wardrobeFlightProgress] = useState(() => new Animated.Value(0));
  const wardrobeFlightGeneration = useRef(0);
  const motionTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const heroFeedTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bowlTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const heartsTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sparklesTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hintTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bowlTarget = useRef<ComponentRef<typeof View>>(null);
  const cappyTarget = useRef<ComponentRef<typeof View>>(null);
  const harvests = useGameStore((state) => state.harvests);
  const care = useGameStore((state) => state.petCare);
  const selectedCapybara = useGameStore((state) => state.selectedCapybara);
  const selectedHero = useGameStore((state) => state.selectedHero);
  const equippedOutfits = useGameStore((state) => state.equippedOutfits);
  const ownedOutfits = useGameStore((state) => state.ownedOutfits);
  const girlEquippedOutfits = useGameStore((state) => state.girlEquippedOutfits);
  const girlOwnedOutfits = useGameStore((state) => state.girlOwnedOutfits);
  const ownedDecorations = useGameStore((state) => state.ownedDecorations);
  const placedDecorations = useGameStore((state) => state.placedDecorations);
  const coins = useGameStore((state) => state.coins);
  const feedCapy = useGameStore((state) => state.feedCapy);
  const batheCapy = useGameStore((state) => state.batheCapy);
  const sleepCapy = useGameStore((state) => state.sleepCapy);
  const cuddleCapy = useGameStore((state) => state.cuddleCapy);
  const equipOutfit = useGameStore((state) => state.equipOutfit);
  const removeOutfit = useGameStore((state) => state.removeOutfit);
  const equipGirlOutfit = useGameStore((state) => state.equipGirlOutfit);
  const removeGirlOutfit = useGameStore((state) => state.removeGirlOutfit);
  const selectCapybara = useGameStore((state) => state.selectCapybara);
  const buyDecoration = useGameStore((state) => state.buyDecoration);
  const placeDecoration = useGameStore((state) => state.placeDecoration);

  useEffect(
    () => () => stopSoundEffect('bath_bubbles'),
    [],
  );

  const room = useImage(
    sleeping
      ? require('./assets_new/house/room/room_night.png')
      : require('./assets_new/house/room/room_day.png'),
  );
  const wallpaper = useImage(
    DECORATION_ASSETS[placedDecorations.wallpapers ?? 'cream_stripes'],
  );
  const floor = useImage(DECORATION_ASSETS[placedDecorations.floors ?? 'oak']);
  const placedRug = useImage(DECORATION_ASSETS[placedDecorations.rugs ?? 'red_rug']);
  const placedLamp = useImage(DECORATION_ASSETS[placedDecorations.lamps ?? 'yellow_lamp']);
  const placedPlant = useImage(
    DECORATION_ASSETS[placedDecorations.plants ?? 'leafy_plant'],
  );
  const placedPainting = useImage(
    DECORATION_ASSETS[placedDecorations.paintings ?? 'daisy_painting'],
  );
  const placedFurniture = useImage(
    DECORATION_ASSETS[placedDecorations.furniture ?? 'sofa'],
  );
  const exitDoor = useImage(require('./assets_new/house/furniture/exit_door.png'));
  const closet = useImage(require('./assets_new/house/furniture/closet.png'));
  const bed = useImage(require('./assets_new/house/furniture/bed.png'));
  const bedBlanket = useImage(require('./assets_new/house/furniture/bed_blanket.png'));
  const bathtubBack = useImage(require('./assets_new/house/furniture/bathtub_back.png'));
  const bathtubFront = useImage(require('./assets_new/house/furniture/bathtub_front.png'));
  const foodBowlEmpty = useImage(require('./assets_new/house/care/food_bowl_empty.png'));
  const foodBowlFull = useImage(require('./assets_new/house/care/food_bowl_full.png'));
  const bubblePile = useImage(require('./assets_new/house/care/bubble_pile.png'));
  const bubble = useImage(require('./assets_new/house/care/bubble.png'));
  const heart = useImage(require('./assets_new/house/care/heart.png'));
  const zzz = useImage(require('./assets_new/house/care/zzz.png'));
  const sparkle = useImage(require('./assets_new/house/care/sparkle.png'));
  const mud = useImage(require('./assets_new/house/cappy/mud.png'));
  const cappyIdle = useImage(require('./assets_new/house/cappy/idle.png'));
  const eat1 = useImage(require('./assets_new/house/cappy/eat_1.png'));
  const eat2 = useImage(require('./assets_new/house/cappy/eat_2.png'));
  const bath1 = useImage(require('./assets_new/house/cappy/bath_1.png'));
  const bath2 = useImage(require('./assets_new/house/cappy/bath_2.png'));
  const happy1 = useImage(require('./assets_new/house/cappy/happy_1.png'));
  const happy2 = useImage(require('./assets_new/house/cappy/happy_2.png'));
  const sleep1 = useImage(require('./assets_new/house/cappy/sleep_1.png'));
  const sleep2 = useImage(require('./assets_new/house/cappy/sleep_2.png'));
  const cappy = sleeping
    ? motionFrame === 0
      ? sleep1
      : sleep2
    : bathing
      ? motionFrame === 0
        ? bath1
        : bath2
      : motion === 'eat'
        ? motionFrame === 0
          ? eat1
          : eat2
        : motion === 'happy'
          ? motionFrame === 0
            ? happy1
            : happy2
          : cappyIdle;
  const girlSitting = useImage(GIRL_WARDROBE_BODY_ASSETS.sitting);
  const displayedCappy = selectedCapybara === 'girl' ? girlSitting : cappy;
  const cappyPosition = sleeping
    ? { x: 880, y: 590 }
    : bathing
      ? { x: 168, y: 560 }
      : { x: 660, y: 690 };
  const heroAnimation = sleeping
    ? 'sleep'
    : bathing
      ? 'bath'
      : motion === 'eat' || motion === 'happy'
        ? motion
        : 'idle';
  const heroFrame = getHeroFrame(heroAnimation, motionFrame);
  const cappyWidth = selectedHero
    ? (sleeping ? 462 : 384) * ART_SCALE
    : displayedCappy ? displayedCappy.width() * ART_SCALE : 320;
  const cappyHeight = selectedHero
    ? 384 * ART_SCALE
    : displayedCappy ? displayedCappy.height() * ART_SCALE : 320;
  const bowl = bowlFull ? foodBowlFull : foodBowlEmpty;
  const muddy = care.cleanliness < 40 && !bathing && !sleeping;
  const isGirlCapybara = selectedCapybara === 'girl';
  const ownedWardrobeItems = isGirlCapybara
    ? GIRL_WARDROBE_OUTFITS.filter((item) => girlOwnedOutfits.includes(item.id))
    : WARDROBE_OUTFITS.filter((item) => ownedOutfits.includes(item.id));
  const outfitLayers = isGirlCapybara
    ? GIRL_WARDROBE_SLOTS.flatMap((slot) => {
        const id = girlEquippedOutfits[slot];
        if (!id || !girlOwnedOutfits.includes(id)) return [];
        const source = GIRL_WARDROBE_ITEM_ASSETS[id]?.sitting;
        return source === undefined ? [] : [source];
      })
    : WARDROBE_SLOTS.flatMap((slot) => {
        const id = equippedOutfits[slot];
        if (!id || !ownedOutfits.includes(id)) return [];
        const source = WARDROBE_ITEM_ASSETS[id]?.sitting;
        return source === undefined ? [] : [source];
      });
  const now = new Date();
  const decorationItems = decorationSpot
    ? DECORATION_ITEMS.filter(
        (item) =>
          item.category === decorationSpot &&
          (ownedDecorations.includes(item.id) ||
            (!item.rewardOnly && isHolidayDecorationOnSale(item.id, now))),
      )
    : [];

  const scale = Math.min(width / SCENE_WIDTH, height / SCENE_HEIGHT);
  const offsetX = (width - SCENE_WIDTH * scale) / 2;
  const offsetY = (height - SCENE_HEIGHT * scale) / 2;

  useEffect(() => {
    const animation = Animated.timing(opacity, {
      toValue: 1,
      duration: 450,
      useNativeDriver: Platform.OS !== 'web',
    });
    animation.start();
    return () => animation.stop();
  }, [opacity]);

  useEffect(() => {
    const animation = Animated.timing(nightTintOpacity, {
      toValue: sleeping ? 0.42 : 0,
      duration: 500,
      useNativeDriver: Platform.OS !== 'web',
    });
    animation.start();
    return () => animation.stop();
  }, [nightTintOpacity, sleeping]);

  useEffect(() => {
    if (!wardrobeOpen) return;
    wardrobePanelProgress.setValue(0);
    const animation = Animated.spring(wardrobePanelProgress, {
      toValue: 1,
      tension: 110,
      friction: 15,
      useNativeDriver: Platform.OS !== 'web',
    });
    animation.start();
    return () => animation.stop();
  }, [wardrobeOpen, wardrobePanelProgress]);

  useEffect(() => {
    if (motion === 'idle') return;
    const interval = setInterval(
      () => setMotionFrame((frame) => (frame === 0 ? 1 : 0)),
      selectedHero
        ? motion === 'sleep'
          ? HERO_ANIMATION_FRAME_MS.sleep
          : motion === 'bath'
            ? HERO_ANIMATION_FRAME_MS.bath
            : motion === 'eat'
              ? HERO_ANIMATION_FRAME_MS.eat
              : HERO_ANIMATION_FRAME_MS.happy
        : motion === 'sleep' ? 650 : 260,
    );
    return () => clearInterval(interval);
  }, [motion, selectedHero]);

  useEffect(
    () => () => {
      if (motionTimeout.current) clearTimeout(motionTimeout.current);
      if (heroFeedTimeout.current) clearTimeout(heroFeedTimeout.current);
      if (bowlTimeout.current) clearTimeout(bowlTimeout.current);
      if (heartsTimeout.current) clearTimeout(heartsTimeout.current);
      if (sparklesTimeout.current) clearTimeout(sparklesTimeout.current);
      if (hintTimeout.current) clearTimeout(hintTimeout.current);
      wardrobeFlightGeneration.current += 1;
      wardrobeFlightProgress.stopAnimation();
    },
    [wardrobeFlightProgress],
  );

  const showHint = useCallback((message: string) => {
    setHint(message);
    if (hintTimeout.current) clearTimeout(hintTimeout.current);
    hintTimeout.current = setTimeout(() => setHint(''), 2200);
  }, []);

  const playMotion = useCallback((nextMotion: CappyMotion, duration: number | null) => {
    if (motionTimeout.current) clearTimeout(motionTimeout.current);
    setMotionFrame(0);
    setMotion(nextMotion);
    if (duration !== null) {
      motionTimeout.current = setTimeout(() => {
        setMotion('idle');
        motionTimeout.current = null;
      }, duration);
    }
  }, []);

  const openWardrobe = useCallback(() => {
    if (sleeping || bathing) {
      showHint('Wake Cappy or finish his bath before opening the wardrobe.');
      return;
    }
    playSoundEffect('panel_open');
    setWardrobeMessage('');
    setWardrobeOpen(true);
  }, [bathing, showHint, sleeping]);

  const closeWardrobe = useCallback(() => {
    playSoundEffect('panel_close');
    setWardrobeOpen(false);
    setWardrobeMessage('');
  }, []);

  const closeDecoration = useCallback(() => {
    playSoundEffect('panel_close');
    setDecorateOpen(false);
    setDecorationSpot(null);
    setDecorationMessage('');
  }, []);

  const openDecoration = useCallback(() => {
    if (sleeping || bathing) {
      showHint('Wake Cappy or finish his bath before decorating.');
      return;
    }
    playSoundEffect('panel_open');
    setDecorationMessage('');
    setDecorationSpot(null);
    setDecorateOpen(true);
  }, [bathing, showHint, sleeping]);

  const decorateItem = useCallback(
    (item: DecorationItem) => {
      const purchase = ownedDecorations.includes(item.id) ? 'owned' : buyDecoration(item.id);
      if (purchase === 'poor') {
        playSoundEffect('error');
        setDecorationMessage('Not enough coins for that decoration.');
        return;
      }
      if (purchase === 'missing') {
        playSoundEffect('error');
        setDecorationMessage('That decoration is unavailable.');
        return;
      }
      const result = placeDecoration(item.id);
      if (result !== 'placed') {
        playSoundEffect('error');
        setDecorationMessage(
          result === 'not-owned'
            ? 'Buy that decoration before placing it.'
            : 'That decoration is unavailable.',
        );
        return;
      }
      if (purchase === 'bought') playSoundEffect('buy');
      playSoundEffect('place_decoration');
      setDecorationMessage(`${wardrobeLabel(item.id)} placed.`);
    },
    [buyDecoration, ownedDecorations, placeDecoration],
  );

  const animateWardrobeItem = useCallback(
    (id: string, toCappy: boolean) => {
      wardrobeFlightGeneration.current += 1;
      const generation = wardrobeFlightGeneration.current;
      wardrobeFlightProgress.stopAnimation();
      wardrobeFlightProgress.setValue(0);
      setFlightToCappy(toCappy);
      setFlyingWardrobeItem(id);
      requestAnimationFrame(() => {
        if (wardrobeFlightGeneration.current !== generation) return;
        Animated.timing(wardrobeFlightProgress, {
          toValue: 1,
          duration: 620,
          useNativeDriver: Platform.OS !== 'web',
        }).start(({ finished }) => {
          if (finished && wardrobeFlightGeneration.current === generation) {
            setFlyingWardrobeItem(null);
          }
        });
      });
    },
    [wardrobeFlightProgress],
  );

  const toggleWardrobeItem = useCallback(
    (item: WardrobeItem | GirlWardrobeItem) => {
      const label = wardrobeLabel(item.id);
      if (isGirlCapybara) {
        const girlItem = getGirlWardrobeItem(item.id);
        if (!girlItem || !girlOwnedOutfits.includes(item.id)) {
          setWardrobeMessage('Only purchased outfits can be worn.');
          return;
        }
        if (girlEquippedOutfits[girlItem.slot] === item.id) {
          const result = removeGirlOutfit(item.id);
          if (result !== 'removed') {
            playSoundEffect('error');
            setWardrobeMessage('Unable to remove that outfit.');
            return;
          }
          playSoundEffect('equip_outfit');
          setWardrobeMessage(`${label} put away.`);
          animateWardrobeItem(item.id, false);
          return;
        }
        const result = equipGirlOutfit(item.id);
        if (result !== 'equipped') {
          playSoundEffect('error');
          setWardrobeMessage(
            result === 'not-owned' ? 'Only purchased outfits can be worn.' : 'Unable to equip that outfit.',
          );
          return;
        }
        playSoundEffect('equip_outfit');
        setWardrobeMessage(`${label} equipped.`);
        animateWardrobeItem(item.id, true);
        return;
      }

      const boyItem = getWardrobeItem(item.id);
      if (!boyItem || !ownedOutfits.includes(item.id)) {
        setWardrobeMessage('Only purchased outfits can be worn.');
        return;
      }
      if (equippedOutfits[boyItem.slot] === item.id) {
        const result = removeOutfit(item.id);
        if (result !== 'removed') {
          playSoundEffect('error');
          setWardrobeMessage('Unable to remove that outfit.');
          return;
        }
        playSoundEffect('equip_outfit');
        setWardrobeMessage(`${label} put away.`);
        animateWardrobeItem(item.id, false);
        return;
      }
      const result = equipOutfit(item.id);
      if (result !== 'equipped') {
        playSoundEffect('error');
        setWardrobeMessage(
          result === 'not-owned' ? 'Only purchased outfits can be worn.' : 'Unable to equip that outfit.',
        );
        return;
      }
      playSoundEffect('equip_outfit');
      setWardrobeMessage(`${label} equipped.`);
      animateWardrobeItem(item.id, true);
    },
    [
      animateWardrobeItem,
      equipGirlOutfit,
      equipOutfit,
      equippedOutfits,
      girlEquippedOutfits,
      girlOwnedOutfits,
      isGirlCapybara,
      ownedOutfits,
      removeGirlOutfit,
      removeOutfit,
    ],
  );

  const feedOneCrop = useCallback(
    (crop: CropType) => {
      if (sleeping || bathing) {
        showHint('Wake Cappy or finish the bath before feeding.');
        return;
      }
      if (!feedCapy(crop)) {
        playSoundEffect('error');
        showHint(`No ${CROPS[crop].label.toLowerCase()} in the harvest.`);
        return;
      }
      playSoundEffect('eat');
      setBowlFull(true);
      if (bowlTimeout.current) clearTimeout(bowlTimeout.current);
      bowlTimeout.current = setTimeout(() => setBowlFull(false), 1100);
      playMotion('eat', selectedHero ? 500 : 1100);
      if (selectedHero) {
        if (heroFeedTimeout.current) clearTimeout(heroFeedTimeout.current);
        heroFeedTimeout.current = setTimeout(() => playMotion('happy', 500), 500);
      }
      showHint(`Cappy enjoyed the ${CROPS[crop].label.toLowerCase()}!`);
    },
    [bathing, feedCapy, playMotion, selectedHero, showHint, sleeping],
  );

  const dropCropInBowl = useCallback(
    (crop: CropType, x: number, y: number) => {
      if (sleeping || bathing) {
        showHint('Wake Cappy or finish the bath before feeding.');
        return;
      }
      bowlTarget.current?.measureInWindow((left, top, targetWidth, targetHeight) => {
        if (x >= left && x <= left + targetWidth && y >= top && y <= top + targetHeight) {
          feedOneCrop(crop);
        } else {
          showHint('Drop the crop into the food bowl.');
        }
      });
    },
    [bathing, feedOneCrop, showHint, sleeping],
  );

  const startBath = useCallback(() => {
    if (sleeping) {
      showHint('Wake Cappy before starting a bath.');
      return;
    }
    if (bathing) {
      showHint('Drag the soap across Cappy to make bubbles.');
      return;
    }
    setBathing(true);
    setBubbleCount(0);
    startLoopingSoundEffect('bath_bubbles');
    playMotion('bath', null);
    showHint('Drag the soap across Cappy to make bubbles.');
  }, [bathing, playMotion, showHint, sleeping]);

  const rubWithSoap = useCallback(
    (x: number, y: number) => {
      if (!bathing) return;
      cappyTarget.current?.measureInWindow((left, top, targetWidth, targetHeight) => {
        if (x >= left && x <= left + targetWidth && y >= top && y <= top + targetHeight) {
          setBubbleCount((count) => Math.min(3, count + 1));
          showHint('Lovely bubbles! Tap the shower to rinse.');
        } else {
          showHint('Rub the soap over Cappy.');
        }
      });
    },
    [bathing, showHint],
  );

  const rinseBath = useCallback(() => {
    if (!bathing || bubbleCount === 0) {
      showHint('Rub Cappy with soap before rinsing.');
      return;
    }
    batheCapy();
    stopSoundEffect('bath_bubbles');
    playSoundEffect('rinse');
    setBathing(false);
    setBubbleCount(0);
    playMotion('idle', null);
    setSparklesVisible(true);
    if (sparklesTimeout.current) clearTimeout(sparklesTimeout.current);
    sparklesTimeout.current = setTimeout(() => setSparklesVisible(false), 1300);
    showHint('Cappy is all clean!');
  }, [batheCapy, bathing, bubbleCount, playMotion, showHint]);

  const wakeCappy = useCallback(() => {
    if (!sleeping) return;
    playSoundEffect('wake_up');
    setSleeping(false);
    playMotion('idle', null);
    showHint('Good morning, Cappy!');
  }, [playMotion, showHint, sleeping]);

  const toggleSleep = useCallback(() => {
    if (sleeping) {
      wakeCappy();
      return;
    }
    if (bathing) {
      showHint('Finish Cappy’s bath before bedtime.');
      return;
    }
    sleepCapy();
    playSoundEffect('sleep');
    setSleeping(true);
    playMotion('sleep', null);
    showHint('Cappy is sleeping. Tap the bed to wake him.');
  }, [bathing, playMotion, showHint, sleepCapy, sleeping, wakeCappy]);

  const cuddle = useCallback(() => {
    if (sleeping || bathing) return;
    cuddleCapy();
    playSoundEffect('cuddle');
    setHeartsVisible(true);
    if (heartsTimeout.current) clearTimeout(heartsTimeout.current);
    heartsTimeout.current = setTimeout(() => setHeartsVisible(false), 1500);
    playMotion('happy', 1500);
    showHint('Cappy loves your cuddles!');
  }, [bathing, cuddleCapy, playMotion, showHint, sleeping]);

  const cappyResponder = useMemo(
    () =>
      // PanResponder owns gesture refs internally and must be created for the render handlers.
      // eslint-disable-next-line react-hooks/refs
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderRelease: () => {
          if (sleeping) wakeCappy();
          else cuddle();
        },
      }),
    [cuddle, sleeping, wakeCappy],
  );

  const drawImage = (
    image: ReturnType<typeof useImage>,
    x: number,
    y: number,
    key: string,
    sizeScale = ART_SCALE,
  ) => {
    if (!image) return null;
    return (
      <SkiaImage
        key={key}
        image={image}
        x={offsetX + x * scale}
        y={offsetY + y * scale}
        width={image.width() * sizeScale * scale}
        height={image.height() * sizeScale * scale}
        sampling={SAMPLING}
      />
    );
  };

  const sceneRect = (x: number, y: number, rectWidth: number, rectHeight: number) => ({
    position: 'absolute' as const,
    left: offsetX + x * scale,
    top: offsetY + y * scale,
    width: rectWidth * scale,
    height: rectHeight * scale,
  });

  const exit = () => {
    if (isExiting.current) return;
    playSoundEffect('door');
    isExiting.current = true;
    Animated.timing(opacity, {
      toValue: 0,
      duration: 450,
      useNativeDriver: Platform.OS !== 'web',
    }).start(({ finished }) => {
      if (finished) onExit();
      else isExiting.current = false;
    });
  };

  const doorWidth = exitDoor ? exitDoor.width() * ART_SCALE * scale : 0;
  const doorHeight = exitDoor ? exitDoor.height() * ART_SCALE * scale : 0;
  const bowlWidth = foodBowlEmpty ? foodBowlEmpty.width() * ART_SCALE : 320;
  const bowlHeight = foodBowlEmpty ? foodBowlEmpty.height() * ART_SCALE : 320;
  const tubWidth = bathtubFront ? bathtubFront.width() * ART_SCALE : 575;
  const tubHeight = bathtubFront ? bathtubFront.height() * ART_SCALE : 320;
  const cappyScenePosition = sceneRect(
    cappyPosition.x,
    cappyPosition.y,
    cappyWidth,
    cappyHeight,
  );
  const hasHarvest = CROP_ORDER.some((crop) => harvests[crop] > 0);
  // The crop panel sits on the right, so it must start after the bed or it covers the bed and blocks
  // tapping it to sleep. The bed is drawn at scene x 820 with the art scaled by ART_SCALE.
  const bedRightSceneX = 820 + (bed ? bed.width() * ART_SCALE : 330) + 16;
  const inventoryRightEdge = width - insets.right - 10;
  const inventoryWidth = Math.min(
    410,
    Math.max(160, inventoryRightEdge - (offsetX + bedRightSceneX * scale)),
  );
  const toolSize = Math.max(48, 94 * scale);
  const closetWidth = closet ? closet.width() * ART_SCALE : 260;
  const closetHeight = closet ? closet.height() * ART_SCALE : 340;
  const closetCenter = {
    x: offsetX + (1430 + closetWidth / 2) * scale,
    y: offsetY + (240 + closetHeight / 2) * scale,
  };
  const cappyCenter = {
    x: offsetX + (cappyPosition.x + cappyWidth / 2) * scale,
    y: offsetY + (cappyPosition.y + cappyHeight / 2) * scale,
  };
  const flightStart = flightToCappy ? closetCenter : cappyCenter;
  const flightDelta = flightToCappy
    ? { x: cappyCenter.x - closetCenter.x, y: cappyCenter.y - closetCenter.y }
    : { x: closetCenter.x - cappyCenter.x, y: closetCenter.y - cappyCenter.y };
  const flightIcon =
    flyingWardrobeItem === null
      ? undefined
      : isGirlCapybara
        ? GIRL_WARDROBE_ICON_ASSETS[flyingWardrobeItem]
        : WARDROBE_ICON_ASSETS[flyingWardrobeItem];
  const windowClip = {
    x: offsetX + 700 * scale,
    y: offsetY + 100 * scale,
    width: 520 * scale,
    height: 370 * scale,
  };

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.room, { opacity }]}>
      <Canvas style={StyleSheet.absoluteFill}>
        <Group clip={{ x: offsetX, y: offsetY, width: SCENE_WIDTH * scale, height: 700 * scale }}>
          <Group clip={windowClip} invertClip>
            {drawImage(wallpaper, 0, 0, 'wallpaper')}
          </Group>
        </Group>
        {drawImage(floor, 0, 700, 'floor')}
        <Group clip={windowClip}>{drawImage(room, 0, 0, 'window')}</Group>
        {drawImage(exitDoor, 40, 260, 'exit-door')}
        {drawImage(placedPainting, 380, 180, 'painting')}
        {drawImage(placedLamp, 1220, 440, 'lamp')}
        {drawImage(placedRug, 560, 820, 'rug')}
        {placedDecorations.furniture &&
          drawImage(placedFurniture, 1300, 600, 'decoration-furniture')}
        {placedDecorations.plants &&
          drawImage(placedPlant, 500, 500, 'decoration-plant')}
        {drawImage(closet, 1430, 240, 'closet')}
        {drawImage(bed, 820, 600, 'bed')}
        {drawImage(bathtubBack, 40, 700, 'bathtub-back')}
        {selectedHero ? (
          <HeroCharacter
            folder={selectedHero}
            frame={heroFrame}
            x={offsetX + cappyPosition.x * scale}
            y={offsetY + cappyPosition.y * scale}
            width={cappyWidth * scale}
            height={cappyHeight * scale}
            flipX={false}
          />
        ) : drawImage(displayedCappy, cappyPosition.x, cappyPosition.y, 'cappy')}
        {!selectedHero && !sleeping &&
          !bathing &&
          outfitLayers.map((source, index) => (
            <HouseLayer
              key={`outfit-${index}`}
              source={source}
              x={cappyPosition.x}
              y={cappyPosition.y}
              scale={scale}
              offsetX={offsetX}
              offsetY={offsetY}
            />
          ))}
        {muddy && drawImage(mud, cappyPosition.x, cappyPosition.y, 'mud')}
        {bathing && bubbleCount > 0 && (
          <>
            {drawImage(bubblePile, 190, 485, 'bubble-pile', 0.46)}
            {drawImage(bubble, 395, 510, 'bath-bubble', 0.23)}
          </>
        )}
        {heartsVisible && drawImage(heart, cappyPosition.x + 150, cappyPosition.y - 130, 'heart', 0.42)}
        {sparklesVisible && drawImage(sparkle, 770, 550, 'sparkle', 0.35)}
        {sleeping && !selectedHero && drawImage(bedBlanket, 820, 600, 'bed-blanket')}
        {sleeping && drawImage(zzz, 1110, 515, 'zzz', 0.34)}
        {drawImage(bathtubFront, 40, 700, 'bathtub-front')}
        {drawImage(bowl, 560, 790, 'food-bowl')}
      </Canvas>

      {sleeping && (
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, styles.nightTint, { opacity: nightTintOpacity }]}
        />
      )}

      {exitDoor && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Exit the house and return to the garden"
          onPress={exit}
          style={[
            styles.exitTarget,
            {
              left: offsetX + 40 * scale,
              top: offsetY + 260 * scale,
              width: doorWidth,
              height: doorHeight,
            },
          ]}
        />
      )}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Decorate the house"
        onPress={openDecoration}
        style={[
          styles.decorateButton,
          { top: insets.top + 10, left: insets.left + 10 },
        ]}
      >
        <Text style={styles.decorateButtonText}>Decorate</Text>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open Cappy’s wardrobe"
        accessibilityHint="Choose an outfit you have purchased."
        onPress={openWardrobe}
        style={[
          styles.sceneTarget,
          sceneRect(1430, 240, closetWidth, closetHeight),
        ]}
      />

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={sleeping ? 'Wake Cappy' : 'Tap the bed to let Cappy sleep'}
        onPress={toggleSleep}
        style={[
          styles.sceneTarget,
          sceneRect(835, 610, 330, 175),
        ]}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={bathing ? 'Continue Cappy’s bath' : 'Tap the bathtub to start a bath'}
        onPress={startBath}
        style={[
          styles.sceneTarget,
          sceneRect(55, 715, tubWidth - 30, tubHeight - 28),
        ]}
      />

      <View
        ref={bowlTarget}
        collapsable={false}
        pointerEvents="none"
        style={sceneRect(560, 790, bowlWidth, bowlHeight)}
      />
      {!sleeping && (
        <View
          ref={cappyTarget}
          collapsable={false}
          {...cappyResponder.panHandlers}
          accessibilityRole="button"
          accessibilityLabel="Stroke Cappy for a cuddle"
          style={[styles.sceneTarget, cappyScenePosition]}
        />
      )}

      {bathing && (
        <>
          <DraggableSoap
            size={toolSize}
            style={{
              position: 'absolute',
              left: offsetX + 520 * scale,
              top: offsetY + 560 * scale,
              width: toolSize,
              height: toolSize,
            }}
            onDrop={rubWithSoap}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              bubbleCount > 0
                ? 'Tap the shower to rinse Cappy'
                : 'Shower; use soap on Cappy first'
            }
            accessibilityState={{ disabled: bubbleCount === 0 }}
            disabled={bubbleCount === 0}
            onPress={rinseBath}
            style={[
              styles.showerTarget,
              {
                left: offsetX + 520 * scale,
                top: offsetY + 455 * scale,
                width: toolSize,
                height: toolSize,
                opacity: bubbleCount > 0 ? 1 : 0.65,
              },
            ]}
          >
            <PixelIcon source={require('./assets_new/house/care/shower_head.png')} size={toolSize} />
          </Pressable>
          <Text
            pointerEvents="none"
            style={[
              styles.worldHint,
              {
                left: offsetX + 430 * scale,
                top: offsetY + 420 * scale,
              },
            ]}
          >
            Bubbles: {bubbleCount}
          </Text>
        </>
      )}

      <CareStatus
        care={care}
        top={insets.top + 10}
        right={insets.right + 10}
        width={Math.min(330, width * 0.4)}
      />

      <View
        pointerEvents="box-none"
        style={[
          styles.inventoryPanel,
          {
            right: insets.right + 10,
            bottom: insets.bottom + 10,
            width: inventoryWidth,
          },
        ]}
      >
        <View pointerEvents="none" style={styles.inventoryBackground} />
        <Text pointerEvents="none" style={styles.inventoryTitle}>
          CROPS · DRAG ONE TO THE BOWL
        </Text>
        {hasHarvest ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.cropList}
          >
            {CROP_ORDER.filter((crop) => harvests[crop] > 0).map((crop) => (
              <CropInventoryItem
                key={crop}
                crop={crop}
                amount={harvests[crop]}
                onDrop={dropCropInBowl}
                onTap={feedOneCrop}
              />
            ))}
          </ScrollView>
        ) : (
          <Text style={styles.emptyInventory}>
            No harvested crops yet. Grow and harvest outside.
          </Text>
        )}
      </View>

      {/* Keep the hint left of the bed and bowl, whatever the screen shape or font scale. */}
      <Text
        pointerEvents="none"
        maxFontSizeMultiplier={1.3}
        style={[
          styles.hint,
          {
            left: insets.left + 12,
            bottom: insets.bottom + 14,
            maxWidth: Math.max(
              150,
              Math.min(
                width - inventoryWidth - insets.left - insets.right - 42,
                offsetX + HINT_RIGHT_LIMIT_SCENE_X * scale - insets.left - 12,
              ),
            ),
          },
        ]}
      >
        {hint || (bathing
          ? 'Drag soap across Cappy, then tap the shower.'
          : sleeping
            ? 'Cappy is sleeping. Tap the bed to wake him.'
            : 'Tap the tub or bed, stroke Cappy, or feed him from the bowl.')}
      </Text>

      {wardrobeOpen && (
        <Animated.View
          accessibilityViewIsModal
          style={[
            styles.wardrobeOverlay,
            {
              opacity: wardrobePanelProgress,
            },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close Cappy’s wardrobe"
            onPress={closeWardrobe}
            style={StyleSheet.absoluteFill}
          />
          <Animated.View
            style={[
              styles.wardrobePanel,
              {
                width: Math.min(440, width - insets.left - insets.right - 32),
                maxHeight: Math.max(250, height - insets.top - insets.bottom - 40),
                transform: [
                  {
                    translateY: wardrobePanelProgress.interpolate({
                      inputRange: [0, 1],
                      outputRange: [18, 0],
                    }),
                  },
                  {
                    scale: wardrobePanelProgress.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.94, 1],
                    }),
                  },
                ],
              },
            ]}
          >
            <View style={styles.wardrobeHeader}>
              <View style={styles.wardrobeHeaderCopy}>
                <Text style={styles.wardrobeTitle}>
                  {isGirlCapybara ? 'Girl capybara wardrobe' : 'Cappy’s wardrobe'}
                </Text>
                <Text style={styles.wardrobeSubtitle}>Only outfits you own are kept here.</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Switch to ${isGirlCapybara ? 'boy' : 'girl'} capybara for free`}
                onPress={() => {
                  selectCapybara(isGirlCapybara ? 'boy' : 'girl');
                  setWardrobeMessage('');
                  playSoundEffect('equip_outfit');
                }}
                style={styles.wardrobeSwitch}
              >
                <Text style={styles.wardrobeSwitchText}>
                  {isGirlCapybara ? 'Boy' : 'Girl'}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close Cappy’s wardrobe"
                onPress={closeWardrobe}
                style={styles.wardrobeClose}
              >
                <Text style={styles.wardrobeCloseText}>×</Text>
              </Pressable>
            </View>
            {ownedWardrobeItems.length > 0 ? (
              <ScrollView
                style={styles.wardrobeList}
                contentContainerStyle={styles.wardrobeListContent}
                showsVerticalScrollIndicator={false}
              >
                {ownedWardrobeItems.map((item, index) => (
                  <WardrobeItemCard
                    key={item.id}
                    item={item}
                    index={index}
                    icon={
                      isGirlCapybara
                        ? GIRL_WARDROBE_ICON_ASSETS[item.id]
                        : WARDROBE_ICON_ASSETS[item.id]
                    }
                    equipped={
                      isGirlCapybara
                        ? GIRL_WARDROBE_SLOTS.some(
                            (slot) => slot === item.slot && girlEquippedOutfits[slot] === item.id,
                          )
                        : WARDROBE_SLOTS.some(
                            (slot) => slot === item.slot && equippedOutfits[slot] === item.id,
                          )
                    }
                    onPress={toggleWardrobeItem}
                  />
                ))}
              </ScrollView>
            ) : (
              <Text style={styles.wardrobeEmpty}>
                {isGirlCapybara
                  ? 'No girl outfits yet. The sheep has dresses and accessories in the garden shop.'
                  : 'No purchased outfits yet. Buy clothes from the garden shop first.'}
              </Text>
            )}
            {!!wardrobeMessage && (
              <Text accessibilityLiveRegion="polite" style={styles.wardrobeMessage}>
                {wardrobeMessage}
              </Text>
            )}
          </Animated.View>
        </Animated.View>
      )}

      <Modal
        transparent
        visible={decorateOpen}
        animationType="fade"
        onRequestClose={closeDecoration}
      >
        <View accessibilityViewIsModal style={styles.decorationOverlay}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close decoration menu"
            onPress={closeDecoration}
            style={StyleSheet.absoluteFill}
          />
          <View
            style={[
              styles.decorationPanel,
              {
                width: Math.min(560, width - insets.left - insets.right - 32),
                maxHeight: Math.max(250, height - insets.top - insets.bottom - 40),
              },
            ]}
          >
            <View style={styles.decorationHeader}>
              <View style={styles.decorationHeaderCopy}>
                <Text style={styles.decorationTitle}>Decorate your home</Text>
                <Text style={styles.decorationSubtitle}>{coins} coins</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close decoration menu"
                onPress={closeDecoration}
                style={styles.wardrobeClose}
              >
                <Text style={styles.wardrobeCloseText}>×</Text>
              </Pressable>
            </View>
            {decorationSpot === null ? (
              <ScrollView
                style={styles.decorationList}
                contentContainerStyle={styles.decorationListContent}
                showsVerticalScrollIndicator={false}
              >
                {DECORATION_SPOTS.map(({ category, label }) => {
                  const placedId = placedDecorations[category];
                  return (
                    <Pressable
                      key={category}
                      accessibilityRole="button"
                      accessibilityLabel={`Decorate ${label.toLowerCase()}`}
                      onPress={() => {
                        setDecorationSpot(category);
                        setDecorationMessage('');
                      }}
                      style={styles.decorationSpotButton}
                    >
                      <View style={styles.decorationSpotCopy}>
                        <Text style={styles.decorationSpotName}>{label}</Text>
                        <Text style={styles.decorationSpotCurrent}>
                          {placedId ? wardrobeLabel(placedId) : 'Empty'}
                        </Text>
                      </View>
                      <Text style={styles.decorationSpotArrow}>›</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : (
              <>
                <View style={styles.decorationCategoryHeader}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Back to decoration spots"
                    onPress={() => setDecorationSpot(null)}
                    style={styles.decorationBackButton}
                  >
                    <Text style={styles.decorationBackText}>‹ Spots</Text>
                  </Pressable>
                  <Text style={styles.decorationCategoryTitle}>
                    {DECORATION_SPOTS.find((spot) => spot.category === decorationSpot)?.label}
                  </Text>
                </View>
                <ScrollView
                  style={styles.decorationList}
                  contentContainerStyle={styles.decorationListContent}
                  showsVerticalScrollIndicator={false}
                >
                  {decorationItems.map((item) => {
                    const owned = ownedDecorations.includes(item.id);
                    const placed = placedDecorations[item.category] === item.id;
                    const tooExpensive = !owned && coins < item.price;
                    return (
                      <View key={item.id} style={styles.decorationItemRow}>
                        <Image
                          source={DECORATION_ASSETS[item.id]}
                          resizeMode="contain"
                          style={styles.decorationItemImage}
                        />
                        <View style={styles.decorationItemCopy}>
                          <Text style={styles.decorationItemName}>{wardrobeLabel(item.id)}</Text>
                          <Text style={styles.decorationItemPrice}>
                            {item.price === 0 ? 'Free' : `${item.price} coins`}
                            {owned ? ' · Owned' : ''}
                            {isHolidayDecoration(item.id) ? ' · Holiday' : ''}
                          </Text>
                        </View>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={
                            placed
                              ? `${wardrobeLabel(item.id)} is placed`
                              : owned
                                ? `Place ${wardrobeLabel(item.id)}`
                                : `Buy ${wardrobeLabel(item.id)} for ${item.price} coins`
                          }
                          accessibilityState={{ disabled: tooExpensive, selected: placed }}
                          disabled={tooExpensive}
                          onPress={() => decorateItem(item)}
                          style={[
                            styles.decorationAction,
                            placed && styles.decorationPlaced,
                            tooExpensive && styles.decorationDisabled,
                          ]}
                        >
                          <Text style={styles.decorationActionText}>
                            {placed ? 'Placed' : owned ? 'Place' : 'Buy'}
                          </Text>
                        </Pressable>
                      </View>
                    );
                  })}
                </ScrollView>
              </>
            )}
            {!!decorationMessage && (
              <Text accessibilityLiveRegion="polite" style={styles.decorationMessage}>
                {decorationMessage}
              </Text>
            )}
          </View>
        </View>
      </Modal>

      {flightIcon !== undefined && (
        <Animated.Image
          pointerEvents="none"
          source={flightIcon}
          resizeMode="contain"
          style={[
            styles.wardrobeFlight,
            {
              left: flightStart.x - 24,
              top: flightStart.y - 24,
              opacity: wardrobeFlightProgress.interpolate({
                inputRange: [0, 0.12, 0.82, 1],
                outputRange: [0, 1, 1, 0],
              }),
              transform: [
                {
                  translateX: wardrobeFlightProgress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, flightDelta.x],
                  }),
                },
                {
                  translateY: wardrobeFlightProgress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, flightDelta.y],
                  }),
                },
                {
                  scale: wardrobeFlightProgress.interpolate({
                    inputRange: [0, 0.5, 1],
                    outputRange: [0.65, 1.25, 0.8],
                  }),
                },
              ],
            },
          ]}
        />
      )}
    </Animated.View>
  );
}

function WardrobeItemCard({
  item,
  index,
  equipped,
  icon,
  onPress,
}: {
  item: WardrobeItem | GirlWardrobeItem;
  index: number;
  equipped: boolean;
  icon: number;
  onPress: (item: WardrobeItem | GirlWardrobeItem) => void;
}) {
  const [entrance] = useState(() => new Animated.Value(0));
  const label = wardrobeLabel(item.id);
  useEffect(() => {
    const animation = Animated.spring(entrance, {
      toValue: 1,
      delay: index * 55,
      tension: 140,
      friction: 16,
      useNativeDriver: Platform.OS !== 'web',
    });
    animation.start();
    return () => animation.stop();
  }, [entrance, index]);

  return (
    <Animated.View
      style={[
        styles.wardrobeCard,
        {
          opacity: entrance,
          transform: [
            {
              translateY: entrance.interpolate({
                inputRange: [0, 1],
                outputRange: [12, 0],
              }),
            },
          ],
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${equipped ? 'Remove' : 'Wear'} ${label}`}
        accessibilityState={{ selected: equipped }}
        onPress={() => onPress(item)}
        style={styles.wardrobeCardButton}
      >
        <Image
          source={icon}
          resizeMode="contain"
          style={styles.wardrobeItemIcon}
        />
        <View style={styles.wardrobeCardCopy}>
          <Text style={styles.wardrobeCardName}>{label}</Text>
          <Text style={styles.wardrobeCardSlot}>
            {equipped ? `Equipped · ${item.slot}` : item.slot}
          </Text>
        </View>
        <Text style={[styles.wardrobeWearTag, equipped && styles.wardrobeEquippedTag]}>
          {equipped ? 'Wearing' : 'Wear'}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

function HouseLayer({
  source,
  x,
  y,
  scale,
  offsetX,
  offsetY,
}: {
  source: number;
  x: number;
  y: number;
  scale: number;
  offsetX: number;
  offsetY: number;
}) {
  const image = useImage(source);
  if (!image) return null;
  return (
    <SkiaImage
      image={image}
      x={offsetX + x * scale}
      y={offsetY + y * scale}
      width={image.width() * ART_SCALE * scale}
      height={image.height() * ART_SCALE * scale}
      sampling={SAMPLING}
    />
  );
}

function PixelIcon({ source, size }: { source: number; size: number }) {
  const image = useImage(source);
  return (
    <Canvas style={{ width: size, height: size }}>
      {image && (
        <SkiaImage
          image={image}
          x={0}
          y={0}
          width={size}
          height={size}
          fit="contain"
          sampling={SAMPLING}
        />
      )}
    </Canvas>
  );
}

function DraggableSoap({
  size,
  style,
  onDrop,
}: {
  size: number;
  style: StyleProp<ViewStyle>;
  onDrop: (x: number, y: number) => void;
}) {
  const [dragging, setDragging] = useState(false);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_, gesture) => Math.hypot(gesture.dx, gesture.dy) > 4,
        onPanResponderGrant: () => setDragging(true),
        onPanResponderMove: (_, gesture) => setOffset({ x: gesture.dx, y: gesture.dy }),
        onPanResponderRelease: (_, gesture) => {
          setDragging(false);
          setOffset({ x: 0, y: 0 });
          onDrop(gesture.moveX, gesture.moveY);
        },
        onPanResponderTerminate: () => {
          setDragging(false);
          setOffset({ x: 0, y: 0 });
        },
      }),
    [onDrop],
  );

  return (
    <View
      {...responder.panHandlers}
      accessibilityRole="button"
      accessibilityLabel="Soap; drag it over Cappy to make bubbles"
      accessibilityHint="Drag the soap icon onto Cappy to scrub him."
      style={[
        styles.soap,
        style,
        dragging && styles.draggingSoap,
        { transform: [{ translateX: offset.x }, { translateY: offset.y }] },
      ]}
    >
      <PixelIcon source={require('./assets_new/house/care/soap.png')} size={size} />
    </View>
  );
}

function CropInventoryItem({
  crop,
  amount,
  onDrop,
  onTap,
}: {
  crop: CropType;
  amount: number;
  onDrop: (crop: CropType, x: number, y: number) => void;
  onTap: (crop: CropType) => void;
}) {
  const [dragging, setDragging] = useState(false);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_, gesture) => Math.hypot(gesture.dx, gesture.dy) > 4,
        onPanResponderGrant: () => setDragging(true),
        onPanResponderMove: (_, gesture) => setOffset({ x: gesture.dx, y: gesture.dy }),
        onPanResponderRelease: (_, gesture) => {
          setDragging(false);
          setOffset({ x: 0, y: 0 });
          onDrop(crop, gesture.moveX, gesture.moveY);
        },
        onPanResponderTerminate: () => {
          setDragging(false);
          setOffset({ x: 0, y: 0 });
        },
      }),
    [crop, onDrop],
  );

  return (
    <View
      {...responder.panHandlers}
      style={[
        styles.cropItem,
        dragging && styles.draggingCrop,
        { transform: [{ translateX: offset.x }, { translateY: offset.y }] },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Feed Cappy one ${CROPS[crop].label.toLowerCase()}; ${amount} available`}
        accessibilityHint="Drag this crop to the bowl, or tap to feed it."
        onPress={() => onTap(crop)}
        style={styles.cropButton}
      >
        <PixelIcon source={CROP_ART[crop]} size={22} />
        <Text style={styles.cropLabel}>{CROPS[crop].label} ×{amount}</Text>
      </Pressable>
    </View>
  );
}

function CareStatus({
  care,
  top,
  right,
  width,
}: {
  care: ReturnType<typeof useGameStore.getState>['petCare'];
  top: number;
  right: number;
  width: number;
}) {
  return (
    <View style={[styles.statusPanel, { top, right, width }]}>
      {CARE_STATS.map(({ key, label, icon, color }) => {
        const value = care[key];
        return (
          <View key={key} style={styles.statRow}>
            <PixelIcon source={icon} size={22} />
            <View style={styles.statDetails}>
              <View style={styles.statHeading}>
                <Text style={styles.statLabel}>{label}</Text>
                <Text style={styles.statValue}>{Math.round(value)}%</Text>
              </View>
              <View
                accessibilityRole="progressbar"
                accessibilityLabel={`${label}: ${Math.round(value)} percent`}
                accessibilityValue={{ min: 0, max: 100, now: Math.round(value) }}
                style={styles.statTrack}
              >
                <View
                  style={[
                    styles.statFill,
                    { width: `${Math.max(0, Math.min(100, value))}%`, backgroundColor: color },
                  ]}
                />
              </View>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  room: {
    backgroundColor: '#f7d9a8',
  },
  decorateButton: {
    position: 'absolute',
    zIndex: 10,
    minHeight: 42,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#5b3523',
    borderRadius: 13,
    backgroundColor: '#fff4da',
    elevation: 4,
  },
  decorateButtonText: { color: '#573722', fontSize: 15, fontWeight: '900' },
  decorationOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 50,
    elevation: 50,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    backgroundColor: 'rgba(52, 34, 23, 0.6)',
  },
  decorationPanel: {
    flexShrink: 1,
    padding: 14,
    borderWidth: 4,
    borderColor: '#5b3523',
    borderRadius: 18,
    backgroundColor: '#f7dfb3',
    shadowColor: '#28170f',
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    elevation: 12,
  },
  decorationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 10,
    paddingBottom: 9,
    borderBottomWidth: 2,
    borderBottomColor: '#d8b98f',
  },
  decorationHeaderCopy: { flex: 1, gap: 3 },
  decorationTitle: { color: '#573722', fontSize: 19, fontWeight: '900' },
  decorationSubtitle: { color: '#806047', fontSize: 12, fontWeight: '800' },
  decorationList: { flexShrink: 1, minHeight: 0 },
  decorationListContent: { gap: 7, paddingVertical: 2 },
  decorationSpotButton: {
    minHeight: 52,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 2,
    borderColor: '#c29a69',
    borderRadius: 11,
    backgroundColor: '#fff8e8',
  },
  decorationSpotCopy: { gap: 2 },
  decorationSpotName: { color: '#573722', fontSize: 14, fontWeight: '900' },
  decorationSpotCurrent: { color: '#806047', fontSize: 11, fontWeight: '700' },
  decorationSpotArrow: { color: '#8b5135', fontSize: 27, fontWeight: '900' },
  decorationCategoryHeader: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 7,
  },
  decorationBackButton: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#ffe7c7',
  },
  decorationBackText: { color: '#70482f', fontSize: 12, fontWeight: '900' },
  decorationCategoryTitle: { color: '#573722', fontSize: 14, fontWeight: '900' },
  decorationItemRow: {
    minHeight: 66,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderWidth: 2,
    borderColor: '#c29a69',
    borderRadius: 11,
    backgroundColor: '#fff8e8',
  },
  decorationItemImage: { width: 48, height: 48 },
  decorationItemCopy: { flex: 1, gap: 3 },
  decorationItemName: { color: '#573722', fontSize: 13, fontWeight: '900' },
  decorationItemPrice: { color: '#806047', fontSize: 11, fontWeight: '700' },
  decorationAction: {
    minWidth: 66,
    minHeight: 34,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#68964b',
    borderRadius: 9,
    backgroundColor: '#dff0c5',
  },
  decorationPlaced: { borderColor: '#8b6f45', backgroundColor: '#f0d9a6' },
  decorationDisabled: { opacity: 0.5 },
  decorationActionText: { color: '#573722', fontSize: 11, fontWeight: '900' },
  decorationMessage: {
    marginTop: 8,
    color: '#70482f',
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center',
  },
  exitTarget: {
    position: 'absolute',
  },
  sceneTarget: {
    position: 'absolute',
    backgroundColor: 'transparent',
  },
  nightTint: {
    backgroundColor: 'rgba(18, 31, 78, 0.8)',
  },
  showerTarget: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#58331f',
    borderRadius: 18,
    backgroundColor: '#fff2d8',
  },
  worldHint: {
    position: 'absolute',
    color: '#56351f',
    fontSize: 12,
    fontWeight: '900',
    textShadowColor: '#fff8e9',
    textShadowRadius: 3,
  },
  statusPanel: {
    position: 'absolute',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    padding: 9,
    borderWidth: 2,
    borderColor: '#5b3523',
    borderRadius: 14,
    backgroundColor: 'rgba(255, 244, 218, 0.94)',
  },
  statRow: {
    width: '48%',
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  statDetails: { flex: 1, gap: 3 },
  statHeading: { flexDirection: 'row', justifyContent: 'space-between' },
  statLabel: { color: '#573722', fontSize: 10, fontWeight: '800' },
  statValue: { color: '#573722', fontSize: 10, fontWeight: '900' },
  statTrack: {
    height: 7,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#754a30',
    borderRadius: 5,
    backgroundColor: '#d8c3a2',
  },
  statFill: { height: '100%', borderRadius: 4 },
  inventoryPanel: {
    position: 'absolute',
    minHeight: 98,
    padding: 8,
    borderWidth: 2,
    borderColor: '#5b3523',
    borderRadius: 14,
  },
  inventoryBackground: {
    ...StyleSheet.absoluteFill,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 244, 218, 0.94)',
  },
  inventoryTitle: {
    marginBottom: 4,
    color: '#573722',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  cropList: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cropItem: {
    width: 56,
    height: 52,
    overflow: 'visible',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#d2b48e',
    borderRadius: 10,
    backgroundColor: '#fff9ec',
  },
  draggingCrop: { borderColor: '#68964b', opacity: 0.8, zIndex: 2 },
  cropButton: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  cropLabel: { color: '#68452f', fontSize: 7, fontWeight: '900' },
  emptyInventory: {
    paddingVertical: 13,
    color: '#806047',
    fontSize: 10,
    fontWeight: '700',
  },
  soap: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#58331f',
    borderRadius: 16,
    backgroundColor: '#fff2d8',
  },
  draggingSoap: { opacity: 0.82, zIndex: 3 },
  wardrobeOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 40,
    elevation: 40,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(52, 34, 23, 0.56)',
  },
  wardrobePanel: {
    flexShrink: 1,
    padding: 14,
    borderWidth: 4,
    borderColor: '#5b3523',
    borderRadius: 18,
    backgroundColor: '#f7dfb3',
    shadowColor: '#28170f',
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    elevation: 12,
  },
  wardrobeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 10,
  },
  wardrobeHeaderCopy: { flex: 1, gap: 3 },
  wardrobeTitle: { color: '#573722', fontSize: 19, fontWeight: '900' },
  wardrobeSubtitle: { color: '#806047', fontSize: 11, fontWeight: '700' },
  wardrobeSwitch: {
    minWidth: 48,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    borderWidth: 2,
    borderColor: '#8b5a37',
    borderRadius: 9,
    backgroundColor: '#f1cc8b',
  },
  wardrobeSwitchText: { color: '#573722', fontSize: 12, fontWeight: '900' },
  wardrobeClose: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#70482f',
    borderRadius: 10,
    backgroundColor: '#fff4da',
  },
  wardrobeCloseText: { color: '#573722', fontSize: 23, fontWeight: '900', lineHeight: 25 },
  wardrobeList: { flexShrink: 1 },
  wardrobeListContent: { gap: 7, paddingVertical: 2 },
  wardrobeCard: {
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#c29a69',
    borderRadius: 12,
    backgroundColor: '#fff8e8',
  },
  wardrobeCardButton: {
    minHeight: 66,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  wardrobeItemIcon: { width: 46, height: 46 },
  wardrobeCardCopy: { flex: 1, gap: 3 },
  wardrobeCardName: { color: '#573722', fontSize: 13, fontWeight: '900' },
  wardrobeCardSlot: { color: '#806047', fontSize: 10, fontWeight: '700', textTransform: 'capitalize' },
  wardrobeWearTag: {
    minWidth: 58,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 9,
    backgroundColor: '#e2edc8',
    color: '#3f552e',
    fontSize: 10,
    fontWeight: '900',
    textAlign: 'center',
  },
  wardrobeEquippedTag: { backgroundColor: '#d8e8b6' },
  wardrobeEmpty: {
    paddingVertical: 24,
    color: '#806047',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  wardrobeMessage: {
    marginTop: 9,
    color: '#3f552e',
    fontSize: 11,
    fontWeight: '900',
    textAlign: 'center',
  },
  wardrobeFlight: {
    position: 'absolute',
    width: 48,
    height: 48,
    zIndex: 55,
    elevation: 55,
  },
  hint: {
    position: 'absolute',
    color: '#573722',
    fontSize: 10,
    fontWeight: '800',
    lineHeight: 14,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 243, 214, 0.88)',
    overflow: 'hidden',
  },
});
