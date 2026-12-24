export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

export function formatRelativeTime(timestamp: number): string {
  const diffSeconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSeconds < 60) return "Just now";
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export function deriveConversationTitle(text: string): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return "New creative session";
  if (cleaned.length <= 46) return cleaned;
  return `${cleaned.slice(0, 45).trimEnd()}…`;
}

export function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function inferMimeFromUrl(url: string): string | undefined {
  try {
    const pathname = new URL(url).pathname.toLowerCase();
    if (pathname.endsWith(".png")) return "image/png";
    if (pathname.endsWith(".jpg") || pathname.endsWith(".jpeg")) return "image/jpeg";
    if (pathname.endsWith(".webp")) return "image/webp";
    if (pathname.endsWith(".gif")) return "image/gif";
    if (pathname.endsWith(".mp4")) return "video/mp4";
    if (pathname.endsWith(".webm")) return "video/webm";
    if (pathname.endsWith(".mov")) return "video/quicktime";
    return undefined;
  } catch {
    return undefined;
  }
}

export function isVideoMimeOrUrl(mimeType?: string | null, url?: string | null): boolean {
  if (mimeType && mimeType.toLowerCase().startsWith("video/")) return true;
  if (url) {
    const inferred = inferMimeFromUrl(url);
    if (inferred?.startsWith("video/")) return true;
  }
  return false;
}

export function isImageMimeOrUrl(mimeType?: string | null, url?: string | null): boolean {
  if (mimeType && mimeType.toLowerCase().startsWith("image/")) return true;
  if (url) {
    const inferred = inferMimeFromUrl(url);
    if (inferred?.startsWith("image/")) return true;
  }
  return false;
}
