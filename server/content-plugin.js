import { readFile, readdir, stat } from "node:fs/promises";
import { join, relative, resolve, sep, basename } from "node:path";
import chokidar from "chokidar";

const IGNORED_DIRS = new Set([
  "node_modules",
  ".git",
  ".svn",
  "dist",
  "bin",
  "obj",
]);

export function isSupported(name) {
  return /\.(md|json|xml)$/i.test(name);
}

function toPosix(p) {
  return p.split(sep).join("/");
}

function isInside(root, candidate) {
  const rel = relative(root, candidate);
  return rel === "" || (!rel.startsWith("..") && !resolve(rel).includes(".."));
}

async function buildTree(dir, root) {
  const entries = await readdir(dir, { withFileTypes: true });
  const nodes = [];

  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (IGNORED_DIRS.has(entry.name) || entry.name.startsWith(".")) continue;
      const childPath = join(dir, entry.name);
      const children = await buildTree(childPath, root);
      if (children.length > 0) {
        nodes.push({
          type: "dir",
          name: entry.name,
          path: toPosix(relative(root, childPath)),
          children,
        });
      }
    } else if (entry.isFile() && isSupported(entry.name)) {
      const filePath = join(dir, entry.name);
      nodes.push({
        type: "file",
        name: entry.name,
        path: toPosix(relative(root, filePath)),
      });
    }
  }

  nodes.sort((a, b) => {
    if (a.type !== b.type) return a.type === "dir" ? -1 : 1;
    const aReadme = a.name.toLowerCase() === "readme.md";
    const bReadme = b.name.toLowerCase() === "readme.md";
    if (aReadme !== bReadme) return aReadme ? -1 : 1;
    return a.name.localeCompare(b.name, undefined, { numeric: true });
  });

  return nodes;
}

const MAX_MATCHES_PER_FILE = 10;
const MAX_MATCHES = 200;
const SNIPPET_LEAD = 30;
const SNIPPET_LENGTH = 200;

function listFiles(nodes) {
  return nodes.flatMap((n) => (n.type === "dir" ? listFiles(n.children) : [n]));
}

// Cuts a line down to a snippet that has the match near its start.
function snippet(line, at) {
  const indent = line.length - line.trimStart().length;
  const start = at - indent > SNIPPET_LEAD ? at - SNIPPET_LEAD : indent;
  const text = line.slice(start, start + SNIPPET_LENGTH).trimEnd();
  return start > indent ? `…${text}` : text;
}

// Case-insensitive text search over file names and contents. Files whose name
// matches come first, otherwise the order is the same as in the tree.
async function search(root, query) {
  const needle = query.toLowerCase();
  const files = listFiles(await buildTree(root, root)).map((file) => ({
    path: file.path,
    nameMatches: file.name.toLowerCase().includes(needle),
  }));
  files.sort((a, b) => Number(b.nameMatches) - Number(a.nameMatches));

  const results = [];
  let total = 0;
  let truncated = false;

  for (const { path, nameMatches } of files) {
    if (total >= MAX_MATCHES) {
      truncated = true;
      break;
    }

    let content;
    try {
      content = await readFile(join(root, path), "utf8");
    } catch {
      continue; // Removed or unreadable since the tree was built.
    }

    const matches = [];
    for (const [index, line] of content.split(/\r?\n/).entries()) {
      const at = line.toLowerCase().indexOf(needle);
      if (at < 0) continue;
      if (matches.length === MAX_MATCHES_PER_FILE) {
        truncated = true;
        break;
      }
      matches.push({ line: index + 1, text: snippet(line, at) });
    }

    if (nameMatches || matches.length > 0) {
      results.push({ path, matches });
      total += matches.length;
    }
  }

  return { results, truncated };
}

function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  res.end(payload);
}

export function contentPlugin({ target, mode, contentRoot }) {
  const root = resolve(contentRoot);

  return {
    name: "spec-reader-content",
    configureServer(server) {
      server.middlewares.use("/api/config", (req, res) => {
        sendJson(res, 200, {
          mode,
          rootName: basename(root),
          // Absolute posix path of the content root. Used by the frontend to
          // scope persisted UI state (e.g. tree expansion) per root folder.
          rootPath: toPosix(root),
          // Lets the frontend display absolute paths in the native format.
          pathSeparator: sep,
          file: mode === "file" ? toPosix(relative(root, resolve(target))) : null,
        });
      });

      server.middlewares.use("/api/tree", async (req, res) => {
        try {
          const tree = await buildTree(root, root);
          sendJson(res, 200, { tree });
        } catch (error) {
          sendJson(res, 500, { error: String(error) });
        }
      });

      server.middlewares.use("/api/search", async (req, res) => {
        try {
          const url = new URL(req.url, "http://localhost");
          const query = (url.searchParams.get("q") ?? "").trim();
          sendJson(
            res,
            200,
            query ? await search(root, query) : { results: [], truncated: false },
          );
        } catch (error) {
          sendJson(res, 500, { error: String(error) });
        }
      });

      server.middlewares.use("/api/file", async (req, res) => {
        try {
          const url = new URL(req.url, "http://localhost");
          const rel = url.searchParams.get("path") ?? "";
          const absolute = resolve(root, rel);

          if (!isInside(root, absolute)) {
            sendJson(res, 403, { error: "Path outside of content root" });
            return;
          }

          const stats = await stat(absolute);
          if (!stats.isFile() || !isSupported(absolute)) {
            sendJson(res, 404, { error: "Not a supported file" });
            return;
          }

          const content = await readFile(absolute, "utf8");
          sendJson(res, 200, { path: toPosix(relative(root, absolute)), content });
        } catch {
          sendJson(res, 404, { error: "File not found" });
        }
      });

      const watcher = chokidar.watch(root, {
        ignored: (p) => {
          const name = basename(p);
          return IGNORED_DIRS.has(name);
        },
        ignoreInitial: true,
        depth: mode === "file" ? 0 : 20,
      });

      const notify = (event, filePath) => {
        if (!isSupported(filePath)) return;
        server.ws.send({
          type: "custom",
          event: "spec-reader:change",
          data: {
            kind: event,
            path: toPosix(relative(root, filePath)),
          },
        });
      };

      watcher.on("change", (p) => notify("change", p));
      watcher.on("add", (p) => notify("add", p));
      watcher.on("unlink", (p) => notify("unlink", p));

      server.httpServer?.on("close", () => watcher.close());
    },
  };
}
