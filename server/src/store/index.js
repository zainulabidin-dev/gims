import { MemoryStore } from './memoryStore.js';
import { MongoStore } from './mongoStore.js';

/**
 * Repository factory. Uses MongoDB when MONGODB_URI is set,
 * otherwise the in-memory store so demos run with no database.
 */
export async function createStore({ mongoUri = '' } = {}) {
  if (mongoUri) {
    const store = new MongoStore(mongoUri);
    await store.init();
    return { store, mode: 'mongodb' };
  }
  const store = new MemoryStore();
  await store.init();
  return { store, mode: 'memory' };
}
