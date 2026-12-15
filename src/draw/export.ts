// A stored drawing as a PNG, an SVG or an .excalidraw file (the last one opens in excalidraw.com and imports back here).
import { exportToBlob, exportToSvg, serializeAsJSON } from '@excalidraw/excalidraw';
import { t } from '../shared/i18n.js';
import { ApiError } from '../local/db';
import type { Drawing } from './storage';
import { fileName, type ExportFormat } from './files';

type Args = Parameters<typeof exportToBlob>[0];
const live = (d: Drawing) => d.elements.filter((e) => !e.isDeleted) as unknown as Args['elements'];
const background = (d: Drawing) => (typeof d.view.viewBackgroundColor === 'string' ? d.view.viewBackgroundColor : '#ffffff');

/** The drawing as a picture of at most `maxSide` pixels a side (the whole drawing, not just what was on screen). */
export function drawingPng(d: Drawing, maxSide = 4096): Promise<Blob> {
  return exportToBlob({
    elements: live(d), files: d.files as unknown as Args['files'], mimeType: 'image/png', maxWidthOrHeight: maxSide, exportPadding: 24,
    appState: { exportBackground: true, viewBackgroundColor: background(d) },
  });
}

export async function exportDrawing(d: Drawing, format: ExportFormat): Promise<{ name: string; blob: Blob }> {
  const name = fileName(d.name, format);
  if (!d.elements.some((e) => !e.isDeleted)) throw new ApiError(t('Bản vẽ này còn trống, chưa có gì để xuất.'));
  if (format === 'png') return { name, blob: await drawingPng(d) };
  if (format === 'svg') {
    const svg = await exportToSvg({
      elements: live(d), files: d.files as unknown as Args['files'], exportPadding: 24,
      appState: { exportBackground: true, viewBackgroundColor: background(d) },
    });
    return { name, blob: new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }) };
  }
  const json = serializeAsJSON(d.elements as unknown as Parameters<typeof serializeAsJSON>[0], { viewBackgroundColor: background(d) }, d.files as unknown as Parameters<typeof serializeAsJSON>[2], 'local');
  return { name, blob: new Blob([json], { type: 'application/vnd.excalidraw+json' }) };
}
