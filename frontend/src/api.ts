export interface GalleryItem {
  id: string;
  name: string;
  key: string;
  type: "image" | "video";
  order: number;
  thumbnailUrl?: string;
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
  options: RequestInit = {}
): Promise<T> {
  const url = `${API_URL}${path}`;
  let res: Response;
  try {
    res = await fetch(url, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        ...options.headers,
      },
    });
  } catch {
    throw new Error(
      `Cannot reach API at ${url}. Is the backend running? (npm run dev in backend/)`
    );
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error ?? `Request failed (${res.status})`);
  }

  return res.json() as Promise<T>;
}

export function getGallery(token: string) {
  return request<GalleryResponse>("/gallery", token);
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
    headers: { "Content-Type": file.type },
  });
  if (!res.ok) {
    throw new Error("Upload to S3 failed");
  }
}
