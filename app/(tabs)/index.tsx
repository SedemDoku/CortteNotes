import React, { useState, useMemo, useRef } from 'react';
import { StyleSheet, useWindowDimensions, Alert, View, TouchableOpacity, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useCanvasRef, ImageFormat } from '@shopify/react-native-skia';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import DrawingCanvas from '@/components/DrawingCanvas';
import DrawingToolbar from '@/components/DrawingToolbar';
import type { InputMode } from '@/components/DrawingToolbar';
import { useDrawingHistory } from '@/hooks/useDrawingHistory';
import { DrawingOptions, ToolType, DEFAULT_ERASER_SIZE } from '@/types/drawing';

// A4 page aspect ratio (width / height)
const A4_RATIO = 595.28 / 841.89; // ≈ 0.707
const PAGE_MARGIN = 16;

export default function DrawScreen() {
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const history = useDrawingHistory();
  const canvasRef = useCanvasRef();

  const [inputMode, setInputMode] = useState<InputMode>('hybrid');
  const [toolType, setToolType] = useState<ToolType>('pen');
  const [eraserSize, setEraserSize] = useState(DEFAULT_ERASER_SIZE);
  const [pageCount, setPageCount] = useState(1);

  const [options, setOptions] = useState<Partial<DrawingOptions>>({
    size: 10,
    color: '#000000',
    thinning: 0.6,
    smoothing: 0.5,
    streamline: 0.5,
    simulatePressure: false,
  });

  const handleColorChange = (color: string) => {
    setOptions((prev) => ({ ...prev, color }));
  };

  const handleSizeChange = (size: number) => {
    setOptions((prev) => ({ ...prev, size }));
  };

  // Calculate A4-proportioned page dimensions — locked to initial (portrait) size
  const toolbarHeight = 250;
  const pageDimsRef = useRef<{ pageWidth: number; pageHeight: number } | null>(null);
  if (!pageDimsRef.current) {
    // Use portrait-oriented dimensions: narrower side as width, taller as height
    const portraitW = Math.min(screenWidth, screenHeight);
    const portraitH = Math.max(screenWidth, screenHeight);
    const availW = portraitW - PAGE_MARGIN * 2;
    const availH = portraitH - toolbarHeight - PAGE_MARGIN * 2;
    let pw: number, ph: number;
    if (availW / availH < A4_RATIO) {
      pw = availW;
      ph = availW / A4_RATIO;
    } else {
      ph = availH;
      pw = availH * A4_RATIO;
    }
    pageDimsRef.current = { pageWidth: Math.round(pw), pageHeight: Math.round(ph) };
  }
  const { pageWidth, pageHeight } = pageDimsRef.current;

  // ── Export actions ──────────────────────────────────

  const handleAddPage = () => {
    setPageCount((prev) => prev + 1);
  };

  const handleExport = async () => {
    try {
      const image = canvasRef.current?.makeImageSnapshot();
      if (!image) {
        Alert.alert('Error', 'Could not capture canvas.');
        return;
      }

      const base64 = image.encodeToBase64(ImageFormat.PNG);
      const fileName = `drawing_${Date.now()}.png`;
      const file = new File(Paths.document, fileName);
      if (file.exists) file.delete();
      file.create();
      file.write(base64, { encoding: 'base64' });

      const available = await Sharing.isAvailableAsync();
      if (available) {
        await Sharing.shareAsync(file.uri, { mimeType: 'image/png' });
      } else {
        Alert.alert('Saved', `Image saved to ${fileName}`);
      }
    } catch (e: any) {
      Alert.alert('Export Error', e.message ?? 'Failed to export image.');
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <DrawingToolbar
        onUndo={history.undo}
        onRedo={history.redo}
        onClear={history.clear}
        canUndo={history.canUndo}
        canRedo={history.canRedo}
        onColorChange={handleColorChange}
        onSizeChange={handleSizeChange}
        currentColor={options.color || '#000000'}
        currentSize={options.size || 8}
        inputMode={inputMode}
        onInputModeToggle={() =>
          setInputMode((prev) => (prev === 'hybrid' ? 'stylus' : 'hybrid'))
        }
        toolType={toolType}
        onToolChange={setToolType}
        eraserSize={eraserSize}
        onEraserSizeChange={setEraserSize}
        onExport={handleExport}
      />

      <View style={styles.canvasArea} onLayout={(e) => {
        // viewport dimensions are measured from the available space
      }}>
        <DrawingCanvas
          width={screenWidth}
          height={screenHeight - toolbarHeight}
          pageWidth={pageWidth}
          pageHeight={pageHeight}
          pageCount={pageCount}
          options={options}
          history={history}
          inputMode={inputMode}
          toolType={toolType}
          eraserSize={eraserSize}
          canvasRef={canvasRef}
        />

        {/* Floating add-page button */}
        <TouchableOpacity
          style={styles.fab}
          onPress={handleAddPage}
          activeOpacity={0.7}
        >
          <Text style={styles.fabText}>+</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  canvasArea: {
    flex: 1,
  },
  fab: {
    position: 'absolute',
    bottom: 24,
    right: 24,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#4A90D9',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 6,
  },
  fabText: {
    color: '#fff',
    fontSize: 28,
    fontWeight: '300',
    lineHeight: 30,
  },
});
