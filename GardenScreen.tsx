import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  Alert,
  AppState,
  Image,
  Modal,
  PanResponder,
  Pressable,
  Platform,
  PixelRatio,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
  useWindowDimensions,
  type ImageStyle,
  type StyleProp,
} from 'react-native';
import {
  Atlas,
  Canvas,
  Circle,
  FilterMode,
  Group,
  Image as SkiaImage,
  MipmapMode,
  Path,
  Skia,
  useImage,
} from '@shopify/react-native-skia';
import AccountPanel from './AccountPanel';
import FriendsPanel from './FriendsPanel';
import CrewPanel from './CrewPanel';
import GiftMailboxPanel from './GiftMailboxPanel';
import {
  DAILY_GIFT_REWARD,
  DAILY_TASKS,
  CROPS,
  FERTILIZERS,
  FIREWORKS_TICKET_PRICE,
  ANIMAL_REQUESTS,
  ANIMAL_REQUEST_DELAY_MS,
  GARDEN_COLS,
  GARDEN_BORDER_TILES,
  GARDEN_FENCE_PRICE,
  GARDEN_PATH_CELLS,
  GARDEN_ROWS,
  GARDEN_SOIL_PRICE,
  GARDEN_TOTAL_COLS,
  GARDEN_TOTAL_ROWS,
  GUARD_DOG_POSITION,
  canPlaceGardenCell,
  canPlayerOccupy,
  findPlayerPath,
  findPlayerPathToAdjacentCell,
  facingPlotKey,
  getAnimalRequestReward,
  getCropGrowthProgress,
  GOLDEN_CARROT_SELL_PRICE,
  DEFAULT_STALL_POSITIONS,
  canPlaceStallAt,
  getStallSpriteRect,
  STALL_FOOTPRINT,
  type StallId,
  type StallPositions,
  type DailyTaskId,
  type GardenCell,
  type GardenFencePlacement,
  type GardenPlot,
  type FertilizerType,
  movePlayerByVector,
  PLAYER_CENTER_OFFSET_TILES,
  PLAYER_SPEED_TILES_PER_SECOND,
  playerCell,
  PLOT_CELLS,
  resolvePlayerPosition,
  TILE_SIZE,
  type CropType,
  type AnimalId,
  type Direction,
  type MovementVector,
  type PlayerPosition,
} from './gameRules';
import { useGameStore } from './gameStore';
import SeatPickerModal from './SeatPickerModal';
import { fetchMySeats } from './eventTickets';
import { EXPANSION_PARCEL_IDS, LAND_PARCELS, OBSTACLES } from './landRules';
import IsoTileLayer from './IsoTileLayer';
import {
  COMMON_BUILDING_FOOTPRINTS,
  COMMON_BUILDINGS,
  buildingAtCell,
  canPlaceBuilding,
  getBuildingCells,
  getBuildingDefinition,
  getDefenseFootprintSize,
  isoCameraOffset,
  isoCellCenter,
  isoGridDimensions,
  ISO_TILE_WIDTH,
  isoProjectWorld,
  isoSpriteRect,
  isoScreenDeltaToGrid,
  isoUnproject,
  isoFootprintRect,
  isoWorldRect,
  type BuildingId,
  type BuildingPlacementContext,
  type PlacedBuilding,
} from './villageRules';
import Snowfall from './Snowfall';
import MusicVolumeControl from './MusicVolumeControl';
import { isChristmasSeason } from './seasonalTheme';
import { WINTER_SCENERY_PLACEMENTS } from './winterGarden';
import HouseScreen from './HouseScreen';
import FarmLotScene from './FarmLotScene';
import { FARM_LOT_PRICE } from './farmLotRules';
import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient';
import {
  applyGuardDogCollectionToSyncedSave,
  getSyncedCloudSave,
  refreshSyncedSaveBaseline,
} from './accountSave';
import {
  parseGuardDogCollectionNotices,
  parseFriendCropCollectionResult,
  parseFriendGarden,
  parseGuardDogFeedResult,
  parseGuardDogStatus,
  type FriendGarden,
  type GuardDogCollectionNotice,
  type GuardDogStatus,
} from './guardDog';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import RaidPanel from './RaidPanel';
import { useRaidStore } from './raidStore';
import { canPlaceDefenseAt, type PlacedDefense, type PlaceableDefenseKind } from './raidRules';
import {
  playActionSoundEffect,
  playFootstep,
  playSoundEffect,
  stopSoundEffect,
} from './soundEffects';
import {
  getWardrobeItem,
  WARDROBE_OUTFITS,
  WARDROBE_SLOTS,
  type EquippedOutfits,
  type WardrobePose,
} from './wardrobe';
import {
  getGirlWardrobeItem,
  GIRL_WARDROBE_OUTFITS,
  GIRL_WARDROBE_SLOTS,
  isGirlWardrobeItemOnSale,
  type GirlEquippedOutfits,
} from './girlWardrobe';
import {
  WARDROBE_BODY_ASSETS,
  WARDROBE_ICON_ASSETS,
  WARDROBE_ITEM_ASSETS,
} from './wardrobeAssets';
import {
  GIRL_WARDROBE_BODY_ASSETS,
  GIRL_WARDROBE_ICON_ASSETS,
  GIRL_WARDROBE_ITEM_ASSETS,
} from './girlWardrobeAssets';

type Panel = 'inventory' | 'shop' | 'market' | 'requests' | 'daily' | 'settings' | 'friends' | 'mail' | null;
type ShopTab = 'seeds' | 'garden' | 'wardrobe';
type GardenPlacementMode = 'soil' | 'fence' | 'shovel' | 'stall' | 'defense' | 'building' | null;
type Cell = GardenCell;
type CropGrowthIndicator = {
  key: string;
  col: number;
  row: number;
  crop: CropType;
  isGolden: boolean;
  progress: number;
  needsWater: boolean;
};

function PanelOverlay({
  visible,
  onRequestClose,
  children,
}: {
  visible: boolean;
  onRequestClose: () => void;
  children: ReactNode;
}) {
  if (Platform.OS !== 'web') {
    return (
      <Modal
        transparent
        visible={visible}
        animationType="fade"
        onRequestClose={onRequestClose}
      >
        {children}
      </Modal>
    );
  }

  return (
    <View
      pointerEvents={visible ? 'auto' : 'none'}
      style={[
        StyleSheet.absoluteFill,
        styles.panelOverlay,
        !visible && styles.hiddenPanelOverlay,
      ]}
    >
      {children}
    </View>
  );
}

const ANIMAL_IDS: AnimalId[] = ['bunny', 'duck'];

type ShovelBounds = { minCol: number; maxCol: number; minRow: number; maxRow: number };
type ShovelTarget = {
  key: string;
  kind: 'obstacle' | 'soil' | 'fence';
  label: string;
  cell: GardenCell;
  bounds: ShovelBounds;
};
const boundsOf = (cells: readonly GardenCell[]): ShovelBounds => ({
  minCol: Math.min(...cells.map((item) => item.col)),
  maxCol: Math.max(...cells.map((item) => item.col)),
  minRow: Math.min(...cells.map((item) => item.row)),
  maxRow: Math.max(...cells.map((item) => item.row)),
});

// The rabbit wanders to a random open grass cell each time the garden opens.
const pickRabbitCell = (winter: boolean): GardenCell => {
  const state = useGameStore.getState();
  const winterCells: GardenCell[] = [];
  if (winter) {
    for (const placement of WINTER_SCENERY_PLACEMENTS) {
      const firstCol = Math.floor(placement.x / TILE_SIZE);
      const lastCol = Math.ceil((placement.x + placement.width) / TILE_SIZE) - 1;
      const firstRow = Math.floor(placement.y / TILE_SIZE);
      const lastRow = Math.ceil((placement.y + placement.height) / TILE_SIZE) - 1;
      for (let row = firstRow; row <= lastRow; row += 1) {
        for (let col = firstCol; col <= lastCol; col += 1) winterCells.push({ col, row });
      }
    }
  }
  // Keep the rabbit away from the dog's area so it does not always appear beside it.
  const dogCol = Math.floor(GUARD_DOG_POSITION.x / TILE_SIZE);
  const dogRow = Math.floor(GUARD_DOG_POSITION.y / TILE_SIZE);
  const nearDog = (cell: GardenCell) =>
    Math.abs(cell.col - dogCol) <= 2 && Math.abs(cell.row - dogRow) <= 2;
  const options: GardenCell[] = [];
  const farOptions: GardenCell[] = [];
  for (let row = 0; row < GARDEN_ROWS; row += 1) {
    for (let col = 0; col < GARDEN_COLS; col += 1) {
      const cell = { col, row };
      if (
        canPlaceGardenCell(
          cell,
          state.plots,
          state.placedGardenFences,
          [...state.gardenSoilTiles, ...winterCells],
          state.unlockedCells,
        )
      ) {
        if (!nearDog(cell)) farOptions.push(cell);
        options.push(cell);
      }
    }
  }
  const pool = farOptions.length > 0 ? farOptions : options;
  return pool.length > 0
    ? pool[Math.floor(Math.random() * pool.length)]
    : { col: 3, row: 1 };
};
const DAILY_TASK_IDS: DailyTaskId[] = ['water', 'harvest', 'care'];
const ANIMAL_ART: Record<AnimalId, number> = {
  bunny: require('./assets_new/characters/bunny.png'),
  duck: require('./assets_new/characters/duck.png'),
};
const DOG_ART = {
  house: require('./assets_new/guard_dog/scenery/dog_house.png'),
  awake1: require('./assets_new/guard_dog/dog/awake_1.png'),
  awake2: require('./assets_new/guard_dog/dog/awake_2.png'),
  bark1: require('./assets_new/guard_dog/dog/bark_1.png'),
  bark2: require('./assets_new/guard_dog/dog/bark_2.png'),
  sleep1: require('./assets_new/guard_dog/dog/sleep_1.png'),
  sleep2: require('./assets_new/guard_dog/dog/sleep_2.png'),
  happy: require('./assets_new/guard_dog/dog/happy.png'),
  awakeStatus: require('./assets_new/guard_dog/ui/status_awake.png'),
  asleepStatus: require('./assets_new/guard_dog/ui/status_asleep.png'),
  zzz: require('./assets_new/guard_dog/ui/zzz.png'),
  feed: require('./assets_new/guard_dog/ui/btn_feed_dog.png'),
  collect: require('./assets_new/guard_dog/ui/btn_collect.png'),
};
// Playable village: 44x44 tiles (1,936). The drawn world adds a 3-tile
// decorative border ring around it (50x50 total, 2,500 tiles) whose tiles sit
// at negative / overflow coordinates (-3..-1 and 44..46) in the same space.
const MAP_WIDTH = GARDEN_COLS * TILE_SIZE;
const MAP_HEIGHT = GARDEN_ROWS * TILE_SIZE;
const WORLD_WIDTH = GARDEN_TOTAL_COLS * TILE_SIZE;
const WORLD_HEIGHT = GARDEN_TOTAL_ROWS * TILE_SIZE;
const WORLD_MIN = -GARDEN_BORDER_TILES * TILE_SIZE;
// Follow-camera scale fits the original 16x9 village to the screen, so tiles
// keep their familiar size and only a neighbourhood is visible at a time.
const VIEWPORT_WORLD_WIDTH = 384;
const VIEWPORT_WORLD_HEIGHT = 216;
const MAX_GARDEN_SCALE = 192 / 40;
// Expansion parcels (see landRules) drawn as dark wilds until bought.
const EXPANSION_RECTS = EXPANSION_PARCEL_IDS.flatMap((id) => {
  const parcel = LAND_PARCELS.find((item) => item.id === id);
  return parcel ? [{ id: parcel.id, ...boundsOf(parcel.cells) }] : [];
});
const TOP_HUD_DESIGN_WIDTH = 426;
const UI_REFERENCE_HEIGHT = 360;
const MAX_UI_SCALE = 1.5;
const SAMPLING = { filter: FilterMode.Nearest, mipmap: MipmapMode.None };
const PIXEL_IMAGE_STYLE: ImageStyle & { imageRendering?: 'pixelated' } =
  Platform.OS === 'web' ? { imageRendering: 'pixelated' } : {};
const CHARACTER_SIZE_TILES = 1.5;
const HOUSE_DOOR_CELL = { col: 12, row: 2 };
const HOUSE_OUTSIDE_POSITION = { col: 11.75, row: 2.25 };
const CROP_ORDER: CropType[] = ['carrot', 'daisy', 'strawberry', 'sunflower'];
const FARM_FRUIT_ITEMS = [
  { type: 'apple', label: 'Apple', image: require('./assets_new/farm_lot/items/apple.png') },
  { type: 'orange', label: 'Orange', image: require('./assets_new/farm_lot/items/orange.png') },
  { type: 'mango', label: 'Mango', image: require('./assets_new/farm_lot/items/mango.png') },
] as const;
const CHARACTER_POSES: Record<Direction, readonly WardrobePose[]> = {
  down: ['front_1', 'front_2', 'front_3', 'front_4'],
  left: ['walk_1', 'walk_2', 'walk_3', 'walk_4'],
  right: ['walk_1', 'walk_2', 'walk_3', 'walk_4'],
  up: ['back_1', 'back_2', 'back_3', 'back_4'],
};
const CROP_ART: Record<
  CropType,
  { seed: number; ripe: number; growth: readonly [number, number, number] }
> = {
  carrot: {
    seed: require('./assets_new/items/seeds_carrot.png'),
    ripe: require('./assets_new/items/carrot.png'),
    growth: [
      require('./assets_new/growth/carrot_1.png'),
      require('./assets_new/growth/carrot_2.png'),
      require('./assets_new/growth/carrot_3.png'),
    ],
  },
  daisy: {
    seed: require('./assets_new/items/seeds_daisy.png'),
    ripe: require('./assets_new/items/daisy.png'),
    growth: [
      require('./assets_new/growth/daisy_1.png'),
      require('./assets_new/growth/daisy_2.png'),
      require('./assets_new/growth/daisy_3.png'),
    ],
  },
  strawberry: {
    seed: require('./assets_new/items/seeds_strawberry.png'),
    ripe: require('./assets_new/items/strawberry.png'),
    growth: [
      require('./assets_new/growth/strawberry_1.png'),
      require('./assets_new/growth/strawberry_2.png'),
      require('./assets_new/growth/strawberry_3.png'),
    ],
  },
  sunflower: {
    seed: require('./assets_new/items/seeds_sunflower.png'),
    ripe: require('./assets_new/items/sunflower.png'),
    growth: [
      require('./assets_new/growth/sunflower_1.png'),
      require('./assets_new/growth/sunflower_2.png'),
      require('./assets_new/growth/sunflower_3.png'),
    ],
  },
};
const GOLDEN_CARROT_ART = {
  growth: require('./assets_new/golden_carrot/growth/golden_carrot_3.png'),
  item: require('./assets_new/golden_carrot/items/golden_carrot.png'),
  sparkle1: require('./assets_new/golden_carrot/effects/gold_sparkle_1.png'),
  sparkle2: require('./assets_new/golden_carrot/effects/gold_sparkle_2.png'),
  popup: require('./assets_new/golden_carrot/ui/surprise_popup.png'),
};

const alignToPixel = (value: number) => PixelRatio.roundToNearestPixel(value);

// Keeps the camera centre far enough from the world edges that the viewport
// never shows past the border ring (unless the viewport is larger than the
// whole world, in which case the world is simply centred).
const clampCameraCenter = (
  center: { col: number; row: number },
  viewportWidth: number,
  viewportHeight: number,
  scale: number,
) => {
  if (viewportWidth <= 0 || viewportHeight <= 0 || !Number.isFinite(scale) || scale <= 0) {
    return center;
  }
  // The viewport is a rectangle on screen but a parallelogram in logical grid
  // space. Clamp against its four unprojected corners, rather than treating
  // screen width and height as independent square-grid axes.
  const relativeCorners = [
    { x: -viewportWidth / 2, y: -viewportHeight / 2 },
    { x: viewportWidth / 2, y: -viewportHeight / 2 },
    { x: viewportWidth / 2, y: viewportHeight / 2 },
    { x: -viewportWidth / 2, y: viewportHeight / 2 },
  ];
  const deltas = relativeCorners.map((point) =>
    isoUnproject(point, { scale, offsetX: 0, offsetY: 0 }),
  );
  if (deltas.some((delta) => delta === null)) return center;
  const validDeltas = deltas as { col: number; row: number }[];
  const minDeltaCol = Math.min(...validDeltas.map((delta) => delta.col));
  const maxDeltaCol = Math.max(...validDeltas.map((delta) => delta.col));
  const minDeltaRow = Math.min(...validDeltas.map((delta) => delta.row));
  const maxDeltaRow = Math.max(...validDeltas.map((delta) => delta.row));
  const worldMin = -GARDEN_BORDER_TILES;
  const worldMaxCol = GARDEN_COLS + GARDEN_BORDER_TILES;
  const worldMaxRow = GARDEN_ROWS + GARDEN_BORDER_TILES;
  const clampAxis = (value: number, min: number, max: number, worldCenter: number) =>
    min <= max ? Math.max(min, Math.min(max, value)) : worldCenter;
  return {
    col: clampAxis(
      center.col,
      worldMin - minDeltaCol,
      worldMaxCol - maxDeltaCol,
      (worldMin + worldMaxCol) / 2,
    ),
    row: clampAxis(
      center.row,
      worldMin - minDeltaRow,
      worldMaxRow - maxDeltaRow,
      (worldMin + worldMaxRow) / 2,
    ),
  };
};
const outfitLabel = (id: string) =>
  id.split('_').map((word) => word[0].toUpperCase() + word.slice(1)).join(' ');
const cropLabel = (crop: CropType, quantity: number) =>
  quantity === 1
    ? CROPS[crop].label
    : crop === 'strawberry'
      ? 'Strawberries'
      : `${CROPS[crop].label}s`;

function GardenCanvas({
  scale,
  offsetX,
  offsetY,
  viewportWidth,
  viewportHeight,
  waterFrame,
  player,
  facing,
  walkFrame,
  isMoving,
  isWatering,
  equippedOutfits,
  capybaraType,
  girlEquippedOutfits,
  winterTheme,
  farmAccessVisible,
  farmOwned,
  farmPurchaseHappy,
  giftAvailable,
  pendingFriendGiftCount,
  cropGrowthIndicators,
  fertilizerSparklePlotKey,
  fertilizerSparkleFrame,
  plots,
  gardenSoilTiles,
  placedGardenFences,
  placedDefenses,
  placedBuildings = [],
  removedObstacles,
  expandedParcels = [],
  rabbitCell = { col: 3, row: 1 },
  stallPositions = DEFAULT_STALL_POSITIONS,
  movingStall = null,
  dogAwake,
  dogBarking,
  dogHappy,
}: {
  scale: number;
  offsetX: number;
  offsetY: number;
  viewportWidth: number;
  viewportHeight: number;
  waterFrame: 0 | 1;
  player: PlayerPosition;
  facing: Direction;
  walkFrame: number;
  isMoving: boolean;
  isWatering: boolean;
  equippedOutfits: EquippedOutfits;
  capybaraType: 'boy' | 'girl';
  girlEquippedOutfits: GirlEquippedOutfits;
  winterTheme: boolean;
  farmAccessVisible: boolean;
  farmOwned: boolean;
  farmPurchaseHappy: boolean;
  giftAvailable: boolean;
  pendingFriendGiftCount: number;
  cropGrowthIndicators: CropGrowthIndicator[];
  fertilizerSparklePlotKey?: string | null;
  fertilizerSparkleFrame?: 0 | 1;
  plots: Record<string, GardenPlot>;
  gardenSoilTiles: GardenCell[];
  placedGardenFences: GardenFencePlacement[];
  placedDefenses: PlacedDefense[];
  placedBuildings?: readonly PlacedBuilding[];
  removedObstacles: string[];
  expandedParcels?: string[];
  rabbitCell?: GardenCell;
  stallPositions?: StallPositions;
  movingStall?: StallId | null;
  dogAwake: boolean;
  dogBarking: boolean;
  dogHappy: boolean;
}) {
  const isoLayout = { offsetX, offsetY, scale };
  const water1 = useImage(winterTheme
    ? require('./assets_new/winter_garden/tiles/water_1.png')
    : require('./assets_new/tiles/water_1.png'));
  const water2 = useImage(winterTheme
    ? require('./assets_new/winter_garden/tiles/water_2.png')
    : require('./assets_new/tiles/water_2.png'));
  const pondTopLeft = useImage(winterTheme
    ? require('./assets_new/winter_garden/tiles/pond_corner_top_left.png')
    : require('./assets_new/tiles/pond_corner_top_left.png'));
  const pondTopRight = useImage(winterTheme
    ? require('./assets_new/winter_garden/tiles/pond_corner_top_right.png')
    : require('./assets_new/tiles/pond_corner_top_right.png'));
  const pondBottomLeft = useImage(winterTheme
    ? require('./assets_new/winter_garden/tiles/pond_corner_bottom_left.png')
    : require('./assets_new/tiles/pond_corner_bottom_left.png'));
  const pondBottomRight = useImage(winterTheme
    ? require('./assets_new/winter_garden/tiles/pond_corner_bottom_right.png')
    : require('./assets_new/tiles/pond_corner_bottom_right.png'));
  const pondTop = useImage(winterTheme
    ? require('./assets_new/winter_garden/tiles/pond_edge_top.png')
    : require('./assets_new/tiles/pond_edge_top.png'));
  const pondBottom = useImage(winterTheme
    ? require('./assets_new/winter_garden/tiles/pond_edge_bottom.png')
    : require('./assets_new/tiles/pond_edge_bottom.png'));
  const pondLeft = useImage(winterTheme
    ? require('./assets_new/winter_garden/tiles/pond_edge_left.png')
    : require('./assets_new/tiles/pond_edge_left.png'));
  const pondRight = useImage(winterTheme
    ? require('./assets_new/winter_garden/tiles/pond_edge_right.png')
    : require('./assets_new/tiles/pond_edge_right.png'));
  const house = useImage(winterTheme
    ? require('./assets_new/winter_garden/scenery/house.png')
    : require('./assets_new/scenery/house.png'));
  const marketStall = useImage(require('./assets_new/market/stall/stall_full.png'));
  const seedStall = useImage(require('./assets_new/seed_seller/stall/seed_stall_full.png'));
  const farmVendorStall = useImage(
    winterTheme
      ? require('./assets_new/farm_lot/access/mouse/mouse_stall_snow.png')
      : require('./assets_new/farm_lot/access/mouse/mouse_stall.png'),
  );
  const farmVendorMouse = useImage(
    farmPurchaseHappy
      ? winterTheme
        ? require('./assets_new/farm_lot/access/mouse/mouse_happy_xmas.png')
        : require('./assets_new/farm_lot/access/mouse/mouse_happy.png')
      : winterTheme
        ? waterFrame === 0
          ? require('./assets_new/farm_lot/access/mouse/mouse_idle_1_xmas.png')
          : require('./assets_new/farm_lot/access/mouse/mouse_idle_2_xmas.png')
        : waterFrame === 0
          ? require('./assets_new/farm_lot/access/mouse/mouse_idle_1.png')
          : require('./assets_new/farm_lot/access/mouse/mouse_idle_2.png'),
  );
  const farmSaleSign = useImage(
    winterTheme
      ? require('./assets_new/farm_lot/access/signs/sign_for_sale_snow.png')
      : require('./assets_new/farm_lot/access/signs/sign_for_sale.png'),
  );
  const farmArrowRight = useImage(
    winterTheme
      ? require('./assets_new/farm_lot/access/signs/sign_farm_arrow_right_snow.png')
      : require('./assets_new/farm_lot/access/signs/sign_farm_arrow_right.png'),
  );
  const well = useImage(winterTheme
    ? require('./assets_new/winter_garden/scenery/well.png')
    : require('./assets_new/scenery/well.png'));
  const appleTree = useImage(winterTheme
    ? require('./assets_new/winter_garden/scenery/apple_tree.png')
    : require('./assets_new/scenery/apple_tree.png'));
  const fence = useImage(winterTheme
    ? require('./assets_new/winter_garden/scenery/fence.png')
    : require('./assets_new/scenery/fence.png'));
  const mailbox = useImage(winterTheme
    ? require('./assets_new/winter_garden/scenery/mailbox.png')
    : require('./assets_new/scenery/mailbox.png'));
  const mailboxEmpty = useImage(require('./assets_new/social/gifts/mailbox_empty.png'));
  const mailboxNew = useImage(require('./assets_new/social/gifts/mailbox_new.png'));
  const christmasTree = useImage(require('./assets_new/winter_garden/scenery/christmas_tree.png'));
  const snowyPine = useImage(require('./assets_new/winter_garden/scenery/snowy_pine.png'));
  const snowman = useImage(require('./assets_new/winter_garden/scenery/snowman.png'));
  const lampPost = useImage(require('./assets_new/winter_garden/scenery/lamp_post.png'));
  const giftPickup = useImage(require('./assets_new/winter_garden/items/gift_pickup.png'));
  const carrotGrowth1 = useImage(CROP_ART.carrot.growth[0]);
  const carrotGrowth2 = useImage(CROP_ART.carrot.growth[1]);
  const carrotGrowth3 = useImage(CROP_ART.carrot.growth[2]);
  const daisyGrowth1 = useImage(CROP_ART.daisy.growth[0]);
  const daisyGrowth2 = useImage(CROP_ART.daisy.growth[1]);
  const daisyGrowth3 = useImage(CROP_ART.daisy.growth[2]);
  const strawberryGrowth1 = useImage(CROP_ART.strawberry.growth[0]);
  const strawberryGrowth2 = useImage(CROP_ART.strawberry.growth[1]);
  const strawberryGrowth3 = useImage(CROP_ART.strawberry.growth[2]);
  const sunflowerGrowth1 = useImage(CROP_ART.sunflower.growth[0]);
  const sunflowerGrowth2 = useImage(CROP_ART.sunflower.growth[1]);
  const sunflowerGrowth3 = useImage(CROP_ART.sunflower.growth[2]);
  const sunflower = useImage(CROP_ART.sunflower.ripe);
  const goldenCarrotGrowth = useImage(GOLDEN_CARROT_ART.growth);
  const goldSparkle1 = useImage(GOLDEN_CARROT_ART.sparkle1);
  const goldSparkle2 = useImage(GOLDEN_CARROT_ART.sparkle2);
  const daisy = useImage(require('./assets_new/items/daisy.png'));
  const duck = useImage(require('./assets_new/characters/duck.png'));
  const bunny = useImage(ANIMAL_ART.bunny);
  const plotHighlight = useImage(require('./assets_new/ui/plot_highlight.png'));
  const fertilizedBasicOverlay = useImage(
    require('./assets_new/fertilizer/overlays/fertilized_basic.png'),
  );
  const fertilizedSuperOverlay = useImage(
    require('./assets_new/fertilizer/overlays/fertilized_super.png'),
  );
  const growSparkle1 = useImage(require('./assets_new/fertilizer/effects/grow_sparkle_1.png'));
  const growSparkle2 = useImage(require('./assets_new/fertilizer/effects/grow_sparkle_2.png'));
  const dogHouse = useImage(DOG_ART.house);
  const archerTowerImage = useImage(require('./assets_new/defenses/tower/archer_tower.png'));
  const crewGuardImage = useImage(require('./assets_new/defenses/guards/guard_alert.png'));
  const barracksImage = useImage(require('./assets_new/barracks/barracks.png'));
  const dogAwakeStatus = useImage(DOG_ART.awakeStatus);
  const dogAsleepStatus = useImage(DOG_ART.asleepStatus);
  const dogZzz = useImage(DOG_ART.zzz);
  const [dogAnimationFrame, setDogAnimationFrame] = useState(0);
  useEffect(() => {
    const frameTimer = setInterval(() => setDogAnimationFrame((frame) => (frame + 1) % 2), 450);
    return () => clearInterval(frameTimer);
  }, []);

  const renderedSoilTiles = [...PLOT_CELLS, ...gardenSoilTiles];
  const growthImages = {
    carrot: [carrotGrowth1, carrotGrowth2, carrotGrowth3],
    daisy: [daisyGrowth1, daisyGrowth2, daisyGrowth3],
    strawberry: [strawberryGrowth1, strawberryGrowth2, strawberryGrowth3],
    sunflower: [sunflowerGrowth1, sunflowerGrowth2, sunflowerGrowth3],
  };
  const grassCells: Cell[] = [];
  const flowerCells: Cell[] = [];
  const visibleGridPoints = [
    { x: 0, y: 0 },
    { x: viewportWidth, y: 0 },
    { x: viewportWidth, y: viewportHeight },
    { x: 0, y: viewportHeight },
  ].flatMap((point) => {
    const gridPoint = isoUnproject(point, isoLayout);
    return gridPoint ? [gridPoint] : [];
  });
  const rawFirstVisibleCol = visibleGridPoints.length
    ? Math.floor(Math.min(...visibleGridPoints.map((point) => point.col))) - 1
    : 0;
  const rawLastVisibleCol = visibleGridPoints.length
    ? Math.ceil(Math.max(...visibleGridPoints.map((point) => point.col))) + 1
    : GARDEN_COLS;
  const rawFirstVisibleRow = visibleGridPoints.length
    ? Math.floor(Math.min(...visibleGridPoints.map((point) => point.row))) - 1
    : 0;
  const rawLastVisibleRow = visibleGridPoints.length
    ? Math.ceil(Math.max(...visibleGridPoints.map((point) => point.row))) + 1
    : GARDEN_ROWS;
  // Grass/flowers only exist on playable tiles; the border ring around the
  // village is drawn as darker wilds behind them.
  const firstVisibleCol = Math.max(0, rawFirstVisibleCol);
  const lastVisibleCol = Math.min(GARDEN_COLS - 1, rawLastVisibleCol);
  const firstVisibleRow = Math.max(0, rawFirstVisibleRow);
  const lastVisibleRow = Math.min(GARDEN_ROWS - 1, rawLastVisibleRow);
  for (let row = firstVisibleRow; row <= lastVisibleRow; row += 1) {
    for (let col = firstVisibleCol; col <= lastVisibleCol; col += 1) {
      grassCells.push({ col, row });
      if ((col * 5 + row * 7) % 19 === 2) flowerCells.push({ col, row });
    }
  }
  // Fence posts and dark wild tiles on the border ring, culled to the screen.
  const borderFenceCells: { col: number; row: number; vertical: boolean }[] = [];
  const borderCells: Cell[] = [];
  for (let row = Math.max(-GARDEN_BORDER_TILES, rawFirstVisibleRow); row <= Math.min(GARDEN_ROWS - 1 + GARDEN_BORDER_TILES, rawLastVisibleRow); row += 1) {
    for (let col = Math.max(-GARDEN_BORDER_TILES, rawFirstVisibleCol); col <= Math.min(GARDEN_COLS - 1 + GARDEN_BORDER_TILES, rawLastVisibleCol); col += 1) {
      if (col < 0 || col >= GARDEN_COLS || row < 0 || row >= GARDEN_ROWS) {
        borderCells.push({ col, row });
      }
      const onRing =
        col === -GARDEN_BORDER_TILES || col === GARDEN_COLS - 1 + GARDEN_BORDER_TILES ||
        row === -GARDEN_BORDER_TILES || row === GARDEN_ROWS - 1 + GARDEN_BORDER_TILES;
      const onInnerEdge =
        (col === -1 || col === GARDEN_COLS || row === -1 || row === GARDEN_ROWS) &&
        col >= -1 && col <= GARDEN_COLS && row >= -1 && row <= GARDEN_ROWS;
      if (onRing || onInnerEdge) {
        borderFenceCells.push({ col, row, vertical: col === -1 || col === GARDEN_COLS });
      }
    }
  }
  const lockedExpansionRects = EXPANSION_RECTS.filter((rect) => !expandedParcels.includes(rect.id));
  const lockedCells = lockedExpansionRects.flatMap((rect) => {
    const cells: Cell[] = [];
    for (let row = rect.minRow; row <= rect.maxRow; row += 1) {
      for (let col = rect.minCol; col <= rect.maxCol; col += 1) cells.push({ col, row });
    }
    return cells;
  });

  const pathCells: Cell[] = GARDEN_PATH_CELLS.map(({ col, row }) => ({ col, row }));
  const pondCells: Cell[] = [
    ...Array.from({ length: 3 }, (_, row) =>
      Array.from({ length: 3 }, (_, col) => ({ col: col + 1, row: row + 3 })),
    ).flat(),
    ...Array.from({ length: 3 }, (_, row) =>
      Array.from({ length: 3 }, (_, col) => ({ col: col + 36, row: row + 36 })),
    ).flat(),
  ];
  const plotCells = renderedSoilTiles.map(({ col, row }) => ({ col, row }));
  const wetCells = plotCells.filter(({ col, row }) => plots[`${col},${row}`]?.wateredUntil !== null);
  const walkingFrame = isMoving ? (walkFrame + 3) % 4 : 1;
  const pose = isWatering ? 'watering' : CHARACTER_POSES[facing][walkingFrame];
  const facingDelta: Record<Direction, { col: number; row: number }> = {
    up: { col: 0, row: -1 },
    down: { col: 0, row: 1 },
    left: { col: -1, row: 0 },
    right: { col: 1, row: 0 },
  };
  const cell = playerCell(player);
  const facingCell = {
    col: cell.col + facingDelta[facing].col,
    row: cell.row + facingDelta[facing].row,
  };
  const facingPlot = plotCells.some(({ col, row }) => col === facingCell.col && row === facingCell.row);
  const [sparkleCol = Number.NaN, sparkleRow = Number.NaN] =
    fertilizerSparklePlotKey?.split(',').map(Number) ?? [];
  const sparklePosition =
    Number.isInteger(sparkleCol) && Number.isInteger(sparkleRow)
      ? { col: sparkleCol, row: sparkleRow }
      : null;
  const sparklePlot = fertilizerSparklePlotKey
    ? plots[fertilizerSparklePlotKey]
    : undefined;

  const seedRect = getStallSpriteRect('seed', stallPositions.seed);
  const marketRect = getStallSpriteRect('market', stallPositions.market);
  const renderImage = (
    image: ReturnType<typeof useImage>,
    imageX: number,
    imageY: number,
    imageWidth: number,
    imageHeight: number,
    key: string,
    rotation: number,
  ) => {
    if (!image) return null;
    const cullMargin = ISO_TILE_WIDTH * scale * 2;
    if (
      imageX + imageWidth < -cullMargin ||
      imageY + imageHeight < -cullMargin ||
      imageX > viewportWidth + cullMargin ||
      imageY > viewportHeight + cullMargin
    ) {
      return null;
    }
    const imageProps = {
      image,
      x: imageX,
      y: imageY,
      width: imageWidth,
      height: imageHeight,
      fit: 'contain' as const,
      sampling: SAMPLING,
    };
    return rotation === 0 ? (
      <SkiaImage key={key} {...imageProps} />
    ) : (
      <Group
        key={key}
        origin={{ x: imageX + imageWidth / 2, y: imageY + imageHeight / 2 }}
        transform={[{ rotate: rotation }]}
      >
        <SkiaImage {...imageProps} />
      </Group>
    );
  };

  // Ground tiles and overlays use the projected footprint as their bounds.
  const drawTileImage = (
    image: ReturnType<typeof useImage>,
    x: number,
    y: number,
    widthTiles: number,
    heightTiles: number,
    key: string,
    rotation = 0,
  ) => {
    const rect = isoWorldRect(
      x,
      y,
      widthTiles * TILE_SIZE,
      heightTiles * TILE_SIZE,
      isoLayout,
    );
    return renderImage(
      image,
      alignToPixel(rect.left),
      alignToPixel(rect.top),
      Math.max(1, rect.width),
      Math.max(1, rect.height),
      key,
      rotation,
    );
  };

  // Characters, buildings, and scenery stay upright instead of being
  // stretched into the diamond's bounding rectangle.
  const drawImage = (
    image: ReturnType<typeof useImage>,
    x: number,
    y: number,
    widthTiles: number,
    heightTiles: number,
    key: string,
    rotation = 0,
  ) => {
    const rect = isoSpriteRect(
      x,
      y,
      widthTiles * TILE_SIZE,
      heightTiles * TILE_SIZE,
      isoLayout,
    );
    return renderImage(
      image,
      alignToPixel(rect.left),
      alignToPixel(rect.top),
      Math.max(1, rect.width),
      Math.max(1, rect.height),
      key,
      rotation,
    );
  };

  const buildingArt = (kind: BuildingId): ReturnType<typeof useImage> => {
    if (kind === 'armyCamps' || kind === 'barracks' || kind === 'laboratory') return barracksImage;
    if (kind === 'wall') return fence;
    if (kind === 'decoration' || kind === 'heroBanner') return daisy;
    if (kind === 'storage') return seedStall;
    if (kind === 'collector') return marketStall;
    if (
      kind === 'archerTower' ||
      kind === 'cannon' ||
      kind === 'xBow' ||
      kind === 'infernoTower' ||
      kind === 'eagleArtillery' ||
      kind === 'hiddenTesla'
    ) {
      return archerTowerImage;
    }
    if (kind === 'bomb' || kind === 'giantBomb' || kind === 'airBomb' || kind === 'seekingAirMine' || kind === 'tornadoTrap' || kind === 'springTrap' || kind === 'skeletonTrap') {
      return crewGuardImage;
    }
    return house;
  };

  const dogCharacterRect = isoSpriteRect(
    GUARD_DOG_POSITION.x,
    GUARD_DOG_POSITION.y,
    GUARD_DOG_POSITION.width,
    GUARD_DOG_POSITION.height,
    isoLayout,
  );
  const playerCharacterRect = isoSpriteRect(
    player.col * TILE_SIZE,
    player.row * TILE_SIZE,
    TILE_SIZE * CHARACTER_SIZE_TILES,
    TILE_SIZE * CHARACTER_SIZE_TILES,
    isoLayout,
  );

  return (
    <Canvas style={StyleSheet.absoluteFill}>
      {/* Diamond wild tiles around the 44x44 buildable village. */}
      <IsoTileLayer cells={borderCells} layout={isoLayout} variant="border" winter={winterTheme} />
      <IsoTileLayer
        cells={grassCells}
        layout={isoLayout}
        variant="grass"
        winter={winterTheme}
        pathCells={pathCells}
        flowerCells={flowerCells}
      />
      <IsoTileLayer cells={pondCells} layout={isoLayout} variant="water" winter={winterTheme} />
      {/* Unbought expansion land stays dark wilds until its parcel is bought. */}
      <IsoTileLayer cells={lockedCells} layout={isoLayout} variant="locked" winter={winterTheme} opacity={0.55} />
      {borderFenceCells.map(({ col, row, vertical }) =>
        drawImage(fence, col * TILE_SIZE, row * TILE_SIZE, 1, 1, `border-fence-${col}-${row}`, vertical ? Math.PI / 2 : 0),
      )}
      {drawTileImage(pondTopLeft, TILE_SIZE, 3 * TILE_SIZE, 1, 1, 'pond-top-left')}
      {drawTileImage(pondTop, 2 * TILE_SIZE, 3 * TILE_SIZE, 1, 1, 'pond-top')}
      {drawTileImage(pondTopRight, 3 * TILE_SIZE, 3 * TILE_SIZE, 1, 1, 'pond-top-right')}
      {drawTileImage(pondLeft, TILE_SIZE, 4 * TILE_SIZE, 1, 1, 'pond-left')}
      {drawTileImage(waterFrame === 0 ? water1 : water2, 2 * TILE_SIZE, 4 * TILE_SIZE, 1, 1, 'pond-water')}
      {drawTileImage(pondRight, 3 * TILE_SIZE, 4 * TILE_SIZE, 1, 1, 'pond-right')}
      {drawTileImage(pondBottomLeft, TILE_SIZE, 5 * TILE_SIZE, 1, 1, 'pond-bottom-left')}
      {drawTileImage(pondBottom, 2 * TILE_SIZE, 5 * TILE_SIZE, 1, 1, 'pond-bottom')}
      {drawTileImage(pondBottomRight, 3 * TILE_SIZE, 5 * TILE_SIZE, 1, 1, 'pond-bottom-right')}
      {/* Second pond in the south-east wilds (cols 36-38, rows 36-38). */}
      {drawTileImage(pondTopLeft, 36 * TILE_SIZE, 36 * TILE_SIZE, 1, 1, 'pond2-top-left')}
      {drawTileImage(pondTop, 37 * TILE_SIZE, 36 * TILE_SIZE, 1, 1, 'pond2-top')}
      {drawTileImage(pondTopRight, 38 * TILE_SIZE, 36 * TILE_SIZE, 1, 1, 'pond2-top-right')}
      {drawTileImage(pondLeft, 36 * TILE_SIZE, 37 * TILE_SIZE, 1, 1, 'pond2-left')}
      {drawTileImage(waterFrame === 0 ? water1 : water2, 37 * TILE_SIZE, 37 * TILE_SIZE, 1, 1, 'pond2-water')}
      {drawTileImage(pondRight, 38 * TILE_SIZE, 37 * TILE_SIZE, 1, 1, 'pond2-right')}
      {drawTileImage(pondBottomLeft, 36 * TILE_SIZE, 38 * TILE_SIZE, 1, 1, 'pond2-bottom-left')}
      {drawTileImage(pondBottom, 37 * TILE_SIZE, 38 * TILE_SIZE, 1, 1, 'pond2-bottom')}
      {drawTileImage(pondBottomRight, 38 * TILE_SIZE, 38 * TILE_SIZE, 1, 1, 'pond2-bottom-right')}
      <IsoTileLayer
        cells={plotCells}
        layout={isoLayout}
        variant="soil"
        winter={winterTheme}
        wetCells={wetCells}
      />
      {plotCells.map(({ col, row }) => {
        const plot = plots[`${col},${row}`];
        if (!plot?.crop || !plot.fertilizer) return null;
        const overlay =
          plot.fertilizer === 'super' ? fertilizedSuperOverlay : fertilizedBasicOverlay;
        return drawTileImage(
          overlay,
          col * TILE_SIZE,
          row * TILE_SIZE,
          1,
          1,
          `fertilizer-overlay-${col}-${row}`,
        );
      })}

      {!removedObstacles.includes('left-tree') && drawImage(appleTree, 0, 12, 2.75, 2.75, 'tree-left')}
      {!removedObstacles.includes('right-tree') && drawImage(appleTree, 328, 42, 2.25, 2.25, 'tree-right')}
      {!removedObstacles.includes('well') && drawImage(well, 132, 10, 2, 2, 'well')}
      {!removedObstacles.includes('north-fence') && drawImage(fence, 192, 48, 1, 1, 'fence-1')}
      {!removedObstacles.includes('north-fence') && drawImage(fence, 216, 48, 1, 1, 'fence-2')}
      {!removedObstacles.includes('north-fence') && drawImage(fence, 240, 48, 1, 1, 'fence-3')}
      {drawImage(fence, 96, 96, 1, 1, 'garden-fence-left-1', Math.PI / 2)}
      {drawImage(fence, 96, 120, 1, 1, 'garden-fence-left-2', Math.PI / 2)}
      {drawImage(fence, 216, 96, 1, 1, 'garden-fence-right-1', Math.PI / 2)}
      {drawImage(fence, 216, 120, 1, 1, 'garden-fence-right-2', Math.PI / 2)}
      {placedGardenFences.map(({ col, row, orientation }, index) =>
        drawImage(
          fence,
          col * TILE_SIZE,
          row * TILE_SIZE,
          1,
          1,
          `placed-garden-fence-${index}`,
          orientation === 'vertical' ? Math.PI / 2 : 0,
        ),
      )}
      {placedDefenses.map((defense, index) => {
        const footprintSize = getDefenseFootprintSize(defense);
        return (
          <Group key={`placed-defense-${index}`}>
            <IsoTileLayer
              cells={getBuildingCells(defense, footprintSize)}
              layout={isoLayout}
              variant="building"
              color={defense.kind === 'archerTower' ? '#d99b52' : '#8ab6d6'}
              opacity={0.35}
            />
            {drawImage(
              defense.kind === 'archerTower' ? archerTowerImage : crewGuardImage,
              defense.col * TILE_SIZE,
              defense.row * TILE_SIZE,
              footprintSize,
              footprintSize,
              `placed-defense-${index}`,
            )}
          </Group>
        );
      })}
      {[...placedBuildings]
        .sort((left, right) => left.col + left.row - (right.col + right.row))
        .map((building) => {
          const definition = getBuildingDefinition(building.kind);
          if (!definition) return null;
          const color = definition.size === 4 ? '#d98c5f' : definition.size === 3 ? '#d9b45f' : definition.size === 2 ? '#8db7d4' : '#a4c98a';
          return (
            <Group key={`placed-building-${building.id}`}>
              <IsoTileLayer
                cells={getBuildingCells(building, definition)}
                layout={isoLayout}
                variant="building"
                color={color}
                opacity={0.38}
              />
              {drawImage(
                buildingArt(building.kind),
                building.col * TILE_SIZE,
                building.row * TILE_SIZE,
                definition.cols,
                definition.rows,
                `placed-building-${building.id}`,
              )}
            </Group>
          );
        })}
      {!removedObstacles.includes('sunflower-left') && drawImage(sunflower, 96, 72, 1, 1, 'garden-sunflower-left')}
      {!removedObstacles.includes('sunflower-right') && drawImage(sunflower, 216, 168, 1, 1, 'garden-sunflower-right')}
      {!removedObstacles.includes('daisy-left') && drawImage(daisy, 96, 144, 1, 1, 'garden-flower-left')}
      {!removedObstacles.includes('daisy-right') && drawImage(daisy, 216, 192, 1, 1, 'garden-flower-right')}
      {!removedObstacles.includes('east-tree') && drawImage(appleTree, 20 * TILE_SIZE - 6, 9 * TILE_SIZE, 2.5, 2.5, 'tree-east')}
      {!removedObstacles.includes('south-tree') && drawImage(appleTree, 5 * TILE_SIZE - 6, 27 * TILE_SIZE, 2.5, 2.5, 'tree-south')}
      {!removedObstacles.includes('southeast-tree') && drawImage(appleTree, 30 * TILE_SIZE - 6, 30 * TILE_SIZE, 2.5, 2.5, 'tree-southeast')}
      {!removedObstacles.includes('east-fence') && drawImage(fence, 28 * TILE_SIZE, 18 * TILE_SIZE, 1, 1, 'east-fence-1')}
      {!removedObstacles.includes('east-fence') && drawImage(fence, 29 * TILE_SIZE, 18 * TILE_SIZE, 1, 1, 'east-fence-2')}
      {!removedObstacles.includes('east-fence') && drawImage(fence, 30 * TILE_SIZE, 18 * TILE_SIZE, 1, 1, 'east-fence-3')}
      {drawImage(duck, 45, 95, 1.25, 1.25, 'pond-duck')}
      {drawImage(duck, 37 * TILE_SIZE - 3, 37 * TILE_SIZE - 1, 1.25, 1.25, 'pond2-duck')}
      {drawImage(bunny, rabbitCell.col * TILE_SIZE, rabbitCell.row * TILE_SIZE, 1.5, 1.5, 'request-bunny')}
      {drawImage(dogHouse, 10, 148, 2, 2, 'guard-dog-house')}
      {drawImage(
        pendingFriendGiftCount > 0 ? mailboxNew : winterTheme ? mailbox : mailboxEmpty,
        330,
        32,
        1.5,
        1.5,
        'mailbox',
      )}
      {drawImage(house, 279, 5, 2.25, 2.25, 'house')}
      {movingStall !== 'seed' &&
        drawImage(
          seedStall,
          seedRect.x,
          seedRect.y,
          seedRect.width / TILE_SIZE,
          seedRect.height / TILE_SIZE,
          'seed-stall',
        )}
      {movingStall !== 'market' &&
        drawImage(
          marketStall,
          marketRect.x,
          marketRect.y,
          marketRect.width / TILE_SIZE,
          marketRect.height / TILE_SIZE,
          'market-stall',
        )}
      {farmAccessVisible &&
        !farmOwned &&
        drawImage(farmVendorStall, 336, 72, 2, 2, 'farm-vendor-stall')}
      {farmAccessVisible &&
        (!farmOwned || farmPurchaseHappy) &&
        drawImage(farmVendorMouse, 348, 72, 1, 1, 'farm-vendor-mouse')}
      {farmAccessVisible &&
        !farmOwned &&
        drawImage(farmSaleSign, 360, 96, 1, 1, 'farm-for-sale-sign')}
      {farmAccessVisible &&
        farmOwned &&
        drawImage(farmArrowRight, 336, 96, 2, 2, 'farm-arrow-right')}
      {winterTheme &&
        WINTER_SCENERY_PLACEMENTS.map((placement, index) => {
          if (placement.id === 'gift_pickup' && !giftAvailable) return null;
          const image = {
            christmas_tree: christmasTree,
            snowy_pine: snowyPine,
            snowman,
            lamp_post: lampPost,
            gift_pickup: giftPickup,
          }[placement.id];
          return drawImage(
            image,
            placement.x,
            placement.y,
            placement.width / TILE_SIZE,
            placement.height / TILE_SIZE,
            `winter-${placement.id}-${index}`,
          );
        })}

      {plotCells.map(({ col, row }) => {
        const plot = plots[`${col},${row}`];
        const crop = plot?.crop;
        const stage = plot?.stage;
        if (!crop || stage === undefined || stage < 0 || stage > 2) return null;
        const isRipeGoldenCarrot =
          crop === 'carrot' && stage === 2 && plot.isGolden === true;
        const growth = isRipeGoldenCarrot
          ? goldenCarrotGrowth
          : growthImages[crop][stage];
        if (!growth) return null;
        const size = isRipeGoldenCarrot ? 1.2 : 1;
        const inset = (size - 1) / 2;
        return drawImage(
          growth,
          (col - inset) * TILE_SIZE,
          (row - inset) * TILE_SIZE,
          size,
          size,
          `growth-${col}-${row}`,
        );
      })}
      {plotCells.map(({ col, row }) => {
        const plot = plots[`${col},${row}`];
        if (plot?.crop !== 'carrot' || plot.stage !== 2 || plot.isGolden !== true) return null;
        return drawImage(
          dogAnimationFrame === 0 ? goldSparkle1 : goldSparkle2,
          (col - 0.25) * TILE_SIZE,
          (row - 0.25) * TILE_SIZE,
          1.5,
          1.5,
          `golden-sparkles-${col}-${row}`,
        );
      })}
      {sparklePosition &&
        sparklePlot?.crop &&
        drawImage(
          fertilizerSparkleFrame === 0 ? growSparkle1 : growSparkle2,
          sparklePosition.col * TILE_SIZE,
          sparklePosition.row * TILE_SIZE,
          1,
          1,
          `fertilizer-sparkles-${fertilizerSparklePlotKey}`,
        )}
      {cropGrowthIndicators.map(({ key, col, row, progress, needsWater }) => {
        const radius = TILE_SIZE * scale * 0.42;
        const strokeWidth = Math.max(1.5, 2 * scale);
        const center = isoCellCenter({ col, row }, isoLayout);
        const centerX = center.x;
        const centerY = center.y;
        const sweepAngle = progress * 360;
        const endAngle = ((sweepAngle - 90) * Math.PI) / 180;
        const arc = progress > 0 && progress < 1
          ? Skia.Path.MakeFromSVGString(
              `M ${centerX} ${centerY - radius} A ${radius} ${radius} 0 ${sweepAngle > 180 ? 1 : 0} 1 ${centerX + radius * Math.cos(endAngle)} ${centerY + radius * Math.sin(endAngle)}`,
            )
          : null;
        const progressColor = needsWater ? '#e8a84f' : '#a5e86f';
        return (
          <Group key={`crop-progress-${key}`}>
            <Circle
              cx={centerX}
              cy={centerY}
              r={radius}
              color="rgba(255, 240, 214, 0.9)"
              style="stroke"
              strokeWidth={strokeWidth}
            />
            {progress === 1 && (
              <Circle
                cx={centerX}
                cy={centerY}
                r={radius}
                color={progressColor}
                style="stroke"
                strokeWidth={strokeWidth}
              />
            )}
            {arc && (
              <Path
                path={arc}
                color={progressColor}
                style="stroke"
                strokeWidth={strokeWidth}
                strokeCap="round"
              />
            )}
          </Group>
        );
      })}
      <CharacterLayer
        source={
          dogBarking
            ? dogAnimationFrame === 0 ? DOG_ART.bark1 : DOG_ART.bark2
            : dogHappy
              ? DOG_ART.happy
              : dogAwake
                ? dogAnimationFrame === 0 ? DOG_ART.awake1 : DOG_ART.awake2
                : dogAnimationFrame === 0 ? DOG_ART.sleep1 : DOG_ART.sleep2
        }
        x={dogCharacterRect.left}
        y={dogCharacterRect.top}
        width={dogCharacterRect.width}
        height={dogCharacterRect.height}
        flipX={false}
      />
      {drawImage(
        dogAwake ? dogAwakeStatus : dogAsleepStatus,
        GUARD_DOG_POSITION.x + 28,
        135,
        17 / TILE_SIZE,
        17 / TILE_SIZE,
        'guard-dog-status',
      )}
      {!dogAwake &&
        drawImage(
          dogZzz,
          GUARD_DOG_POSITION.x + 4,
          133,
          20 / TILE_SIZE,
          20 / TILE_SIZE,
          'guard-dog-zzz',
        )}
      {facingPlot &&
        drawTileImage(
          plotHighlight,
          facingCell.col * TILE_SIZE,
          facingCell.row * TILE_SIZE,
          1,
          1,
          'facing-plot',
        )}
      <CharacterLayer
        source={
          capybaraType === 'girl'
            ? GIRL_WARDROBE_BODY_ASSETS[pose]
            : WARDROBE_BODY_ASSETS[pose]
        }
        x={playerCharacterRect.left}
        y={playerCharacterRect.top}
        width={playerCharacterRect.width}
        height={playerCharacterRect.height}
        flipX={facing === 'right'}
      />
      {capybaraType === 'girl'
        ? GIRL_WARDROBE_SLOTS.map((slot) => {
            const id = girlEquippedOutfits[slot];
            const source = id ? GIRL_WARDROBE_ITEM_ASSETS[id]?.[pose] : undefined;
            if (source === undefined) return null;
            return (
              <CharacterLayer
                key={`girl-outfit-${slot}-${id}`}
                source={source}
                x={playerCharacterRect.left}
                y={playerCharacterRect.top}
                width={playerCharacterRect.width}
                height={playerCharacterRect.height}
                flipX={facing === 'right'}
              />
            );
          })
        : WARDROBE_SLOTS.map((slot) => {
            const id = equippedOutfits[slot];
            const source = id ? WARDROBE_ITEM_ASSETS[id]?.[pose] : undefined;
            if (source === undefined) return null;
            return (
              <CharacterLayer
                key={`outfit-${slot}-${id}`}
                source={source}
                x={playerCharacterRect.left}
                y={playerCharacterRect.top}
                width={playerCharacterRect.width}
                height={playerCharacterRect.height}
                flipX={facing === 'right'}
              />
            );
          })}
    </Canvas>
  );
}

function CharacterLayer({
  source,
  x,
  y,
  width,
  height,
  flipX,
}: {
  source: number;
  x: number;
  y: number;
  width: number;
  height: number;
  flipX: boolean;
}) {
  const image = useImage(source);
  if (!image) return null;
  const layerScale = Math.min(width / image.width(), height / image.height());
  const renderedWidth = image.width() * layerScale;
  return (
    <Atlas
      image={image}
      sprites={[Skia.XYWHRect(0, 0, image.width(), image.height())]}
      transforms={[
        Skia.RSXform(
          flipX ? -layerScale : layerScale,
          0,
          alignToPixel(x + (flipX ? renderedWidth : 0)),
          alignToPixel(y),
        ),
      ]}
      sampling={SAMPLING}
    />
  );
}

export default function GardenScreen({
  snowEnabled,
  onToggleSnow,
  onPreviewMusicVolume,
  onOpenTutorial,
  onOpenEvents,
}: {
  snowEnabled: boolean;
  onToggleSnow: (enabled: boolean) => void;
  onOpenTutorial: () => void;
  onPreviewMusicVolume: (volume: number) => void;
  onOpenEvents: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const settings = useGameStore((state) => state.settings);
  const farmLot = useGameStore((state) => state.farmLot);
  const placedDefenses = useRaidStore((state) => state.placedDefenses);
  const placedBuildings = useGameStore((state) => state.placedBuildings);
  const placeBuilding = useGameStore((state) => state.placeBuilding);
  const removeBuildingAt = useGameStore((state) => state.removeBuildingAt);
  const farmOwned = farmLot.owned;
  const buyFarmLot = useGameStore((state) => state.buyFarmLot);
  const toggleChristmasTheme = useGameStore((state) => state.toggleChristmasTheme);
  const winterTheme = isChristmasSeason(new Date()) && settings.christmasThemeEnabled;
  const savedPlayer = useGameStore((state) => state.player);
  const savedFacing = useGameStore((state) => state.facing);
  const commitPlayerPosition = useGameStore((state) => state.commitPlayerPosition);
  const [panel, setPanel] = useState<Panel>(null);
  const [pendingFriendGiftCount, setPendingFriendGiftCount] = useState(0);
  const [selectedAnimal, setSelectedAnimal] = useState<AnimalId>('bunny');
  const [shopTab, setShopTab] = useState<ShopTab>('seeds');
  const [gardenPlacementMode, setGardenPlacementMode] = useState<GardenPlacementMode>(null);
  const [placementCell, setPlacementCell] = useState<GardenCell | null>(null);
  const [shovelTarget, setShovelTarget] = useState<string | null>(null);
  const [rabbitCell] = useState<GardenCell>(() => pickRabbitCell(winterTheme));
  const [movingStall, setMovingStall] = useState<StallId | null>(null);
  const [fenceOrientation, setFenceOrientation] =
    useState<GardenFencePlacement['orientation']>('horizontal');
  const [selectedWardrobeItem, setSelectedWardrobeItem] = useState(WARDROBE_OUTFITS[0]?.id ?? '');
  const [selectedFertilizer, setSelectedFertilizer] = useState<FertilizerType>('basic');
  const [fertilizerSparklePlotKey, setFertilizerSparklePlotKey] = useState<string | null>(null);
  const [waterFrame, setWaterFrame] = useState<0 | 1>(0);
  const [cropTimerNow, setCropTimerNow] = useState<number | null>(null);
  const [marketQuantities, setMarketQuantities] = useState<Record<CropType, number>>({
    carrot: 0,
    daisy: 0,
    strawberry: 0,
    sunflower: 0,
  });
  const [marketGoldenCarrotQuantity, setMarketGoldenCarrotQuantity] = useState(0);
  const [seedPurchaseQuantities, setSeedPurchaseQuantities] = useState<Record<CropType, number>>({
    carrot: 1,
    daisy: 1,
    strawberry: 1,
    sunflower: 1,
  });
  const [marketSaleAnimation, setMarketSaleAnimation] = useState(0);
  const [marketCatHappy, setMarketCatHappy] = useState(false);
  const [seedSellerHappy, setSeedSellerHappy] = useState(false);
  const [playerPositionOverride, setPlayerPositionOverride] = useState<PlayerPosition | null>(null);
  const [facingOverride, setFacingOverride] = useState<Direction | null>(null);
  const [walkFrame, setWalkFrame] = useState(0);
  const [isPathActive, setIsPathActive] = useState(false);
  const [isMoving, setIsMoving] = useState(false);
  const [isWatering, setIsWatering] = useState(false);
  const [insideHouse, setInsideHouse] = useState(false);
  const [farmActive, setFarmActive] = useState(false);
  const [farmDeedVisible, setFarmDeedVisible] = useState(false);
  const [farmPurchaseHappy, setFarmPurchaseHappy] = useState(false);
  const [farmEntryRequested, setFarmEntryRequested] = useState(false);
  const [farmTransitioning, setFarmTransitioning] = useState(false);
  const [hint, setHint] = useState('');
  const [goldenCarrotPopupVisible, setGoldenCarrotPopupVisible] = useState(false);
  const [signedInUserId, setSignedInUserId] = useState<string | null>(null);
  const [seatPickerOpen, setSeatPickerOpen] = useState(false);
  const [mySeatCount, setMySeatCount] = useState<number | null>(null);
  const [seatCountRefresh, setSeatCountRefresh] = useState(0);
  const [dogStatus, setDogStatus] = useState<GuardDogStatus>({
    isAwake: false,
    awakeUntil: null,
    freeFeedAvailable: true,
  });
  const [dogFeedBusy, setDogFeedBusy] = useState(false);
  const [dogHappy, setDogHappy] = useState(false);
  const [dogNotices, setDogNotices] = useState<GuardDogCollectionNotice[]>([]);
  const [dogNoticesBusy, setDogNoticesBusy] = useState(false);
  const [crewPanelOpen, setCrewPanelOpen] = useState(false);
  // Which screen CrewPanel shows first: the hall button opens the crew member
  // list (centered), the chat drawer toggle opens global/crew chat.
  const [crewPanelInitialView, setCrewPanelInitialView] = useState<'chat' | 'hall'>('chat');
  const [raidPanelOpen, setRaidPanelOpen] = useState(false);
  const [pendingDefenseKind, setPendingDefenseKind] = useState<PlaceableDefenseKind | null>(null);
  const [pendingBuildingKind, setPendingBuildingKind] = useState<BuildingId | null>(null);
  const [visitedFriend, setVisitedFriend] = useState<{ user_id: string; nickname: string } | null>(
    null,
  );
  const playerPositionRef = useRef(savedPlayer);
  const facingRef = useRef(savedFacing);
  // Village camera: follow mode keeps the capybara in view at the familiar
  // tile size; overview mode fits the whole 50x50 world on screen. Camera
  // state is the centre point in tile coordinates (tile col c spans c..c+1).
  const [overview, setOverview] = useState(false);
  const [camera, setCamera] = useState(() => ({
    col: savedPlayer.col + PLAYER_CENTER_OFFSET_TILES,
    row: savedPlayer.row + PLAYER_CENTER_OFFSET_TILES,
  }));
  const cameraRef = useRef(camera);
  const overviewRef = useRef(overview);
  const farmBusyRef = useRef(false);
  const placementModeRef = useRef<GardenPlacementMode>(null);
  const layoutRef = useRef({ scale: 1, offsetX: 0, offsetY: 0, width: 0, height: 0 });
  const moveToRef = useRef<(screenX: number, screenY: number) => void>(() => {});
  const updateCameraRef = useRef<(next: { col: number; row: number }) => void>(() => {});
  const lastPlacementTouchRef = useRef<{ pageX: number; pageY: number } | null>(null);
  const cameraPanStartRef = useRef<{
    pageX: number;
    pageY: number;
    camera: { col: number; row: number };
    moved: boolean;
    startedAt: number;
  } | null>(null);
  const pathRef = useRef<PlayerPosition[]>([]);
  const destinationRef = useRef(savedPlayer);
  const targetFacingRef = useRef<{ facing: Direction; destination: PlayerPosition } | null>(null);
  const isMovingRef = useRef(false);
  const lastFrameTime = useRef<number | null>(null);
  const walkAnimationElapsed = useRef(0);
  const walkStepFrame = useRef(0);
  const stalledSeconds = useRef(0);
  const finishPathRef = useRef<() => void>(() => {});
  const hintTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wateringTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dogHappyTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const marketHappyTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seedSellerHappyTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fertilizerSparkleTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const farmHappyTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [farmTransitionFade] = useState(() => new Animated.Value(0));
  const farmEntryRequestedRef = useRef(false);
  const marketPanelRef = useRef<Panel>(null);
  const [marketCoinProgress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (marketSaleAnimation === 0) return;
    marketCoinProgress.setValue(0);
    const animation = Animated.timing(marketCoinProgress, {
      toValue: 1,
      duration: 760,
      useNativeDriver: Platform.OS !== 'web',
    });
    animation.start();
    return () => animation.stop();
  }, [marketCoinProgress, marketSaleAnimation]);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const client = getSupabaseClient();
    let mounted = true;
    let authEventVersion = 0;
    let currentUserId: string | null = null;
    const refreshDogStatus = async (reportError: boolean) => {
      const targetUserId = currentUserId;
      if (!targetUserId) {
        if (mounted) {
          setDogStatus({ isAwake: false, awakeUntil: null, freeFeedAvailable: true });
          setDogNotices([]);
        }
        return;
      }
      try {
        const { data, error } = await client.rpc('get_guard_dog_status', {
          p_owner_id: targetUserId,
        });
        if (error) throw new Error(error.message);
        const status = parseGuardDogStatus(data);
        if (!status) throw new Error('The guard dog status response was invalid.');
        if (mounted && targetUserId === currentUserId) setDogStatus(status);
      } catch (error) {
        if (reportError) console.error('Unable to refresh the guard dog status.', error);
      }
    };
    const refreshDogNotices = async (reportError: boolean) => {
      const targetUserId = currentUserId;
      if (!targetUserId) return;
      try {
        const { data, error } = await client.rpc('list_my_guard_dog_notices');
        if (error) throw new Error(error.message);
        if (!data) throw new Error('The guard dog notices could not be loaded.');
        if (!mounted || targetUserId !== currentUserId) return;
        const notices = parseGuardDogCollectionNotices(data);
        if (!notices) throw new Error('The guard dog notices response was invalid.');
        for (const notice of notices) {
          useGameStore.getState().reconcileFriendCropCollection(
            notice.plotKey,
            notice.crop,
            notice.collectedAt,
          );
          void applyGuardDogCollectionToSyncedSave(
            targetUserId,
            notice.plotKey,
            notice.crop,
            notice.collectedAt,
          );
        }
        setDogNotices(notices);
      } catch (error) {
        if (reportError) console.error('Unable to refresh guard dog collection notices.', error);
      }
    };
    const refreshCount = async (reportError: boolean) => {
      const targetUserId = currentUserId;
      if (!targetUserId) {
        if (mounted) setPendingFriendGiftCount(0);
        return;
      }
      try {
        const { data, error } = await client.rpc('list_my_friend_gifts');
        if (error) throw new Error(error.message);
        if (!data) throw new Error('The mailbox count could not be loaded.');
        if (mounted && targetUserId === currentUserId) setPendingFriendGiftCount(data.length);
      } catch (error) {
        if (reportError) console.error('Unable to refresh the gift mailbox indicator.', error);
      }
    };
    const { data: authListener } = client.auth.onAuthStateChange((_event, session) => {
      authEventVersion += 1;
      const nextUserId = session?.user.id ?? null;
      if (nextUserId !== currentUserId) setDogNotices([]);
      currentUserId = nextUserId;
      setSignedInUserId(currentUserId);
      void refreshCount(true);
      void refreshDogStatus(true);
      void refreshDogNotices(true);
    });
    void client.auth.getSession().then(({ data, error }) => {
      if (!mounted || authEventVersion !== 0) return;
      if (error) {
        console.error('Unable to restore the account for the mailbox indicator.', error);
        return;
      }
      playSoundEffect('request_complete');
      currentUserId = data.session?.user.id ?? null;
      setSignedInUserId(currentUserId);
      void refreshCount(true);
      void refreshDogStatus(true);
      void refreshDogNotices(true);
    }).catch((error: unknown) => {
      if (mounted) console.error('Unable to restore the account for the mailbox indicator.', error);
    });
    const refreshTimer = setInterval(() => {
      if (AppState.currentState === 'active') void refreshCount(false);
    }, 60_000);
    const dogRefreshTimer = setInterval(() => {
      if (AppState.currentState === 'active') {
        void refreshDogStatus(false);
        void refreshDogNotices(false);
      }
    }, 15_000);
    const appStateListener = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void refreshCount(false);
        void refreshDogStatus(false);
        void refreshDogNotices(false);
      }
    });
    return () => {
      mounted = false;
      clearInterval(refreshTimer);
      clearInterval(dogRefreshTimer);
      appStateListener.remove();
      authListener.subscription.unsubscribe();
    };
  }, []);
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (!signedInUserId) return null;
      try {
        return (await fetchMySeats()).length;
      } catch {
        return null;
      }
    };
    void load().then((count) => {
      if (!cancelled) setMySeatCount(count);
    });
    return () => {
      cancelled = true;
    };
  }, [signedInUserId, seatCountRefresh]);
  const roundToTilePixels = (rawScale: number) => {
    const tilePixels = Math.max(1, Math.floor(TILE_SIZE * rawScale * PixelRatio.get()));
    return tilePixels / (TILE_SIZE * PixelRatio.get());
  };
  const followScale = roundToTilePixels(
    Math.min(width / VIEWPORT_WORLD_WIDTH, height / VIEWPORT_WORLD_HEIGHT, MAX_GARDEN_SCALE),
  );
  const isoWorldDimensions = isoGridDimensions(GARDEN_TOTAL_COLS, GARDEN_TOTAL_ROWS);
  const overviewScale = roundToTilePixels(
    Math.min(width / isoWorldDimensions.width, height / isoWorldDimensions.height),
  );
  const scale = overview ? overviewScale : followScale;
  const uiScale = Math.min(followScale, MAX_UI_SCALE, Math.max(1, height / UI_REFERENCE_HEIGHT));
  const effectiveCamera = overview
    ? { col: GARDEN_COLS / 2, row: GARDEN_ROWS / 2 }
    : clampCameraCenter(camera, width, height, scale);
  const cameraOffset = isoCameraOffset(effectiveCamera, width, height, scale);
  const offsetX = alignToPixel(cameraOffset.offsetX);
  const offsetY = alignToPixel(cameraOffset.offsetY);
  const updateCamera = useCallback(
    (next: { col: number; row: number }) => {
      setCamera(clampCameraCenter(next, width, height, scale));
    },
    [scale, width, height],
  );
  // Ref mirrors for the gesture handlers below (same pattern as FarmLotScene).
  useEffect(() => {
    cameraRef.current = effectiveCamera;
    overviewRef.current = overview;
    farmBusyRef.current = farmEntryRequested || farmTransitioning;
    placementModeRef.current = gardenPlacementMode;
    layoutRef.current = { scale, offsetX, offsetY, width, height };
    updateCameraRef.current = updateCamera;
  });
  const coins = useGameStore((state) => state.coins);
  const gems = useGameStore((state) => state.gems);
  const level = useGameStore((state) => state.level);
  const xp = useGameStore((state) => state.xp);
  const seeds = useGameStore((state) => state.seeds);
  const harvests = useGameStore((state) => state.harvests);
  const farmFruitInventory = useGameStore((state) => state.farmLot.fruitInventory);
  const goldenCarrots = useGameStore((state) => state.goldenCarrots);
  const fertilizerInventory = useGameStore((state) => state.fertilizerInventory);
  const eventTickets = useGameStore((state) => state.eventTickets);
  const plots = useGameStore((state) => state.plots);
  const soilInventory = useGameStore((state) => state.soilInventory);
  const fenceInventory = useGameStore((state) => state.fenceInventory);
  const gardenSoilTiles = useGameStore((state) => state.gardenSoilTiles);
  const placedGardenFences = useGameStore((state) => state.placedGardenFences);
  const unlockedCells = useGameStore((state) => state.unlockedCells);
  const removedObstacles = useGameStore((state) => state.removedObstacles);
  const expandedParcels = useGameStore((state) => state.expandedParcels);
  const buyLandParcel = useGameStore((state) => state.buyLandParcel);
  const stallPositions = useGameStore((state) => state.stallPositions);
  const moveStall = useGameStore((state) => state.moveStall);
  const ownedOutfits = useGameStore((state) => state.ownedOutfits);
  const equippedOutfits = useGameStore((state) => state.equippedOutfits);
  const selectedCapybara = useGameStore((state) => state.selectedCapybara);
  const girlOwnedOutfits = useGameStore((state) => state.girlOwnedOutfits);
  const girlEquippedOutfits = useGameStore((state) => state.girlEquippedOutfits);
  const selectCapybara = useGameStore((state) => state.selectCapybara);
  const animalRequests = useGameStore((state) => state.animalRequests);
  const daily = useGameStore((state) => state.daily);
  const selectedSeed = useGameStore((state) => state.selectedSeed);
  const waterFacingPlot = useGameStore((state) => state.waterFacingPlot);
  const plantOrHarvest = useGameStore((state) => state.plantOrHarvest);
  const collectFriendCrop = useGameStore((state) => state.collectFriendCrop);
  const chargeGuardDogFeed = useGameStore((state) => state.chargeGuardDogFeed);
  const tickGrowth = useGameStore((state) => state.tickGrowth);
  const selectSeed = useGameStore((state) => state.selectSeed);
  const buySeed = useGameStore((state) => state.buySeed);
  const buyFertilizerFromStore = useGameStore((state) => state.buyFertilizer);
  const buyEventTicket = useGameStore((state) => state.buyEventTicket);
  const fertilizeFacingPlot = useGameStore((state) => state.fertilizeFacingPlot);
  const buySoilTile = useGameStore((state) => state.buySoilTile);
  const buyFenceSegment = useGameStore((state) => state.buyFenceSegment);
  const placeSoilTile = useGameStore((state) => state.placeSoilTile);
  const placeFenceSegment = useGameStore((state) => state.placeFenceSegment);
  const sellHarvest = useGameStore((state) => state.sellHarvest);
  const buyOutfit = useGameStore((state) => state.buyOutfit);
  const equipOutfit = useGameStore((state) => state.equipOutfit);
  const removeOutfit = useGameStore((state) => state.removeOutfit);
  const buyGirlOutfit = useGameStore((state) => state.buyGirlOutfit);
  const equipGirlOutfit = useGameStore((state) => state.equipGirlOutfit);
  const removeGirlOutfit = useGameStore((state) => state.removeGirlOutfit);
  const refreshAnimalRequests = useGameStore((state) => state.refreshAnimalRequests);
  const submitAnimalRequest = useGameStore((state) => state.submitAnimalRequest);
  const sellHarvestBatch = useGameStore((state) => state.sellHarvestBatch);
  const tickPetCare = useGameStore((state) => state.tickPetCare);
  const refreshDailyProgress = useGameStore((state) => state.refreshDailyProgress);
  const claimDailyGift = useGameStore((state) => state.claimDailyGift);
  const toggleMusic = useGameStore((state) => state.toggleMusic);
  const setMusicVolume = useGameStore((state) => state.setMusicVolume);
  const toggleSound = useGameStore((state) => state.toggleSound);
  const resetSave = useGameStore((state) => state.resetSave);
  const resolvedSavedPlayer = useMemo(
    () => resolvePlayerPosition(savedPlayer, placedGardenFences, unlockedCells),
    [placedGardenFences, savedPlayer, unlockedCells],
  );
  const playerPosition = playerPositionOverride ?? resolvedSavedPlayer;
  const facing = facingOverride ?? savedFacing;
  const xpLimit = level * 50;
  const panelWidth = Math.min(width * 0.9, 520);
  const dailyGiftReady = !daily.giftClaimed;
  const animalRequestReady = ANIMAL_IDS.some(
    (animal) => animalRequests[animal].quantity !== null,
  );
  const isGirlCapybara = selectedCapybara === 'girl';
  const activeWardrobeItems = isGirlCapybara
    ? GIRL_WARDROBE_OUTFITS.filter(
        (item) =>
          girlOwnedOutfits.includes(item.id) || isGirlWardrobeItemOnSale(item),
      )
    : WARDROBE_OUTFITS;
  const selectedOutfit = isGirlCapybara
    ? activeWardrobeItems.find((item) => item.id === selectedWardrobeItem) ??
      activeWardrobeItems[0]
    : activeWardrobeItems.find((item) => item.id === selectedWardrobeItem) ??
      activeWardrobeItems[0];
  const previewOutfitLayers = isGirlCapybara
    ? GIRL_WARDROBE_SLOTS.flatMap((slot) => {
        const id =
          selectedOutfit?.slot === slot
            ? selectedOutfit.id
            : girlEquippedOutfits[slot];
        const source = id ? GIRL_WARDROBE_ITEM_ASSETS[id]?.walk_2 : undefined;
        return source === undefined ? [] : [source];
      })
    : WARDROBE_SLOTS.flatMap((slot) => {
        const id =
          selectedOutfit?.slot === slot
            ? selectedOutfit.id
            : equippedOutfits[slot];
        const source = id ? WARDROBE_ITEM_ASSETS[id]?.walk_2 : undefined;
        return source === undefined ? [] : [source];
      });

  const layout = useMemo(
    () => ({ scale, uiScale, offsetX, offsetY }),
    [scale, uiScale, offsetX, offsetY],
  );
  const switchFarmScene = useCallback(
    (showFarm: boolean) => {
      setFarmTransitioning(true);
      farmTransitionFade.setValue(0);
      Animated.timing(farmTransitionFade, {
        toValue: 1,
        duration: 220,
        useNativeDriver: Platform.OS !== 'web',
      }).start(({ finished }) => {
        if (!finished) return;
        setFarmActive(showFarm);
        requestAnimationFrame(() => {
          Animated.timing(farmTransitionFade, {
            toValue: 0,
            duration: 280,
            useNativeDriver: Platform.OS !== 'web',
          }).start(({ finished: fadedOut }) => {
            if (fadedOut) setFarmTransitioning(false);
          });
        });
      });
    },
    [farmTransitionFade],
  );
  const finishPath = useCallback(() => {
    const targetFacing = targetFacingRef.current;
    if (
      targetFacing &&
      Math.hypot(
        playerPositionRef.current.col - targetFacing.destination.col,
        playerPositionRef.current.row - targetFacing.destination.row,
      ) <= 0.18
    ) {
      facingRef.current = targetFacing.facing;
    }
    targetFacingRef.current = null;
    pathRef.current = [];
    setIsPathActive(false);
    isMovingRef.current = false;
    setIsMoving(false);
    lastFrameTime.current = null;
    walkAnimationElapsed.current = 0;
    walkStepFrame.current = 0;
    setPlayerPositionOverride(null);
    setFacingOverride(null);
    commitPlayerPosition(playerPositionRef.current, facingRef.current);
    if (farmEntryRequestedRef.current) {
      farmEntryRequestedRef.current = false;
      setFarmEntryRequested(false);
      switchFarmScene(true);
    }
  }, [commitPlayerPosition, switchFarmScene]);
  useEffect(() => {
    finishPathRef.current = finishPath;
  }, [finishPath]);
  const openSeedShop = useCallback(() => {
    finishPathRef.current();
    setShopTab('seeds');
    if (marketPanelRef.current === 'shop') return;
    marketPanelRef.current = 'shop';
    playSoundEffect('panel_open');
    setPanel('shop');
  }, []);

  useEffect(() => {
    if (playerPositionOverride !== null || facingOverride !== null) return;
    playerPositionRef.current = resolvedSavedPlayer;
    facingRef.current = savedFacing;
    if (resolvedSavedPlayer !== savedPlayer) {
      commitPlayerPosition(resolvedSavedPlayer, savedFacing);
    }
  }, [
    commitPlayerPosition,
    facingOverride,
    placedGardenFences,
    playerPositionOverride,
    unlockedCells,
    resolvedSavedPlayer,
    savedFacing,
    savedPlayer,
  ]);

  // Follow mode: keep the capybara inside a central deadzone; when it walks
  // past the edge, ease the camera so it stays at the deadzone edge. Dragging
  // to pan moves the camera without touching the player, and this effect
  // only reacts to player movement, so panning is never fought.
  useEffect(() => {
    if (overview) return;
    const { scale: currentScale, width: viewportWidth, height: viewportHeight } = layoutRef.current;
    if (!currentScale) return;
    const playerCenter = {
      col: playerPosition.col + PLAYER_CENTER_OFFSET_TILES,
      row: playerPosition.row + PLAYER_CENTER_OFFSET_TILES,
    };
    const deadHalfCol = (viewportWidth / (TILE_SIZE * currentScale) / 2) * 0.55;
    const deadHalfRow = (viewportHeight / (TILE_SIZE * currentScale) / 2) * 0.55;
    const current = cameraRef.current;
    const next = { ...current };
    if (playerCenter.col < current.col - deadHalfCol) next.col = playerCenter.col + deadHalfCol;
    else if (playerCenter.col > current.col + deadHalfCol) next.col = playerCenter.col - deadHalfCol;
    if (playerCenter.row < current.row - deadHalfRow) next.row = playerCenter.row + deadHalfRow;
    else if (playerCenter.row > current.row + deadHalfRow) next.row = playerCenter.row - deadHalfRow;
    if (next.col !== current.col || next.row !== current.row) {
      updateCameraRef.current(next);
    }
  }, [overview, playerPosition]);

  useEffect(() => {
    if (!isPathActive) {
      lastFrameTime.current = null;
      return;
    }

    let frameId = 0;
    const updateMovement = (timestamp: number) => {
      const waypoints = pathRef.current;
      if (waypoints.length === 0) {
        finishPathRef.current();
        return;
      }

      const previousTime = lastFrameTime.current ?? timestamp;
      const deltaSeconds = Math.min((timestamp - previousTime) / 1000, 0.05);
      lastFrameTime.current = timestamp;
      if (deltaSeconds <= 0) {
        frameId = requestAnimationFrame(updateMovement);
        return;
      }

      const target = waypoints[0];
      const previousPosition = playerPositionRef.current;
      const deltaCol = target.col - previousPosition.col;
      const deltaRow = target.row - previousPosition.row;
      const distance = Math.hypot(deltaCol, deltaRow);
      if (distance <= 0.02) {
        waypoints.shift();
        if (waypoints.length === 0) finishPathRef.current();
        else frameId = requestAnimationFrame(updateMovement);
        return;
      }

      const input: MovementVector = { x: deltaCol / distance, y: deltaRow / distance };
      const moveDuration = Math.min(deltaSeconds, distance / PLAYER_SPEED_TILES_PER_SECOND);
      const movedPosition = movePlayerByVector(
        previousPosition,
        input,
        moveDuration,
        placedGardenFences,
        unlockedCells,
      );
      if (movedPosition === previousPosition) {
        if (isMovingRef.current) {
          isMovingRef.current = false;
          setIsMoving(false);
        }
        stalledSeconds.current += deltaSeconds;
        if (stalledSeconds.current >= 0.5) {
          stalledSeconds.current = 0;
          pathRef.current = findPlayerPath(
            previousPosition,
            destinationRef.current,
            placedGardenFences,
            unlockedCells,
          );
          if (pathRef.current.length === 0) finishPathRef.current();
        }
      } else {
        stalledSeconds.current = 0;
        const remaining = Math.hypot(
          target.col - movedPosition.col,
          target.row - movedPosition.row,
        );
        const nextPosition = remaining < 0.02 ? target : movedPosition;
        const nextCell = playerCell(nextPosition);
        if (nextCell.col === HOUSE_DOOR_CELL.col && nextCell.row === HOUSE_DOOR_CELL.row) {
          playSoundEffect('door');
          playerPositionRef.current = HOUSE_OUTSIDE_POSITION;
          facingRef.current = 'up';
          setPlayerPositionOverride(HOUSE_OUTSIDE_POSITION);
          setFacingOverride('up');
          finishPathRef.current();
          setInsideHouse(true);
          return;
        }
        playerPositionRef.current = nextPosition;
        setPlayerPositionOverride(nextPosition);

        if (Math.abs(input.x) > Math.abs(input.y)) {
          facingRef.current = input.x < 0 ? 'left' : 'right';
        } else {
          facingRef.current = input.y < 0 ? 'up' : 'down';
        }
        setFacingOverride(facingRef.current);
        isMovingRef.current = true;
        setIsMoving(true);
        walkAnimationElapsed.current += deltaSeconds;
        if (walkAnimationElapsed.current >= 0.14) {
          const frames = Math.floor(walkAnimationElapsed.current / 0.14);
          walkAnimationElapsed.current %= 0.14;
          walkStepFrame.current += frames;
          while (walkStepFrame.current >= 2) {
            walkStepFrame.current -= 2;
            playFootstep();
          }
          setWalkFrame((frame) => (frame + frames) % 4);
        }

        if (remaining < 0.02) {
          waypoints.shift();
          if (waypoints.length === 0) {
            finishPathRef.current();
            return;
          }
        }
      }

      frameId = requestAnimationFrame(updateMovement);
    };
    frameId = requestAnimationFrame(updateMovement);
    return () => cancelAnimationFrame(frameId);
  }, [isPathActive, placedGardenFences, unlockedCells]);

  useEffect(() => {
    const timer = setInterval(() => {
      const now = Date.now();
      tickGrowth(now);
      refreshAnimalRequests(now);
      tickPetCare(now);
      refreshDailyProgress(now);
    }, 1000);
    const waterTimer = setInterval(() => {
      setWaterFrame((frame) => (frame === 0 ? 1 : 0));
      setCropTimerNow(Date.now());
    }, 900);
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        const now = Date.now();
        setCropTimerNow(now);
        tickGrowth(now);
        tickPetCare(now);
        refreshDailyProgress(now);
      } else finishPathRef.current();
    });
    tickGrowth(Date.now());
    tickPetCare(Date.now());
    refreshDailyProgress(Date.now());
    return () => {
      clearInterval(timer);
      clearInterval(waterTimer);
      appState.remove();
      if (hintTimeout.current) clearTimeout(hintTimeout.current);
      if (wateringTimeout.current) clearTimeout(wateringTimeout.current);
      if (dogHappyTimeout.current) clearTimeout(dogHappyTimeout.current);
      if (marketHappyTimeout.current) clearTimeout(marketHappyTimeout.current);
      if (seedSellerHappyTimeout.current) clearTimeout(seedSellerHappyTimeout.current);
      if (fertilizerSparkleTimeout.current) clearTimeout(fertilizerSparkleTimeout.current);
      if (farmHappyTimeout.current) clearTimeout(farmHappyTimeout.current);
      stopSoundEffect('water');
    };
  }, [refreshAnimalRequests, tickGrowth, tickPetCare, refreshDailyProgress]);

  useEffect(
    () => () => commitPlayerPosition(playerPositionRef.current, facingRef.current),
    [commitPlayerPosition],
  );

  const showHint = (message: string) => {
    setHint(message);
    if (hintTimeout.current) clearTimeout(hintTimeout.current);
    hintTimeout.current = setTimeout(() => setHint(''), 1800);
  };
  const dismissDogNotices = async () => {
    const noticeIds = dogNotices.map(({ noticeId }) => noticeId);
    if (noticeIds.length === 0 || dogNoticesBusy) return;
    setDogNoticesBusy(true);
    try {
      const { data, error } = await getSupabaseClient().rpc('acknowledge_guard_dog_notices', {
        p_notice_ids: noticeIds,
      });
      if (error) throw new Error(error.message);
      if (data === null) throw new Error('The guard dog notices could not be dismissed.');
      setDogNotices((current) =>
        current.filter((notice) => !noticeIds.includes(notice.noticeId)),
      );
    } catch (error) {
      console.error('Unable to dismiss guard dog collection notices.', error);
      showHint('Could not dismiss the crop notice. Please try again.');
    } finally {
      setDogNoticesBusy(false);
    }
  };
  const changePanel = (nextPanel: Panel) => {
    if (nextPanel === panel) return;
    marketPanelRef.current = nextPanel;
    playSoundEffect(nextPanel === null ? 'panel_close' : 'panel_open');
    setPanel(nextPanel);
  };
  const openMarket = () => {
    finishPath();
    const available = useGameStore.getState();
    setMarketQuantities({
      carrot: available.harvests.carrot > 0 ? 1 : 0,
      daisy: available.harvests.daisy > 0 ? 1 : 0,
      strawberry: available.harvests.strawberry > 0 ? 1 : 0,
      sunflower: available.harvests.sunflower > 0 ? 1 : 0,
    });
    setMarketGoldenCarrotQuantity(available.goldenCarrots > 0 ? 1 : 0);
    changePanel('market');
  };
  const adjustMarketQuantity = (crop: CropType, change: -1 | 1) => {
    const available = useGameStore.getState().harvests[crop];
    setMarketQuantities((current) => {
      const selected = Math.min(Math.max(0, current[crop]), available);
      return {
        ...current,
        [crop]: Math.max(0, Math.min(available, selected + change)),
      };
    });
  };
  const adjustMarketGoldenCarrotQuantity = (change: -1 | 1) => {
    const available = useGameStore.getState().goldenCarrots;
    setMarketGoldenCarrotQuantity((current) =>
      Math.max(0, Math.min(available, current + change)),
    );
  };
  const adjustSeedPurchaseQuantity = (crop: CropType, change: -1 | 1) => {
    setSeedPurchaseQuantities((current) => ({
      ...current,
      [crop]: Math.max(1, Math.min(99, current[crop] + change)),
    }));
  };
  const purchaseSeedQuantity = (crop: CropType) => {
    const quantity = seedPurchaseQuantities[crop];
    const total = CROPS[crop].seedPrice * quantity;
    const result = buySeed(crop, quantity);
    if (result !== 'bought') {
      playSoundEffect('error');
      showHint(
        result === 'poor'
          ? 'Not enough coins.'
          : result === 'locked'
            ? 'Reach the required level first.'
            : 'Choose a valid seed quantity.',
      );
      return;
    }
    playSoundEffect('buy');
    setSeedSellerHappy(true);
    if (seedSellerHappyTimeout.current) clearTimeout(seedSellerHappyTimeout.current);
    seedSellerHappyTimeout.current = setTimeout(() => {
      setSeedSellerHappy(false);
      seedSellerHappyTimeout.current = null;
    }, 1400);
    showHint(`Bought ${quantity} ${CROPS[crop].seedLabel} for ${total} coins.`);
  };
  const purchaseFertilizer = (fertilizer: FertilizerType) => {
    const item = FERTILIZERS[fertilizer];
    const result = buyFertilizerFromStore(fertilizer);
    if (result !== 'bought') {
      playSoundEffect('error');
      showHint(
        result === 'locked'
          ? `Reach level ${item.unlockLevel} to buy ${item.label.toLowerCase()}.`
          : 'Not enough coins.',
      );
      return;
    }
    playSoundEffect('buy');
    showHint(`Bought ${item.label.toLowerCase()} for ${item.price} coins.`);
  };
  const purchaseFireworksTicket = () => {
    const result = buyEventTicket();
    if (result !== 'bought') {
      playSoundEffect('error');
      showHint(result === 'poor' ? 'Not enough coins.' : 'Unable to buy a ticket right now.');
      return;
    }
    playSoundEffect('buy');
    setSeedSellerHappy(true);
    if (seedSellerHappyTimeout.current) clearTimeout(seedSellerHappyTimeout.current);
    seedSellerHappyTimeout.current = setTimeout(() => {
      setSeedSellerHappy(false);
      seedSellerHappyTimeout.current = null;
    }, 1400);
    showHint(`Bought a Fireworks Night ticket for ${FIREWORKS_TICKET_PRICE} coins.`);
  };
  const completeMarketSale = (
    requested: Partial<Record<CropType, number>>,
    goldenCarrotsRequested = 0,
  ) => {
    const sale = sellHarvestBatch(requested, goldenCarrotsRequested);
    if (sale.totalSold === 0) {
      playSoundEffect('error');
      showHint('No harvested crops selected.');
      return;
    }
    playSoundEffect('buy');
    setMarketQuantities({ carrot: 0, daisy: 0, strawberry: 0, sunflower: 0 });
    setMarketGoldenCarrotQuantity(0);
    setMarketSaleAnimation((animation) => animation + 1);
    setMarketCatHappy(true);
    if (marketHappyTimeout.current) clearTimeout(marketHappyTimeout.current);
    marketHappyTimeout.current = setTimeout(() => {
      setMarketCatHappy(false);
      marketHappyTimeout.current = null;
    }, 1400);
    showHint(`Sold ${sale.totalSold} items for ${sale.coinsEarned} coins!`);
  };
  const confirmSellAll = () => {
    const currentState = useGameStore.getState();
    const currentHarvests = currentState.harvests;
    const currentGoldenCarrots = currentState.goldenCarrots;
    const cropTotal = CROP_ORDER.reduce((sum, crop) => sum + currentHarvests[crop], 0);
    const total = cropTotal + currentGoldenCarrots;
    if (total === 0) {
      playSoundEffect('error');
      showHint('Nothing to sell yet.');
      return;
    }
    const totalCoins = CROP_ORDER.reduce(
      (sum, crop) => sum + currentHarvests[crop] * CROPS[crop].sellPrice,
      0,
    ) + currentGoldenCarrots * GOLDEN_CARROT_SELL_PRICE;
    const sellAll = () => {
      const latestState = useGameStore.getState();
      completeMarketSale(latestState.harvests, latestState.goldenCarrots);
    };
    const message = currentGoldenCarrots > 0
      ? `Sell all ${total} harvested items, including ${currentGoldenCarrots} Golden Carrot${currentGoldenCarrots === 1 ? '' : 's'}, for ${totalCoins} coins?`
      : `Sell all ${total} harvested crops for ${totalCoins} coins?`;
    if (Platform.OS === 'web') {
      if (globalThis.confirm(message)) sellAll();
      return;
    }
    Alert.alert('Sell all crops?', message, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sell all', onPress: sellAll },
    ]);
  };

  const worldPosition = (x: number, y: number, w: number, h: number) => {
    const rect = isoWorldRect(x, y, w, h, layout);
    return {
      position: 'absolute' as const,
      left: alignToPixel(rect.left),
      top: alignToPixel(rect.top),
      width: Math.max(1, rect.width),
      height: Math.max(1, rect.height),
    };
  };
  const cellPosition = (col: number, row: number) => {
    const rect = isoWorldRect(col * TILE_SIZE, row * TILE_SIZE, TILE_SIZE, TILE_SIZE, layout);
    return {
      left: alignToPixel(rect.left),
      top: alignToPixel(rect.top),
      width: Math.max(1, rect.width),
      height: Math.max(1, rect.height),
    };
  };
  const mailboxHitbox = worldPosition(330, 32, 36, 36);
  const marketRectInfo = getStallSpriteRect('market', stallPositions.market);
  const seedRectInfo = getStallSpriteRect('seed', stallPositions.seed);
  const marketStallHitbox = worldPosition(
    marketRectInfo.x,
    marketRectInfo.y,
    marketRectInfo.width,
    marketRectInfo.height,
  );
  const seedStallHitbox = worldPosition(
    seedRectInfo.x,
    seedRectInfo.y,
    seedRectInfo.width,
    seedRectInfo.height,
  );
  const margin = 5 * layout.uiScale;
  const topHudScale = Math.min(
    layout.uiScale,
    Math.max(1, width - insets.left - insets.right) / TOP_HUD_DESIGN_WIDTH,
  );
  const topHudMargin = 5 * topHudScale;
  const controlGap = 8 * layout.uiScale;
  const settingsSize = Math.max(44, 34 * topHudScale);
  const friendsHudSize = Math.max(44, settingsSize);
  // The action column sits under the Friends button on the left. On short screens, shrink the
  // buttons so the column stays on screen instead of running off the top.
  const friendsBottomY =
    insets.top + margin + 46 * layout.uiScale + Math.max(36, 22 * layout.uiScale) + 6 * layout.uiScale + friendsHudSize;
  const drawerToggleTop = height * 0.43;
  const drawerToggleHeight = 92;
  // Right column: feed dog (controlSize + 11), then water, fertilize, and plant. It must stay below
  // the Settings button at the top right.
  const rightColumnRoom = height - (insets.top + topHudMargin + settingsSize + 12) - insets.bottom - margin;
  const fitRightControl = (rightColumnRoom - 11 - 3 * controlGap) / 4;
  // Left column: crew, shovel and bag, under the Friends button.
  const leftColumnRoom = height - (friendsBottomY + controlGap) - insets.bottom - margin;
  const leftCrewTop = friendsBottomY + controlGap;
  const leftToolRoomBelowDrawer =
    height - insets.bottom - margin - drawerToggleTop - drawerToggleHeight - 2 * controlGap;
  const fitLeftControl = Math.min(
    (leftColumnRoom - 2 * controlGap) / 3,
    drawerToggleTop - leftCrewTop - controlGap,
    leftToolRoomBelowDrawer / 2,
  );
  const controlSize = Math.max(
    36,
    Math.min(Math.max(44, 40 * layout.uiScale), fitRightControl, fitLeftControl),
  );
  const leftToolTop = Math.max(
    leftCrewTop + controlSize + controlGap,
    drawerToggleTop + drawerToggleHeight + controlGap,
  );
  const hudIconSize = 14 * topHudScale;
  const hudTextSize = 9 * topHudScale;

  const moveTo = (screenX: number, screenY: number) => {
    const gridPoint = isoUnproject({ x: screenX, y: screenY }, layout);
    if (!gridPoint) return;
    const worldX = gridPoint.col * TILE_SIZE;
    const worldY = gridPoint.row * TILE_SIZE;
    // Taps anywhere in the drawn world count; taps on the border ring path
    // to the nearest playable edge (the pathfinder clamps its target).
    if (
      worldX < WORLD_MIN ||
      worldX > WORLD_MIN + WORLD_WIDTH ||
      worldY < WORLD_MIN ||
      worldY > WORLD_MIN + WORLD_HEIGHT
    ) return;
    const snowman = WINTER_SCENERY_PLACEMENTS.find(({ id }) => id === 'snowman');
    if (
      winterTheme &&
      snowman &&
      worldX >= snowman.x &&
      worldX <= snowman.x + snowman.width &&
      worldY >= snowman.y &&
      worldY <= snowman.y + snowman.height
    ) {
      playSoundEffect('snowman_tap');
      return;
    }

    const destination = {
      col: worldX / TILE_SIZE - PLAYER_CENTER_OFFSET_TILES,
      row: worldY / TILE_SIZE - PLAYER_CENTER_OFFSET_TILES,
    };
    const targetPlot = [...PLOT_CELLS, ...gardenSoilTiles].find(
      (cell) =>
        cell.col === Math.floor(worldX / TILE_SIZE) &&
        cell.row === Math.floor(worldY / TILE_SIZE),
    );
    if (targetPlot) {
      const plotPath = findPlayerPathToAdjacentCell(
        playerPositionRef.current,
        targetPlot,
        placedGardenFences,
        unlockedCells,
      );
      if (plotPath) {
        destinationRef.current = plotPath.destination;
        pathRef.current = plotPath.path;
        targetFacingRef.current = {
          facing: plotPath.facing,
          destination: plotPath.destination,
        };
        stalledSeconds.current = 0;
        if (pathRef.current.length === 0) finishPath();
        else setIsPathActive(true);
        return;
      }
    }

    targetFacingRef.current = null;
    destinationRef.current = destination;
    pathRef.current = findPlayerPath(
      playerPositionRef.current,
      destination,
      placedGardenFences,
      unlockedCells,
    );
    stalledSeconds.current = 0;
    if (pathRef.current.length === 0) finishPath();
    else setIsPathActive(true);
  };

  const moveToWorld = (x: number, y: number) => {
    const point = isoProjectWorld(x, y, layout);
    moveTo(point.x, point.y);
  };

  useEffect(() => {
    moveToRef.current = moveTo;
  });

  const enterFarm = () => {
    if (!farmOwned || farmEntryRequestedRef.current || farmTransitioning) return;
    farmEntryRequestedRef.current = true;
    setFarmEntryRequested(true);
    moveToWorld(360, 120);
  };

  const purchaseFarmLot = () => {
    const result = buyFarmLot();
    if (result === 'bought') {
      playSoundEffect('buy');
      setFarmDeedVisible(false);
      setFarmPurchaseHappy(true);
      if (farmHappyTimeout.current) clearTimeout(farmHappyTimeout.current);
      farmHappyTimeout.current = setTimeout(() => {
        setFarmPurchaseHappy(false);
        farmHappyTimeout.current = null;
      }, 1400);
    } else if (result === 'poor') {
      playSoundEffect('error');
    } else {
      setFarmDeedVisible(false);
    }
  };

  const walkToHouse = () => {
    moveToWorld(300, 60);
  };

  const water = () => {
    const result = waterFacingPlot({ player: playerPositionRef.current, facing: facingRef.current });
    if (result === 'watered') {
      playActionSoundEffect('water', 700);
      setIsWatering(true);
      if (wateringTimeout.current) clearTimeout(wateringTimeout.current);
      wateringTimeout.current = setTimeout(() => {
        stopSoundEffect('water');
        setIsWatering(false);
        wateringTimeout.current = null;
      }, 700);
    } else {
      playSoundEffect('error');
    }
    showHint(
      result === 'watered'
        ? 'Plot watered! It will grow, then dry.'
        : result === 'ripe'
          ? 'This crop is ripe. Harvest it!'
          : result === 'dry'
            ? 'This plot is already watered.'
            : 'Face a planted plot to water it.',
    );
  };

  const fertilize = () => {
    const context = {
      player: playerPositionRef.current,
      facing: facingRef.current,
    };
    const result = fertilizeFacingPlot(selectedFertilizer, context);
    if (result === 'fertilized') {
      const plotKey = facingPlotKey(context.player, context.facing);
      playSoundEffect('button_tap');
      setFertilizerSparklePlotKey(plotKey);
      if (fertilizerSparkleTimeout.current) clearTimeout(fertilizerSparkleTimeout.current);
      fertilizerSparkleTimeout.current = setTimeout(() => {
        setFertilizerSparklePlotKey(null);
        fertilizerSparkleTimeout.current = null;
      }, 1800);
      showHint(`${FERTILIZERS[selectedFertilizer].label} applied! Growth sped up; water when it dries.`);
      return;
    }
    playSoundEffect('error');
    showHint(
      result === 'empty'
        ? 'Face a planted plot to fertilize it.'
        : result === 'ripe'
          ? 'This crop is ripe. Harvest it!'
          : result === 'already-fertilized'
            ? 'This crop has already been fertilized.'
            : `No ${FERTILIZERS[selectedFertilizer].label.toLowerCase()} in your bag. Visit the frog to buy more.`,
    );
  };

  const feedGuardDog = async () => {
    if (!signedInUserId) {
      showHint('Sign in to feed your guard dog.');
      return;
    }
    if (dogFeedBusy) return;
    setDogFeedBusy(true);
    try {
      const expectedSave = await getSyncedCloudSave(signedInUserId);
      const { data, error } = await getSupabaseClient().rpc('feed_guard_dog', {
        p_expected_save: expectedSave,
      });
      if (error) throw new Error(error.message);
      const result = parseGuardDogFeedResult(data);
      if (!result) throw new Error('The guard dog server returned an invalid feeding result.');
      await refreshSyncedSaveBaseline(signedInUserId);
      if (!result.wasFree) chargeGuardDogFeed();
      setDogStatus(result);
      setDogHappy(true);
      if (dogHappyTimeout.current) clearTimeout(dogHappyTimeout.current);
      dogHappyTimeout.current = setTimeout(() => {
        setDogHappy(false);
        dogHappyTimeout.current = null;
      }, 1100);
      showHint(
        result.wasFree
          ? 'Your dog enjoyed a free bone and will guard for one hour!'
          : 'Your dog enjoyed a bone and will guard for one hour!',
      );
      playSoundEffect('button_tap');
    } catch (error) {
      showHint(error instanceof Error ? error.message : 'The dog could not be fed. Try again.');
    } finally {
      setDogFeedBusy(false);
    }
  };

  // Everything the shovel can remove: obstacles, empty purchased soil, and placed fences.
  const shovelTargets: ShovelTarget[] = [
    ...OBSTACLES.filter((item) => !removedObstacles.includes(item.id)).map((item) => {
      const bounds = boundsOf(item.cells);
      return {
        key: `obstacle:${item.id}`,
        kind: 'obstacle' as const,
        label: item.label,
        cell: { col: bounds.minCol, row: bounds.minRow },
        bounds,
      };
    }),
    ...gardenSoilTiles
      .filter((tile) => !plots[`${tile.col},${tile.row}`]?.crop)
      .map((tile) => ({
        key: `soil:${tile.col},${tile.row}`,
        kind: 'soil' as const,
        label: 'Soil tile',
        cell: { col: tile.col, row: tile.row },
        bounds: boundsOf([tile]),
      })),
    ...placedGardenFences.map((fence) => ({
      key: `fence:${fence.col},${fence.row}`,
      kind: 'fence' as const,
      label: 'Fence',
      cell: { col: fence.col, row: fence.row },
      bounds: boundsOf([fence]),
    })),
  ];

  const startShovelMode = () => {
    if (shovelTargets.length === 0) {
      playSoundEffect('error');
      showHint('Nothing left to remove.');
      return;
    }
    finishPath();
    setShovelTarget(null);
    setPlacementCell(null);
    setGardenPlacementMode('shovel');
    changePanel(null);
    showHint('Tap a tree, flower, fence, or empty soil to remove it.');
  };

  const chooseShovelTarget = (target: ShovelTarget) => {
    setShovelTarget(target.key);
    setPlacementCell(target.cell);
  };

  const useHand = () => {
    const previousLevel = useGameStore.getState().level;
    const result = plantOrHarvest({ player: playerPositionRef.current, facing: facingRef.current });
    if (result === 'planted') playSoundEffect('plant');
    else if (result === 'harvested') {
      playSoundEffect(useGameStore.getState().level > previousLevel ? 'level_up' : 'harvest');
    } else if (result === 'golden-harvested') {
      playSoundEffect('daily_reward');
      setGoldenCarrotPopupVisible(true);
    } else playSoundEffect('error');
    const messages = {
      planted: `${CROPS[selectedSeed].label} planted!`,
      harvested: 'Harvest collected!',
      'golden-harvested': 'Golden Carrot discovered! Added to your collection.',
      'no-seeds': `No ${CROPS[selectedSeed].seedLabel.toLowerCase()} available.`,
      locked: `${CROPS[selectedSeed].label} seeds unlock at level ${CROPS[selectedSeed].unlockLevel}.`,
      'not-ripe': 'This crop needs more water before harvest.',
      empty: 'Face an empty soil plot to plant.',
    };
    showHint(messages[result]);
  };

  const visitFriendGarden = (friend: { user_id: string; nickname: string }) => {
    setVisitedFriend(friend);
    changePanel(null);
  };

  const getBuildBlockedCells = (player: PlayerPosition): GardenCell[] => {
    const cells = [playerCell(player)];
    if (winterTheme) {
      for (const placement of WINTER_SCENERY_PLACEMENTS) {
        const firstCol = Math.floor(placement.x / TILE_SIZE);
        const lastCol = Math.ceil((placement.x + placement.width) / TILE_SIZE) - 1;
        const firstRow = Math.floor(placement.y / TILE_SIZE);
        const lastRow = Math.ceil((placement.y + placement.height) / TILE_SIZE) - 1;
        for (let row = firstRow; row <= lastRow; row += 1) {
          for (let col = firstCol; col <= lastCol; col += 1) cells.push({ col, row });
        }
      }
    }
    return cells;
  };

  const buildingPlacementContext = (): BuildingPlacementContext => ({
    plots,
    placedFences: placedGardenFences,
    gardenSoilTiles,
    unlockedCells,
    otherBuildings: placedBuildings,
    otherDefenses: placedDefenses,
    blockedCells: getBuildBlockedCells(playerPosition),
    player: playerPosition,
    stallPositions,
    removedObstacles,
  });

  const defenseAtCell = (cell: GardenCell) =>
    placedDefenses.find((defense) =>
      getBuildingCells(defense, getDefenseFootprintSize(defense)).some(
        (footprintCell) => footprintCell.col === cell.col && footprintCell.row === cell.row,
      ),
    );

  const findNextBuildingPlacementCell = (kind: BuildingId): GardenCell | null => {
    for (let row = 0; row < GARDEN_ROWS; row += 1) {
      for (let col = 0; col < GARDEN_COLS; col += 1) {
        const cell = { col, row };
        if (canPlaceBuilding(kind, cell, buildingPlacementContext())) return cell;
      }
    }
    return null;
  };

  const startBuildingPlacement = (kind: BuildingId) => {
    const initialCell = findNextBuildingPlacementCell(kind);
    if (!initialCell) {
      showHint('There is no clear 44×44 buildable footprint for this building.');
      return;
    }
    finishPath();
    setPendingBuildingKind(kind);
    setPendingDefenseKind(null);
    setPlacementCell(initialCell);
    setGardenPlacementMode('building');
    changePanel(null);
    showHint(`Choose a clear ${getBuildingDefinition(kind)?.size ?? 1}×${getBuildingDefinition(kind)?.size ?? 1} footprint for ${getBuildingDefinition(kind)?.label ?? 'building'}.`);
  };

  const findNextPlacementCell = (mode: 'soil' | 'fence') => {
    const state = useGameStore.getState();
    const targetPlots = [...PLOT_CELLS, ...state.gardenSoilTiles];
    const candidates: GardenCell[] = [];
    for (let row = 0; row < MAP_HEIGHT / TILE_SIZE; row += 1) {
      for (let col = 0; col < MAP_WIDTH / TILE_SIZE; col += 1) {
        candidates.push({ col, row });
      }
    }
    candidates.sort((left, right) => {
      const distanceToPlots = (cell: GardenCell) =>
        Math.min(
          ...targetPlots.map(
            (plot) => (cell.col - plot.col) ** 2 + (cell.row - plot.row) ** 2,
          ),
        );
      return distanceToPlots(left) - distanceToPlots(right) || left.row - right.row || left.col - right.col;
    });
    const blockedCells = [
      ...state.gardenSoilTiles,
      ...getBuildBlockedCells(playerPositionRef.current),
    ];
    return candidates.find(
      (cell) =>
        canPlaceGardenCell(cell, state.plots, state.placedGardenFences, blockedCells, state.unlockedCells) &&
        (mode !== 'fence' ||
          canPlayerOccupy(playerPositionRef.current, [
            ...state.placedGardenFences,
            { ...cell, orientation: 'horizontal' },
          ], state.unlockedCells)),
    );
  };

  const startGardenPlacement = (mode: 'soil' | 'fence', justPurchased = false) => {
    const quantity = mode === 'soil' ? soilInventory : fenceInventory;
    if (quantity <= 0 && !justPurchased) {
      showHint(`Buy a ${mode === 'soil' ? 'soil tile' : 'fence segment'} first.`);
      return;
    }
    const initialCell = findNextPlacementCell(mode);
    if (!initialCell) {
      showHint('There are no empty garden spots available for this item.');
      return;
    }
    finishPath();
    setFenceOrientation('horizontal');
    setPlacementCell(initialCell);
    setPendingBuildingKind(null);
    setPendingDefenseKind(null);
    setGardenPlacementMode(mode);
    changePanel(null);
  };

  const buyGardenItem = (mode: 'soil' | 'fence') => {
    const result = mode === 'soil' ? buySoilTile() : buyFenceSegment();
    if (result === 'poor') {
      playSoundEffect('error');
      showHint('Not enough coins.');
      return;
    }
    playSoundEffect('buy');
    startGardenPlacement(mode, true);
  };

  const gardenShopItems = [
    {
      mode: 'soil' as const,
      label: 'Soil tile',
      description: 'Adds one plantable plot.',
      price: GARDEN_SOIL_PRICE,
      inventory: soilInventory,
      icon: winterTheme
        ? require('./assets_new/winter_garden/tiles/soil_dry.png')
        : require('./assets_new/tiles/soil_dry.png'),
    },
    {
      mode: 'fence' as const,
      label: 'Fence segment',
      description: 'A placeable fence piece.',
      price: GARDEN_FENCE_PRICE,
      inventory: fenceInventory,
      icon: winterTheme
        ? require('./assets_new/winter_garden/scenery/fence.png')
        : require('./assets_new/scenery/fence.png'),
    },
  ];

  const placementIsValid =
    gardenPlacementMode === 'shovel'
      ? shovelTarget !== null
      : gardenPlacementMode === 'stall'
        ? movingStall !== null &&
          placementCell !== null &&
          canPlaceStallAt(movingStall, placementCell, {
            plots,
            placedFences: placedGardenFences,
            soilTiles: gardenSoilTiles,
            unlockedCells,
            player: playerPosition,
          })
        : gardenPlacementMode === 'building'
          ? placementCell !== null &&
            (buildingAtCell(placementCell, placedBuildings) !== undefined ||
              (pendingBuildingKind !== null &&
                canPlaceBuilding(pendingBuildingKind, placementCell, buildingPlacementContext())))
          : gardenPlacementMode === 'defense'
            ? placementCell !== null &&
            (defenseAtCell(placementCell) ||
              (placementCell !== null &&
                canPlaceDefenseAt(placementCell, {
                  plots,
                  placedFences: placedGardenFences,
                  gardenSoilTiles,
                  otherDefenses: useRaidStore.getState().placedDefenses,
                  otherBuildings: placedBuildings,
                  unlockedCells,
                  blockedCells: getBuildBlockedCells(playerPosition),
                  kind: pendingDefenseKind ?? 'archerTower',
                })))
          : gardenPlacementMode !== null &&
    placementCell !== null &&
    canPlaceGardenCell(placementCell, plots, placedGardenFences, [
      ...gardenSoilTiles,
      ...getBuildBlockedCells(playerPosition),
    ], unlockedCells) &&
    (gardenPlacementMode !== 'fence' ||
      canPlayerOccupy(playerPosition, [
        ...placedGardenFences,
        { ...placementCell, orientation: fenceOrientation },
      ], unlockedCells));

  const confirmShovel = () => {
    const target = shovelTargets.find((item) => item.key === shovelTarget);
    if (!target) {
      playSoundEffect('error');
      showHint('Nothing to remove there.');
      return;
    }
    const store = useGameStore.getState();
    const outcome =
      target.kind === 'obstacle'
        ? store.removeObstacleAt(target.cell)
        : target.kind === 'soil'
          ? store.removeSoilTile(target.cell)
          : store.removeFenceAt(target.cell);
    if (outcome !== 'removed') {
      playSoundEffect('error');
      showHint(
        outcome === 'has-crop'
          ? 'Harvest the crop before removing this soil.'
          : 'Nothing to remove there.',
      );
      return;
    }
    playSoundEffect('button_tap');
    showHint(
      target.kind === 'obstacle'
        ? `Cleared the ${target.label.toLowerCase()}. Buy soil to plant here.`
        : `Removed the ${target.label.toLowerCase()}. It went back to your inventory.`,
    );
    setGardenPlacementMode(null);
    setShovelTarget(null);
    setPlacementCell(null);
  };

  const startStallMove = (stall: StallId) => {
    finishPath();
    setMovingStall(stall);
    setPlacementCell({ ...stallPositions[stall] });
    setShovelTarget(null);
    setPendingBuildingKind(null);
    setPendingDefenseKind(null);
    setGardenPlacementMode('stall');
    changePanel(null);
    showHint('Drag the stall to open grass, then tap ✓.');
  };

  const confirmStallMove = (anchor: GardenCell) => {
    if (!movingStall) return;
    if (moveStall(movingStall, anchor) !== 'moved') {
      playSoundEffect('error');
      showHint('That spot is blocked. Pick open grass.');
      return;
    }
    playSoundEffect('place_decoration');
    showHint(movingStall === 'market' ? 'Market stall moved.' : 'Seed shop moved.');
    setGardenPlacementMode(null);
    setMovingStall(null);
    setPlacementCell(null);
  };

  const handlePlaceDefense = (kind: PlaceableDefenseKind) => {
    setRaidPanelOpen(false);
    setPendingBuildingKind(null);
    setPendingDefenseKind(kind);
    setGardenPlacementMode('defense');
    setPlacementCell(null);
    finishPath();
    showHint(`Tap a spot to place your ${kind === 'archerTower' ? 'Archer Tower' : 'Crew Guard'}.`);
  };

  const placeGardenItemAt = (cell: GardenCell) => {
    if (!gardenPlacementMode) return;
    if (gardenPlacementMode === 'shovel') {
      confirmShovel();
      return;
    }
    if (gardenPlacementMode === 'stall') {
      confirmStallMove(cell);
      return;
    }
    if (gardenPlacementMode === 'building') {
      const existing = placementCell ? buildingAtCell(placementCell, placedBuildings) : undefined;
      if (existing) {
        const result = removeBuildingAt(cell);
        if (result === 'removed') {
          playSoundEffect('place_decoration');
          showHint(`${getBuildingDefinition(existing.kind)?.label ?? 'Building'} removed.`);
        }
        setGardenPlacementMode(null);
        setPendingBuildingKind(null);
        setPlacementCell(null);
        return;
      }
      if (!pendingBuildingKind) return;
      const result = placeBuilding(pendingBuildingKind, cell, {
        otherDefenses: placedDefenses,
        blockedCells: getBuildBlockedCells(playerPosition),
      });
      if (result === 'placed') {
        playSoundEffect('place_decoration');
        showHint(`${getBuildingDefinition(pendingBuildingKind)?.label ?? 'Building'} placed on its ${getBuildingDefinition(pendingBuildingKind)?.tiles ?? 1}-tile footprint.`);
        setGardenPlacementMode(null);
        setPendingBuildingKind(null);
        setPlacementCell(null);
      } else {
        playSoundEffect('error');
        showHint(result === 'invalid' ? 'Unknown building.' : 'That footprint overlaps a path, plot, scenery, or another building.');
      }
      return;
    }
    if (gardenPlacementMode === 'defense') {
      const raidState = useRaidStore.getState();
      const existing = defenseAtCell(cell);
      if (existing) {
        const removed = raidState.removeDefenseAt(cell);
        if (removed === 'removed') {
          playSoundEffect('place_decoration');
          showHint(`${existing.kind === 'archerTower' ? 'Archer Tower' : 'Crew Guard'} removed.`);
        }
        return;
      }
      const result = raidState.placeDefense(pendingDefenseKind ?? 'archerTower', cell, {
        plots,
        placedFences: placedGardenFences,
        gardenSoilTiles,
        unlockedCells,
        blockedCells: getBuildBlockedCells(playerPosition),
        otherBuildings: placedBuildings,
      });
      if (result === 'placed') {
        playSoundEffect('place_decoration');
        showHint(
          `${pendingDefenseKind === 'archerTower' ? 'Archer Tower' : 'Crew Guard'} placed!`,
        );
        const remaining = useRaidStore.getState()[pendingDefenseKind === 'archerTower' ? 'archerTowers' : 'crewGuards'];
        if (remaining <= 0) {
          setGardenPlacementMode(null);
          setPendingDefenseKind(null);
          setPlacementCell(null);
        }
      } else if (result === 'not-owned') {
        playSoundEffect('error');
        showHint('Buy one in the raid shop first.');
      } else {
        playSoundEffect('error');
        showHint('Choose empty grass away from plots, paths, and other defenses.');
      }
      return;
    }
    const result =
      gardenPlacementMode === 'soil'
        ? placeSoilTile(cell, getBuildBlockedCells(playerPositionRef.current))
        : placeFenceSegment(cell, fenceOrientation, getBuildBlockedCells(playerPositionRef.current));
    if (result !== 'placed') {
      playSoundEffect('error');
      showHint(
        result === 'not-owned'
          ? `Buy a ${gardenPlacementMode === 'soil' ? 'soil tile' : 'fence segment'} first.`
          : 'Choose empty grass away from paths, plots, and scenery.',
      );
      return;
    }
    playSoundEffect('place_decoration');
    const mode = gardenPlacementMode;
    const remaining =
      mode === 'soil'
        ? useGameStore.getState().soilInventory
        : useGameStore.getState().fenceInventory;
    if (remaining <= 0) {
      setGardenPlacementMode(null);
      setPlacementCell(null);
      showHint(mode === 'soil' ? 'Soil tile placed!' : 'Fence segment placed!');
      return;
    }
    const nextCell = findNextPlacementCell(mode);
    if (!nextCell) {
      setGardenPlacementMode(null);
      setPlacementCell(null);
      showHint('Placed! No empty garden spots remain.');
      return;
    }
    setPlacementCell(nextCell);
    showHint(mode === 'soil' ? 'Soil placed. Choose another spot.' : 'Fence placed. Choose another spot.');
  };

  const openAnimalRequests = (
    animal: AnimalId,
    sound: 'animal_request' | 'wave_hello' = 'animal_request',
  ) => {
    playSoundEffect(sound);
    setSelectedAnimal(animal);
    marketPanelRef.current = 'requests';
    setPanel('requests');
  };

  const deliverRequest = (animal: AnimalId) => {
    const result = submitAnimalRequest(animal);
    if (result.status !== 'delivered') {
      playSoundEffect('error');
      showHint(
        result.status === 'insufficient'
          ? `Gather ${cropLabel(ANIMAL_REQUESTS[animal].crop, 2)} first.`
          : 'This animal is preparing its next request.',
      );
      return;
    }
    playSoundEffect('request_complete');
    showHint(
      `${ANIMAL_REQUESTS[animal].label}: +${result.coins} coins, +${result.xp} XP. Next request in ${ANIMAL_REQUEST_DELAY_MS / 60000} minutes.`,
    );
  };

  const resetGame = () => {
    const reset = () => {
      resetSave();
      changePanel(null);
      showHint('Garden save reset.');
    };
    if (Platform.OS === 'web') {
      if (globalThis.confirm('This will restart your garden and clear its saved progress.')) reset();
      return;
    }
    Alert.alert('Reset save?', 'This will restart your garden and clear its saved progress.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Reset',
        style: 'destructive',
        onPress: reset,
      },
    ]);
  };

  const handleWardrobeAction = (id: string) => {
    const item = isGirlCapybara ? getGirlWardrobeItem(id) : getWardrobeItem(id);
    if (!item) {
      playSoundEffect('error');
      showHint('This outfit is unavailable.');
      return;
    }
    const owned = isGirlCapybara
      ? girlOwnedOutfits.includes(id)
      : ownedOutfits.includes(id);
    const equipped = isGirlCapybara
      ? GIRL_WARDROBE_SLOTS.some(
          (slot) => slot === item.slot && girlEquippedOutfits[slot] === id,
        )
      : WARDROBE_SLOTS.some(
          (slot) => slot === item.slot && equippedOutfits[slot] === id,
        );
    if (!owned) {
      const result = isGirlCapybara ? buyGirlOutfit(id) : buyOutfit(id);
      if (result === 'bought') playSoundEffect('buy');
      else playSoundEffect('error');
      showHint(
        result === 'bought'
          ? `${outfitLabel(id)} purchased.`
          : result === 'poor'
            ? 'Not enough coins.'
            : result === 'unavailable'
              ? 'Christmas outfits are sold from December 1 through January 6.'
            : result === 'owned'
              ? 'You already own this outfit.'
              : 'This outfit is unavailable.',
      );
      return;
    }
    if (equipped) {
      const result = isGirlCapybara ? removeGirlOutfit(id) : removeOutfit(id);
      if (result === 'removed') playSoundEffect('equip_outfit');
      else playSoundEffect('error');
      showHint(result === 'removed' ? `${outfitLabel(id)} removed.` : 'Unable to remove outfit.');
      return;
    }
    const result = isGirlCapybara ? equipGirlOutfit(id) : equipOutfit(id);
    playSoundEffect(result === 'equipped' ? 'equip_outfit' : 'error');
    showHint(result === 'equipped' ? `${outfitLabel(id)} equipped.` : 'Unable to equip outfit.');
  };

  // Normal-mode touch layer: a quick tap walks the capybara there, a drag
  // pans the camera around the 44x44 village. All state is read through refs
  // so the responder never needs recreating mid-gesture.
  const [cameraPanResponder, setCameraPanResponder] = useState<
    ReturnType<typeof PanResponder.create> | null
  >(null);

  useEffect(() => {
    setCameraPanResponder(
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (event) => {
          cameraPanStartRef.current = {
            pageX: event.nativeEvent.pageX,
            pageY: event.nativeEvent.pageY,
            camera: { ...cameraRef.current },
            moved: false,
            startedAt: Date.now(),
          };
        },
        onPanResponderMove: (event) => {
          const start = cameraPanStartRef.current;
          if (!start) return;
          const dx = event.nativeEvent.pageX - start.pageX;
          const dy = event.nativeEvent.pageY - start.pageY;
          if (!start.moved && Math.hypot(dx, dy) <= 10) return;
          start.moved = true;
          if (overviewRef.current) return;
          const currentScale = layoutRef.current.scale;
          if (!currentScale) return;
          const delta = isoScreenDeltaToGrid(dx, dy, currentScale);
          updateCameraRef.current({
            col: start.camera.col - delta.col,
            row: start.camera.row - delta.row,
          });
        },
        onPanResponderRelease: (event) => {
          const start = cameraPanStartRef.current;
          cameraPanStartRef.current = null;
          if (!start || start.moved || Date.now() - start.startedAt > 600) return;
          if (farmBusyRef.current) return;
          if (placementModeRef.current === null) {
            moveToRef.current(event.nativeEvent.pageX, event.nativeEvent.pageY);
          }
        },
        onPanResponderTerminate: () => {
          cameraPanStartRef.current = null;
        },
      }),
    );
  }, []);

  const [placementPanResponder, setPlacementPanResponder] = useState<
    ReturnType<typeof PanResponder.create> | null
  >(null);

  useEffect(() => {
    const cellFromPage = (pageX: number, pageY: number): GardenCell | null => {
      const { scale: currentScale, offsetX: currentOffsetX, offsetY: currentOffsetY } = layoutRef.current;
      const gridPoint = isoUnproject(
        { x: pageX, y: pageY },
        { scale: currentScale, offsetX: currentOffsetX, offsetY: currentOffsetY },
      );
      if (!gridPoint) return null;
      const worldX = gridPoint.col * TILE_SIZE;
      const worldY = gridPoint.row * TILE_SIZE;
      if (worldX < 0 || worldX >= MAP_WIDTH || worldY < 0 || worldY >= MAP_HEIGHT) return null;
      return { col: Math.floor(gridPoint.col), row: Math.floor(gridPoint.row) };
    };
    setPlacementPanResponder(
      PanResponder.create({
        onStartShouldSetPanResponder: () => {
          const mode = placementModeRef.current;
          return mode !== null && mode !== 'shovel';
        },
        onMoveShouldSetPanResponder: () => {
          const mode = placementModeRef.current;
          return mode !== null && mode !== 'shovel';
        },
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (event) => {
          lastPlacementTouchRef.current = {
            pageX: event.nativeEvent.pageX,
            pageY: event.nativeEvent.pageY,
          };
          const cell = cellFromPage(event.nativeEvent.pageX, event.nativeEvent.pageY);
          if (cell) setPlacementCell(cell);
        },
        onPanResponderMove: (event) => {
          lastPlacementTouchRef.current = {
            pageX: event.nativeEvent.pageX,
            pageY: event.nativeEvent.pageY,
          };
          const cell = cellFromPage(event.nativeEvent.pageX, event.nativeEvent.pageY);
          if (cell) {
            setPlacementCell((current) =>
              current?.col === cell.col && current.row === cell.row ? current : cell,
            );
          }
        },
        onPanResponderRelease: () => {
          lastPlacementTouchRef.current = null;
        },
        onPanResponderTerminate: () => {
          lastPlacementTouchRef.current = null;
        },
      }),
    );
  }, []);

  // While placing, holding a finger near a screen edge pans the camera that
  // way so distant expansion land can be reached without lifting the drag.
  useEffect(() => {
    if (!gardenPlacementMode || gardenPlacementMode === 'shovel' || overview) return;
    const timer = setInterval(() => {
      const touch = lastPlacementTouchRef.current;
      if (!touch) return;
      const { scale: currentScale, width: viewportWidth, height: viewportHeight } = layoutRef.current;
      if (!currentScale || !viewportWidth || !viewportHeight) return;
      const EDGE_PX = 64;
      const PAN_PX = 12;
      let panX = 0;
      let panY = 0;
      if (touch.pageX <= EDGE_PX) panX = -PAN_PX;
      else if (touch.pageX >= viewportWidth - EDGE_PX) panX = PAN_PX;
      if (touch.pageY <= EDGE_PX) panY = -PAN_PX;
      else if (touch.pageY >= viewportHeight - EDGE_PX) panY = PAN_PX;
      if (!panX && !panY) return;
      const delta = isoScreenDeltaToGrid(panX, panY, currentScale);
      const next = clampCameraCenter(
        {
          col: cameraRef.current.col + delta.col,
          row: cameraRef.current.row + delta.row,
        },
        viewportWidth,
        viewportHeight,
        currentScale,
      );
      updateCameraRef.current(next);
      const nextOffset = isoCameraOffset(next, viewportWidth, viewportHeight, currentScale);
      const gridPoint = isoUnproject(
        { x: touch.pageX, y: touch.pageY },
        { scale: currentScale, ...nextOffset },
      );
      if (!gridPoint) return;
      const worldX = gridPoint.col * TILE_SIZE;
      const worldY = gridPoint.row * TILE_SIZE;
      if (worldX < 0 || worldX >= MAP_WIDTH || worldY < 0 || worldY >= MAP_HEIGHT) return;
      const cell = { col: Math.floor(gridPoint.col), row: Math.floor(gridPoint.row) };
      setPlacementCell((current) =>
        current?.col === cell.col && current.row === cell.row ? current : cell,
      );
    }, 50);
    return () => clearInterval(timer);
  }, [gardenPlacementMode, overview]);
  const placementPreviewRect = placementCell
    ? gardenPlacementMode === 'building' && pendingBuildingKind
      ? isoFootprintRect(placementCell, pendingBuildingKind, layout)
      : gardenPlacementMode === 'stall' && movingStall
        ? isoWorldRect(
            placementCell.col * TILE_SIZE,
            placementCell.row * TILE_SIZE,
            STALL_FOOTPRINT.cols * TILE_SIZE,
            STALL_FOOTPRINT.rows * TILE_SIZE,
            layout,
          )
        : gardenPlacementMode === 'defense' && pendingDefenseKind === 'archerTower'
          ? isoFootprintRect(placementCell, 'archerTower', layout)
          : isoWorldRect(
              placementCell.col * TILE_SIZE,
              placementCell.row * TILE_SIZE,
              TILE_SIZE,
              TILE_SIZE,
              layout,
            )
    : null;
  const placementPreviewLeft = placementPreviewRect?.left ?? 0;
  const placementPreviewTop = placementPreviewRect?.top ?? 0;
  const placementPreviewWidth = placementPreviewRect?.width ?? TILE_SIZE * layout.scale;
  const placementPreviewHeight = placementPreviewRect?.height ?? TILE_SIZE * layout.scale;
  const placementConfirmWidth = gardenPlacementMode === 'fence' ? 152 : 104;
  const placementConfirmLeft =
    placementPreviewLeft + placementPreviewWidth + placementConfirmWidth + insets.right + 8 <
    width
      ? placementPreviewLeft + placementPreviewWidth + 4
      : placementPreviewLeft - placementConfirmWidth - 4;
  const placementConfirmTop = Math.max(
    insets.top + 4,
    Math.min(
      height - insets.bottom - 56,
      placementPreviewTop >= insets.top + 56
        ? placementPreviewTop - 52
        : placementPreviewTop + placementPreviewHeight + 4,
    ),
  );
  const cropGrowthIndicators = cropTimerNow === null
    ? []
    : Object.entries(plots).flatMap(([key, plot]) => {
        if (!plot.crop) return [];
        const [col, row] = key.split(',').map(Number);
        if (
          !Number.isInteger(col) ||
          !Number.isInteger(row) ||
          col < 0 ||
          col >= GARDEN_COLS ||
          row < 0 ||
          row >= GARDEN_ROWS
        ) {
          return [];
        }
        const growth = getCropGrowthProgress(plot, cropTimerNow);
        if (!growth) return [];
        return [{
          key,
          col,
          row,
          crop: plot.crop,
          isGolden: plot.isGolden === true,
          progress: growth.progress,
          needsWater: growth.needsWater,
        }];
      });
  const readyCropIndicators = cropGrowthIndicators.filter(
    ({ progress, needsWater }) => progress === 1 && !needsWater,
  );
  const selectedMarketCount = CROP_ORDER.reduce(
    (sum, crop) => sum + Math.min(marketQuantities[crop], harvests[crop]),
    0,
  ) + Math.min(marketGoldenCarrotQuantity, goldenCarrots);
  const selectedMarketCoins = CROP_ORDER.reduce(
    (sum, crop) =>
      sum + Math.min(marketQuantities[crop], harvests[crop]) * CROPS[crop].sellPrice,
    0,
  ) + Math.min(marketGoldenCarrotQuantity, goldenCarrots) * GOLDEN_CARROT_SELL_PRICE;
  const totalHarvested =
    CROP_ORDER.reduce((sum, crop) => sum + harvests[crop], 0) + goldenCarrots;

  return (
    <View style={styles.game}>
      <GardenCanvas
        scale={layout.scale}
        offsetX={layout.offsetX}
        offsetY={layout.offsetY}
        viewportWidth={width}
        viewportHeight={height}
        waterFrame={waterFrame}
        player={playerPosition}
        facing={facing}
        walkFrame={walkFrame}
        isMoving={isMoving}
        isWatering={isWatering}
        equippedOutfits={equippedOutfits}
        capybaraType={isGirlCapybara ? 'girl' : 'boy'}
        girlEquippedOutfits={girlEquippedOutfits}
        winterTheme={winterTheme}
        farmAccessVisible
        farmOwned={farmOwned}
        farmPurchaseHappy={farmPurchaseHappy}
        giftAvailable={winterTheme && dailyGiftReady}
        pendingFriendGiftCount={pendingFriendGiftCount}
        cropGrowthIndicators={cropGrowthIndicators}
        fertilizerSparklePlotKey={fertilizerSparklePlotKey}
        fertilizerSparkleFrame={waterFrame}
        plots={plots}
        gardenSoilTiles={gardenSoilTiles}
        placedGardenFences={placedGardenFences}
        placedDefenses={placedDefenses}
        placedBuildings={placedBuildings}
        removedObstacles={removedObstacles}
        expandedParcels={expandedParcels}
        rabbitCell={rabbitCell}
        stallPositions={stallPositions}
        movingStall={movingStall}
        dogAwake={dogStatus.isAwake}
        dogBarking={false}
        dogHappy={dogHappy}
      />
      {cropGrowthIndicators.map(({ key, col, row, crop, isGolden, progress, needsWater }) => (
        <View
          key={`crop-progress-accessibility-${key}`}
          pointerEvents="none"
          accessible
          accessibilityLabel={`${isGolden ? 'Golden Carrot' : CROPS[crop].label}: ${Math.round(progress * 100)}% grown${needsWater ? ', needs watering' : ''}`}
          style={[
            styles.cropProgressAccessibilityTarget,
            cellPosition(col, row),
          ]}
        />
      ))}
      {readyCropIndicators.map(({ key, col, row, crop, isGolden }) => (
        <View
          key={`crop-ready-${key}`}
          pointerEvents="none"
          accessible
          accessibilityLabel={`${isGolden ? 'Golden Carrot' : CROPS[crop].label} ready to harvest`}
          style={[
            styles.cropReadyLabel,
            {
              ...cellPosition(col, row),
              top: Math.max(0, cellPosition(col, row).top - 10 * layout.scale),
              height: 10 * layout.scale,
            },
          ]}
        >
          <Text style={[styles.cropReadyText, { fontSize: Math.max(6, 7 * layout.uiScale) }]}>
            READY
          </Text>
        </View>
      ))}
      {snowEnabled && <Snowfall width={width} height={height} />}
      {gardenPlacementMode && gardenPlacementMode !== 'shovel' ? (
        <View
          style={StyleSheet.absoluteFill}
          accessibilityLabel="Drag the garden item to choose a spot"
          {...(placementPanResponder?.panHandlers ?? {})}
        />
      ) : (
        <View
          style={StyleSheet.absoluteFill}
          accessibilityRole="button"
          accessibilityLabel="Move capybara or select a plot"
          accessibilityHint="Tap a walkable spot to move, tap a plot to walk beside and face it, or drag to look around the village."
          {...(cameraPanResponder?.panHandlers ?? {})}
        />
      )}
      {!farmActive && !farmOwned && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Talk to the mouse about buying the farm lot"
          accessibilityHint={`The farm lot costs ${FARM_LOT_PRICE.toLocaleString()} coins.`}
          onPress={() => {
            playSoundEffect('panel_open');
            setFarmDeedVisible(true);
          }}
          style={worldPosition(336, 96, 48, 48)}
        />
      )}
      {!farmActive && farmOwned && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Visit the farm lot"
          accessibilityHint="The capybara will walk to the farm entrance."
          disabled={farmEntryRequested || farmTransitioning}
          onPress={enterFarm}
          style={worldPosition(336, 72, 48, 48)}
        />
      )}
      {gardenPlacementMode === 'shovel' &&
        shovelTargets.map((target) => {
          const rect = isoWorldRect(
            target.bounds.minCol * TILE_SIZE,
            target.bounds.minRow * TILE_SIZE,
            (target.bounds.maxCol - target.bounds.minCol + 1) * TILE_SIZE,
            (target.bounds.maxRow - target.bounds.minRow + 1) * TILE_SIZE,
            layout,
          );
          const selected = shovelTarget === target.key;
          return (
            <Pressable
              key={target.key}
              accessibilityRole="button"
              accessibilityLabel={`Select the ${target.label.toLowerCase()} to remove`}
              accessibilityState={{ selected }}
              onPress={() => chooseShovelTarget(target)}
              style={[
                styles.shovelTarget,
                {
                  left: rect.left,
                  top: rect.top,
                  width: rect.width,
                  height: rect.height,
                  borderColor: selected ? '#267d38' : '#f2c14e',
                  backgroundColor: selected ? 'rgba(119, 206, 91, 0.45)' : 'rgba(242, 193, 78, 0.35)',
                },
              ]}
            >
              <Text style={styles.placementPreviewLabel}>{target.label}</Text>
            </Pressable>
          );
        })}
      {gardenPlacementMode && placementCell && (gardenPlacementMode !== 'shovel' || shovelTarget) && (
        <>
          {gardenPlacementMode !== 'shovel' && gardenPlacementMode !== 'stall' && gardenPlacementMode !== 'building' && (
          <View
            pointerEvents="none"
            style={[
              styles.placementCellHighlight,
              {
                left: placementPreviewLeft,
                top: placementPreviewTop,
                width: placementPreviewWidth,
                height: placementPreviewHeight,
                borderColor: placementIsValid ? '#267d38' : '#b23b32',
                backgroundColor: placementIsValid
                  ? 'rgba(119, 206, 91, 0.6)'
                  : 'rgba(226, 77, 62, 0.56)',
              },
            ]}
          >
            <Text style={styles.placementPreviewLabel}>
              {gardenPlacementMode === 'defense'
                ? pendingDefenseKind === 'archerTower'
                  ? 'TOWER'
                  : 'GUARD'
                : gardenPlacementMode === 'soil'
                  ? 'SOIL'
                  : fenceOrientation === 'horizontal'
                    ? '—'
                    : '|'}
            </Text>
          </View>
          )}
          {gardenPlacementMode === 'building' && placementPreviewRect && (
            <View
              pointerEvents="none"
              style={[
                styles.shovelTarget,
                {
                  left: placementPreviewLeft,
                  top: placementPreviewTop,
                  width: placementPreviewWidth,
                  height: placementPreviewHeight,
                  borderColor: placementIsValid ? '#267d38' : '#b23b32',
                  backgroundColor: placementIsValid
                    ? 'rgba(119, 206, 91, 0.45)'
                    : 'rgba(226, 77, 62, 0.45)',
                },
              ]}
            >
              <Text style={styles.placementPreviewLabel}>
                {buildingAtCell(placementCell, placedBuildings)
                  ? 'REMOVE'
                  : `${getBuildingDefinition(pendingBuildingKind ?? 'wall')?.size ?? 1}×${getBuildingDefinition(pendingBuildingKind ?? 'wall')?.size ?? 1}`}
              </Text>
            </View>
          )}
          {gardenPlacementMode === 'stall' && movingStall && (
            <View
              pointerEvents="none"
              style={[
                styles.shovelTarget,
                {
                  left: placementPreviewLeft,
                  top: placementPreviewTop,
                  width: placementPreviewWidth,
                  height: placementPreviewHeight,
                  borderColor: placementIsValid ? '#267d38' : '#b23b32',
                  backgroundColor: placementIsValid
                    ? 'rgba(119, 206, 91, 0.55)'
                    : 'rgba(226, 77, 62, 0.5)',
                },
              ]}
            >
              <Text style={styles.placementPreviewLabel}>
                {movingStall === 'market' ? 'Market' : 'Seed shop'}
              </Text>
            </View>
          )}
          <View
            style={[
              styles.placementConfirm,
              {
                width: placementConfirmWidth,
                left: Math.max(insets.left + 4, placementConfirmLeft),
                top: placementConfirmTop,
              },
            ]}
          >
            {gardenPlacementMode === 'fence' && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Rotate fence ${fenceOrientation === 'horizontal' ? 'vertical' : 'horizontal'}`}
                onPress={() => {
                  playSoundEffect('button_tap');
                  setFenceOrientation((orientation) =>
                    orientation === 'horizontal' ? 'vertical' : 'horizontal',
                  );
                }}
                style={styles.placementConfirmButton}
              >
                <Text style={styles.placementRotateText}>↻</Text>
              </Pressable>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                gardenPlacementMode === 'shovel'
                  ? 'Remove the selected item'
                  : gardenPlacementMode === 'stall'
                    ? 'Move the stall here'
                    : gardenPlacementMode === 'defense'
                      ? 'Place the defense here'
                      : gardenPlacementMode === 'building'
                        ? buildingAtCell(placementCell, placedBuildings)
                          ? 'Remove the building'
                          : `Place ${getBuildingDefinition(pendingBuildingKind ?? 'wall')?.label ?? 'building'}`
                        : `Place ${gardenPlacementMode === 'soil' ? 'soil tile' : 'fence segment'}`
              }
              accessibilityState={{ disabled: !placementIsValid }}
              disabled={!placementIsValid}
              onPress={() => placeGardenItemAt(placementCell)}
              style={[
                styles.placementConfirmButton,
                styles.placementConfirmOkay,
                !placementIsValid && styles.placementConfirmDisabled,
              ]}
            >
              <Text style={styles.placementConfirmOkayText}>✓</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel item placement"
              onPress={() => {
                setGardenPlacementMode(null);
                setMovingStall(null);
                setShovelTarget(null);
                setPendingBuildingKind(null);
                setPendingDefenseKind(null);
                setPlacementCell(null);
              }}
              style={[styles.placementConfirmButton, styles.placementConfirmCancel]}
            >
              <Text style={styles.placementConfirmCancelText}>✕</Text>
            </Pressable>
          </View>
        </>
      )}
      {winterTheme && dailyGiftReady && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Collect winter gift for ${DAILY_GIFT_REWARD.coins} coins`}
          onPress={() => {
            const claimed = claimDailyGift();
            playSoundEffect(claimed ? 'daily_reward' : 'error');
            showHint(
              claimed
                ? `Winter gift collected! +${DAILY_GIFT_REWARD.coins} coins and +${DAILY_GIFT_REWARD.gems} gem.`
                : 'Your daily gift is already collected.',
            );
          }}
          style={worldPosition(300, 192, 24, 24)}
        />
      )}
      {!gardenPlacementMode && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open the market"
          accessibilityHint="Sell harvested crops for coins."
          onPress={openMarket}
          onLongPress={() => startStallMove('market')}
          delayLongPress={400}
          style={marketStallHitbox}
        />
      )}
      {!gardenPlacementMode && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open the seed shop"
          accessibilityHint="Buy seeds for your garden."
          onPress={openSeedShop}
          onLongPress={() => startStallMove('seed')}
          delayLongPress={400}
          style={seedStallHitbox}
        />
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Talk to the duck about its request"
        onPress={() => openAnimalRequests('duck', 'wave_hello')}
        style={worldPosition(39, 88, 42, 42)}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Talk to the bunny about its request"
        onPress={() => openAnimalRequests('bunny', 'wave_hello')}
        style={worldPosition(rabbitCell.col * TILE_SIZE - 4, rabbitCell.row * TILE_SIZE - 4, 44, 44)}
      />
      {!gardenPlacementMode && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={overview ? 'Follow the capybara' : 'View the whole 44 by 44 village'}
          accessibilityHint={overview ? 'Return the camera to your capybara.' : 'Zoom out to see all 1,936 village tiles.'}
          onPress={() => {
            playSoundEffect('button_tap');
            const nextOverview = !overview;
            setOverview(nextOverview);
            if (!nextOverview) {
              setCamera(
                clampCameraCenter(
                  {
                    col: playerPositionRef.current.col + PLAYER_CENTER_OFFSET_TILES,
                    row: playerPositionRef.current.row + PLAYER_CENTER_OFFSET_TILES,
                  },
                  width,
                  height,
                  followScale,
                ),
              );
            }
          }}
          style={{
            position: 'absolute',
            right: insets.right + 10 * layout.uiScale,
            bottom: insets.bottom + 10 * layout.uiScale,
            minWidth: 44,
            minHeight: 44,
            paddingHorizontal: 10 * layout.uiScale,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 12,
            backgroundColor: 'rgba(255, 248, 233, 0.94)',
            borderWidth: 1,
            borderColor: '#7a5a34',
          }}
        >
          <Text style={{ fontSize: 11 * topHudScale, fontWeight: '700', color: '#573722' }}>
            {overview ? 'Follow Capy' : '44×44 Village'}
          </Text>
        </Pressable>
      )}

      <View
        pointerEvents="none"
        style={[
          styles.levelHud,
          {
            left: insets.left + topHudMargin,
            top: insets.top + topHudMargin,
            width: 122 * topHudScale,
            height: 42 * topHudScale,
          },
          {
            paddingHorizontal: 3 * topHudScale,
          },
        ]}
      >
        <PixelIcon
          source={require('./assets_new/ui/level_card.png')}
          style={StyleSheet.absoluteFill}
          width={122 * topHudScale}
          height={42 * topHudScale}
        />
        <View
          style={[
            styles.levelBadge,
            {
              width: 23 * topHudScale,
              height: 23 * topHudScale,
              borderRadius: 12 * topHudScale,
              borderWidth: 2 * topHudScale,
            },
          ]}
        >
          <CapybaraPortrait size={17 * topHudScale} />
        </View>
        <View style={[styles.levelDetails, { marginLeft: 5 * topHudScale, gap: topHudScale }]}>
          <Text style={[styles.levelLabel, { fontSize: 9 * topHudScale, lineHeight: 10 * topHudScale }]}>Lv. {level}</Text>
          <XpProgressBar
            width={88 * topHudScale}
            height={13.5 * topHudScale}
            progress={Math.min(1, xp / xpLimit)}
            label={`${xp} / ${xpLimit} XP`}
            fontSize={6 * topHudScale}
            lineHeight={8 * topHudScale}
          />
        </View>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          dailyGiftReady ? 'Open daily rewards; gift ready to claim' : 'Open daily rewards'
        }
        onPress={() => changePanel('daily')}
        style={[
          styles.requestButton,
          {
            position: 'absolute',
            left: insets.left + margin,
            top: insets.top + margin + 46 * layout.uiScale,
            width: 62 * layout.uiScale,
            height: Math.max(36, 22 * layout.uiScale),
          },
        ]}
      >
        <Text style={[styles.requestButtonText, { fontSize: 8 * layout.uiScale }]}>Daily</Text>
        {dailyGiftReady && (
          <View
            pointerEvents="none"
            style={[
              styles.notificationDot,
              {
                width: 10 * layout.uiScale,
                height: 10 * layout.uiScale,
                borderRadius: 5 * layout.uiScale,
                borderWidth: Math.max(1, layout.uiScale),
              },
            ]}
          />
        )}
      </Pressable>

      <View
        style={[
          styles.topRightHud,
          { top: insets.top + topHudMargin, right: insets.right + topHudMargin, gap: 4 * topHudScale },
        ]}
      >
        <View style={[styles.currencyPill, { width: 62 * topHudScale, height: 22 * topHudScale, gap: 3 * topHudScale, paddingHorizontal: 5 * topHudScale }]}>
          <PixelIcon source={require('./assets_new/ui/currency_pill.png')} style={StyleSheet.absoluteFill} width={62 * topHudScale} height={22 * topHudScale} />
          <PixelIcon source={require('./assets_new/items/coin.png')} size={hudIconSize} style={{ width: hudIconSize, height: hudIconSize }} />
          <Text style={[styles.currencyText, { fontSize: hudTextSize }]}>{coins.toLocaleString()}</Text>
        </View>
        <View style={[styles.currencyPill, { width: 62 * topHudScale, height: 22 * topHudScale, gap: 3 * topHudScale, paddingHorizontal: 5 * topHudScale }]}>
          <PixelIcon source={require('./assets_new/ui/currency_pill.png')} style={StyleSheet.absoluteFill} width={62 * topHudScale} height={22 * topHudScale} />
          <PixelIcon source={require('./assets_new/items/gem.png')} size={hudIconSize} style={{ width: hudIconSize, height: hudIconSize }} />
          <Text style={[styles.currencyText, { fontSize: hudTextSize }]}>{gems}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            animalRequestReady
              ? 'Open animal requests; request ready'
              : 'Open animal requests'
          }
          onPress={() => openAnimalRequests('bunny', 'animal_request')}
          style={[
            styles.requestButton,
            { width: 58 * topHudScale, height: Math.max(36, 22 * topHudScale) },
          ]}
        >
          <Text style={[styles.requestButtonText, { fontSize: 8 * topHudScale }]}>Requests</Text>
          {animalRequestReady && (
            <View
              pointerEvents="none"
              style={[
                styles.notificationDot,
                {
                  width: 10 * topHudScale,
                  height: 10 * topHudScale,
                  borderRadius: 5 * topHudScale,
                  borderWidth: Math.max(1, topHudScale),
                },
              ]}
            />
          )}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open raid and defenses"
          onPress={() => { playSoundEffect('button_tap'); setRaidPanelOpen(true); }}
          style={{ width: settingsSize, height: settingsSize }}
        >
          <PixelIcon source={require('./assets_new/defenses/shop/action_raid.png')} size={settingsSize} style={{ width: settingsSize, height: settingsSize }} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open Fireworks Night"
          onPress={onOpenEvents}
          style={{ width: settingsSize, height: settingsSize }}
        >
          <PixelIcon source={require('./assets_new/ui/action_events.png')} size={settingsSize} style={{ width: settingsSize, height: settingsSize }} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open settings"
          onPress={() => changePanel('settings')}
          style={{ width: settingsSize, height: settingsSize }}
        >
          <PixelIcon source={require('./assets_new/ui/action_settings.png')} size={settingsSize} style={{ width: settingsSize, height: settingsSize }} />
        </Pressable>
      </View>
      {!gardenPlacementMode && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open Friends"
          onPress={() => changePanel('friends')}
          style={[
            styles.friendsHudButton,
            {
              left: insets.left + margin,
              top: insets.top + margin + 46 * layout.uiScale + Math.max(36, 22 * layout.uiScale) + 6 * layout.uiScale,
              width: friendsHudSize,
              height: friendsHudSize,
              borderRadius: friendsHudSize / 2,
            },
          ]}
        >
          <Image
            source={require('./assets_new/social/buttons/friends.png')}
            style={[
              styles.friendsHudIcon,
              {
                width: Math.min(36, friendsHudSize * 0.65),
                height: Math.min(36, friendsHudSize * 0.65),
              },
            ]}
          />
        </Pressable>
      )}

      {!gardenPlacementMode && (
        <>
        <View
          style={[
            styles.actionStack,
            {
              right: insets.right + margin,
              bottom: insets.bottom + margin,
              gap: controlGap,
            },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Feed guard dog; currently ${dogStatus.isAwake ? 'awake' : 'asleep'}, ${dogStatus.freeFeedAvailable ? 'first bone today is free' : 'costs 100 coins'}`}
            disabled={dogFeedBusy}
            onPress={() => void feedGuardDog()}
            style={[styles.feedDogButton, { width: controlSize, minHeight: controlSize + 11 }]}
          >
            <Image
              source={DOG_ART.feed}
              style={{ width: controlSize, height: controlSize }}
              resizeMode="contain"
            />
            <Text style={[styles.feedDogCost, { fontSize: 7 * layout.uiScale }]}>
              {dogStatus.freeFeedAvailable ? 'FREE' : '100 coins'}
            </Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Water the facing plot" onPress={water} style={{ width: controlSize, height: controlSize }}>
            <PixelIcon source={require('./assets_new/ui/action_water.png')} size={controlSize} style={{ width: controlSize, height: controlSize }} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Use ${FERTILIZERS[selectedFertilizer].label}; ${fertilizerInventory[selectedFertilizer]} available`}
            onPress={fertilize}
            style={{ width: controlSize, height: controlSize }}
          >
            <PixelIcon
              source={require('./assets_new/fertilizer/ui/btn_fertilize.png')}
              size={controlSize}
              style={{ width: controlSize, height: controlSize }}
            />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`Plant ${CROPS[selectedSeed].label} or harvest`} onPress={useHand} style={{ width: controlSize, height: controlSize }}>
            <PixelIcon source={require('./assets_new/ui/action_hand.png')} size={controlSize} style={{ width: controlSize, height: controlSize }} />
          </Pressable>
        </View>
        <View
          style={[
            styles.actionStack,
            {
              left: insets.left + margin,
              top: friendsBottomY + controlGap,
              gap: controlGap,
            },
          ]}
        >
          <Pressable accessibilityRole="button" accessibilityLabel="Open crew hall" onPress={() => { playSoundEffect('button_tap'); setCrewPanelInitialView('hall'); setCrewPanelOpen(true); }} style={{ width: controlSize, height: controlSize }}>
            <PixelIcon source={require('./assets_new/capy_crew/button/btn_crew_hall.png')} size={controlSize} style={{ width: controlSize, height: controlSize }} />
          </Pressable>
        </View>
        <View
          style={[
            styles.actionStack,
            {
              left: insets.left + margin,
              top: leftToolTop,
              gap: controlGap,
            },
          ]}
        >
          <Pressable accessibilityRole="button" accessibilityLabel="Use the shovel on the facing tile to clear an obstacle" onPress={startShovelMode} style={{ width: controlSize, height: controlSize }}>
            <PixelIcon source={require('./assets_new/ui/action_shovel.png')} size={controlSize} style={{ width: controlSize, height: controlSize }} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Open inventory" onPress={() => changePanel('inventory')} style={{ width: controlSize, height: controlSize }}>
            <PixelIcon source={require('./assets_new/ui/action_bag.png')} size={controlSize} style={{ width: controlSize, height: controlSize }} />
          </Pressable>
        </View>
        </>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Walk Cappy into the house"
        onPress={walkToHouse}
        style={worldPosition(287, 36, 36, 35)}
      />
      {!gardenPlacementMode && (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              pendingFriendGiftCount > 0
                ? `Open mailbox, ${pendingFriendGiftCount} gifts waiting`
                : 'Open mailbox'
            }
            onPress={() => changePanel('mail')}
            style={mailboxHitbox}
          />
          {pendingFriendGiftCount > 0 && (
            <View
              pointerEvents="none"
              style={[
                styles.mailboxGiftDot,
                {
                  left: mailboxHitbox.left + mailboxHitbox.width - 5 * layout.uiScale,
                  top: mailboxHitbox.top - 4 * layout.uiScale,
                  width: 12 * layout.uiScale,
                  height: 12 * layout.uiScale,
                  borderRadius: 6 * layout.uiScale,
                  borderWidth: 2 * layout.uiScale,
                },
              ]}
            />
          )}
        </>
      )}

      {hint !== '' && (
        <View
          pointerEvents="none"
          style={[
            styles.hintBox,
            {
              left: width / 2 - 92 * layout.uiScale,
              bottom: insets.bottom + margin + 8 * layout.uiScale,
              width: 184 * layout.uiScale,
              minHeight: 20 * layout.uiScale,
            },
          ]}
        >
          <Text style={[styles.hintText, { fontSize: 8 * layout.uiScale }]}>{hint}</Text>
        </View>
      )}

      {dogNotices.length > 0 && (
        <View
          style={[
            styles.dogNoticeBox,
            {
              top: insets.top + 54 * topHudScale,
              width: Math.min(width - insets.left - insets.right - 24, 300 * layout.uiScale),
            },
          ]}
        >
          <Text style={[styles.dogNoticeText, { fontSize: 9 * layout.uiScale }]}>
            {dogNotices
              .map(
                (notice) =>
                  `${notice.visitorNickname} enjoyed your ripe ${CROPS[notice.crop].label.toLowerCase()}!`,
              )
              .join(' ')}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss crop collection notices"
            disabled={dogNoticesBusy}
            onPress={() => void dismissDogNotices()}
            style={styles.dogNoticeDismiss}
          >
            <Text style={[styles.dogNoticeDismissText, { fontSize: 8 * layout.uiScale }]}>
              {dogNoticesBusy ? '...' : 'Got it'}
            </Text>
          </Pressable>
        </View>
      )}

      {gardenPlacementMode && (
        <View
          style={[
            styles.placementBanner,
            {
              top: insets.top + topHudMargin + 48 * topHudScale,
              width: 230 * layout.uiScale,
              left: width / 2 - 115 * layout.uiScale,
            },
          ]}
        >
          <Text style={[styles.placementPrompt, { fontSize: 8 * layout.uiScale }]}>
            {gardenPlacementMode === 'shovel'
              ? shovelTarget
                ? 'Tap ✓ to clear it · ✕ cancel'
                : 'Tap something to remove it'
              : placementIsValid
                ? 'Drag to move · ✓ place · ✕ cancel'
                : 'Red preview is blocked. Drag to another spot.'}
          </Text>
        </View>
      )}

      {gardenPlacementMode === 'shovel' && !shovelTarget && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close shovel"
          onPress={() => {
            setGardenPlacementMode(null);
            setShovelTarget(null);
            setPlacementCell(null);
          }}
          style={[
            styles.placementConfirmButton,
            styles.placementConfirmCancel,
            {
              position: 'absolute',
              zIndex: 21,
              top: insets.top + topHudMargin + 48 * topHudScale,
              left: width / 2 + 118 * layout.uiScale,
            },
          ]}
        >
          <Text style={styles.placementConfirmCancelText}>✕</Text>
        </Pressable>
      )}

      <PanelOverlay visible={panel !== null} onRequestClose={() => changePanel(null)}>
        <View style={styles.scrim}>
          <View style={[styles.panel, panel === 'market' && styles.marketPanel, { width: panelWidth }]}>
            {panel === 'market' && (
              <Image
                pointerEvents="none"
                source={require('./assets_new/market/ui/sale_panel.png')}
                style={styles.marketPanelArt}
                resizeMode="stretch"
              />
            )}
            <View style={[styles.panelHeader, panel === 'market' && styles.marketPanelHeader]}>
              <Text style={[styles.panelTitle, panel === 'market' && styles.marketPanelTitle]}>
                {panel === 'inventory'
                  ? 'Inventory'
                  : panel === 'market'
                    ? 'Garden Market'
                  : panel === 'shop' && shopTab === 'wardrobe'
                    ? 'Wardrobe Shop'
                    : panel === 'shop'
                        ? shopTab === 'seeds'
                          ? 'Seed Shop'
                          : 'Garden Shop'
                      : panel === 'requests'
                        ? 'Animal Requests'
                        : panel === 'daily'
                          ? 'Daily Rewards'
                          : panel === 'friends'
                            ? 'Friends'
                              : panel === 'mail'
                                ? 'Mailbox'
                          : 'Settings'}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close panel"
                onPress={() => changePanel(null)}
                style={[styles.closeButton, panel === 'market' && styles.marketCloseButton]}
              >
                <PixelIcon source={require('./assets_new/ui/btn_close.png')} size={30} style={{ width: 30, height: 30 }} />
              </Pressable>
            </View>

            {panel === 'shop' && (
              <View style={styles.shopTabs}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: shopTab === 'seeds' }}
                  onPress={() => {
                    playSoundEffect('button_tap');
                    setShopTab('seeds');
                  }}
                  style={[styles.shopTab, shopTab === 'seeds' && styles.activeShopTab]}
                >
                  <Text style={styles.shopTabText}>Seeds & Crops</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: shopTab === 'garden' }}
                  onPress={() => {
                    playSoundEffect('button_tap');
                    setShopTab('garden');
                  }}
                  style={[styles.shopTab, shopTab === 'garden' && styles.activeShopTab]}
                >
                  <Text style={styles.shopTabText}>Garden</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: shopTab === 'wardrobe' }}
                  onPress={() => {
                    playSoundEffect('button_tap');
                    setShopTab('wardrobe');
                  }}
                  style={[styles.shopTab, shopTab === 'wardrobe' && styles.activeShopTab]}
                >
                  <Text style={styles.shopTabText}>Wardrobe</Text>
                </Pressable>
              </View>
            )}

            <ScrollView
              keyboardShouldPersistTaps="handled"
              style={{ maxHeight: height * 0.76, width: '100%' }}
              contentContainerStyle={[
                styles.panelContent,
                panel === 'market' && styles.marketPanelContent,
              ]}
              showsVerticalScrollIndicator={false}
            >
            {panel === 'market' && (
              <View style={styles.marketContent}>
                <View style={styles.marketBanner}>
                  <Image
                    source={
                      marketCatHappy
                        ? require('./assets_new/market/merchant/cat_happy.png')
                        : require('./assets_new/market/merchant/cat_idle_1.png')
                    }
                    style={styles.marketCat}
                    resizeMode="contain"
                  />
                  <View style={styles.marketBannerCopy}>
                    <Text style={styles.marketBannerTitle}>
                      {marketCatHappy ? 'Thanks for selling!' : 'Fresh from your garden'}
                    </Text>
                    <Text style={styles.marketBannerBalance}>{coins.toLocaleString()} coins</Text>
                  </View>
                  <Image
                    source={require('./assets_new/market/ui/coin_stack.png')}
                    style={styles.marketCoinStack}
                    resizeMode="contain"
                  />
                </View>
                <Text style={styles.marketInstruction}>
                  {totalHarvested === 0
                    ? 'Harvest ripe crops to sell them here.'
                    : 'Choose harvested crops to sell. Seeds are never sold.'}
                </Text>
                {CROP_ORDER.map((crop) => {
                  const selected = Math.min(marketQuantities[crop], harvests[crop]);
                  return (
                    <View key={crop} style={styles.marketRow}>
                      <PixelIcon source={CROP_ART[crop].ripe} style={styles.marketCropArt} />
                      <View style={styles.marketCropCopy}>
                        <Text style={styles.marketCropName}>{CROPS[crop].label}</Text>
                        <Text style={styles.marketCropDetail}>
                          {CROPS[crop].sellPrice} coins each · Have {harvests[crop]}
                        </Text>
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Sell one less ${CROPS[crop].label}`}
                        accessibilityState={{ disabled: selected === 0 }}
                        disabled={selected === 0}
                        onPress={() => adjustMarketQuantity(crop, -1)}
                        style={[styles.marketQuantityButton, selected === 0 && styles.disabledButton]}
                      >
                        <Image
                          source={require('./assets_new/market/ui/btn_minus.png')}
                          style={styles.marketQuantityIcon}
                          resizeMode="contain"
                        />
                      </Pressable>
                      <Text style={styles.marketQuantity}>{selected}</Text>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Sell one more ${CROPS[crop].label}`}
                        accessibilityState={{ disabled: selected >= harvests[crop] }}
                        disabled={selected >= harvests[crop]}
                        onPress={() => adjustMarketQuantity(crop, 1)}
                        style={[
                          styles.marketQuantityButton,
                          selected >= harvests[crop] && styles.disabledButton,
                        ]}
                      >
                        <Image
                          source={require('./assets_new/market/ui/btn_plus.png')}
                          style={styles.marketQuantityIcon}
                          resizeMode="contain"
                        />
                      </Pressable>
                    </View>
                  );
                })}
                <View style={styles.marketRow}>
                  <PixelIcon source={GOLDEN_CARROT_ART.item} style={styles.marketCropArt} />
                  <View style={styles.marketCropCopy}>
                    <Text style={styles.marketCropName}>Golden Carrot</Text>
                    <Text style={styles.marketCropDetail}>
                      {GOLDEN_CARROT_SELL_PRICE} coins each · Have {goldenCarrots}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Sell one less Golden Carrot"
                    accessibilityState={{ disabled: marketGoldenCarrotQuantity === 0 }}
                    disabled={marketGoldenCarrotQuantity === 0}
                    onPress={() => adjustMarketGoldenCarrotQuantity(-1)}
                    style={[
                      styles.marketQuantityButton,
                      marketGoldenCarrotQuantity === 0 && styles.disabledButton,
                    ]}
                  >
                    <Image
                      source={require('./assets_new/market/ui/btn_minus.png')}
                      style={styles.marketQuantityIcon}
                      resizeMode="contain"
                    />
                  </Pressable>
                  <Text style={styles.marketQuantity}>
                    {Math.min(marketGoldenCarrotQuantity, goldenCarrots)}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Sell one more Golden Carrot"
                    accessibilityState={{
                      disabled: marketGoldenCarrotQuantity >= goldenCarrots,
                    }}
                    disabled={marketGoldenCarrotQuantity >= goldenCarrots}
                    onPress={() => adjustMarketGoldenCarrotQuantity(1)}
                    style={[
                      styles.marketQuantityButton,
                      marketGoldenCarrotQuantity >= goldenCarrots && styles.disabledButton,
                    ]}
                  >
                    <Image
                      source={require('./assets_new/market/ui/btn_plus.png')}
                      style={styles.marketQuantityIcon}
                      resizeMode="contain"
                    />
                  </Pressable>
                </View>
                <Text style={styles.marketSelectionTotal}>
                  Selected: {selectedMarketCount} · {selectedMarketCoins} coins
                </Text>
                <View style={styles.marketActions}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Sell ${selectedMarketCount} selected item${selectedMarketCount === 1 ? '' : 's'} for ${selectedMarketCoins} coins`}
                    accessibilityState={{ disabled: selectedMarketCount === 0 }}
                    disabled={selectedMarketCount === 0}
                    onPress={() =>
                      completeMarketSale(marketQuantities, marketGoldenCarrotQuantity)
                    }
                    style={[styles.marketSellButton, selectedMarketCount === 0 && styles.disabledButton]}
                  >
                    <Image
                      source={require('./assets_new/market/ui/btn_sell.png')}
                      style={styles.marketSellArt}
                      resizeMode="stretch"
                    />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Sell all ${totalHarvested} harvested items`}
                    accessibilityState={{ disabled: totalHarvested === 0 }}
                    disabled={totalHarvested === 0}
                    onPress={confirmSellAll}
                    style={[
                      styles.marketSellButton,
                      totalHarvested === 0 && styles.disabledButton,
                    ]}
                  >
                    <Image
                      source={require('./assets_new/market/ui/btn_sell_all.png')}
                      style={styles.marketSellAllArt}
                      resizeMode="stretch"
                    />
                  </Pressable>
                </View>
                {marketSaleAnimation > 0 && (
                  <Animated.Image
                    pointerEvents="none"
                    source={require('./assets_new/market/ui/coin_fly.png')}
                    style={[
                      styles.marketFlyingCoin,
                      {
                        opacity: marketCoinProgress.interpolate({
                          inputRange: [0, 0.8, 1],
                          outputRange: [1, 1, 0],
                        }),
                        transform: [
                          {
                            translateX: marketCoinProgress.interpolate({
                              inputRange: [0, 1],
                              outputRange: [0, Math.max(0, panelWidth - 112)],
                            }),
                          },
                          {
                            translateY: marketCoinProgress.interpolate({
                              inputRange: [0, 1],
                              outputRange: [188, 0],
                            }),
                          },
                          {
                            scale: marketCoinProgress.interpolate({
                              inputRange: [0, 1],
                              outputRange: [0.8, 0.45],
                            }),
                          },
                        ],
                      },
                    ]}
                  />
                )}
              </View>
            )}
            {panel === 'daily' && (
              <>
                <Text style={styles.panelIntro}>
                  A free gift and three little goals each day. No streaks and no penalty for missed days.
                </Text>
                <View style={styles.dailyGiftCard}>
                  <View style={styles.dailyGiftCopy}>
                    <Text style={styles.shopName}>Free daily gift</Text>
                    <Text style={styles.shopDetail}>
                      {DAILY_GIFT_REWARD.coins} coins + {DAILY_GIFT_REWARD.gems} gem
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={daily.giftClaimed ? 'Daily gift collected' : 'Claim free daily gift'}
                    accessibilityState={{ disabled: daily.giftClaimed }}
                    disabled={daily.giftClaimed}
                    onPress={() => {
                      const claimed = claimDailyGift();
                      playSoundEffect(claimed ? 'daily_reward' : 'error');
                      showHint(claimed ? 'Daily gift collected!' : 'Your gift is already collected today.');
                    }}
                    style={[styles.careActionButton, daily.giftClaimed && styles.disabledButton]}
                  >
                    <Text style={styles.careActionText}>
                      {daily.giftClaimed ? 'Collected' : 'Claim gift'}
                    </Text>
                  </Pressable>
                </View>

                <Text style={styles.sectionLabel}>Daily tasks</Text>
                {DAILY_TASK_IDS.map((taskId) => {
                  const task = DAILY_TASKS[taskId];
                  const progress = Math.min(task.goal, daily.taskProgress[taskId]);
                  const completed = progress >= task.goal;
                  return (
                    <View key={taskId} style={styles.dailyTaskRow}>
                      <View style={styles.dailyTaskCopy}>
                        <Text style={styles.shopName}>{task.label}</Text>
                        <Text style={styles.shopDetail}>{progress} / {task.goal}</Text>
                        <View style={styles.dailyTaskTrack}>
                          <View
                            style={[
                              styles.dailyTaskFill,
                              { width: `${(progress / task.goal) * 100}%` },
                            ]}
                          />
                        </View>
                      </View>
                      <View style={styles.dailyTaskReward}>
                        <Text style={styles.dailyTaskGems}>+{task.gems} gems</Text>
                        <Text style={styles.dailyTaskStatus}>
                          {completed ? 'Complete' : 'In progress'}
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </>
            )}

            {panel === 'inventory' && (
              <>
                <Text style={styles.sectionLabel}>Seeds · tap one to select</Text>
                <View style={styles.cardRow}>
                  {CROP_ORDER.map((crop) => (
                    <Pressable
                      key={crop}
                      disabled={CROPS[crop].unlockLevel > level || seeds[crop] === 0}
                      onPress={() => {
                        playSoundEffect('button_tap');
                        selectSeed(crop);
                        showHint(`${CROPS[crop].label} selected.`);
                      }}
                      style={[
                        styles.itemCard,
                        selectedSeed === crop && styles.selectedItemCard,
                        CROPS[crop].unlockLevel > level && styles.lockedCard,
                      ]}
                    >
                      <PixelIcon source={CROP_ART[crop].seed} style={styles.itemArt} />
                      <Text style={styles.itemCount}>×{seeds[crop]}</Text>
                      <Text style={styles.itemName}>{CROPS[crop].label}</Text>
                      {CROPS[crop].unlockLevel > level && <Text style={styles.lockedLabel}>Lv. {CROPS[crop].unlockLevel}</Text>}
                    </Pressable>
                  ))}
                </View>
                <Text style={styles.sectionLabel}>Fertilizer · tap one to select</Text>
                <View style={styles.cardRow}>
                  {(['basic', 'super'] as const).map((fertilizer) => {
                    const locked = FERTILIZERS[fertilizer].unlockLevel > level;
                    return (
                      <Pressable
                        key={fertilizer}
                        disabled={locked}
                        onPress={() => {
                          setSelectedFertilizer(fertilizer);
                          playSoundEffect('button_tap');
                          showHint(`${FERTILIZERS[fertilizer].label} selected.`);
                        }}
                        style={[
                          styles.itemCard,
                          selectedFertilizer === fertilizer && styles.selectedItemCard,
                          locked && styles.lockedCard,
                        ]}
                      >
                        <PixelIcon
                          source={
                            fertilizer === 'super'
                              ? require('./assets_new/fertilizer/items/fertilizer_super.png')
                              : require('./assets_new/fertilizer/items/fertilizer_basic.png')
                          }
                          style={styles.itemArt}
                        />
                        <Text style={styles.itemCount}>
                          ×{fertilizerInventory[fertilizer]}
                        </Text>
                        <Text style={styles.itemName}>
                          {fertilizer === 'super' ? 'Super' : 'Basic'}
                        </Text>
                        {locked && <Text style={styles.lockedLabel}>Lv. 3</Text>}
                      </Pressable>
                    );
                  })}
                </View>
                <Text style={styles.sectionLabel}>Harvest</Text>
                <View style={styles.cardRow}>
                  {CROP_ORDER.map((crop) => (
                    <View key={crop} style={styles.itemCard}>
                      <PixelIcon source={CROP_ART[crop].ripe} style={styles.itemArt} />
                      <Text style={styles.itemCount}>×{harvests[crop]}</Text>
                      <Text style={styles.itemName}>{CROPS[crop].label}</Text>
                    </View>
                  ))}
                  <View style={styles.itemCard}>
                    <PixelIcon source={GOLDEN_CARROT_ART.item} style={styles.itemArt} />
                    <Text style={styles.itemCount}>×{goldenCarrots}</Text>
                    <Text style={styles.itemName}>Golden Carrot</Text>
                  </View>
                </View>
                <Text style={styles.sectionLabel}>Farm fruit</Text>
                <View style={styles.cardRow}>
                  {FARM_FRUIT_ITEMS.map((fruit) => (
                    <View
                      key={fruit.type}
                      accessibilityLabel={`${fruit.label}: ${farmFruitInventory[fruit.type]} in inventory`}
                      style={styles.itemCard}
                    >
                      <PixelIcon source={fruit.image} style={styles.itemArt} />
                      <Text style={styles.itemCount}>×{farmFruitInventory[fruit.type]}</Text>
                      <Text style={styles.itemName}>{fruit.label}</Text>
                    </View>
                  ))}
                </View>
                <Text style={styles.inventoryFootnote}>Selected seed: {CROPS[selectedSeed].seedLabel}</Text>
              </>
            )}

            {panel === 'shop' && shopTab === 'wardrobe' && (
              <>
                <View style={styles.wardrobePreview}>
                  <Canvas style={styles.wardrobePreviewCanvas}>
                    <CharacterLayer
                      source={
                        isGirlCapybara
                          ? GIRL_WARDROBE_BODY_ASSETS.walk_2
                          : WARDROBE_BODY_ASSETS.walk_2
                      }
                      x={0}
                      y={0}
                      width={96}
                      height={96}
                      flipX={false}
                    />
                    {previewOutfitLayers.map((source, index) => (
                      <CharacterLayer
                        key={`preview-${index}-${selectedOutfit?.id ?? 'equipped'}`}
                        source={source}
                        x={0}
                        y={0}
                        width={96}
                        height={96}
                        flipX={false}
                      />
                    ))}
                  </Canvas>
                  <View style={styles.wardrobePreviewCopy}>
                    <Text style={styles.shopName}>
                      {isGirlCapybara ? 'Girl capybara · side view' : 'Side-view preview'}
                    </Text>
                    <Text style={styles.shopDetail}>
                      {selectedOutfit
                        ? `${outfitLabel(selectedOutfit.id)} · ${selectedOutfit.slot}`
                        : 'Select an item to try it on'}
                    </Text>
                    <Text style={styles.shopDetail}>Your equipped look appears throughout the garden.</Text>
                    <View style={styles.wardrobeBalance}>
                      <PixelIcon
                        source={require('./assets_new/items/coin.png')}
                        size={14}
                        style={{ width: 14, height: 14 }}
                      />
                      <Text style={styles.wardrobeBalanceText}>{coins.toLocaleString()} coins</Text>
                    </View>
                  </View>
                </View>
                <Text style={styles.sectionLabel}>
                  {isGirlCapybara ? 'Girl capybara clothing & accessories' : 'Clothing & accessories'}
                </Text>
                {activeWardrobeItems.map((item) => {
                  const owned = isGirlCapybara
                    ? girlOwnedOutfits.includes(item.id)
                    : ownedOutfits.includes(item.id);
                  const equipped = isGirlCapybara
                    ? GIRL_WARDROBE_SLOTS.some(
                        (slot) => slot === item.slot && girlEquippedOutfits[slot] === item.id,
                      )
                    : WARDROBE_SLOTS.some(
                        (slot) => slot === item.slot && equippedOutfits[slot] === item.id,
                      );
                  const insufficientCoins = !owned && coins < item.price;
                  return (
                    <View key={item.id} style={styles.wardrobeRow}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Preview ${outfitLabel(item.id)}`}
                        accessibilityState={{ selected: selectedWardrobeItem === item.id }}
                        onPress={() => {
                          playSoundEffect('button_tap');
                          setSelectedWardrobeItem(item.id);
                        }}
                        style={[
                          styles.wardrobeItemSelector,
                          selectedWardrobeItem === item.id && styles.selectedWardrobeItem,
                        ]}
                      >
                        <Image
                          source={
                            isGirlCapybara
                              ? GIRL_WARDROBE_ICON_ASSETS[item.id]
                              : WARDROBE_ICON_ASSETS[item.id]
                          }
                          style={styles.wardrobeIcon}
                          resizeMode="contain"
                        />
                        <View style={styles.wardrobeItemCopy}>
                          <Text style={styles.shopName}>{outfitLabel(item.id)}</Text>
                          <Text style={styles.shopDetail}>
                            {item.slot} · {item.price} {item.currency}
                          </Text>
                        </View>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={
                          !owned
                            ? `Buy ${outfitLabel(item.id)} for ${item.price} coins`
                            : equipped
                              ? `Remove ${outfitLabel(item.id)}`
                              : `Equip ${outfitLabel(item.id)}`
                        }
                        accessibilityState={{ disabled: insufficientCoins }}
                        disabled={insufficientCoins}
                        onPress={() => handleWardrobeAction(item.id)}
                        style={[
                          styles.wardrobeAction,
                          insufficientCoins && styles.disabledButton,
                          equipped && styles.equippedAction,
                        ]}
                      >
                        <Text style={styles.wardrobeActionText}>
                          {!owned ? 'Buy' : equipped ? 'Remove' : 'Equip'}
                        </Text>
                      </Pressable>
                    </View>
                  );
                })}
              </>
            )}

            {panel === 'shop' && shopTab === 'garden' && (
              <>
                <Text style={styles.sectionLabel}>Garden building</Text>
                <Text style={styles.panelIntro}>
                  Buy a tile, then choose an empty grass spot. Paths, plots, and scenery are kept clear.
                </Text>
                {gardenShopItems.map((item) => (
                  <View key={item.mode} style={styles.gardenShopCard}>
                    <View style={styles.gardenShopItem}>
                      <PixelIcon source={item.icon} style={styles.gardenShopArt} />
                      <View style={styles.shopCopy}>
                        <Text style={styles.shopName}>{item.label}</Text>
                        <Text style={styles.shopDetail}>{item.description}</Text>
                        <Text style={styles.shopDetail}>
                          {item.price} coins · In bag: {item.inventory}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.gardenShopActions}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Buy ${item.label} for ${item.price} coins`}
                        accessibilityState={{ disabled: coins < item.price }}
                        disabled={coins < item.price}
                        onPress={() => buyGardenItem(item.mode)}
                        style={[
                          styles.gardenShopAction,
                          coins < item.price && styles.disabledButton,
                        ]}
                      >
                        <Text style={styles.gardenShopActionText}>Buy</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Place ${item.label}; ${item.inventory} in bag`}
                        accessibilityState={{ disabled: item.inventory === 0 }}
                        disabled={item.inventory === 0}
                        onPress={() => startGardenPlacement(item.mode)}
                        style={[
                          styles.gardenShopAction,
                          item.inventory === 0 && styles.disabledButton,
                        ]}
                      >
                        <Text style={styles.gardenShopActionText}>Place</Text>
                      </Pressable>
                    </View>
                  </View>
                ))}
                <Text style={styles.sectionLabel}>Common building footprints</Text>
                <Text style={styles.panelIntro}>
                  Build on the 44×44 isometric grid. {COMMON_BUILDINGS.length} elements use the
                  common Clash-style footprints; paths, plots, and scenery stay clear.
                </Text>
                {([4, 3, 2, 1] as const).map((size) => (
                  <View key={`building-group-${size}`}>
                    <Text style={styles.shopName}>
                      {size}×{size} · {size * size} tiles
                    </Text>
                    {COMMON_BUILDING_FOOTPRINTS[size].map((id) => {
                      const building = getBuildingDefinition(id);
                      if (!building) return null;
                      return (
                        <View key={building.id} style={styles.gardenShopCard}>
                          <View style={styles.gardenShopItem}>
                            <View style={styles.shopCopy}>
                              <Text style={styles.shopName}>{building.label}</Text>
                              <Text style={styles.shopDetail}>{building.description}</Text>
                              <Text style={styles.shopDetail}>
                                {building.cols}×{building.rows} footprint · {building.tiles} tiles
                              </Text>
                            </View>
                          </View>
                          <View style={styles.gardenShopActions}>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Build ${building.label} on a ${building.size} by ${building.size} footprint`}
                              onPress={() => startBuildingPlacement(building.id)}
                              style={styles.gardenShopAction}
                            >
                              <Text style={styles.gardenShopActionText}>Build</Text>
                            </Pressable>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                ))}
                <Text style={styles.sectionLabel}>Expand land</Text>
                <Text style={styles.panelIntro}>
                  Your village grows to a 44×44 grid — 1,936 playable tiles. Buy grass beside your
                  farm; bought land takes soil, fences, and defenses.
                </Text>
                {LAND_PARCELS.map((parcel) => {
                  const owned = expandedParcels.includes(parcel.id);
                  const unaffordable = !owned && coins < parcel.price;
                  return (
                    <View key={parcel.id} style={styles.gardenShopCard}>
                      <View style={styles.gardenShopItem}>
                        <View style={styles.shopCopy}>
                          <Text style={styles.shopName}>{parcel.label}</Text>
                          {parcel.description && (
                            <Text style={styles.shopDetail}>{parcel.description}</Text>
                          )}
                          <Text style={styles.shopDetail}>
                            {parcel.cells.length} tile{parcel.cells.length === 1 ? '' : 's'} ·{' '}
                            {owned ? 'Owned' : `${parcel.price} coins`}
                          </Text>
                        </View>
                      </View>
                      <View style={styles.gardenShopActions}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={
                            owned ? `${parcel.label} is owned` : `Buy ${parcel.label} for ${parcel.price} coins`
                          }
                          accessibilityState={{ disabled: owned || unaffordable }}
                          disabled={owned || unaffordable}
                          onPress={() => {
                            const result = buyLandParcel(parcel.id);
                            if (result === 'bought') {
                              playSoundEffect('button_tap');
                              showHint(`${parcel.label} is yours. You can plant there now.`);
                            } else if (result === 'poor') {
                              playSoundEffect('error');
                              showHint('Not enough coins for that land.');
                            }
                          }}
                          style={[styles.gardenShopAction, (owned || unaffordable) && styles.disabledButton]}
                        >
                          <Text style={styles.gardenShopActionText}>{owned ? 'Owned' : 'Buy'}</Text>
                        </Pressable>
                      </View>
                    </View>
                  );
                })}
              </>
            )}

            {panel === 'shop' && shopTab === 'seeds' && (
              <>
                <View style={styles.seedSellerBanner}>
                  <Image
                    source={
                      seedSellerHappy
                        ? require('./assets_new/seed_seller/merchant/frog_happy.png')
                        : require('./assets_new/seed_seller/merchant/frog_idle_1.png')
                    }
                    style={styles.seedSellerFrog}
                    resizeMode="contain"
                  />
                  <View style={styles.seedSellerCopy}>
                    <Text style={styles.shopName}>
                      {seedSellerHappy ? 'Happy planting!' : 'Fresh seeds for your garden'}
                    </Text>
                    <Text style={styles.shopDetail}>{coins.toLocaleString()} coins available</Text>
                  </View>
                </View>
                <Text style={styles.sectionLabel}>Seeds</Text>
                {CROP_ORDER.map((crop) => {
                  const locked = CROPS[crop].unlockLevel > level;
                  const quantity = seedPurchaseQuantities[crop];
                  const total = CROPS[crop].seedPrice * quantity;
                  const insufficientCoins = coins < total;
                  return (
                    <View key={crop} style={styles.seedShopRow}>
                      <View style={styles.seedShopItem}>
                        <PixelIcon source={CROP_ART[crop].seed} style={styles.shopArt} />
                        <View style={styles.shopCopy}>
                          <Text style={styles.shopName}>{CROPS[crop].seedLabel}</Text>
                          <Text style={styles.shopDetail}>
                            {locked
                              ? `Unlocks at level ${CROPS[crop].unlockLevel}`
                              : `${CROPS[crop].seedPrice} coins each · Grow ${CROPS[crop].growMs / 60000} min`}
                          </Text>
                        </View>
                        <Pressable
                          disabled={locked || insufficientCoins}
                          accessibilityRole="button"
                          accessibilityLabel={`Buy ${quantity} ${CROPS[crop].seedLabel} for ${total} coins`}
                          accessibilityState={{ disabled: locked || insufficientCoins }}
                          onPress={() => purchaseSeedQuantity(crop)}
                          style={[
                            styles.buyButton,
                            (locked || insufficientCoins) && styles.disabledButton,
                          ]}
                        >
                          {locked ? (
                            <Text style={styles.buyButtonText}>Locked</Text>
                          ) : (
                            <PixelIcon
                              source={require('./assets_new/ui/btn_buy.png')}
                              width={62}
                              height={37}
                              style={{ width: 62, height: 37 }}
                            />
                          )}
                        </Pressable>
                      </View>
                      <View style={styles.seedShopFooter}>
                        <View style={styles.seedQuantityPicker}>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Decrease ${CROPS[crop].label} seed quantity`}
                            accessibilityState={{ disabled: locked || quantity <= 1 }}
                            disabled={locked || quantity <= 1}
                            onPress={() => adjustSeedPurchaseQuantity(crop, -1)}
                            style={[
                              styles.seedQuantityButton,
                              (locked || quantity <= 1) && styles.disabledButton,
                            ]}
                          >
                            <Text style={styles.seedQuantityButtonText}>−</Text>
                          </Pressable>
                          <Text style={styles.seedQuantityText}>×{quantity}</Text>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Increase ${CROPS[crop].label} seed quantity`}
                            accessibilityState={{ disabled: locked || quantity >= 99 }}
                            disabled={locked || quantity >= 99}
                            onPress={() => adjustSeedPurchaseQuantity(crop, 1)}
                            style={[
                              styles.seedQuantityButton,
                              (locked || quantity >= 99) && styles.disabledButton,
                            ]}
                          >
                            <Text style={styles.seedQuantityButtonText}>+</Text>
                          </Pressable>
                        </View>
                        <Text style={styles.seedPurchaseTotal}>
                          Total: {total} coins
                        </Text>
                      </View>
                    </View>
                  );
                })}
                <Text style={styles.sectionLabel}>Fertilizer</Text>
                {(['basic', 'super'] as const).map((fertilizer) => {
                  const item = FERTILIZERS[fertilizer];
                  const locked = item.unlockLevel > level;
                  const insufficientCoins = coins < item.price;
                  return (
                    <View key={fertilizer} style={styles.seedShopRow}>
                      <View style={styles.seedShopItem}>
                        <PixelIcon
                          source={
                            fertilizer === 'super'
                              ? require('./assets_new/fertilizer/items/fertilizer_super.png')
                              : require('./assets_new/fertilizer/items/fertilizer_basic.png')
                          }
                          style={styles.shopArt}
                        />
                        <View style={styles.shopCopy}>
                          <Text style={styles.shopName}>{item.label}</Text>
                          <Text style={styles.shopDetail}>
                            {locked
                              ? `Unlocks at level ${item.unlockLevel}`
                              : `${item.price} coins · In bag: ${fertilizerInventory[fertilizer]} · Cuts remaining grow time by ${item.growthReduction * 100}%`}
                          </Text>
                        </View>
                        <Pressable
                          disabled={locked || insufficientCoins}
                          accessibilityRole="button"
                          accessibilityLabel={`Buy ${item.label} for ${item.price} coins`}
                          accessibilityState={{ disabled: locked || insufficientCoins }}
                          onPress={() => purchaseFertilizer(fertilizer)}
                          style={[
                            styles.buyButton,
                            (locked || insufficientCoins) && styles.disabledButton,
                          ]}
                        >
                          {locked ? (
                            <Text style={styles.buyButtonText}>Locked</Text>
                          ) : (
                            <PixelIcon
                              source={require('./assets_new/ui/btn_buy.png')}
                              width={62}
                              height={37}
                              style={{ width: 62, height: 37 }}
                            />
                          )}
                        </Pressable>
                      </View>
                    </View>
                  );
                })}
                <Text style={styles.sectionLabel}>Events</Text>
                <View style={styles.seedShopRow}>
                  <View style={styles.seedShopItem}>
                    <PixelIcon
                      source={require('./assets_new/fireworks/fw_ticket.png')}
                      width={52}
                      height={26}
                      style={styles.shopArt}
                    />
                    <View style={styles.shopCopy}>
                      <Text style={styles.shopName}>Fireworks Night ticket</Text>
                      <Text style={styles.shopDetail}>
                        {FIREWORKS_TICKET_PRICE} coins ·{' '}
                        {signedInUserId
                          ? `Seats owned: ${mySeatCount ?? '…'}`
                          : `In bag: ${eventTickets}`}
                      </Text>
                      <Text style={styles.shopDetail}>Admits you to one show</Text>
                    </View>
                    <Pressable
                      disabled={coins < FIREWORKS_TICKET_PRICE}
                      accessibilityRole="button"
                      accessibilityLabel={`Buy a Fireworks Night ticket for ${FIREWORKS_TICKET_PRICE} coins`}
                      accessibilityState={{ disabled: coins < FIREWORKS_TICKET_PRICE }}
                      onPress={() => {
                        if (signedInUserId) {
                          playSoundEffect('button_tap');
                          setSeatPickerOpen(true);
                        } else {
                          purchaseFireworksTicket();
                        }
                      }}
                      style={[
                        styles.buyButton,
                        coins < FIREWORKS_TICKET_PRICE && styles.disabledButton,
                      ]}
                    >
                      <PixelIcon
                        source={require('./assets_new/ui/btn_buy.png')}
                        width={62}
                        height={37}
                        style={{ width: 62, height: 37 }}
                      />
                    </Pressable>
                  </View>
                </View>
                <Text style={styles.sectionLabel}>Sell harvested crops</Text>
                {CROP_ORDER.map((crop) => (
                  <View key={crop} style={styles.shopRow}>
                    <PixelIcon source={CROP_ART[crop].ripe} style={styles.shopArt} />
                    <View style={styles.shopCopy}>
                      <Text style={styles.shopName}>{CROPS[crop].label} ×{harvests[crop]}</Text>
                      <Text style={styles.shopDetail}>{CROPS[crop].sellPrice} coins each</Text>
                    </View>
                    <Pressable
                      disabled={harvests[crop] === 0}
                      onPress={() => {
                        const amount = sellHarvest(crop);
                        playSoundEffect(amount > 0 ? 'button_tap' : 'error');
                        showHint(amount > 0 ? `Sold ${amount} ${CROPS[crop].label.toLowerCase()}${amount > 1 ? 's' : ''}.` : 'Nothing to sell yet.');
                      }}
                      style={[styles.sellButton, harvests[crop] === 0 && styles.disabledButton]}
                    >
                      <Text style={styles.buyButtonText}>Sell</Text>
                    </Pressable>
                  </View>
                ))}
              </>
            )}

            {panel === 'requests' && (
              <>
                <Text style={styles.requestIntro}>
                  Deliver harvested crops for a 25% coin bonus and extra XP.
                </Text>
                {ANIMAL_IDS.map((animal) => {
                  const animalInfo = ANIMAL_REQUESTS[animal];
                  const request = animalRequests[animal];
                  const quantity = request.quantity;
                  const crop = animalInfo.crop;
                  const available = quantity !== null;
                  const canDeliver = quantity !== null && harvests[crop] >= quantity;
                  const reward = available ? getAnimalRequestReward(animal, quantity) : null;
                  const secondsRemaining = cropTimerNow === null
                    ? 0
                    : Math.ceil(
                        Math.max(
                          0,
                          (request.nextRequestAt ?? cropTimerNow) - cropTimerNow,
                        ) / 1000,
                      );
                  const waitTime = `${Math.floor(secondsRemaining / 60)}:${String(
                    secondsRemaining % 60,
                  ).padStart(2, '0')}`;
                  return (
                    <View
                      key={animal}
                      style={[
                        styles.requestCard,
                        selectedAnimal === animal && styles.selectedRequestCard,
                      ]}
                    >
                      <Image source={ANIMAL_ART[animal]} style={styles.requestAnimalArt} resizeMode="contain" />
                      <View style={styles.requestCopy}>
                        <Text style={styles.shopName}>{animalInfo.label}</Text>
                        {available ? (
                          <>
                            <Text style={styles.shopDetail}>
                              Wants {quantity} {cropLabel(crop, quantity)}
                            </Text>
                            <Text style={styles.requestInventory}>
                              Harvested: {harvests[crop]} / {quantity}
                            </Text>
                            {reward && (
                              <Text style={styles.requestReward}>
                                Reward: {reward.coins} coins + {reward.xp} XP
                              </Text>
                            )}
                          </>
                        ) : (
                          <Text style={styles.shopDetail}>Next request in {waitTime}</Text>
                        )}
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={
                          available
                            ? canDeliver
                              ? `Deliver ${quantity} ${cropLabel(crop, quantity)} to ${animalInfo.label}`
                              : `Need ${quantity} ${cropLabel(crop, quantity)}`
                            : `${animalInfo.label} request coming soon`
                        }
                        accessibilityState={{ disabled: !canDeliver }}
                        disabled={!canDeliver}
                        onPress={() => deliverRequest(animal)}
                        style={[
                          styles.requestDeliverButton,
                          !canDeliver && styles.disabledButton,
                        ]}
                      >
                        <Text style={styles.requestDeliverText}>
                          {!available ? 'Wait' : canDeliver ? 'Deliver' : 'Need crops'}
                        </Text>
                      </Pressable>
                    </View>
                  );
                })}
              </>
            )}

            {panel === 'settings' && (
              <>
                <SettingRow
                  label="Music"
                  enabled={settings.musicEnabled}
                  onToggle={(enabled) => {
                    playSoundEffect('button_tap');
                    toggleMusic(enabled);
                  }}
                />
                <MusicVolumeControl
                  volume={settings.musicVolume}
                  onPreview={onPreviewMusicVolume}
                  onChange={setMusicVolume}
                />
                <SettingRow
                  label="Sound"
                  enabled={settings.soundEnabled}
                  onToggle={(enabled) => {
                    toggleSound(enabled);
                    if (enabled) playSoundEffect('button_tap');
                  }}
                />
                <SettingRow
                  label="Snow"
                  enabled={snowEnabled}
                  onToggle={(enabled) => {
                    playSoundEffect('button_tap');
                    onToggleSnow(enabled);
                  }}
                />
                <SettingRow
                  label="Christmas farm decorations"
                  enabled={settings.christmasThemeEnabled}
                  onToggle={(enabled) => {
                    playSoundEffect('button_tap');
                    toggleChristmasTheme(enabled);
                  }}
                />
                <AccountPanel />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Open how to play"
                  onPress={() => {
                    playSoundEffect('button_tap');
                    changePanel(null);
                    onOpenTutorial();
                  }}
                  style={styles.helpButton}
                >
                  <Text style={styles.helpText}>How to play</Text>
                </Pressable>
                <Pressable onPress={() => {
                  playSoundEffect('button_tap');
                  resetGame();
                }} style={styles.resetButton}>
                  <Text style={styles.resetText}>Reset Save</Text>
                </Pressable>
              </>
            )}
            {panel === 'friends' && <FriendsPanel onVisitGarden={visitFriendGarden} />}
            {panel === 'mail' && (
              <GiftMailboxPanel onPendingChange={setPendingFriendGiftCount} />
            )}
            </ScrollView>
          </View>
        </View>
      </PanelOverlay>
      {seatPickerOpen && (
        <SeatPickerModal
          mode="buy"
          onClose={() => setSeatPickerOpen(false)}
          onCompleted={() => setSeatCountRefresh((current) => current + 1)}
        />
      )}
      {insideHouse && <HouseScreen onExit={() => setInsideHouse(false)} />}
      {!crewPanelOpen && !gardenPlacementMode && !insideHouse && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open chat"
          onPress={() => {
            playSoundEffect('button_tap');
            setCrewPanelInitialView('chat');
            setCrewPanelOpen(true);
          }}
          style={[styles.chatDrawerToggle, { top: drawerToggleTop }]}
        >
          <Text style={styles.chatDrawerToggleText}>›</Text>
        </Pressable>
      )}
      {crewPanelOpen && (
        <CrewPanel
          key={crewPanelInitialView}
          initialView={crewPanelInitialView}
          onClose={() => setCrewPanelOpen(false)}
          onVisitGarden={(friend) => {
            setCrewPanelOpen(false);
            visitFriendGarden(friend);
          }}
        />
      )}
      {raidPanelOpen && (
        <RaidPanel
          visible={raidPanelOpen}
          onClose={() => setRaidPanelOpen(false)}
          guardDogAwake={dogStatus.isAwake}
          onPlaceDefense={handlePlaceDefense}
        />
      )}
      {visitedFriend && signedInUserId && (
        <FriendGardenVisitModal
          friend={visitedFriend}
          visitorId={signedInUserId}
          snowEnabled={snowEnabled}
          onClose={() => setVisitedFriend(null)}
          onCropCollected={collectFriendCrop}
        />
      )}
      <Modal
        visible={goldenCarrotPopupVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setGoldenCarrotPopupVisible(false)}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close Golden Carrot surprise"
          onPress={() => setGoldenCarrotPopupVisible(false)}
          style={styles.goldenCarrotPopupBackdrop}
        >
          <Image
            pointerEvents="none"
            accessible={false}
            source={GOLDEN_CARROT_ART.popup}
            resizeMode="contain"
            style={{
              width: Math.max(0, Math.min(width - 32, (height - 96) * 1.25)),
              aspectRatio: 1.25,
            }}
          />
          <Text style={styles.goldenCarrotPopupHint}>Tap to continue</Text>
        </Pressable>
      </Modal>
      <Modal
        visible={farmDeedVisible && !farmActive}
        transparent
        animationType="fade"
        onRequestClose={() => setFarmDeedVisible(false)}
      >
        <View style={styles.farmModalBackdrop}>
          <View style={styles.farmDeedCard}>
            <Image
              source={require('./assets_new/farm_lot/access/ui/land_deed.png')}
              resizeMode="contain"
              accessible={false}
              style={styles.farmDeedImage}
            />
            <Text style={styles.farmDeedTitle}>A Farm Lot</Text>
            <Text style={styles.farmDeedCopy}>
              Make room for crops, fruit trees, and a little tractor.
            </Text>
            <Text style={styles.farmDeedPrice}>{FARM_LOT_PRICE.toLocaleString()} coins</Text>
            {coins < FARM_LOT_PRICE && (
              <Text style={styles.farmDeedShortfall}>
                Need {(FARM_LOT_PRICE - coins).toLocaleString()} more coins.
              </Text>
            )}
            <View style={styles.farmDeedButtons}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Buy farm lot for ${FARM_LOT_PRICE} coins`}
                accessibilityState={{ disabled: coins < FARM_LOT_PRICE }}
                disabled={coins < FARM_LOT_PRICE}
                onPress={purchaseFarmLot}
                style={[
                  styles.farmDeedButton,
                  styles.farmDeedBuyButton,
                  coins < FARM_LOT_PRICE && styles.farmDeedDisabledButton,
                ]}
              >
                <Text style={styles.farmDeedButtonText}>Buy</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Buy the farm lot later"
                onPress={() => setFarmDeedVisible(false)}
                style={[styles.farmDeedButton, styles.farmDeedLaterButton]}
              >
                <Text style={styles.farmDeedButtonText}>Later</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
      <Modal
        visible={selectedCapybara === null}
        transparent
        animationType="fade"
        onRequestClose={() => undefined}
      >
        <View accessibilityViewIsModal style={styles.capybaraChoiceBackdrop}>
          <View style={[styles.capybaraChoiceCard, { width: Math.min(width - 32, 480) }]}>
            <Text style={styles.capybaraChoiceTitle}>Choose your capybara</Text>
            <Text style={styles.capybaraChoiceCopy}>
              You can switch characters for free from the wardrobe later.
            </Text>
            <View style={styles.capybaraChoiceOptions}>
              {([
                ['boy', 'Boy capybara', WARDROBE_BODY_ASSETS.front_2],
                ['girl', 'Girl capybara', GIRL_WARDROBE_BODY_ASSETS.front_2],
              ] as const).map(([type, label, portrait]) => (
                <Pressable
                  key={type}
                  accessibilityRole="button"
                  accessibilityLabel={`Choose ${label}`}
                  onPress={() => {
                    playSoundEffect('button_tap');
                    selectCapybara(type);
                  }}
                  style={styles.capybaraChoiceOption}
                >
                  <Image source={portrait} resizeMode="contain" style={styles.capybaraChoicePortrait} />
                  <Text style={styles.capybaraChoiceOptionLabel}>{label}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        </View>
      </Modal>
      {farmActive && (
        <FarmLotScene
          winterTheme={winterTheme}
          equippedOutfits={equippedOutfits}
          capybaraType={isGirlCapybara ? 'girl' : 'boy'}
          girlEquippedOutfits={girlEquippedOutfits}
          onExit={() => switchFarmScene(false)}
        />
      )}
      <Animated.View
        pointerEvents={farmTransitioning ? 'auto' : 'none'}
        style={[
          StyleSheet.absoluteFill,
          styles.farmTransition,
          { opacity: farmTransitionFade },
        ]}
      />
    </View>
  );
}

function FriendGardenVisitModal({
  friend,
  visitorId,
  snowEnabled,
  onClose,
  onCropCollected,
}: {
  friend: { user_id: string; nickname: string };
  visitorId: string;
  snowEnabled: boolean;
  onClose: () => void;
  onCropCollected: (crop: CropType) => void;
}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [garden, setGarden] = useState<FriendGarden | null>(null);
  const [loading, setLoading] = useState(true);
  const [claiming, setClaiming] = useState(false);
  const [selectedPlotKey, setSelectedPlotKey] = useState<string | null>(null);
  const [dogBarking, setDogBarking] = useState(false);
  const [message, setMessage] = useState('');
  const claimBusyRef = useRef(false);
  const barkTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const winterTheme = isChristmasSeason(new Date());
  // Visiting shows the whole isometric world at once, including its border,
  // so crops anywhere in the friend's 44x44 village can be tapped.
  const friendWorldDimensions = isoGridDimensions(GARDEN_TOTAL_COLS, GARDEN_TOTAL_ROWS);
  const rawScale = Math.min(
    width / friendWorldDimensions.width,
    height / friendWorldDimensions.height,
    MAX_GARDEN_SCALE,
  );
  const tilePixels = Math.max(1, Math.floor(TILE_SIZE * rawScale * PixelRatio.get()));
  const scale = tilePixels / (TILE_SIZE * PixelRatio.get());
  const friendCameraOffset = isoCameraOffset(
    { col: GARDEN_COLS / 2, row: GARDEN_ROWS / 2 },
    width,
    height,
    scale,
  );
  const offsetX = alignToPixel(friendCameraOffset.offsetX);
  const offsetY = alignToPixel(friendCameraOffset.offsetY);
  const selectedPlot = selectedPlotKey ? garden?.plots[selectedPlotKey] : null;

  useEffect(() => {
    let mounted = true;
    let refreshing = false;
    const refreshGarden = async (reportError: boolean) => {
      if (!mounted || refreshing || claimBusyRef.current) return;
      refreshing = true;
      try {
        const { data, error } = await getSupabaseClient().rpc('get_friend_garden', {
          p_owner_id: friend.user_id,
        });
        if (error) throw new Error(error.message);
        const nextGarden = parseFriendGarden(data);
        if (!nextGarden) throw new Error('The friend garden response was invalid.');
        if (mounted) {
          setGarden(nextGarden);
          setLoading(false);
        }
      } catch (error) {
        if (mounted) {
          setLoading(false);
          setMessage(
            error instanceof Error
              ? error.message
              : 'The garden could not be loaded. Please try again.',
          );
        }
        if (reportError) console.error('Unable to load a friend garden.', error);
      } finally {
        refreshing = false;
      }
    };

    void refreshGarden(true);
    const refreshTimer = setInterval(() => {
      if (AppState.currentState === 'active') void refreshGarden(false);
    }, 15_000);
    return () => {
      mounted = false;
      clearInterval(refreshTimer);
      if (barkTimeoutRef.current) clearTimeout(barkTimeoutRef.current);
    };
  }, [friend.user_id]);

  const startBark = () => {
    setDogBarking(true);
    if (barkTimeoutRef.current) clearTimeout(barkTimeoutRef.current);
    barkTimeoutRef.current = setTimeout(() => {
      setDogBarking(false);
      barkTimeoutRef.current = null;
    }, 1100);
  };

  const selectCropAt = (pageX: number, pageY: number) => {
    if (!garden) return;
    const gridPoint = isoUnproject(
      { x: pageX, y: pageY },
      { scale, offsetX, offsetY },
    );
    if (!gridPoint) return;
    const worldX = gridPoint.col * TILE_SIZE;
    const worldY = gridPoint.row * TILE_SIZE;
    if (worldX < 0 || worldX >= MAP_WIDTH || worldY < 0 || worldY >= MAP_HEIGHT) return;
    const cell = {
      col: Math.floor(gridPoint.col),
      row: Math.floor(gridPoint.row),
    };
    if (![...PLOT_CELLS, ...garden.gardenSoilTiles].some(
      (plotCell) => plotCell.col === cell.col && plotCell.row === cell.row,
    )) {
      return;
    }
    const key = `${cell.col},${cell.row}`;
    const plot = garden.plots[key];
    if (!plot?.crop) return;

    if (garden.dog.isAwake) {
      setSelectedPlotKey(null);
      startBark();
      setMessage(`${friend.nickname}'s guard dog barked! Try again when it is asleep.`);
      return;
    }
    if (plot.stage < 2) {
      setSelectedPlotKey(null);
      setMessage('Only ripe crops can be collected.');
      return;
    }
    if (plot.isGolden) {
      setSelectedPlotKey(null);
      setMessage("Golden carrots are too special to collect from a friend's garden.");
      return;
    }
    setSelectedPlotKey(key);
    setMessage(`A ripe ${CROPS[plot.crop].label.toLowerCase()} is ready to collect.`);
  };

  const collectSelectedCrop = async () => {
    if (!garden || !selectedPlotKey || !selectedPlot?.crop || claimBusyRef.current) return;
    if (selectedPlot.isGolden) {
      setSelectedPlotKey(null);
      setMessage("Golden carrots are too special to collect from a friend's garden.");
      return;
    }
    claimBusyRef.current = true;
    setClaiming(true);
    setMessage('');
    try {
      const expectedSave = await getSyncedCloudSave(visitorId);
      const { data, error } = await getSupabaseClient().rpc('collect_friend_crop', {
        p_owner_id: friend.user_id,
        p_plot_key: selectedPlotKey,
        p_expected_save: expectedSave,
      });
      if (error) throw new Error(error.message);
      const result = parseFriendCropCollectionResult(data);
      if (!result) throw new Error('The crop collection response was invalid.');

      if (result.status === 'guarded') {
        setGarden((current) => (current ? { ...current, dog: result.dog } : current));
        startBark();
        setSelectedPlotKey(null);
        setMessage(`${friend.nickname}'s guard dog barked! It is awake, so you cannot collect.`);
      } else if (result.status === 'not-ripe') {
        setSelectedPlotKey(null);
        setMessage('That crop is not ripe yet.');
      } else if (result.status === 'not-collectable') {
        setSelectedPlotKey(null);
        setMessage("Golden carrots are too special to collect from a friend's garden.");
      } else if (result.status === 'empty') {
        setSelectedPlotKey(null);
        setMessage('Someone has already collected that crop.');
      } else {
        await refreshSyncedSaveBaseline(visitorId);
        onCropCollected(result.crop);
        setGarden((current) =>
          current
            ? {
                ...current,
                dog: result.dog,
                plots: {
                  ...current.plots,
                  [selectedPlotKey]: { crop: null, stage: 0, wateredUntil: null },
                },
              }
            : current,
        );
        setSelectedPlotKey(null);
        setMessage(
          `You picked a ripe ${CROPS[result.crop].label.toLowerCase()} from ${friend.nickname}'s garden!`,
        );
        playSoundEffect('harvest');
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'The crop could not be collected.');
    } finally {
      claimBusyRef.current = false;
      setClaiming(false);
    }
  };

  return (
    <Modal visible transparent={false} animationType="fade" onRequestClose={onClose}>
      <View style={styles.friendGardenVisit}>
        {garden ? (
          <GardenCanvas
            scale={scale}
            offsetX={offsetX}
            offsetY={offsetY}
            viewportWidth={width}
            viewportHeight={height}
            waterFrame={0}
            player={garden.player}
            facing={garden.facing}
            walkFrame={0}
            isMoving={false}
            isWatering={false}
            equippedOutfits={garden.equippedOutfits}
            capybaraType={garden.capybaraType}
            girlEquippedOutfits={garden.girlEquippedOutfits}
            winterTheme={winterTheme}
            farmAccessVisible={false}
            farmOwned={false}
            farmPurchaseHappy={false}
            giftAvailable={false}
            pendingFriendGiftCount={0}
            cropGrowthIndicators={[]}
            plots={garden.plots}
            gardenSoilTiles={garden.gardenSoilTiles}
            placedGardenFences={garden.placedGardenFences}
            placedDefenses={[]}
            // Friend gardens do not carry cleared obstacles yet, so they show the default layout.
            removedObstacles={[]}
            expandedParcels={garden.expandedParcels}
            dogAwake={garden.dog.isAwake}
            dogBarking={dogBarking}
            dogHappy={false}
          />
        ) : (
          <View style={styles.friendGardenLoading}>
            <Text style={styles.friendGardenMessage}>
              {loading ? `Visiting ${friend.nickname}'s garden…` : message}
            </Text>
          </View>
        )}
        {snowEnabled && <Snowfall width={width} height={height} />}
        {garden && (
          <Pressable
            style={StyleSheet.absoluteFill}
            accessibilityRole="button"
            accessibilityLabel="Select a crop in your friend's garden"
            accessibilityHint="Tap a ripe crop when the guard dog is asleep."
            onPress={(event) =>
              selectCropAt(event.nativeEvent.pageX, event.nativeEvent.pageY)
            }
          />
        )}
        <View
          style={[
            styles.friendGardenHeader,
            { top: insets.top + 8, left: insets.left + 8, right: insets.right + 8 },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Leave friend garden"
            onPress={onClose}
            style={styles.friendGardenClose}
          >
            <Text style={styles.friendGardenCloseText}>‹ Back</Text>
          </Pressable>
          <View style={styles.friendGardenTitle}>
            <Text style={styles.friendGardenName}>{friend.nickname}&apos;s garden</Text>
            {garden && (
              <View style={styles.friendGardenStatus}>
                <Image
                  source={garden.dog.isAwake ? DOG_ART.awakeStatus : DOG_ART.asleepStatus}
                  style={styles.friendGardenStatusIcon}
                />
                <Text style={styles.friendGardenStatusText}>
                  Guard dog {garden.dog.isAwake ? 'awake' : 'asleep'}
                </Text>
              </View>
            )}
          </View>
        </View>
        {(message !== '' || loading) && garden && (
          <View
            pointerEvents="none"
            style={[
              styles.friendGardenMessageBox,
              {
                top: insets.top + 58,
                width: Math.min(width - insets.left - insets.right - 24, 300),
              },
            ]}
          >
            <Text style={styles.friendGardenMessage}>{message || 'Refreshing garden…'}</Text>
          </View>
        )}
        {selectedPlot && selectedPlot.crop && garden?.dog.isAwake === false && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Collect ${CROPS[selectedPlot.crop].label} from ${friend.nickname}'s garden`}
            accessibilityState={{ disabled: claiming }}
            disabled={claiming}
            onPress={() => void collectSelectedCrop()}
            style={[
              styles.friendGardenCollect,
              { right: insets.right + 14, bottom: insets.bottom + 14 },
              claiming && styles.disabledButton,
            ]}
          >
            <Image source={DOG_ART.collect} style={styles.friendGardenCollectIcon} />
            <Text style={styles.friendGardenCollectText}>
              {claiming ? 'Collecting…' : `Collect ${CROPS[selectedPlot.crop].label}`}
            </Text>
          </Pressable>
        )}
      </View>
    </Modal>
  );
}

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

function PixelIcon({
  source,
  style,
  size = 38,
  width = size,
  height = size,
}: {
  source: number;
  style: StyleProp<ImageStyle>;
  size?: number;
  width?: number;
  height?: number;
}) {
  // Keep static HUD art off separate Skia canvases to avoid exhausting mobile WebGL contexts.
  return (
    <Image
      source={source}
      resizeMode="contain"
      style={[style, PIXEL_IMAGE_STYLE, { width, height }]}
    />
  );
}

function CapybaraPortrait({ size }: { size: number }) {
  const equippedOutfits = useGameStore((state) => state.equippedOutfits);
  const selectedCapybara = useGameStore((state) => state.selectedCapybara);
  const girlEquippedOutfits = useGameStore((state) => state.girlEquippedOutfits);
  const isGirl = selectedCapybara === 'girl';
  return (
    <View style={{ width: size, height: size }}>
      <Image
        source={isGirl ? GIRL_WARDROBE_BODY_ASSETS.front_2 : WARDROBE_BODY_ASSETS.front_2}
        resizeMode="contain"
        style={[StyleSheet.absoluteFill, PIXEL_IMAGE_STYLE, { width: size, height: size }]}
      />
      {isGirl
        ? GIRL_WARDROBE_SLOTS.map((slot) => {
            const id = girlEquippedOutfits[slot];
            const source = id ? GIRL_WARDROBE_ITEM_ASSETS[id]?.front_2 : undefined;
            return source === undefined ? null : (
              <Image
                key={`girl-portrait-${slot}-${id}`}
                source={source}
                resizeMode="contain"
                style={[StyleSheet.absoluteFill, PIXEL_IMAGE_STYLE, { width: size, height: size }]}
              />
            );
          })
        : WARDROBE_SLOTS.map((slot) => {
            const id = equippedOutfits[slot];
            const source = id ? WARDROBE_ITEM_ASSETS[id]?.front_2 : undefined;
            return source === undefined ? null : (
          <Image
            key={`portrait-${slot}-${id}`}
            source={source}
            resizeMode="contain"
            style={[StyleSheet.absoluteFill, PIXEL_IMAGE_STYLE, { width: size, height: size }]}
          />
            );
          })}
    </View>
  );
}

function XpProgressBar({
  width,
  height,
  progress,
  label,
  fontSize,
  lineHeight,
}: {
  width: number;
  height: number;
  progress: number;
  label: string;
  fontSize: number;
  lineHeight: number;
}) {
  const insetX = (width * 50) / 1300;
  const insetY = (height * 45) / 200;
  const fillWidth = (width * 1200) / 1300;
  const fillHeight = (height * 110) / 200;

  return (
    <View style={{ width, height, justifyContent: 'center' }}>
      <Image
        pointerEvents="none"
        source={require('./assets_new/ui/bar_frame.png')}
        resizeMode="contain"
        style={[StyleSheet.absoluteFill, PIXEL_IMAGE_STYLE, { width, height }]}
      />
      {progress > 0 && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: insetX,
            top: insetY,
            width: fillWidth * progress,
            height: fillHeight,
            overflow: 'hidden',
          }}
        >
          <Image
            source={require('./assets_new/ui/bar_fill_xp.png')}
            resizeMode="contain"
            style={[PIXEL_IMAGE_STYLE, { width: fillWidth, height: fillHeight }]}
          />
        </View>
      )}
      <Text style={[styles.xpText, { fontSize, lineHeight }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  game: { flex: 1, backgroundColor: '#73ad57', overflow: 'hidden' },
  panelOverlay: { zIndex: 9999 },
  hiddenPanelOverlay: { display: 'none' },
  goldenCarrotPopupBackdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 16,
    backgroundColor: 'rgba(35, 22, 15, 0.78)',
  },
  goldenCarrotPopupHint: { color: '#fff8e9', fontSize: 14, fontWeight: '800' },
  farmModalBackdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    backgroundColor: 'rgba(35, 22, 15, 0.72)',
  },
  farmDeedCard: {
    width: '100%',
    maxWidth: 360,
    alignItems: 'center',
    padding: 20,
    borderWidth: 3,
    borderColor: '#694326',
    borderRadius: 16,
    backgroundColor: '#fff1cf',
  },
  farmDeedImage: { width: 84, height: 84 },
  farmDeedTitle: {
    marginTop: 8,
    color: '#51331f',
    fontSize: 24,
    fontWeight: '900',
    textAlign: 'center',
  },
  farmDeedCopy: {
    marginTop: 8,
    color: '#694326',
    fontSize: 15,
    lineHeight: 21,
    textAlign: 'center',
  },
  farmDeedPrice: {
    marginTop: 14,
    color: '#386b2c',
    fontSize: 20,
    fontWeight: '900',
  },
  capybaraChoiceBackdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    backgroundColor: 'rgba(35, 22, 15, 0.78)',
  },
  capybaraChoiceCard: {
    alignItems: 'center',
    padding: 20,
    borderWidth: 3,
    borderColor: '#694326',
    borderRadius: 16,
    backgroundColor: '#fff1cf',
  },
  capybaraChoiceTitle: {
    color: '#51331f',
    fontSize: 22,
    fontWeight: '900',
    textAlign: 'center',
  },
  capybaraChoiceCopy: {
    marginTop: 6,
    color: '#694326',
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
  },
  capybaraChoiceOptions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 16,
    width: '100%',
  },
  capybaraChoiceOption: {
    flex: 1,
    minHeight: 132,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
    borderWidth: 2,
    borderColor: '#d3a66c',
    borderRadius: 12,
    backgroundColor: '#f9e4b7',
  },
  capybaraChoicePortrait: { width: 88, height: 88 },
  capybaraChoiceOptionLabel: {
    color: '#51331f',
    fontSize: 13,
    fontWeight: '900',
    textAlign: 'center',
  },
  farmDeedShortfall: {
    marginTop: 6,
    color: '#a43f30',
    fontSize: 14,
    fontWeight: '800',
  },
  farmDeedButtons: {
    width: '100%',
    flexDirection: 'row',
    gap: 12,
    marginTop: 18,
  },
  farmDeedButton: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderRadius: 10,
  },
  farmDeedBuyButton: { borderColor: '#3f762e', backgroundColor: '#78b951' },
  farmDeedLaterButton: { borderColor: '#865d3d', backgroundColor: '#d2aa75' },
  farmDeedDisabledButton: { opacity: 0.48 },
  farmDeedButtonText: { color: '#3d2a1b', fontSize: 17, fontWeight: '900' },
  farmTransition: { backgroundColor: '#19130d' },
  levelHud: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 3,
  },
  levelBadge: {
    width: 23,
    height: 23,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#a86640',
    backgroundColor: '#e8a575',
    overflow: 'hidden',
  },
  levelDetails: { flex: 1, marginLeft: 5, gap: 1 },
  levelLabel: { color: '#573722', fontSize: 9, lineHeight: 10, fontWeight: '900' },
  xpText: { color: '#3e3025', fontSize: 6, lineHeight: 8, fontWeight: '800', textAlign: 'center' },
  topRightHud: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
  },
  currencyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  requestButton: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#8b5135',
    borderRadius: 8,
    backgroundColor: '#ffe7c7',
  },
  requestButtonText: { color: '#573722', fontSize: 8, fontWeight: '900' },
  notificationDot: {
    position: 'absolute',
    top: -4,
    right: -4,
    zIndex: 1,
    borderColor: '#fff0d6',
    backgroundColor: '#e5484d',
  },
  actionStack: {
    position: 'absolute',
    alignItems: 'center',
  },
  chatDrawerToggle: {
    position: 'absolute',
    left: 0,
    zIndex: 50,
    width: 36,
    height: 92,
    borderWidth: 2,
    borderLeftWidth: 0,
    borderTopRightRadius: 14,
    borderBottomRightRadius: 14,
    borderColor: '#70411f',
    backgroundColor: '#f29b22',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatDrawerToggleText: { color: '#fff7e8', fontSize: 36, lineHeight: 42, fontWeight: '900' },
  cropProgressAccessibilityTarget: { position: 'absolute' },
  cropReadyLabel: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#563722',
    borderRadius: 3,
    backgroundColor: '#ffe66b',
  },
  cropReadyText: { color: '#563722', fontWeight: '900', lineHeight: 9 },
  feedDogButton: { alignItems: 'center', justifyContent: 'center' },
  feedDogCost: { color: '#573722', fontWeight: '900', textAlign: 'center' },
  currencyText: { color: '#573722', fontSize: 10, fontWeight: '900' },
  hintBox: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
    borderWidth: 2,
    borderColor: '#82513a',
    borderRadius: 8,
    backgroundColor: '#fff0d6',
  },
  hintText: { color: '#553a2a', fontSize: 8, fontWeight: '800', textAlign: 'center' },
  dogNoticeBox: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderWidth: 2,
    borderColor: '#82513a',
    borderRadius: 8,
    backgroundColor: '#fff0d6',
  },
  dogNoticeText: { flex: 1, color: '#553a2a', fontWeight: '800', textAlign: 'left' },
  dogNoticeDismiss: {
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: '#82513a',
    borderRadius: 6,
    backgroundColor: '#e6c79e',
  },
  dogNoticeDismissText: { color: '#553a2a', fontWeight: '800' },
  placementBanner: {
    position: 'absolute',
    alignItems: 'center',
    gap: 5,
    padding: 7,
    borderWidth: 2,
    borderColor: '#82513a',
    borderRadius: 10,
    backgroundColor: '#fff0d6',
  },
  placementPrompt: { color: '#553a2a', fontWeight: '900', textAlign: 'center' },
  shovelTarget: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderRadius: 6,
  },
  placementCellHighlight: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderRadius: 3,
  },
  placementPreviewLabel: {
    color: '#fff8dc',
    fontSize: 8,
    fontWeight: '900',
    textShadowColor: '#3c3020',
    textShadowRadius: 2,
  },
  placementConfirm: {
    position: 'absolute',
    zIndex: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
    padding: 4,
    borderWidth: 2,
    borderColor: '#82513a',
    borderRadius: 10,
    backgroundColor: '#fff0d6',
    elevation: 8,
  },
  placementConfirmButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderRadius: 9,
  },
  placementConfirmOkay: {
    borderColor: '#3e7d35',
    backgroundColor: '#9cdb76',
  },
  placementConfirmDisabled: {
    borderColor: '#927c68',
    backgroundColor: '#c8bba9',
  },
  placementConfirmCancel: {
    borderColor: '#9c4c41',
    backgroundColor: '#f3a08c',
  },
  placementConfirmOkayText: {
    color: '#2e5c2a',
    fontSize: 27,
    fontWeight: '900',
    lineHeight: 32,
  },
  placementConfirmCancelText: {
    color: '#71352e',
    fontSize: 23,
    fontWeight: '900',
    lineHeight: 29,
  },
  placementRotateText: {
    color: '#573722',
    fontSize: 25,
    fontWeight: '900',
    lineHeight: 30,
  },
  scrim: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
    backgroundColor: 'rgba(42,43,35,0.52)',
  },
  panel: {
    maxHeight: '94%',
    padding: 18,
    borderWidth: 4,
    borderColor: '#8b5135',
    borderRadius: 22,
    backgroundColor: '#fff0d6',
    elevation: 8,
  },
  marketPanel: {
    borderWidth: 0,
    borderRadius: 20,
    backgroundColor: '#fff0d6',
  },
  marketPanelArt: {
    ...StyleSheet.absoluteFill,
    width: '100%',
    height: '100%',
  },
  panelHeader: {
    minHeight: 42,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 2,
    borderBottomColor: '#e5c4a0',
  },
  panelContent: { paddingBottom: 4 },
  marketPanelContent: { width: '100%', flexGrow: 1 },
  marketContent: { position: 'relative', width: '100%' },
  marketPanelHeader: {
    minHeight: 48,
    justifyContent: 'center',
    borderBottomWidth: 0,
  },
  marketPanelTitle: {
    color: '#fff0d6',
    textAlign: 'center',
    textShadowColor: '#573722',
    textShadowRadius: 3,
  },
  marketCloseButton: { position: 'absolute', right: 0, zIndex: 2 },
  marketBanner: {
    minHeight: 66,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 8,
    borderWidth: 2,
    borderColor: '#d8b48d',
    borderRadius: 12,
    backgroundColor: 'rgba(255, 231, 199, 0.94)',
  },
  marketCat: { width: 52, height: 52 },
  marketBannerCopy: { flex: 1 },
  marketBannerTitle: { color: '#573722', fontSize: 13, fontWeight: '900' },
  marketBannerBalance: { marginTop: 2, color: '#806047', fontSize: 12, fontWeight: '800' },
  marketCoinStack: { width: 46, height: 46 },
  marketInstruction: { marginVertical: 7, color: '#68452f', fontSize: 12, textAlign: 'center' },
  marketRow: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#ead4b5',
  },
  marketCropArt: { width: 40, height: 40 },
  marketCropCopy: { flex: 1 },
  marketCropName: { color: '#573722', fontSize: 13, fontWeight: '900' },
  marketCropDetail: { marginTop: 2, color: '#806047', fontSize: 10, fontWeight: '700' },
  marketQuantityButton: {
    width: 36,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  marketQuantityIcon: { width: 30, height: 30 },
  marketQuantity: {
    minWidth: 26,
    color: '#573722',
    fontSize: 14,
    fontWeight: '900',
    textAlign: 'center',
  },
  marketSelectionTotal: {
    marginTop: 10,
    color: '#573722',
    fontSize: 13,
    fontWeight: '900',
    textAlign: 'center',
  },
  marketActions: { flexDirection: 'row', gap: 10, marginTop: 9 },
  marketSellButton: {
    minHeight: 44,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  marketSellArt: { width: 120, height: 38 },
  marketSellAllArt: { width: 132, height: 40 },
  marketFlyingCoin: {
    position: 'absolute',
    top: 58,
    left: 18,
    zIndex: 2,
    width: 30,
    height: 30,
  },
  panelTitle: { color: '#573722', fontSize: 23, fontWeight: '900' },
  closeButton: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionLabel: { marginTop: 9, marginBottom: 6, color: '#68452f', fontSize: 14, fontWeight: '900' },
  shopTabs: { flexDirection: 'row', gap: 8, marginBottom: 4 },
  shopTab: {
    minHeight: 34,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#c9946f',
    borderRadius: 10,
    backgroundColor: '#ffe7c7',
  },
  activeShopTab: { borderColor: '#669b43', backgroundColor: '#e8f4c9' },
  shopTabText: { color: '#573722', fontSize: 12, fontWeight: '900' },
  cardRow: { flexDirection: 'row', gap: 8, justifyContent: 'space-between' },
  itemCard: {
    minWidth: 82,
    flex: 1,
    minHeight: 96,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
    borderWidth: 2,
    borderColor: '#c9946f',
    borderRadius: 12,
    backgroundColor: '#ffe7c7',
  },
  selectedItemCard: { borderColor: '#669b43', backgroundColor: '#e8f4c9' },
  lockedCard: { opacity: 0.55 },
  itemArt: { width: 38, height: 38 },
  itemCount: { color: '#68452f', fontSize: 12, fontWeight: '900' },
  itemName: { color: '#68452f', fontSize: 10, fontWeight: '700' },
  lockedLabel: { color: '#8c4d39', fontSize: 9, fontWeight: '900' },
  inventoryFootnote: { marginTop: 8, color: '#805f45', fontSize: 12, textAlign: 'center' },
  shopRow: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingVertical: 5,
    borderBottomWidth: 1,
    borderBottomColor: '#ead4b5',
  },
  seedSellerBanner: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 10,
    borderWidth: 2,
    borderColor: '#d8b48d',
    borderRadius: 12,
    backgroundColor: '#ffe7c7',
  },
  seedSellerFrog: { width: 54, height: 54 },
  seedSellerCopy: { flex: 1 },
  seedShopRow: {
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: '#ead4b5',
  },
  seedShopItem: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  seedShopFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginLeft: 46,
    marginTop: 4,
  },
  seedQuantityPicker: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  seedQuantityButton: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#b8845c',
    borderRadius: 7,
    backgroundColor: '#f5d4a7',
  },
  seedQuantityButtonText: { color: '#573722', fontSize: 17, lineHeight: 20, fontWeight: '900' },
  seedQuantityText: {
    minWidth: 30,
    color: '#573722',
    fontSize: 12,
    fontWeight: '900',
    textAlign: 'center',
  },
  seedPurchaseTotal: { color: '#573722', fontSize: 11, fontWeight: '900' },
  gardenShopCard: {
    marginTop: 7,
    padding: 9,
    borderWidth: 2,
    borderColor: '#d8b48d',
    borderRadius: 12,
    backgroundColor: '#ffe7c7',
  },
  gardenShopItem: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  gardenShopArt: { width: 42, height: 42 },
  gardenShopActions: { flexDirection: 'row', gap: 8, marginTop: 8 },
  gardenShopAction: {
    minHeight: 34,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#567e35',
    borderRadius: 10,
    backgroundColor: '#a5d978',
  },
  gardenShopActionText: { color: '#3f552e', fontSize: 11, fontWeight: '900' },
  shopArt: { width: 38, height: 38 },
  shopCopy: { flex: 1 },
  shopName: { color: '#573722', fontSize: 13, fontWeight: '900' },
  shopDetail: { marginTop: 2, color: '#806047', fontSize: 10 },
  requestIntro: { marginVertical: 5, color: '#806047', fontSize: 12, textAlign: 'center' },
  panelIntro: { marginBottom: 8, color: '#806047', fontSize: 12, textAlign: 'center' },
  dailyGiftCard: {
    minHeight: 66,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 9,
    borderWidth: 2,
    borderColor: '#d8b48d',
    borderRadius: 12,
    backgroundColor: '#ffe7c7',
  },
  dailyGiftCopy: { flex: 1 },
  dailyTaskRow: {
    minHeight: 66,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 7,
    padding: 9,
    borderWidth: 2,
    borderColor: '#d8b48d',
    borderRadius: 12,
    backgroundColor: '#fff8e9',
  },
  dailyTaskCopy: { flex: 1, gap: 3 },
  dailyTaskTrack: {
    height: 8,
    overflow: 'hidden',
    borderRadius: 5,
    backgroundColor: '#e3d2b4',
  },
  dailyTaskFill: { height: '100%', borderRadius: 5, backgroundColor: '#8ecf66' },
  dailyTaskReward: { minWidth: 74, alignItems: 'center' },
  dailyTaskGems: { color: '#82602c', fontSize: 11, fontWeight: '900' },
  dailyTaskStatus: { marginTop: 2, color: '#567e35', fontSize: 9, fontWeight: '900' },
  careActionButton: {
    minHeight: 34,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    borderWidth: 2,
    borderColor: '#789b55',
    borderRadius: 10,
    backgroundColor: '#c8e6a2',
  },
  careActionText: { color: '#3f552e', fontSize: 11, fontWeight: '900', textAlign: 'center' },
  requestCard: {
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
    padding: 8,
    borderWidth: 2,
    borderColor: '#d8b48d',
    borderRadius: 14,
    backgroundColor: '#ffe7c7',
  },
  selectedRequestCard: { borderColor: '#9bbc70' },
  requestAnimalArt: { width: 46, height: 46 },
  requestCopy: { flex: 1 },
  requestInventory: { marginTop: 3, color: '#68452f', fontSize: 10, fontWeight: '700' },
  requestReward: { marginTop: 3, color: '#567e35', fontSize: 10, fontWeight: '900' },
  requestDeliverButton: {
    minWidth: 68,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
    borderWidth: 2,
    borderColor: '#567e35',
    borderRadius: 10,
    backgroundColor: '#a5d978',
  },
  requestDeliverText: { color: '#3f552e', fontSize: 10, fontWeight: '900', textAlign: 'center' },
  wardrobePreview: {
    minHeight: 104,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 6,
    borderRadius: 14,
    backgroundColor: '#ffe7c7',
  },
  wardrobePreviewCanvas: { width: 96, height: 96, borderRadius: 12, backgroundColor: '#e8f4c9' },
  wardrobePreviewCopy: { flex: 1, gap: 3 },
  wardrobeBalance: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  wardrobeBalanceText: { color: '#68452f', fontSize: 11, fontWeight: '900' },
  wardrobeRow: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#ead4b5',
  },
  wardrobeItemSelector: {
    minHeight: 48,
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 5,
    borderWidth: 2,
    borderColor: 'transparent',
    borderRadius: 11,
  },
  selectedWardrobeItem: { borderColor: '#9bbc70', backgroundColor: '#f1f7df' },
  wardrobeIcon: { width: 42, height: 42 },
  wardrobeItemCopy: { flex: 1 },
  wardrobeAction: {
    minWidth: 66,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 7,
    borderWidth: 2,
    borderColor: '#567e35',
    borderRadius: 11,
    backgroundColor: '#a5d978',
  },
  equippedAction: { borderColor: '#a9683e', backgroundColor: '#f3bd76' },
  wardrobeActionText: { color: '#3f552e', fontSize: 11, fontWeight: '900' },
  buyButton: {
    minWidth: 62,
    minHeight: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#567e35',
    borderRadius: 11,
    backgroundColor: '#a5d978',
  },
  sellButton: {
    minWidth: 62,
    minHeight: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#a9683e',
    borderRadius: 11,
    backgroundColor: '#f3bd76',
  },
  disabledButton: { opacity: 0.5 },
  buyButtonText: { color: '#3f552e', fontSize: 12, fontWeight: '900' },
  settingRow: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#ead4b5',
  },
  settingLabel: { color: '#573722', fontSize: 18, fontWeight: '700' },
  friendsHudButton: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#6d422c',
    backgroundColor: '#f6d8ad',
    elevation: 4,
  },
  friendsHudIcon: { resizeMode: 'contain' },
  mailboxGiftDot: {
    position: 'absolute',
    borderColor: '#fff8e9',
    backgroundColor: '#e53935',
    elevation: 5,
  },
  resetButton: {
    minHeight: 42,
    marginTop: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#9e4439',
    borderRadius: 14,
    backgroundColor: '#f4a39a',
  },
  resetText: { color: '#573722', fontSize: 16, fontWeight: '800' },
  helpButton: {
    minHeight: 42,
    marginTop: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#c29a69',
    borderRadius: 14,
    backgroundColor: '#f4e6c8',
  },
  helpText: { color: '#573722', fontSize: 16, fontWeight: '800' },
  friendGardenVisit: { flex: 1, overflow: 'hidden', backgroundColor: '#78c6e7' },
  friendGardenLoading: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  friendGardenHeader: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderWidth: 2,
    borderColor: '#82513a',
    borderRadius: 10,
    backgroundColor: '#fff0d6',
  },
  friendGardenClose: { minWidth: 58, minHeight: 36, justifyContent: 'center' },
  friendGardenCloseText: { color: '#573722', fontSize: 13, fontWeight: '900' },
  friendGardenTitle: { flex: 1, alignItems: 'center' },
  friendGardenName: { color: '#573722', fontSize: 16, fontWeight: '900' },
  friendGardenStatus: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  friendGardenStatusIcon: { width: 18, height: 18, resizeMode: 'contain' },
  friendGardenStatusText: { color: '#63452f', fontSize: 11, fontWeight: '800' },
  friendGardenMessageBox: {
    position: 'absolute',
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderWidth: 2,
    borderColor: '#82513a',
    borderRadius: 8,
    backgroundColor: '#fff0d6',
  },
  friendGardenMessage: { color: '#553a2a', fontSize: 13, fontWeight: '800', textAlign: 'center' },
  friendGardenCollect: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 52,
    paddingHorizontal: 8,
    borderWidth: 2,
    borderColor: '#82513a',
    borderRadius: 12,
    backgroundColor: '#fff0d6',
    elevation: 4,
  },
  friendGardenCollectIcon: { width: 38, height: 38, resizeMode: 'contain' },
  friendGardenCollectText: { color: '#573722', fontSize: 12, fontWeight: '900' },
});
