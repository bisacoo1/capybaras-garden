import { useEffect, useMemo, useState } from 'react';
import { Animated, Image, Platform, StyleSheet, View } from 'react-native';
import { NEW_YEAR_GARDEN_ASSETS } from './newYearAssets';

const OVERLAY_WIDTH = 2304;
const OVERLAY_HEIGHT = 1296;
const SCROLL_DURATION_MS = 14000;

// The New Year overlay is a seamless top-to-bottom tile: two copies are stacked
// and the strip scrolls downward forever, so the loop never shows a seam.
export default function SnowConfettiOverlay({
  width,
  height,
}: {
  width: number;
  height: number;
}) {
  const [offset] = useState(() => new Animated.Value(0));
  const tileHeight = (width * OVERLAY_HEIGHT) / OVERLAY_WIDTH;
  const copies = useMemo(
    () => Math.max(2, Math.ceil(height / tileHeight) + 1),
    [height, tileHeight],
  );

  useEffect(() => {
    offset.setValue(0);
    const animation = Animated.loop(
      Animated.timing(offset, {
        toValue: tileHeight,
        duration: SCROLL_DURATION_MS,
        useNativeDriver: Platform.OS !== 'web',
      }),
    );
    animation.start();
    return () => animation.stop();
  }, [offset, tileHeight]);

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.clipper]}>
      <Animated.View
        style={{
          transform: [{ translateY: offset.interpolate({ inputRange: [0, tileHeight], outputRange: [-tileHeight, 0] }) }],
        }}
      >
        {Array.from({ length: copies }, (_, index) => (
          <Image
            key={index}
            source={NEW_YEAR_GARDEN_ASSETS.snowConfettiOverlay}
            style={{ width, height: tileHeight }}
            resizeMode="stretch"
          />
        ))}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  clipper: {
    overflow: 'hidden',
  },
});
