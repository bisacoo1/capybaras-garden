import { Circle, Group, Path } from '@shopify/react-native-skia';
import type { GardenCell } from './gameRules';
import { isoCellCenter, isoCellPath, type IsoLayout } from './villageRules';

export type IsoTileVariant = 'grass' | 'path' | 'flower' | 'soil' | 'wetSoil' | 'water' | 'border' | 'locked' | 'building';

const keyFor = (cell: GardenCell) => `${cell.col},${cell.row}`;

/**
 * Draws logical grid cells as true isometric diamonds. Keeping this separate
 * from the sprite layer makes the grid useful for both the village and the
 * raid/build preview without stretching a square texture over the scene.
 */
export default function IsoTileLayer({
  cells,
  layout,
  variant,
  winter = false,
  pathCells = [],
  flowerCells = [],
  wetCells = [],
  opacity = 1,
  color: customColor,
}: {
  cells: readonly GardenCell[];
  layout: IsoLayout;
  variant: IsoTileVariant;
  winter?: boolean;
  pathCells?: readonly GardenCell[];
  flowerCells?: readonly GardenCell[];
  wetCells?: readonly GardenCell[];
  opacity?: number;
  color?: string;
}) {
  const pathKeys = new Set(pathCells.map(keyFor));
  const flowerKeys = new Set(flowerCells.map(keyFor));
  const wetKeys = new Set(wetCells.map(keyFor));

  return (
    <Group opacity={opacity}>
      {cells.map((cell) => {
        const key = keyFor(cell);
        const isPath = pathKeys.has(key);
        const isFlower = flowerKeys.has(key);
        const isWet = wetKeys.has(key);
        let color = winter ? '#8fa5ad' : '#6f9f52';
        let accent: string | null = null;
        if (variant === 'border') color = winter ? '#71858d' : '#527a3e';
        if (variant === 'locked') color = winter ? '#667b82' : '#3f6034';
        if (variant === 'path' || (variant === 'grass' && isPath)) color = winter ? '#a7b2b5' : '#a89e83';
        if (variant === 'flower' || (variant === 'grass' && isFlower)) {
          color = winter ? '#91a8b0' : '#78a957';
          accent = (cell.col + cell.row) % 2 === 0 ? '#f4d35e' : '#f2a6b8';
        }
        if (variant === 'soil') color = isWet ? '#66503a' : '#9a7350';
        if (variant === 'wetSoil') color = '#66503a';
        if (variant === 'water') color = winter ? '#6f9fb5' : '#4f9fca';
        if (variant === 'building' && customColor) color = customColor;
        const center = isoCellCenter(cell, layout);
        const radius = Math.max(1, 2.2 * layout.scale);
        return (
          <Group key={`${variant}-${cell.col}-${cell.row}`}>
            <Path path={isoCellPath(cell.col, cell.row, layout)} color={color} />
            {accent && <Circle cx={center.x} cy={center.y} r={radius} color={accent} />}
            {(variant === 'path' || (variant === 'grass' && isPath)) && (
              <Circle cx={center.x} cy={center.y} r={Math.max(0.8, radius * 0.45)} color="#d4c9a8" />
            )}
            {variant === 'water' && (
              <Circle cx={center.x - radius} cy={center.y} r={Math.max(0.7, radius * 0.35)} color="#a5d8e8" />
            )}
          </Group>
        );
      })}
    </Group>
  );
}
