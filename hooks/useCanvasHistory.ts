import { useState, useCallback } from 'react';
import { Stroke } from '@/types/drawing';

export function useCanvasHistory() {
    const [strokes, setStrokesInternal] = useState<Stroke[]>([]);
    const [past, setPast] = useState<Stroke[][]>([]);
    const [future, setFuture] = useState<Stroke[][]>([]);

    const canUndo = past.length > 0;
    const canRedo = future.length > 0;

    // Action: Add a single stroke (records history)
    const addStroke = useCallback((stroke: Stroke) => {
        setPast((prev) => [...prev, strokes]);
        setStrokesInternal((prev) => [...prev, stroke]);
        setFuture([]);
    }, [strokes]);

    // Action: Modify strokes (for smart eraser, etc) - records history
    const modifyStrokes = useCallback((action: (prev: Stroke[]) => Stroke[]) => {
        setPast((prev) => [...prev, strokes]);
        setStrokesInternal((prev) => action(prev));
        setFuture([]);
    }, [strokes]);

    const undo = useCallback(() => {
        if (past.length === 0) return;
        const previous = past[past.length - 1];
        const newPast = past.slice(0, -1);
        setFuture((prev) => [strokes, ...prev]);
        setStrokesInternal(previous);
        setPast(newPast);
    }, [past, strokes]);

    const redo = useCallback(() => {
        if (future.length === 0) return;
        const next = future[0];
        const newFuture = future.slice(1);
        setPast((prev) => [...prev, strokes]);
        setStrokesInternal(next);
        setFuture(newFuture);
    }, [future, strokes]);

    const clear = useCallback(() => {
        if (strokes.length === 0) return;
        setPast((prev) => [...prev, strokes]);
        setStrokesInternal([]);
        setFuture([]);
    }, [strokes]);

    // Raw setter for loading data (resets history)
    const setStrokes = useCallback((newStrokes: Stroke[]) => {
        setStrokesInternal(newStrokes);
        setPast([]);
        setFuture([]);
    }, []);

    return {
        strokes,
        addStroke,
        modifyStrokes,
        undo,
        redo,
        clear,
        canUndo,
        canRedo,
        setStrokes, // Acts as "reset/load"
    };
}