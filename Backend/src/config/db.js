import mongoose from 'mongoose';
import { env } from './env.js';

const READY_STATE_MAP = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

export function getDatabaseStatus() {
  if (!env.MONGODB_URI) {
    return {
      configured: false,
      state: 'unconfigured',
      host: null,
      name: null,
    };
  }

  return {
    configured: true,
    state: READY_STATE_MAP[mongoose.connection.readyState] || 'unknown',
    host: mongoose.connection.host || null,
    name: mongoose.connection.name || null,
  };
}

export async function connectDatabase() {
  if (!env.MONGODB_URI) {
    console.warn('[db] MONGODB_URI is not set. Starting without a database connection.');
    return false;
  }

  mongoose.connection.on('connected', () => {
    console.info(`[db] MongoDB Atlas connected (${mongoose.connection.name || 'default'})`);
  });

  mongoose.connection.on('error', (error) => {
    console.error('[db] MongoDB connection error:', error.message);
  });

  mongoose.connection.on('disconnected', () => {
    console.warn('[db] MongoDB disconnected');
  });

  try {
    await mongoose.connect(env.MONGODB_URI, {
      serverSelectionTimeoutMS: 8000,
    });
    return true;
  } catch (error) {
    console.error('[db] Initial MongoDB Atlas connection failed:', error.message);
    return false;
  }
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
  }
}
