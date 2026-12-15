<script setup lang="ts">
import { ref } from "vue";
import {
  MIN_WIDTH,
  sidebarWidth,
  setSidebarWidth,
  saveSidebarWidth,
  resetSidebarWidth,
} from "../sidebar";

const KEYBOARD_STEP = 16;

const handle = ref<HTMLElement | null>(null);
const dragging = ref(false);
let startX = 0;
let startWidth = 0;

// The rendered width can be smaller than the stored one when CSS caps it in a
// narrow window, so resizing starts from what is actually on screen.
function renderedWidth(): number {
  return (
    handle.value?.previousElementSibling?.getBoundingClientRect().width ??
    sidebarWidth.value
  );
}

function onPointerDown(event: PointerEvent) {
  if (event.button !== 0) return;
  startX = event.clientX;
  startWidth = renderedWidth();
  dragging.value = true;
  handle.value?.setPointerCapture(event.pointerId);
}

function onPointerMove(event: PointerEvent) {
  if (!dragging.value || event.clientX === startX) return;
  setSidebarWidth(startWidth + event.clientX - startX);
}

// Fires after pointerup as well as when the drag is cancelled.
function onDragEnd() {
  if (!dragging.value) return;
  dragging.value = false;
  saveSidebarWidth();
}

function nudge(delta: number) {
  setSidebarWidth(renderedWidth() + delta);
  saveSidebarWidth();
}
</script>

<template>
  <div
    ref="handle"
    class="sidebar-resizer"
    :class="{ dragging }"
    role="separator"
    aria-orientation="vertical"
    aria-label="Resize sidebar"
    :aria-valuenow="sidebarWidth"
    :aria-valuemin="MIN_WIDTH"
    tabindex="0"
    title="Drag to resize, double-click to reset"
    @mousedown.prevent
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @lostpointercapture="onDragEnd"
    @dblclick="resetSidebarWidth"
    @keydown.left.prevent="nudge(-KEYBOARD_STEP)"
    @keydown.right.prevent="nudge(KEYBOARD_STEP)"
  />
</template>
