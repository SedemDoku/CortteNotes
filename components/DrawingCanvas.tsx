import React, { useState, useMemo, useCallback, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { Canvas, Path, Skia, Group } from '@shopify/react-native-skia';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-reanimated';
import { getStroke } from 'perfect-freehand';
import { getSvgPathFromStroke } from '../utils/strokeUtils';
import { useDrawingHistory } from '../hooks/useDrawingHistory';
import { Point, DrawingOptions, DEFAULT_DRAWING_OPTIONS, ToolType } from '../types/drawing';

export type InputMode = 'hybrid' | 'stylus';

interface DrawingCanvasProps {
    width: number;
    height: number;
    options?: Partial<DrawingOptions>;
    history: ReturnType<typeof useDrawingHistory>;
    inputMode?: InputMode;
    toolType?: ToolType;
    eraserSize?: number;
}

export default function DrawingCanvas({
    width,
    height,
    options = {},
    history,
    inputMode = 'hybrid',
    toolType = 'pen',
    eraserSize = 20,
}: DrawingCanvasProps) {
    const { strokes, addStroke, setStrokes } = history;
    const [currentPathData, setCurrentPathData] = useState<string>('');

    // Use a ref for points so gesture handlers always see fresh data
    // without needing to call addStroke inside a setState updater
    const pointsRef = useRef<Point[]>([]);

    // Track whether the current stroke is from a stylus
    const isStylusRef = useRef<boolean>(false);

    // Track whether the current gesture should be ignored (finger in stylus-only mode)
    const ignoreGestureRef = useRef<boolean>(false);

    // Track the active tool at gesture start (so mid-stroke tool switches don't break)
    const activeToolRef = useRef<ToolType>('pen');

    const drawingOptions = { ...DEFAULT_DRAWING_OPTIONS, ...options };

    /** Decide the stroke size based on current tool */
    const getActiveSize = useCallback(() => {
        return activeToolRef.current === 'pen' ? drawingOptions.size : eraserSize;
    }, [drawingOptions.size, eraserSize]);

    const generatePathFromPoints = useCallback(
        (pts: Point[], last: boolean): string => {
            if (pts.length < 2) return '';
            const inputPoints = pts.map((p) => [p.x, p.y, p.pressure]);

            // When using a real stylus, use actual pressure data with higher thinning
            // When using finger, simulate pressure for natural-looking strokes
            const usingStylusNow = isStylusRef.current;
            const size = getActiveSize();
            const isEraserTool = activeToolRef.current !== 'pen';

            const outlinePoints = getStroke(inputPoints, {
                size,
                // Erasers use minimal thinning for consistent width
                thinning: isEraserTool ? 0.1 : usingStylusNow ? 0.7 : drawingOptions.thinning,
                smoothing: drawingOptions.smoothing,
                streamline: drawingOptions.streamline,
                simulatePressure: isEraserTool ? false : !usingStylusNow,
                last,
            });
            return getSvgPathFromStroke(outlinePoints);
        },
        [drawingOptions, getActiveSize],
    );

    // JS-thread handler: start a new stroke
    const handleBegin = useCallback(
        (x: number, y: number, pressure: number, hasStylus: boolean) => {
            // In stylus-only mode, ignore finger input on the canvas
            if (inputMode === 'stylus' && !hasStylus) {
                ignoreGestureRef.current = true;
                return;
            }
            ignoreGestureRef.current = false;
            isStylusRef.current = hasStylus;
            activeToolRef.current = toolType; // snapshot tool at gesture start
            pointsRef.current = [{ x, y, pressure }];
            setCurrentPathData('');
        },
        [inputMode, toolType],
    );

    // JS-thread handler: continue the stroke
    const handleChange = useCallback(
        (x: number, y: number, pressure: number) => {
            if (ignoreGestureRef.current) return;
            pointsRef.current = [...pointsRef.current, { x, y, pressure }];
            const pathData = generatePathFromPoints(pointsRef.current, false);
            setCurrentPathData(pathData);
        },
        [generatePathFromPoints],
    );

    // JS-thread handler: finish the stroke
    const handleEnd = useCallback(() => {
        if (ignoreGestureRef.current) {
            ignoreGestureRef.current = false;
            return;
        }
        const currentPoints = pointsRef.current;
        const tool = activeToolRef.current;
        pointsRef.current = [];

        if (currentPoints.length < 2) {
            setCurrentPathData('');
            return;
        }

        // ── Smart eraser: remove entire strokes that were touched ──
        if (tool === 'eraser-smart') {
            setCurrentPathData('');
            const tolerance = eraserSize / 2;
            setStrokes((prev) =>
                prev.filter((stroke) => {
                    // Check if any point in the gesture path is close to any stroke point
                    return !currentPoints.some((ep) =>
                        stroke.points.some((sp) => {
                            const dx = ep.x - sp.x;
                            const dy = ep.y - sp.y;
                            return Math.sqrt(dx * dx + dy * dy) <= tolerance;
                        }),
                    );
                }),
            );
            return;
        }

        const pathData = generatePathFromPoints(currentPoints, true);
        setCurrentPathData('');

        if (pathData) {
            const isEraser = tool === 'eraser-blend' || tool === 'eraser-color';
            addStroke({
                id: Date.now().toString(),
                pathData,
                color: isEraser
                    ? tool === 'eraser-color'
                        ? '#FFFFFF'
                        : drawingOptions.color
                    : drawingOptions.color,
                strokeWidth: isEraser ? eraserSize : drawingOptions.size,
                points: currentPoints,
                isEraser,
                eraserType: tool === 'eraser-blend' ? 'blend' : tool === 'eraser-color' ? 'color' : undefined,
            });
        }
    }, [generatePathFromPoints, addStroke, setStrokes, drawingOptions.color, drawingOptions.size, eraserSize]);

    // JS-thread handler: cancel/cleanup
    const handleFinalize = useCallback(() => {
        ignoreGestureRef.current = false;
        pointsRef.current = [];
        setCurrentPathData('');
    }, []);

    const pan = Gesture.Pan()
        .minDistance(0)
        .onBegin((event) => {
            const stylusData = (event as any).stylusData;
            const hasStylus = stylusData != null;
            const pressure = stylusData?.pressure ?? 0.5;
            runOnJS(handleBegin)(event.x, event.y, pressure, hasStylus);
        })
        .onChange((event) => {
            const stylusData = (event as any).stylusData;
            const pressure = stylusData?.pressure ?? 0.5;
            runOnJS(handleChange)(event.x, event.y, pressure);
        })
        .onEnd(() => {
            runOnJS(handleEnd)();
        })
        .onFinalize(() => {
            runOnJS(handleFinalize)();
        });

    const renderedStrokes = useMemo(
        () =>
            strokes
                .filter((stroke) => stroke.pathData.length > 0)
                .map((stroke) => {
                    const isBlendEraser = stroke.isEraser && stroke.eraserType === 'blend';
                    return (
                        <Path
                            key={stroke.id}
                            path={Skia.Path.MakeFromSVGString(stroke.pathData) ?? Skia.Path.Make()}
                            style="fill"
                            color={isBlendEraser ? 'white' : stroke.color}
                            blendMode={isBlendEraser ? 'clear' : 'srcOver'}
                        />
                    );
                }),
        [strokes],
    );

    // Pre-parse current path to a Skia Path object
    const currentSkiaPath = useMemo(() => {
        if (!currentPathData) return null;
        return Skia.Path.MakeFromSVGString(currentPathData);
    }, [currentPathData]);

    // Determine live preview color/blendMode based on active tool
    const isBlendEraserLive = toolType === 'eraser-blend';
    const isColorEraserLive = toolType === 'eraser-color';
    const isSmartEraserLive = toolType === 'eraser-smart';
    const liveColor = isBlendEraserLive
        ? 'white'
        : isColorEraserLive
            ? '#FFFFFF'
            : isSmartEraserLive
                ? 'rgba(255,0,0,0.25)' // translucent red preview for smart eraser
                : drawingOptions.color;
    const liveBlendMode = isBlendEraserLive ? 'clear' : 'srcOver';

    return (
        <View style={[styles.container, { width, height }]}>
            <GestureDetector gesture={pan}>
                <View style={styles.gestureArea}>
                    <Canvas style={styles.canvas} pointerEvents="none">
                        {/* Group with layer enables blendMode="clear" for blend eraser */}
                        <Group layer>
                            {renderedStrokes}

                            {currentSkiaPath ? (
                                <Path
                                    path={currentSkiaPath}
                                    style="fill"
                                    color={liveColor}
                                    blendMode={liveBlendMode as any}
                                />
                            ) : null}
                        </Group>
                    </Canvas>
                </View>
            </GestureDetector>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        backgroundColor: 'white',
    },
    gestureArea: {
        flex: 1,
    },
    canvas: {
        flex: 1,
    },
});
