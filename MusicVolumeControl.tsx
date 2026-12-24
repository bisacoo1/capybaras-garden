import { useState } from 'react';
import Slider from '@react-native-community/slider';
import { StyleSheet, Text, View } from 'react-native';

export default function MusicVolumeControl({
  volume,
  onPreview,
  onChange,
}: {
  volume: number;
  onPreview: (value: number) => void;
  onChange: (value: number) => void;
}) {
  const [dragging, setDragging] = useState(false);
  const [previewVolume, setPreviewVolume] = useState(volume);
  const displayedVolume = dragging ? previewVolume : volume;

  return (
    <View style={styles.container}>
      <View style={styles.heading}>
        <Text style={styles.label}>Music volume</Text>
        <Text style={styles.value}>{Math.round(displayedVolume * 100)}%</Text>
      </View>
      <Slider
        accessibilityLabel="Music volume"
        accessibilityValue={{
          min: 0,
          max: 100,
          now: Math.round(displayedVolume * 100),
        }}
        testID="music-volume-slider"
        minimumValue={0}
        maximumValue={1}
        step={0.01}
        value={volume}
        onSlidingStart={(value) => {
          setPreviewVolume(value);
          setDragging(true);
        }}
        onValueChange={(value) => {
          setPreviewVolume(value);
          onPreview(value);
        }}
        onSlidingComplete={(value) => {
          onPreview(value);
          onChange(value);
          setDragging(false);
        }}
        minimumTrackTintColor="#8ecf66"
        maximumTrackTintColor="#b98a69"
        thumbTintColor="#fff4d8"
        style={styles.slider}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#ead4b5',
  },
  heading: {
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: { color: '#573722', fontSize: 16, fontWeight: '700' },
  value: { color: '#63452f', fontSize: 15, fontWeight: '700' },
  slider: { width: '100%', height: 36 },
});
