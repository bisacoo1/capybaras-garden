import { useEffect, useState } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, View } from 'react-native';
import {
  STAR_PASS_HUB_ASSETS,
  STAR_PASS_HUD_ASSETS,
  STAR_PASS_SHINE_FRAMES,
  STAR_PASS_UI_ASSETS,
  STAR_PASS_WEEK_BUTTON_ASSETS,
} from './starPassAssets';
import { useStarPassStore } from './starPassStore';

export default function StarPassHud({
  size,
  claimable,
  onPress,
}: {
  size: number;
  claimable: boolean;
  onPress: () => void;
}) {
  const week = useStarPassStore((state) => state.week);
  const data = useStarPassStore((state) => state.data);
  const now = useStarPassStore((state) => state.now);
  const [shineFrame, setShineFrame] = useState<number | null>(null);
  const [bounce] = useState(() => new Animated.Value(0));

  useEffect(() => {
    let mounted = true;
    let frameTimer: ReturnType<typeof setTimeout> | null = null;
    let cycleTimer: ReturnType<typeof setInterval> | null = null;
    const playShine = () => {
      if (!mounted) return;
      let frame = 0;
      setShineFrame(0);
      frameTimer = setInterval(() => {
        frame += 1;
        if (frame >= STAR_PASS_SHINE_FRAMES.length) {
          if (frameTimer) clearInterval(frameTimer);
          frameTimer = null;
          if (mounted) setShineFrame(null);
          return;
        }
        if (mounted) setShineFrame(frame);
      }, 1000 / 12);
    };
    const initial = setTimeout(playShine, 900);
    cycleTimer = setInterval(playShine, 3000);
    return () => {
      mounted = false;
      clearTimeout(initial);
      if (cycleTimer) clearInterval(cycleTimer);
      if (frameTimer) clearInterval(frameTimer);
    };
  }, []);

  const showNew = week !== null && data.seenWeekId !== week.id;
  const lastDay = week !== null && week.endsAt - now <= 24 * 60 * 60 * 1000;
  const showLastDay = lastDay && data.level < 15;
  useEffect(() => {
    if (!showNew || claimable) {
      bounce.setValue(0);
      return undefined;
    }
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(bounce, {
          toValue: 1,
          duration: 650,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(bounce, {
          toValue: 0,
          duration: 650,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [bounce, claimable, showNew]);

  const button = week ? STAR_PASS_WEEK_BUTTON_ASSETS[week.id] : STAR_PASS_UI_ASSETS.btnPass;
  const tag = !week || claimable ? null : showLastDay ? 'lastDay' : showNew ? 'new' : null;

  return (
    <View style={[styles.wrap, { width: size, height: size }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open Star Pass"
        onPress={onPress}
        style={{ width: size, height: size }}
      >
        <Image source={button} style={{ width: size, height: size }} resizeMode="contain" />
        {week && shineFrame !== null && (
          <Image
            source={STAR_PASS_SHINE_FRAMES[shineFrame]}
            style={[StyleSheet.absoluteFill, { width: size, height: size }]} resizeMode="contain"
          />
        )}
        {claimable && (
          <Image
            source={STAR_PASS_HUB_ASSETS.redDot}
            style={[
              styles.redDot,
              { width: size * 0.26, height: size * 0.26, right: size * 0.02, top: size * 0.02 },
            ]}
            resizeMode="contain"
          />
        )}
        {tag === 'new' && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.tag,
              {
                width: size * 0.62,
                height: size * 0.3,
                right: -size * 0.05,
                top: -size * 0.03,
                transform: [
                  {
                    translateY: bounce.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0, -size * 0.06],
                    }),
                  },
                ],
              },
            ]}
          >
            <Image
              source={STAR_PASS_HUD_ASSETS.tagNew}
              style={{ width: '100%', height: '100%' }}
              resizeMode="contain"
            />
          </Animated.View>
        )}
        {tag === 'lastDay' && (
          <Image
            source={STAR_PASS_HUD_ASSETS.tagLastDay}
            style={[
              styles.tag,
              {
                width: size * 0.62,
                height: size * 0.3,
                right: -size * 0.05,
                top: -size * 0.03,
              },
            ]}
            resizeMode="contain"
          />
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center' },
  tag: { position: 'absolute' },
  redDot: { position: 'absolute' },
});

export { STAR_PASS_HUD_ASSETS };