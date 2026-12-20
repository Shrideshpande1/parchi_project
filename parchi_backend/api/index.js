import { createApp } from '../src/app.js';
import { connectDb } from '../src/config/db.js';

const app = createApp();
let ready = null;

export default async function handler(req, res) {
  if (!ready) ready = connectDb();
  await ready;
  return app(req, res);
}
