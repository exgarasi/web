type RuntimeEntry<T> = { connectionString: string; promise: Promise<T> };

/**
 * Keeps one shared client pool per Worker isolate and connection string.
 * Concurrent requests share the in-flight initialization promise. A failed
 * initialization clears only its own entry so a later request can retry.
 */
export function createDatabaseRuntimeCache<T>(create: (connectionString: string) => Promise<T>) {
  let current: RuntimeEntry<T> | undefined;

  return async function getRuntime(connectionString: string): Promise<T> {
    if (!current || current.connectionString !== connectionString) {
      const promise = create(connectionString);
      const entry = { connectionString, promise };
      current = entry;
      void promise.catch(() => {
        if (current === entry) current = undefined;
      });
    }
    return current.promise;
  };
}
