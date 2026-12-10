"use client";

import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { usePlanner } from "@/store";
import { fmt, toISO } from "@/lib/date";
import { cn } from "@/lib/utils";
import { Card, CardHeader, IconButton, RowMenu } from "@/components/ui";
import { PageEditor } from "./PageEditor";

const preview = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

export function NotebookView() {
  const pages = usePlanner((s) => s.pages);
  const addPage = usePlanner((s) => s.addPage);
  const deletePage = usePlanner((s) => s.deletePage);
  const sorted = useMemo(() => [...pages].sort((a, b) => b.updatedAt - a.updatedAt), [pages]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const active = pages.find((p) => p.id === activeId) ?? sorted[0];

  return (
    <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-[260px_1fr] [&>*]:min-w-0">
      <Card className="md:sticky md:top-24">
        <CardHeader
          title="Pages"
          action={
            <IconButton aria-label="New page" onClick={() => setActiveId(addPage())}>
              <Plus size={16} />
            </IconButton>
          }
        />
        <ul className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 md:max-h-[65vh] md:flex-col md:overflow-y-auto">
          {sorted.map((p) => {
            const isActive = p.id === active?.id;
            const text = preview(p.html);
            return (
              <li key={p.id} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveId(p.id)}
                  aria-pressed={isActive}
                  className={cn(
                    "block w-full min-w-44 rounded-2xl p-3 pr-9 text-left transition",
                    isActive ? "bg-inverse text-on-inverse" : "bg-track/60 hover:bg-track",
                  )}
                >
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-sm font-semibold">{p.title || "Untitled"}</span>
                    <span className={cn("shrink-0 text-[11px]", isActive ? "opacity-70" : "text-ink-faint")}>
                      {fmt(toISO(new Date(p.updatedAt)), { month: "short", day: "numeric" })}
                    </span>
                  </span>
                  {(text || p.drawing) && (
                    <span className={cn("mt-0.5 line-clamp-2 text-xs", isActive ? "opacity-70" : "text-ink-soft")}>
                      {text || "Drawing"}
                    </span>
                  )}
                </button>
                <div className={cn("absolute right-1.5 top-2", isActive && "[&_button]:text-on-inverse/70")}>
                  <RowMenu
                    items={[
                      {
                        label: "Delete page",
                        danger: true,
                        onClick: () => window.confirm(`Delete "${p.title || "Untitled"}"? This cannot be undone.`) && deletePage(p.id),
                      },
                    ]}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </Card>
      {active ? (
        <PageEditor key={active.id} pageId={active.id} />
      ) : (
        <Card className="grid min-h-72 place-items-center text-sm text-ink-faint">
          <button type="button" onClick={() => setActiveId(addPage())} className="hover:text-ink">
            Create your first page
          </button>
        </Card>
      )}
    </div>
  );
}
