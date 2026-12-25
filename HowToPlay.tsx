import { useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BUTTON_GUIDE, TUTORIAL_STEPS, type ButtonGuideEntry } from './tutorialContent';

const TUTORIAL_SEEN_KEY = 'capybaras-garden-tutorial-seen';

export const hasSeenTutorial = async () =>
  (await AsyncStorage.getItem(TUTORIAL_SEEN_KEY)) === 'true';

export const markTutorialSeen = () => AsyncStorage.setItem(TUTORIAL_SEEN_KEY, 'true');

type Tab = 'basics' | 'buttons';
const SECTIONS: readonly ButtonGuideEntry['where'][] = ['Garden', 'House', 'Menu'];

export default function HowToPlay({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('basics');
  const [stepIndex, setStepIndex] = useState(0);

  // Every close path resets the guide, so it opens again from the beginning.
  const handleClose = () => {
    setTab('basics');
    setStepIndex(0);
    onClose();
  };

  const step = TUTORIAL_STEPS[stepIndex];
  const isLast = stepIndex === TUTORIAL_STEPS.length - 1;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <View style={styles.backdrop}>
        <View style={styles.card} accessibilityViewIsModal>
          <View style={styles.header}>
            <Text style={styles.title}>How to play</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close how to play"
              onPress={handleClose}
              style={styles.closeButton}
            >
              <Text style={styles.closeText}>×</Text>
            </Pressable>
          </View>

          <View style={styles.tabs}>
            {(['basics', 'buttons'] as const).map((value) => (
              <Pressable
                key={value}
                accessibilityRole="tab"
                accessibilityState={{ selected: tab === value }}
                accessibilityLabel={value === 'basics' ? 'How the game works' : 'What the buttons do'}
                onPress={() => setTab(value)}
                style={[styles.tab, tab === value && styles.tabSelected]}
              >
                <Text style={[styles.tabText, tab === value && styles.tabTextSelected]}>
                  {value === 'basics' ? 'How it works' : 'Buttons'}
                </Text>
              </Pressable>
            ))}
          </View>

          {tab === 'basics' ? (
            <View style={styles.body}>
              <ScrollView style={styles.stepScroll} contentContainerStyle={styles.stepContent}>
                <Text style={styles.stepCount}>
                  Step {stepIndex + 1} of {TUTORIAL_STEPS.length}
                </Text>
                <Text style={styles.stepTitle}>{step.title}</Text>
                <Text style={styles.stepBody}>{step.body}</Text>
              </ScrollView>
              <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no">
                {TUTORIAL_STEPS.map((item, index) => (
                  <View key={item.title} style={[styles.dot, index === stepIndex && styles.dotActive]} />
                ))}
              </View>
              <View style={styles.navRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Previous step"
                  disabled={stepIndex === 0}
                  onPress={() => setStepIndex((index) => Math.max(0, index - 1))}
                  style={[styles.navButton, stepIndex === 0 && styles.navDisabled]}
                >
                  <Text style={styles.navText}>Back</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={isLast ? 'Finish the guide' : 'Next step'}
                  onPress={() => (isLast ? handleClose() : setStepIndex((index) => index + 1))}
                  style={[styles.navButton, styles.navPrimary]}
                >
                  <Text style={styles.navText}>{isLast ? 'Done' : 'Next'}</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <ScrollView style={styles.body} contentContainerStyle={styles.buttonList}>
              {SECTIONS.map((section) => (
                <View key={section}>
                  <Text style={styles.sectionTitle}>{section === 'Menu' ? 'Main menu' : section}</Text>
                  {BUTTON_GUIDE.filter((entry) => entry.where === section).map((entry) => (
                    <View key={`${entry.where}-${entry.name}`} style={styles.buttonRow}>
                      <Text style={styles.buttonName}>{entry.name}</Text>
                      <Text style={styles.buttonWhat}>{entry.what}</Text>
                    </View>
                  ))}
                </View>
              ))}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    padding: 16,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(40, 28, 18, 0.45)',
  },
  card: {
    width: '100%',
    maxWidth: 560,
    maxHeight: '90%',
    borderWidth: 3,
    borderColor: '#c29a69',
    borderRadius: 18,
    backgroundColor: '#fff6e4',
    padding: 14,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: '#573722', fontSize: 22, fontWeight: '900' },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f4d9a9',
  },
  closeText: { color: '#573722', fontSize: 24, fontWeight: '800', lineHeight: 26 },
  tabs: { flexDirection: 'row', gap: 8, marginTop: 10 },
  tab: {
    flex: 1,
    minHeight: 40,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#c29a69',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f4e6c8',
  },
  tabSelected: { backgroundColor: '#8bc765', borderColor: '#5c8f3a' },
  tabText: { color: '#573722', fontSize: 15, fontWeight: '800' },
  tabTextSelected: { color: '#ffffff' },
  body: { marginTop: 10, flexShrink: 1 },
  stepScroll: { maxHeight: 260 },
  stepContent: { gap: 8, paddingBottom: 6 },
  stepCount: { color: '#806047', fontSize: 13, fontWeight: '700' },
  stepTitle: { color: '#573722', fontSize: 20, fontWeight: '900' },
  stepBody: { color: '#573722', fontSize: 16, lineHeight: 23 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginVertical: 10 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#e2c99a' },
  dotActive: { backgroundColor: '#8bc765' },
  navRow: { flexDirection: 'row', gap: 10 },
  navButton: {
    flex: 1,
    minHeight: 44,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#c29a69',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f4e6c8',
  },
  navPrimary: { backgroundColor: '#8bc765', borderColor: '#5c8f3a' },
  navDisabled: { opacity: 0.45 },
  navText: { color: '#573722', fontSize: 16, fontWeight: '800' },
  buttonList: { gap: 6, paddingBottom: 8 },
  sectionTitle: {
    color: '#573722',
    fontSize: 17,
    fontWeight: '900',
    marginTop: 10,
    marginBottom: 4,
  },
  buttonRow: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: '#f8ecd2',
    marginBottom: 6,
  },
  buttonName: { color: '#573722', fontSize: 15, fontWeight: '800' },
  buttonWhat: { color: '#573722', fontSize: 14, lineHeight: 20, marginTop: 2 },
});
