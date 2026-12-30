/** What the device refused to keep, because its storage is blocked or full. It lasts until the page is left. */
const memory = new Map<string, string>();

const attempt = <T>(action: () => T): T | undefined => {
  try {
    return action();
  } catch {
    return undefined;
  }
};

/** `localStorage` that never throws: a page goes on with what it remembers itself when nothing can be stored. */
export const deviceStorage = {
  get: (key: string): string | null => memory.get(key) ?? attempt(() => localStorage.getItem(key)) ?? null,
  set: (key: string, value: string) => {
    memory.set(key, value);
    attempt(() => {
      localStorage.setItem(key, value);
      memory.delete(key);
    });
  },
  remove: (key: string) => {
    memory.delete(key);
    attempt(() => localStorage.removeItem(key));
  },
};
