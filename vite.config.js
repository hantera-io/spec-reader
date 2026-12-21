import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import vue from "@vitejs/plugin-vue";
import { contentPlugin } from "./server/content-plugin.js";

const packageDir = dirname(fileURLToPath(import.meta.url));

export default function defineSpecReaderConfig({ target, mode, contentRoot }) {
  return {
    root: packageDir,
    configFile: false,
    resolve: {
      alias: {
        "@": resolve(packageDir, "src"),
      },
    },
    plugins: [vue(), contentPlugin({ target, mode, contentRoot })],
    // When installed from npm the app itself lives under node_modules, where Vite
    // neither scans nor discovers dependencies. Without explicit pre-bundling,
    // CommonJS packages (e.g. dayjs via mermaid) are served raw and the page stays blank.
    optimizeDeps: {
      include: [
        "vue",
        "markdown-it",
        "markdown-it-anchor",
        "shiki",
        "mermaid",
        "@mermaid-js/layout-elk",
        "panzoom",
        "@grafiq/markdown-it",
        "@grafiq/markdown-it/hydrate",
      ],
    },
    server: {
      fs: {
        allow: [packageDir, contentRoot],
      },
    },
  };
}
