"use client";

/* eslint-disable @next/next/no-img-element */
import { useState } from "react";
import { createBrowserSupabase } from "@/lib/supabase/browser";

/** Shrinks big phone photos to max 1600px wide JPEGs before upload (faster on mobile data). */
async function shrinkImage(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/") || file.type === "image/gif") return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await new Promise((res) => canvas.toBlob((b) => res(b ?? file), "image/jpeg", 0.82));
  } catch {
    return file;
  }
}

/**
 * Uploads files straight to private Supabase storage in the user's own folder,
 * then puts the saved paths into hidden form inputs called `name`.
 */
export function Uploader({
  bucket,
  folder,
  name,
  label,
  multiple = false,
  accept = "image/*",
  capture,
  required,
  hint,
}: {
  bucket: "driver-docs" | "inspections";
  folder: string; // must start with the user's id
  name: string;
  label: string;
  multiple?: boolean;
  accept?: string;
  capture?: boolean;
  required?: boolean;
  hint?: string;
}) {
  const [items, setItems] = useState<{ path: string; preview: string | null }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!files.length) return;
    setBusy(true);
    setError("");
    const supabase = createBrowserSupabase();
    const added: { path: string; preview: string | null }[] = [];
    for (const file of files) {
      if (file.size > 20 * 1024 * 1024) {
        setError(`${file.name} is larger than 20 MB.`);
        continue;
      }
      const isImage = file.type.startsWith("image/");
      const body = await shrinkImage(file);
      const ext = isImage ? "jpg" : (file.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "");
      const path = `${folder}/${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await supabase.storage.from(bucket).upload(path, body, {
        contentType: isImage ? "image/jpeg" : file.type || "application/octet-stream",
      });
      if (upErr) {
        setError(`Upload failed: ${upErr.message}`);
        continue;
      }
      added.push({ path, preview: isImage ? URL.createObjectURL(body) : null });
    }
    setItems((prev) => (multiple ? [...prev, ...added] : added.slice(-1)));
    setBusy(false);
  }

  return (
    <div>
      <span className="label">
        {label}
        {required && <span className="text-red-600"> *</span>}
      </span>
      <label className="flex cursor-pointer items-center justify-center rounded-lg border-2 border-dashed border-slate-300 bg-white px-4 py-5 text-sm text-slate-600 hover:border-brand-600">
        <input type="file" className="sr-only" accept={accept} multiple={multiple} onChange={onChange} {...(capture ? { capture: "environment" as const } : {})} />
        {busy ? "Uploading…" : items.length ? (multiple ? "Add more" : "Replace file") : capture ? "📷 Take or choose photo" : "Choose file"}
      </label>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
      {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
      {items.length > 0 && (
        <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-6">
          {items.map((it) => (
            <div key={it.path} className="relative aspect-square overflow-hidden rounded-md bg-slate-100 text-xs">
              {it.preview ? <img src={it.preview} alt="" className="h-full w-full object-cover" /> : <span className="flex h-full items-center justify-center p-1 text-center">✓ File uploaded</span>}
              <button type="button" aria-label="Remove" onClick={() => setItems(items.filter((x) => x.path !== it.path))} className="absolute right-0.5 top-0.5 rounded-full bg-black/60 px-1.5 text-white">
                ×
              </button>
            </div>
          ))}
        </div>
      )}
      {items.map((it) => (
        <input key={it.path} type="hidden" name={name} value={it.path} />
      ))}
      {required && !items.length && <input type="hidden" name={name} value="" />}
    </div>
  );
}
