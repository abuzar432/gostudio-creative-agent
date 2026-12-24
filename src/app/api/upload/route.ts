import { getFalClient, jsonError } from "@/lib/server/fal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB

const ALLOWED_IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);

const ALLOWED_VIDEO_TYPES = new Set([
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/x-m4v",
]);

export async function POST(req: Request) {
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
          message: "File exceeds the 25 MB upload limit. Please upload a smaller image or video clip.",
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
  const isVideo = ALLOWED_VIDEO_TYPES.has(mimeType);

  if (!isImage && !isVideo) {
    return Response.json(
      {
        error: {
          message:
            "Unsupported file type. Upload a PNG, JPEG, WebP, GIF image or an MP4, WebM, MOV video.",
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
      kind: isImage ? "image_url" : "file_url",
    });
  } catch (error) {
    return jsonError(error);
  }
}
