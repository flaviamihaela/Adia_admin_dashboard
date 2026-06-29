import {
  GetObjectCommand,
  HeadObjectCommand,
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
  });
  const uploadUrl = await getSignedUrl(s3, command, { expiresIn: 900 });
  return { uploadUrl, key };
}

export async function presignedGetUrl(key: string): Promise<string> {
  const command = new GetObjectCommand({ Bucket: bucket(), Key: key });
  return getSignedUrl(s3, command, { expiresIn: 3600 });
}

export async function enrichWithThumbnails(
  items: GalleryItem[]
): Promise<GalleryItem[]> {
  return Promise.all(
    items.map(async (item) => {
      const thumbKey = item.key.replace(/^media\//, "thumbnails/");
      const key = (await objectExists(thumbKey)) ? thumbKey : item.key;
      if (!(await objectExists(key))) {
        return item;
      }
      const thumbnailUrl = await presignedGetUrl(key);
      return { ...item, thumbnailUrl };
    })
  );
}

async function objectExists(key: string): Promise<boolean> {
  try {
    await s3.send(new HeadObjectCommand({ Bucket: bucket(), Key: key }));
    return true;
  } catch {
    return false;
  }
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
