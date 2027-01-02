import { useEffect, useState } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, Text, View } from 'react-native';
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

  const remaining = week ? Math.max(0, week.endsAt - now) : 0;
  const totalMinutes = Math.floor(remaining / 60000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const timerText = !week
    ? 'Coming soon'
    : days > 0
      ? `${days}d ${hours}h`
      : `${hours}h ${totalMinutes % 60}m`;
  const button = week ? STAR_PASS_WEEK_BUTTON_ASSETS[week.id] : STAR_PASS_UI_ASSETS.btnPass;
  const tag = !week || claimable ? null : showLastDay ? 'lastDay' : showNew ? 'new' : null;

  return (
    <View style={[styles.wrap, { width: size, height: size + 56 }]}>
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
      <View style={[styles.timer, { width: size * 0.9, height: size * 0.26 }]}>
        <Image
          source={STAR_PASS_HUD_ASSETS.timerPill}
          style={StyleSheet.absoluteFill}
          resizeMode="stretch"
        />
        <Text style={[styles.timerText, { fontSize: Math.max(11, size * 0.13) }]}>{timerText}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center' },
  tag: { position: 'absolute' },
  redDot: { position: 'absolute' },
  timer: {
    marginTop: -4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timerText: { color: '#fff7e8', fontWeight: '900' },
});

export { STAR_PASS_HUD_ASSETS };