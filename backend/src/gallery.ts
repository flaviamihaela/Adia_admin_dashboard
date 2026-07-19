import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const s3 = new S3Client({
  region:
    process.env.S3_REGION ??
    process.env.AWS_REGION ??
    process.env.AWS_DEFAULT_REGION ??
    "eu-north-1",
});

export interface GalleryItem {
  id: string;
  name: string;
  key: string;
  type: "image" | "video";
  order: number;
  thumbnailUrl?: string;
  sourceUrl?: string;
}

export interface Gallery {
  site: string;
  items: GalleryItem[];
  updatedAt: string;
}

function bucket() {
  return process.env.S3_BUCKET!;
}

function galleryKey() {
  return process.env.GALLERY_KEY ?? "www.adia.club/gallery.json";
}

export async function readGallery(): Promise<Gallery> {
  try {
    const res = await s3.send(
      new GetObjectCommand({ Bucket: bucket(), Key: galleryKey() })
    );
    const body = await res.Body?.transformToString();
    if (!body) {
      return emptyGallery();
    }
    return JSON.parse(body) as Gallery;
  } catch (err: unknown) {
    if (isNotFound(err)) {
      return emptyGallery();
    }
    throw err;
  }
}

export async function writeGallery(gallery: Gallery): Promise<void> {
  gallery.updatedAt = new Date().toISOString();
  await s3.send(
    new PutObjectCommand({
      Bucket: bucket(),
      Key: galleryKey(),
      ContentType: "application/json",
      CacheControl: "no-store, no-cache, max-age=0, must-revalidate",
      Body: JSON.stringify(gallery, null, 2),
    })
  );
}

export async function presignedUploadUrl(
  key: string,
  contentType: string
): Promise<{ uploadUrl: string; key: string }> {
  const command = new PutObjectCommand({
    Bucket: bucket(),
    Key: key,
    ContentType: contentType,
    CacheControl: "no-store, max-age=0",
  });
  const uploadUrl = await getSignedUrl(s3, command, { expiresIn: 900 });
  return { uploadUrl, key };
}

export async function presignedGetUrl(key: string): Promise<string> {
  const command = new GetObjectCommand({
    Bucket: bucket(),
    Key: key,
    ResponseCacheControl: "no-store, no-cache, max-age=0, must-revalidate",
  });
  return getSignedUrl(s3, command, { expiresIn: 3600 });
}

export async function enrichWithThumbnails(
  items: GalleryItem[]
): Promise<GalleryItem[]> {
  return Promise.all(
    items.map(async (item) => {
      // Signing does not require an S3 read. Avoid per-item HEAD requests: they
      // add latency and previously turned transient failures into missing URLs.
      const sourceUrl = await presignedGetUrl(item.key);
      return { ...item, thumbnailUrl: sourceUrl, sourceUrl };
    })
  );
}

function emptyGallery(): Gallery {
  return {
    site: "www.adia.club",
    items: [],
    updatedAt: new Date().toISOString(),
  };
}

function isNotFound(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "name" in err &&
    (err.name === "NoSuchKey" || err.name === "NotFound")
  );
}
