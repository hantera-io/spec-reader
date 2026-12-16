<script setup lang="ts">
import { ref, onMounted, computed, nextTick, provide } from "vue";
import FileTree from "./components/FileTree.vue";
import MarkdownView from "./components/MarkdownView.vue";
import SourceView from "./components/SourceView.vue";
import SidebarSearch from "./components/SidebarSearch.vue";
import SidebarResizer from "./components/SidebarResizer.vue";
import { sidebarWidth } from "./sidebar";
import { sourceLanguage } from "./file-types";
import { revealLine } from "./reveal-line";
import { theme, toggleTheme } from "./theme";
import {
  fetchConfig,
  fetchTree,
  fetchFile,
  type AppConfig,
  type TreeNode,
} from "./api";
import { createTreeExpansionStore, TREE_EXPANSION } from "./tree-state";

const config = ref<AppConfig | null>(null);
const tree = ref<TreeNode[]>([]);
const currentPath = ref<string | null>(null);
const source = ref("");
const error = ref<string | null>(null);

// Shared tree-expansion state, provided to the recursive FileTree components.
const expansion = createTreeExpansionStore();
provide(TREE_EXPANSION, expansion);

const isFolderMode = computed(() => config.value?.mode === "folder");

const language = computed(() =>
  currentPath.value ? sourceLanguage(currentPath.value) : null,
);

const fileName = computed(() => currentPath.value?.split("/").pop() ?? "");

const absolutePath = computed(() => {
  if (!config.value || !currentPath.value) return "";
  const { rootPath, pathSeparator } = config.value;
  return `${rootPath.replace(/\/$/, "")}/${currentPath.value}`.replaceAll(
    "/",
    pathSeparator,
  );
});

function firstFile(nodes: TreeNode[]): string | null {
  for (const node of nodes) {
    if (node.type === "file") return node.path;
    if (node.children) {
      const found = firstFile(node.children);
      if (found) return found;
    }
  }
  return null;
}

function decodedHash(): string {
  const hash = window.location.hash.slice(1);
  try {
    return decodeURIComponent(hash);
  } catch {
    return hash;
  }
}

function pathFromHash(): string | null {
  const hash = decodedHash();
  if (!hash) return null;
  return hash.split("@")[0] || null;
}

function anchorFromHash(): string | null {
  const hash = decodedHash();
  const at = hash.indexOf("@");
  return at >= 0 ? hash.slice(at + 1) : null;
}

// Heading to scroll to once the document being loaded has rendered.
let pendingAnchor: string | null = null;
// Source line to reveal once the file it belongs to has rendered.
let pendingLine: { path: string; line: number } | null = null;

function showLine(line: number) {
  const root = document.querySelector(".content-scroll");
  if (root) revealLine(root, line);
}

function scrollToAnchor(anchor: string | null) {
  if (anchor) {
    document.getElementById(anchor)?.scrollIntoView();
  } else {
    document.querySelector(".content-scroll")?.scrollTo({ top: 0, left: 0 });
  }
}

function onRendered(path: string) {
  if (path !== currentPath.value) return;
  if (pendingLine?.path === path) showLine(pendingLine.line);
  else if (pendingAnchor) scrollToAnchor(pendingAnchor);
  pendingLine = null;
  pendingAnchor = null;
}

async function load(path: string, anchor: string | null = null) {
  if (path === currentPath.value && !error.value) {
    scrollToAnchor(anchor);
    return;
  }

  try {
    error.value = null;
    source.value = await fetchFile(path);
    currentPath.value = path;
    pendingAnchor = anchor;
    expansion.revealPath(path);
    await nextTick();
    scrollToAnchor(null);
  } catch (e) {
    error.value = String(e);
  }
}

function navigateTo(target: string) {
  const [path, anchor] = target.split("#");
  const before = window.location.hash;
  window.location.hash = anchor ? `${path}@${anchor}` : path;
  // A changed hash is loaded by the hashchange listener.
  if (window.location.hash === before) load(path, anchorFromHash());
}

function onSelect(path: string) {
  pendingLine = null;
  navigateTo(path);
}

function openResult(path: string, line: number | null) {
  if (line === null) {
    onSelect(path);
  } else if (path === currentPath.value && !error.value) {
    showLine(line);
  } else {
    pendingLine = { path, line };
    navigateTo(path);
  }
}

async function refreshTree() {
  if (isFolderMode.value) {
    tree.value = await fetchTree();
  }
}

onMounted(async () => {
  let cfg: AppConfig;
  try {
    cfg = await fetchConfig();
    config.value = cfg;
  } catch (e) {
    error.value = String(e);
    return;
  }

  if (cfg.mode === "folder") {
    // Scope remembered tree expansion to this content root so that two
    // spec-reader instances on different folders never share state.
    expansion.init(cfg.rootPath);
    await refreshTree();
  }

  const defaultPath = cfg.file ?? firstFile(tree.value);

  window.addEventListener("hashchange", () => {
    const path = pathFromHash() ?? defaultPath;
    if (path) load(path, anchorFromHash());
  });

  const initial = pathFromHash() ?? defaultPath;
  if (initial) await load(initial, anchorFromHash());

  if (import.meta.hot) {
    import.meta.hot.on("spec-reader:change", async (data: { kind: string; path: string }) => {
      if (data.kind === "change") {
        if (data.path === currentPath.value) {
          source.value = await fetchFile(data.path);
        }
      } else {
        await refreshTree();
      }
    });
  }
});
</script>

<template>
  <div class="layout">
    <aside
      v-if="isFolderMode"
      class="sidebar"
      :style="{ width: `${sidebarWidth}px` }"
    >
      <div class="sidebar-header">
        <span class="sidebar-title">{{ config?.rootName }}</span>
      </div>
      <SidebarSearch @open="openResult">
        <div class="sidebar-tree">
          <FileTree
            :nodes="tree"
            :active-path="currentPath"
            @select="onSelect"
          />
        </div>
      </SidebarSearch>
    </aside>
    <SidebarResizer v-if="isFolderMode" />

    <main class="content">
      <header class="content-header">
        <div class="content-file">
          <div class="content-file-name">{{ fileName }}</div>
          <div class="content-file-path" :title="absolutePath">
            {{ absolutePath }}
          </div>
        </div>
        <button
          class="theme-toggle"
          :title="theme === 'dark' ? 'Switch to light' : 'Switch to dark'"
          @click="toggleTheme"
        >
          {{ theme === "dark" ? "☀" : "☾" }}
        </button>
      </header>
      <div class="content-scroll">
        <div v-if="error" class="error-state">{{ error }}</div>
        <div v-else-if="!currentPath" class="empty-state">
          No markdown, JSON or XML files found.
        </div>
        <SourceView
          v-else-if="language"
          :source="source"
          :language="language"
          @rendered="onRendered(currentPath)"
        />
        <div v-else class="content-inner">
          <MarkdownView
            :source="source"
            :base-path="currentPath"
            @navigate="navigateTo"
            @rendered="onRendered"
          />
        </div>
      </div>
    </main>
  </div>
</template>
