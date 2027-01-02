import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { StarPassCapybara, StarPassCanvas, useStarPassCanvasMetrics } from './StarPassUI';
import { STAR_PASS_WEEK_ASSETS } from './starPassAssets';
import type { StarPassWeek } from './starPassRules';

export default function StarPassNewWeekModal({
  visible,
  week,
  onView,
  onLater,
}: {
  visible: boolean;
  week: StarPassWeek;
  onView: () => void;
  onLater: () => void;
}) {
  const metrics = useStarPassCanvasMetrics();
  const art = STAR_PASS_WEEK_ASSETS[week.id];
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onLater}>
      <StarPassCanvas metrics={metrics} background={art.background}>
        <View style={styles.scrim}>
          <View style={styles.card}>
            <Text style={styles.kicker}>NEW STAR PASS</Text>
            <Text style={styles.title}>{week.name}</Text>
            <View style={styles.stage}>
              <StarPassCapybara
                size={360}
                x={10}
                y={0}
                weekId={week.id}
                tier="deluxe"
                breathing
                scaleOverride={1}
              />
            </View>
            <Text style={styles.subtitle}>{week.subtitle}</Text>
            <View style={styles.buttons}>
              <Pressable accessibilityRole="button" onPress={onLater} style={styles.laterButton}>
                <Text style={styles.laterText}>Later</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={onView} style={styles.viewButton}>
                <Text style={styles.viewText}>View</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </StarPassCanvas>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(24, 12, 38, 0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    width: 620,
    maxWidth: '90%',
    backgroundColor: '#fff4df',
    borderRadius: 30,
    padding: 28,
    alignItems: 'center',
    gap: 10,
  },
  kicker: { color: '#b25072', fontSize: 17, fontWeight: '900', letterSpacing: 2 },
  title: { color: '#5b3240', fontSize: 36, fontWeight: '900' },
  stage: { height: 360, width: 380, alignSelf: 'center' },
  subtitle: { color: '#8a6250', fontSize: 19, fontWeight: '700' },
  buttons: { flexDirection: 'row', gap: 14, marginTop: 10 },
  laterButton: {
    backgroundColor: '#ead7c1',
    paddingHorizontal: 30,
    paddingVertical: 13,
    borderRadius: 16,
  },
  laterText: { color: '#5b3240', fontSize: 18, fontWeight: '900' },
  viewButton: {
    backgroundColor: '#e989a6',
    paddingHorizontal: 38,
    paddingVertical: 13,
    borderRadius: 16,
  },
  viewText: { color: '#fff', fontSize: 18, fontWeight: '900' },
});