import { InMemoryCache, type ICache } from "@auth0/auth0-react";

/** Preserve the SDK cache on reload without sharing it across independent tabs. */
export function createTabCache(): ICache {
  const prefix = "campuskit:auth:";
  let storage: Storage;
  try {
    storage = window.sessionStorage;
    storage.setItem(prefix, "test");
    storage.removeItem(prefix);
  } catch {
    return new InMemoryCache().enclosedCache;
  }
  return {
    set(key, value) {
      storage.setItem(prefix + key, JSON.stringify(value));
    },
    get<T>(key: string): T | undefined {
      const raw = storage.getItem(prefix + key);
      if (raw === null) return;
      try {
        return JSON.parse(raw) as T;
      } catch {
        storage.removeItem(prefix + key);
      }
    },
    remove(key) {
      storage.removeItem(prefix + key);
    },
    allKeys() {
      return Object.keys(storage)
        .filter((key) => key.startsWith(prefix))
        .map((key) => key.slice(prefix.length));
    },
  };
}
