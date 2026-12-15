<script setup lang="ts">
import { ref, watch } from "vue";
import { renderCode } from "../markdown";

const props = defineProps<{
  source: string;
  language: string;
}>();

const html = ref("");

watch(
  () => [props.source, props.language],
  async () => {
    html.value = await renderCode(props.source, props.language);
  },
  { immediate: true },
);
</script>

<template>
  <div class="source-view" v-html="html"></div>
</template>
