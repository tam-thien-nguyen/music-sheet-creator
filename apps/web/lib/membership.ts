import type { ApiError, Membership } from "@music-sheet-creator/worker/protocol";
import { useEffect, useState, useSyncExternalStore } from "react";

/** What can go wrong. The sentences are in `messages`. */
export type PasswordProblem = Extract<ApiError["error"], "wrong-password" | "too-many"> | "not-ready";

/** Whether this browser has given the password. Undefined until the Worker has answered. */
let isMember: boolean | undefined;
const listeners = new Set<() => void>();

function update(next: boolean) {
  isMember = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Asks the Worker. When it does not know this browser any more, the page asks for the password again. */
export async function ask(path: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(path, init);
  if (response.status === 401) update(false);
  return response;
}

export function useMembership() {
  const known = useSyncExternalStore(subscribe, () => isMember, () => undefined);
  const [state, setState] = useState<{ isBusy: boolean; problem?: PasswordProblem }>({ isBusy: false });
  const [hasJustEntered, setJustEntered] = useState(false);

  useEffect(() => {
    // Without an answer the page does not ask for a password that nobody can check.
    void fetch("/api/login")
      .then((response) => response.json())
      .then(({ isMember = true }: Partial<Membership>) => update(isMember), () => update(true));
  }, []);

  const logIn = async (password: string) => {
    setState({ isBusy: true });
    const problem = await sendPassword(password);
    setState({ isBusy: false, problem });
    if (problem) return;
    setJustEntered(true);
    update(true);
  };

  return { ...state, isMember: known, hasJustEntered, logIn };
}

/** Returns nothing when the password is right. */
export async function sendPassword(password: string): Promise<PasswordProblem | undefined> {
  const headers = { "content-type": "application/json" };
  const body = JSON.stringify({ password });
  const response = await fetch("/api/login", { method: "POST", headers, body }).catch(() => undefined);
  if (response?.ok) return undefined;
  const { error }: Partial<ApiError> = (await response?.json().catch(() => undefined)) ?? {};
  return error === "wrong-password" || error === "too-many" ? error : "not-ready";
}
