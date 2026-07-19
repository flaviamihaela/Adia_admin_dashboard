export interface GalleryItem {
  id: string;
  name: string;
  key: string;
  type: "image" | "video";
  order: number;
  thumbnailUrl?: string;
  sourceUrl?: string;
}

export interface GalleryResponse {
  site: string;
  updatedAt: string;
  items: GalleryItem[];
}

const API_URL = import.meta.env.VITE_API_URL ?? "";

async function request<T>(
  path: string,
  token: string,
  options: RequestInit = {},
  retries = 0
): Promise<T> {
  const url = `${API_URL}${path}`;
  for (let attempt = 0; ; attempt += 1) {
    let res: Response;
    try {
      res = await fetch(url, {
        ...options,
        cache: "no-store",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          ...options.headers,
        },
      });
    } catch {
      if (attempt < retries) {
        await retryDelay(attempt);
        continue;
      }
      throw new Error(
        `Cannot reach API at ${url}. Is the backend running? (npm run dev in backend/)`
      );
    }

    if (res.ok) {
      return res.json() as Promise<T>;
    }

    if (attempt < retries && isRetryableStatus(res.status)) {
      await retryDelay(attempt);
      continue;
    }

    const err = await res.json().catch(() => ({}));
    throw new Error(err.error ?? `Request failed (${res.status})`);
  }
}

export function getGallery(token: string) {
  return request<GalleryResponse>("/gallery", token, {}, 2);
}

export function updateGallery(
  token: string,
  items: GalleryItem[]
) {
  return request<{ items: GalleryItem[] }>("/gallery", token, {
    method: "PUT",
    body: JSON.stringify({ items }),
  });
}

export function deleteImage(token: string, id: string) {
  return request<{ ok: boolean }>("/image", token, {
    method: "DELETE",
    body: JSON.stringify({ id }),
  });
}

export function getUploadUrl(
  token: string,
  filename: string,
  contentType: string
) {
  return request<{ uploadUrl: string; item: GalleryItem }>(
    "/upload-url",
    token,
    {
      method: "POST",
      body: JSON.stringify({ filename, contentType }),
    }
  );
}

export async function uploadToS3(uploadUrl: string, file: File) {
  const res = await fetch(uploadUrl, {
    method: "PUT",
    body: file,
    cache: "no-store",
    headers: {
      "Content-Type": file.type,
      "Cache-Control": "no-store, max-age=0",
    },
  });
  if (!res.ok) {
    throw new Error("Upload to S3 failed");
  }
}

function isRetryableStatus(status: number) {
  return status === 408 || status === 425 || status === 429 || status >= 500;
}

function retryDelay(attempt: number) {
  return new Promise((resolve) =>
    setTimeout(resolve, 300 * 2 ** attempt + Math.random() * 150)
  );
}
