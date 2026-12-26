import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { connectDb } from '../src/config/db.js';

// Built once per container, not per request: createApp wires the whole router
// tree and every piece of middleware, and that is pure CPU a warm invocation
// should never pay again.
const app = createApp();

let ready = null;

export default async function handler(req, res) {
  // 1 = connected, 2 = connecting. Anything else means the link went away
  // while the container stayed warm, and the cached promise is a promise to
  // nothing: queries would buffer until they time out. Reconnect instead.
  const state = mongoose.connection.readyState;
  if (!ready || (state !== 1 && state !== 2)) {
    ready = connectDb().catch((err) => {
      ready = null; // a failed connect must not be cached as success
      throw err;
    });
  }
  await ready;
  return app(req, res);
}
