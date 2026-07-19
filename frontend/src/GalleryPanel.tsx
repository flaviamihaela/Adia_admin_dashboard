import { useCallback, useEffect, useRef, useState } from "react";
import {
  deleteImage,
  getGallery,
  getUploadUrl,
  updateGallery,
  uploadToS3,
  type GalleryItem,
} from "./api";
import { useAuth } from "./auth";

export function GalleryPanel() {
  const { token } = useAuth();
  const [items, setItems] = useState<GalleryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const loadSequence = useRef(0);

  const load = useCallback(async () => {
    if (!token) return;
    const sequence = ++loadSequence.current;
    setLoading(true);
    setError(null);
    try {
      const data = await getGallery(token);
      if (sequence === loadSequence.current) {
        setItems(data.items);
      }
    } catch (e) {
      if (sequence === loadSequence.current) {
        setError(e instanceof Error ? e.message : "Failed to load gallery");
      }
    } finally {
      if (sequence === loadSequence.current) {
        setLoading(false);
      }
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleUpload(file: File) {
    if (!token) return;
    setUploading(true);
    setError(null);
    try {
      const { uploadUrl, item } = await getUploadUrl(
        token,
        file.name,
        file.type
      );
      await uploadToS3(uploadUrl, file);
      const next = [...items, item].sort((a, b) => a.order - b.order);
      const { items: updated } = await updateGallery(token, next);
      setItems(updated);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(id: string) {
    if (!token || !confirm("Remove this item from the gallery?")) return;
    setError(null);
    try {
      await deleteImage(token, id);
      setItems((prev) => prev.filter((i) => i.id !== id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Delete failed");
    }
  }

  async function persistOrder(next: GalleryItem[]) {
    if (!token) return;
    const payload = next.map((item, index) => ({ ...item, order: index }));
    try {
      const { items: updated } = await updateGallery(token, payload);
      setItems(updated);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Reorder failed");
      await load();
    }
  }

  function handleDragStart(id: string) {
    setDragId(id);
  }

  function handleDragOver(e: React.DragEvent, overId: string) {
    e.preventDefault();
    if (!dragId || dragId === overId) return;

    setItems((prev) => {
      const from = prev.findIndex((i) => i.id === dragId);
      const to = prev.findIndex((i) => i.id === overId);
      if (from < 0 || to < 0 || from === to) return prev;
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next.map((item, index) => ({ ...item, order: index }));
    });
  }

  function handleDragEnd() {
    setDragId(null);
    setItems((current) => {
      persistOrder(current);
      return current;
    });
  }

  return (
    <section className="panel">
      <header className="panel-header">
        <div>
          <h2>Gallery</h2>
          <p className="muted">www.adia.club — drag to reorder</p>
        </div>
        <div className="panel-actions">
          <input
            ref={fileRef}
            type="file"
            accept="image/*,video/*"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleUpload(file);
              e.target.value = "";
            }}
          />
          <button
            className="btn primary"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
          >
            {uploading ? "Uploading…" : "+ Upload"}
          </button>
        </div>
      </header>

      {error && (
        <div className="banner error">
          {error}
          <button className="btn ghost" onClick={load}>
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <p className="muted center">Loading gallery…</p>
      ) : items.length === 0 ? (
        <p className="muted center">No media yet. Upload an image or video.</p>
      ) : (
        <ul className="gallery-grid">
          {items.map((item) => (
            <li
              key={item.id}
              className={`gallery-card${dragId === item.id ? " dragging" : ""}`}
              onDragOver={(e) => handleDragOver(e, item.id)}
              onDrop={(e) => e.preventDefault()}
            >
              <div className="gallery-card-media">
                {item.thumbnailUrl ? (
                  item.type === "video" ? (
                    <video
                      src={item.thumbnailUrl}
                      muted
                      preload="metadata"
                    />
                  ) : (
                    <ImagePreview item={item} />
                  )
                ) : (
                  <span className="thumb-placeholder">
                    {item.type === "video" ? "▶" : "◻"}
                  </span>
                )}
              </div>

              <span className="order-badge">{item.order + 1}</span>

              <div className="gallery-card-overlay">
                <span
                  className="drag-handle"
                  title="Drag to reorder"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = "move";
                    handleDragStart(item.id);
                  }}
                  onDragEnd={handleDragEnd}
                >
                  ⠿
                </span>
                <div className="gallery-card-footer">
                  <span className="item-name" title={item.name}>
                    {item.name}
                  </span>
                  <button
                    className="btn ghost danger gallery-delete"
                    onClick={() => handleDelete(item.id)}
                    title="Remove from gallery"
                  >
                    ✕
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ImagePreview({ item }: { item: GalleryItem }) {
  const preferredUrl = item.thumbnailUrl ?? item.sourceUrl ?? null;
  const [src, setSrc] = useState(preferredUrl);
  const retryCount = useRef(0);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    retryCount.current = 0;
    setSrc(preferredUrl);
    return () => {
      if (retryTimer.current) clearTimeout(retryTimer.current);
    };
  }, [preferredUrl]);

  if (!src) {
    return <span className="thumb-placeholder">◻</span>;
  }

  return (
    <img
      src={src}
      alt={item.name}
      loading="lazy"
      draggable={false}
      onError={() => {
        if (item.sourceUrl && src !== item.sourceUrl) {
          setSrc(item.sourceUrl);
          return;
        }
        if (retryCount.current >= 2) {
          setSrc(null);
          return;
        }

        const retryUrl = item.sourceUrl ?? preferredUrl;
        const delay = 400 * 2 ** retryCount.current;
        retryCount.current += 1;
        setSrc(null);
        retryTimer.current = setTimeout(() => setSrc(retryUrl), delay);
      }}
    />
  );
}
