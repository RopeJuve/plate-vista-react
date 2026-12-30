/** Longer than a tab needs, unless it is out of reach: then this one gives up, and the guest can try again. */
const MAX_WAIT_MS = 30_000;

/**
 * Runs the task once no other tab of this browser runs one of the same name, so that the second reads
 * what the first left behind. A browser without locks (or a page without HTTPS) runs it straight away.
 */
export const oneTabAtATime = async <T>(name: string, task: () => Promise<T>): Promise<T> => {
  if (!navigator.locks?.request) {
    return task();
  }
  const waiting = new AbortController();
  const giveUp = setTimeout(() => waiting.abort(), MAX_WAIT_MS);
  return navigator.locks.request(name, { signal: waiting.signal }, () => {
    clearTimeout(giveUp);
    return task();
  }) as Promise<T>;
};
