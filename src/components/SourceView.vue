<script setup lang="ts">
import { nextTick, ref, watch } from "vue";
import { renderCode } from "../markdown";

const props = defineProps<{
  source: string;
  language: string;
}>();

const emit = defineEmits<{
  (event: "rendered"): void;
}>();

const html = ref("");

watch(
  () => [props.source, props.language],
  async () => {
    html.value = await renderCode(props.source, props.language);
    await nextTick();
    emit("rendered");
  },
  { immediate: true },
);
</script>

<template>
  <div class="source-view" v-html="html"></div>
</template>
