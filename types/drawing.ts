export interface Point {
  x: number;
  y: number;
  pressure: number;
}

export type ToolType = 'pen' | 'eraser-blend' | 'eraser-color' | 'eraser-smart';

export interface Stroke {
  id: string;
  pathData: string;
  color: string;
  strokeWidth: number;
  points: Point[];
  isEraser: boolean;
  eraserType?: 'blend' | 'color'; // only set when isEraser is true
  pageIndex: number; // which page this stroke belongs to (0-based)
}

export interface DrawingOptions {
  size: number;
  thinning: number;
  smoothing: number;
  streamline: number;
  simulatePressure: boolean;
  color: string;
}

export const DEFAULT_DRAWING_OPTIONS: DrawingOptions = {
  size: 8,
  thinning: 0.5,
  smoothing: 0.5,
  streamline: 0.5,
  simulatePressure: false,
  color: '#000000',
};

/** Default eraser size (typically larger than pen) */
export const DEFAULT_ERASER_SIZE = 20;
