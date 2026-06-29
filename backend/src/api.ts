import { randomUUID } from "crypto";
import {
  ApiError,
  parseJsonBody,
  unauthorizedError,
  verifyAuthHeader,
} from "./auth.js";
import {
  enrichWithThumbnails,
  readGallery,
  writeGallery,
  presignedUploadUrl,
  type GalleryItem,
} from "./gallery.js";

export interface ApiContext {
  authHeader?: string;
  body?: string | null;
  query?: Record<string, string | undefined>;
}

export async function getGallery(ctx: ApiContext) {
  const user = await verifyAuthHeader(ctx.authHeader);
  if (!user) throw unauthorizedError();

  const gallery = await readGallery();
  const sorted = [...gallery.items].sort((a, b) => a.order - b.order);
  const items = await enrichWithThumbnails(sorted);

  return {
    site: gallery.site,
    updatedAt: gallery.updatedAt,
    items,
  };
}

export async function createUploadUrl(ctx: ApiContext) {
  const user = await verifyAuthHeader(ctx.authHeader);
  if (!user) throw unauthorizedError();

  const body = parseJsonBody<{ filename: string; contentType: string }>(
    ctx.body
  );
  if (!body?.filename || !body?.contentType) {
    throw new ApiError(400, "filename and contentType are required");
  }

  const safeName = sanitizeFilename(body.filename);
  const ext = safeName.split(".").pop()?.toLowerCase() ?? "";
  const type = isVideo(ext) ? "video" : "image";
  const id = randomUUID();
  const key = `media/www.adia.club/${id}-${safeName}`;

  const { uploadUrl } = await presignedUploadUrl(key, body.contentType);

  const gallery = await readGallery();
  const maxOrder = gallery.items.reduce(
    (max, item) => Math.max(max, item.order),
    -1
  );

  const newItem: GalleryItem = {
    id,
    name: safeName,
    key,
    type,
    order: maxOrder + 1,
  };

  return { uploadUrl, item: newItem };
}

export async function deleteImage(ctx: ApiContext) {
  const user = await verifyAuthHeader(ctx.authHeader);
  if (!user) throw unauthorizedError();

  const body = parseJsonBody<{ id: string }>(ctx.body);
  const id = body?.id ?? ctx.query?.id;
  if (!id) {
    throw new ApiError(400, "id is required");
  }

  const gallery = await readGallery();
  const before = gallery.items.length;
  gallery.items = gallery.items.filter((item) => item.id !== id);

  if (gallery.items.length === before) {
    throw new ApiError(404, "Item not found");
  }

  gallery.items = gallery.items
    .sort((a, b) => a.order - b.order)
    .map((item, index) => ({ ...item, order: index }));

  await writeGallery(gallery);
  return { ok: true };
}

export async function putGallery(ctx: ApiContext) {
  const user = await verifyAuthHeader(ctx.authHeader);
  if (!user) throw unauthorizedError();

  const body = parseJsonBody<{ items: GalleryItem[] }>(ctx.body);
  if (!body?.items) {
    throw new ApiError(400, "items array is required");
  }

  const gallery = await readGallery();
  gallery.items = body.items
    .map((item, index) => ({
      id: item.id,
      name: item.name,
      key: item.key,
      type: item.type,
      order: item.order ?? index,
    }))
    .sort((a, b) => a.order - b.order);

  await writeGallery(gallery);

  const items = await enrichWithThumbnails(gallery.items);
  return { items };
}

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120);
}

function isVideo(ext: string): boolean {
  return ["mp4", "webm", "mov", "avi", "mkv"].includes(ext);
}