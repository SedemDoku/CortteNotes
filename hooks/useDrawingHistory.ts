import { useState, useCallback } from 'react';
import { Stroke } from '../types/drawing';

export function useDrawingHistory() {
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [undoneStrokes, setUndoneStrokes] = useState<Stroke[]>([]);

  const addStroke = useCallback((stroke: Stroke) => {
    setStrokes((prev) => [...prev, stroke]);
    setUndoneStrokes([]); // Clear redo stack when new stroke is added
  }, []);

  const undo = useCallback(() => {
    setStrokes((prev) => {
      if (prev.length === 0) return prev;
      const lastStroke = prev[prev.length - 1];
      setUndoneStrokes((undone) => [...undone, lastStroke]);
      return prev.slice(0, -1);
    });
  }, []);

  const redo = useCallback(() => {
    setUndoneStrokes((undone) => {
      if (undone.length === 0) return undone;
      const strokeToRedo = undone[undone.length - 1];
      setStrokes((prev) => [...prev, strokeToRedo]);
      return undone.slice(0, -1);
    });
  }, []);

  const clear = useCallback(() => {
    setStrokes([]);
    setUndoneStrokes([]);
  }, []);

  const canUndo = strokes.length > 0;
  const canRedo = undoneStrokes.length > 0;

  return {
    strokes,
    setStrokes,
    addStroke,
    undo,
    redo,
    clear,
    canUndo,
    canRedo,
  };
}
