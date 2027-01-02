// Garden ambience layer: drifting pollen, falling leaves, and twinkling
// glints over ripe crops — all simulated by the engine particle systems on
// the fixed-step loop, rendered as a foreground Skia overlay.
//
// This SUPPLEMENTS the garden's existing art (the ripe-sparkle sprites and
// sway frames in GardenCanvas are untouched); it only adds the atmosphere
// that was missing. Positions are garden world units (24-unit tiles,
// 576×432 world) and convert through the same camera offset/scale the
// canvas uses, so effects stay glued to the world while panning.
//
// Simulation state is ephemeral by design (see GAME_ENGINE.md): nothing
// here is saved, and spawn positions come from a seeded RNG.

import { useMemo, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import { Canvas, Circle, Oval } from '@shopify/react-native-skia';
import type { Vec2 } from './engine/index.ts';
import { useGameLoop } from './engine/useGameLoop.ts';
import type { GardenPlot } from './gameRules.ts';
import { getRipePlotCells, getVisibleWorldRect } from './gardenAmbienceRules.ts';
import {
  createGardenAmbienceSimulation,
  type AmbienceSnapshot,
} from './gardenAmbienceSim.ts';

type GardenAmbienceProps = {
  width: number;
  height: number;
  scale: number;
  offsetX: number;
  offsetY: number;
  plots: Record<string, GardenPlot>;
};

/**
 * Foreground ambience overlay. Mount right after <GardenCanvas> inside the
 * garden container; it is pointer-transparent and never blocks gameplay.
 */
export default function GardenAmbience({
  width,
  height,
  scale,
  offsetX,
  offsetY,
  plots,
}: GardenAmbienceProps) {
  const sim = useMemo(() => createGardenAmbienceSimulation(), []);
  const ripeCells = useMemo(() => getRipePlotCells(plots), [plots]);
  const visible = getVisibleWorldRect({ offsetX, offsetY, scale, width, height });
  const [frame, setFrame] = useState<AmbienceSnapshot>(() => sim.snapshot());
  const renderTickRef = useRef(0);

  useGameLoop({
    onUpdate: (dt) => sim.update(dt, visible, ripeCells),
    onRender: () => {
      // Publish at ~30fps: pollen/leaves drift slowly, and halving snapshot
      // publishes keeps this overlay's re-render cost negligible.
      renderTickRef.current += 1;
      if (renderTickRef.current % 2 === 0) setFrame(sim.snapshot());
    },
  });

  const toScreen = (point: Vec2): Vec2 => ({
    x: offsetX + point.x * scale,
    y: offsetY + point.y * scale,
  });

  return (
    <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
      {frame.pollen.map((particle, index) => {
        const screen = toScreen(particle.position);
        return (
          <Circle
            key={`pollen-${index}`}
            cx={screen.x}
            cy={screen.y}
            r={particle.size * scale}
            color={particle.color}
            opacity={particle.alpha * 0.75}
          />
        );
      })}
      {frame.leaves.map((particle, index) => {
        const screen = toScreen(particle.position);
        const leafWidth = particle.size * 2 * scale;
        const leafHeight = particle.size * 1.1 * scale;
        return (
          <Oval
            key={`leaf-${index}`}
            x={screen.x - leafWidth / 2}
            y={screen.y - leafHeight / 2}
            width={leafWidth}
            height={leafHeight}
            color={particle.color}
            opacity={particle.alpha * 0.9}
          />
        );
      })}
      {frame.glints.map((particle, index) => {
        const screen = toScreen(particle.position);
        return (
          <Circle
            key={`glint-${index}`}
            cx={screen.x}
            cy={screen.y}
            r={particle.size * scale}
            color={particle.color}
            opacity={particle.alpha}
          />
        );
      })}
    </Canvas>
  );
}
