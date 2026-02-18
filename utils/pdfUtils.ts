/**
 * PDF utility functions for creating, annotating, and modifying PDFs.
 * Uses pdf-lib (pure JS) + expo-file-system (SDK 54 File/Directory API).
 */
import { PDFDocument, rgb } from 'pdf-lib';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { getStroke } from 'perfect-freehand';
import { getSvgPathFromStroke } from './strokeUtils';
import { Stroke } from '../types/drawing';

// Standard A4 page dimensions in PDF points
const PDF_WIDTH = 595.28;
const PDF_HEIGHT = 841.89;

// ── Helpers ──────────────────────────────────────────────────

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result
    ? {
        r: parseInt(result[1], 16) / 255,
        g: parseInt(result[2], 16) / 255,
        b: parseInt(result[3], 16) / 255,
      }
    : { r: 0, g: 0, b: 0 };
}

/** Write a Uint8Array to a new file in the documents directory and return its URI. */
function writePdfFile(bytes: Uint8Array, name: string): string {
  const file = new File(Paths.document, name);
  if (file.exists) {
    file.delete();
  }
  file.create();
  file.write(bytes);
  return file.uri;
}

/** Read the bytes from any file:// URI. */
async function readFileBytes(uri: string): Promise<Uint8Array> {
  const file = new File(uri);
  return file.bytes();
}

// ── Stroke → PDF path helpers ────────────────────────────────

/**
 * Re-generate the perfect-freehand outline from a stroke's points,
 * scaled to fit the target PDF page, with Y-axis flipped for PDF coords.
 */
function generateScaledStrokeSvg(
  stroke: Stroke,
  scaleX: number,
  scaleY: number,
  pageHeight: number,
): string {
  const scaledPoints = stroke.points.map((p) => [
    p.x * scaleX,
    pageHeight - p.y * scaleY, // flip Y for PDF bottom-left origin
    p.pressure,
  ]);

  const uniformScale = Math.min(scaleX, scaleY);
  const outlinePoints = getStroke(scaledPoints, {
    size: stroke.strokeWidth * uniformScale,
    thinning: stroke.isEraser ? 0.1 : 0.5,
    smoothing: 0.5,
    streamline: 0.5,
    simulatePressure: false,
    last: true,
  });

  return getSvgPathFromStroke(outlinePoints);
}

/**
 * Draw a single stroke onto a PDFPage using drawSvgPath (filled).
 */
function drawStrokeOnPage(
  page: ReturnType<PDFDocument['getPages']>[number],
  stroke: Stroke,
  scaleX: number,
  scaleY: number,
  pageHeight: number,
) {
  const svgPath = generateScaledStrokeSvg(stroke, scaleX, scaleY, pageHeight);
  if (!svgPath) return;

  // Eraser strokes → white fill (approximates erase on white background)
  const color = stroke.isEraser ? { r: 1, g: 1, b: 1 } : hexToRgb(stroke.color);

  try {
    page.drawSvgPath(svgPath, {
      color: rgb(color.r, color.g, color.b),
      borderWidth: 0,
    });
  } catch {
    // If drawSvgPath fails on a complex path, fall back to line segments
    drawStrokeAsLines(page, stroke, scaleX, scaleY, pageHeight);
  }
}

/**
 * Fallback: draw stroke as a sequence of thin lines (lower quality but robust).
 */
function drawStrokeAsLines(
  page: ReturnType<PDFDocument['getPages']>[number],
  stroke: Stroke,
  scaleX: number,
  scaleY: number,
  pageHeight: number,
) {
  const color = stroke.isEraser ? { r: 1, g: 1, b: 1 } : hexToRgb(stroke.color);
  const uniformScale = Math.min(scaleX, scaleY);
  const thickness = Math.max(1, (stroke.strokeWidth * uniformScale) / 4);

  for (let i = 0; i < stroke.points.length - 1; i++) {
    const p1 = stroke.points[i];
    const p2 = stroke.points[i + 1];
    page.drawLine({
      start: { x: p1.x * scaleX, y: pageHeight - p1.y * scaleY },
      end: { x: p2.x * scaleX, y: pageHeight - p2.y * scaleY },
      thickness,
      color: rgb(color.r, color.g, color.b),
    });
  }
}

// ── Public API ────────────────────────────────────────────────

/**
 * Export canvas strokes to a brand-new A4 PDF.
 * Returns the file URI of the created PDF.
 */
export async function exportStrokesToPdf(
  strokes: Stroke[],
  canvasWidth: number,
  canvasHeight: number,
): Promise<string> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([PDF_WIDTH, PDF_HEIGHT]);

  const scaleX = PDF_WIDTH / canvasWidth;
  const scaleY = PDF_HEIGHT / canvasHeight;

  for (const stroke of strokes) {
    drawStrokeOnPage(page, stroke, scaleX, scaleY, PDF_HEIGHT);
  }

  const pdfBytes = await pdfDoc.save();
  return writePdfFile(new Uint8Array(pdfBytes), `export_${Date.now()}.pdf`);
}

/**
 * Draw strokes onto an existing PDF (on the given page).
 * Returns the file URI of the annotated PDF.
 */
export async function annotateExistingPdf(
  pdfUri: string,
  strokes: Stroke[],
  canvasWidth: number,
  canvasHeight: number,
  pageIndex: number = 0,
): Promise<string> {
  const pdfBytes = await readFileBytes(pdfUri);
  const pdfDoc = await PDFDocument.load(pdfBytes);

  const pages = pdfDoc.getPages();
  if (pageIndex >= pages.length) {
    throw new Error(`Page ${pageIndex} does not exist. PDF has ${pages.length} pages.`);
  }

  const page = pages[pageIndex];
  const { width: pageWidth, height: pageHeight } = page.getSize();

  const scaleX = pageWidth / canvasWidth;
  const scaleY = pageHeight / canvasHeight;

  for (const stroke of strokes) {
    drawStrokeOnPage(page, stroke, scaleX, scaleY, pageHeight);
  }

  const modifiedBytes = await pdfDoc.save();
  return writePdfFile(new Uint8Array(modifiedBytes), `annotated_${Date.now()}.pdf`);
}

/**
 * Insert an image (PNG or JPEG) into an existing PDF page.
 * The image is centered and scaled to fit 80 % of the page.
 * Returns the file URI of the modified PDF.
 */
export async function insertImageIntoPdf(
  pdfUri: string,
  imageUri: string,
  pageIndex: number = 0,
): Promise<string> {
  const pdfBytes = await readFileBytes(pdfUri);
  const pdfDoc = await PDFDocument.load(pdfBytes);

  // Read image bytes
  const imageBytes = await readFileBytes(imageUri);

  // Embed based on file extension
  const isJpeg = /\.jpe?g$/i.test(imageUri);
  const image = isJpeg
    ? await pdfDoc.embedJpg(imageBytes)
    : await pdfDoc.embedPng(imageBytes);

  const pages = pdfDoc.getPages();
  if (pageIndex >= pages.length) {
    throw new Error(`Page ${pageIndex} does not exist.`);
  }

  const page = pages[pageIndex];
  const { width: pageWidth, height: pageHeight } = page.getSize();

  // Scale image to fit within 80 % of the page, preserving aspect ratio
  const maxWidth = pageWidth * 0.8;
  const maxHeight = pageHeight * 0.8;
  const imgDims = image.scale(1);
  const scale = Math.min(maxWidth / imgDims.width, maxHeight / imgDims.height, 1);
  const finalWidth = imgDims.width * scale;
  const finalHeight = imgDims.height * scale;

  page.drawImage(image, {
    x: (pageWidth - finalWidth) / 2,
    y: (pageHeight - finalHeight) / 2,
    width: finalWidth,
    height: finalHeight,
  });

  const modifiedBytes = await pdfDoc.save();
  return writePdfFile(new Uint8Array(modifiedBytes), `image_pdf_${Date.now()}.pdf`);
}

/**
 * Create a blank A4 PDF and save it locally.
 */
export async function createBlankPdf(): Promise<string> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.addPage([PDF_WIDTH, PDF_HEIGHT]);

  const pdfBytes = await pdfDoc.save();
  return writePdfFile(new Uint8Array(pdfBytes), `blank_${Date.now()}.pdf`);
}

/**
 * Open the system share sheet for a PDF file.
 */
export async function sharePdf(filePath: string): Promise<void> {
  const available = await Sharing.isAvailableAsync();
  if (available) {
    await Sharing.shareAsync(filePath, {
      mimeType: 'application/pdf',
      UTI: 'com.adobe.pdf',
    });
  } else {
    throw new Error('Sharing is not available on this device.');
  }
}
