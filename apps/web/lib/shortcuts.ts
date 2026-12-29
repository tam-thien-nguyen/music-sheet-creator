import { useEffect, useRef } from "react";

export type Shortcut = "undo" | "redo" | "higher" | "lower" | "octaveUp" | "octaveDown" | "next" | "before" | "remove" | "leave";

type Press = Pick<KeyboardEvent, "key" | "shiftKey" | "ctrlKey" | "metaKey" | "altKey">;

export function shortcutOf({ key, shiftKey, ctrlKey, metaKey, altKey }: Press): Shortcut | undefined {
  if (altKey) return undefined;
  if (ctrlKey || metaKey) {
    if (key.toLowerCase() === "z") return shiftKey ? "redo" : "undo";
    return key.toLowerCase() === "y" ? "redo" : undefined;
  }
  if (key === "ArrowUp") return shiftKey ? "octaveUp" : "higher";
  if (key === "ArrowDown") return shiftKey ? "octaveDown" : "lower";
  const others: Record<string, Shortcut> = {
    ArrowRight: "next",
    ArrowLeft: "before",
    Delete: "remove",
    Backspace: "remove",
    Escape: "leave",
  };
  return others[key];
}

/** `run` says whether it had something to do. If not, the key keeps its usual meaning, such as scrolling. */
export function useShortcuts(run: (shortcut: Shortcut) => boolean) {
  const latest = useRef(run);
  useEffect(() => {
    latest.current = run;
  });
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      // Fields need these keys themselves.
      if (event.target instanceof Element && event.target.closest("input, select, textarea")) return;
      const shortcut = shortcutOf(event);
      if (shortcut && latest.current(shortcut)) event.preventDefault();
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, []);
}
