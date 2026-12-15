import { ref, watch } from "vue";
import { readPreference, savePreference } from "./preferences";

export type Theme = "light" | "dark";

const STORAGE_KEY = "spec-reader-theme";

function initialTheme(): Theme {
  const stored = readPreference(STORAGE_KEY);
  if (stored === "light" || stored === "dark") return stored;
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

export const theme = ref<Theme>(initialTheme());

function apply(value: Theme) {
  document.documentElement.dataset.theme = value;
}

apply(theme.value);

watch(theme, (value) => {
  apply(value);
  savePreference(STORAGE_KEY, value);
});

export function toggleTheme() {
  theme.value = theme.value === "dark" ? "light" : "dark";
}
