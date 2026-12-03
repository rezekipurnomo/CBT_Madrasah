const ALLOWED_IMAGE_MIME_TYPES = new Set<string>([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);

const SAFE_DATA_IMAGE_REGEX = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
const MAX_RAW_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_OUTPUT_DATA_URL_LENGTH = 1_200_000; // ~900 KB binary

/**
 * Validates and sanitizes an image URL or raster base64 data URI.
 * Rejects unsafe schemes (javascript:, data:image/svg+xml, etc.).
 */
export function sanitizeImageSrc(url?: string | null): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;

  if (SAFE_DATA_IMAGE_REGEX.test(trimmed)) {
    return trimmed;
  }

  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }

  return undefined;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca berkas gambar.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Berkas gambar rusak atau format tidak didukung oleh browser.'));
    img.src = src;
  });
}

/**
 * Validates, resizes, and compresses a local image file into a compact raster Data URL
 * suitable for SQLite persistence and offline IndexedDB caching during CBT exams.
 */
export async function processQuestionImageFile(
  file: File,
  options: { maxDimension?: number; quality?: number } = {}
): Promise<string> {
  const maxDimension = options.maxDimension ?? 1200;
  const initialQuality = options.quality ?? 0.84;

  const normalizedMime = file.type.toLowerCase();
  if (!ALLOWED_IMAGE_MIME_TYPES.has(normalizedMime)) {
    throw new Error('Format gambar harus PNG, JPG, JPEG, WEBP, atau GIF.');
  }

  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error('Ukuran gambar terlalu besar (maksimal 10 MB).');
  }

  // Keep small GIFs intact (preserves animation if any)
  if (normalizedMime === 'image/gif' && file.size <= 500 * 1024) {
    const rawDataUrl = await readFileAsDataUrl(file);
    const safeGif = sanitizeImageSrc(rawDataUrl);
    if (!safeGif) throw new Error('Berkas GIF tidak valid.');
    return safeGif;
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (!srcW || !srcH) {
      throw new Error('Dimensi gambar tidak valid.');
    }

    // If small PNG already fits cleanly, preserve exact original crispness
    if (
      normalizedMime === 'image/png' &&
      file.size <= 180 * 1024 &&
      srcW <= maxDimension &&
      srcH <= maxDimension
    ) {
      const rawDataUrl = await readFileAsDataUrl(file);
      const safePng = sanitizeImageSrc(rawDataUrl);
      if (safePng) return safePng;
    }

    const scale = Math.min(1, maxDimension / Math.max(srcW, srcH));
    const targetW = Math.max(1, Math.round(srcW * scale));
    const targetH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser tidak mendukung pemrosesan gambar kanvas.');
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, targetW, targetH);

    // Prefer WebP (supports transparency + small size); fallback to PNG/JPEG
    let outputDataUrl = '';
    const webpAttempt = canvas.toDataURL('image/webp', initialQuality);
    if (webpAttempt.startsWith('data:image/webp')) {
      outputDataUrl = webpAttempt;
    } else if (normalizedMime === 'image/png') {
      const pngAttempt = canvas.toDataURL('image/png');
      outputDataUrl = pngAttempt.length <= MAX_OUTPUT_DATA_URL_LENGTH
        ? pngAttempt
        : canvas.toDataURL('image/jpeg', initialQuality);
    } else {
      outputDataUrl = canvas.toDataURL('image/jpeg', initialQuality);
    }

    // Step down quality if still oversized
    if (outputDataUrl.length > MAX_OUTPUT_DATA_URL_LENGTH) {
      const fallbackMime = outputDataUrl.startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg';
      for (const q of [0.72, 0.58, 0.45]) {
        const candidate = canvas.toDataURL(fallbackMime, q);
        outputDataUrl = candidate;
        if (candidate.length <= MAX_OUTPUT_DATA_URL_LENGTH) break;
      }
    }

    const sanitized = sanitizeImageSrc(outputDataUrl);
    if (!sanitized) {
      throw new Error('Hasil kompresi gambar tidak valid.');
    }

    if (sanitized.length > MAX_OUTPUT_DATA_URL_LENGTH) {
      throw new Error('Ukuran gambar masih terlalu besar setelah kompresi. Gunakan gambar dengan resolusi lebih kecil.');
    }

    return sanitized;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function processQuestionImageFileWithMeta(
  file: File,
  options: { maxDimension?: number; quality?: number } = {}
): Promise<{ dataUrl: string; width: number; height: number; sizeBytes: number }> {
  const dataUrl = await processQuestionImageFile(file, options);
  const dims = await new Promise<{ width: number; height: number }>((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth || img.width || 0, height: img.naturalHeight || img.height || 0 });
    img.onerror = () => resolve({ width: 0, height: 0 });
    img.src = dataUrl;
  });
  const base64Part = dataUrl.split(',')[1] || '';
  const sizeBytes = Math.round((base64Part.length * 3) / 4);
  return {
    dataUrl,
    width: dims.width,
    height: dims.height,
    sizeBytes,
  };
}

export function extractInlineImageTokens(text: string): Array<{ raw: string; id: string; caption: string }> {
  if (!text) return [];
  const tokens: Array<{ raw: string; id: string; caption: string }> = [];
  const regex = /\[GAMBAR:([^\]|]+)(?:\|([^\]]*))?\]/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    tokens.push({
      raw: match[0],
      id: match[1].trim(),
      caption: (match[2] || '').trim(),
    });
  }
  return tokens;
}

