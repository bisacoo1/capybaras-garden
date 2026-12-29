import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  PanResponder,
  PixelRatio,
  type PanResponderGestureState,
} from 'react-native';
import {
  TILE_SIZE,
  type GardenCell,
  type PlayerPosition,
} from './gameRules';
import {
  clampGardenCamera,
  getGardenCameraLayout,
  getGardenScale,
  getInitialGardenCamera,
  getPlayerCameraCenter,
  type GardenCameraCenter,
} from './gardenCameraRules';

type CameraOptions = {
  width: number;
  height: number;
  player: PlayerPosition | null;
  onTap: (x: number, y: number) => void;
  enabled?: boolean;
  followPlayer?: boolean;
};

// The camera lives in tile coordinates. Keeping it here (rather than in the
// renderer) makes screen-to-world conversion identical for taps and placement.
export function useGardenCamera({
  width,
  height,
  player,
  onTap,
  enabled = true,
  followPlayer = true,
}: CameraOptions) {
  const [camera, setCamera] = useState<GardenCameraCenter>(() =>
    getInitialGardenCamera(player),
  );
  const [panResponder, setPanResponder] = useState<ReturnType<
    typeof PanResponder.create
  > | null>(null);
  const cameraRef = useRef(camera);
  const layoutRef = useRef<{ scale: number; offsetX: number; offsetY: number }>({
    scale: 1,
    offsetX: 0,
    offsetY: 0,
  });
  const onTapRef = useRef(onTap);
  const enabledRef = useRef(enabled);
  const panStartRef = useRef<{
    x: number;
    y: number;
    camera: GardenCameraCenter;
  } | null>(null);
  const panningRef = useRef(false);
  const multiTouchRef = useRef(false);
  const scale = getGardenScale(width, height, PixelRatio.get());

  useEffect(() => {
    onTapRef.current = onTap;
    enabledRef.current = enabled;
  });

  const clampCamera = useCallback(
    (next: GardenCameraCenter) => clampGardenCamera(next, width, height, scale),
    [height, scale, width],
  );
  const updateCamera = useCallback(
    (next: GardenCameraCenter) => {
      const bounded = clampCamera(next);
      if (bounded.col === cameraRef.current.col && bounded.row === cameraRef.current.row) return;
      cameraRef.current = bounded;
      setCamera(bounded);
    },
    [clampCamera],
  );

  const boundedCamera = useMemo(
    () => clampCamera(camera),
    [camera, clampCamera],
  );
  useEffect(() => {
    cameraRef.current = boundedCamera;
  }, [boundedCamera]);

  const gardenLayout = useMemo(() => {
    const next = getGardenCameraLayout(boundedCamera, width, height, scale);
    return {
      ...next,
      offsetX: PixelRatio.roundToNearestPixel(next.offsetX),
      offsetY: PixelRatio.roundToNearestPixel(next.offsetY),
    };
  }, [boundedCamera, height, scale, width]);
  useEffect(() => {
    layoutRef.current = gardenLayout;
  }, [gardenLayout]);

  // Follow only when the player crosses a dead zone. A manual pan remains in
  // place while the player is idle, and walking resumes following naturally.
  useEffect(() => {
    if (!followPlayer || !player) return;
    const target = getPlayerCameraCenter(player);
    const deltaCol = target.col - cameraRef.current.col;
    const deltaRow = target.row - cameraRef.current.row;
    const deadzoneCol = Math.max(1, (width / (TILE_SIZE * scale)) * 0.18);
    const deadzoneRow = Math.max(1, (height / (TILE_SIZE * scale)) * 0.18);
    const excessCol = Math.sign(deltaCol) * Math.max(0, Math.abs(deltaCol) - deadzoneCol);
    const excessRow = Math.sign(deltaRow) * Math.max(0, Math.abs(deltaRow) - deadzoneRow);
    if (excessCol === 0 && excessRow === 0) return;
    updateCamera({
      col: cameraRef.current.col + excessCol,
      row: cameraRef.current.row + excessRow,
    });
  }, [followPlayer, height, player, scale, updateCamera, width]);

  const focusCell = useCallback(
    (cell: GardenCell) => {
      updateCamera({ col: cell.col + 0.5, row: cell.row + 0.5 });
    },
    [updateCamera],
  );
  const focusPlayer = useCallback(() => {
    if (player) updateCamera(getPlayerCameraCenter(player));
  }, [player, updateCamera]);

  useEffect(() => {
    setPanResponder(
      PanResponder.create({
        onStartShouldSetPanResponder: () => enabledRef.current,
        onMoveShouldSetPanResponder: () => enabledRef.current,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (event) => {
          if (!enabledRef.current) return;
          multiTouchRef.current = (event.nativeEvent.touches?.length ?? 1) > 1;
          if (multiTouchRef.current) {
            panStartRef.current = null;
            panningRef.current = false;
            return;
          }
          const { pageX, pageY } = event.nativeEvent;
          panStartRef.current = {
            x: pageX,
            y: pageY,
            camera: cameraRef.current,
          };
          panningRef.current = false;
        },
        onPanResponderMove: (event, gestureState: PanResponderGestureState) => {
          if ((event.nativeEvent.touches?.length ?? 1) > 1) {
            multiTouchRef.current = true;
            panStartRef.current = null;
            panningRef.current = false;
            return;
          }
          if (multiTouchRef.current) return;
          const start = panStartRef.current;
          if (!start || !enabledRef.current) return;
          if (Math.hypot(gestureState.dx, gestureState.dy) > 8) panningRef.current = true;
          if (!panningRef.current) return;
          const currentScale = layoutRef.current.scale;
          updateCamera({
            col: start.camera.col - gestureState.dx / (TILE_SIZE * currentScale),
            row: start.camera.row - gestureState.dy / (TILE_SIZE * currentScale),
          });
        },
        onPanResponderRelease: (event) => {
          const touchCount =
            (event.nativeEvent.touches?.length ?? 0) +
            (event.nativeEvent.changedTouches?.length ?? 0);
          if (touchCount > 1) multiTouchRef.current = true;
          const start = panStartRef.current;
          if (start && enabledRef.current && !panningRef.current && !multiTouchRef.current) {
            onTapRef.current(event.nativeEvent.pageX, event.nativeEvent.pageY);
          }
          panStartRef.current = null;
          panningRef.current = false;
          multiTouchRef.current = false;
        },
        onPanResponderTerminate: () => {
          panStartRef.current = null;
          panningRef.current = false;
          multiTouchRef.current = false;
        },
      }),
    );
  }, [updateCamera]);

  return {
    layout: gardenLayout,
    camera: boundedCamera,
    panHandlers: panResponder?.panHandlers ?? {},
    updateCamera,
    focusCell,
    focusPlayer,
  };
}
