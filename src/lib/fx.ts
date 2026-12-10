"use client";

import { useEffect } from "react";
import { create } from "zustand";
import { usePlanner } from "@/store";
import type { Currency } from "./types";

// All stored amounts are INR. USD is a display currency converted with this rate (INR per 1 USD).
export const FALLBACK_INR_PER_USD = 92;
const CACHE_KEY = "neat-fx";
const TTL = 30 * 60 * 1000;

interface FxState {
  rate: number;
  live: boolean;
  at?: number;
}

const useFxStore = create<FxState>(() => ({ rate: FALLBACK_INR_PER_USD, live: false }));
let started = false;

function loadRate() {
  if (started) return;
  started = true;
  try {
    const cached = JSON.parse(localStorage.getItem(CACHE_KEY) ?? "null") as FxState | null;
    if (cached?.rate) useFxStore.setState({ ...cached, live: true });
    if (cached?.at && Date.now() - cached.at < TTL) return;
  } catch {
    // ignore a corrupt cache
  }
  fetch("/api/fx-rate")
    .then((r) => (r.ok ? r.json() : null))
    .then((j: { rate?: number } | null) => {
      if (!j?.rate) return;
      const next = { rate: j.rate, live: true, at: Date.now() };
      useFxStore.setState(next);
      localStorage.setItem(CACHE_KEY, JSON.stringify(next));
    })
    .catch(() => {});
}

export const formatAmount = (amount: number, currency: Currency) =>
  new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount);

const round2 = (n: number) => Math.round(n * 100) / 100;

export function useCurrency() {
  const currency = usePlanner((s) => s.settings.currency);
  const { rate, live, at } = useFxStore();
  useEffect(loadRate, []);
  const usd = currency === "USD";
  // display <-> base (INR)
  const toDisplay = (inr: number) => (usd ? round2(inr / rate) : inr);
  const toBase = (shown: number) => (usd ? round2(shown * rate) : shown);
  return {
    currency,
    rate,
    live,
    at,
    toDisplay,
    toBase,
    money: (inr: number) => formatAmount(toDisplay(inr), currency),
  };
}
