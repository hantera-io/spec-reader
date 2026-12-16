/** Finds the rendered element for a 1-based line of the source file. */
function elementForLine(root: Element, line: number): HTMLElement | null {
  const sourceView = root.querySelector(".source-view");
  if (sourceView) {
    return sourceView.querySelectorAll<HTMLElement>(".line")[line - 1] ?? null;
  }

  // Markdown blocks carry the line they start on (see markdown.ts). The last
  // one starting at or before the line is the innermost block containing it.
  let block: HTMLElement | null = null;
  for (const el of root.querySelectorAll<HTMLElement>("[data-line]")) {
    if (Number(el.dataset.line) <= line) block = el;
  }
  if (!block) return null;

  // In a fenced block, narrow down to the code line below the opening fence.
  const codeLine = line - Number(block.dataset.line) - 1;
  return block.querySelectorAll<HTMLElement>(".line")[codeLine] ?? block;
}

/** Scrolls a source line into view and briefly highlights it. */
export function revealLine(root: Element, line: number) {
  const element = elementForLine(root, line);
  if (!element) return;

  element.scrollIntoView({ block: "center" });
  const highlight = {
    backgroundColor: "var(--selection-bg)",
    outline: "2px solid var(--accent)",
  };
  element.animate(
    [
      { ...highlight, offset: 0 },
      { ...highlight, offset: 0.6 },
    ],
    2000,
  );
}
