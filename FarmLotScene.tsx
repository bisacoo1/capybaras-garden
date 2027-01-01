import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  PanResponder,
  PixelRatio,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type PanResponderGestureState,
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  CROPS,
  type CropType,
  type FertilizerType,
  type PlayerPosition,
} from './gameRules';
import { useGameStore } from './gameStore';
import {
  FARM_FIELD,
  FARM_GATE,
  FARM_ORCHARD_SPOTS,
  FARM_PARKING,
  FARM_SNOW_TRUCK_PRICE,
  FARM_SNOW_TRUCK_START,
  FARM_TRACTOR_START,
  FARM_TREE_PRICE,
  FARM_WORLD_COLS,
  FARM_WORLD_ROWS,
  findFarmPath,
  getChristmasSnowDepth,
  getFarmCropGrowth,
  getFarmTreeGrowth,
  getFarmTreeStage,
  getFarmTreeFruitRegrowMs,
  isFarmTreeFruitReady,
  isFarmOrchardMarkerCell,
  isSnowCleared,
  getSnowSeasonKey,
  selectFarmPlowTiles,
  type FarmCell,
  type FarmEdge,
  type FarmLotSave,
  type FarmTreeType,
} from './farmLotRules';
import {
  playSoundEffect,
  startLoopingSoundEffect,
  stopSoundEffect,
} from './soundEffects';
import {
  WARDROBE_BODY_ASSETS,
  WARDROBE_ITEM_ASSETS,
} from './wardrobeAssets';
import { WARDROBE_SLOTS, type EquippedOutfits } from './wardrobe';
import { GIRL_WARDROBE_SLOTS, type GirlEquippedOutfits } from './girlWardrobe';
import {
  GIRL_WARDROBE_BODY_ASSETS,
  GIRL_WARDROBE_ITEM_ASSETS,
} from './girlWardrobeAssets';

type FarmBuildMode = 'tractor' | 'soil' | 'tree' | 'fence' | 'remove' | 'snow' | null;
type FarmActionMode = 'hand' | 'water' | 'fertilize';
type Selection = { first: FarmCell; last: FarmCell; edge: FarmEdge };
type VehicleMotion = {
  type: 'tractor' | 'snowTruck';
  cell: FarmCell;
  facingRight: boolean;
  frame: 0 | 1;
};
type SceneLayout = { tilePixels: number; offsetX: number; offsetY: number };
type FarmCropGrowthIndicator = {
  key: string;
  col: number;
  row: number;
  crop: CropType;
  progress: number;
  needsWater: boolean;
  ripe: boolean;
};
type FarmTreeGrowthIndicator = {
  spot: string;
  col: number;
  row: number;
  type: FarmTreeType;
  progress: number;
  needsWater: boolean;
  ripe: boolean;
};

const FARM_BUTTONS = {
  tractor: require('./assets_new/farm_lot/ui/btn_tractor.png'),
  soil: require('./assets_new/farm_lot/ui/btn_soil.png'),
  tree: require('./assets_new/farm_lot/ui/btn_tree.png'),
  fence: require('./assets_new/farm_lot/ui/btn_fence.png'),
  remove: require('./assets_new/farm_lot/ui/btn_remove.png'),
  snowTruck: require('./assets_new/farm_lot/xmas/ui/btn_snow_truck.png'),
  confirm: require('./assets_new/farm_lot/ui/btn_confirm.png'),
  cancel: require('./assets_new/farm_lot/ui/btn_cancel.png'),
};
const FARM_XMAS_BUTTONS = {
  tractor: require('./assets_new/farm_lot/xmas/ui/btn_tractor.png'),
  soil: require('./assets_new/farm_lot/xmas/ui/btn_soil.png'),
  tree: require('./assets_new/farm_lot/xmas/ui/btn_tree.png'),
  fence: require('./assets_new/farm_lot/xmas/ui/btn_fence.png'),
  remove: require('./assets_new/farm_lot/xmas/ui/btn_remove.png'),
  snowTruck: require('./assets_new/farm_lot/xmas/ui/btn_snow_truck.png'),
  confirm: require('./assets_new/farm_lot/xmas/ui/btn_confirm.png'),
  cancel: require('./assets_new/farm_lot/xmas/ui/btn_cancel.png'),
};
const FARM_ACTION_ICONS = {
  hand: require('./assets_new/ui/action_hand.png'),
  water: require('./assets_new/ui/action_water.png'),
  fertilize: require('./assets_new/fertilizer/ui/btn_fertilize.png'),
};
const FARM_BUTTON_LABELS: Record<Exclude<FarmBuildMode, null>, string> = {
  tractor: 'Tractor',
  soil: 'Soil',
  tree: 'Tree',
  fence: 'Fence',
  remove: 'Remove',
  snow: 'Snow',
};
const TREE_TYPES: FarmTreeType[] = ['apple', 'orange', 'mango'];
const CROP_TYPES = Object.keys(CROPS) as CropType[];
const FARM_SEED_IMAGES: Record<CropType, number> = {
  carrot: require('./assets_new/items/seeds_carrot.png'),
  daisy: require('./assets_new/items/seeds_daisy.png'),
  strawberry: require('./assets_new/items/seeds_strawberry.png'),
  sunflower: require('./assets_new/items/seeds_sunflower.png'),
  cabbage: require('./assets_new/items/seeds_cabbage.png'),
  corn: require('./assets_new/items/seeds_corn.png'),
  eggplant: require('./assets_new/items/seeds_eggplant.png'),
  pumpkin: require('./assets_new/items/seeds_pumpkin.png'),
  watermelon: require('./assets_new/items/seeds_watermelon.png'),
  pineapple: require('./assets_new/items/seeds_pineapple.png'),
};
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const clampCameraAxis = (value: number, visibleTiles: number, worldTiles: number) =>
  visibleTiles >= worldTiles
    ? worldTiles / 2
    : clamp(value, visibleTiles / 2, worldTiles - visibleTiles / 2);
const FARM_TILE_SIZE = 24;
const MAX_GARDEN_SCALE = 192 / 40;
const FARM_CAMERA_ZOOM = 1.1;
const CAMERA_VERTICAL_PADDING_TILES = 0.5;
const NON_INTERACTIVE_CANVAS_STYLE = {
  position: 'absolute' as const,
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
  pointerEvents: 'none' as const,
};
const FARM_FIELD_CAMERA_CENTER = {
  col: FARM_FIELD.left + FARM_FIELD.width / 2,
  row: FARM_FIELD.top + FARM_FIELD.height / 2 + CAMERA_VERTICAL_PADDING_TILES / 2,
};
const keyForCell = (cell: FarmCell) => `${cell.col},${cell.row}`;
const cellAtPoint = (x: number, y: number, layout: SceneLayout): FarmCell => ({
  col: Math.floor((x - layout.offsetX) / layout.tilePixels),
  row: Math.floor((y - layout.offsetY) / layout.tilePixels),
});
const getNearestEdge = (x: number, y: number, cell: FarmCell): FarmEdge => {
  const localX = x - cell.col;
  const localY = y - cell.row;
  const distances = [
    { edge: 'top' as const, distance: localY },
    { edge: 'right' as const, distance: 1 - localX },
    { edge: 'bottom' as const, distance: 1 - localY },
    { edge: 'left' as const, distance: localX },
  ];
  return distances.reduce((nearest, current) =>
    current.distance < nearest.distance ? current : nearest,
  ).edge;
};
const nearestOrchardSpot = (cell: FarmCell) =>
  FARM_ORCHARD_SPOTS.reduce((nearest, spot) =>
    Math.hypot(spot.col - cell.col, spot.row - cell.row) <
    Math.hypot(nearest.col - cell.col, nearest.row - cell.row)
      ? spot
      : nearest,
  );

export default function FarmLotScene({
  winterTheme,
  equippedOutfits,
  capybaraType,
  girlEquippedOutfits,
  onExit,
}: {
  winterTheme: boolean;
  equippedOutfits: EquippedOutfits;
  capybaraType: 'boy' | 'girl';
  girlEquippedOutfits: GirlEquippedOutfits;
  onExit: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  const insets = useSafeAreaInsets();
  const buildToolCount = winterTheme ? 3 : 2;
  const buildToolGap = isLandscape ? 4 : 6;
  const buildToolbarTop = insets.top + 136;
  const buildToolbarBottom = insets.bottom + 8;
  const widthLimitedBuildToolSize =
    (width -
      insets.left -
      insets.right -
      16 -
      (buildToolCount - 1) * buildToolGap) /
    buildToolCount;
  const heightLimitedBuildToolSize =
    (height -
      buildToolbarTop -
      buildToolbarBottom -
      8 -
      (buildToolCount - 1) * buildToolGap) /
    buildToolCount;
  const responsiveBuildToolSize = isLandscape
    ? Math.max(30, Math.min(36, widthLimitedBuildToolSize, heightLimitedBuildToolSize))
    : Math.max(36, Math.min(40, widthLimitedBuildToolSize));
  const actionBarWidth = isLandscape ? 76 : responsiveBuildToolSize + 12;
  const actionControlSize = Math.max(36, Math.min(44, actionBarWidth - 8));
  const buildToolSize = actionControlSize;
  const buildToolIconSize = actionControlSize - 4;
  const cameraViewportWidth = Math.max(
    1,
    width -
      insets.left -
      insets.right -
      buildToolSize -
      actionBarWidth -
      24,
  );
  const bottomBuildToolSize = Math.min(
    actionControlSize,
    Math.max(36, (cameraViewportWidth - 12) / 3),
  );
  const bottomBuildToolbarWidth = bottomBuildToolSize * 3 + 12;
  const cameraCenterX =
    (insets.left +
      buildToolSize +
      12 +
      width -
      insets.right -
      actionBarWidth -
      12) /
    2;
  const farm = useGameStore((state) => state.farmLot);
  const coins = useGameStore((state) => state.coins);
  const level = useGameStore((state) => state.level);
  const seeds = useGameStore((state) => state.seeds);
  const selectedSeed = useGameStore((state) => state.selectedSeed);
  const fertilizerInventory = useGameStore((state) => state.fertilizerInventory);
  const setFarmLot = useGameStore((state) => state.setFarmLot);
  const confirmFarmPlow = useGameStore((state) => state.confirmFarmPlow);
  const tillFarmTile = useGameStore((state) => state.tillFarmTile);
  const clearFarmSnowTile = useGameStore((state) => state.clearFarmSnowTile);
  const confirmFarmSnowClearing = useGameStore((state) => state.confirmFarmSnowClearing);
  const plantFarmCrop = useGameStore((state) => state.plantFarmCrop);
  const waterFarmCrop = useGameStore((state) => state.waterFarmCrop);
  const fertilizeFarmCrop = useGameStore((state) => state.fertilizeFarmCrop);
  const harvestFarmCrop = useGameStore((state) => state.harvestFarmCrop);
  const plantFarmTree = useGameStore((state) => state.plantFarmTree);
  const waterFarmTree = useGameStore((state) => state.waterFarmTree);
  const harvestFarmTree = useGameStore((state) => state.harvestFarmTree);
  const toggleChristmasTheme = useGameStore((state) => state.toggleChristmasTheme);
  const selectSeed = useGameStore((state) => state.selectSeed);
  const [clockNow, setClockNow] = useState(Date.now);
  const [winterFrame, setWinterFrame] = useState<0 | 1>(0);
  const [player, setPlayer] = useState(farm.player);
  const [camera, setCamera] = useState(FARM_FIELD_CAMERA_CENTER);
  const [isMoving, setIsMoving] = useState(false);
  const [playerFacingRight, setPlayerFacingRight] = useState(false);
  const [playerFrame, setPlayerFrame] = useState(0);
  const [actionMode, setActionMode] = useState<FarmActionMode>('hand');
  const [buildMode, setBuildMode] = useState<FarmBuildMode>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [treeType, setTreeType] = useState<FarmTreeType>('apple');
  const [fertilizerType, setFertilizerType] = useState<FertilizerType>('basic');
  const [seedPickerOpen, setSeedPickerOpen] = useState(false);
  const [hint, setHint] = useState('');
  const [vehicle, setVehicle] = useState<VehicleMotion | null>(null);
  const [operationCells, setOperationCells] = useState<FarmCell[]>([]);
  const [processedCells, setProcessedCells] = useState<FarmCell[]>([]);
  const [busy, setBusy] = useState(false);
  const [panResponder, setPanResponder] = useState<ReturnType<typeof PanResponder.create> | null>(
    null,
  );
  const playerRef = useRef(player);
  const cameraRef = useRef(camera);
  const previousOrientationRef = useRef(isLandscape);
  const buildModeRef = useRef(buildMode);
  const selectionStartRef = useRef<Selection | null>(null);
  const snowDragRef = useRef(false);
  const panStartRef = useRef<{ x: number; y: number; camera: { col: number; row: number } } | null>(
    null,
  );
  const panningRef = useRef(false);
  const layoutRef = useRef<SceneLayout>({ tilePixels: 24, offsetX: 0, offsetY: 0 });
  const handleTapRef = useRef<(x: number, y: number) => void>(() => {});
  const movementFrameRef = useRef<number | null>(null);
  const moveArrivalRef = useRef<(() => void) | null>(null);
  const operationTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const hintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const movingRef = useRef(false);
  const rawScale = Math.min(
    cameraViewportWidth / (FARM_FIELD.width * FARM_TILE_SIZE),
    height /
      ((FARM_FIELD.height + CAMERA_VERTICAL_PADDING_TILES) * FARM_TILE_SIZE) *
      FARM_CAMERA_ZOOM,
    MAX_GARDEN_SCALE,
  );
  const tilePixels =
    Math.max(1, Math.floor(FARM_TILE_SIZE * rawScale * PixelRatio.get())) / PixelRatio.get();
  const clampCamera = useCallback(
    (next: { col: number; row: number }) => ({
      col: clampCameraAxis(next.col, cameraViewportWidth / tilePixels, FARM_WORLD_COLS),
      row: clampCameraAxis(next.row, height / tilePixels, FARM_WORLD_ROWS),
    }),
    [cameraViewportWidth, height, tilePixels],
  );
  const updateCamera = useCallback(
    (next: { col: number; row: number }) => {
      const bounded = clampCamera(next);
      if (bounded.col === cameraRef.current.col && bounded.row === cameraRef.current.row) return;
      cameraRef.current = bounded;
      setCamera(bounded);
    },
    [clampCamera],
  );
  useEffect(() => {
    if (previousOrientationRef.current === isLandscape) return;
    previousOrientationRef.current = isLandscape;
    updateCamera(FARM_FIELD_CAMERA_CENTER);
  }, [isLandscape, updateCamera]);
  const boundedCamera = clampCamera(camera);
  const offsetX = PixelRatio.roundToNearestPixel(cameraCenterX - boundedCamera.col * tilePixels);
  const offsetY = PixelRatio.roundToNearestPixel(height / 2 - boundedCamera.row * tilePixels);
  const layout = useMemo(
    () => ({ tilePixels, offsetX, offsetY }),
    [tilePixels, offsetX, offsetY],
  );
  const gateNearby =
    Math.hypot(player.col + 0.75 - (FARM_GATE.col + 0.5), player.row + 0.75 - (FARM_GATE.row + 0.5)) < 2.5 ||
    Boolean(vehicle && Math.hypot(vehicle.cell.col - FARM_GATE.col, vehicle.cell.row - FARM_GATE.row) < 4);

  const snowDepth = getChristmasSnowDepth(clockNow, winterTheme);
  const snowSeason = winterTheme ? getSnowSeasonKey(clockNow) : null;
  const availableSnowTiles = useMemo(
    () =>
      snowDepth === null
        ? []
        : farm.soilTiles.filter((cell) => !isSnowCleared(farm, cell, snowSeason)),
    [farm, snowDepth, snowSeason],
  );
  const selectedPlowTiles = useMemo(
    () => (selection ? selectFarmPlowTiles(farm, selection.first, selection.last) : []),
    [farm, selection],
  );
  const selectedSnowTiles = useMemo(
    () =>
      selection
        ? availableSnowTiles.filter(
            (cell) =>
              cell.col >= Math.min(selection.first.col, selection.last.col) &&
              cell.col <= Math.max(selection.first.col, selection.last.col) &&
              cell.row >= Math.min(selection.first.row, selection.last.row) &&
              cell.row <= Math.max(selection.first.row, selection.last.row),
          )
        : [],
    [availableSnowTiles, selection],
  );
  const selectedCell = selection?.first ?? null;
  const selectedSpot = selectedCell
    ? nearestOrchardSpot(selectedCell)
    : null;
  const selectedEdge = selection?.edge ?? null;
  const selectedCrop = selectedCell ? farm.crops[keyForCell(selectedCell)] : null;
  const selectedTree = selectedSpot
    ? farm.trees.find(
        (tree) =>
          tree.spot === `${selectedSpot.col},${selectedSpot.row}` &&
          Math.hypot(selectedSpot.col - selectedCell!.col, selectedSpot.row - selectedCell!.row) <= 2,
      )
    : null;
  const selectedTileValid =
    buildMode === 'soil'
      ? Boolean(
          selectedCell &&
            farm.soilTiles.some((cell) => keyForCell(cell) === keyForCell(selectedCell)) &&
            !farm.tilledTiles.some((cell) => keyForCell(cell) === keyForCell(selectedCell)) &&
            !selectedCrop?.crop &&
            !(snowDepth && selectedCell && !isSnowCleared(farm, selectedCell, snowSeason)),
        )
      : buildMode === 'tree'
        ? Boolean(
            selectedCell &&
              selectedSpot &&
              isFarmOrchardMarkerCell(selectedCell, selectedSpot) &&
              !farm.trees.some((tree) => tree.spot === `${selectedSpot.col},${selectedSpot.row}`),
          )
        : buildMode === 'fence'
          ? Boolean(
              selectedCell &&
                !farm.fences.some(
                  (fence) =>
                    fence.col === selectedCell.col &&
                    fence.row === selectedCell.row &&
                    fence.edge === selectedEdge,
                ),
            )
          : buildMode === 'remove'
            ? Boolean(
                selectedTree ||
                  (selectedCell &&
                    farm.tilledTiles.some((cell) => keyForCell(cell) === keyForCell(selectedCell)) &&
                    !selectedCrop?.crop) ||
                  (selectedCell &&
                    farm.fences.some(
                      (fence) =>
                        fence.col === selectedCell.col &&
                        fence.row === selectedCell.row &&
                        fence.edge === selectedEdge,
                    )),
              )
            : buildMode === 'tractor'
              ? selectedPlowTiles.length > 0
              : buildMode === 'snow'
                ? farm.snowTruckOwned
                  ? selectedSnowTiles.length > 0
                  : selectedSnowTiles.length > 0
                : false;
  const tractorTotal = farm.tractorOwned ? selectedPlowTiles.length * 10 : 1500 + selectedPlowTiles.length * 10;
  const snowTruckTotal = farm.snowTruckOwned ? 0 : 800;
  const confirmCost =
    buildMode === 'tractor'
      ? tractorTotal
      : buildMode === 'snow' && farm.snowTruckOwned
        ? snowTruckTotal
        : buildMode === 'soil'
          ? 10
          : buildMode === 'snow'
            ? snowTruckTotal
            : buildMode === 'tree'
              ? FARM_TREE_PRICE
            : 0;
  const confirmDisabled =
    !selectedTileValid ||
    (buildMode !== 'snow' && buildMode !== 'tractor' && coins < confirmCost) ||
    ((buildMode === 'snow' || buildMode === 'tractor') && coins < confirmCost);
  const previewValidCells = useMemo<FarmCell[]>(() => {
    if (buildMode === 'tractor') return selectedPlowTiles;
    if (buildMode === 'snow') return selectedSnowTiles;
    if (buildMode === 'tree') {
      return selectedTileValid && selectedSpot ? [selectedSpot] : [];
    }
    return selectedTileValid && selectedCell ? [selectedCell] : [];
  }, [
    buildMode,
    selectedCell,
    selectedPlowTiles,
    selectedSnowTiles,
    selectedSpot,
    selectedTileValid,
  ]);
  const previewInvalidCells = useMemo<FarmCell[]>(() => {
    if (buildMode === 'tractor') {
      return selection
        ? farm.soilTiles.filter(
            (cell) =>
              cell.col >= Math.min(selection.first.col, selection.last.col) &&
              cell.col <= Math.max(selection.first.col, selection.last.col) &&
              cell.row >= Math.min(selection.first.row, selection.last.row) &&
              cell.row <= Math.max(selection.first.row, selection.last.row) &&
              !selectedPlowTiles.some((valid) => keyForCell(valid) === keyForCell(cell)),
          )
        : [];
    }
    if (buildMode === 'snow') {
      return selection
        ? farm.soilTiles.filter(
            (cell) =>
              cell.col >= Math.min(selection.first.col, selection.last.col) &&
              cell.col <= Math.max(selection.first.col, selection.last.col) &&
              cell.row >= Math.min(selection.first.row, selection.last.row) &&
              cell.row <= Math.max(selection.first.row, selection.last.row) &&
              !selectedSnowTiles.some((valid) => keyForCell(valid) === keyForCell(cell)),
          )
        : [];
    }
    return selection && selectedCell && !selectedTileValid ? [selectedCell] : [];
  }, [
    buildMode,
    farm.soilTiles,
    selectedCell,
    selectedPlowTiles,
    selectedSnowTiles,
    selectedTileValid,
    selection,
  ]);
  const cropGrowthIndicators = useMemo<FarmCropGrowthIndicator[]>(
    () =>
      Object.entries(farm.crops).flatMap(([key, plot]) => {
        if (!plot.crop) return [];
        const [col, row] = key.split(',').map(Number);
        if (!Number.isInteger(col) || !Number.isInteger(row)) return [];
        const growth = getFarmCropGrowth(plot, clockNow);
        if (!growth) return [];
        return [{
          key,
          col,
          row,
          crop: plot.crop,
          progress: growth.progress,
          needsWater: growth.needsWater,
          ripe: growth.ripe,
        }];
      }),
    [farm.crops, clockNow],
  );
  const treeGrowthIndicators = useMemo<FarmTreeGrowthIndicator[]>(
    () =>
      farm.trees.flatMap((tree) => {
        const [col, row] = tree.spot.split(',').map(Number);
        if (!Number.isInteger(col) || !Number.isInteger(row)) return [];
        const growth = getFarmTreeGrowth(tree, clockNow);
        return [{
          spot: tree.spot,
          col,
          row,
          type: tree.type,
          progress: growth.progress,
          needsWater: growth.needsWater,
          ripe: growth.ripe,
        }];
      }),
    [farm.trees, clockNow],
  );

  useEffect(() => {
    const clock = setInterval(() => setClockNow(Date.now()), 1000);
    const blink = winterTheme
      ? setInterval(() => setWinterFrame((frame) => (frame === 0 ? 1 : 0)), 450)
      : null;
    return () => {
      clearInterval(clock);
      if (blink) clearInterval(blink);
    };
  }, [winterTheme]);

  useEffect(
    () => () => {
      if (movementFrameRef.current !== null) cancelAnimationFrame(movementFrameRef.current);
      if (operationTimerRef.current) clearInterval(operationTimerRef.current);
      if (hintTimerRef.current) clearTimeout(hintTimerRef.current);
      stopSoundEffect('tractor_engine_loop');
      stopSoundEffect('truck_engine_loop');
    },
    [],
  );

  const showHint = (message: string) => {
    setHint(message);
    if (hintTimerRef.current) clearTimeout(hintTimerRef.current);
    hintTimerRef.current = setTimeout(() => setHint(''), 2200);
  };

  const followPlayer = useCallback(
    (position: PlayerPosition, deltaSeconds: number) => {
      const targetCol = position.col + 0.75;
      const targetRow = position.row + 0.75;
      const deltaCol = targetCol - cameraRef.current.col;
      const deltaRow = targetRow - cameraRef.current.row;
      const deadzoneCol = Math.max(1, (cameraViewportWidth / tilePixels) * 0.18);
      const deadzoneRow = Math.max(1, (height / tilePixels) * 0.18);
      const excessCol = Math.sign(deltaCol) * Math.max(0, Math.abs(deltaCol) - deadzoneCol);
      const excessRow = Math.sign(deltaRow) * Math.max(0, Math.abs(deltaRow) - deadzoneRow);
      if (excessCol === 0 && excessRow === 0) return;

      const alpha = 1 - Math.exp(-9 * deltaSeconds);
      updateCamera({
        col: cameraRef.current.col + excessCol * alpha,
        row: cameraRef.current.row + excessRow * alpha,
      });
    },
    [cameraViewportWidth, height, tilePixels, updateCamera],
  );

  const movePlayerTo = (destination: FarmCell, onArrive?: () => void) => {
    // Walking stays available while the tractor/snow truck is working;
    // only building and remote farm actions wait for the vehicle to finish.
    if (movingRef.current) return;
    const path = findFarmPath(playerRef.current, destination, farm.fences);
    if (!path) {
      showHint('A fence blocks that path. Walk through the gate.');
      return;
    }
    const waypoints = path.map((cell) => ({ col: cell.col - 0.75, row: cell.row - 0.75 }));
    if (waypoints.length === 0) {
      onArrive?.();
      return;
    }
    moveArrivalRef.current = onArrive ?? null;
    movingRef.current = true;
    setIsMoving(true);
    let waypointIndex = 0;
    let previousTime: number | null = null;
    let elapsed = 0;
    const step = (timestamp: number) => {
      const previous = previousTime ?? timestamp;
      const deltaSeconds = Math.min((timestamp - previous) / 1000, 0.05);
      previousTime = timestamp;
      elapsed += deltaSeconds;
      if (elapsed >= 0.14) {
        elapsed = 0;
        setPlayerFrame((frame) => (frame + 1) % 4);
      }
      let current = playerRef.current;
      let remaining = 4 * deltaSeconds;
      while (remaining > 0 && waypointIndex < waypoints.length) {
        const target = waypoints[waypointIndex];
        const dx = target.col - current.col;
        const dy = target.row - current.row;
        const distance = Math.hypot(dx, dy);
        if (distance <= remaining + 0.01) {
          current = target;
          remaining -= distance;
          waypointIndex += 1;
        } else {
          current = {
            col: current.col + (dx / distance) * remaining,
            row: current.row + (dy / distance) * remaining,
          };
          remaining = 0;
        }
        if (Math.abs(dx) > Math.abs(dy)) setPlayerFacingRight(dx > 0);
      }
      playerRef.current = current;
      setPlayer(current);
      followPlayer(current, deltaSeconds);
      if (waypointIndex >= waypoints.length) {
        movingRef.current = false;
        setIsMoving(false);
        const latestFarm = useGameStore.getState().farmLot;
        setFarmLot({ ...latestFarm, player: current });
        movementFrameRef.current = null;
        const arrival = moveArrivalRef.current;
        moveArrivalRef.current = null;
        arrival?.();
        return;
      }
      movementFrameRef.current = requestAnimationFrame(step);
    };
    movementFrameRef.current = requestAnimationFrame(step);
  };

  const runVehicle = (type: 'tractor' | 'snowTruck', cells: FarmCell[]) => {
    if (cells.length === 0) return;
    const ordered = [...cells].sort((left, right) => left.row - right.row || left.col - right.col);
    const rows = [...new Set(ordered.map((cell) => cell.row))];
    const route = rows.flatMap((row, index) => {
      const rowCells = ordered.filter((cell) => cell.row === row).sort((a, b) => a.col - b.col);
      return index % 2 === 0 ? rowCells : rowCells.reverse();
    });
    setBusy(true);
    setBuildMode(null);
    setSelection(null);
    setOperationCells(cells);
    setProcessedCells([]);
    if (type === 'tractor') startLoopingSoundEffect('tractor_engine_loop');
    else startLoopingSoundEffect('truck_engine_loop');
    let index = 0;
    operationTimerRef.current = setInterval(() => {
      const cell = route[index];
      if (!cell) {
        if (operationTimerRef.current) clearInterval(operationTimerRef.current);
        operationTimerRef.current = null;
        setVehicle(null);
        setBusy(false);
        setOperationCells([]);
        setProcessedCells([]);
        stopSoundEffect(type === 'tractor' ? 'tractor_engine_loop' : 'truck_engine_loop');
        showHint(type === 'tractor' ? 'Plowing finished. The tractor is parked.' : 'Snow cleared. The truck is parked.');
        return;
      }
      const rowIndex = rows.indexOf(cell.row);
      if (index === 0 || route[index - 1]?.row !== cell.row) {
        playSoundEffect(type === 'tractor' ? 'plow' : 'snow_scrape');
      }
      setVehicle({
        type,
        cell,
        facingRight: rowIndex % 2 === 0,
        frame: index % 2 === 0 ? 0 : 1,
      });
      setProcessedCells((processed) => [...processed, cell]);
      index += 1;
    }, 120);
  };

  const selectBuildMode = (mode: Exclude<FarmBuildMode, null>) => {
    if (busy) return;
    setSelection(null);
    setBuildMode((current) => (current === mode ? null : mode));
    if (mode === 'tractor') showHint('Drag across the soil to plow. Tiles with crops are skipped.');
    else if (mode === 'snow') {
      if (snowDepth === null) showHint('Snow clearing is available from December 1 to January 6.');
      else if (farm.snowTruckOwned) showHint('Drag over snowy tiles, then confirm the clearing.');
      else showHint('Tap snowy tiles one at a time, or buy the snow truck after selecting an area.');
    } else if (mode === 'soil') showHint('Select an empty soil tile to till for 10 coins.');
    else if (mode === 'tree') showHint('Select one of the fixed orchard spots.');
    else if (mode === 'fence') showHint('Select a tile edge to add a fence between tiles.');
    else showHint('Select an empty tree, tilled tile, or fence edge to remove.');
  };

  const handleMapTap = (screenX: number, screenY: number) => {
    const currentLayout = layoutRef.current;
    const cell = cellAtPoint(screenX, screenY, currentLayout);
    if (
      cell.col < 0 ||
      cell.col >= FARM_WORLD_COLS ||
      cell.row < 0 ||
      cell.row >= FARM_WORLD_ROWS
    ) {
      return;
    }
    const worldX = (screenX - currentLayout.offsetX) / currentLayout.tilePixels;
    const worldY = (screenY - currentLayout.offsetY) / currentLayout.tilePixels;
    const farmExitSign =
      worldX >= 13.25 && worldX <= 15.25 && worldY >= 13 && worldY <= 16.25;
    if (farmExitSign) {
      playSoundEffect('door');
      onExit();
      return;
    }
    if (busy) {
      // The tractor/snow truck is still working, but the player can walk —
      // including onto tiles the vehicle has just plowed.
      movePlayerTo(cell);
      return;
    }
    const tractorTap =
      worldX >= FARM_TRACTOR_START.col - 0.5 &&
      worldX <= FARM_TRACTOR_START.col + 2.2 &&
      worldY >= FARM_TRACTOR_START.row - 0.5 &&
      worldY <= FARM_TRACTOR_START.row + 1.8;
    const truckTap =
      worldX >= FARM_SNOW_TRUCK_START.col - 0.5 &&
      worldX <= FARM_SNOW_TRUCK_START.col + 2.2 &&
      worldY >= FARM_SNOW_TRUCK_START.row - 0.5 &&
      worldY <= FARM_SNOW_TRUCK_START.row + 1.8;
    if (tractorTap) {
      selectBuildMode('tractor');
      return;
    }
    if (truckTap) {
      selectBuildMode('snow');
      return;
    }

    if (buildModeRef.current) {
      const mode = buildModeRef.current;
      if (mode === 'snow' && !farm.snowTruckOwned) {
        const result = clearFarmSnowTile(cell, snowSeason ?? '');
        if (result === 'cleared') {
          playSoundEffect('snow_scrape');
          showHint('Cleared one snowy tile.');
        }
        setSelection(null);
        return;
      }
      if (mode === 'tractor' || (mode === 'snow' && farm.snowTruckOwned)) {
        setSelection({ first: cell, last: cell, edge: getNearestEdge(worldX, worldY, cell) });
      } else {
        setSelection({ first: cell, last: cell, edge: getNearestEdge(worldX, worldY, cell) });
      }
      return;
    }

    const orchardSpot = nearestOrchardSpot(cell);
    const tree = farm.trees.find(
      (item) =>
        item.spot === `${orchardSpot.col},${orchardSpot.row}` &&
        Math.hypot(orchardSpot.col - cell.col, orchardSpot.row - cell.row) <= 2,
    );
    if (tree) {
      if (actionMode === 'water') {
        const result = waterFarmTree(tree.spot);
        playSoundEffect(result === 'watered' ? 'water' : 'error');
        showHint(result === 'watered' ? 'Tree watered once. It will keep growing.' : 'This tree has already been watered.');
      } else if (actionMode === 'hand') {
        const result = isFarmTreeFruitReady(tree, clockNow)
          ? harvestFarmTree(tree.spot, clockNow)
          : tree.wateredAt === null
            ? waterFarmTree(tree.spot, clockNow)
            : 'not-ready';
        playSoundEffect(result === 'harvested' ? 'harvest' : result === 'watered' ? 'water' : 'error');
        showHint(
          result === 'harvested'
            ? `Picked ${tree.type} fruit. It will regrow in ${getFarmTreeFruitRegrowMs(tree.type) / 3_600_000} hours.`
            : result === 'watered'
              ? 'Tree watered once. It will keep growing.'
              : 'This tree is still growing or its fruit is regrowing.',
        );
      }
      return;
    }

    const plot = farm.crops[keyForCell(cell)];
    const isSoilTile = farm.tilledTiles.some((item) => keyForCell(item) === keyForCell(cell));
    if (isSoilTile) {
      if (snowDepth && !isSnowCleared(farm, cell, snowSeason)) {
        if (!farm.snowTruckOwned) {
          const result = clearFarmSnowTile(cell, snowSeason ?? '');
          if (result === 'cleared') {
            playSoundEffect('snow_scrape');
            showHint('Cleared one snowy tile.');
          }
        } else {
          showHint('Use the snow truck to clear this tile before planting.');
        }
        return;
      }
      const descriptions: Record<string, string> = {
        planted: `${CROPS[selectedSeed].label} planted.`,
        watered: 'Watered once. This crop will keep growing.',
        fertilized: `${fertilizerType} fertilizer applied.`,
        harvested: 'Harvest collected.',
        ripe: 'This crop is ready to harvest.',
        'already-watered': 'This crop has already been watered.',
        'already-fertilized': 'This crop has already been fertilized.',
        'no-fertilizer': `No ${fertilizerType} fertilizer in your bag.`,
        'no-seeds': `No ${CROPS[selectedSeed].seedLabel.toLowerCase()} available.`,
        locked: `${CROPS[selectedSeed].label} unlocks at level ${CROPS[selectedSeed].unlockLevel}.`,
        snowy: 'Clear the snow before planting.',
        occupied: 'This tile already has a crop.',
        'not-ripe': 'This crop needs more time to grow.',
        growing: 'This crop is growing. Check back when it is ripe.',
        empty: 'There is no crop on this tile.',
        blocked: 'That tile cannot be planted.',
      };
      if (!plot?.crop) {
        // Empty plowed (tilled) tiles are walkable. With the hand tool the
        // player walks onto the tile and plants on arrival; with water or
        // fertilizer there is no crop to act on, so the tap just walks there.
        // Previously every tap on a tractor-plowed tile was swallowed by the
        // crop action, so the player could not walk onto those tiles at all.
        if (actionMode === 'hand') {
          movePlayerTo(cell, () => {
            const result = plantFarmCrop(cell, Date.now());
            playSoundEffect(result === 'planted' ? 'plant' : 'error');
            showHint(descriptions[result] ?? 'That farm action is not available.');
          });
        } else {
          movePlayerTo(cell);
        }
        return;
      }
      let result: string;
      if (actionMode === 'water') {
        result = waterFarmCrop(cell, clockNow);
        playSoundEffect(result === 'watered' ? 'water' : 'error');
      } else if (actionMode === 'fertilize') {
        result = fertilizeFarmCrop(cell, fertilizerType, clockNow);
        playSoundEffect(result === 'fertilized' ? 'button_tap' : 'error');
      } else if (getFarmCropGrowth(plot, clockNow)?.ripe) {
        result = harvestFarmCrop(cell, clockNow);
        playSoundEffect(result === 'harvested' ? 'harvest' : 'error');
      } else if (plot.wateredAt === null) {
        result = waterFarmCrop(cell, clockNow);
        playSoundEffect(result === 'watered' ? 'water' : 'error');
      } else {
        result = 'growing';
        playSoundEffect('error');
      }
      showHint(descriptions[result] ?? 'That farm action is not available.');
      return;
    }

    movePlayerTo(cell);
  };

  useEffect(() => {
    layoutRef.current = layout;
    buildModeRef.current = buildMode;
    playerRef.current = player;
    cameraRef.current = boundedCamera;
    handleTapRef.current = handleMapTap;
  });

  useEffect(() => {
    setPanResponder(
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (event) => {
          const { pageX, pageY } = event.nativeEvent;
          snowDragRef.current = false;
          const cell = cellAtPoint(pageX, pageY, layoutRef.current);
          const mode = buildModeRef.current;
          const worldX = (pageX - layoutRef.current.offsetX) / layoutRef.current.tilePixels;
          const worldY = (pageY - layoutRef.current.offsetY) / layoutRef.current.tilePixels;
          const edge = getNearestEdge(worldX, worldY, cell);
          if (mode === 'tractor' || (mode === 'snow' && farm.snowTruckOwned)) {
            selectionStartRef.current = { first: cell, last: cell, edge };
            setSelection(selectionStartRef.current);
          } else if (mode) {
            selectionStartRef.current = { first: cell, last: cell, edge };
            setSelection(selectionStartRef.current);
          } else {
            panStartRef.current = { x: pageX, y: pageY, camera: cameraRef.current };
            panningRef.current = false;
          }
        },
        onPanResponderMove: (event, gestureState: PanResponderGestureState) => {
          const { pageX, pageY } = event.nativeEvent;
          const mode = buildModeRef.current;
          if (mode === 'tractor' || (mode === 'snow' && farm.snowTruckOwned)) {
            const startingSelection = selectionStartRef.current;
            if (startingSelection) {
              setSelection({
                first: startingSelection.first,
                last: cellAtPoint(pageX, pageY, layoutRef.current),
                edge: startingSelection.edge,
              });
            }
            return;
          }
          if (mode === 'snow' && !farm.snowTruckOwned) {
            const startingSelection = selectionStartRef.current;
            if (startingSelection && Math.hypot(gestureState.dx, gestureState.dy) > 8) {
              snowDragRef.current = true;
              setSelection({
                first: startingSelection.first,
                last: cellAtPoint(pageX, pageY, layoutRef.current),
                edge: startingSelection.edge,
              });
            }
            return;
          }
          if (mode) return;
          const start = panStartRef.current;
          if (!start) return;
          if (Math.hypot(gestureState.dx, gestureState.dy) > 8) panningRef.current = true;
          if (panningRef.current) {
            const scale = layoutRef.current.tilePixels;
            updateCamera({
              col: start.camera.col - gestureState.dx / scale,
              row: start.camera.row - gestureState.dy / scale,
            });
          }
        },
        onPanResponderRelease: (event) => {
          const mode = buildModeRef.current;
          if (!mode && !panningRef.current) {
            handleTapRef.current(event.nativeEvent.pageX, event.nativeEvent.pageY);
          } else if (mode && mode !== 'tractor' && !(mode === 'snow' && farm.snowTruckOwned)) {
            const cell = cellAtPoint(
              event.nativeEvent.pageX,
              event.nativeEvent.pageY,
              layoutRef.current,
            );
            if (mode === 'snow' && !farm.snowTruckOwned) {
              if (snowDragRef.current) {
                const startingSelection = selectionStartRef.current;
                if (startingSelection) {
                  setSelection({
                    first: startingSelection.first,
                    last: cell,
                    edge: startingSelection.edge,
                  });
                }
              } else {
                handleTapRef.current(event.nativeEvent.pageX, event.nativeEvent.pageY);
              }
            } else {
              const worldX =
                (event.nativeEvent.pageX - layoutRef.current.offsetX) /
                layoutRef.current.tilePixels;
              const worldY =
                (event.nativeEvent.pageY - layoutRef.current.offsetY) /
                layoutRef.current.tilePixels;
              setSelection({
                first: cell,
                last: cell,
                edge: getNearestEdge(worldX, worldY, cell),
              });
            }
          }
          selectionStartRef.current = null;
          snowDragRef.current = false;
          panStartRef.current = null;
          panningRef.current = false;
        },
      }),
    );
  }, [farm.snowTruckOwned, updateCamera]);

  const runBuildAction = () => {
    if (!buildMode || !selection || confirmDisabled || busy) return;
    const cell = selection.first;
    if (buildMode === 'tractor') {
      const result = confirmFarmPlow(selection.first, selection.last);
      if (result.result === 'poor') {
        showHint(`Need ${Math.max(0, confirmCost - coins)} more coins.`);
        playSoundEffect('error');
      } else if (result.result === 'plowed') {
        playSoundEffect('buy');
        runVehicle('tractor', result.cells);
      } else {
        showHint('Choose unplowed soil that does not contain crops.');
      }
      return;
    }
    if (buildMode === 'snow') {
      const result = confirmFarmSnowClearing(selectedSnowTiles, snowSeason ?? '');
      if (result.result === 'poor') {
        showHint(`Need ${Math.max(0, FARM_SNOW_TRUCK_PRICE - coins)} more coins for the snow truck.`);
        playSoundEffect('error');
      } else if (result.result === 'cleared') {
        playSoundEffect('buy');
        runVehicle('snowTruck', result.cells);
      } else {
        showHint('Select snowy farm tiles to clear.');
      }
      return;
    }
    if (buildMode === 'soil') {
      const result = tillFarmTile(cell);
      if (result === 'tilled') {
        playSoundEffect('place_decoration');
        showHint('Tilled one tile for 10 coins.');
      } else {
        showHint(
          result === 'poor'
            ? 'Not enough coins to till this tile.'
            : result === 'snowy'
              ? 'Clear the snow before tilling.'
              : 'Choose an unoccupied soil tile.',
        );
        playSoundEffect('error');
      }
    } else if (buildMode === 'tree' && selectedSpot) {
      const result = plantFarmTree(`${selectedSpot.col},${selectedSpot.row}`, treeType);
      if (result === 'planted') {
        playSoundEffect('buy');
        showHint(
          `${treeType[0].toUpperCase()}${treeType.slice(1)} tree planted for ${FARM_TREE_PRICE} coins. Water it once to grow.`,
        );
      } else {
        playSoundEffect('error');
        showHint(
          result === 'poor'
            ? `Need ${Math.max(0, FARM_TREE_PRICE - coins)} more coins for the tree.`
            : result === 'occupied'
              ? 'That orchard spot already has a tree.'
              : 'Choose a marked orchard spot.',
        );
      }
    } else if (buildMode === 'fence' && selectedEdge) {
      const occupied = farm.fences.some(
        (fence) =>
          fence.col === cell.col &&
          fence.row === cell.row &&
          fence.edge === selectedEdge,
      );
      if (occupied) {
        showHint('A fence is already on that edge.');
        return;
      }
      setFarmLot({
        ...farm,
        fences: [...farm.fences, { ...cell, edge: selectedEdge }],
      });
      playSoundEffect('place_decoration');
      showHint('Fence built between the tiles.');
    } else if (buildMode === 'remove') {
      const spotTree = selectedSpot
        ? farm.trees.find((tree) => tree.spot === `${selectedSpot.col},${selectedSpot.row}`)
        : undefined;
      const key = keyForCell(cell);
      if (selectedCrop?.crop) {
        showHint('Harvest the crop before removing its tile.');
        return;
      }
      if (spotTree) {
        setFarmLot({ ...farm, trees: farm.trees.filter((tree) => tree !== spotTree) });
      } else if (selectedEdge && farm.fences.some(
        (fence) => fence.col === cell.col && fence.row === cell.row && fence.edge === selectedEdge,
      )) {
        setFarmLot({
          ...farm,
          fences: farm.fences.filter(
            (fence) =>
              !(fence.col === cell.col && fence.row === cell.row && fence.edge === selectedEdge),
          ),
        });
      } else if (farm.tilledTiles.some((tile) => keyForCell(tile) === key)) {
        setFarmLot({
          ...farm,
          tilledTiles: farm.tilledTiles.filter((tile) => keyForCell(tile) !== key),
        });
      }
      playSoundEffect('button_tap');
      showHint('Farm item removed.');
    }
    setBuildMode(null);
    setSelection(null);
  };

  const cancelBuild = () => {
    setBuildMode(null);
    setSelection(null);
  };

  const cycleTreeType = (type: FarmTreeType) => setTreeType(type);
  const cycleFertilizerType = () =>
    setFertilizerType((current) => (current === 'basic' ? 'super' : 'basic'));
  const visibleCount =
    buildMode === 'tractor'
      ? selectedPlowTiles.length
      : buildMode === 'snow'
        ? farm.snowTruckOwned
          ? selectedSnowTiles.length
          : selectedSnowTiles.length
        : selectedCell
          ? 1
          : 0;
  const shortCoins = Math.max(0, confirmCost - coins);
  const operationProcessed = processedCells.length;
  return (
    <View style={[styles.scene, winterTheme && styles.winterScene]}>
      <FarmCanvas
        farm={farm}
        winterTheme={winterTheme}
        snowDepth={snowDepth}
        snowSeason={snowSeason}
        now={clockNow}
        winterFrame={winterFrame}
        layout={layout}
        width={width}
        height={height}
        gateNearby={gateNearby}
        previewValidCells={previewValidCells}
        previewInvalidCells={previewInvalidCells}
        operationCells={operationCells}
        processedCells={processedCells}
        vehicle={vehicle}
        cropGrowthIndicators={cropGrowthIndicators}
        treeGrowthIndicators={treeGrowthIndicators}
      />
      <View style={StyleSheet.absoluteFill} {...(panResponder?.panHandlers ?? {})} />
      {cropGrowthIndicators.map(({ key, col, row, crop, progress, needsWater }) => {
        const left = layout.offsetX + col * tilePixels;
        const top = layout.offsetY + row * tilePixels;
        if (left + tilePixels < 0 || top + tilePixels < 0 || left > width || top > height) {
          return null;
        }
        return (
          <View
            key={`farm-crop-progress-${key}`}
            pointerEvents="none"
            accessible
            accessibilityLabel={`${CROPS[crop].label}: ${Math.round(progress * 100)}% grown${needsWater ? ', needs watering' : ''}`}
            style={[
              styles.progressAccessibilityTarget,
              {
                left: PixelRatio.roundToNearestPixel(left),
                top: PixelRatio.roundToNearestPixel(top),
                width: tilePixels,
                height: tilePixels,
              },
            ]}
          />
        );
      })}
      {treeGrowthIndicators.map(({ spot, col, row, type, progress, needsWater }) => {
        const left = layout.offsetX + (col + 0.5) * tilePixels;
        const top = layout.offsetY + (row - 0.5) * tilePixels;
        if (left + tilePixels < 0 || top + tilePixels < 0 || left > width || top > height) {
          return null;
        }
        return (
          <View
            key={`farm-tree-progress-${spot}`}
            pointerEvents="none"
            accessible
            accessibilityLabel={`${type} tree: ${Math.round(progress * 100)}% to fruit${needsWater ? ', needs watering' : ''}`}
            style={[
              styles.progressAccessibilityTarget,
              {
                left: PixelRatio.roundToNearestPixel(left),
                top: PixelRatio.roundToNearestPixel(top),
                width: tilePixels,
                height: tilePixels,
              },
            ]}
          />
        );
      })}
      {cropGrowthIndicators.filter(({ ripe }) => ripe).map(({ key, col, row, crop }) => (
        <View
          key={`farm-crop-ready-${key}`}
          pointerEvents="none"
          accessible
          accessibilityLabel={`${CROPS[crop].label} ready to harvest`}
          style={[
            styles.readyMark,
            {
              left: PixelRatio.roundToNearestPixel(layout.offsetX + col * tilePixels),
              top: PixelRatio.roundToNearestPixel(layout.offsetY + (row - 0.38) * tilePixels),
              width: tilePixels,
              height: tilePixels * 0.34,
            },
          ]}
        >
          <Text style={[styles.readyMarkText, { fontSize: Math.max(6, tilePixels * 0.28) }]}>
            READY
          </Text>
        </View>
      ))}
      {treeGrowthIndicators.filter(({ ripe }) => ripe).map(({ spot, col, row, type }) => (
        <View
          key={`farm-tree-ready-${spot}`}
          pointerEvents="none"
          accessible
          accessibilityLabel={`${type} fruit ready to harvest`}
          style={[
            styles.readyMark,
            {
              left: PixelRatio.roundToNearestPixel(layout.offsetX + (col + 0.45) * tilePixels),
              top: PixelRatio.roundToNearestPixel(layout.offsetY + (row - 0.5) * tilePixels),
              width: tilePixels,
              height: tilePixels * 0.34,
            },
          ]}
        >
          <Text style={[styles.readyMarkText, { fontSize: Math.max(6, tilePixels * 0.28) }]}>
            READY
          </Text>
        </View>
      ))}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Follow the farm sign back to Capybara's Garden"
        onPress={() => {
          playSoundEffect('door');
          onExit();
        }}
        style={{
          position: 'absolute',
          left: layout.offsetX + 13.5 * layout.tilePixels,
          top: layout.offsetY + 14.5 * layout.tilePixels,
          width: Math.max(44, 1.5 * layout.tilePixels),
          height: Math.max(44, 1.5 * layout.tilePixels),
        }}
      />

      <View style={[styles.topHud, { top: insets.top + 8 }]}>
        <View style={styles.balancePill}>
          <Text style={styles.balanceText}>{coins.toLocaleString()} coins</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={winterTheme ? 'Turn Christmas farm decorations off' : 'Turn Christmas farm decorations on'}
          onPress={() => {
            toggleChristmasTheme(!useGameStore.getState().settings.christmasThemeEnabled);
            playSoundEffect('button_tap');
          }}
          style={styles.seasonButton}
        >
          <Text style={styles.seasonButtonText}>
            {useGameStore.getState().settings.christmasThemeEnabled ? 'Xmas on' : 'Xmas off'}
          </Text>
        </Pressable>
      </View>

      <View
        pointerEvents="none"
        style={[styles.sceneTitle, { top: insets.top + 54 }]}
      >
        <Text style={styles.sceneTitleText}>Farm Lot</Text>
        {winterTheme && snowDepth && (
          <Text style={styles.sceneSubtitle}>{snowDepth === 'light' ? 'Fresh snow' : 'Heavy snow'}</Text>
        )}
        <Text
          accessibilityLabel={`Fruit inventory: ${farm.fruitInventory.apple} apples, ${farm.fruitInventory.orange} oranges, ${farm.fruitInventory.mango} mangoes`}
          style={styles.sceneSubtitle}
        >
          Apples {farm.fruitInventory.apple} · Oranges {farm.fruitInventory.orange} · Mangoes {farm.fruitInventory.mango}
        </Text>
      </View>
      <FarmCharacter
        player={player}
        playerFacingRight={playerFacingRight}
        playerFrame={playerFrame}
        isMoving={isMoving}
        equippedOutfits={equippedOutfits}
        capybaraType={capybaraType}
        girlEquippedOutfits={girlEquippedOutfits}
        layout={layout}
      />

      {hint !== '' && (
        <View style={[styles.hintBox, { top: insets.top + 92 }]}>
          <Text style={styles.hintText}>{hint}</Text>
        </View>
      )}

      {buildMode === 'tree' && (
        <View style={[styles.treePicker, { top: insets.top + 128 }]}>
          {TREE_TYPES.map((type) => (
            <Pressable
              key={type}
              accessibilityRole="button"
              accessibilityState={{ selected: treeType === type }}
              accessibilityLabel={`Select ${type} tree for ${FARM_TREE_PRICE} coins`}
              onPress={() => cycleTreeType(type)}
              style={[styles.treeTypeButton, treeType === type && styles.selectedTreeType]}
            >
              <Text style={styles.treeTypeText}>{type[0].toUpperCase() + type.slice(1)}</Text>
            </Pressable>
          ))}
        </View>
      )}

      {buildMode !== null && (
        <View
          style={[
            styles.buildPanel,
            {
              bottom: insets.bottom + bottomBuildToolSize + 16,
              width: Math.min(340, cameraViewportWidth),
            },
          ]}
        >
          <Text style={styles.buildText}>
            {buildMode === 'tractor'
              ? `${visibleCount} tiles · ${confirmCost.toLocaleString()} coins`
              : buildMode === 'snow'
                ? farm.snowTruckOwned
                  ? `${visibleCount} tiles · 0 coins`
                  : `Snow truck 800 coins · ${visibleCount} tile${visibleCount === 1 ? '' : 's'}`
                : buildMode === 'soil'
                  ? `1 tile · ${confirmCost} coins`
                  : buildMode === 'tree'
                    ? `${treeType} tree · ${FARM_TREE_PRICE} coins`
                    : buildMode === 'fence'
                      ? 'Fence between tiles · free'
                      : 'Remove selected farm item'}
          </Text>
          {shortCoins > 0 &&
            (buildMode === 'tractor' ||
              buildMode === 'soil' ||
              buildMode === 'snow' ||
              buildMode === 'tree') && (
            <Text style={styles.shortfallText}>Need {shortCoins.toLocaleString()} more coins</Text>
          )}
          {buildMode === 'snow' && snowDepth === null && (
            <Text style={styles.shortfallText}>Snow is only present December 1–January 6.</Text>
          )}
          <View style={styles.buildButtons}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Confirm farm build"
              accessibilityState={{ disabled: confirmDisabled || busy }}
              disabled={confirmDisabled || busy}
              onPress={runBuildAction}
              style={[styles.buildButton, (confirmDisabled || busy) && styles.disabledButton]}
            >
              <Text style={styles.buildButtonText}>Confirm</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel farm build"
              disabled={busy}
              onPress={cancelBuild}
              style={[styles.buildButton, styles.cancelButton]}
            >
              <Text style={styles.buildButtonText}>Cancel</Text>
            </Pressable>
          </View>
          {busy && (
            <Text style={styles.buildText}>
              {vehicle?.type === 'tractor' ? 'Plowing row by row…' : 'Clearing snow…'}{' '}
              {operationProcessed}/{operationCells.length}
            </Text>
          )}
        </View>
      )}

      <View
        style={[
          styles.actionBar,
          {
            top: buildToolbarTop,
            right: insets.right + 4,
            bottom: buildToolbarBottom,
            width: actionBarWidth,
          },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Open seed inventory; selected ${CROPS[selectedSeed].label}, ${seeds[selectedSeed]} available`}
          onPress={() => setSeedPickerOpen(true)}
          style={[
            styles.actionIconButton,
            {
              width: actionControlSize,
              height: actionControlSize,
              borderRadius: 9,
            },
          ]}
        >
          <FarmUiImage
            source={require('./assets_new/ui/action_bag.png')}
            size={actionControlSize - 4}
          />
        </Pressable>
        {(['hand', 'water', 'fertilize'] as const).map((mode) => (
          <Pressable
            key={mode}
            accessibilityRole="button"
            accessibilityState={{ selected: actionMode === mode }}
            accessibilityLabel={
              mode === 'hand'
                ? `Plant ${CROPS[selectedSeed].label} or harvest`
                : mode === 'water'
                  ? 'Water farm crops'
                  : `Fertilize farm crops with ${fertilizerType} fertilizer`
            }
            onPress={() => {
              setActionMode(mode);
              if (mode === 'fertilize') cycleFertilizerType();
            }}
            style={[
              styles.actionIconButton,
              {
                width: actionControlSize,
                height: actionControlSize,
                borderRadius: actionControlSize / 2,
              },
              actionMode === mode && styles.selectedActionIcon,
            ]}
          >
            <FarmUiImage
              source={FARM_ACTION_ICONS[mode]}
              size={actionControlSize - 4}
            />
          </Pressable>
        ))}
        {actionMode === 'fertilize' && (
          <Text style={styles.fertilizerCount}>
            {fertilizerInventory[fertilizerType]}
          </Text>
        )}
      </View>

      <ScrollView
        style={[
          styles.buildToolbar,
          {
            left: insets.left + 4,
            top: buildToolbarTop,
            bottom: buildToolbarBottom,
            width: buildToolSize,
          },
        ]}
        contentContainerStyle={[
          styles.buildToolbarContent,
          { gap: buildToolGap },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {(['tractor', 'soil', ...(winterTheme ? ['snow'] : [])] as Exclude<
          FarmBuildMode,
          null
        >[]).map((mode) => {
          const iconName = mode === 'snow' ? 'snowTruck' : mode;
          const icon = winterTheme ? FARM_XMAS_BUTTONS[iconName] : FARM_BUTTONS[iconName];
          return (
            <Pressable
              key={mode}
              accessibilityRole="button"
              accessibilityState={{ selected: buildMode === mode, disabled: busy }}
              accessibilityLabel={mode === 'snow' ? 'Snow truck and snow clearing' : FARM_BUTTON_LABELS[mode]}
              disabled={busy}
              onPress={() => selectBuildMode(mode)}
              style={[
                styles.actionIconButton,
                {
                  width: buildToolSize,
                  height: buildToolSize,
                  borderRadius: buildToolSize / 2,
                },
                buildMode === mode && styles.selectedActionIcon,
                busy && styles.disabledButton,
              ]}
            >
              <FarmUiImage source={icon} size={buildToolIconSize} />
            </Pressable>
          );
        })}
      </ScrollView>

      <View
        style={[
          styles.bottomBuildToolbar,
          {
            left: cameraCenterX - bottomBuildToolbarWidth / 2,
            bottom: insets.bottom + 8,
            gap: 6,
          },
        ]}
      >
        {(['tree', 'fence', 'remove'] as const).map((mode) => {
          const iconName = mode;
          const icon = winterTheme ? FARM_XMAS_BUTTONS[iconName] : FARM_BUTTONS[iconName];
          return (
            <Pressable
              key={mode}
              accessibilityRole="button"
              accessibilityState={{ selected: buildMode === mode, disabled: busy }}
              accessibilityLabel={FARM_BUTTON_LABELS[mode]}
              disabled={busy}
              onPress={() => selectBuildMode(mode)}
              style={[
                styles.actionIconButton,
                {
                  width: bottomBuildToolSize,
                  height: bottomBuildToolSize,
                  borderRadius: bottomBuildToolSize / 2,
                },
                buildMode === mode && styles.selectedActionIcon,
                busy && styles.disabledButton,
              ]}
            >
              <FarmUiImage source={icon} size={bottomBuildToolSize - 4} />
            </Pressable>
          );
        })}
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Return to Capybara's Garden"
        onPress={() => {
          playSoundEffect('door');
          onExit();
        }}
        style={[styles.backButton, { top: insets.top + 8, left: insets.left + 8 }]}
      >
        <Text style={styles.backButtonText}>Garden</Text>
      </Pressable>

      {seedPickerOpen && (
        <View style={styles.seedPickerOverlay}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close seed inventory"
            onPress={() => setSeedPickerOpen(false)}
            style={[StyleSheet.absoluteFill, styles.seedPickerScrim]}
          />
          <View
            style={[
              styles.seedPickerPanel,
              {
                width: Math.min(360, width - 32),
                maxHeight: Math.max(180, height - insets.top - insets.bottom - 32),
              },
            ]}
          >
            <ScrollView
              contentContainerStyle={styles.seedPickerContent}
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.seedPickerHeader}>
                <Text style={styles.seedPickerTitle}>Seeds · tap one to select</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close seed inventory"
                  onPress={() => setSeedPickerOpen(false)}
                  style={styles.seedPickerClose}
                >
                  <Text style={styles.seedPickerCloseText}>×</Text>
                </Pressable>
              </View>
              <View style={styles.seedPickerGrid}>
                {CROP_TYPES.map((crop) => {
                  const locked = CROPS[crop].unlockLevel > level;
                  const unavailable = seeds[crop] === 0;
                  return (
                    <Pressable
                      key={crop}
                      accessibilityRole="button"
                      accessibilityState={{
                        selected: selectedSeed === crop,
                        disabled: locked || unavailable,
                      }}
                      accessibilityLabel={`${CROPS[crop].seedLabel}, ${seeds[crop]} in bag${locked ? `, unlocks at level ${CROPS[crop].unlockLevel}` : ''}`}
                      disabled={locked || unavailable}
                      onPress={() => {
                        selectSeed(crop);
                        setSeedPickerOpen(false);
                        playSoundEffect('button_tap');
                        showHint(`${CROPS[crop].label} selected.`);
                      }}
                      style={[
                        styles.seedPickerItem,
                        selectedSeed === crop && styles.selectedSeedPickerItem,
                        (locked || unavailable) && styles.disabledSeedPickerItem,
                      ]}
                    >
                      <FarmUiImage source={FARM_SEED_IMAGES[crop]} size={36} />
                      <Text style={styles.seedPickerCount}>×{seeds[crop]}</Text>
                      <Text style={styles.seedPickerItemText}>{CROPS[crop].label}</Text>
                      {locked && (
                        <Text style={styles.seedPickerLockedText}>
                          Lv. {CROPS[crop].unlockLevel}
                        </Text>
                      )}
                    </Pressable>
                  );
                })}
              </View>
              <Text style={styles.seedPickerFooter}>
                Selected seed: {CROPS[selectedSeed].seedLabel}
              </Text>
            </ScrollView>
          </View>
        </View>
      )}
    </View>
  );
}

function FarmUiImage({ source, size }: { source: number; size: number }) {
  return (
    <Image
      source={source}
      style={{ width: size, height: size }}
      resizeMode="contain"
      fadeDuration={0}
      accessible={false}
    />
  );
}

const FarmCanvas = memo(function FarmCanvas({
  farm,
  gateNearby,
  winterTheme,
  snowDepth,
  snowSeason,
  now,
  winterFrame,
  layout,
  width,
  height,
  previewValidCells,
  previewInvalidCells,
  operationCells,
  processedCells,
  vehicle,
  cropGrowthIndicators,
  treeGrowthIndicators,
}: {
  farm: FarmLotSave;
  gateNearby: boolean;
  winterTheme: boolean;
  snowDepth: 'light' | 'heavy' | null;
  snowSeason: string | null;
  now: number;
  winterFrame: 0 | 1;
  layout: SceneLayout;
  width: number;
  height: number;
  previewValidCells: FarmCell[];
  previewInvalidCells: FarmCell[];
  operationCells: FarmCell[];
  processedCells: FarmCell[];
  vehicle: VehicleMotion | null;
  cropGrowthIndicators: FarmCropGrowthIndicator[];
  treeGrowthIndicators: FarmTreeGrowthIndicator[];
}) {
  const grass = useImage(require('./assets_new/tiles/grass.png'));
  const snowyGround = useImage(require('./assets_new/farm_lot/xmas/ground/snow_ground.png'));
  const drySoil = useImage(require('./assets_new/tiles/soil_dry.png'));
  const wetSoil = useImage(require('./assets_new/tiles/soil_wet.png'));
  const tilledSoil = useImage(require('./assets_new/farm_lot/lot/tilled_soil.png'));
  const lightSnow = useImage(require('./assets_new/farm_lot/xmas/ground/soil_snow_light.png'));
  const heavySnow = useImage(require('./assets_new/farm_lot/xmas/ground/soil_snow_heavy.png'));
  const path = useImage(require('./assets_new/farm_lot/parking/dirt_path.png'));
  const xmasPath = useImage(require('./assets_new/farm_lot/xmas/ground/snow_path_cleared.png'));
  const parkingFloor = useImage(
    winterTheme
      ? require('./assets_new/farm_lot/xmas/ground/parking_floor_snowy.png')
      : require('./assets_new/farm_lot/parking/parking_floor.png'),
  );
  const garage = useImage(
    winterTheme
      ? require('./assets_new/farm_lot/xmas/parking/tractor_garage_xmas.png')
      : require('./assets_new/farm_lot/parking/tractor_garage.png'),
  );
  const parkingSign = useImage(
    winterTheme
      ? require('./assets_new/farm_lot/xmas/parking/parking_sign.png')
      : require('./assets_new/farm_lot/parking/parking_sign.png'),
  );
  const wheelStop = useImage(
    winterTheme
      ? require('./assets_new/farm_lot/xmas/parking/wheel_stop.png')
      : require('./assets_new/farm_lot/parking/wheel_stop.png'),
  );
  const fenceH = useImage(
    winterTheme
      ? require('./assets_new/farm_lot/xmas/fences/fence_horizontal_lights.png')
      : require('./assets_new/farm_lot/fences/fence_horizontal.png'),
  );
  const fenceV = useImage(
    winterTheme
      ? require('./assets_new/farm_lot/xmas/fences/fence_vertical.png')
      : require('./assets_new/farm_lot/fences/fence_vertical.png'),
  );
  const cornerTopLeft = useImage(
    winterTheme
      ? require('./assets_new/farm_lot/xmas/fences/fence_corner_top_left.png')
      : require('./assets_new/farm_lot/fences/fence_corner_top_left.png'),
  );
  const cornerTopRight = useImage(
    winterTheme
      ? require('./assets_new/farm_lot/xmas/fences/fence_corner_top_right.png')
      : require('./assets_new/farm_lot/fences/fence_corner_top_right.png'),
  );
  const cornerBottomLeft = useImage(
    winterTheme
      ? require('./assets_new/farm_lot/xmas/fences/fence_corner_bottom_left.png')
      : require('./assets_new/farm_lot/fences/fence_corner_bottom_left.png'),
  );
  const cornerBottomRight = useImage(
    winterTheme
      ? require('./assets_new/farm_lot/xmas/fences/fence_corner_bottom_right.png')
      : require('./assets_new/farm_lot/fences/fence_corner_bottom_right.png'),
  );
  const gate = useImage(
    winterTheme
      ? require('./assets_new/farm_lot/xmas/fences/gate_closed_wreath.png')
      : require('./assets_new/farm_lot/fences/gate_closed.png'),
  );
  const gateOpen = useImage(
    winterTheme
      ? require('./assets_new/farm_lot/xmas/fences/gate_open.png')
      : require('./assets_new/farm_lot/fences/gate_open.png'),
  );
  const farmSign = useImage(
    winterTheme
      ? require('./assets_new/farm_lot/access/signs/sign_farm_snow.png')
      : require('./assets_new/farm_lot/access/signs/sign_farm.png'),
  );
  const arrowLeft = useImage(
    winterTheme
      ? require('./assets_new/farm_lot/access/signs/sign_farm_arrow_left_snow.png')
      : require('./assets_new/farm_lot/access/signs/sign_farm_arrow_left.png'),
  );
  const appleTrees = [
    useImage(winterTheme ? require('./assets_new/farm_lot/xmas/trees/apple_tree_1.png') : require('./assets_new/farm_lot/trees/apple_tree_1.png')),
    useImage(winterTheme ? require('./assets_new/farm_lot/xmas/trees/apple_tree_2.png') : require('./assets_new/farm_lot/trees/apple_tree_2.png')),
    useImage(winterTheme ? require('./assets_new/farm_lot/xmas/trees/apple_tree_3.png') : require('./assets_new/farm_lot/trees/apple_tree_3.png')),
  ];
  const orangeTrees = [
    useImage(winterTheme ? require('./assets_new/farm_lot/xmas/trees/orange_tree_1.png') : require('./assets_new/farm_lot/trees/orange_tree_1.png')),
    useImage(winterTheme ? require('./assets_new/farm_lot/xmas/trees/orange_tree_2.png') : require('./assets_new/farm_lot/trees/orange_tree_2.png')),
    useImage(winterTheme ? require('./assets_new/farm_lot/xmas/trees/orange_tree_3.png') : require('./assets_new/farm_lot/trees/orange_tree_3.png')),
  ];
  const mangoTrees = [
    useImage(winterTheme ? require('./assets_new/farm_lot/xmas/trees/mango_tree_1.png') : require('./assets_new/farm_lot/trees/mango_tree_1.png')),
    useImage(winterTheme ? require('./assets_new/farm_lot/xmas/trees/mango_tree_2.png') : require('./assets_new/farm_lot/trees/mango_tree_2.png')),
    useImage(winterTheme ? require('./assets_new/farm_lot/xmas/trees/mango_tree_3.png') : require('./assets_new/farm_lot/trees/mango_tree_3.png')),
  ];
  const treeImages = { apple: appleTrees, orange: orangeTrees, mango: mangoTrees };
  const appleItem = useImage(
    winterTheme
      ? require('./assets_new/farm_lot/xmas/items/apple.png')
      : require('./assets_new/farm_lot/items/apple.png'),
  );
  const orangeItem = useImage(
    winterTheme
      ? require('./assets_new/farm_lot/xmas/items/orange.png')
      : require('./assets_new/farm_lot/items/orange.png'),
  );
  const mangoItem = useImage(
    winterTheme
      ? require('./assets_new/farm_lot/xmas/items/mango.png')
      : require('./assets_new/farm_lot/items/mango.png'),
  );
  const tractorImages = {
    back: [
      useImage(require('./assets_new/farm_lot/tractor/tractor_back_1.png')),
      useImage(require('./assets_new/farm_lot/tractor/tractor_back_2.png')),
    ],
    front: [
      useImage(require('./assets_new/farm_lot/tractor/tractor_front_1.png')),
      useImage(require('./assets_new/farm_lot/tractor/tractor_front_2.png')),
    ],
    side: [
      useImage(require('./assets_new/farm_lot/tractor/tractor_side_1.png')),
      useImage(require('./assets_new/farm_lot/tractor/tractor_side_2.png')),
    ],
  };
  const snowTruckImages = {
    back: [
      useImage(require('./assets_new/farm_lot/xmas/snow_truck/truck_back_1.png')),
      useImage(require('./assets_new/farm_lot/xmas/snow_truck/truck_back_2.png')),
    ],
    front: [
      useImage(require('./assets_new/farm_lot/xmas/snow_truck/truck_front_1.png')),
      useImage(require('./assets_new/farm_lot/xmas/snow_truck/truck_front_2.png')),
    ],
    side: [
      useImage(require('./assets_new/farm_lot/xmas/snow_truck/truck_side_1.png')),
      useImage(require('./assets_new/farm_lot/xmas/snow_truck/truck_side_2.png')),
    ],
  };
  const plow = useImage(
    winterTheme
      ? require('./assets_new/farm_lot/xmas/tractor/plow.png')
      : require('./assets_new/farm_lot/tractor/plow.png'),
  );
  const dust = [
    useImage(
      winterTheme
        ? require('./assets_new/farm_lot/xmas/effects/dust_1.png')
        : require('./assets_new/farm_lot/effects/dust_1.png'),
    ),
    useImage(
      winterTheme
        ? require('./assets_new/farm_lot/xmas/effects/dust_2.png')
        : require('./assets_new/farm_lot/effects/dust_2.png'),
    ),
  ];
  const snowSpray = [
    useImage(require('./assets_new/farm_lot/xmas/effects/snow_spray_1.png')),
    useImage(require('./assets_new/farm_lot/xmas/effects/snow_spray_2.png')),
  ];
  const holidayTrees = [
    useImage(require('./assets_new/farm_lot/xmas/decor/xmas_tree_1.png')),
    useImage(require('./assets_new/farm_lot/xmas/decor/xmas_tree_2.png')),
  ];
  const candyCane = useImage(require('./assets_new/farm_lot/xmas/decor/candy_cane.png'));
  const giftStack = useImage(require('./assets_new/farm_lot/xmas/decor/gift_stack.png'));
  const highlightValid = useImage(
    winterTheme
      ? require('./assets_new/farm_lot/xmas/lot/highlight_valid.png')
      : require('./assets_new/farm_lot/lot/highlight_valid.png'),
  );
  const highlightInvalid = useImage(
    winterTheme
      ? require('./assets_new/farm_lot/xmas/lot/highlight_invalid.png')
      : require('./assets_new/farm_lot/lot/highlight_invalid.png'),
  );
  const cropImages = {
    carrot: [
      useImage(require('./assets_new/growth/carrot_1.png')),
      useImage(require('./assets_new/growth/carrot_2.png')),
      useImage(require('./assets_new/growth/carrot_3.png')),
    ],
    daisy: [
      useImage(require('./assets_new/growth/daisy_1.png')),
      useImage(require('./assets_new/growth/daisy_2.png')),
      useImage(require('./assets_new/growth/daisy_3.png')),
    ],
    strawberry: [
      useImage(require('./assets_new/growth/strawberry_1.png')),
      useImage(require('./assets_new/growth/strawberry_2.png')),
      useImage(require('./assets_new/growth/strawberry_3.png')),
    ],
    sunflower: [
      useImage(require('./assets_new/growth/sunflower_1.png')),
      useImage(require('./assets_new/growth/sunflower_2.png')),
      useImage(require('./assets_new/growth/sunflower_3.png')),
    ],
    cabbage: [
      useImage(require('./assets_new/growth/cabbage_1.png')),
      useImage(require('./assets_new/growth/cabbage_2.png')),
      useImage(require('./assets_new/growth/cabbage_3.png')),
    ],
    corn: [
      useImage(require('./assets_new/growth/corn_1.png')),
      useImage(require('./assets_new/growth/corn_2.png')),
      useImage(require('./assets_new/growth/corn_3.png')),
    ],
    eggplant: [
      useImage(require('./assets_new/growth/eggplant_1.png')),
      useImage(require('./assets_new/growth/eggplant_2.png')),
      useImage(require('./assets_new/growth/eggplant_3.png')),
    ],
    pumpkin: [
      useImage(require('./assets_new/growth/pumpkin_1.png')),
      useImage(require('./assets_new/growth/pumpkin_2.png')),
      useImage(require('./assets_new/growth/pumpkin_3.png')),
    ],
    watermelon: [
      useImage(require('./assets_new/growth/watermelon_1.png')),
      useImage(require('./assets_new/growth/watermelon_2.png')),
      useImage(require('./assets_new/growth/watermelon_3.png')),
    ],
    pineapple: [
      useImage(require('./assets_new/growth/pineapple_1.png')),
      useImage(require('./assets_new/growth/pineapple_2.png')),
      useImage(require('./assets_new/growth/pineapple_3.png')),
    ],
  };
  const drawImage = (
    image: ReturnType<typeof useImage>,
    x: number,
    y: number,
    widthTiles = 1,
    heightTiles = 1,
    key = `${x},${y}`,
    flipX = false,
  ) => {
    if (!image) return null;
    const imageX = layout.offsetX + x * layout.tilePixels;
    const imageY = layout.offsetY + y * layout.tilePixels;
    const imageWidth = widthTiles * layout.tilePixels;
    const imageHeight = heightTiles * layout.tilePixels;
    const props = {
      image,
      x: imageX,
      y: imageY,
      width: imageWidth,
      height: imageHeight,
      fit: 'contain' as const,
      sampling: { filter: FilterMode.Nearest, mipmap: MipmapMode.None },
    };
    return flipX ? (
      <Group
        key={key}
        origin={{ x: imageX + imageWidth / 2, y: imageY + imageHeight / 2 }}
        transform={[{ scaleX: -1 }]}
      >
        <SkiaImage {...props} />
      </Group>
    ) : (
      <SkiaImage key={key} {...props} />
    );
  };

  const tileSize = layout.tilePixels;
  const firstCol = clamp(Math.floor(-layout.offsetX / tileSize) - 1, 0, FARM_WORLD_COLS - 1);
  const lastCol = clamp(Math.ceil((width - layout.offsetX) / tileSize) + 1, 0, FARM_WORLD_COLS - 1);
  const firstRow = clamp(Math.floor(-layout.offsetY / tileSize) - 1, 0, FARM_WORLD_ROWS - 1);
  const lastRow = clamp(Math.ceil((height - layout.offsetY) / tileSize) + 1, 0, FARM_WORLD_ROWS - 1);
  const visibleCells: FarmCell[] = [];
  for (let row = firstRow; row <= lastRow; row += 1) {
    for (let col = firstCol; col <= lastCol; col += 1) visibleCells.push({ col, row });
  }
  const isField = (cell: FarmCell) =>
    farm.soilTiles.some((item) => keyForCell(item) === keyForCell(cell));
  const isTilled = (cell: FarmCell) => {
    const key = keyForCell(cell);
    const inOperation = operationCells.some((item) => keyForCell(item) === key);
    const processed = processedCells.some((item) => keyForCell(item) === key);
    return (
      farm.tilledTiles.some((item) => keyForCell(item) === key) &&
      (!inOperation || processed || !vehicle)
    );
  };
  const vehicleFrame = vehicle?.frame ?? 0;
  const vehicleSprites = vehicle?.type === 'snowTruck' ? snowTruckImages : tractorImages;
  const parkedTractor = !vehicle || vehicle.type !== 'tractor';
  const parkedTruck = !vehicle || vehicle.type !== 'snowTruck';
  const activeTreeSpots = new Set(farm.trees.map((tree) => tree.spot));
  const snowArt = snowDepth === 'light' ? lightSnow : heavySnow;
  const ground = winterTheme ? snowyGround : grass;
  const snowOperationPending = (cell: FarmCell) =>
    vehicle?.type === 'snowTruck' &&
    operationCells.some((item) => keyForCell(item) === keyForCell(cell)) &&
    !processedCells.some((item) => keyForCell(item) === keyForCell(cell));
  const cropWet = wetSoil;
  const cropPlotEntries = Object.entries(farm.crops);
  const drawCompletionRing = (
    centerX: number,
    centerY: number,
    progress: number,
    needsWater: boolean,
    key: string,
  ) => {
    const radius = tileSize * 0.42;
    const strokeWidth = Math.max(1.5, tileSize / 12);
    const sweepAngle = progress * 360;
    const endAngle = ((sweepAngle - 90) * Math.PI) / 180;
    const arc =
      progress > 0 && progress < 1
        ? Skia.Path.MakeFromSVGString(
            `M ${centerX} ${centerY - radius} A ${radius} ${radius} 0 ${sweepAngle > 180 ? 1 : 0} 1 ${centerX + radius * Math.cos(endAngle)} ${centerY + radius * Math.sin(endAngle)}`,
          )
        : null;
    const color = needsWater ? '#e8a84f' : '#a5e86f';
    return (
      <Group key={key}>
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
            color={color}
            style="stroke"
            strokeWidth={strokeWidth}
          />
        )}
        {arc && (
          <Path
            path={arc}
            color={color}
            style="stroke"
            strokeWidth={strokeWidth}
            strokeCap="round"
          />
        )}
      </Group>
    );
  };

  return (
    <Canvas style={NON_INTERACTIVE_CANVAS_STYLE}>
      {ground && (
        <Atlas
          image={ground}
          sprites={visibleCells.map(() => Skia.XYWHRect(0, 0, ground.width(), ground.height()))}
          transforms={visibleCells.map((cell) =>
            Skia.RSXform(
              tileSize / ground.width(),
              0,
              layout.offsetX + cell.col * tileSize,
              layout.offsetY + cell.row * tileSize,
            ),
          )}
          sampling={{ filter: FilterMode.Nearest, mipmap: MipmapMode.None }}
        />
      )}
      {visibleCells.map((cell) => {
        if (isField(cell)) {
          return drawImage(
            drySoil,
            cell.col,
            cell.row,
            1,
            1,
            `farm-soil-${keyForCell(cell)}`,
          );
        }
        if (
          cell.col >= FARM_PARKING.left &&
          cell.col < FARM_PARKING.left + FARM_PARKING.width &&
          cell.row >= FARM_PARKING.top &&
          cell.row < FARM_PARKING.top + FARM_PARKING.height
        ) {
          return drawImage(parkingFloor, cell.col, cell.row, 1, 1, `parking-${keyForCell(cell)}`);
        }
        return null;
      })}
      {visibleCells
        .filter((cell) => isTilled(cell))
        .map((cell) => drawImage(tilledSoil, cell.col, cell.row, 1, 1, `tilled-${keyForCell(cell)}`))}
      {visibleCells
        .filter((cell) => {
          const crop = farm.crops[keyForCell(cell)];
          return crop?.crop && crop.wateredAt !== null;
        })
        .map((cell) => drawImage(cropWet, cell.col, cell.row, 1, 1, `wet-${keyForCell(cell)}`))}
      {visibleCells
        .filter(
          (cell) =>
            snowDepth !== null &&
            isField(cell) &&
            (!isSnowCleared(farm, cell, snowSeason) || snowOperationPending(cell)),
        )
        .map((cell) => drawImage(snowArt, cell.col, cell.row, 1, 1, `snow-${keyForCell(cell)}`))}
      {visibleCells.map((cell) => {
        if (
          cell.row >= 14 &&
          cell.row <= 15 &&
          cell.col >= FARM_GATE.col - 1 &&
          cell.col <= FARM_GATE.col + 1
        ) {
          return drawImage(
            winterTheme && snowDepth ? xmasPath : path,
            cell.col,
            cell.row,
            1,
            1,
            `path-${keyForCell(cell)}`,
          );
        }
        return null;
      })}
      {farm.fences.map((fence, index) => {
        const horizontal = fence.edge === 'top' || fence.edge === 'bottom';
        const x = horizontal
          ? fence.col
          : fence.edge === 'left'
            ? fence.col - 0.5
            : fence.col + 0.5;
        const y = fence.edge === 'top'
          ? fence.row - 0.5
          : fence.edge === 'bottom'
            ? fence.row + 0.5
            : fence.row;
        return drawImage(
          horizontal ? fenceH : fenceV,
          x,
          y,
          1,
          1,
          `fence-${index}`,
        );
      })}
      {drawImage(cornerTopLeft, FARM_FIELD.left, FARM_FIELD.top, 1, 1, 'corner-top-left')}
      {drawImage(cornerTopRight, FARM_FIELD.left + FARM_FIELD.width - 1, FARM_FIELD.top, 1, 1, 'corner-top-right')}
      {drawImage(cornerBottomLeft, FARM_FIELD.left, FARM_FIELD.top + FARM_FIELD.height - 1, 1, 1, 'corner-bottom-left')}
      {drawImage(cornerBottomRight, FARM_FIELD.left + FARM_FIELD.width - 1, FARM_FIELD.top + FARM_FIELD.height - 1, 1, 1, 'corner-bottom-right')}
      {drawImage(gateNearby ? gateOpen : gate, FARM_GATE.col, FARM_GATE.row, 1, 1, 'farm-gate')}
      {drawImage(farmSign, 13.5, 13, 1.5, 1.5, 'farm-sign')}
      {drawImage(arrowLeft, 13.5, 14.5, 1.5, 1.5, 'farm-arrow-left')}
      {drawImage(garage, 11, 16, 4, 3, 'tractor-garage')}
      {drawImage(parkingSign, 16, 16, 1, 1, 'parking-sign')}
      {drawImage(wheelStop, 10, 19, 1, 1, 'wheel-stop-left')}
      {drawImage(wheelStop, 14, 19, 1, 1, 'wheel-stop-right')}

      {FARM_ORCHARD_SPOTS.map((spot) => {
        const spotKey = `${spot.col},${spot.row}`;
        if (activeTreeSpots.has(spotKey)) return null;
        return (
          <Group key={`orchard-marker-${spotKey}`}>
            <SkiaImage
              image={highlightValid}
              x={layout.offsetX + (spot.col - 0.5) * tileSize}
              y={layout.offsetY + (spot.row - 0.5) * tileSize}
              width={tileSize}
              height={tileSize}
              fit="contain"
              opacity={0.28}
              sampling={{ filter: FilterMode.Nearest, mipmap: MipmapMode.None }}
            />
          </Group>
        );
      })}
      {farm.trees.map((tree) => {
        const [col, row] = tree.spot.split(',').map(Number);
        const stage = getFarmTreeStage(tree, now);
        const image = treeImages[tree.type][Math.min(2, Math.max(0, stage - 1))];
        const fruitReady = isFarmTreeFruitReady(tree, now);
        const fruitImage = { apple: appleItem, orange: orangeItem, mango: mangoItem }[tree.type];
        return (
          <Group key={`farm-tree-${tree.spot}`}>
            {drawImage(image, col - 1.5, row - 2, 3, 3, `tree-${tree.spot}`)}
            {fruitReady &&
              drawImage(fruitImage, col + 0.65, row - 0.15, 0.55, 0.55, `fruit-${tree.spot}`)}
          </Group>
        );
      })}
      {winterTheme && snowDepth && (
        <>
          {drawImage(holidayTrees[winterFrame], 7, 2.4, 2, 2.4, 'xmas-tree-left')}
          {drawImage(holidayTrees[(winterFrame === 0 ? 1 : 0)], 22, 5, 2, 2.4, 'xmas-tree-right')}
          {drawImage(candyCane, 18, 13, 1, 1.5, 'candy-cane-left')}
          {drawImage(candyCane, 19, 13, 1, 1.5, 'candy-cane-right', true)}
          {drawImage(giftStack, 16, 18, 1.5, 1.5, 'gift-stack')}
        </>
      )}
      {cropPlotEntries.map(([key, plot]) => {
        if (!plot.crop) return null;
        const [col, row] = key.split(',').map(Number);
        const growth = getFarmCropGrowth(plot, now);
        if (!growth) return null;
        return drawImage(cropImages[plot.crop][growth.stage], col, row, 1, 1, `crop-${key}`);
      })}
      {cropGrowthIndicators.map(({ key, col, row, progress, needsWater }) =>
        drawCompletionRing(
          layout.offsetX + (col + 0.5) * tileSize,
          layout.offsetY + (row + 0.5) * tileSize,
          progress,
          needsWater,
          `farm-crop-ring-${key}`,
        ),
      )}
      {treeGrowthIndicators.map(({ spot, col, row, progress, needsWater }) =>
        drawCompletionRing(
          layout.offsetX + (col + 0.925) * tileSize,
          layout.offsetY + (row + 0.125) * tileSize,
          progress,
          needsWater,
          `farm-tree-ring-${spot}`,
        ),
      )}
      {previewValidCells.map((cell) =>
        drawImage(highlightValid, cell.col, cell.row, 1, 1, `valid-${keyForCell(cell)}`),
      )}
      {previewInvalidCells.map((cell) =>
        drawImage(highlightInvalid, cell.col, cell.row, 1, 1, `invalid-${keyForCell(cell)}`),
      )}
      {vehicle &&
        drawImage(
          vehicle.type === 'tractor' ? plow : snowSpray[vehicle.frame],
          vehicle.cell.col + (vehicle.facingRight ? -1 : 1),
          vehicle.cell.row,
          1.3,
          1.3,
          'vehicle-tool',
          !vehicle.facingRight,
        )}
      {vehicle &&
        drawImage(
          vehicle.type === 'snowTruck' ? snowSpray[vehicle.frame] : dust[vehicle.frame],
          vehicle.cell.col - 0.25,
          vehicle.cell.row + 0.75,
          1.25,
          1.25,
          'vehicle-dust',
        )}
      {parkedTractor &&
        drawImage(
          tractorImages.side[0],
          FARM_TRACTOR_START.col,
          FARM_TRACTOR_START.row,
          2.2,
          2,
          'parked-tractor',
        )}
      {parkedTruck &&
        farm.snowTruckOwned &&
        drawImage(
          snowTruckImages.side[0],
          FARM_SNOW_TRUCK_START.col,
          FARM_SNOW_TRUCK_START.row,
          2.2,
          2,
          'parked-snow-truck',
        )}
      {vehicle &&
        drawImage(
          vehicle.facingRight ? vehicleSprites.side[vehicleFrame] : vehicleSprites.side[vehicleFrame],
          vehicle.cell.col - 0.35,
          vehicle.cell.row - 0.5,
          2.3,
          2,
          'moving-vehicle',
          !vehicle.facingRight,
        )}
    </Canvas>
  );
});

function FarmCharacter({
  player,
  playerFacingRight,
  playerFrame,
  isMoving,
  equippedOutfits,
  capybaraType,
  girlEquippedOutfits,
  layout,
}: {
  player: PlayerPosition;
  playerFacingRight: boolean;
  playerFrame: number;
  isMoving: boolean;
  equippedOutfits: EquippedOutfits;
  capybaraType: 'boy' | 'girl';
  girlEquippedOutfits: GirlEquippedOutfits;
  layout: SceneLayout;
}) {
  const bodyPose = isMoving
    ? (['walk_1', 'walk_2', 'walk_3', 'walk_4'] as const)[playerFrame]
    : 'front_1';
  const tileSize = layout.tilePixels;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Canvas style={NON_INTERACTIVE_CANVAS_STYLE}>
        <CharacterLayer
          source={
            capybaraType === 'girl'
              ? GIRL_WARDROBE_BODY_ASSETS[bodyPose]
              : WARDROBE_BODY_ASSETS[bodyPose]
          }
          x={layout.offsetX + player.col * tileSize}
          y={layout.offsetY + player.row * tileSize}
          width={tileSize * 1.5}
          height={tileSize * 1.5}
          flipX={playerFacingRight}
        />
        {capybaraType === 'girl'
          ? GIRL_WARDROBE_SLOTS.map((slot) => {
              const id = girlEquippedOutfits[slot];
              const source = id ? GIRL_WARDROBE_ITEM_ASSETS[id]?.[bodyPose] : undefined;
              if (source === undefined) return null;
              return (
                <CharacterLayer
                  key={`farm-girl-outfit-${slot}-${id}`}
                  source={source}
                  x={layout.offsetX + player.col * tileSize}
                  y={layout.offsetY + player.row * tileSize}
                  width={tileSize * 1.5}
                  height={tileSize * 1.5}
                  flipX={playerFacingRight}
                />
              );
            })
          : WARDROBE_SLOTS.map((slot) => {
              const id = equippedOutfits[slot];
              const source = id ? WARDROBE_ITEM_ASSETS[id]?.[bodyPose] : undefined;
              if (source === undefined) return null;
              return (
                <CharacterLayer
                  key={`farm-outfit-${slot}-${id}`}
                  source={source}
                  x={layout.offsetX + player.col * tileSize}
                  y={layout.offsetY + player.row * tileSize}
                  width={tileSize * 1.5}
                  height={tileSize * 1.5}
                  flipX={playerFacingRight}
                />
              );
            })}
      </Canvas>
    </View>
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
  const scale = Math.min(width / image.width(), height / image.height());
  const renderedWidth = image.width() * scale;
  return (
    <SkiaImage
      image={image}
      x={flipX ? x + width - renderedWidth : x}
      y={y}
      width={renderedWidth}
      height={image.height() * scale}
      fit="contain"
      sampling={{ filter: FilterMode.Nearest, mipmap: MipmapMode.None }}
    />
  );
}

const styles = StyleSheet.create({
  scene: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 100,
    backgroundColor: '#78b957',
  },
  winterScene: { backgroundColor: '#f5faff' },
  topHud: {
    position: 'absolute',
    left: 12,
    right: 12,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 8,
  },
  balancePill: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    backgroundColor: '#fff2cf',
    borderWidth: 2,
    borderColor: '#724327',
    borderRadius: 12,
  },
  balanceText: { color: '#402719', fontWeight: '800', fontSize: 13 },
  seasonButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    backgroundColor: '#d9f2c4',
    borderWidth: 2,
    borderColor: '#426735',
    borderRadius: 12,
  },
  seasonButtonText: { color: '#2f4f27', fontWeight: '800', fontSize: 12 },
  backButton: {
    position: 'absolute',
    minHeight: 44,
    minWidth: 56,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 10,
    backgroundColor: '#fff2cf',
    borderWidth: 2,
    borderColor: '#724327',
    borderRadius: 12,
  },
  backButtonText: { color: '#402719', fontWeight: '800', fontSize: 12 },
  sceneTitle: {
    position: 'absolute',
    alignSelf: 'center',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 4,
    backgroundColor: 'rgba(255, 242, 207, 0.94)',
    borderRadius: 12,
  },
  sceneTitleText: { color: '#402719', fontWeight: '900', fontSize: 15 },
  sceneSubtitle: { color: '#40643a', fontWeight: '700', fontSize: 10 },
  hintBox: {
    position: 'absolute',
    alignSelf: 'center',
    maxWidth: '84%',
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: 'rgba(48, 39, 29, 0.9)',
    borderRadius: 10,
  },
  hintText: { color: '#fff4dc', fontWeight: '700', fontSize: 12, textAlign: 'center' },
  treePicker: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  treeTypeButton: {
    minHeight: 42,
    justifyContent: 'center',
    paddingHorizontal: 10,
    backgroundColor: '#f6e8c8',
    borderColor: '#724327',
    borderWidth: 1,
    borderRadius: 8,
  },
  selectedTreeType: { backgroundColor: '#c9e7a9', borderWidth: 2, borderColor: '#39622e' },
  treeTypeText: { color: '#402719', fontWeight: '800', fontSize: 11 },
  readyMark: {
    position: 'absolute',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 244, 181, 0.96)',
    borderColor: '#75502a',
    borderWidth: 1,
    borderRadius: 4,
  },
  readyMarkText: { color: '#402719', fontWeight: '900', lineHeight: 8 },
  progressAccessibilityTarget: { position: 'absolute' },
  seedPickerOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  seedPickerPanel: {
    width: '92%',
    backgroundColor: 'rgba(255, 242, 207, 0.98)',
    borderColor: '#724327',
    borderWidth: 2,
    borderRadius: 14,
  },
  seedPickerScrim: { backgroundColor: 'rgba(31, 25, 20, 0.48)' },
  seedPickerContent: { padding: 12, gap: 10 },
  seedPickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  seedPickerTitle: { color: '#402719', fontWeight: '900', fontSize: 14, flexShrink: 1 },
  seedPickerClose: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#e2ab78',
    borderColor: '#724327',
    borderWidth: 1,
    borderRadius: 8,
  },
  seedPickerCloseText: { color: '#402719', fontWeight: '900', fontSize: 22, lineHeight: 24 },
  seedPickerGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  seedPickerItem: {
    width: '47%',
    minHeight: 92,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 6,
    backgroundColor: '#fff8e6',
    borderColor: '#b1865e',
    borderWidth: 1,
    borderRadius: 10,
  },
  selectedSeedPickerItem: { backgroundColor: '#d8efb9', borderColor: '#39622e', borderWidth: 2 },
  disabledSeedPickerItem: { opacity: 0.48 },
  seedPickerCount: { color: '#724327', fontWeight: '900', fontSize: 11 },
  seedPickerItemText: { color: '#402719', fontWeight: '800', fontSize: 11 },
  seedPickerLockedText: { color: '#7c4b37', fontWeight: '800', fontSize: 9 },
  seedPickerFooter: { color: '#805f45', fontWeight: '700', fontSize: 11, textAlign: 'center' },
  buildPanel: {
    position: 'absolute',
    alignSelf: 'center',
    width: '92%',
    maxWidth: 340,
    alignItems: 'center',
    gap: 6,
    padding: 8,
    backgroundColor: 'rgba(255, 242, 207, 0.96)',
    borderColor: '#724327',
    borderWidth: 2,
    borderRadius: 12,
  },
  buildText: { color: '#402719', fontWeight: '800', fontSize: 11, textAlign: 'center' },
  shortfallText: { color: '#a33627', fontWeight: '800', fontSize: 11, textAlign: 'center' },
  buildButtons: { width: '100%', flexDirection: 'row', gap: 8 },
  buildButton: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 12,
    backgroundColor: '#8fc85f',
    borderColor: '#426735',
    borderWidth: 2,
    borderRadius: 9,
  },
  cancelButton: { backgroundColor: '#e2ab78', borderColor: '#724327' },
  buildButtonText: { color: '#263d1f', fontWeight: '900', fontSize: 12 },
  disabledButton: { opacity: 0.46 },
  actionBar: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: 6,
  },
  bottomBuildToolbar: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionButton: {
    width: '100%',
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 2,
    backgroundColor: '#fff2cf',
    borderColor: '#724327',
    borderWidth: 2,
    borderRadius: 9,
  },
  actionIconButton: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  selectedActionIcon: { backgroundColor: '#c9e7a9', borderColor: '#39622e' },
  actionButtonText: { color: '#402719', fontWeight: '800', fontSize: 10 },
  fertilizerCount: {
    alignSelf: 'center',
    paddingHorizontal: 6,
    paddingVertical: 4,
    backgroundColor: '#fff2cf',
    borderRadius: 8,
    color: '#402719',
    fontWeight: '800',
  },
  buildToolbar: {
    position: 'absolute',
    flexGrow: 0,
  },
  buildToolbarContent: {
    flexGrow: 1,
    justifyContent: 'flex-start',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
  },
});
