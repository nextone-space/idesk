// Small pure helpers for saving drawings as files (no Excalidraw import, so node tests can use them).
export const EXPORT_FORMATS = ['png', 'svg', 'excalidraw'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

/** A drawing's name as a file name: no characters Windows / macOS refuse, no dots or spaces at the ends. */
export function fileName(name: string, format: ExportFormat): string {
  const base = name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/\s+/g, ' ').trim().replace(/^[.\s-]+|[.\s]+$/g, '').slice(0, 80);
  return `${base || 'drawing'}.${format}`;
}

/** base64 of a blob, without the "data:" prefix. */
export function blobBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).slice(String(r.result).indexOf(',') + 1));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}
