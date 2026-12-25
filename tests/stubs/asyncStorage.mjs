// In-memory stand-in for @react-native-async-storage/async-storage used by Node tests.
const store = new Map();
const AsyncStorage = {
  getItem: async (key) => (store.has(key) ? store.get(key) : null),
  setItem: async (key, value) => void store.set(key, String(value)),
  removeItem: async (key) => void store.delete(key),
  clear: async () => void store.clear(),
  _store: store,
};
export default AsyncStorage;
