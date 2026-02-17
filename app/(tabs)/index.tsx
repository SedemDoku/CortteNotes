import React, { useState } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import DrawingCanvas from '@/components/DrawingCanvas';
import DrawingToolbar from '@/components/DrawingToolbar';
import type { InputMode } from '@/components/DrawingToolbar';
import { useDrawingHistory } from '@/hooks/useDrawingHistory';
import { DrawingOptions, ToolType, DEFAULT_ERASER_SIZE } from '@/types/drawing';

export default function DrawScreen() {
  const { width, height } = useWindowDimensions();
  const history = useDrawingHistory();

  const [inputMode, setInputMode] = useState<InputMode>('hybrid');
  const [toolType, setToolType] = useState<ToolType>('pen');
  const [eraserSize, setEraserSize] = useState(DEFAULT_ERASER_SIZE);

  const [options, setOptions] = useState<Partial<DrawingOptions>>({
    size: 10,
    color: '#000000',
    thinning: 0.6,
    smoothing: 0.5,
    streamline: 0.5,
    simulatePressure: false, // auto-toggled by DrawingCanvas based on stylus detection
  });

  const handleColorChange = (color: string) => {
    setOptions((prev) => ({ ...prev, color }));
  };

  const handleSizeChange = (size: number) => {
    setOptions((prev) => ({ ...prev, size }));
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
      />

      <DrawingCanvas
        width={width}
        height={height - 250}
        options={options}
        history={history}
        inputMode={inputMode}
        toolType={toolType}
        eraserSize={eraserSize}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
});
