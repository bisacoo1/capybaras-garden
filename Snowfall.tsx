import { useEffect, useMemo } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';

const SNOWFLAKES = [
  require('./assets_new/xmas/snow/snowflake_1.png'),
  require('./assets_new/xmas/snow/snowflake_2.png'),
  require('./assets_new/xmas/snow/snowflake_3.png'),
];

type Snowflake = {
  id: number;
  source: number;
  size: number;
  opacity: number;
  position: Animated.ValueXY;
  startX: number;
  startY: number;
  drift: number;
  duration: number;
  animation?: Animated.CompositeAnimation;
};

export default function Snowfall({ width, height }: { width: number; height: number }) {
  const flakes = useMemo(() => {
    const scale = Math.max(0.8, Math.min(1.2, width / 1280, height / 720));
    return Array.from({ length: 40 }, (_, id): Snowflake => {
      const unit = (step: number) => ((id * step) % 40) / 40;
      return {
        id,
        source: SNOWFLAKES[id % SNOWFLAKES.length],
        size: (8 + (id % 4) * 3) * scale,
        opacity: 0.35 + (id % 5) * 0.1,
        position: new Animated.ValueXY({
          x: unit(17) * width,
          y: unit(23) * height,
        }),
        startX: unit(17) * width,
        startY: unit(23) * height,
        drift: ((id % 5) - 2) * 8 * scale,
        duration: 12000 + (id % 7) * 1800,
      };
    });
  }, [height, width]);

  useEffect(() => {
    let cancelled = false;
    const fall = (flake: Snowflake, startY: number) => {
      if (cancelled) return;
      flake.position.setValue({ x: flake.startX, y: startY });
      flake.animation = Animated.timing(flake.position, {
        toValue: { x: flake.startX + flake.drift, y: height + flake.size },
        duration: flake.duration,
        easing: Easing.linear,
        useNativeDriver: Platform.OS !== 'web',
      });
      flake.animation.start(({ finished }) => {
        if (finished && !cancelled) fall(flake, -flake.size);
      });
    };

    flakes.forEach((flake) => fall(flake, flake.startY));
    return () => {
      cancelled = true;
      flakes.forEach((flake) => flake.animation?.stop());
    };
  }, [flakes, height]);

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {flakes.map((flake) => (
        <Animated.Image
          key={flake.id}
          source={flake.source}
          resizeMode="contain"
          style={[
            styles.flake,
            {
              width: flake.size,
              height: flake.size,
              opacity: flake.opacity,
              transform: [
                { translateX: flake.position.x },
                { translateY: flake.position.y },
              ],
            },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flake: { position: 'absolute', top: 0, left: 0 },
});
