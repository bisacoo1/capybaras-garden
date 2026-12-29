import { Pressable, StyleSheet, View, Image } from 'react-native';
import { Canvas, Path } from '@shopify/react-native-skia';
import type {
  DefenseDeployment,
  DefenseKind,
  TroopDeployment,
  TroopType,
} from './raidRules';
import {
  GARDEN_COLS,
  GARDEN_ROWS,
  TILE_SIZE,
} from './gameRules';
import {
  getBuildingCells,
  getDefenseFootprintSize,
  isoCellCenter,
  isoCellFromScreen,
  isoCameraOffset,
  isoGridDimensions,
  isoProject,
  type IsoLayout,
} from './villageRules';

const line = (from: { x: number; y: number }, to: { x: number; y: number }) =>
  `M ${from.x} ${from.y} L ${to.x} ${to.y}`;

const footprintSize = (defense: { kind: DefenseKind; footprintSize?: 1 | 3 }): 1 | 3 =>
  getDefenseFootprintSize(defense);

export default function IsoAttackMap({
  width,
  defenses,
  deployments,
  defenseArt,
  troopArt,
  onCellPress,
}: {
  width: number;
  defenses: readonly DefenseDeployment[];
  deployments: readonly TroopDeployment[];
  defenseArt: Partial<Record<DefenseKind, number>>;
  troopArt: Record<TroopType, number>;
  onCellPress: (col: number, row: number) => void;
}) {
  const gridWidth = Math.max(1, Math.floor(width));
  const gridHeight = gridWidth / 2;
  const scale = gridWidth / isoGridDimensions(GARDEN_COLS, GARDEN_ROWS, TILE_SIZE).width;
  const offset = isoCameraOffset(
    { col: GARDEN_COLS / 2, row: GARDEN_ROWS / 2 },
    gridWidth,
    gridHeight,
    scale,
  );
  const layout: IsoLayout = { ...offset, scale };
  const spriteSize = Math.max(14, TILE_SIZE * 2 * scale * 1.8);
  const outer = [
    isoProject(0, 0, layout),
    isoProject(GARDEN_COLS, 0, layout),
    isoProject(GARDEN_COLS, GARDEN_ROWS, layout),
    isoProject(0, GARDEN_ROWS, layout),
  ];
  const outerPath = `${outer
    .map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`)
    .join(' ')} Z`;
  const gridLines = [
    ...Array.from({ length: GARDEN_COLS + 1 }, (_, index) =>
      line(isoProject(index, 0, layout), isoProject(index, GARDEN_ROWS, layout)),
    ),
    ...Array.from({ length: GARDEN_ROWS + 1 }, (_, index) =>
      line(isoProject(0, index, layout), isoProject(GARDEN_COLS, index, layout)),
    ),
  ];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Isometric village attack map, 44 by 44 buildable tiles. Tap a diamond tile to deploy the selected troop there."
      onPress={(event) => {
        const { locationX, locationY } = event.nativeEvent;
        const cell = isoCellFromScreen(locationX, locationY, layout);
        if (!cell) return;
        const occupied = defenses.some((defense) =>
          getBuildingCells(defense, footprintSize(defense)).some(
            (footprintCell) => footprintCell.col === cell.col && footprintCell.row === cell.row,
          ),
        );
        if (!occupied) onCellPress(cell.col, cell.row);
      }}
      style={[styles.grid, { width: gridWidth, height: gridHeight }]}
    >
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Canvas style={{ width: gridWidth, height: gridHeight }}>
          <Path path={outerPath} color="#6f9f52" style="stroke" strokeWidth={1.2} />
          {gridLines.map((path, index) => (
            <Path
              key={`iso-grid-line-${index}`}
              path={path}
              color="rgba(90, 120, 60, 0.32)"
              style="stroke"
              strokeWidth={0.55}
            />
          ))}
        </Canvas>
      </View>
      {defenses.map((defense, index) => {
        const size = footprintSize(defense);
        const center = isoProject(defense.col + size / 2, defense.row + size / 2, layout);
        return (
          <Image
            key={`defense-${index}-${defense.col}-${defense.row}`}
            pointerEvents="none"
            source={defenseArt[defense.kind] ?? require('./assets_new/guard_dog/dog/awake_1.png')}
            resizeMode="contain"
            style={{
              position: 'absolute',
              left: center.x - spriteSize / 2,
              top: center.y - spriteSize / 2,
              width: spriteSize * (size === 3 ? 1.8 : 1),
              height: spriteSize * (size === 3 ? 1.8 : 1),
            }}
          />
        );
      })}
      {deployments.map((placement, index) => {
        const center = isoCellCenter(placement, layout);
        return (
          <Image
            key={`troop-${index}-${placement.col}-${placement.row}`}
            pointerEvents="none"
            source={troopArt[placement.troop]}
            resizeMode="contain"
            style={{
              position: 'absolute',
              left: center.x - spriteSize / 2,
              top: center.y - spriteSize / 2,
              width: spriteSize,
              height: spriteSize,
            }}
          />
        );
      })}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  grid: {
    alignSelf: 'center',
    position: 'relative',
    backgroundColor: 'transparent',
  },
});
