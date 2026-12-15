// Shared between the additional-pixel admin routes. Not a route file, so Next.js does not treat
// its exports as HTTP handlers.

export type PixelRow = {
  id: string;
  platform: string;
  name: string;
  pixelId: string;
  enabled: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export function serializePixel(row: PixelRow) {
  return {
    id: row.id,
    platform: row.platform,
    name: row.name,
    pixelId: row.pixelId,
    enabled: row.enabled,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
