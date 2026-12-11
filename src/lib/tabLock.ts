"use client";

import { create } from "zustand";

// True while another tab of this browser is the active one: timers and cloud writes pause
export const useTabLock = create<{ locked: boolean }>(() => ({ locked: false }));
export const isTabLocked = () => useTabLock.getState().locked;
