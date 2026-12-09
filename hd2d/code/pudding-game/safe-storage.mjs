export function createSafeStorage(getStorage) {
  const memory = new Map();
  let persistent = true;

  function access(operation) {
    if (!persistent) return;
    try {
      operation(getStorage());
    } catch {
      // sandbox 可能连存储属性都拒绝读取。此页面后续直接使用内存。
      persistent = false;
    }
  }

  return {
    getItem(key) {
      key = String(key);
      access(storage => {
        const value = storage.getItem(key);
        if (value == null) memory.delete(key);
        else memory.set(key, value);
      });
      return memory.get(key) ?? null;
    },
    setItem(key, value) {
      key = String(key);
      value = String(value);
      memory.set(key, value);
      access(storage => storage.setItem(key, value));
    },
    removeItem(key) {
      key = String(key);
      memory.delete(key);
      access(storage => storage.removeItem(key));
    },
  };
}

export const safeLocalStorage = createSafeStorage(() => globalThis.localStorage);
