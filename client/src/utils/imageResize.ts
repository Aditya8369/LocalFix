/**
 * Downscales large image uploads client-side (max 1600px) to speed up mobile uploads
 * while keeping small files intact and gracefully falling back if Canvas is unavailable.
 */
export async function compressImageIfNeeded(
  file: File,
  maxDimension = 1600,
  maxBytesThreshold = 400_000
): Promise<File> {
  if (file.size <= maxBytesThreshold) {
    return file;
  }

  if (typeof document === 'undefined' || typeof createImageBitmap !== 'function') {
    return file;
  }

  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      return file;
    }

    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    const targetMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, targetMime, 0.84)
    );

    if (!blob || blob.size >= file.size) {
      return file;
    }

    const ext = targetMime === 'image/png' ? '.png' : '.jpg';
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'issue-photo';
    return new File([blob], `${baseName}${ext}`, { type: targetMime });
  } catch {
    return file;
  }
}
