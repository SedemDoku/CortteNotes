import React, { useState, useMemo, useCallback, useRef, useEffect, RefObject } from 'react';
import { StyleSheet, View } from 'react-native';
import { Canvas, Path, Skia, Group, Line as SkiaLine, Rect, Shadow, vec, type CanvasRef } from '@shopify/react-native-skia';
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
    pageWidth: number;
    pageHeight: number;
    pageCount?: number;
    options?: Partial<DrawingOptions>;
    history: ReturnType<typeof useDrawingHistory>;
    inputMode?: InputMode;
    toolType?: ToolType;
    eraserSize?: number;
    canvasRef?: RefObject<CanvasRef | null>;
}

// ── Performance constants ────────────────────────────────────
// Minimum squared distance between sampled points (px²) — skip sub-pixel moves
const MIN_DIST_SQ = 2.5 * 2.5;
// After this many points, decimate older points mid-stroke
const SIMPLIFY_THRESHOLD = 200;
// Keep this many recent points at full resolution during decimation
const SIMPLIFY_TAIL = 60;
// Throttle interval for path generation (~60 fps)
const THROTTLE_MS = 16;
// Gap between pages in multi-page mode (px)
const PAGE_GAP = 40;

/** Thin out points by keeping every Nth one (plus the last). */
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
    const { strokes, addStroke, setStrokes } = history;
    const [currentPathData, setCurrentPathData] = useState<string>('');

    // ── Refs for gesture state (avoid re-renders per point) ──
    const pointsRef = useRef<Point[]>([]);
    const isStylusRef = useRef<boolean>(false);
    const ignoreGestureRef = useRef<boolean>(false);
    const activeToolRef = useRef<ToolType>('pen');
    const currentPageRef = useRef(0);

    // Keep prop snapshots in refs so gesture callbacks always see latest values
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
    // Center the page in the viewport initially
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

    /** Clamp translate so the pages always stay at least partially visible. */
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

            const didClampX = clampedTx !== tx;
            const didClampY = clampedTy !== ty;
            if (didClampX || didClampY) {
                console.log('[CLAMP]', {
                    scale: scale.toFixed(3),
                    input: { tx: tx.toFixed(1), ty: ty.toFixed(1) },
                    output: { tx: clampedTx.toFixed(1), ty: clampedTy.toFixed(1) },
                    boundsX: { min: minTx.toFixed(1), max: maxTx.toFixed(1), crossed: minTx >= maxTx },
                    boundsY: { min: minTy.toFixed(1), max: maxTy.toFixed(1), crossed: minTy >= maxTy },
                    viewport: { w: width, h: height },
                    scaledPage: { w: scaledPageW.toFixed(1), h: scaledContentH.toFixed(1) },
                });
            }

            return { tx: clampedTx, ty: clampedTy };
        },
        [width, height, pageWidth, totalContentHeight],
    );
    // Auto-scroll to newly added page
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
    // Throttle state
    const lastPathTimeRef = useRef(0);
    const pendingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    /** Generate an SVG path string from points, with mid-stroke decimation for long strokes. */
    const generatePathFromPoints = useCallback(
        (pts: Point[], last: boolean): string => {
            if (pts.length < 2) return '';

            // Mid-stroke decimation: thin older points, keep tail at full res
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
        [], // all values come from refs
    );

    /** Build path from current pointsRef and push to state. */
    const flushPath = useCallback(
        (isFinal: boolean) => {
            const pathData = generatePathFromPoints(pointsRef.current, isFinal);
            setCurrentPathData(pathData);
        },
        [generatePathFromPoints],
    );

    /** Throttled path update — at most once per THROTTLE_MS. */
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

    // ── Gesture callbacks (called via scheduleOnRN) ───────────────

    const handleBegin = useCallback(
        (x: number, y: number, pressure: number, hasStylus: boolean) => {
            multiTouchRef.current = false;

            console.log('[GESTURE] begin', {
                x: x.toFixed(1), y: y.toFixed(1),
                hasStylus,
                inputMode: inputModeRef.current,
                tool: toolTypeRef.current,
                transform: {
                    scale: viewScaleRef.current.toFixed(3),
                    tx: viewTxRef.current.toFixed(1),
                    ty: viewTyRef.current.toFixed(1),
                },
            });

            // Post-pinch cooldown — ignore gestures for 250ms after a pinch ends
            if (Date.now() < pinchCooldownUntilRef.current) {
                console.log('[GESTURE] → blocked by pinch cooldown');
                ignoreGestureRef.current = true;
                return;
            }

            // Finger in stylus-only mode → navigate instead of draw
            if (inputModeRef.current === 'stylus' && !hasStylus) {
                console.log('[GESTURE] → finger nav mode (stylus-only)');
                ignoreGestureRef.current = true;
                isNavigatingRef.current = true;
                return;
            }

            ignoreGestureRef.current = false;
            isNavigatingRef.current = false;
            isStylusRef.current = hasStylus;
            activeToolRef.current = toolTypeRef.current;

            // Convert screen coords to world (canvas) coords
            const wx = (x - viewTxRef.current) / viewScaleRef.current;
            const wy = (y - viewTyRef.current) / viewScaleRef.current;

            // Determine which page the touch is on
            const pH = pageHeightRef.current;
            const pageStep = pH + PAGE_GAP;
            const rawPage = Math.floor(wy / pageStep);
            const pageIdx = Math.max(0, Math.min(pageCountRef.current - 1, rawPage));
            const pageTopY = pageIdx * pageStep;
            const localY = wy - pageTopY;

            // Touch is in the gap between pages — ignore
            if (localY > pH || localY < 0) {
                console.log('[GESTURE] → touch in page gap, ignoring');
                ignoreGestureRef.current = true;
                return;
            }

            console.log('[GESTURE] → drawing on page', pageIdx, 'localY:', localY.toFixed(1));
            currentPageRef.current = pageIdx;
            pointsRef.current = [{ x: wx, y: localY, pressure }];
            lastPathTimeRef.current = 0;
            if (pendingTimerRef.current) {
                clearTimeout(pendingTimerRef.current);
                pendingTimerRef.current = null;
            }
            setCurrentPathData('');
        },
        [],
    );

    const handleChange = useCallback(
        (x: number, y: number, pressure: number, changeX: number, changeY: number, numPointers: number) => {
            // Multi-touch detected → stop drawing, let pinch handle it
            if (numPointers > 1 || isPinchActiveRef.current) {
                if (!multiTouchRef.current) {
                    console.log('[GESTURE] multi-touch detected (pointers:', numPointers, 'pinchActive:', isPinchActiveRef.current, ')');
                }
                multiTouchRef.current = true;
                return;
            }
            if (multiTouchRef.current) return; // Don't resume drawing after multi-touch

            // Post-pinch cooldown — suppress pan for 250ms after first finger lifts
            if (Date.now() < pinchCooldownUntilRef.current) return;

            // One-finger navigation (stylus mode + finger input)
            if (isNavigatingRef.current) {
                const rawTx = viewTxRef.current + changeX;
                const rawTy = viewTyRef.current + changeY;
                console.log('[NAV] pan delta:', changeX.toFixed(1), changeY.toFixed(1),
                    'raw:', rawTx.toFixed(1), rawTy.toFixed(1));
                const clamped = clampTransform(viewScaleRef.current, rawTx, rawTy);
                viewTxRef.current = clamped.tx;
                viewTyRef.current = clamped.ty;
                setViewTransform({ scale: viewScaleRef.current, tx: clamped.tx, ty: clamped.ty });
                return;
            }

            if (ignoreGestureRef.current) return;

            // Convert screen coords to world coords, then to page-local
            const wx = (x - viewTxRef.current) / viewScaleRef.current;
            const wy = (y - viewTyRef.current) / viewScaleRef.current;
            const pageTopY = currentPageRef.current * (pageHeightRef.current + PAGE_GAP);
            const localY = wy - pageTopY;

            // Distance filter — scale threshold for zoom level
            const scaledMinDistSq = MIN_DIST_SQ / (viewScaleRef.current * viewScaleRef.current);
            const pts = pointsRef.current;
            if (pts.length > 0) {
                const last = pts[pts.length - 1];
                const dx = wx - last.x;
                const dy = localY - last.y;
                if (dx * dx + dy * dy < scaledMinDistSq) return;
            }

            pts.push({ x: wx, y: localY, pressure }); // mutate in-place, no array copy
            schedulePathUpdate();
        },
        [schedulePathUpdate, clampTransform],
    );

    const handleEnd = useCallback(() => {
        console.log('[GESTURE] end', {
            isNavigating: isNavigatingRef.current,
            multiTouch: multiTouchRef.current,
            ignored: ignoreGestureRef.current,
            pointCount: pointsRef.current.length,
            transform: {
                scale: viewScaleRef.current.toFixed(3),
                tx: viewTxRef.current.toFixed(1),
                ty: viewTyRef.current.toFixed(1),
            },
        });

        // End navigation pan
        if (isNavigatingRef.current) {
            isNavigatingRef.current = false;
            ignoreGestureRef.current = false;
            return;
        }

        // Multi-touch was used (pinch zoom) — discard partial stroke
        if (multiTouchRef.current) {
            multiTouchRef.current = false;
            pointsRef.current = [];
            setCurrentPathData('');
            return;
        }

        if (ignoreGestureRef.current) {
            ignoreGestureRef.current = false;
            return;
        }

        // Flush any pending throttled update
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
            setCurrentPathData('');
            return;
        }

        // ── Smart eraser: remove strokes on this page that were touched ──
        if (tool === 'eraser-smart') {
            setCurrentPathData('');
            const page = currentPageRef.current;
            const toleranceSq = (erSize / 2) * (erSize / 2);
            setStrokes((prev) =>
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
        setCurrentPathData('');

        if (pathData) {
            const isEraser = tool === 'eraser-blend' || tool === 'eraser-color';
            addStroke({
                id: Date.now().toString(),
                pathData,
                color: isEraser
                    ? tool === 'eraser-color'
                        ? '#FFFFFF'
                        : opts.color
                    : opts.color,
                strokeWidth: isEraser ? erSize : opts.size,
                points: currentPoints,
                isEraser,
                eraserType: tool === 'eraser-blend' ? 'blend' : tool === 'eraser-color' ? 'color' : undefined,
                pageIndex: currentPageRef.current,
            });
        }
    }, [generatePathFromPoints, addStroke, setStrokes]);

    const handleFinalize = useCallback(() => {
        console.log('[GESTURE] finalize', {
            transform: {
                scale: viewScaleRef.current.toFixed(3),
                tx: viewTxRef.current.toFixed(1),
                ty: viewTyRef.current.toFixed(1),
            },
            wasPinch: isPinchActiveRef.current,
        });
        if (pendingTimerRef.current) {
            clearTimeout(pendingTimerRef.current);
            pendingTimerRef.current = null;
        }
        ignoreGestureRef.current = false;
        isNavigatingRef.current = false;
        multiTouchRef.current = false;
        isPinchActiveRef.current = false;
        pointsRef.current = [];
        setCurrentPathData('');
    }, []);

    // ── Pinch-to-zoom handlers ────────────────────────────────

    const handlePinchStart = useCallback((focalX: number, focalY: number) => {
        // Stop any pan navigation immediately — pinch takes over
        isPinchActiveRef.current = true;
        multiTouchRef.current = true;
        isNavigatingRef.current = false;

        console.log('[PINCH] start', {
            focalX: focalX.toFixed(1), focalY: focalY.toFixed(1),
            currentTransform: {
                scale: viewScaleRef.current.toFixed(3),
                tx: viewTxRef.current.toFixed(1),
                ty: viewTyRef.current.toFixed(1),
            },
        });
        savedTransformRef.current = {
            scale: viewScaleRef.current,
            tx: viewTxRef.current,
            ty: viewTyRef.current,
        };
        pinchFocalRef.current = { x: focalX, y: focalY };
        lastFocalRef.current = { x: focalX, y: focalY };
    }, []);

    const handlePinchChange = useCallback((eScale: number, eFocalX: number, eFocalY: number) => {
        // Reject if focal point jumped too far — means a finger lifted mid-pinch
        const prev = lastFocalRef.current;
        const focalDx = eFocalX - prev.x;
        const focalDy = eFocalY - prev.y;
        const focalDistSq = focalDx * focalDx + focalDy * focalDy;
        const FOCAL_JUMP_THRESHOLD = 50; // px
        if (focalDistSq > FOCAL_JUMP_THRESHOLD * FOCAL_JUMP_THRESHOLD) {
            console.log('[PINCH] change REJECTED — focal jumped', Math.sqrt(focalDistSq).toFixed(1), 'px');
            return;
        }
        lastFocalRef.current = { x: eFocalX, y: eFocalY };

        const { scale: s0, tx: tx0, ty: ty0 } = savedTransformRef.current;
        const { x: fx0, y: fy0 } = pinchFocalRef.current;

        const newScale = Math.max(0.25, Math.min(5, s0 * eScale));
        const ratio = newScale / s0;

        const newTx = eFocalX - (fx0 - tx0) * ratio;
        const newTy = eFocalY - (fy0 - ty0) * ratio;

        console.log('[PINCH] change', {
            eScale: eScale.toFixed(3),
            savedScale: s0.toFixed(3),
            newScale: newScale.toFixed(3),
            focal: { x: eFocalX.toFixed(1), y: eFocalY.toFixed(1) },
            savedFocal: { x: fx0.toFixed(1), y: fy0.toFixed(1) },
            result: { tx: newTx.toFixed(1), ty: newTy.toFixed(1) },
        });

        // Don't clamp during pinch — focal point tracking must stay exact
        viewScaleRef.current = newScale;
        viewTxRef.current = newTx;
        viewTyRef.current = newTy;
        setViewTransform({ scale: newScale, tx: newTx, ty: newTy });
    }, []);

    const handlePinchEnd = useCallback(() => {
        // Start cooldown now — blocks pan events for 250ms while the
        // user lifts their second finger after the first one leaves.
        pinchCooldownUntilRef.current = Date.now() + 250;

        console.log('[PINCH] end — applying clamp', {
            beforeClamp: {
                scale: viewScaleRef.current.toFixed(3),
                tx: viewTxRef.current.toFixed(1),
                ty: viewTyRef.current.toFixed(1),
            },
        });
        // Clamp to bounds after pinch ends
        const clamped = clampTransform(viewScaleRef.current, viewTxRef.current, viewTyRef.current);
        console.log('[PINCH] end — after clamp', {
            tx: clamped.tx.toFixed(1),
            ty: clamped.ty.toFixed(1),
            movedX: (clamped.tx - viewTxRef.current).toFixed(1),
            movedY: (clamped.ty - viewTyRef.current).toFixed(1),
        });
        viewTxRef.current = clamped.tx;
        viewTyRef.current = clamped.ty;
        setViewTransform({ scale: viewScaleRef.current, tx: clamped.tx, ty: clamped.ty });
    }, [clampTransform]);

    // ── Gesture ──────────────────────────────────────────────

    const pan = useMemo(
        () =>
            Gesture.Pan()
                .minDistance(0)
                .onBegin((event) => {
                    const stylusData = (event as any).stylusData;
                    const hasStylus = stylusData != null;
                    const pressure = stylusData?.pressure ?? 0.5;
                    console.log('[PAN_GESTURE] onBegin pointers:', event.numberOfPointers);
                    runOnJS(handleBegin)(event.x, event.y, pressure, hasStylus);
                })
                .onChange((event) => {
                    const stylusData = (event as any).stylusData;
                    const pressure = stylusData?.pressure ?? 0.5;
                    runOnJS(handleChange)(event.x, event.y, pressure, event.changeX, event.changeY, event.numberOfPointers);
                })
                .onEnd(() => {
                    console.log('[PAN_GESTURE] onEnd');
                    runOnJS(handleEnd)();
                })
                .onFinalize(() => {
                    console.log('[PAN_GESTURE] onFinalize');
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

    const composed = useMemo(
        () => Gesture.Simultaneous(pan, pinch),
        [pan, pinch],
    );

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

    // ── Rendering ────────────────────────────────────────────

    // Group strokes by page for efficient per-page rendering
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

    const currentSkiaPath = useMemo(() => {
        if (!currentPathData) return null;
        return Skia.Path.MakeFromSVGString(currentPathData);
    }, [currentPathData]);

    // Live preview styling based on active tool
    const isBlendEraserLive = toolType === 'eraser-blend';
    const isColorEraserLive = toolType === 'eraser-color';
    const isSmartEraserLive = toolType === 'eraser-smart';
    const liveColor = isBlendEraserLive
        ? 'white'
        : isColorEraserLive
            ? '#FFFFFF'
            : isSmartEraserLive
                ? 'rgba(255,0,0,0.25)'
                : drawingOptions.color;
    const liveBlendMode = isBlendEraserLive ? 'clear' : 'srcOver';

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

                                return (
                                    <Group key={`page-${pageIdx}`} transform={[{ translateY: pageOffsetY }]}>
                                        {/* Page background (white paper with shadow) */}
                                        <Rect x={0} y={0} width={pageWidth} height={pageHeight} color="white">
                                            <Shadow dx={2} dy={3} blur={8} color="rgba(0,0,0,0.3)" />
                                        </Rect>

                                        {renderNotebookLines(pageIdx)}

                                        <Group
                                            clip={Skia.XYWHRect(0, 0, pageWidth, pageHeight)}
                                            layer
                                        >
                                            {pageStrokes.map((stroke) => {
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
                                            })}

                                            {pageIdx === currentPageRef.current && currentSkiaPath ? (
                                                <Path
                                                    path={currentSkiaPath}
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
