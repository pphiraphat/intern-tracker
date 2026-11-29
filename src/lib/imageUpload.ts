// Browser-side: turn a pasted/dropped/picked image into what /api/extract expects.
// Big photos are scaled down (long edge ≤ MAX_EDGE) and re-encoded as JPEG, so uploads stay small
// and well under the server's 4 MB cap; text on a poster stays readable at that size.

export const MAX_EDGE = 2000;
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

export type PreparedImage = { mimeType: string; data: string; previewUrl: string; name: string };

/** Width/height after fitting the long edge into `max` (never upscales). */
export function scaledSize(width: number, height: number, max = MAX_EDGE): { width: number; height: number } {
  const long = Math.max(width, height);
  if (long <= max) return { width, height };
  const k = max / long;
  return { width: Math.round(width * k), height: Math.round(height * k) };
}

export function isImageFile(f: File | null | undefined): f is File {
  return !!f && f.type.startsWith("image/");
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).replace(/^data:[^,]*,/, ""));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

/**
 * Scales and re-encodes the image. If the browser cannot decode it (e.g. HEIC outside Safari),
 * the original file is sent as-is when it is small enough.
 */
export async function prepareImage(file: File): Promise<PreparedImage> {
  const previewUrl = URL.createObjectURL(file);
  try {
    const bitmap = await createImageBitmap(file);
    const { width, height } = scaledSize(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no canvas");
    ctx.fillStyle = "#fff"; // transparent PNG areas become white, not black, in JPEG
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.9));
    if (!blob) throw new Error("encode failed");
    return { mimeType: "image/jpeg", data: await blobToBase64(blob), previewUrl, name: file.name || "รูปที่วาง" };
  } catch {
    if (file.size > MAX_UPLOAD_BYTES) {
      URL.revokeObjectURL(previewUrl);
      throw new Error("too_large");
    }
    return { mimeType: file.type, data: await blobToBase64(file), previewUrl, name: file.name || "รูปที่วาง" };
  }
}
