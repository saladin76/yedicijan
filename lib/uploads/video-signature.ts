// Pure helpers for signing direct browser uploads of campaign videos to Cloudinary.
// The API secret is only ever passed to the `sign` callback; it never appears in the returned object.

export const VIDEO_UPLOAD_FOLDER = "campaigns/videos";

export type CloudinaryUploadConfig = { cloudName: string; apiKey: string; apiSecret: string };

/** Reads Cloudinary credentials from an env-like object. Returns null when any part is missing. */
export function readCloudinaryUploadConfig(env: Record<string, string | undefined>): CloudinaryUploadConfig | null {
  const cloudName = env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = env.CLOUDINARY_API_SECRET?.trim();
  if (!cloudName || !apiKey || !apiSecret) return null;
  return { cloudName, apiKey, apiSecret };
}

/** The parameters Cloudinary signs for an upload. Only these fields are signed, so the client cannot change them. */
export function buildVideoSignatureParams(timestamp: number, folder: string = VIDEO_UPLOAD_FOLDER): Record<string, string | number> {
  return { folder, timestamp };
}

export type VideoSignatureResponse = {
  uploadUrl: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  folder: string;
};

export function buildVideoSignatureResponse(
  config: CloudinaryUploadConfig,
  timestamp: number,
  sign: (params: Record<string, string | number>) => string,
  folder: string = VIDEO_UPLOAD_FOLDER,
): VideoSignatureResponse {
  const params = buildVideoSignatureParams(timestamp, folder);
  return {
    uploadUrl: `https://api.cloudinary.com/v1_1/${encodeURIComponent(config.cloudName)}/video/upload`,
    apiKey: config.apiKey,
    timestamp,
    signature: sign(params),
    folder,
  };
}
