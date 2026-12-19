export const AVATAR_BUCKET = "learner-avatars";
export const AVATAR_SOURCE_LIMIT = 10 * 1024 * 1024;
export const AVATAR_OUTPUT_LIMIT = 256 * 1024;
export const AVATAR_PIXELS = 320;
export const AVATAR_MAX_SOURCE_PIXELS = 40_000_000;

export const avatarPath = (userId: string) => `${userId}/avatar.jpg`;

export function avatarInitials(label: string) {
  const clean = label.replace(/^@/, "").trim();
  return Array.from(clean || "?").slice(0, 2).join("").toUpperCase();
}

export function adultAvatarEligible(value: unknown): boolean {
  return Boolean(value && typeof value === "object" && "onboarding_status" in value &&
    value.onboarding_status === "adult_eligible");
}

export function avatarImageType(bytes: Uint8Array) {
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "image/jpeg";
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte)) return "image/png";
  if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") return "image/webp";
  return null;
}

export async function validateAvatarFile(file: File) {
  if (!file.size || file.size > AVATAR_SOURCE_LIMIT) throw new Error("Choose a photo up to 10 MB.");
  if (!avatarImageType(new Uint8Array(await file.slice(0, 12).arrayBuffer()))) {
    throw new Error("Choose a JPEG, PNG or WebP photo.");
  }
}

export async function makeAvatar(file: File, zoom: number): Promise<Blob> {
  await validateAvatarFile(file);
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("This photo could not be opened. Choose another photo."));
      image.src = url;
    });
    if (!image.naturalWidth || !image.naturalHeight ||
      image.naturalWidth * image.naturalHeight > AVATAR_MAX_SOURCE_PIXELS) {
      throw new Error("This photo is too large to process. Choose a smaller image.");
    }
    const safeZoom = Math.max(1, Math.min(3, Number.isFinite(zoom) ? zoom : 1));
    const side = Math.min(image.naturalWidth, image.naturalHeight) / safeZoom;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = AVATAR_PIXELS;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Photo processing is unavailable in this browser.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, AVATAR_PIXELS, AVATAR_PIXELS);
    context.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2,
      side, side, 0, 0, AVATAR_PIXELS, AVATAR_PIXELS);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", 0.82));
    if (!blob || blob.type !== "image/jpeg" || blob.size > AVATAR_OUTPUT_LIMIT) {
      throw new Error("Could not compress the photo. Please choose another image.");
    }
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}
