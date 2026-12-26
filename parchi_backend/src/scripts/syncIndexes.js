/**
 * Builds every index the models declare, then exits.
 *
 * connectDb no longer does this on boot: on a serverless deployment "boot"
 * happens many times a day and each one paid a createIndexes round trip per
 * model. Run this after changing an index, as part of a deploy.
 *
 *   npm run sync:indexes
 */
import mongoose from 'mongoose';
import { connectDb, disconnectDb } from '../config/db.js';
// side effect: every model has to be registered before they can be indexed
import '../models/index.js';

const started = Date.now();
await connectDb();
const names = Object.keys(mongoose.models);
await Promise.all(Object.values(mongoose.models).map((m) => m.createIndexes()));
console.log(`[indexes] ${names.length} models in ${Date.now() - started}ms: ${names.join(', ')}`);
await disconnectDb();
