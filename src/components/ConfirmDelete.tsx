"use client";

import { useState } from "react";
import { LoaderCircle, Trash2 } from "lucide-react";
import { Modal } from "@/components/ui";

// Confirmation before anything is permanently deleted
export function ConfirmDelete({
  open,
  title,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal open={open} onClose={() => !busy && onCancel()} title={title} width="max-w-sm" overlayClassName="z-[70]">
      <div className="flex gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-danger/15 text-danger">
          <Trash2 size={18} />
        </span>
        <p className="text-sm text-ink-soft">Your data will be permanently lost. Are you sure you want to delete?</p>
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" disabled={busy} onClick={onCancel} className="h-10 rounded-full bg-track px-5 text-sm font-semibold text-ink hover:bg-track/70 disabled:opacity-60">
          Cancel
        </button>
        <button
          type="button"
          disabled={busy}
          autoFocus
          onClick={async () => {
            setBusy(true);
            try {
              await onConfirm();
            } finally {
              setBusy(false);
            }
          }}
          className="flex h-10 items-center gap-1.5 rounded-full bg-danger px-5 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-70"
        >
          {busy && <LoaderCircle size={15} className="animate-spin" />} Delete
        </button>
      </div>
    </Modal>
  );
}
