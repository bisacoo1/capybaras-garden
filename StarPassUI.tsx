import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  Animated,
  Easing,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import type { ImageStyle } from 'react-native';
import { useGameStore } from './gameStore';
import {
  GIRL_WARDROBE_BODY_ASSETS,
  GIRL_WARDROBE_ITEM_ASSETS,
} from './girlWardrobeAssets';
import { WARDROBE_BODY_ASSETS, WARDROBE_ITEM_ASSETS } from './wardrobeAssets';
import type { WardrobePose } from './wardrobe';
import { STAR_PASS_HUB_ASSETS, STAR_PASS_UI_ASSETS, STAR_PASS_WEEK_ASSETS } from './starPassAssets';
import {
  getStarPassRewardIcon,
  getStarPassRewardLabel,
  STAR_PASS_OUTFIT_NAMES,
  type StarPassReward,
  type StarPassWeekId,
} from './starPassRules';

export const STAR_PASS_DESIGN_WIDTH = 1920;
export const STAR_PASS_DESIGN_HEIGHT = 1080;

export const PIXEL_IMAGE_STYLE: ImageStyle & { imageRendering?: 'pixelated' } =
  Platform.OS === 'web' ? { imageRendering: 'pixelated' } : {};

type CanvasMetrics = {
  scale: number;
  offsetX: number;
  offsetY: number;
  width: number;
  height: number;
};

const ScaleContext = createContext(1);
export const useStarPassScale = () => useContext(ScaleContext);

export function StarPassCanvas({
  metrics,
  background,
  children,
  style,
}: {
  metrics: CanvasMetrics;
  background?: number;
  children: ReactNode;
  style?: object;
}) {
  return (
    <View style={[StyleSheet.absoluteFill, styles.canvasRoot, style]}>
      <View
        style={[
          styles.canvas,
          {
            left: metrics.offsetX,
            top: metrics.offsetY,
            width: STAR_PASS_DESIGN_WIDTH * metrics.scale,
            height: STAR_PASS_DESIGN_HEIGHT * metrics.scale,
          },
        ]}
      >
        <ScaleContext.Provider value={metrics.scale}>
          {background !== undefined && (
            <Image
              source={background}
              resizeMode="cover"
              style={[
                StyleSheet.absoluteFill,
                PIXEL_IMAGE_STYLE,
                {
                  width: STAR_PASS_DESIGN_WIDTH * metrics.scale,
                  height: STAR_PASS_DESIGN_HEIGHT * metrics.scale,
                },
              ]}
            />
          )}
          {children}
        </ScaleContext.Provider>
      </View>
    </View>
  );
}

export function useStarPassCanvasMetrics(): CanvasMetrics {
  const { width, height } = useWindowDimensions();
  const scale = Math.min(width / STAR_PASS_DESIGN_WIDTH, height / STAR_PASS_DESIGN_HEIGHT);
  return {
    scale,
    offsetX: (width - STAR_PASS_DESIGN_WIDTH * scale) / 2,
    offsetY: (height - STAR_PASS_DESIGN_HEIGHT * scale) / 2,
    width,
    height,
  };
}

export function SpImage({
  source,
  x,
  y,
  width,
  height,
  opacity = 1,
  resizeMode = 'contain',
  style,
}: {
  source: number;
  x: number;
  y: number;
  width: number;
  height: number;
  opacity?: number;
  resizeMode?: 'contain' | 'cover' | 'stretch';
  style?: object;
}) {
  const scale = useStarPassScale();
  return (
    <Image
      source={source}
      resizeMode={resizeMode}
      style={[
        PIXEL_IMAGE_STYLE,
        {
          position: 'absolute',
          left: x * scale,
          top: y * scale,
          width: width * scale,
          height: height * scale,
          opacity,
        },
        style,
      ]}
    />
  );
}

export function SpPressable({
  x,
  y,
  width,
  height,
  onPress,
  children,
  disabled,
  accessibilityLabel,
  style,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  onPress: () => void;
  children?: ReactNode;
  disabled?: boolean;
  accessibilityLabel?: string;
  style?: object;
}) {
  const scale = useStarPassScale();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      onPress={onPress}
      style={[
        {
          position: 'absolute',
          left: x * scale,
          top: y * scale,
          width: width * scale,
          height: height * scale,
        },
        style,
      ]}
    >
      {children}
    </Pressable>
  );
}

export function SpText({
  x,
  y,
  width,
  height,
  children,
  fontSize = 28,
  color = '#fff7e8',
  align = 'center',
  weight = '800',
  numberOfLines,
  style,
}: {
  x: number;
  y: number;
  width: number;
  height?: number;
  children: ReactNode;
  fontSize?: number;
  color?: string;
  align?: 'left' | 'center' | 'right';
  weight?: '400' | '600' | '700' | '800' | '900';
  numberOfLines?: number;
  style?: object;
}) {
  const scale = useStarPassScale();
  return (
    <Text
      numberOfLines={numberOfLines}
      style={[
        {
          position: 'absolute',
          left: x * scale,
          top: y * scale,
          width: width * scale,
          height: height !== undefined ? height * scale : undefined,
          fontSize: fontSize * scale,
          lineHeight: fontSize * 1.2 * scale,
          color,
          textAlign: align,
          fontWeight: weight,
          textShadowColor: 'rgba(53, 27, 22, 0.55)',
          textShadowOffset: { width: 0, height: Math.max(1, 2 * scale) },
          textShadowRadius: Math.max(1, 2 * scale),
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

export function StarPassCapybara({
  size,
  x,
  y,
  weekId,
  tier = 'deluxe',
  pose = 'front_2',
  breathing = false,
  scaleOverride,
}: {
  size: number;
  x: number;
  y: number;
  weekId: StarPassWeekId;
  tier?: 'normal' | 'deluxe';
  pose?: WardrobePose;
  breathing?: boolean;
  scaleOverride?: number;
}) {
  const canvasScale = useStarPassScale();
  const scale = scaleOverride ?? canvasScale;
  const selectedCapybara = useGameStore((state) => state.selectedCapybara);
  const [breath] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!breathing) return undefined;
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(breath, {
          toValue: 1,
          duration: 1600,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(breath, {
          toValue: 0,
          duration: 1600,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [breath, breathing]);
  const isGirl = selectedCapybara === 'girl';
  const body = isGirl ? GIRL_WARDROBE_BODY_ASSETS[pose] : WARDROBE_BODY_ASSETS[pose];
  const assets = STAR_PASS_WEEK_ASSETS[weekId];
  const layers: number[] = [
    assets.outfits[tier].dress[pose],
    assets.outfits[tier].head[pose],
  ];
  const animatedStyle = breathing
    ? {
        transform: [
          {
            scale: breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.025] }),
          },
        ],
      }
    : null;
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: x * scale,
          top: y * scale,
          width: size * scale,
          height: size * scale,
        },
        animatedStyle,
      ]}
    >
      <Image
        source={body}
        resizeMode="contain"
        style={[StyleSheet.absoluteFill, PIXEL_IMAGE_STYLE, { width: size * scale, height: size * scale }]}
      />
      {layers.map((source, index) => (
        <Image
          key={`${weekId}-${tier}-${pose}-${index}`}
          source={source}
          resizeMode="contain"
          style={[
            StyleSheet.absoluteFill,
            PIXEL_IMAGE_STYLE,
            { width: size * scale, height: size * scale },
          ]}
        />
      ))}
    </Animated.View>
  );
}

export function StarPassEquippedCapybara({
  size,
  x,
  y,
  pose = 'front_2',
  breathing = false,
}: {
  size: number;
  x: number;
  y: number;
  pose?: WardrobePose;
  breathing?: boolean;
}) {
  const scale = useStarPassScale();
  const selectedCapybara = useGameStore((state) => state.selectedCapybara);
  const equipped = useGameStore((state) => state.equippedOutfits);
  const girlEquipped = useGameStore((state) => state.girlEquippedOutfits);
  const [breath] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!breathing) return undefined;
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(breath, {
          toValue: 1,
          duration: 1600,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(breath, {
          toValue: 0,
          duration: 1600,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [breath, breathing]);
  const isGirl = selectedCapybara === 'girl';
  const body = isGirl ? GIRL_WARDROBE_BODY_ASSETS[pose] : WARDROBE_BODY_ASSETS[pose];
  const ids = isGirl
    ? [girlEquipped.dress, girlEquipped.head]
    : [equipped.body, equipped.head];
  const layers = ids.map((id) => {
    if (!id) return null;
    return (isGirl ? GIRL_WARDROBE_ITEM_ASSETS : WARDROBE_ITEM_ASSETS)[id]?.[pose] ?? null;
  });
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: x * scale,
          top: y * scale,
          width: size * scale,
          height: size * scale,
        },
        breathing
          ? {
              transform: [
                {
                  scale: breath.interpolate({
                    inputRange: [0, 1],
                    outputRange: [1, 1.02],
                  }),
                },
              ],
            }
          : null,
      ]}
    >
      <Image
        source={body}
        resizeMode="contain"
        style={[StyleSheet.absoluteFill, PIXEL_IMAGE_STYLE, { width: size * scale, height: size * scale }]}
      />
      {layers.map((source, index) =>
        source ? (
          <Image
            key={`${ids[index]}-${pose}`}
            source={source}
            resizeMode="contain"
            style={[
              StyleSheet.absoluteFill,
              PIXEL_IMAGE_STYLE,
              { width: size * scale, height: size * scale },
            ]}
          />
        ) : null,
      )}
    </Animated.View>
  );
}

export function StarPassRewardIcon({
  reward,
  weekId,
  size,
  x,
  y,
  scaleOverride,
}: {
  reward: StarPassReward;
  weekId: StarPassWeekId;
  size: number;
  x: number;
  y: number;
  scaleOverride?: number;
}) {
  const canvasScale = useStarPassScale();
  const scale = scaleOverride ?? canvasScale;
  const icon = getStarPassRewardIcon(reward, weekId);
  let source: number | null = null;
  if (icon.kind === 'item') {
    if (icon.id === 'coin') source = require('./assets_new/items/coin.png');
    else if (icon.id === 'gem') source = require('./assets_new/items/gem.png');
    else if (icon.id === 'carrot') source = require('./assets_new/items/seeds_carrot.png');
  } else if (icon.id === 'star_token') {
    source = STAR_PASS_HUB_ASSETS.starToken;
  } else if (icon.id === 'fertilizer') {
    source =
      reward.kind === 'super_fertilizer'
        ? require('./assets_new/fertilizer/items/fertilizer_super.png')
        : require('./assets_new/fertilizer/items/fertilizer_basic.png');
  } else if (icon.id.endsWith('_decor')) {
    source = STAR_PASS_WEEK_ASSETS[weekId].decor;
  } else if (icon.id.endsWith('_frame')) {
    source = STAR_PASS_WEEK_ASSETS[weekId].frame;
  } else {
    const match = /_(normal|deluxe)_(head|dress)$/.exec(icon.id);
    if (match) {
      source = STAR_PASS_WEEK_ASSETS[weekId].icons[
        `${match[1]}_${match[2]}` as 'normal_head' | 'normal_dress' | 'deluxe_head' | 'deluxe_dress'
      ];
    }
  }
  if (!source) return null;
  return (
    <Image
      source={source}
      resizeMode="contain"
      style={[
        PIXEL_IMAGE_STYLE,
        {
          position: 'absolute',
          left: x * scale,
          top: y * scale,
          width: size * scale,
          height: size * scale,
        },
      ]}
    />
  );
}

export function StarPassRewardSummary({
  reward,
  weekId,
  x,
  y,
  width,
  fontSize = 24,
}: {
  reward: StarPassReward;
  weekId: string;
  x: number;
  y: number;
  width: number;
  fontSize?: number;
}) {
  return (
    <>
      <StarPassRewardIcon reward={reward} weekId={weekId as StarPassWeekId} size={64} x={x} y={y} />
      <SpText
        x={x + 72}
        y={y + 8}
        width={width - 72}
        fontSize={fontSize}
        align="left"
        weight="700"
      >
        {getStarPassRewardLabel(reward, weekId)}
      </SpText>
    </>
  );
}

export function StarPassPulse({
  children,
  active,
}: {
  children: ReactNode;
  active: boolean;
}) {
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!active) {
      value.setValue(0);
      return undefined;
    }
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(value, {
          toValue: 1,
          duration: 650,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(value, {
          toValue: 0,
          duration: 650,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [active, value]);
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        {
          opacity: value.interpolate({ inputRange: [0, 1], outputRange: [0.72, 1] }),
          transform: [
            {
              scale: value.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

export const STAR_PASS_UI = STAR_PASS_UI_ASSETS;
export const STAR_PASS_HUB = STAR_PASS_HUB_ASSETS;
export const STAR_PASS_WEEKS_ART = STAR_PASS_WEEK_ASSETS;
export const STAR_PASS_OUTFIT_LABELS = STAR_PASS_OUTFIT_NAMES;

const styles = StyleSheet.create({
  canvasRoot: {
    backgroundColor: '#1b1030',
  },
  canvas: {
    position: 'absolute',
    overflow: 'hidden',
  },
});