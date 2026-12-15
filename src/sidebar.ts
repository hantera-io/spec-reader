import { ref } from "vue";
import { readPreference, savePreference } from "./preferences";

const STORAGE_KEY = "spec-reader-sidebar-width";

const DEFAULT_WIDTH = 300;
export const MIN_WIDTH = 180;
// Keep in sync with `.sidebar { max-width }` in styles.css.
const MAX_VIEWPORT_FRACTION = 0.7;

function initialWidth(): number {
  const stored = Number(readPreference(STORAGE_KEY));
  return stored > 0 ? Math.max(MIN_WIDTH, stored) : DEFAULT_WIDTH;
}

export const sidebarWidth = ref(initialWidth());

export function setSidebarWidth(width: number) {
  const max = window.innerWidth * MAX_VIEWPORT_FRACTION;
  sidebarWidth.value = Math.round(Math.max(MIN_WIDTH, Math.min(max, width)));
}

export function saveSidebarWidth() {
  savePreference(STORAGE_KEY, String(sidebarWidth.value));
}

export function resetSidebarWidth() {
  setSidebarWidth(DEFAULT_WIDTH);
  saveSidebarWidth();
}
