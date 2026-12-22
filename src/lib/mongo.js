import { MongoClient } from 'mongodb';

const dbName = process.env.MONGO_DB_NAME || 'animephile';

const OPTIONS = {
  maxPoolSize: 10,
  serverSelectionTimeoutMS: 8000,
};

// One client per server instance. Kept on globalThis so dev hot reloads and
// every API route bundle share it.
const store = globalThis;

function connect() {
  const uri = process.env.MONGO_CONNECTION_URL;
  if (!uri) {
    throw new Error('MONGO_CONNECTION_URL is not set');
  }
  if (!store._mongoClientPromise) {
    store._mongoClientPromise = new MongoClient(uri, OPTIONS).connect().catch((err) => {
      // Don't keep a failed connection attempt: the next request tries again.
      store._mongoClientPromise = null;
      throw err;
    });
  }
  return store._mongoClientPromise;
}

export async function getDb() {
  const client = await connect();
  return client.db(dbName);
}
