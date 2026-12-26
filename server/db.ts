import { MongoClient, type Db } from 'mongodb';
import { ENV } from './env';

let client: MongoClient | null = null;
let dbInstance: Db | null = null;
let connectPromise: Promise<Db | null> | null = null;
let lastError = '';

export function getDbStatus(): { connected: boolean; message: string } {
  if (!ENV.MONGODB_URI) {
    return {
      connected: false,
      message: 'MONGODB_URI is not configured yet. Add your MongoDB Atlas free-tier connection string in Settings > Secrets to enable accounts and synced progress.',
    };
  }
  if (dbInstance) {
    return { connected: true, message: 'Connected to MongoDB.' };
  }
  return {
    connected: false,
    message: lastError || 'MongoDB connection is initializing.',
  };
}

function formatMongoError(err: unknown): string {
  const raw = err instanceof Error ? err.message : 'Unable to reach MongoDB server.';
  const lower = raw.toLowerCase();

  if (
    lower.includes('ssl alert number 80') ||
    lower.includes('tlsv1 alert internal error') ||
    lower.includes('replicasetnoprimary') ||
    lower.includes("isn't whitelisted")
  ) {
    return (
      'MongoDB Atlas blocked the TLS connection (SSL alert 80). ' +
      'In MongoDB Atlas, go to Security → Network Access → Add IP Address and allow 0.0.0.0/0 ' +
      '(Allow Access from Anywhere) so this cloud server can connect, then verify your cluster is active (not paused).'
    );
  }
  if (lower.includes('authentication failed') || lower.includes('bad auth')) {
    return (
      'MongoDB authentication failed. Double-check the database username and password in your ' +
      'MONGODB_URI secret (and URL-encode special characters like @, :, /, or # in the password).'
    );
  }
  if (lower.includes('querysrv') || lower.includes('enotfound')) {
    return (
      'Could not resolve your MongoDB Atlas cluster hostname. Confirm MONGODB_URI starts with ' +
      'mongodb+srv:// and matches the connection string from Atlas.'
    );
  }
  return `MongoDB connection failed: ${raw}`;
}

export async function connectDb(): Promise<Db | null> {
  if (!ENV.MONGODB_URI) {
    lastError = 'MONGODB_URI is missing.';
    return null;
  }
  if (dbInstance) return dbInstance;
  if (connectPromise) return connectPromise;

  connectPromise = (async () => {
    let nextClient: MongoClient | null = null;
    try {
      const uri = ENV.MONGODB_URI.trim();
      const hasExplicitTls = /[?&](tls|ssl)=/i.test(uri);
      nextClient = new MongoClient(uri, {
        maxPoolSize: 8,
        serverSelectionTimeoutMS: 8000,
        connectTimeoutMS: 8000,
        ...(uri.startsWith('mongodb+srv://') && !hasExplicitTls ? { tls: true } : {}),
      });
      await nextClient.connect();
      const db = nextClient.db(ENV.MONGODB_DB_NAME);

      await Promise.all([
        db.collection('users').createIndex({ email: 1 }, { unique: true }),
        db.collection('sessions').createIndex({ tokenHash: 1 }, { unique: true }),
        db.collection('sessions').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
        db.collection('lessons').createIndex({ userId: 1, createdAt: -1 }),
        db.collection('objects_3d').createIndex({ slug: 1 }, { unique: true }),
        db.collection('notebook_entries').createIndex({ userId: 1, updatedAt: -1 }),
        db.collection('practice_sessions').createIndex({ userId: 1, createdAt: -1 }),
        db.collection('jlpt_queries').createIndex({ userId: 1, createdAt: -1 }),
        db.collection('vocab_progress').createIndex({ userId: 1, wordId: 1 }, { unique: true }),
        db.collection('vocab_progress').createIndex({ userId: 1, nextReviewAt: 1 }),
        db.collection('chapter_progress').createIndex({ userId: 1, chapterId: 1 }, { unique: true }),
      ]);

      client = nextClient;
      dbInstance = db;
      lastError = '';
      return db;
    } catch (err) {
      if (nextClient) {
        await nextClient.close().catch(() => undefined);
      }
      lastError = formatMongoError(err);
      client = null;
      dbInstance = null;
      return null;
    } finally {
      connectPromise = null;
    }
  })();

  return connectPromise;
}

export async function getDb(): Promise<Db | null> {
  if (dbInstance) return dbInstance;
  return connectDb();
}

export async function closeDb(): Promise<void> {
  if (client) {
    await client.close().catch(() => undefined);
    client = null;
    dbInstance = null;
  }
}
