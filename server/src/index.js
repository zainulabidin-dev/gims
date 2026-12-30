import { config } from './config/env.js';
import { createStore } from './store/index.js';
import { CollegeService } from './services/collegeService.js';
import { createApp } from './app.js';

const { store, mode } = await createStore({ mongoUri: config.mongoUri });
const app = createApp(new CollegeService(store), { mode, clientOrigins: config.clientOrigins });

app.listen(config.port, () => {
  const persistence =
    mode === 'mongodb'
      ? 'MongoDB persistence'
      : 'in-memory DEMO store (data resets on restart; set MONGODB_URI to persist)';
  console.log(
    `GIMS server listening on http://localhost:${config.port} (store: ${mode}, ${persistence}, demo data: ${store.demo ? 'yes' : 'no'})`,
  );
});
