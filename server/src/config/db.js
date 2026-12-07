import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(__dirname, '../..');
const localDbPath = path.join(serverRoot, '.mongodb-data');

let memoryServer = null;
let dbState = {
  connected: false,
  mode: 'disconnected',
  dbName: 'hp_expense_tracker',
  note: '',
};

export async function connectDB() {
  const configuredUri = process.env.MONGODB_URI?.trim();

  if (configuredUri) {
    try {
      await mongoose.connect(configuredUri, {
        serverSelectionTimeoutMS: 6000,
      });
      dbState = {
        connected: true,
        mode: configuredUri.includes('mongodb+srv') ? 'atlas' : 'local',
        dbName: mongoose.connection.name || 'hp_expense_tracker',
        note: `Connected to MongoDB (${configuredUri.includes('mongodb+srv') ? 'Atlas' : 'Local'})`,
      };
      console.log(`[HP DB] Connected to MongoDB (${dbState.mode}): ${dbState.dbName}`);
      return dbState;
    } catch (err) {
      if (process.env.NODE_ENV === 'production') {
        console.error(`[HP DB] Production MONGODB_URI connection failed: ${err.message}`);
        throw err;
      }
      console.warn(`[HP DB] MONGODB_URI failed (${err.message}). Falling back to local embedded MongoDB...`);
    }
  }

  // Try persistent wiredTiger local MongoDB via mongodb-memory-server so data persists across restarts
  try {
    if (!fs.existsSync(localDbPath)) {
      fs.mkdirSync(localDbPath, { recursive: true });
    }
    memoryServer = await MongoMemoryServer.create({
      instance: {
        dbName: 'hp_expense_tracker',
        dbPath: localDbPath,
        storageEngine: 'wiredTiger',
      },
    });
    const uri = memoryServer.getUri();
    await mongoose.connect(uri, { dbName: 'hp_expense_tracker' });
    dbState = {
      connected: true,
      mode: 'embedded-persistent',
      dbName: 'hp_expense_tracker',
      note: 'Embedded MongoDB running with persistent disk storage (server/.mongodb-data)',
    };
    console.log(`[HP DB] Persistent embedded MongoDB ready at ${localDbPath}`);
    return dbState;
  } catch (err) {
    console.warn(`[HP DB] Persistent embedded MongoDB fallback triggered: ${err.message}`);
    if (memoryServer) {
      await memoryServer.stop().catch(() => {});
      memoryServer = null;
    }
  }

  // Ultimate fallback: pure in-memory MongoDB server
  memoryServer = await MongoMemoryServer.create({
    instance: { dbName: 'hp_expense_tracker' },
  });
  const memUri = memoryServer.getUri();
  await mongoose.connect(memUri, { dbName: 'hp_expense_tracker' });
  dbState = {
    connected: true,
    mode: 'embedded-memory',
    dbName: 'hp_expense_tracker',
    note: 'Embedded in-memory MongoDB running (configure MONGODB_URI in server/.env for cloud Atlas)',
  };
  console.log(`[HP DB] Embedded in-memory MongoDB ready at ${memUri}`);
  return dbState;
}

export function getDbStatus() {
  return {
    ...dbState,
    readyState: mongoose.connection.readyState,
  };
}

export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
  dbState = {
    connected: false,
    mode: 'disconnected',
    dbName: 'hp_expense_tracker',
    note: '',
  };
}
