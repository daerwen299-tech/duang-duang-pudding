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
    get persistent() { return persistent; },
    getItem(key) {
      key = String(key);
      access(storage => {
        const value = storage.getItem(key);
        if (value == null) memory.delete(key);
        else memory.set(key, value);
      });
      return memory.get(key) ?? null;
    },
    setItem(key, value, { retry = false } = {}) {
      key = String(key);
      value = String(value);
      memory.set(key, value);
      access(storage => {
        // 宿主可能静默丢写。所有写入都回读，广告解锁额外重试一次。
        for (let attempt = 0; attempt < (retry ? 2 : 1); attempt++) {
          try {
            storage.setItem(key, value);
            if (storage.getItem(key) === value && storage.persistent !== false) return;
          } catch { /* 保留内存里的新值 */ }
        }
        persistent = false;
      });
      return persistent;
    },
    removeItem(key) {
      key = String(key);
      memory.delete(key);
      access(storage => storage.removeItem(key));
    },
  };
}

export const safeLocalStorage = createSafeStorage(() => globalThis.localStorage);
