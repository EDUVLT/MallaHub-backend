import { FileNotAllowedError } from '../errors/resource.errors.js';

/** Formatos aceptados, por extensión. El tipo MIME lo fija el servidor, no el navegador. */
export const FILE_TYPES = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  zip: 'application/zip',
} as const;

export type FileExtension = keyof typeof FILE_TYPES;

/**
 * Formatos que el navegador muestra sin riesgo (no ejecutan script): se abren en línea y
 * tienen vista previa. Word, PowerPoint, Excel y ZIP solo se descargan.
 */
const PREVIEWABLE: ReadonlySet<string> = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

export const isPreviewable = (contentType: string): boolean =>
  PREVIEWABLE.has(contentType);

export interface FileSpec {
  /** Nombre original, solo para mostrarlo y nombrar la descarga. */
  name: string;
  extension: FileExtension;
  contentType: string;
  size: number;
}

/** Valida nombre, formato y tamaño del archivo que se quiere subir. */
export function fileSpec(
  name: string,
  size: number,
  maxBytes: number,
): FileSpec {
  const clean = name.trim().replace(/[\\/]/g, '_').slice(-150);
  const extension = clean.split('.').pop()?.toLowerCase() ?? '';
  if (!(extension in FILE_TYPES)) {
    throw new FileNotAllowedError(
      'Formato no permitido. Se aceptan PDF, imágenes (PNG, JPG, WebP), Word, PowerPoint, Excel y ZIP',
    );
  }
  if (!Number.isInteger(size) || size <= 0) {
    throw new FileNotAllowedError('El archivo está vacío');
  }
  if (size > maxBytes) {
    const mb = Math.floor(maxBytes / (1024 * 1024));
    throw new FileNotAllowedError(`El archivo supera el máximo de ${mb} MB`);
  }
  const ext = extension as FileExtension;
  return { name: clean, extension: ext, contentType: FILE_TYPES[ext], size };
}

/**
 * Comprueba que los primeros bytes del archivo corresponden al formato declarado (no basta
 * con la extensión: un .pdf puede ser un ejecutable renombrado). Word, PowerPoint y Excel
 * modernos son ZIP por dentro, así que comparten firma.
 */
export function matchesSignature(
  contentType: string,
  head: Uint8Array,
): boolean {
  const starts = (...bytes: number[]) => bytes.every((b, i) => head[i] === b);
  // Firmas ASCII: se comparan byte a byte.
  const ascii = (offset: number, text: string) =>
    Array.from({ length: text.length }, (_, i) => text.charCodeAt(i)).every(
      (code, i) => head[offset + i] === code,
    );

  switch (contentType) {
    case 'application/pdf':
      return ascii(0, '%PDF-');
    case 'image/png':
      return starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
    case 'image/jpeg':
      return starts(0xff, 0xd8, 0xff);
    case 'image/webp':
      return ascii(0, 'RIFF') && ascii(8, 'WEBP');
    default:
      // docx, pptx, xlsx y zip
      return starts(0x50, 0x4b, 0x03, 0x04);
  }
}
