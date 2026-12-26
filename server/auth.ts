import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { ObjectId, type Db } from 'mongodb';
import { getDb, getDbStatus } from './db';
import type { UserProfile } from '../src/shared/types';

export interface AuthenticatedRequest extends Request {
  user?: UserProfile;
  sessionTokenHash?: string;
}

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 32;
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days

/**
 * Formats salted scrypt hash identically for Node crypto & Python hashlib.scrypt:
 * scrypt$16384$8$1$<saltHex>$<hashHex>
 */
export function hashPassword(password: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16);
    crypto.scrypt(
      password,
      salt,
      SCRYPT_KEYLEN,
      { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P },
      (err, derivedKey) => {
        if (err) return reject(err);
        resolve(
          `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('hex')}$${derivedKey.toString('hex')}`
        );
      }
    );
  });
}

export function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  return new Promise((resolve) => {
    const parts = storedHash.split('$');
    if (parts.length !== 6 || parts[0] !== 'scrypt') return resolve(false);
    const n = Number(parts[1]);
    const r = Number(parts[2]);
    const p = Number(parts[3]);
    const saltHex = parts[4];
    const hashHex = parts[5];
    if (!n || !r || !p || !saltHex || !hashHex) return resolve(false);

    const salt = Buffer.from(saltHex, 'hex');
    const expected = Buffer.from(hashHex, 'hex');
    crypto.scrypt(password, salt, expected.length, { N: n, r, p }, (err, derived) => {
      if (err) return resolve(false);
      if (derived.length !== expected.length) return resolve(false);
      resolve(crypto.timingSafeEqual(derived, expected));
    });
  });
}

export function generateSessionToken(): { rawToken: string; tokenHash: string } {
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashSessionToken(rawToken);
  return { rawToken, tokenHash };
}

export function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export async function createSession(db: Db, userId: string): Promise<string> {
  const { rawToken, tokenHash } = generateSessionToken();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
  await db.collection('sessions').insertOne({
    tokenHash,
    userId,
    createdAt: now,
    expiresAt,
  });
  return rawToken;
}

export function mapUserDoc(doc: Record<string, unknown>): UserProfile {
  return {
    id: String(doc._id),
    email: String(doc.email || ''),
    displayName: String(doc.displayName || 'Learner'),
    jlptLevel: (doc.jlptLevel as UserProfile['jlptLevel']) || 'N5',
    track: (doc.track as UserProfile['track']) || 'daily-life',
    politenessDefault: (doc.politenessDefault as UserProfile['politenessDefault']) || 'polite',
    showFurigana: typeof doc.showFurigana === 'boolean' ? doc.showFurigana : true,
    showRomaji: typeof doc.showRomaji === 'boolean' ? doc.showRomaji : true,
    onboardingComplete: Boolean(doc.onboardingComplete),
    streakDays: typeof doc.streakDays === 'number' ? doc.streakDays : 0,
    lastStudyDate: typeof doc.lastStudyDate === 'string' ? doc.lastStudyDate : null,
    completedLessonsCount:
      typeof doc.completedLessonsCount === 'number' ? doc.completedLessonsCount : 0,
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt || ''),
  };
}

export async function resolveUserByToken(rawToken: string): Promise<{
  user: UserProfile;
  tokenHash: string;
} | null> {
  const db = await getDb();
  if (!db || !rawToken || rawToken.length < 16 || rawToken.length > 160) return null;
  const tokenHash = hashSessionToken(rawToken);
  const session = await db.collection('sessions').findOne({
    tokenHash,
    expiresAt: { $gt: new Date() },
  });
  if (!session || typeof session.userId !== 'string') return null;

  let userQuery: Record<string, unknown>;
  try {
    userQuery = { _id: new ObjectId(session.userId) };
  } catch {
    userQuery = { _id: session.userId };
  }
  const userDoc = await db.collection('users').findOne(userQuery);
  if (!userDoc) return null;
  return { user: mapUserDoc(userDoc as Record<string, unknown>), tokenHash };
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const db = await getDb();
  if (!db) {
    res.status(503).json({ error: getDbStatus().message, code: 'DB_UNAVAILABLE' });
    return;
  }
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Please sign in to access your saved Japanese studio.' });
    return;
  }
  const resolved = await resolveUserByToken(token);
  if (!resolved) {
    res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
    return;
  }
  req.user = resolved.user;
  req.sessionTokenHash = resolved.tokenHash;
  next();
}
