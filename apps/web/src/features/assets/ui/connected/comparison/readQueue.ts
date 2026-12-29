import { RequestFailure } from '#shared/model';
/** One shared limit for metadata, first pages and user-requested continuations. */
export function readQueue(
  deny: (failure: 'unauthorized' | 'forbidden') => void,
) {
  let active = 0;
  const waiting: Array<() => void> = [];
  return async function run<T>(
    signal: AbortSignal,
    read: () => Promise<T>,
  ): Promise<T> {
    signal.throwIfAborted();
    if (active < 2) active++;
    else
      await new Promise<void>((resolve, reject) => {
        function start() {
          signal.removeEventListener('abort', cancel);
          resolve();
        }
        function cancel() {
          waiting.splice(waiting.indexOf(start), 1);
          reject(signal.reason);
        }
        waiting.push(start);
        signal.addEventListener('abort', cancel, { once: true });
      });
    try {
      signal.throwIfAborted();
      return await read();
    } catch (error) {
      if (
        !signal.aborted &&
        error instanceof RequestFailure &&
        (error.kind === 'forbidden' || error.kind === 'unauthorized')
      )
        deny(error.kind);
      throw error;
    } finally {
      const next = waiting.shift();
      if (next) next();
      else active--;
    }
  };
}

/** In-flight metadata belongs to its remaining consumers, not the first caller. */
export function shared<T>() {
  type Entry = {
    value: Promise<T>;
    controller: AbortController;
    pending: boolean;
    users: number;
  };
  const cache = new Map<string, Entry>();
  return async (
    key: string,
    consumer: AbortSignal,
    read: (signal: AbortSignal) => Promise<T>,
  ) => {
    consumer.throwIfAborted();
    let entry = cache.get(key);
    if (!entry) {
      const controller = new AbortController();
      const value = read(controller.signal);
      const current = { value, controller, users: 0, pending: true };
      value.then(
        () => {
          current.pending = false;
          // Five assets (root plus four signals) exhaust one review.
          if (cache.size > 5) {
            for (const [prior, item] of cache) {
              if (!item.pending && !item.users) {
                cache.delete(prior);
                break;
              }
            }
          }
        },
        () => {
          if (cache.get(key) === current) cache.delete(key);
        },
      );
      cache.set(key, current);
      entry = current;
    }
    const task = entry;
    task.users++;
    function release() {
      consumer.removeEventListener('abort', release);
      if (--task.users === 0 && task.pending) {
        if (cache.get(key) === task) cache.delete(key);
        task.controller.abort();
      }
    }
    consumer.addEventListener('abort', release, { once: true });
    try {
      const result = await task.value;
      consumer.throwIfAborted();
      return result;
    } finally {
      if (!consumer.aborted) release();
    }
  };
}
