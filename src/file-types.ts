/** Non-markdown files shown as highlighted source, mapped to their Shiki language. */
const SOURCE_LANGUAGES: Record<string, string> = {
  ".json": "json",
  ".xml": "xml",
};

/** Shiki language for a source file, or null when the file is markdown. */
export function sourceLanguage(path: string): string | null {
  const extension = path.slice(path.lastIndexOf(".")).toLowerCase();
  return SOURCE_LANGUAGES[extension] ?? null;
}
