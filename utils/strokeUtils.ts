/**
 * Converts perfect-freehand stroke points to SVG path string
 * @param points - Array of [x, y] coordinates from getStroke()
 * @param closed - Whether to close the path (default: true)
 * @returns SVG path data string
 */

// Same precision as .toFixed(2) but avoids per-coordinate string allocations
const r = (n: number): number => Math.round(n * 100) / 100;

export function getSvgPathFromStroke(
  points: number[][],
  closed = true,
): string {
  const len = points.length;
  if (len < 4) {
    return '';
  }
  let a = points[0];
  let b = points[1];
  const c = points[2];
  let result = `M${r(a[0])},${r(a[1])} Q${r(b[0])},${r(b[1])} ${r((b[0] + c[0]) / 2)},${r((b[1] + c[1]) / 2)} T`;
  for (let i = 2, max = len - 1; i < max; i++) {
    a = points[i];
    b = points[i + 1];
    result += `${r((a[0] + b[0]) / 2)},${r((a[1] + b[1]) / 2)} `;
  }
  if (closed) {
    result += 'Z';
  }
  return result;
}