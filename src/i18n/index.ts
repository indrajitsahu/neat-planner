"use client";

import { usePlanner } from "@/store";
import { translate, type Lang } from "./translations";

export function useTranslation() {
  const lang = (usePlanner((s) => s.settings.language) ?? "en") as Lang;
  return { lang, t: (text: string) => translate(lang, text) };
}
