const DEFAULT_SAVE_KEY = 'ba_cha_con_save_v2';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k)
  };
}

const fallbackStorage = createMemoryStorage();

function resolveStorage(customStorage) {
  if (customStorage) return customStorage;
  if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
    return globalThis.localStorage;
  }
  return fallbackStorage;
}

export function serializeSavePayload(engineSnapshot) {
  return JSON.stringify({
    saveVersion: 2,
    savedAt: new Date().toISOString(),
    state: engineSnapshot
  });
}

export function deserializeSavePayload(rawJson) {
  if (typeof rawJson !== 'string' || rawJson.trim().length === 0) {
    throw new Error('Tệp lưu game trống.');
  }
  let parsed;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    throw new Error(`Tệp lưu game sai định dạng JSON (${err.message}).`);
  }
  if (!parsed || parsed.saveVersion !== 2 || !parsed.state || typeof parsed.state.day !== 'number') {
    throw new Error('Tệp lưu game không khớp phiên bản saveVersion=2 hoặc thiếu trường state.');
  }
  return parsed.state;
}

export function saveGame(engine, storage = null, key = DEFAULT_SAVE_KEY) {
  const store = resolveStorage(storage);
  const payload = serializeSavePayload(engine.getSnapshot());
  store.setItem(key, payload);
  return payload;
}

export function loadGame(engine, storage = null, key = DEFAULT_SAVE_KEY) {
  const store = resolveStorage(storage);
  const raw = store.getItem(key);
  if (!raw) {
    throw new Error('Chưa có bản lưu game nào trên thiết bị.');
  }
  const state = deserializeSavePayload(raw);
  return engine.loadSnapshot(state);
}

export function hasSavedGame(storage = null, key = DEFAULT_SAVE_KEY) {
  const store = resolveStorage(storage);
  return Boolean(store.getItem(key));
}
