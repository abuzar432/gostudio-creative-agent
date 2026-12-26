import { requireApiAuth } from "@/lib/server/auth";
import { getFalClient, jsonError } from "@/lib/server/fal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB

const ALLOWED_IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);

export async function POST(req: Request) {
  const authError = requireApiAuth(req);
  if (authError) return authError;

  let fal;
  try {
    fal = getFalClient();
  } catch (error) {
    return jsonError(error);
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return Response.json(
      {
        error: {
          message: "Expected multipart form data with a file field.",
          code: "INVALID_FORM_DATA",
          status: 400,
          retryable: false,
        },
      },
      { status: 400 },
    );
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return Response.json(
      {
        error: {
          message: "Please choose an image or video file to upload.",
          code: "MISSING_FILE",
          status: 400,
          retryable: false,
        },
      },
      { status: 400 },
    );
  }

  if (file.size === 0) {
    return Response.json(
      {
        error: {
          message: "The selected file is empty.",
          code: "EMPTY_FILE",
          status: 400,
          retryable: false,
        },
      },
      { status: 400 },
    );
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    return Response.json(
      {
        error: {
          message: "Image exceeds the 15 MB upload limit. Please upload a smaller file.",
          code: "FILE_TOO_LARGE",
          status: 413,
          retryable: false,
        },
      },
      { status: 413 },
    );
  }

  const mimeType = file.type.toLowerCase();
  const isImage = ALLOWED_IMAGE_TYPES.has(mimeType);

  if (!isImage) {
    const isVideo = mimeType.startsWith("video/");
    return Response.json(
      {
        error: {
          message: isVideo
            ? "Version 1 supports image creation and editing only (PNG, JPEG, WebP, GIF). Video support is planned for Version 2."
            : "Unsupported file type. Upload a PNG, JPEG, WebP, or GIF image.",
          code: "UNSUPPORTED_MEDIA_TYPE",
          status: 415,
          retryable: false,
        },
      },
      { status: 415 },
    );
  }

  try {
    const url = await fal.storage.upload(file);
    return Response.json({
      url,
      mimeType,
      fileName: file.name,
      kind: "image_url",
    });
  } catch (error) {
    return jsonError(error);
  }
}
