import mongoose from 'mongoose';
import { env } from './env.js';


mongoose.set('strictQuery', true);

export async function connectDb() {
  await mongoose.connect(env.mongoUri, {
    autoIndex: !env.isProd,
    serverSelectionTimeoutMS: 10000,
  });
  if (env.isProd) {
    // build indexes once at boot in prod rather than on every model call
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
