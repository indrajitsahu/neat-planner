"use client";

import { useRef, useState } from "react";
import { create } from "zustand";
import { AlarmClock, CalendarDays, Download, Paperclip, Plus, Repeat, Star, Sun, Trash2, X } from "lucide-react";
import { usePlanner } from "@/store";
import { Popover } from "@/components/Select";
import { CheckCircle, Modal, inputCls } from "@/components/ui";
import { compressImage } from "@/features/notebook/NoteImages";
import { addDays, todayISO } from "@/lib/date";
import { dueLabel, relativeTime, repeatLabel } from "@/lib/tasks";
import { ReminderPicker, reminderLabel, useItemReminder } from "@/features/reminders/Reminders";
import type { Attachment, TaskRepeat, WorkTask } from "@/lib/types";
import { cn, uid } from "@/lib/utils";
import { MAX_ATTACHMENT_BYTES, validateAttachmentFile } from "@/lib/security";
import { useTranslation } from "@/i18n";

const MAX_FILE = MAX_ATTACHMENT_BYTES; // 2 MB per file after compression keeps the synced row small


const fileSize = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);

function readAsDataURL(file: File) {
  return new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = rej;
    r.readAsDataURL(file);
  });
}

export function TaskDetailModal({ taskId, onClose }: { taskId: string | null; onClose: () => void }) {
  const task = usePlanner((s) => s.tasks.find((t) => t.id === taskId));
  return (
    <Modal open={Boolean(task)} onClose={onClose} title="Task details" width="max-w-3xl">
      {task && <TaskDetail task={task} onClose={onClose} />}
    </Modal>
  );
}

function TaskDetail({ task, onClose }: { task: WorkTask; onClose: () => void }) {
  const update = usePlanner((s) => s.updateTask);
  const toggle = usePlanner((s) => s.toggleTask);
  const askDelete = useAskDelete();
  const patch = (p: Partial<WorkTask>) => update(task.id, p);
  const steps = task.steps ?? [];
  const [step, setStep] = useState("");
  const { t } = useTranslation();

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[1.4fr_1fr] [&>*]:min-w-0">
        {/* Main */}
        <div className="space-y-3">
          <div className="flex items-center gap-3 rounded-2xl bg-track/60 p-3">
            <CheckCircle state={task.done ? "done" : "empty"} label={`Mark ${task.title}`} onClick={() => toggle(task.id)} />
            <input
              key={task.id}
              defaultValue={task.title}
              aria-label="Task title"
              onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== task.title && patch({ title: e.target.value.trim() })}
              onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
              className={cn("min-w-0 flex-1 bg-transparent text-lg font-semibold outline-none", task.done && "text-ink-faint line-through")}
            />
            <StarButton task={task} />
          </div>

          <div className="rounded-2xl bg-track/60 p-2">
            {steps.map((s) => (
              <div key={s.id} className="group flex items-center gap-2.5 rounded-xl px-1.5 py-1">
                <CheckCircle
                  size={20}
                  state={s.done ? "done" : "empty"}
                  label={`Mark step ${s.text}`}
                  onClick={() => patch({ steps: steps.map((x) => (x.id === s.id ? { ...x, done: !x.done } : x)) })}
                />
                <input
                  defaultValue={s.text}
                  aria-label="Step"
                  onBlur={(e) => {
                    const text = e.target.value.trim();
                    if (text && text !== s.text) patch({ steps: steps.map((x) => (x.id === s.id ? { ...x, text } : x)) });
                  }}
                  onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                  className={cn("min-w-0 flex-1 bg-transparent text-sm outline-none", s.done && "text-ink-faint line-through")}
                />
                <button
                  type="button"
                  aria-label={`Delete step ${s.text}`}
                  onClick={() => patch({ steps: steps.filter((x) => x.id !== s.id) })}
                  className="grid size-6 place-items-center rounded-full text-ink-faint opacity-0 hover:text-danger group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
                >
                  <X size={14} />
                </button>
              </div>
            ))}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!step.trim()) return;
                patch({ steps: [...steps, { id: uid(), text: step.trim(), done: false }] });
                setStep("");
              }}
              className="flex items-center gap-2.5 px-1.5 py-1"
            >
              <Plus size={18} className="shrink-0 text-accent" />
              <input
                value={step}
                onChange={(e) => setStep(e.target.value)}
                placeholder={steps.length ? "Next step" : "Add step"}
                aria-label="Add step"
                className="min-w-0 flex-1 bg-transparent py-1 text-sm outline-none placeholder:text-accent"
              />
            </form>
          </div>

          <textarea
            key={`${task.id}-note`}
            defaultValue={task.note}
            placeholder={t("Add note")}
            aria-label="Note"
            rows={3}
            onInput={(e) => {
              e.currentTarget.style.height = "auto";
              e.currentTarget.style.height = `${e.currentTarget.scrollHeight}px`;
            }}
            onBlur={(e) => e.target.value !== (task.note ?? "") && patch({ note: e.target.value || undefined })}
            className="block min-h-24 w-full resize-none rounded-2xl bg-track/60 p-3 text-sm outline-none placeholder:text-ink-faint"
          />
        </div>

        {/* Options */}
        <div className="space-y-3">
          <div className="rounded-2xl bg-track/60 p-1">
            <OptionRow
              icon={<Sun size={17} />}
              label={task.myDay === todayISO() ? "Added to My Day" : "Add to My Day"}
              active={task.myDay === todayISO()}
              onClick={() => task.myDay !== todayISO() && patch({ myDay: todayISO() })}
              onClear={task.myDay === todayISO() ? () => patch({ myDay: undefined }) : undefined}
            />
          </div>
          <div className="divide-y divide-line rounded-2xl bg-track/60 p-1">
            <RemindOption task={task} onPatch={patch} />
            <DueOption task={task} onPatch={patch} />
            <RepeatOption task={task} onPatch={patch} />
          </div>
          <Files task={task} onPatch={patch} />
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-line pt-3 text-xs text-ink-faint">
        {/* Demo tasks carry small ordering numbers rather than real timestamps */}
        <span>{task.createdAt > 1e12 ? `Created ${relativeTime(task.createdAt)}` : ""}</span>
        <button
          type="button"
          onClick={() => askDelete(task.id, onClose)}
          className="flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium text-danger hover:bg-danger/10"
        >
          <Trash2 size={14} /> {t("Delete task")}
        </button>
      </div>
    </div>
  );
}

// One shared confirm dialog: rows ask through this store, DeleteTaskDialog (in AppShell) answers
export const useDeleteAsk = create<{ id: string | null; after?: () => void }>(() => ({ id: null }));

export function useAskDelete() {
  const del = usePlanner((s) => s.deleteTask);
  const confirm = usePlanner((s) => s.settings.confirmBeforeDelete !== false);
  return (id: string, after?: () => void) => {
    if (!confirm) {
      del(id);
      after?.();
    } else useDeleteAsk.setState({ id, after });
  };
}

export function DeleteTaskDialog() {
  const { id, after } = useDeleteAsk();
  const task = usePlanner((s) => s.tasks.find((t) => t.id === id));
  const del = usePlanner((s) => s.deleteTask);
  const setSetting = usePlanner((s) => s.setSetting);
  const [skip, setSkip] = useState(false);
  const close = () => {
    useDeleteAsk.setState({ id: null, after: undefined });
    setSkip(false);
  };
  return (
    <Modal open={Boolean(task)} onClose={close} title="Delete this task?" width="max-w-sm">
      <p className="mb-4 break-words rounded-2xl bg-track/60 px-3 py-2.5 text-sm font-medium">{task?.title}</p>
      <label className="mb-5 flex cursor-pointer items-center gap-2.5 text-sm text-ink-soft">
        <input type="checkbox" checked={skip} onChange={(e) => setSkip(e.target.checked)} className="size-4 accent-[var(--accent)]" />
        Don&apos;t ask me again (delete directly)
      </label>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={close} className="h-10 rounded-xl px-4 text-sm font-medium text-ink-soft hover:bg-track">
          Cancel
        </button>
        <button
          type="button"
          autoFocus
          onClick={() => {
            if (skip) setSetting({ confirmBeforeDelete: false });
            if (id) del(id);
            after?.();
            close();
          }}
          className="h-10 rounded-xl bg-danger px-4 text-sm font-semibold text-white hover:opacity-90"
        >
          Delete
        </button>
      </div>
    </Modal>
  );
}

export function StarButton({ task, className }: { task: WorkTask; className?: string }) {
  const update = usePlanner((s) => s.updateTask);
  return (
    <button
      type="button"
      aria-label={task.starred ? `Unstar ${task.title}` : `Star ${task.title}`}
      aria-pressed={Boolean(task.starred)}
      onClick={() => update(task.id, { starred: !task.starred })}
      className={cn("grid size-7 shrink-0 place-items-center rounded-full hover:bg-track", task.starred ? "text-[#e0a25e]" : "text-ink-faint hover:text-ink", className)}
    >
      <Star size={16} fill={task.starred ? "currentColor" : "none"} />
    </button>
  );
}

function OptionRow({
  icon,
  label,
  active,
  onClick,
  onClear,
  buttonRef,
}: {
  icon: React.ReactNode;
  label: string;
  active?: boolean;
  onClick: () => void;
  onClear?: () => void;
  buttonRef?: React.RefObject<HTMLButtonElement | null>;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center">
      <button
        ref={buttonRef}
        type="button"
        onClick={onClick}
        className={cn("flex min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-track", active ? "text-accent" : "text-ink-soft")}
      >
        <span className="shrink-0">{icon}</span>
        <span className="truncate">{t(label)}</span>
      </button>
      {onClear && (
        <button type="button" aria-label={`Remove ${label}`} onClick={onClear} className="grid size-8 shrink-0 place-items-center rounded-full text-ink-faint hover:text-ink">
          <X size={15} />
        </button>
      )}
    </div>
  );
}

function MenuItem({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center justify-between gap-6 rounded-xl px-3 py-2 text-left hover:bg-track">
      {children}
    </button>
  );
}

type OptionProps = { task: WorkTask; onPatch: (p: Partial<WorkTask>) => void };

function RemindOption({ task }: OptionProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [k, setK] = useState(0);
  const rem = useItemReminder(task.id);
  const setItemReminder = usePlanner((s) => s.setItemReminder);
  const close = () => (setOpen(false), setK((x) => x + 1));
  return (
    <>
      <OptionRow
        buttonRef={ref}
        icon={<AlarmClock size={17} />}
        label={rem?.triggerAt ? `Remind me at ${reminderLabel(rem.triggerAt)}` : "Remind me"}
        active={Boolean(rem)}
        onClick={() => setOpen((o) => !o)}
        onClear={rem ? () => setItemReminder("work", task.id, task.title, undefined) : undefined}
      />
      <Popover open={open} anchorRef={ref} onClose={close} className="w-64">
        <ReminderPicker key={k} value={rem?.triggerAt} onPick={(at) => (setItemReminder("work", task.id, task.title, at), close())} />
      </Popover>
    </>
  );
}

function DueOption({ task, onPatch }: OptionProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState(false);
  const t = todayISO();
  const set = (d: string) => {
    onPatch({ date: d });
    setOpen(false);
  };
  const monday = addDays(t, (8 - new Date().getDay()) % 7 || 7);
  return (
    <>
      <OptionRow buttonRef={ref} icon={<CalendarDays size={17} />} label={`Due ${dueLabel(task.date)}`} active onClick={() => setOpen((o) => !o)} />
      <Popover open={open} anchorRef={ref} onClose={() => (setOpen(false), setCustom(false))} className="w-60">
        {custom ? (
          <div className="p-2">
            <input
              type="date"
              autoFocus
              defaultValue={task.date}
              aria-label="Due date"
              onChange={(e) => e.target.value && (set(e.target.value), setCustom(false))}
              className={cn(inputCls, "h-10")}
            />
          </div>
        ) : (
          <>
            <MenuItem onClick={() => set(t)}>Today</MenuItem>
            <MenuItem onClick={() => set(addDays(t, 1))}>Tomorrow</MenuItem>
            <MenuItem onClick={() => set(monday)}>Next week</MenuItem>
            <MenuItem onClick={() => setCustom(true)}>Pick a date</MenuItem>
          </>
        )}
      </Popover>
    </>
  );
}

const REPEATS: { label: string; value: TaskRepeat }[] = [
  { label: "Daily", value: { every: 1, unit: "day" } },
  { label: "Weekdays", value: { every: 1, unit: "day", weekdays: true } },
  { label: "Weekly", value: { every: 1, unit: "week" } },
  { label: "Monthly", value: { every: 1, unit: "month" } },
  { label: "Yearly", value: { every: 1, unit: "year" } },
];

function RepeatOption({ task, onPatch }: OptionProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState(false);
  const close = () => (setOpen(false), setCustom(false));
  return (
    <>
      <OptionRow
        buttonRef={ref}
        icon={<Repeat size={17} />}
        label={task.repeat ? `${repeatLabel(task.repeat)}${task.repeatUntil ? `, until ${dueLabel(task.repeatUntil)}` : ""}` : "Repeat"}
        active={Boolean(task.repeat)}
        onClick={() => setOpen((o) => !o)}
        onClear={task.repeat ? () => onPatch({ repeat: undefined, repeatUntil: undefined }) : undefined}
      />
      <Popover open={open} anchorRef={ref} onClose={close} className="w-64">
        {custom ? (
          <form
            className="space-y-2 p-2"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const every = Math.max(1, Number(f.get("every")) || 1);
              onPatch({ repeat: { every, unit: f.get("unit") as TaskRepeat["unit"] } });
              close();
            }}
          >
            <p className="px-1 text-xs text-ink-soft">Repeat every</p>
            <div className="flex gap-2">
              <input name="every" type="number" min={1} defaultValue={task.repeat?.every ?? 1} className={cn(inputCls, "h-10 w-20")} />
              <select name="unit" defaultValue={task.repeat?.unit ?? "week"} className={cn(inputCls, "h-10")}>
                <option value="day">days</option>
                <option value="week">weeks</option>
                <option value="month">months</option>
                <option value="year">years</option>
              </select>
            </div>
            <button type="submit" className="h-9 w-full rounded-xl bg-inverse text-xs font-semibold text-on-inverse">
              Save
            </button>
          </form>
        ) : (
          <>
            {REPEATS.map((r) => (
              <MenuItem key={r.label} onClick={() => (onPatch({ repeat: r.value }), close())}>
                {r.label}
              </MenuItem>
            ))}
            <MenuItem onClick={() => setCustom(true)}>Custom</MenuItem>
            {task.repeat && (
              <div className="mt-1 border-t border-line p-2">
                <label className="mb-1 block px-1 text-xs text-ink-soft">Repeat until (optional)</label>
                <input
                  type="date"
                  min={task.date}
                  defaultValue={task.repeatUntil}
                  aria-label="Repeat until"
                  onChange={(e) => onPatch({ repeatUntil: e.target.value || undefined })}
                  className={cn(inputCls, "h-10")}
                />
              </div>
            )}
          </>
        )}
      </Popover>
    </>
  );
}

function Files({ task, onPatch }: OptionProps) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const files = task.attachments ?? [];

  const add = async (list: FileList | null) => {
    setError("");
    const added: Attachment[] = [];
    for (const file of Array.from(list ?? [])) {
      try {
        validateAttachmentFile(file);
      } catch (err) {
        setError((err as Error).message);
        continue;
      }
      const isImage = file.type.startsWith("image/") && file.type !== "image/gif";
      const data = isImage ? (await compressImage(file).catch(() => null))?.src : await readAsDataURL(file);
      if (!data) continue;
      const size = Math.round((data.length - data.indexOf(",") - 1) * 0.75);
      if (size > MAX_FILE) {
        setError(`${file.name} is over 2 MB. Try a smaller file.`);
        continue;
      }
      added.push({ id: uid(), name: file.name, type: isImage ? data.slice(5, data.indexOf(";")) : file.type, size, data });
    }
    if (added.length) onPatch({ attachments: [...files, ...added] });
  };

  return (
    <div className="rounded-2xl bg-track/60 p-1">
      <OptionRow icon={<Paperclip size={17} />} label="Add file" onClick={() => input.current?.click()} />
      <input ref={input} type="file" multiple hidden accept=".pdf,.png,.jpg,.jpeg,.webp,.gif,.txt,.csv,.xlsx,.docx" onChange={(e) => (add(e.target.files), (e.target.value = ""))} />
      {error && <p className="px-3 pb-2 text-xs text-danger">{error}</p>}
      {files.map((f) => (
        <div key={f.id} className="flex items-center gap-2.5 rounded-xl px-3 py-2">
          {f.type.startsWith("image/") ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={f.data} alt="" className="size-9 shrink-0 rounded-lg object-cover" />
          ) : (
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-glass-strong text-[10px] font-bold uppercase text-ink-soft">
              {f.name.split(".").pop()?.slice(0, 4) || "file"}
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm">{f.name}</span>
            <span className="text-[11px] text-ink-faint">{fileSize(f.size)}</span>
          </span>
          <a href={f.data} download={f.name} rel="noopener noreferrer" aria-label={`Download ${f.name}`} className="grid size-7 place-items-center rounded-full text-ink-faint hover:text-ink">
            <Download size={15} />
          </a>
          <button
            type="button"
            aria-label={`Remove ${f.name}`}
            onClick={() => onPatch({ attachments: files.filter((x) => x.id !== f.id) })}
            className="grid size-7 place-items-center rounded-full text-ink-faint hover:text-danger"
          >
            <X size={15} />
          </button>
        </div>
      ))}
    </div>
  );
}
