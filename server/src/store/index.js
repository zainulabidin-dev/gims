import { MemoryStore } from './memoryStore.js';
import { MongoStore } from './mongoStore.js';

/**
 * Repository factory. Uses MongoDB (real domain models, persistent) when
 * MONGODB_URI is set, otherwise the labelled in-memory demo store so the
 * demo runs with no database. Both implement the same interface; the
 * service layer never knows which one it has.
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
