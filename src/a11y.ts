const FOCUSABLE = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

export function focusableElements(root: ParentNode): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((node) => {
    if (node.hasAttribute("disabled") || node.getAttribute("aria-hidden") === "true") return false;
    if (node.tabIndex < 0) return false;
    return true;
  });
}

export function focusDialog(root: ParentNode): void {
  const preferred = root.querySelector<HTMLElement>("input.search, button, select, input");
  const first = preferred ?? focusableElements(root)[0];
  first?.focus();
}

export function dialogFocusTarget(
  alreadyOpen: boolean,
  activeId: string | null,
): { kind: "initial" } | { kind: "restore"; id: string | null } {
  if (!alreadyOpen) return { kind: "initial" };
  return { kind: "restore", id: activeId };
}

export function restoreDialogFocus(root: ParentNode, activeId: string | null): void {
  if (activeId) {
    const escaped = typeof CSS !== "undefined" && typeof CSS.escape === "function" ? CSS.escape(activeId) : activeId;
    const node = root.querySelector<HTMLElement>(`#${escaped}`);
    if (node) {
      node.focus();
      return;
    }
  }
  focusDialog(root);
}

export function trapTabKey(event: KeyboardEvent, root: ParentNode): void {
  if (event.key !== "Tab") return;
  const items = focusableElements(root);
  if (items.length === 0) {
    event.preventDefault();
    return;
  }
  const first = items[0]!;
  const last = items[items.length - 1]!;
  const active = (root as Document | Element).ownerDocument?.activeElement ?? document.activeElement;
  const inside = active instanceof Node && root instanceof Node && root.contains(active);
  if (!inside) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
    return;
  }
  if (event.shiftKey && active === first) {
    event.preventDefault();
    last.focus();
    return;
  }
  if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  }
}

export function nextRadioIndex(current: number, key: string, length: number): number | null {
  if (length <= 0) return null;
  if (key === "ArrowRight" || key === "ArrowDown") return (current + 1) % length;
  if (key === "ArrowLeft" || key === "ArrowUp") return (current - 1 + length) % length;
  if (key === "Home") return 0;
  if (key === "End") return length - 1;
  return null;
}

export function announceStatus(message: string): void {
  const region = document.querySelector("#status-live");
  if (!region) return;
  region.textContent = "";
  region.textContent = message;
}
