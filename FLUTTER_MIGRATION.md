# CorteNotes — Flutter Migration Document

> **Purpose**: This document provides an exhaustive, function-by-function, file-by-file specification of the existing React Native (Expo SDK 54) CorteNotes application so that an AI agent can rebuild it faithfully in Flutter/Dart. Every data structure, algorithm, constant, gesture interaction, and rendering detail is documented below.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Technology Stack Mapping](#2-technology-stack-mapping)
3. [Project Structure](#3-project-structure)
4. [Data Types & Models](#4-data-types--models)
5. [Drawing History State Management](#5-drawing-history-state-management)
6. [Stroke Utilities](#6-stroke-utilities)
7. [PDF Utilities](#7-pdf-utilities)
8. [Drawing Canvas — Full Specification](#8-drawing-canvas--full-specification)
9. [Drawing Toolbar](#9-drawing-toolbar)
10. [Screen: Draw (index.tsx)](#10-screen-draw-indextsx)
11. [Screen: Notes (explore.tsx)](#11-screen-notes-exploretsx)
12. [Navigation & Layout](#12-navigation--layout)
13. [Theming & Styling](#13-theming--styling)
14. [Utility Components](#14-utility-components)
15. [App Configuration](#15-app-configuration)
16. [Flutter Package Recommendations](#16-flutter-package-recommendations)
17. [Migration Checklist](#17-migration-checklist)
18. [Critical Implementation Notes](#18-critical-implementation-notes)

---

## 1. Project Overview

**CorteNotes** is a multi-page notebook/drawing app built with React Native + Expo. Its core feature is a pressure-sensitive, stylus-aware freehand drawing canvas that renders strokes using Skia. The app supports:

- **Freehand drawing** with pressure sensitivity (stylus & finger)
- **Multiple tool types**: Pen, Blend Eraser, Color Eraser, Smart Eraser
- **Multi-page notebooks** with ruled lines (notebook paper aesthetic)
- **Pinch-to-zoom and pan navigation** across pages
- **Undo/Redo** history stack
- **PNG export** with share sheet
- **PDF export** (creating new PDFs, annotating existing ones, inserting images)
- **Light/Dark theme** support
- **Tab navigation**: Draw tab + Notes tab (placeholder)

### App Identity

- **Name**: CortteNotes
- **Slug**: CortteNotes
- **Version**: 1.0.0
- **Orientation**: Portrait (locked)
- **Scheme**: `corttenotes://`

---

## 2. Technology Stack Mapping

| React Native / Expo                         | Flutter Equivalent                                        | Notes                                                                                                               |
| ------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `@shopify/react-native-skia`                | `flutter_custom_paint` / `CustomPainter`                  | Flutter has native Skia via `CustomPaint`. Alternatively use the `flutter_canvas_kit` or raw `Canvas` API directly. |
| `react-native-gesture-handler` (Pan, Pinch) | `GestureDetector` / `RawGestureDetector`                  | Flutter's built-in gesture system. Use `ScaleGestureRecognizer` for pinch.                                          |
| `react-native-reanimated`                   | Not needed                                                | Flutter animations are built-in.                                                                                    |
| `perfect-freehand`                          | `perfect_freehand` (Dart port)                            | There is a Dart port: `perfect_freehand` package on pub.dev.                                                        |
| `pdf-lib`                                   | `pdf` or `syncfusion_flutter_pdf`                         | For PDF creation. `printing` package for share/print.                                                               |
| `expo-file-system`                          | `path_provider` + `dart:io`                               | Standard file I/O.                                                                                                  |
| `expo-sharing`                              | `share_plus`                                              | Share files via system sheet.                                                                                       |
| `expo-router` (file-based routing)          | `go_router` or `auto_route`                               | Flutter navigation.                                                                                                 |
| `expo-haptics`                              | `HapticFeedback` from `flutter/services.dart`             | Built-in.                                                                                                           |
| `expo-symbols` / `@expo/vector-icons`       | `Icons` class (Material Icons) / `cupertino_icons`        | Built-in icon sets.                                                                                                 |
| `react-native-safe-area-context`            | `SafeArea` widget                                         | Built-in.                                                                                                           |
| `expo-image-picker`                         | `image_picker`                                            | For selecting images.                                                                                               |
| `expo-document-picker`                      | `file_picker`                                             | For selecting documents.                                                                                            |
| React `useState` / `useCallback`            | `StatefulWidget` / `ChangeNotifier` / `Riverpod` / `Bloc` | State management choice. Recommend `Riverpod` or `ChangeNotifier` for simplicity.                                   |
| SVG path strings for strokes                | `Path` objects from `dart:ui`                             | Flutter uses `Path` objects directly on `Canvas`, no SVG conversion needed.                                         |

---

## 3. Project Structure

### Current React Native Structure

```
CortteNotes/
├── app/                          # Expo Router pages
│   ├── _layout.tsx               # Root layout (GestureHandler, ThemeProvider, Stack)
│   ├── modal.tsx                 # Generic modal screen
│   └── (tabs)/
│       ├── _layout.tsx           # Tab bar configuration
│       ├── index.tsx             # Draw screen (main canvas)
│       └── explore.tsx           # Notes list screen (placeholder)
├── components/
│   ├── DrawingCanvas.tsx         # Core drawing canvas (581 lines)
│   ├── DrawingToolbar.tsx        # Tool/color/size picker toolbar (275 lines)
│   ├── themed-text.tsx           # Theme-aware Text component
│   ├── themed-view.tsx           # Theme-aware View component
│   ├── haptic-tab.tsx            # Haptic feedback tab button
│   └── ui/
│       ├── icon-symbol.tsx       # Android/Web icon (MaterialIcons)
│       └── icon-symbol.ios.tsx   # iOS icon (SF Symbols)
├── constants/
│   └── theme.ts                  # Color palette (light/dark) + font config
├── hooks/
│   ├── use-color-scheme.ts       # Re-exports RN's useColorScheme
│   ├── use-theme-color.ts        # Resolves theme-aware colors
│   └── useDrawingHistory.ts      # Undo/redo stroke stack
├── types/
│   └── drawing.ts                # Point, Stroke, DrawingOptions, ToolType
└── utils/
    ├── strokeUtils.ts            # SVG path generation from perfect-freehand output
    └── pdfUtils.ts               # PDF creation, annotation, image insertion, sharing
```

### Recommended Flutter Structure

```
lib/
├── main.dart                     # App entry, MaterialApp, theme, routes
├── models/
│   ├── point.dart                # Point data class
│   ├── stroke.dart               # Stroke data class
│   └── drawing_options.dart      # DrawingOptions + defaults
├── state/
│   └── drawing_history.dart      # Undo/redo ChangeNotifier or Riverpod provider
├── widgets/
│   ├── drawing_canvas.dart       # CustomPaint-based drawing canvas
│   ├── drawing_toolbar.dart      # Toolbar widget
│   └── notebook_painter.dart     # CustomPainter for ruled lines + strokes
├── screens/
│   ├── draw_screen.dart          # Main drawing screen
│   └── notes_screen.dart         # Notes list screen
├── utils/
│   ├── stroke_utils.dart         # Stroke → Path conversion
│   └── pdf_utils.dart            # PDF creation/export
├── theme/
│   └── app_theme.dart            # Light/dark theme data
└── constants/
    └── drawing_constants.dart    # Constants (page gap, line spacing, etc.)
```

---

## 4. Data Types & Models

### Source File: `types/drawing.ts`

#### `Point`

```
Interface Point {
  x: number        // X coordinate in page-local space (not screen space)
  y: number        // Y coordinate in page-local space (not screen space)
  pressure: number  // 0.0 to 1.0; from stylus or simulated
}
```

**Flutter equivalent:**

```dart
class Point {
  final double x;
  final double y;
  final double pressure;
  const Point({required this.x, required this.y, required this.pressure});
}
```

#### `ToolType`

A union type with exactly 4 values:

- `'pen'` — Standard ink pen
- `'eraser-blend'` — Eraser that uses `blendMode: clear` (truly removes pixels from the layer)
- `'eraser-color'` — Eraser that paints white (`#FFFFFF`) over strokes
- `'eraser-smart'` — Eraser that removes entire strokes whose points fall within a tolerance radius

**Flutter equivalent:**

```dart
enum ToolType { pen, eraserBlend, eraserColor, eraserSmart }
```

#### `Stroke`

```
Interface Stroke {
  id: string              // Unique ID, currently `Date.now().toString()`
  pathData: string         // SVG path string (from perfect-freehand + getSvgPathFromStroke)
  color: string            // Hex color, e.g. '#000000'
  strokeWidth: number      // Pen size or eraser size used
  points: Point[]          // Raw input points (kept for smart eraser hit-testing & PDF re-rendering)
  isEraser: boolean        // true for eraser-blend and eraser-color
  eraserType?: 'blend' | 'color'  // Only set when isEraser is true
  pageIndex: number        // 0-based index of the page this stroke belongs to
}
```

**Critical note for Flutter**: In Flutter, you won't need `pathData` as an SVG string. Instead, store the result of `perfect_freehand`'s `getStroke()` as a `Path` object, or store the raw points and regenerate the path on demand. The raw `points` array MUST be preserved because:

1. The smart eraser does hit-testing against raw points
2. PDF export re-generates strokes from raw points at different scales

**Flutter equivalent:**

```dart
class Stroke {
  final String id;
  final Path path;              // dart:ui Path, replaces pathData SVG string
  final String pathData;        // Keep SVG string only if needed for serialization
  final Color color;
  final double strokeWidth;
  final List<Point> points;
  final bool isEraser;
  final EraserType? eraserType; // enum { blend, color }
  final int pageIndex;
}
```

#### `DrawingOptions`

```
Interface DrawingOptions {
  size: number              // Pen stroke size in px (default: 8)
  thinning: number          // perfect-freehand thinning (default: 0.5, range ~0-1)
  smoothing: number         // perfect-freehand smoothing (default: 0.5)
  streamline: number        // perfect-freehand streamline (default: 0.5)
  simulatePressure: boolean // Whether to simulate pressure for non-stylus (default: false)
  color: string             // Hex color (default: '#000000')
}
```

**Default values:**

```
DEFAULT_DRAWING_OPTIONS = {
  size: 8,
  thinning: 0.5,
  smoothing: 0.5,
  streamline: 0.5,
  simulatePressure: false,
  color: '#000000',
}
```

**Default eraser size:** `20`

**Note:** The Draw Screen overrides some defaults:

```
size: 10
thinning: 0.6
color: '#000000'
```

---

## 5. Drawing History State Management

### Source File: `hooks/useDrawingHistory.ts`

This is a simple undo/redo stack implemented as a React hook. In Flutter, implement as a `ChangeNotifier` or Riverpod `StateNotifier`.

#### State

- `strokes: Stroke[]` — The current list of committed strokes (all pages combined)
- `undoneStrokes: Stroke[]` — The redo stack (strokes that were undone)

#### Methods

##### `addStroke(stroke: Stroke): void`

- Appends `stroke` to the end of `strokes`
- **Clears the entire `undoneStrokes` array** (adding a new stroke invalidates the redo history)

##### `undo(): void`

- If `strokes` is empty, does nothing
- Removes the last stroke from `strokes`
- Pushes that removed stroke onto the end of `undoneStrokes`

##### `redo(): void`

- If `undoneStrokes` is empty, does nothing
- Removes the last stroke from `undoneStrokes`
- Pushes that stroke back onto the end of `strokes`

##### `clear(): void`

- Sets `strokes` to empty array
- Sets `undoneStrokes` to empty array

##### `setStrokes(updater): void`

- Direct setter for strokes array (used by the smart eraser to bulk-remove strokes)
- Accepts a function `(prev: Stroke[]) => Stroke[]` for atomic updates

#### Computed Properties

- `canUndo: boolean` → `strokes.length > 0`
- `canRedo: boolean` → `undoneStrokes.length > 0`

#### Return Value

Returns an object with: `{ strokes, setStrokes, addStroke, undo, redo, clear, canUndo, canRedo }`

This object is passed to `DrawingCanvas` as the `history` prop.

---

## 6. Stroke Utilities

### Source File: `utils/strokeUtils.ts`

#### `getSvgPathFromStroke(points: number[][], closed = true): string`

Converts the output of `perfect-freehand`'s `getStroke()` into an SVG path data string. In the current app, this SVG string is stored in `Stroke.pathData` and then parsed by Skia's `Skia.Path.MakeFromSVGString()`.

**Algorithm:**

1. Input: `points` — array of `[x, y]` pairs (outline points from `getStroke()`)
2. If fewer than 4 points, returns empty string `''`
3. Starts with `M` (moveTo) to the first point
4. Draws a `Q` (quadratic bezier) from second point, with control point at second point and end at midpoint of second and third points
5. Then uses `T` (smooth quadratic shorthand) for all subsequent points, each target being the midpoint of consecutive outline points
6. If `closed` is true (default), appends `Z` to close the path
7. All coordinates are rounded to 2 decimal places via `.toFixed(2)`

**Flutter equivalent**: This function is **NOT NEEDED** in Flutter. Instead:

1. Call `getStroke()` from the `perfect_freehand` Dart package
2. Convert the returned outline points directly into a `dart:ui Path` object:
   ```dart
   Path pathFromStrokePoints(List<Offset> points) {
     final path = Path();
     if (points.length < 4) return path;
     path.moveTo(points[0].dx, points[0].dy);
     path.quadraticBezierTo(
       points[1].dx, points[1].dy,
       (points[1].dx + points[2].dx) / 2,
       (points[1].dy + points[2].dy) / 2,
     );
     for (int i = 2; i < points.length - 1; i++) {
       final mid = Offset(
         (points[i].dx + points[i + 1].dx) / 2,
         (points[i].dy + points[i + 1].dy) / 2,
       );
       path.quadraticBezierTo(points[i].dx, points[i].dy, mid.dx, mid.dy);
     }
     path.close();
     return path;
   }
   ```

---

## 7. PDF Utilities

### Source File: `utils/pdfUtils.ts`

This module handles all PDF operations. Uses `pdf-lib` (pure JavaScript) for PDF manipulation and `expo-file-system` for file I/O.

#### Constants

```
PDF_WIDTH = 595.28   // A4 width in PDF points (72 DPI)
PDF_HEIGHT = 841.89  // A4 height in PDF points
```

#### Helper: `hexToRgb(hex: string) → { r, g, b }`

- Parses a hex color string (e.g., `'#FF0000'`) into normalized RGB values (0.0–1.0)
- Regex: `/^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i`
- Each channel is `parseInt(hex, 16) / 255`
- Returns `{ r: 0, g: 0, b: 0 }` if parse fails

#### Helper: `writePdfFile(bytes: Uint8Array, name: string) → string`

- Writes bytes to `Paths.document/<name>` (app's documents directory)
- Deletes existing file if present
- Creates the file, writes bytes
- Returns the file URI

#### Helper: `readFileBytes(uri: string) → Promise<Uint8Array>`

- Reads raw bytes from any `file://` URI
- Returns `Uint8Array`

#### `generateScaledStrokeSvg(stroke, scaleX, scaleY, pageHeight) → string`

**Purpose**: Re-generates a stroke's perfect-freehand outline at a new scale, with Y-axis flipped for PDF coordinate system (PDF has origin at bottom-left, canvas has origin at top-left).

**Algorithm:**

1. For each point in `stroke.points`:
   - `x' = p.x * scaleX`
   - `y' = pageHeight - (p.y * scaleY)` ← **Y-flip for PDF**
   - Preserves original `p.pressure`
2. Calculates `uniformScale = Math.min(scaleX, scaleY)`
3. Calls `getStroke()` with:
   - `size: stroke.strokeWidth * uniformScale`
   - `thinning: stroke.isEraser ? 0.1 : 0.5`
   - `smoothing: 0.5`
   - `streamline: 0.5`
   - `simulatePressure: false`
   - `last: true`
4. Converts to SVG path via `getSvgPathFromStroke(outlinePoints)`

#### `drawStrokeOnPage(page, stroke, scaleX, scaleY, pageHeight)`

- Generates scaled SVG via `generateScaledStrokeSvg`
- If stroke is eraser → forces white fill `{ r: 1, g: 1, b: 1 }`
- Otherwise uses `hexToRgb(stroke.color)`
- Calls `page.drawSvgPath(svgPath, { color: rgb(...), borderWidth: 0 })`
- On failure (complex paths), falls back to `drawStrokeAsLines()`

#### `drawStrokeAsLines(page, stroke, scaleX, scaleY, pageHeight)`

**Fallback renderer** — draws stroke as a sequence of straight line segments.

- Uses `page.drawLine()` for each consecutive pair of points
- Line thickness: `max(1, (stroke.strokeWidth * uniformScale) / 4)`
- Same color logic as `drawStrokeOnPage`

#### `exportStrokesToPdf(strokes, canvasWidth, canvasHeight) → Promise<string>`

**Creates a new single-page A4 PDF from strokes.**

1. Creates blank `PDFDocument`
2. Adds one page at `[PDF_WIDTH, PDF_HEIGHT]`
3. Computes `scaleX = PDF_WIDTH / canvasWidth`, `scaleY = PDF_HEIGHT / canvasHeight`
4. Iterates all strokes, calls `drawStrokeOnPage()` for each
5. Saves PDF, writes to file as `export_<timestamp>.pdf`
6. Returns file URI

**Note:** Currently does NOT handle multi-page — all strokes go on page 0. This should be enhanced in Flutter to create one PDF page per canvas page.

#### `annotateExistingPdf(pdfUri, strokes, canvasWidth, canvasHeight, pageIndex = 0) → Promise<string>`

1. Reads existing PDF bytes from `pdfUri`
2. Loads into `PDFDocument`
3. Gets the target page by `pageIndex`
4. Reads page dimensions (`width`, `height`)
5. Computes scale factors relative to canvas dimensions
6. Draws all strokes onto that page
7. Saves as `annotated_<timestamp>.pdf`
8. Returns file URI

#### `insertImageIntoPdf(pdfUri, imageUri, pageIndex = 0) → Promise<string>`

1. Reads PDF and image bytes
2. Embeds image (JPEG or PNG based on file extension regex `/\.jpe?g$/i`)
3. Scales image to fit within 80% of page dimensions, preserving aspect ratio:
   - `maxWidth = pageWidth * 0.8`
   - `maxHeight = pageHeight * 0.8`
   - `scale = min(maxWidth / imgWidth, maxHeight / imgHeight, 1)` (never upscale)
4. Centers image on page
5. Saves as `image_pdf_<timestamp>.pdf`

#### `createBlankPdf() → Promise<string>`

- Creates a blank A4 PDF (one page, no content)
- Saves as `blank_<timestamp>.pdf`

#### `sharePdf(filePath: string) → Promise<void>`

- Checks if sharing is available via `Sharing.isAvailableAsync()`
- Opens system share sheet with `mimeType: 'application/pdf'`, `UTI: 'com.adobe.pdf'`
- Throws if sharing not available

**Flutter equivalent**: Use the `pdf` package for PDF generation, `path_provider` for file paths, and `share_plus` for sharing. The `printing` package is also a good option for direct print/share.

---

## 8. Drawing Canvas — Full Specification

### Source File: `components/DrawingCanvas.tsx` (581 lines)

This is the most complex component. It handles all drawing, gesture recognition, zoom/pan, multi-page rendering, and eraser logic.

### 8.1 Props Interface

```typescript
interface DrawingCanvasProps {
  width: number; // Viewport width (full screen width)
  height: number; // Viewport height (screen height minus toolbar)
  pageWidth: number; // Width of a single notebook page in canvas units
  pageHeight: number; // Height of a single notebook page in canvas units
  pageCount?: number; // Number of pages (default: 1)
  options?: Partial<DrawingOptions>; // pen size, color, thinning, etc.
  history: ReturnType<typeof useDrawingHistory>; // the undo/redo state object
  inputMode?: InputMode; // 'hybrid' | 'stylus' (default: 'hybrid')
  toolType?: ToolType; // Current tool (default: 'pen')
  eraserSize?: number; // Eraser radius (default: 20)
  canvasRef?: RefObject<CanvasRef | null>; // For external snapshot capture
}
```

### 8.2 Performance Constants

```
MIN_DIST_SQ = 6.25         // (2.5²) Minimum squared distance between sampled points (px²)
                            // Points closer than 2.5px are skipped to reduce noise
SIMPLIFY_THRESHOLD = 200   // After this many points, start decimating older points mid-stroke
SIMPLIFY_TAIL = 60         // Keep this many recent points at full resolution during decimation
THROTTLE_MS = 16            // Throttle interval for path generation (~60 fps)
PAGE_GAP = 40               // Pixels between pages in multi-page mode
```

### 8.3 Helper: `decimatePoints(points: Point[], keepEvery: number) → Point[]`

**Purpose:** Reduces point density in long strokes to prevent performance degradation.

- If `points.length <= keepEvery`, returns unchanged
- Otherwise, keeps every Nth point AND always keeps the last point
- Used mid-stroke when point count exceeds `SIMPLIFY_THRESHOLD`

### 8.4 State & Refs

The component uses refs extensively to avoid re-renders during gesture callbacks:

| Ref                     | Type              | Purpose                                                              |
| ----------------------- | ----------------- | -------------------------------------------------------------------- |
| `pointsRef`             | `Point[]`         | Accumulates points during active stroke (mutated in-place)           |
| `isStylusRef`           | `boolean`         | Whether current gesture is from stylus                               |
| `ignoreGestureRef`      | `boolean`         | Flag to suppress gesture processing                                  |
| `activeToolRef`         | `ToolType`        | Snapshot of tool at stroke start                                     |
| `currentPageRef`        | `number`          | Which page the current stroke is being drawn on                      |
| `inputModeRef`          | `InputMode`       | Current input mode                                                   |
| `toolTypeRef`           | `ToolType`        | Current tool type                                                    |
| `eraserSizeRef`         | `number`          | Current eraser size                                                  |
| `pageCountRef`          | `number`          | Current page count                                                   |
| `pageHeightRef`         | `number`          | Current page height                                                  |
| `viewScaleRef`          | `number`          | Current zoom scale (initialized to 1)                                |
| `viewTxRef`             | `number`          | Current translate-X (initialized to center page)                     |
| `viewTyRef`             | `number`          | Current translate-Y (initialized to center page)                     |
| `isNavigatingRef`       | `boolean`         | Whether finger is panning (stylus mode)                              |
| `multiTouchRef`         | `boolean`         | Whether multi-touch is active (suppresses drawing)                   |
| `isPinchActiveRef`      | `boolean`         | Whether pinch gesture is active                                      |
| `pinchCooldownUntilRef` | `number`          | Timestamp — ignore gestures until this time (250ms after pinch ends) |
| `savedTransformRef`     | `{scale, tx, ty}` | Transform state at pinch start                                       |
| `pinchFocalRef`         | `{x, y}`          | Focal point at pinch start                                           |
| `lastFocalRef`          | `{x, y}`          | Previous frame's focal point (for jump detection)                    |
| `lastPathTimeRef`       | `number`          | Timestamp of last path generation (for throttling)                   |
| `pendingTimerRef`       | `setTimeout ID`   | Pending throttled path update timer                                  |
| `drawingOptionsRef`     | `DrawingOptions`  | Current drawing options                                              |

**React state** (causes re-renders):

- `currentPathData: string` — SVG path for the in-progress stroke (live preview)
- `viewTransform: { scale, tx, ty }` — Current canvas transform for rendering

### 8.5 Initial Transform Calculation

The page is centered in the viewport on mount:

```
initialTx = (viewport.width - pageWidth) / 2
initialTy = (viewport.height - pageHeight) / 2
```

### 8.6 `clampTransform(scale, tx, ty) → { tx, ty }`

**Purpose:** Prevents the user from panning the canvas out of view. Ensures at least half the viewport overlaps with the content.

**Algorithm:**

1. Compute `scaledPageW = pageWidth * scale`
2. Compute `scaledContentH = totalContentHeight * scale`
   - `totalContentHeight = pageCount * pageHeight + max(0, pageCount - 1) * PAGE_GAP`
3. Define margins: `marginX = width / 2`, `marginY = height / 2`
4. Horizontal bounds:
   - `minTx = -(scaledPageW - marginX)`
   - `maxTx = width - marginX`
   - If `minTx < maxTx`: clamp tx to `[minTx, maxTx]`
   - Else: center at `(width - scaledPageW) / 2`
5. Vertical bounds (same logic with scaledContentH)
6. Returns clamped `{ tx, ty }`

### 8.7 Auto-Scroll on Page Add

When `pageCount` increases:

1. Calculate new page's top Y: `newPageTopY = (pageCount - 1) * (pageHeight + PAGE_GAP)`
2. Target ty: `-(newPageTopY * scale) + 20` (20px offset from viewport top)
3. Clamp and apply transform
4. This scrolls the viewport down to show the newly added page

### 8.8 `generatePathFromPoints(pts, last) → string`

**Purpose:** Converts raw input points to an SVG path string using `perfect-freehand`.

**Algorithm:**

1. If fewer than 2 points, returns `''`
2. **Mid-stroke decimation** (only when `last === false` and `points.length > 200`):
   - Split into head (all but last 60) and tail (last 60)
   - Decimate head by keeping every 3rd point
   - Concatenate decimated head + full tail
3. Convert points to `[x, y, pressure]` format for `getStroke()`
4. Determine `perfect-freehand` options:
   - **Size**: If pen → `opts.size`; if eraser → `eraserSize`
   - **Thinning**: If eraser → `0.1`; if stylus → `0.7`; else → `opts.thinning`
   - **Smoothing**: `opts.smoothing`
   - **Streamline**: `opts.streamline`
   - **simulatePressure**: `false` if eraser; `!isStylusRef.current` otherwise (simulate pressure for finger, not for stylus)
   - **last**: Whether this is the final point (caps the stroke)
5. Call `getStroke(inputPoints, options)` → outline points
6. Call `getSvgPathFromStroke(outlinePoints)` → SVG path string
7. Return the SVG path string

**Flutter note:** Replace steps 5-6 with direct `Path` construction from `getStroke()` output.

### 8.9 `flushPath(isFinal: boolean)`

- Calls `generatePathFromPoints(pointsRef.current, isFinal)`
- Sets `currentPathData` state to the result (triggers re-render for live preview)

### 8.10 `schedulePathUpdate()`

**Throttled path update** — limits path regeneration to ~60fps.

**Algorithm:**

1. Check elapsed time since `lastPathTimeRef`
2. If `>= THROTTLE_MS` (16ms): immediately call `flushPath(false)`, update timestamp
3. If `< THROTTLE_MS` and no pending timer: schedule `flushPath(false)` after remaining time
4. If timer already pending: do nothing (it will fire soon)

### 8.11 Gesture: `handleBegin(x, y, pressure, hasStylus)`

Called when a touch/stylus begins. `x`, `y` are in **screen coordinates**.

**Flow:**

1. Reset `multiTouchRef` to false
2. **Pinch cooldown check**: If `Date.now() < pinchCooldownUntilRef`, set `ignoreGestureRef = true` and return. This prevents accidental strokes for 250ms after a pinch ends.
3. **Stylus-only mode check**: If `inputMode === 'stylus'` AND the touch is NOT from a stylus (`!hasStylus`):
   - Set `ignoreGestureRef = true`
   - Set `isNavigatingRef = true` (finger becomes pan gesture)
   - Return
4. Set `ignoreGestureRef = false`, `isNavigatingRef = false`
5. Record `isStylusRef = hasStylus`
6. Snapshot the current tool: `activeToolRef = toolType`
7. **Screen-to-world coordinate conversion:**
   - `wx = (x - viewTx) / viewScale`
   - `wy = (y - viewTy) / viewScale`
8. **Page detection:**
   - `pageStep = pageHeight + PAGE_GAP`
   - `rawPage = floor(wy / pageStep)`
   - `pageIdx = clamp(rawPage, 0, pageCount - 1)`
   - `pageTopY = pageIdx * pageStep`
   - `localY = wy - pageTopY`
9. **Gap detection:** If `localY > pageHeight` or `localY < 0` → touch is in the gap between pages → ignore
10. Record `currentPageRef = pageIdx`
11. Initialize `pointsRef = [{ x: wx, y: localY, pressure }]`
12. Reset throttle state
13. Clear `currentPathData`

### 8.12 Gesture: `handleChange(x, y, pressure, changeX, changeY, numPointers)`

Called on every touch move.

**Flow:**

1. **Multi-touch detection**: If `numPointers > 1` OR `isPinchActiveRef`:
   - Set `multiTouchRef = true`
   - Return (let pinch handler take over)
2. If `multiTouchRef` is already true: return (don't resume drawing after multi-touch)
3. **Pinch cooldown**: If within cooldown period, return
4. **One-finger navigation** (stylus mode):
   - If `isNavigatingRef`:
     - `rawTx = viewTx + changeX`
     - `rawTy = viewTy + changeY`
     - Clamp and apply transform
     - Return
5. If `ignoreGestureRef`: return
6. **Screen-to-world + page-local conversion:**
   - `wx = (x - viewTx) / viewScale`
   - `wy = (y - viewTy) / viewScale`
   - `pageTopY = currentPage * (pageHeight + PAGE_GAP)`
   - `localY = wy - pageTopY`
7. **Distance filtering (deduplication):**
   - `scaledMinDistSq = MIN_DIST_SQ / (viewScale²)`
   - Compare squared distance from last point to `(wx, localY)`
   - If below threshold: return (skip sub-pixel moves)
8. Push `{ x: wx, y: localY, pressure }` to `pointsRef` (in-place mutation, no array copy)
9. Call `schedulePathUpdate()` to trigger throttled rendering

### 8.13 Gesture: `handleEnd()`

Called when the touch/stylus lifts.

**Flow:**

1. If `isNavigatingRef`: reset flags, return
2. If `multiTouchRef`: reset flags, clear points, clear `currentPathData`, return
3. If `ignoreGestureRef`: reset, return
4. Cancel any pending throttled timer
5. Capture `currentPoints` and `tool` from refs, then clear `pointsRef`
6. If fewer than 2 points: clear `currentPathData`, return

7. **Smart Eraser** (`tool === 'eraser-smart'`):
   - Clear `currentPathData`
   - `toleranceSq = (eraserSize / 2)²`
   - Filter strokes: remove any stroke where:
     - `stroke.pageIndex` matches current page AND
     - ANY eraser point is within `toleranceSq` distance of ANY stroke point
   - This uses squared Euclidean distance: `dx² + dy² <= toleranceSq`
   - Updates strokes via `setStrokes()` (direct state mutation)
   - Return

8. **Normal stroke finalization** (pen, blend eraser, color eraser):
   - Generate final path: `generatePathFromPoints(currentPoints, true)` (with `last: true` for end cap)
   - Clear `currentPathData`
   - If path is non-empty, call `addStroke()` with:
     ```
     id: Date.now().toString()
     pathData: <generated SVG path>
     color: eraser-color → '#FFFFFF'
            eraser-blend → opts.color (actual drawing color, but rendered with clear blend mode)
            pen → opts.color
     strokeWidth: isEraser ? eraserSize : opts.size
     points: currentPoints
     isEraser: true for blend/color erasers
     eraserType: 'blend' | 'color' | undefined
     pageIndex: currentPageRef.current
     ```

### 8.14 Gesture: `handleFinalize()`

Called when gesture system fully finalizes (may fire after `onEnd`).

- Cancels pending timers
- Resets all gesture flags
- Clears `pointsRef` and `currentPathData`

### 8.15 Pinch Gesture: `handlePinchStart(focalX, focalY)`

**Flow:**

1. Set `isPinchActiveRef = true`, `multiTouchRef = true`
2. Cancel any ongoing pan navigation: `isNavigatingRef = false`
3. Save current transform to `savedTransformRef`
4. Save initial focal point to `pinchFocalRef` and `lastFocalRef`

### 8.16 Pinch Gesture: `handlePinchChange(eScale, eFocalX, eFocalY)`

**Flow:**

1. **Focal jump detection**: Calculate distance from `lastFocalRef` to current focal point
   - If > 50px: reject the frame (finger lifted mid-pinch, causes erratic jumps)
2. Update `lastFocalRef`
3. Compute new scale: `newScale = clamp(savedScale * eScale, 0.25, 5)`
4. Compute ratio: `ratio = newScale / savedScale`
5. Compute new translate (zoom centered on initial focal point):
   - `newTx = eFocalX - (fx0 - tx0) * ratio`
   - `newTy = eFocalY - (fy0 - ty0) * ratio`
     where `(fx0, fy0)` is the saved focal and `(tx0, ty0)` is the saved translate
6. **No clamping during pinch** (to keep focal tracking exact)
7. Update refs and state

### 8.17 Pinch Gesture: `handlePinchEnd()`

1. Start 250ms cooldown: `pinchCooldownUntilRef = Date.now() + 250`
2. Clamp the transform to valid bounds
3. Update refs and state

### 8.18 Gesture Composition

The gestures are composed as **simultaneous** Pan + Pinch:

```
Gesture.Simultaneous(pan, pinch)
```

This allows pinch-to-zoom to work alongside pan gestures. The pan gesture has `minDistance: 0` to start immediately.

**Flutter equivalent:**
Use a `GestureDetector` with both `onScaleStart`, `onScaleUpdate`, `onScaleEnd` which handles both pan and pinch in a unified API. Flutter's `Scale` gesture inherently supports both single-finger pan and two-finger pinch-zoom.

### 8.19 Notebook Ruled Lines

Constants:

```
LINE_SPACING = 32     // Pixels between horizontal ruled lines
LINE_COLOR = '#BDD7EE'  // Light blue
MARGIN_COLOR = '#E88B8B' // Red/pink
MARGIN_X = 60            // Pixels from left edge for margin line
```

#### `renderNotebookLines(pageIdx: number) → React.Element[]`

- Calculates line count: `floor(pageHeight / LINE_SPACING)`
- For lines 1 through count: draws horizontal line at `y = i * LINE_SPACING`
  - Color: `#BDD7EE` (light blue)
  - StrokeWidth: `0.5`
  - Full width of page
- Draws one vertical margin line at `x = 60`
  - Color: `#E88B8B` (red/pink)
  - StrokeWidth: `1`
  - Full height of page

### 8.20 Rendering Pipeline

#### Stroke Grouping

Strokes are grouped by `pageIndex` into a `Map<number, Stroke[]>` (`strokesByPage`). This is memoized and recomputed only when strokes change. Strokes with empty `pathData` are skipped.

#### Current Path (Live Preview)

`currentSkiaPath` is a memoized Skia `Path` parsed from the `currentPathData` SVG string. Returns `null` if no active stroke.

#### Live Preview Styling

Based on `toolType`:

- **Pen**: color from `drawingOptions.color`, blend mode `srcOver`
- **Blend Eraser**: color `'white'`, blend mode `'clear'` (removes pixels from layer)
- **Color Eraser**: color `'#FFFFFF'`, blend mode `'srcOver'` (paints white)
- **Smart Eraser**: color `'rgba(255,0,0,0.25)'`, blend mode `'srcOver'` (semi-transparent red preview)

#### Render Tree (JSX → Flutter Widget Tree)

```
View (container, gray background #e8e8e8)
└── GestureDetector (simultaneous pan + pinch)
    └── View (gestureArea, flex: 1)
        └── Canvas (Skia canvas, pointerEvents: none)
            └── Group (transform: [translateX(tx), translateY(ty), scale(s)])
                └── for each page (0 to pageCount-1):
                    └── Group (translateY: pageIdx * (pageHeight + PAGE_GAP))
                        ├── Rect (white page background with shadow)
                        │    └── Shadow (dx:2, dy:3, blur:8, rgba(0,0,0,0.3))
                        ├── renderNotebookLines(pageIdx)  // ruled lines + margin
                        └── Group (clip: XYWHRect(0, 0, pageWidth, pageHeight), layer: true)
                            ├── for each stroke on this page:
                            │    └── Path (fill, color, blendMode)
                            └── if currentPage && currentSkiaPath:
                                 └── Path (live preview, fill, liveColor, liveBlendMode)
```

**Critical rendering details:**

- The `layer` property on the stroke group creates an **offscreen compositing layer**. This is essential for blend eraser (`blendMode: clear`) to work correctly — it clears from the composited layer rather than from the background.
- Each page has a `clip` rect that prevents strokes from bleeding outside the page boundaries.
- The shadow on the page background creates the paper-on-desk visual effect.
- Transform order matters: `translateX → translateY → scale`

**Flutter equivalent:**

```dart
CustomPaint(
  painter: NotebookPainter(
    strokes: strokes,
    currentStroke: currentStroke,
    transform: matrix,
    pageCount: pageCount,
    pageWidth: pageWidth,
    pageHeight: pageHeight,
  ),
)
```

Use `Canvas.saveLayer()` and `Canvas.restore()` for the compositing layer needed by blend eraser. Use `Canvas.clipRect()` for page clipping.

### 8.21 Styles

```css
container: { backgroundColor: '#e8e8e8', overflow: 'hidden' }
gestureArea: { flex: 1 }
canvas: { flex: 1 }
```

The container background color (`#e8e8e8`) is the visible "desk" around the notebook pages.

---

## 9. Drawing Toolbar

### Source File: `components/DrawingToolbar.tsx` (275 lines)

A horizontal toolbar displayed above the canvas with controls for all drawing settings.

### 9.1 Props

```typescript
interface DrawingToolbarProps {
  onUndo: () => void;
  onRedo: () => void;
  onClear: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onColorChange: (color: string) => void;
  onSizeChange: (size: number) => void;
  currentColor: string;
  currentSize: number;
  inputMode: InputMode; // 'hybrid' | 'stylus'
  onInputModeToggle: () => void;
  toolType: ToolType;
  onToolChange: (tool: ToolType) => void;
  eraserSize: number;
  onEraserSizeChange: (size: number) => void;
  onExport: () => void;
}
```

### 9.2 Constants

```typescript
COLORS = ["#000000", "#FF0000", "#00AA00", "#0000FF", "#FF8800", "#8800FF"];
SIZES = [4, 8, 16, 24, 32]; // Pen sizes
ERASER_SIZES = [10, 20, 30, 40, 50]; // Eraser sizes

TOOLS = [
  { type: "pen", label: "Pen", icon: "✏️" },
  { type: "eraser-blend", label: "Blend", icon: "🧹" },
  { type: "eraser-color", label: "Color", icon: "🖌️" },
  { type: "eraser-smart", label: "Smart", icon: "✂️" },
];
```

### 9.3 Layout Structure

The toolbar consists of 4 horizontal rows (sections), stacked vertically:

#### Row 1: Action Buttons

| Button              | Color                                   | Condition      | Action                |
| ------------------- | --------------------------------------- | -------------- | --------------------- |
| ↩ Undo              | `#007AFF` / `#bbb` (disabled)           | `canUndo`      | `onUndo()`            |
| ↪ Redo              | `#007AFF` / `#bbb` (disabled)           | `canRedo`      | `onRedo()`            |
| ✕ Clear             | `#FF3B30` (red)                         | Always enabled | `onClear()`           |
| ✏️/👆 Stylus/Hybrid | `#5856D6` (stylus) / `#34C759` (hybrid) | Toggle         | `onInputModeToggle()` |
| 📤 Export           | `#FF9500` (orange)                      | Always enabled | `onExport()`          |

#### Row 2: Tool Picker

- 4 tool buttons, each showing icon + label
- Active tool has blue border (`#007AFF`) and light blue background (`#E3F2FD`)
- Inactive: gray background (`#e0e0e0`)

#### Row 3: Color Picker (pen only)

- 6 colored circles (30×30px, round)
- Selected color has a 3px blue border (`#007AFF`)
- **Hidden when any eraser tool is active**

#### Row 4: Size Picker

- Shows pen sizes or eraser sizes based on active tool
- Label changes: "Size:" (pen) or "Eraser:" (eraser)
- 5 size buttons, each showing a proportional dot
- Active size has blue background, white dot
- Inactive: gray background, dark dot

### 9.4 Styles Summary

```
container: paddingH 16, paddingV 10, bg #f5f5f5, bottom border #ddd
button: paddingH 14, paddingV 8, bg #007AFF, borderRadius 8, marginRight 8
toolButton: 56px min width, borderRadius 8, 2px transparent border
toolButtonActive: blue border + light blue bg
colorButton: 30×30, circular
sizeButton: 36×36, circular, contains proportional dot
```

---

## 10. Screen: Draw (index.tsx)

### Source File: `app/(tabs)/index.tsx` (182 lines)

The main drawing screen that composes `DrawingToolbar` and `DrawingCanvas`.

### 10.1 Page Dimension Calculation

Uses A4 aspect ratio for notebook pages:

```
A4_RATIO = 595.28 / 841.89 ≈ 0.707
PAGE_MARGIN = 16
toolbarHeight = 250  (estimated toolbar height)
```

**Page sizing algorithm (runs once on mount, locked to initial portrait dimensions):**

1. Get `portraitW = min(screenWidth, screenHeight)`
2. Get `portraitH = max(screenWidth, screenHeight)`
3. `availW = portraitW - PAGE_MARGIN * 2`
4. `availH = portraitH - toolbarHeight - PAGE_MARGIN * 2`
5. If `availW / availH < A4_RATIO`:
   - `pw = availW`, `ph = availW / A4_RATIO`
6. Else:
   - `ph = availH`, `pw = availH * A4_RATIO`
7. Round both to integers

The dimensions are stored in a ref to prevent recalculation on orientation changes.

### 10.2 State

```
inputMode: 'hybrid' | 'stylus'  (default: 'hybrid')
toolType: ToolType               (default: 'pen')
eraserSize: number               (default: DEFAULT_ERASER_SIZE = 20)
pageCount: number                (default: 1)
options: Partial<DrawingOptions>  (default: { size: 10, color: '#000000', thinning: 0.6, ... })
```

### 10.3 Export Handler

`handleExport()`:

1. Capture canvas snapshot via `canvasRef.current.makeImageSnapshot()`
2. Encode to base64 PNG via `image.encodeToBase64(ImageFormat.PNG)`
3. Write to `Paths.document/<filename>.png` (base64 encoding)
4. Open system share sheet via `Sharing.shareAsync(file.uri, { mimeType: 'image/png' })`
5. On error: show Alert dialog

**Flutter equivalent:** Use `RenderRepaintBoundary` to capture the canvas as an image, or use `Picture` recording if using `CustomPainter`.

### 10.4 Add Page Handler

`handleAddPage()`: Simply increments `pageCount` by 1. The `DrawingCanvas` component handles the scroll-to-new-page behavior.

### 10.5 Layout

```
SafeAreaView (flex: 1, bg #f5f5f5)
├── DrawingToolbar (all toolbar props wired)
└── View (canvasArea, flex: 1)
    ├── DrawingCanvas (full props)
    └── TouchableOpacity (FAB — floating action button)
        └── Text "+"
```

### 10.6 Floating Action Button (Add Page)

```
Position: absolute, bottom: 24, right: 24
Size: 56×56, circular
Background: #4A90D9
Shadow: offset(0, 3), opacity 0.3, radius 4, elevation 6
Text: "+", white, fontSize 28, fontWeight 300
```

---

## 11. Screen: Notes (explore.tsx)

### Source File: `app/(tabs)/explore.tsx`

A **placeholder** screen with centered title "Notes" and subtitle "Your saved notes will appear here."

**Styling:**

- Full screen white background
- Centered content
- Title: 28px, bold, `#1a1a1a`
- Subtitle: 14px, `#888`

In Flutter, this should be implemented as a placeholder `Scaffold` with centered `Column`.

---

## 12. Navigation & Layout

### Root Layout: `app/_layout.tsx`

```
GestureHandlerRootView (flex: 1)     ← Required for react-native-gesture-handler
└── ThemeProvider (dark/light based on system)
    └── Stack Navigator
        ├── Screen: "(tabs)" (headerShown: false)
        └── Screen: "modal" (presentation: 'modal', title: 'Modal')
    └── StatusBar (style: 'auto')
```

**Flutter equivalent:**

```dart
MaterialApp(
  theme: lightTheme,
  darkTheme: darkTheme,
  themeMode: ThemeMode.system,
  home: TabScaffold(),
)
```

### Tab Layout: `app/(tabs)/_layout.tsx`

```
Tabs (bottom tab bar)
├── Tab: "index" → title: "Draw", icon: SF Symbol "pencil.tip"
└── Tab: "explore" → title: "Notes", icon: SF Symbol "doc.text"
```

**Tab bar configuration:**

- Active tint color from theme (`Colors[scheme].tint`)
- Header hidden
- Tab buttons use `HapticTab` (haptic feedback on iOS)

**Flutter equivalent:**

```dart
BottomNavigationBar(
  items: [
    BottomNavigationBarItem(icon: Icon(Icons.edit), label: 'Draw'),
    BottomNavigationBarItem(icon: Icon(Icons.description), label: 'Notes'),
  ],
)
```

### Modal Screen: `app/modal.tsx`

Simple modal with title "This is a modal" and a "Go to home screen" link that dismisses to root. Uses `ThemedView` and `ThemedText`.

---

## 13. Theming & Styling

### Source File: `constants/theme.ts`

#### Color Palette

| Property          | Light     | Dark      |
| ----------------- | --------- | --------- |
| `text`            | `#11181C` | `#ECEDEE` |
| `background`      | `#fff`    | `#151718` |
| `tint`            | `#0a7ea4` | `#fff`    |
| `icon`            | `#687076` | `#9BA1A6` |
| `tabIconDefault`  | `#687076` | `#9BA1A6` |
| `tabIconSelected` | `#0a7ea4` | `#fff`    |

#### Font Families

Platform-specific font stacks:

- **iOS**: system-ui, ui-serif, ui-rounded, ui-monospace
- **Android**: normal, serif, normal, monospace
- **Web**: system-ui stack, Georgia stack, SF Pro Rounded stack, SFMono-Regular stack

### Hooks

#### `use-color-scheme.ts`

Re-exports React Native's `useColorScheme()` → returns `'light' | 'dark' | null`

#### `use-theme-color.ts`

```typescript
useThemeColor(
  props: { light?: string; dark?: string },
  colorName: keyof Colors.light
) → string
```

Returns the theme-appropriate color. Priority: props override > theme default.

### Themed Components

#### `ThemedText`

- Props: `lightColor`, `darkColor`, `type` (default/title/defaultSemiBold/subtitle/link)
- Styles:
  - default: 16px, lineHeight 24
  - title: 32px, bold, lineHeight 32
  - defaultSemiBold: 16px, lineHeight 24, weight 600
  - subtitle: 20px, bold
  - link: 16px, lineHeight 30, color `#0a7ea4`

#### `ThemedView`

- Props: `lightColor`, `darkColor`
- Applies theme-aware background color

---

## 14. Utility Components

### `HapticTab` (`components/haptic-tab.tsx`)

Wraps `PlatformPressable` from React Navigation. On iOS, adds light haptic feedback (`ImpactFeedbackStyle.Light`) on press down.

**Flutter equivalent:** Use `InkWell` with `HapticFeedback.lightImpact()` in `onTap`.

### `IconSymbol` (`components/ui/icon-symbol.tsx` + `.ios.tsx`)

**Android/Web version:** Maps SF Symbol names to Material Icons names. Renders `MaterialIcons`.

Mapping:

```
'house.fill' → 'home'
'paperplane.fill' → 'send'
'chevron.left.forwardslash.chevron.right' → 'code'
'chevron.right' → 'chevron-right'
```

**iOS version:** Uses native `SymbolView` from `expo-symbols` to render SF Symbols directly.

**Flutter equivalent:** Use `Icon(Icons.xxx)` from Material Icons. On iOS, consider `CupertinoIcons` for platform-appropriate icons.

---

## 15. App Configuration

### `app.json`

```json
{
  "name": "CortteNotes",
  "slug": "CortteNotes",
  "version": "1.0.0",
  "orientation": "portrait",
  "scheme": "corttenotes",
  "userInterfaceStyle": "automatic",
  "newArchEnabled": true,
  "ios": { "supportsTablet": true },
  "android": {
    "edgeToEdgeEnabled": true,
    "predictiveBackGestureEnabled": false
  },
  "experiments": {
    "typedRoutes": true,
    "reactCompiler": true
  }
}
```

**Flutter `pubspec.yaml` equivalent notes:**

- Lock orientation to portrait via `SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp])`
- Edge-to-edge on Android: use `SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge)`
- Tablet support is automatic in Flutter

### `tsconfig.json`

- Path alias: `@/*` → `./*` (import shortcuts)
- Strict mode enabled

Not relevant for Flutter, but the `@/` imports translate to standard Dart package imports.

---

## 16. Flutter Package Recommendations

### Required Packages

| Package                          | Purpose                              | pub.dev                                           |
| -------------------------------- | ------------------------------------ | ------------------------------------------------- |
| `perfect_freehand`               | Pressure-sensitive stroke generation | [link](https://pub.dev/packages/perfect_freehand) |
| `pdf`                            | PDF document creation                | [link](https://pub.dev/packages/pdf)              |
| `printing`                       | PDF printing/sharing                 | [link](https://pub.dev/packages/printing)         |
| `path_provider`                  | File system paths                    | [link](https://pub.dev/packages/path_provider)    |
| `share_plus`                     | System share sheet                   | [link](https://pub.dev/packages/share_plus)       |
| `go_router`                      | Declarative routing                  | [link](https://pub.dev/packages/go_router)        |
| `image_picker`                   | Image selection                      | [link](https://pub.dev/packages/image_picker)     |
| `file_picker`                    | Document selection                   | [link](https://pub.dev/packages/file_picker)      |
| `flutter_riverpod` or `provider` | State management                     | —                                                 |

### Built-in Flutter APIs (No Package Needed)

| Feature           | Flutter API                              |
| ----------------- | ---------------------------------------- |
| Canvas rendering  | `CustomPaint` + `CustomPainter`          |
| Gesture detection | `GestureDetector` (scale for pan+pinch)  |
| Haptic feedback   | `HapticFeedback.lightImpact()`           |
| Safe area         | `SafeArea` widget                        |
| Theme             | `ThemeData`, `Theme.of(context)`         |
| Bottom tabs       | `BottomNavigationBar` or `NavigationBar` |
| Animations        | `AnimationController`, `Tween`           |
| Image capture     | `RenderRepaintBoundary.toImage()`        |

---

## 17. Migration Checklist

### Phase 1: Project Setup

- [ ] Create new Flutter project (`flutter create corte_notes`)
- [ ] Add all dependencies to `pubspec.yaml`
- [ ] Set up folder structure as described in Section 3
- [ ] Lock orientation to portrait in `main.dart`
- [ ] Set up light/dark theme in `MaterialApp`

### Phase 2: Data Models

- [ ] Create `Point` class with `x`, `y`, `pressure`
- [ ] Create `ToolType` enum
- [ ] Create `Stroke` class with all fields (including `Path` object)
- [ ] Create `DrawingOptions` class with defaults
- [ ] Define all constants (page gap, line spacing, etc.)

### Phase 3: State Management

- [ ] Implement `DrawingHistory` (ChangeNotifier or Riverpod)
- [ ] Implement `addStroke`, `undo`, `redo`, `clear`, `setStrokes`
- [ ] Implement `canUndo`, `canRedo` getters
- [ ] Wire up state to the widget tree

### Phase 4: Drawing Canvas

- [ ] Create `NotebookPainter` (CustomPainter) for:
  - [ ] Page backgrounds (white rectangles with shadow)
  - [ ] Ruled lines (horizontal + margin)
  - [ ] Committed strokes (per-page grouping)
  - [ ] Live preview stroke
  - [ ] Compositing layer for blend eraser
  - [ ] Page clipping
- [ ] Implement transform (scale + translate) via `Matrix4`
- [ ] Implement gesture handling:
  - [ ] Single-finger drawing (pen & erasers)
  - [ ] Single-finger pan (stylus mode)
  - [ ] Two-finger pinch-to-zoom
  - [ ] Gesture state machine (cooldowns, multi-touch detection)
- [ ] Implement coordinate conversion (screen → world → page-local)
- [ ] Implement distance filtering for point deduplication
- [ ] Implement mid-stroke decimation
- [ ] Implement throttled rendering (~60fps)
- [ ] Implement stroke finalization with perfect_freehand
- [ ] Implement smart eraser (hit-testing against stroke points)
- [ ] Implement blend eraser (Canvas.saveLayer + BlendMode.clear)
- [ ] Implement color eraser (white paint)
- [ ] Implement transform clamping
- [ ] Implement auto-scroll on page add

### Phase 5: Drawing Toolbar

- [ ] Create toolbar widget with all sections
- [ ] Action buttons (undo, redo, clear, mode toggle, export)
- [ ] Tool picker (4 tools with active state)
- [ ] Color picker (6 colors, hidden for erasers)
- [ ] Size picker (5 sizes, switches between pen/eraser sizes)

### Phase 6: Screens

- [ ] Implement Draw screen with toolbar + canvas + FAB
- [ ] Implement Notes screen (placeholder)
- [ ] Set up tab navigation
- [ ] Set up modal route

### Phase 7: Export & PDF

- [ ] Implement canvas-to-PNG export
- [ ] Implement share via system sheet
- [ ] Implement `exportStrokesToPdf` (multi-page aware)
- [ ] Implement `annotateExistingPdf`
- [ ] Implement `insertImageIntoPdf`
- [ ] Implement `createBlankPdf`
- [ ] Implement `sharePdf`

### Phase 8: Polish

- [ ] Test stylus pressure sensitivity
- [ ] Test pinch-to-zoom with drawing
- [ ] Test multi-page scrolling
- [ ] Test all eraser types
- [ ] Test undo/redo across pages
- [ ] Test export quality
- [ ] Add proper error handling
- [ ] Performance profiling (target 60fps drawing)

---

## 18. Critical Implementation Notes

### 18.1 Coordinate Systems

The app uses THREE coordinate systems. Getting these wrong will break everything:

1. **Screen coordinates** (`event.x`, `event.y`): Raw touch/pointer position on screen.
2. **World coordinates**: Screen coordinates transformed through the inverse of the view transform.
   - `worldX = (screenX - translateX) / scale`
   - `worldY = (screenY - translateY) / scale`
3. **Page-local coordinates**: World coordinates offset by the page's top-left position.
   - `pageTopY = pageIndex * (pageHeight + PAGE_GAP)`
   - `localY = worldY - pageTopY`
   - `localX = worldX` (pages are not offset horizontally)

Strokes are stored in **page-local coordinates**. This means:

- A stroke at the top of any page has `y ≈ 0`
- When rendering, each page group is translated by `pageTopY`
- When hit-testing (smart eraser), points must be in the same page-local space

### 18.2 The Compositing Layer (Blend Eraser)

The blend eraser (`eraser-blend`) uses `BlendMode.clear` which **punches holes** through the layer — it makes pixels fully transparent. This ONLY works correctly if all strokes on a page are rendered into an **offscreen compositing layer** first, then that layer is composited onto the background.

In the React Native code, this is achieved with:

```jsx
<Group clip={...} layer>
  {/* all strokes */}
</Group>
```

**In Flutter, you MUST use:**

```dart
canvas.saveLayer(pageRect, Paint());
// Draw all strokes for this page
for (final stroke in pageStrokes) {
  final paint = Paint()
    ..style = PaintingStyle.fill
    ..color = stroke.color;
  if (stroke.isBlendEraser) {
    paint.blendMode = BlendMode.clear;
    paint.color = Colors.white; // color doesn't matter for clear
  }
  canvas.drawPath(stroke.path, paint);
}
canvas.restore(); // composites the layer onto the canvas
```

**Without `saveLayer`**, `BlendMode.clear` will punch through to the background (the gray desk color), not just erase the drawn strokes.

### 18.3 Stylus Detection in Flutter

In React Native, stylus is detected via `(event as any).stylusData`. The presence of `stylusData` on the gesture event indicates a stylus.

**In Flutter**, use `Listener` widget (not `GestureDetector`) to access raw `PointerEvent`:

```dart
Listener(
  onPointerDown: (event) {
    final isStylus = event.kind == PointerDeviceKind.stylus;
    final pressure = event.pressure; // 0.0 to 1.0
  },
)
```

Or use `RawGestureDetector` with custom gesture recognizers that inspect `PointerDeviceKind`.

### 18.4 Performance: Avoid Rebuilds During Drawing

The React Native code uses refs extensively to avoid React re-renders during gesture handling. Only two state variables trigger re-renders:

1. `currentPathData` (updated at ~60fps via throttle)
2. `viewTransform` (updated during pan/pinch)

**In Flutter**, equivalent strategies:

- Use a `ValueNotifier<Path?>` for the current stroke and `CustomPainter`'s `repaint` parameter
- NEVER call `setState()` on every pointer move — it's too expensive
- Use `CustomPainter` with `shouldRepaint` returning true only when strokes change
- Consider using `RepaintBoundary` to isolate the canvas from the toolbar

### 18.5 The `perfect_freehand` Dart Package

The `perfect_freehand` Dart package has the same API as the JS version:

```dart
import 'package:perfect_freehand/perfect_freehand.dart';

final points = [PointVector(x, y, pressure), ...];
final outlinePoints = getStroke(points, options: StrokeOptions(
  size: 10,
  thinning: 0.5,
  smoothing: 0.5,
  streamline: 0.5,
  simulatePressure: false,
  isComplete: true, // equivalent to `last: true`
));
```

The output is a `List<PointVector>` (outline polygon), which should be converted to a `Path` for drawing.

### 18.6 Pinch-to-Zoom Math

The pinch zoom uses focal-point-anchored scaling. The key formula:

```
newScale = clamp(savedScale * gestureScale, 0.25, 5.0)
ratio = newScale / savedScale
newTx = currentFocalX - (initialFocalX - savedTx) * ratio
newTy = currentFocalY - (initialFocalY - savedTy) * ratio
```

This ensures the content stays pinned under the user's fingers during zoom.

**Flutter's `ScaleGestureRecognizer`** provides `scale`, `focalPoint`, and `focalPointDelta`, which can be used to implement the same math.

### 18.7 Smart Eraser Hit-Testing

The smart eraser removes entire strokes. It does NOT use path-based intersection. Instead:

1. Accumulate all points along the eraser's path (same as drawing points)
2. On stroke end, for each committed stroke on the current page:
   - For each eraser point, for each stroke point:
     - Calculate squared distance: `dx² + dy²`
     - If `<= toleranceSq` where `tolerance = eraserSize / 2`: the stroke is "hit"
3. Remove all hit strokes from the strokes array

This is an O(E × S × P) algorithm where E = eraser points, S = strokes on page, P = points per stroke. For very complex drawings, consider spatial indexing in Flutter (e.g., R-tree or grid).

### 18.8 Page Gap Rendering

Between pages, there's a 40px gap. This gap:

- Shows the gray background (desk color `#e8e8e8`)
- Is NOT drawable — touches in the gap are ignored
- Gap detection: `localY > pageHeight || localY < 0` after computing page-local coordinates

### 18.9 Transform Clamping Behavior

The clamp algorithm ensures the user can't pan the canvas completely off-screen:

- At least half the viewport width must overlap with the page horizontally
- At least half the viewport height must overlap with the total content vertically
- When the scaled content is smaller than the viewport, it's centered
- Clamping is applied AFTER pinch ends (not during, to keep focal tracking smooth)
- Clamping is applied during single-finger pan

### 18.10 Input Mode Behavior

| Mode     | Stylus Touch        | Finger Touch                  |
| -------- | ------------------- | ----------------------------- |
| `hybrid` | Draws with pressure | Draws with simulated pressure |
| `stylus` | Draws with pressure | Pans/navigates (no drawing)   |

In `stylus` mode, the finger becomes a navigation tool, and only the stylus can draw. This is useful for palm rejection — users rest their hand on the screen while drawing with the stylus.

### 18.11 Stroke ID Generation

Stroke IDs are generated as `Date.now().toString()`, which gives millisecond-precision timestamps as strings. In Flutter, use `DateTime.now().millisecondsSinceEpoch.toString()` or consider UUIDs for better uniqueness.

### 18.12 Distance Filtering and Zoom

The minimum distance filter (`MIN_DIST_SQ = 6.25`, i.e., 2.5px) is scaled inversely by the zoom level:

```
scaledMinDistSq = MIN_DIST_SQ / (viewScale * viewScale)
```

At 2× zoom, the threshold becomes 1.5625 (in world coordinates), ensuring consistent drawing precision regardless of zoom level.

### 18.13 SVG Path to Flutter Path

If you need to migrate existing stroke data (serialized SVG paths), you'll need an SVG path parser. However, for a fresh Flutter implementation, skip SVG entirely and work with `dart:ui Path` objects directly.

For serialization/persistence, store raw points + options and regenerate paths on load.

### 18.14 PDF Export Multi-Page

The current PDF export (`exportStrokesToPdf`) only creates a single page. For Flutter, enhance it to:

1. Group strokes by `pageIndex`
2. Create one PDF page per canvas page
3. Scale each page's strokes independently
4. Handle the Y-axis flip per page

### 18.15 Canvas Snapshot for Export

The current export uses Skia's `makeImageSnapshot()` which captures the entire rendered canvas (all pages, at current zoom/pan). In Flutter:

```dart
final boundary = repaintKey.currentContext!.findRenderObject() as RenderRepaintBoundary;
final image = await boundary.toImage(pixelRatio: 3.0);
final byteData = await image.toByteData(format: ImageByteFormat.png);
```

For per-page export, render each page separately at high resolution using a `PictureRecorder`.

---

## Appendix A: Complete File Dependency Graph

```
app/_layout.tsx
  ├── imports: use-color-scheme.ts
  └── wraps: GestureHandlerRootView → ThemeProvider → Stack

app/(tabs)/_layout.tsx
  ├── imports: haptic-tab.tsx, icon-symbol.tsx, theme.ts, use-color-scheme.ts
  └── defines: bottom tab bar

app/(tabs)/index.tsx (Draw Screen)
  ├── imports: DrawingCanvas.tsx, DrawingToolbar.tsx, useDrawingHistory.ts, drawing.ts
  ├── uses: @shopify/react-native-skia (useCanvasRef, ImageFormat)
  ├── uses: expo-file-system, expo-sharing
  └── state: inputMode, toolType, eraserSize, pageCount, options

app/(tabs)/explore.tsx (Notes Screen)
  └── standalone placeholder

components/DrawingCanvas.tsx
  ├── imports: drawing.ts (types), strokeUtils.ts, useDrawingHistory.ts
  ├── uses: @shopify/react-native-skia (Canvas, Path, Skia, Group, Line, Rect, Shadow)
  ├── uses: react-native-gesture-handler (Gesture, GestureDetector)
  ├── uses: react-native-reanimated (runOnJS)
  ├── uses: perfect-freehand (getStroke)
  └── receives: history object, options, toolType, inputMode, dimensions

components/DrawingToolbar.tsx
  ├── imports: drawing.ts (ToolType)
  └── receives: all callbacks + current state values

hooks/useDrawingHistory.ts
  ├── imports: drawing.ts (Stroke)
  └── manages: strokes[], undoneStrokes[]

utils/strokeUtils.ts
  └── standalone, no imports

utils/pdfUtils.ts
  ├── imports: pdf-lib, expo-file-system, expo-sharing
  ├── imports: perfect-freehand, strokeUtils.ts, drawing.ts
  └── functions: export, annotate, insertImage, createBlank, share
```

## Appendix B: All Hardcoded Values Reference

| Constant               | Value              | Location       | Purpose                                   |
| ---------------------- | ------------------ | -------------- | ----------------------------------------- |
| `MIN_DIST_SQ`          | `6.25` (2.5²)      | DrawingCanvas  | Point deduplication threshold             |
| `SIMPLIFY_THRESHOLD`   | `200`              | DrawingCanvas  | Point count to trigger decimation         |
| `SIMPLIFY_TAIL`        | `60`               | DrawingCanvas  | Points kept at full res during decimation |
| `THROTTLE_MS`          | `16`               | DrawingCanvas  | Path generation throttle (~60fps)         |
| `PAGE_GAP`             | `40`               | DrawingCanvas  | Pixels between pages                      |
| `LINE_SPACING`         | `32`               | DrawingCanvas  | Ruled line spacing                        |
| `LINE_COLOR`           | `#BDD7EE`          | DrawingCanvas  | Ruled line color (light blue)             |
| `MARGIN_COLOR`         | `#E88B8B`          | DrawingCanvas  | Margin line color (red)                   |
| `MARGIN_X`             | `60`               | DrawingCanvas  | Margin line X position                    |
| `A4_RATIO`             | `0.70710...`       | index.tsx      | A4 aspect ratio                           |
| `PAGE_MARGIN`          | `16`               | index.tsx      | Margin around page in viewport            |
| `toolbarHeight`        | `250`              | index.tsx      | Estimated toolbar height                  |
| `PDF_WIDTH`            | `595.28`           | pdfUtils       | A4 PDF width in points                    |
| `PDF_HEIGHT`           | `841.89`           | pdfUtils       | A4 PDF height in points                   |
| `DEFAULT_SIZE`         | `8`                | drawing.ts     | Default pen size                          |
| `DEFAULT_ERASER_SIZE`  | `20`               | drawing.ts     | Default eraser size                       |
| `DEFAULT_THINNING`     | `0.5`              | drawing.ts     | Default thinning                          |
| `DEFAULT_SMOOTHING`    | `0.5`              | drawing.ts     | Default smoothing                         |
| `DEFAULT_STREAMLINE`   | `0.5`              | drawing.ts     | Default streamline                        |
| `MIN_SCALE`            | `0.25`             | DrawingCanvas  | Minimum zoom level                        |
| `MAX_SCALE`            | `5`                | DrawingCanvas  | Maximum zoom level                        |
| `PINCH_COOLDOWN`       | `250` ms           | DrawingCanvas  | Post-pinch gesture suppression            |
| `FOCAL_JUMP_THRESHOLD` | `50` px            | DrawingCanvas  | Max focal point movement per frame        |
| `DESK_COLOR`           | `#e8e8e8`          | DrawingCanvas  | Background/desk color                     |
| `SHADOW_DX`            | `2`                | DrawingCanvas  | Page shadow X offset                      |
| `SHADOW_DY`            | `3`                | DrawingCanvas  | Page shadow Y offset                      |
| `SHADOW_BLUR`          | `8`                | DrawingCanvas  | Page shadow blur radius                   |
| `SHADOW_COLOR`         | `rgba(0,0,0,0.3)`  | DrawingCanvas  | Page shadow color                         |
| `COLORS`               | 6 colors           | DrawingToolbar | Available pen colors                      |
| `SIZES`                | `[4,8,16,24,32]`   | DrawingToolbar | Available pen sizes                       |
| `ERASER_SIZES`         | `[10,20,30,40,50]` | DrawingToolbar | Available eraser sizes                    |

## Appendix C: Gesture State Machine

```
                                    ┌──────────────────┐
                                    │    IDLE           │
                                    │ (no active touch) │
                                    └────────┬─────────┘
                                             │ onBegin
                                             ▼
                              ┌──────────────────────────────┐
                              │     CLASSIFY TOUCH           │
                              │                              │
                              │ 1. Pinch cooldown active?    │──yes──▶ IGNORE
                              │ 2. Stylus mode + finger?     │──yes──▶ NAVIGATE
                              │ 3. Touch in page gap?        │──yes──▶ IGNORE
                              │ 4. Otherwise                 │──────▶ DRAWING
                              └──────────────────────────────┘
                                    │
                    ┌───────────────┼───────────────┐
                    ▼               ▼               ▼
              ┌──────────┐  ┌──────────────┐  ┌──────────┐
              │ NAVIGATE │  │   DRAWING    │  │  IGNORE  │
              │          │  │              │  │          │
              │ Pan with │  │ Collect pts  │  │ No-op    │
              │ changeXY │  │ Throttle     │  │ until    │
              │          │  │ render       │  │ end      │
              └────┬─────┘  └──────┬───────┘  └────┬─────┘
                   │               │               │
                   │   ┌───────────┘               │
                   │   │ numPointers > 1?           │
                   │   ▼                            │
                   │ ┌──────────────┐               │
                   │ │ MULTI-TOUCH  │               │
                   │ │ (pinch zone) │               │
                   │ │              │               │
                   │ │ Discard      │               │
                   │ │ partial      │               │
                   │ │ stroke       │               │
                   │ └──────┬───────┘               │
                   │        │                        │
                   ▼        ▼                        ▼
              ┌──────────────────────────────────────────┐
              │                  onEnd                    │
              │                                          │
              │ NAVIGATE → reset flags                   │
              │ MULTI-TOUCH → discard, clear             │
              │ IGNORE → reset flags                     │
              │ DRAWING + smart eraser → hit-test erase  │
              │ DRAWING + pen/eraser → finalize stroke   │
              └──────────────────────────────────────────┘
                                    │
                                    ▼
              ┌──────────────────────────────────────────┐
              │               onFinalize                  │
              │                                          │
              │ Reset ALL flags                          │
              │ Clear points & currentPathData           │
              └──────────────────────────────────────────┘
```

---

_End of Flutter Migration Document_
