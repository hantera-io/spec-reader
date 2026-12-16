<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { searchFiles, type SearchResponse } from "../api";

const emit = defineEmits<{
  (event: "open", path: string, line: number | null): void;
}>();

const MIN_QUERY_LENGTH = 2;
const DEBOUNCE_MS = 150;
const shortcut = /mac/i.test(navigator.platform) ? "⌘K" : "Ctrl K";

const input = ref<HTMLInputElement | null>(null);
const list = ref<HTMLElement | null>(null);
const query = ref("");
const response = ref<SearchResponse | null>(null);
const error = ref<string | null>(null);
const active = ref(0);

const term = computed(() => query.value.trim());
const searching = computed(() => term.value.length >= MIN_QUERY_LENGTH);

// Everything that can be opened, in display order, for keyboard navigation.
const hits = computed(() =>
  (response.value?.results ?? []).flatMap((file) => [
    { path: file.path, line: null as number | null },
    ...file.matches.map((m) => ({ path: file.path, line: m.line as number | null })),
  ]),
);

function isActive(path: string, line: number | null): boolean {
  const hit = hits.value[active.value];
  return hit?.path === path && hit.line === line;
}

/** Splits text into the part before, inside and after the first match. */
function splitMatch(text: string): [string, string, string] {
  const at = text.toLowerCase().indexOf(term.value.toLowerCase());
  if (at < 0) return [text, "", ""];
  const end = at + term.value.length;
  return [text.slice(0, at), text.slice(at, end), text.slice(end)];
}

let timer: ReturnType<typeof setTimeout> | undefined;

watch(term, (value) => {
  clearTimeout(timer);
  if (!searching.value) {
    response.value = null;
    error.value = null;
    return;
  }
  timer = setTimeout(async () => {
    try {
      const result = await searchFiles(value);
      if (value !== term.value) return;
      response.value = result;
      error.value = null;
      // Start on the first matching line rather than its file heading.
      active.value = result.results[0]?.matches.length ? 1 : 0;
    } catch (e) {
      if (value === term.value) error.value = String(e);
    }
  }, DEBOUNCE_MS);
});

function open(path: string, line: number | null) {
  active.value = hits.value.findIndex((h) => h.path === path && h.line === line);
  emit("open", path, line);
}

function openActive() {
  const hit = hits.value[active.value];
  if (hit) emit("open", hit.path, hit.line);
}

async function move(delta: number) {
  const count = hits.value.length;
  if (!count) return;
  active.value = (active.value + delta + count) % count;
  await nextTick();
  list.value?.querySelector(".active")?.scrollIntoView({ block: "nearest" });
}

function clear() {
  query.value = "";
  input.value?.blur();
}

function onKeydown(event: KeyboardEvent) {
  if (
    (event.ctrlKey || event.metaKey) &&
    !event.shiftKey &&
    !event.altKey &&
    event.key.toLowerCase() === "k"
  ) {
    event.preventDefault();
    input.value?.focus();
    input.value?.select();
  }
}

onMounted(() => window.addEventListener("keydown", onKeydown));
onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKeydown);
  clearTimeout(timer);
});
</script>

<template>
  <div class="search-box">
    <input
      ref="input"
      v-model="query"
      type="search"
      placeholder="Search"
      aria-label="Search all files"
      spellcheck="false"
      autocomplete="off"
      @keydown.down.prevent="move(1)"
      @keydown.up.prevent="move(-1)"
      @keydown.enter.prevent="openActive"
      @keydown.esc.prevent="clear"
    />
    <kbd v-if="!query">{{ shortcut }}</kbd>
  </div>

  <div v-if="searching" ref="list" class="search-results">
    <div v-if="error" class="search-note">{{ error }}</div>
    <template v-else-if="response">
      <div v-if="!response.results.length" class="search-note">No matches</div>
      <div v-for="file in response.results" :key="file.path" class="search-file">
        <div
          class="search-file-name"
          :class="{ active: isActive(file.path, null) }"
          :title="file.path"
          @click="open(file.path, null)"
        >
          {{ file.path }}
        </div>
        <div
          v-for="match in file.matches"
          :key="match.line"
          class="search-match"
          :class="{ active: isActive(file.path, match.line) }"
          @click="open(file.path, match.line)"
        >
          <template v-for="(part, i) in splitMatch(match.text)" :key="i">
            <mark v-if="i === 1">{{ part }}</mark>
            <template v-else>{{ part }}</template>
          </template>
        </div>
      </div>
      <div v-if="response.truncated" class="search-note">
        Not all matches are shown. Try a more specific search.
      </div>
    </template>
  </div>
  <slot v-else />
</template>
