export const MAX_PHOTO_SIZE = 5 * 1024 * 1024; // 5 MB
export const MAX_VIDEO_SIZE = 20 * 1024 * 1024; // 20 MB
export const MAX_VIDEO_DURATION = 30; // seconds

const ALLOWED_PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
const ALLOWED_VIDEO_TYPES = [
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/ogg",
];

export function formatFileSize(bytes) {
  if (!bytes && bytes !== 0) return "";
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDuration(seconds) {
  if (typeof seconds !== "number" || !Number.isFinite(seconds)) return "";
  const total = Math.max(0, Math.round(seconds));
  const mins = Math.floor(total / 60);
  const secs = String(total % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

export function validatePhotoFile(file) {
  if (!file) return { ok: false, error: "No photo selected." };

  if (!ALLOWED_PHOTO_TYPES.includes(file.type)) {
    return {
      ok: false,
      error: "Photo must be a JPEG, PNG, or WebP image.",
    };
  }

  if (file.size > MAX_PHOTO_SIZE) {
    return {
      ok: false,
      error: "Photo exceeds the 5 MB limit. Please choose a smaller image.",
    };
  }

  return { ok: true, error: "" };
}

export function getVideoDuration(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;

    const cleanup = () => {
      URL.revokeObjectURL(url);
      video.removeAttribute("src");
      video.load();
    };

    video.onloadedmetadata = () => {
      const dur = Number.isFinite(video.duration) ? video.duration : null;
      cleanup();
      resolve(dur);
    };

    video.onerror = () => {
      cleanup();
      resolve(null);
    };

    video.src = url;
  });
}

export async function validateVideoFile(file) {
  if (!file) return { ok: false, error: "No video selected.", duration: null };

  const baseMime = (file.type || "").split(";")[0].toLowerCase();
  if (!ALLOWED_VIDEO_TYPES.includes(baseMime)) {
    return {
      ok: false,
      error: "Video must be an MP4, WebM, MOV, or OGG file.",
      duration: null,
    };
  }

  if (file.size > MAX_VIDEO_SIZE) {
    return {
      ok: false,
      error: "Short video exceeds the 20 MB limit. Please choose a shorter clip.",
      duration: null,
    };
  }

  const duration = await getVideoDuration(file);
  if (typeof duration === "number" && duration > MAX_VIDEO_DURATION + 0.5) {
    return {
      ok: false,
      error: `Short video must be ${MAX_VIDEO_DURATION} seconds or less (selected: ${Math.round(duration)}s).`,
      duration,
    };
  }

  return { ok: true, error: "", duration };
}
