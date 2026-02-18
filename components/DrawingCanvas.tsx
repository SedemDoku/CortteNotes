import React, { useState, useMemo, useCallback, useRef, useEffect, RefObject } from 'react';
import { StyleSheet, View } from 'react-native';
import { Canvas, Path, Skia, Group, Line as SkiaLine, Rect, Shadow, vec, type CanvasRef, type SkPath } from '@shopify/react-native-skia';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-reanimated';
import { getStroke } from 'perfect-freehand';
import { getSvgPathFromStroke } from '../utils/strokeUtils';
import { useCanvasHistory } from '../hooks/useCanvasHistory';
import { Point, DrawingOptions, DEFAULT_DRAWING_OPTIONS, ToolType } from '../types/drawing';

export type InputMode = 'hybrid' | 'stylus';

interface DrawingCanvasProps {
    width: number;
    height: number;
    pageWidth: number;
    pageHeight: number;
    pageCount?: number;
    options?: Partial<DrawingOptions>;
    history: ReturnType<typeof useCanvasHistory>;
    inputMode?: InputMode;
    toolType?: ToolType;
    eraserSize?: number;
    canvasRef?: RefObject<CanvasRef | null>;
}

// ── Performance constants ────────────────────────────────────
const MIN_DIST_SQ = 2.5 * 2.5;
const SIMPLIFY_THRESHOLD = 200;
const SIMPLIFY_TAIL = 60;
const THROTTLE_MS = 16;
const PAGE_GAP = 40;

function decimatePoints(points: Point[], keepEvery: number): Point[] {
    if (points.length <= keepEvery) return points;
    const result: Point[] = [];
    for (let i = 0; i < points.length; i++) {
        if (i % keepEvery === 0 || i === points.length - 1) {
            result.push(points[i]);
        }
    }
    return result;
}

export default function DrawingCanvas({
    width,
    height,
    pageWidth,
    pageHeight,
    pageCount = 1,
    options = {},
    history,
    inputMode = 'hybrid',
    toolType = 'pen',
    eraserSize = 20,
    canvasRef,
}: DrawingCanvasProps) {
    const { strokes, addStroke, modifyStrokes } = history;

    // ── PERF FIX: Use a counter to trigger re-renders instead of storing path string in state
    // The actual Skia path lives in a ref, avoiding double-parse on every frame
    const [livePathVersion, setLivePathVersion] = useState(0);
    const currentSkiaPathRef = useRef<SkPath | null>(null);

    // ── PERF FIX: Cache parsed Skia paths for committed strokes so they aren't
    // re-parsed on every re-render (which happens ~60fps while drawing)
    const parsedPathCacheRef = useRef<Map<string, SkPath>>(new Map());

    // Clean up cache entries for removed strokes
    useEffect(() => {
        const currentIds = new Set(strokes.map((s) => s.id));
        for (const id of parsedPathCacheRef.current.keys()) {
            if (!currentIds.has(id)) {
                parsedPathCacheRef.current.delete(id);
            }
        }
    }, [strokes]);

    // ── Refs for gesture state ───────────────────────────────
    const pointsRef = useRef<Point[]>([]);
    const isStylusRef = useRef<boolean>(false);
    const ignoreGestureRef = useRef<boolean>(false);
    const activeToolRef = useRef<ToolType>('pen');
    const currentPageRef = useRef(0);

    const inputModeRef = useRef(inputMode);
    const toolTypeRef = useRef(toolType);
    const eraserSizeRef = useRef(eraserSize);
    const pageCountRef = useRef(pageCount);
    const pageHeightRef = useRef(pageHeight);
    useEffect(() => { inputModeRef.current = inputMode; }, [inputMode]);
    useEffect(() => { toolTypeRef.current = toolType; }, [toolType]);
    useEffect(() => { eraserSizeRef.current = eraserSize; }, [eraserSize]);
    useEffect(() => { pageCountRef.current = pageCount; }, [pageCount]);
    useEffect(() => { pageHeightRef.current = pageHeight; }, [pageHeight]);

    // ── Canvas navigation (zoom & pan) ───────────────────────
    const initialTx = (width - pageWidth) / 2;
    const initialTy = (height - pageHeight) / 2;
    const viewScaleRef = useRef(1);
    const viewTxRef = useRef(initialTx);
    const viewTyRef = useRef(initialTy);
    const [viewTransform, setViewTransform] = useState({ scale: 1, tx: initialTx, ty: initialTy });
    const isNavigatingRef = useRef(false);
    const multiTouchRef = useRef(false);
    const isPinchActiveRef = useRef(false);
    const pinchCooldownUntilRef = useRef(0);
    const savedTransformRef = useRef({ scale: 1, tx: 0, ty: 0 });
    const pinchFocalRef = useRef({ x: 0, y: 0 });
    const lastFocalRef = useRef({ x: 0, y: 0 });

    const drawingOptions = { ...DEFAULT_DRAWING_OPTIONS, ...options };
    const drawingOptionsRef = useRef(drawingOptions);
    useEffect(() => { drawingOptionsRef.current = drawingOptions; });

    const totalContentHeight = pageCount * pageHeight + Math.max(0, pageCount - 1) * PAGE_GAP;

    const clampTransform = useCallback(
        (scale: number, tx: number, ty: number) => {
            const scaledPageW = pageWidth * scale;
            const scaledContentH = totalContentHeight * scale;
            const marginX = width / 2;
            const marginY = height / 2;

            let clampedTx = tx;
            let clampedTy = ty;

            const minTx = -(scaledPageW - marginX);
            const maxTx = width - marginX;
            if (minTx < maxTx) {
                clampedTx = Math.max(minTx, Math.min(maxTx, tx));
            } else {
                clampedTx = (width - scaledPageW) / 2;
            }

            const minTy = -(scaledContentH - marginY);
            const maxTy = height - marginY;
            if (minTy < maxTy) {
                clampedTy = Math.max(minTy, Math.min(maxTy, ty));
            } else {
                clampedTy = (height - scaledContentH) / 2;
            }

            return { tx: clampedTx, ty: clampedTy };
        },
        [width, height, pageWidth, totalContentHeight],
    );

    const prevPageCountRef = useRef(pageCount);
    useEffect(() => {
        if (pageCount > prevPageCountRef.current) {
            const newPageIdx = pageCount - 1;
            const newPageTopY = newPageIdx * (pageHeight + PAGE_GAP);
            const scale = viewScaleRef.current;
            const targetTy = -(newPageTopY * scale) + 20;
            const clamped = clampTransform(scale, viewTxRef.current, targetTy);
            viewTxRef.current = clamped.tx;
            viewTyRef.current = clamped.ty;
            setViewTransform({ scale, tx: clamped.tx, ty: clamped.ty });
        }
        prevPageCountRef.current = pageCount;
    }, [pageCount, pageHeight, clampTransform]);

    const lastPathTimeRef = useRef(0);
    const pendingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const generatePathFromPoints = useCallback(
        (pts: Point[], last: boolean): string => {
            if (pts.length < 2) return '';

            let usePts = pts;
            if (!last && pts.length > SIMPLIFY_THRESHOLD) {
                const tail = pts.slice(-SIMPLIFY_TAIL);
                const head = decimatePoints(pts.slice(0, -SIMPLIFY_TAIL), 3);
                usePts = [...head, ...tail];
            }

            const inputPoints = usePts.map((p) => [p.x, p.y, p.pressure]);
            const usingStylusNow = isStylusRef.current;
            const tool = activeToolRef.current;
            const opts = drawingOptionsRef.current;
            const size = tool === 'pen' ? opts.size : eraserSizeRef.current;
            const isEraserTool = tool !== 'pen';

            const outlinePoints = getStroke(inputPoints, {
                size,
                thinning: isEraserTool ? 0.1 : usingStylusNow ? 0.7 : opts.thinning,
                smoothing: opts.smoothing,
                streamline: opts.streamline,
                simulatePressure: isEraserTool ? false : !usingStylusNow,
                last,
            });
            return getSvgPathFromStroke(outlinePoints);
        },
        [],
    );

    // ── PERF FIX: flushPath now parses the Skia path once here and stores it in a ref.
    // The state update is a cheap version counter bump — no string stored in state,
    // no second MakeFromSVGString call in useMemo. Live preview still triggers a re-render.
    const flushPath = useCallback(
        (isFinal: boolean) => {
            const pathData = generatePathFromPoints(pointsRef.current, isFinal);
            if (pathData) {
                currentSkiaPathRef.current = Skia.Path.MakeFromSVGString(pathData);
            } else {
                currentSkiaPathRef.current = null;
            }
            setLivePathVersion((v) => v + 1);
        },
        [generatePathFromPoints],
    );

    const schedulePathUpdate = useCallback(() => {
        const now = Date.now();
        const elapsed = now - lastPathTimeRef.current;

        if (elapsed >= THROTTLE_MS) {
            lastPathTimeRef.current = now;
            flushPath(false);
        } else if (!pendingTimerRef.current) {
            pendingTimerRef.current = setTimeout(() => {
                pendingTimerRef.current = null;
                lastPathTimeRef.current = Date.now();
                flushPath(false);
            }, THROTTLE_MS - elapsed);
        }
    }, [flushPath]);

    // ── Gesture callbacks ────────────────────────────────────

    const handleBegin = useCallback(
        (x: number, y: number, pressure: number, hasStylus: boolean) => {
            multiTouchRef.current = false;

            if (Date.now() < pinchCooldownUntilRef.current) {
                ignoreGestureRef.current = true;
                return;
            }

            if (inputModeRef.current === 'stylus' && !hasStylus) {
                ignoreGestureRef.current = true;
                isNavigatingRef.current = true;
                return;
            }

            ignoreGestureRef.current = false;
            isNavigatingRef.current = false;
            isStylusRef.current = hasStylus;
            activeToolRef.current = toolTypeRef.current;

            const wx = (x - viewTxRef.current) / viewScaleRef.current;
            const wy = (y - viewTyRef.current) / viewScaleRef.current;

            const pH = pageHeightRef.current;
            const pageStep = pH + PAGE_GAP;
            const rawPage = Math.floor(wy / pageStep);
            const pageIdx = Math.max(0, Math.min(pageCountRef.current - 1, rawPage));
            const pageTopY = pageIdx * pageStep;
            const localY = wy - pageTopY;

            if (localY > pH || localY < 0) {
                ignoreGestureRef.current = true;
                return;
            }

            currentPageRef.current = pageIdx;
            pointsRef.current = [{ x: wx, y: localY, pressure }];
            lastPathTimeRef.current = 0;
            if (pendingTimerRef.current) {
                clearTimeout(pendingTimerRef.current);
                pendingTimerRef.current = null;
            }
            currentSkiaPathRef.current = null;
            setLivePathVersion((v) => v + 1);
        },
        [],
    );

    const handleChange = useCallback(
        (x: number, y: number, pressure: number, changeX: number, changeY: number, numPointers: number) => {
            if (numPointers > 1 || isPinchActiveRef.current) {
                multiTouchRef.current = true;
                return;
            }
            if (multiTouchRef.current) return;
            if (Date.now() < pinchCooldownUntilRef.current) return;

            if (isNavigatingRef.current) {
                const rawTx = viewTxRef.current + changeX;
                const rawTy = viewTyRef.current + changeY;
                const clamped = clampTransform(viewScaleRef.current, rawTx, rawTy);
                viewTxRef.current = clamped.tx;
                viewTyRef.current = clamped.ty;
                setViewTransform({ scale: viewScaleRef.current, tx: clamped.tx, ty: clamped.ty });
                return;
            }

            if (ignoreGestureRef.current) return;

            const wx = (x - viewTxRef.current) / viewScaleRef.current;
            const wy = (y - viewTyRef.current) / viewScaleRef.current;
            const pageTopY = currentPageRef.current * (pageHeightRef.current + PAGE_GAP);
            const localY = wy - pageTopY;

            const scaledMinDistSq = MIN_DIST_SQ / (viewScaleRef.current * viewScaleRef.current);
            const pts = pointsRef.current;
            if (pts.length > 0) {
                const last = pts[pts.length - 1];
                const dx = wx - last.x;
                const dy = localY - last.y;
                if (dx * dx + dy * dy < scaledMinDistSq) return;
            }

            pts.push({ x: wx, y: localY, pressure });
            schedulePathUpdate();
        },
        [schedulePathUpdate, clampTransform],
    );

    const handleEnd = useCallback(() => {
        if (isNavigatingRef.current) {
            isNavigatingRef.current = false;
            ignoreGestureRef.current = false;
            return;
        }

        if (multiTouchRef.current) {
            multiTouchRef.current = false;
            pointsRef.current = [];
            currentSkiaPathRef.current = null;
            setLivePathVersion((v) => v + 1);
            return;
        }

        if (ignoreGestureRef.current) {
            ignoreGestureRef.current = false;
            return;
        }

        if (pendingTimerRef.current) {
            clearTimeout(pendingTimerRef.current);
            pendingTimerRef.current = null;
        }

        const currentPoints = pointsRef.current;
        const tool = activeToolRef.current;
        const opts = drawingOptionsRef.current;
        const erSize = eraserSizeRef.current;
        pointsRef.current = [];

        if (currentPoints.length < 2) {
            currentSkiaPathRef.current = null;
            setLivePathVersion((v) => v + 1);
            return;
        }

        if (tool === 'eraser-smart') {
            currentSkiaPathRef.current = null;
            setLivePathVersion((v) => v + 1);
            const page = currentPageRef.current;
            const toleranceSq = (erSize / 2) * (erSize / 2);
            modifyStrokes((prev) =>
                prev.filter((stroke) => {
                    if ((stroke.pageIndex ?? 0) !== page) return true;
                    return !currentPoints.some((ep) =>
                        stroke.points.some((sp) => {
                            const dx = ep.x - sp.x;
                            const dy = ep.y - sp.y;
                            return dx * dx + dy * dy <= toleranceSq;
                        }),
                    );
                }),
            );
            return;
        }

        const pathData = generatePathFromPoints(currentPoints, true);
        currentSkiaPathRef.current = null;
        setLivePathVersion((v) => v + 1);

        if (pathData) {
            const isEraser = tool === 'eraser-blend';
            addStroke({
                id: Date.now().toString(),
                pathData,
                color: opts.color,
                strokeWidth: isEraser ? erSize : opts.size,
                points: currentPoints,
                isEraser,
                eraserType: isEraser ? 'blend' : undefined,
                pageIndex: currentPageRef.current,
            });
        }
    }, [generatePathFromPoints, addStroke, modifyStrokes]);

    const handleFinalize = useCallback(() => {
        if (pendingTimerRef.current) {
            clearTimeout(pendingTimerRef.current);
            pendingTimerRef.current = null;
        }
        ignoreGestureRef.current = false;
        isNavigatingRef.current = false;
        multiTouchRef.current = false;
        isPinchActiveRef.current = false;
        pointsRef.current = [];
        currentSkiaPathRef.current = null;
        setLivePathVersion((v) => v + 1);
    }, []);

    // ── Pinch-to-zoom handlers ────────────────────────────────

    const handlePinchStart = useCallback((focalX: number, focalY: number) => {
        isPinchActiveRef.current = true;
        multiTouchRef.current = true;
        isNavigatingRef.current = false;
        savedTransformRef.current = {
            scale: viewScaleRef.current,
            tx: viewTxRef.current,
            ty: viewTyRef.current,
        };
        pinchFocalRef.current = { x: focalX, y: focalY };
        lastFocalRef.current = { x: focalX, y: focalY };
    }, []);

    const handlePinchChange = useCallback((eScale: number, eFocalX: number, eFocalY: number) => {
        const prev = lastFocalRef.current;
        const focalDx = eFocalX - prev.x;
        const focalDy = eFocalY - prev.y;
        const focalDistSq = focalDx * focalDx + focalDy * focalDy;
        const FOCAL_JUMP_THRESHOLD = 50;
        if (focalDistSq > FOCAL_JUMP_THRESHOLD * FOCAL_JUMP_THRESHOLD) return;
        lastFocalRef.current = { x: eFocalX, y: eFocalY };

        const { scale: s0, tx: tx0, ty: ty0 } = savedTransformRef.current;
        const { x: fx0, y: fy0 } = pinchFocalRef.current;

        const newScale = Math.max(0.25, Math.min(5, s0 * eScale));
        const ratio = newScale / s0;

        const newTx = eFocalX - (fx0 - tx0) * ratio;
        const newTy = eFocalY - (fy0 - ty0) * ratio;

        viewScaleRef.current = newScale;
        viewTxRef.current = newTx;
        viewTyRef.current = newTy;
        setViewTransform({ scale: newScale, tx: newTx, ty: newTy });
    }, []);

    const handlePinchEnd = useCallback(() => {
        pinchCooldownUntilRef.current = Date.now() + 250;
        const clamped = clampTransform(viewScaleRef.current, viewTxRef.current, viewTyRef.current);
        viewTxRef.current = clamped.tx;
        viewTyRef.current = clamped.ty;
        setViewTransform({ scale: viewScaleRef.current, tx: clamped.tx, ty: clamped.ty });
    }, [clampTransform]);

    // ── Gestures ─────────────────────────────────────────────

    const pan = useMemo(
        () =>
            Gesture.Pan()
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
                    runOnJS(handleChange)(event.x, event.y, pressure, event.changeX, event.changeY, event.numberOfPointers);
                })
                .onEnd(() => {
                    runOnJS(handleEnd)();
                })
                .onFinalize(() => {
                    runOnJS(handleFinalize)();
                }),
        [handleBegin, handleChange, handleEnd, handleFinalize],
    );

    const pinch = useMemo(
        () =>
            Gesture.Pinch()
                .onStart((event) => {
                    runOnJS(handlePinchStart)(event.focalX, event.focalY);
                })
                .onChange((event) => {
                    runOnJS(handlePinchChange)(event.scale, event.focalX, event.focalY);
                })
                .onEnd(() => {
                    runOnJS(handlePinchEnd)();
                }),
        [handlePinchStart, handlePinchChange, handlePinchEnd],
    );

    const composed = useMemo(() => Gesture.Simultaneous(pan, pinch), [pan, pinch]);

    // ── Notebook ruled lines ─────────────────────────────────
    const LINE_SPACING = 32;
    const LINE_COLOR = '#BDD7EE';
    const MARGIN_COLOR = '#E88B8B';
    const MARGIN_X = 60;

    const renderNotebookLines = useCallback((pageIdx: number) => {
        const lines: React.ReactElement[] = [];
        const count = Math.floor(pageHeight / LINE_SPACING);
        for (let i = 1; i <= count; i++) {
            const y = i * LINE_SPACING;
            lines.push(
                <SkiaLine
                    key={`p${pageIdx}-rule-${i}`}
                    p1={vec(0, y)}
                    p2={vec(pageWidth, y)}
                    color={LINE_COLOR}
                    style="stroke"
                    strokeWidth={0.5}
                />
            );
        }
        lines.push(
            <SkiaLine
                key={`p${pageIdx}-margin`}
                p1={vec(MARGIN_X, 0)}
                p2={vec(MARGIN_X, pageHeight)}
                color={MARGIN_COLOR}
                style="stroke"
                strokeWidth={1}
            />
        );
        return lines;
    }, [pageWidth, pageHeight]);

    // ── PERF FIX: Pre-render notebook lines into a memo so they aren't
    // re-created as new element arrays on every draw re-render
    const notebookLinesByPage = useMemo(
        () => Array.from({ length: pageCount }, (_, idx) => renderNotebookLines(idx)),
        [pageCount, renderNotebookLines],
    );

    // ── Rendering ────────────────────────────────────────────

    const strokesByPage = useMemo(() => {
        const map = new Map<number, typeof strokes>();
        for (const stroke of strokes) {
            if (stroke.pathData.length === 0) continue;
            const idx = stroke.pageIndex ?? 0;
            const arr = map.get(idx) ?? [];
            arr.push(stroke);
            map.set(idx, arr);
        }
        return map;
    }, [strokes]);

    // Live preview styling
    const isBlendEraserLive = toolType === 'eraser-blend';
    const isSmartEraserLive = toolType === 'eraser-smart';
    const liveColor = isBlendEraserLive
        ? 'white'
        : isSmartEraserLive
            ? 'rgba(255,0,0,0.25)'
            : drawingOptions.color;
    const liveBlendMode = isBlendEraserLive ? 'clear' : 'srcOver';

    // Snapshot for render — read ref value once so all pages see the same path this frame
    const liveSkiaPath = currentSkiaPathRef.current;

    return (
        <View style={[styles.container, { width, height }]}>
            <GestureDetector gesture={composed}>
                <View style={styles.gestureArea}>
                    <Canvas ref={canvasRef} style={styles.canvas} pointerEvents="none">
                        <Group
                            transform={[
                                { translateX: viewTransform.tx },
                                { translateY: viewTransform.ty },
                                { scale: viewTransform.scale },
                            ]}
                        >
                            {Array.from({ length: pageCount }, (_, pageIdx) => {
                                const pageOffsetY = pageIdx * (pageHeight + PAGE_GAP);
                                const pageStrokes = strokesByPage.get(pageIdx) ?? [];
                                const isCurrentPage = pageIdx === currentPageRef.current;

                                // ── PERF FIX: Only enable the compositing layer when needed.
                                // Using `layer` unconditionally forces an offscreen surface per
                                // page on every frame. Only blend-erase strokes actually need it.
                                const hasBlendEraser = pageStrokes.some(
                                    (s) => s.isEraser && s.eraserType === 'blend',
                                );
                                const needsLayer =
                                    hasBlendEraser ||
                                    (isCurrentPage && isBlendEraserLive && liveSkiaPath != null);

                                return (
                                    <Group key={`page-${pageIdx}`} transform={[{ translateY: pageOffsetY }]}>
                                        {/* Page background */}
                                        <Rect x={0} y={0} width={pageWidth} height={pageHeight} color="white">
                                            <Shadow dx={2} dy={3} blur={8} color="rgba(0,0,0,0.3)" />
                                        </Rect>

                                        {/* ── PERF FIX: Use pre-memoised line elements */}
                                        {notebookLinesByPage[pageIdx]}

                                        <Group
                                            clip={Skia.XYWHRect(0, 0, pageWidth, pageHeight)}
                                            layer={needsLayer}
                                        >
                                            {pageStrokes.map((stroke) => {
                                                const isBlendEraser =
                                                    stroke.isEraser && stroke.eraserType === 'blend';

                                                // ── PERF FIX: Retrieve cached SkPath; parse once and store.
                                                // Without this, MakeFromSVGString runs for every stroke on
                                                // every re-render (~60fps while drawing).
                                                let skPath = parsedPathCacheRef.current.get(stroke.id);
                                                if (!skPath) {
                                                    skPath =
                                                        Skia.Path.MakeFromSVGString(stroke.pathData) ??
                                                        Skia.Path.Make();
                                                    parsedPathCacheRef.current.set(stroke.id, skPath);
                                                }

                                                return (
                                                    <Path
                                                        key={stroke.id}
                                                        path={skPath}
                                                        style="fill"
                                                        color={isBlendEraser ? 'white' : stroke.color}
                                                        blendMode={isBlendEraser ? 'clear' : 'srcOver'}
                                                    />
                                                );
                                            })}

                                            {/* Live stroke preview — uses pre-parsed ref, no extra parse */}
                                            {isCurrentPage && liveSkiaPath ? (
                                                <Path
                                                    path={liveSkiaPath}
                                                    style="fill"
                                                    color={liveColor}
                                                    blendMode={liveBlendMode as any}
                                                />
                                            ) : null}
                                        </Group>
                                    </Group>
                                );
                            })}
                        </Group>
                    </Canvas>
                </View>
            </GestureDetector>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        backgroundColor: '#e8e8e8',
        overflow: 'hidden',
    },
    gestureArea: {
        flex: 1,
    },
    canvas: {
        flex: 1,
    },
});