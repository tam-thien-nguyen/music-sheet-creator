/** Every version since the beginning. Editing never changes an old one, so they can be kept as they are. */
export type History<T> = { past: T[]; present: T; future: T[] };

export const begin = <T>(present: T): History<T> => ({ past: [], present, future: [] });

export const record = <T>({ past, present }: History<T>, next: T): History<T> => {
  return { past: [...past, present], present: next, future: [] };
};

export const undo = <T>({ past, present, future }: History<T>): History<T> | undefined =>
  past.length ? { past: past.slice(0, -1), present: past.at(-1)!, future: [present, ...future] } : undefined;

export const redo = <T>({ past, present, future }: History<T>): History<T> | undefined =>
  future.length ? { past: [...past, present], present: future[0], future: future.slice(1) } : undefined;
