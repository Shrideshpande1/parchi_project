import mongoose from 'mongoose';
import { env } from './env.js';


mongoose.set('strictQuery', true);

export async function connectDb() {
  await mongoose.connect(env.mongoUri, {
    autoIndex: !env.isProd,
    serverSelectionTimeoutMS: 10000,
    // a serverless container handles one request at a time, so a big pool only
    // costs handshakes; keeping one open is what makes the next call cheap
    maxPoolSize: env.isServerless ? 5 : 10,
    minPoolSize: 0,
  });

  // "Once at boot" is a server's idea. A serverless function boots constantly,
  // and this was a createIndexes round trip per model on every cold start --
  // paid by whichever shopkeeper happened to tap first. Indexes are declared
  // in the models and only need building when they change, so it is a
  // deliberate step now: SYNC_INDEXES=1, or `npm run sync:indexes`.
  if (env.syncIndexes) {
    await Promise.all(Object.values(mongoose.models).map((m) => m.createIndexes()));
  }
  return mongoose.connection;
}

export async function disconnectDb() {
  await mongoose.connection.close();
}

/**
 * Runs `fn(session)` inside a transaction when the deployment supports them
 * (replica set / Atlas). Falls back to a plain call against a standalone mongod
 * so local development still works -- see MONGO_TRANSACTIONS in .env.
 */
export async function withTransaction(fn) {
  if (!env.useTransactions) return fn(null);

  const session = await mongoose.startSession();
  try {
    let out;
    await session.withTransaction(async () => {
      out = await fn(session);
    });
    return out;
  } finally {
    await session.endSession();
  }
}
