/**
 * Repository layer entry point.
 *
 * One interface, two implementations:
 *  - MongoStore  (src/store/mongoStore.js)  — persistent domain collections
 *    via the Mongoose models in src/models/index.js, used when MONGODB_URI
 *    is set. Legacy collections are migrated idempotently, never deleted.
 *  - MemoryStore (src/store/memoryStore.js) — labelled demo fallback with
 *    the same interface; resets on restart.
 *
 * Interface: init(), close(), list(collection, filter?), get(collection, id),
 * create(collection, item), insertMissing(collection, item),
 * update(collection, id, patch), remove(collection, id), counts(),
 * plus `mode` ('mongodb' | 'memory') and `demo` (boolean).
 */
export { createStore } from '../store/index.js';
export { MemoryStore } from '../store/memoryStore.js';
export { MongoStore } from '../store/mongoStore.js';
export { COLLECTIONS } from '../models/index.js';
