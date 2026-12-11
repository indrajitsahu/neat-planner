"use client";

import type { RefObject } from "react";
import { Check, Trash2 } from "lucide-react";
import type { NoteImage } from "@/lib/types";
import { sanitizeUrl, validateImageFile } from "@/lib/security";
import { flash } from "@/components/Flash";
import { TransformBox } from "@/components/TransformBox";

const MAX_SIDE = 900;

// Downscale before storing so pages stay small in localStorage and the synced row
// Every image upload passes through here: unsafe types are refused (with a message) before decoding
export async function compressImage(file: File): Promise<{ src: string; ratio: number }> {
  try {
    validateImageFile(file);
  } catch (err) {
    flash((err as Error).message);
    throw err;
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, MAX_SIDE / img.naturalWidth);
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * scale);
    c.height = Math.round(img.naturalHeight * scale);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    let src = c.toDataURL("image/webp", 0.8);
    // Browsers without WebP encoding fall back to PNG, which is much larger
    if (!src.startsWith("data:image/webp")) src = c.toDataURL("image/jpeg", 0.8);
    return { src, ratio: c.height / c.width };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function NoteImages({
  images,
  paperRef,
  paperW,
  selectedId,
  onSelect,
  onChange,
}: {
  images: NoteImage[];
  paperRef: RefObject<HTMLDivElement | null>;
  paperW: number;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onChange: (images: NoteImage[]) => void;
}) {
  if (!paperW) return null;
  return (
    <div className="pointer-events-none absolute inset-0">
      {images.map((im) => (
        <TransformBox
          key={im.id}
          value={im}
          containerRef={paperRef}
          W={paperW}
          label="image"
          selected={im.id === selectedId}
          onSelect={() => onSelect(im.id)}
          onCommit={(f) => onChange(images.map((x) => (x.id === im.id ? { ...x, ...f } : x)))}
          actions={
            <>
              <button type="button" onClick={() => onSelect(null)} aria-label="Done editing image" className="grid size-8 place-items-center rounded-full bg-inverse text-on-inverse">
                <Check size={15} />
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelect(null);
                  onChange(images.filter((x) => x.id !== im.id));
                }}
                aria-label="Delete image"
                className="grid size-8 place-items-center rounded-full text-danger hover:bg-danger/10"
              >
                <Trash2 size={15} />
              </button>
            </>
          }
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={sanitizeUrl(im.src) || undefined} alt="" draggable={false} className="size-full rounded-[3px] object-fill" />
        </TransformBox>
      ))}
    </div>
  );
}

