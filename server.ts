import express, { type Request, type Response } from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { ObjectId } from 'mongodb';
import { z } from 'zod';
import { ENV } from './server/env';
import { connectDb, getDb, getDbStatus, closeDb } from './server/db';
import {
  createSession,
  extractBearerToken,
  hashPassword,
  hashSessionToken,
  mapUserDoc,
  requireAuth,
  resolveUserByToken,
  verifyPassword,
  type AuthenticatedRequest,
} from './server/auth';
import {
  askJlptGuide,
  coachTurnReply,
  generatePersonalizedLesson,
  generatePracticeDebrief,
  SafeBlueprintSchema,
  synthesizeDialogueSkitWav,
  synthesizeObjectBlueprint,
  synthesizeSpeechWav,
  transcribeAudio,
} from './server/gemini';
import {
  cacheGlbCandidate,
  fetchAndCacheGlb,
  resolveGlbCandidate,
} from './server/glbProxy';
import { attachLiveVoiceWebSocket } from './server/liveWs';
import { STARTER_LESSONS } from './src/shared/curriculum';
import {
  BEGINNER_CHAPTERS,
  BEGINNER_WORDS,
  WORD_BY_ID,
} from './src/shared/beginnerPath';
import {
  curatedMetaToBlueprint,
  findCuratedObject,
  normalizeObjectSlug,
} from './src/shared/objects3dManifest';
import type { Object3DBlueprint } from './src/shared/types';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '12mb' }));

// Helper to handle safe errors cleanly
function sendError(res: Response, status: number, message: string): void {
  res.status(status).json({ error: message });
}

function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// Health & Configuration Status
// ---------------------------------------------------------------------------
app.get('/api/health', async (_req: Request, res: Response) => {
  await getDb().catch(() => null);
  const dbStatus = getDbStatus();
  res.json({
    ok: true,
    dbConnected: dbStatus.connected,
    dbMessage: dbStatus.message,
    geminiConfigured: Boolean(ENV.GEMINI_API_KEY),
    polyPizzaConfigured: Boolean(ENV.POLY_PIZZA_API_KEY),
  });
});

// ---------------------------------------------------------------------------
// Auth Routes (MongoDB Atlas free tier + salted scrypt + Bearer sessions)
// ---------------------------------------------------------------------------
const RegisterSchema = z.object({
  email: z.string().trim().email().max(160),
  password: z.string().min(8).max(128),
  displayName: z.string().trim().min(1).max(60),
});

const LoginSchema = z.object({
  email: z.string().trim().email().max(160),
  password: z.string().min(1).max(128),
});

const ProfilePatchSchema = z.object({
  displayName: z.string().trim().min(1).max(60).optional(),
  jlptLevel: z.enum(['N5', 'N4', 'N3', 'N2', 'N1']).optional(),
  track: z
    .enum(['daily-life', 'social-casual', 'workplace-keigo', 'business-fluency'])
    .optional(),
  politenessDefault: z.enum(['casual', 'polite', 'keigo']).optional(),
  showFurigana: z.boolean().optional(),
  showRomaji: z.boolean().optional(),
  onboardingComplete: z.boolean().optional(),
});

app.post('/api/auth/register', async (req: Request, res: Response) => {
  const db = await getDb();
  if (!db) {
    return sendError(res, 503, getDbStatus().message);
  }
  const parsed = RegisterSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(
      res,
      400,
      'Please enter a valid email, a name, and a password of at least 8 characters.'
    );
  }

  const email = parsed.data.email.toLowerCase();
  const existing = await db.collection('users').findOne({ email });
  if (existing) {
    return sendError(res, 409, 'An account with this email already exists. Try signing in.');
  }

  try {
    const passwordHash = await hashPassword(parsed.data.password);
    const now = new Date();
    const insertResult = await db.collection('users').insertOne({
      email,
      passwordHash,
      displayName: parsed.data.displayName,
      jlptLevel: 'N5',
      track: 'daily-life',
      politenessDefault: 'polite',
      showFurigana: true,
      showRomaji: true,
      onboardingComplete: false,
      streakDays: 1,
      lastStudyDate: getTodayIsoDate(),
      completedLessonsCount: 0,
      createdAt: now,
    });

    const userId = String(insertResult.insertedId);

    // Seed compact progressive starter lessons for the new learner
    const starterDocs = STARTER_LESSONS.map((lesson) => ({
      ...lesson,
      id: `${lesson.id}_${userId.slice(-6)}`,
      userId,
      createdAt: now,
    }));
    await db.collection('lessons').insertMany(starterDocs);

    const token = await createSession(db, userId);
    const userDoc = await db.collection('users').findOne({ _id: insertResult.insertedId });
    res.status(201).json({
      token,
      user: mapUserDoc(userDoc as Record<string, unknown>),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to create account.';
    sendError(res, 500, msg);
  }
});

app.post('/api/auth/login', async (req: Request, res: Response) => {
  const db = await getDb();
  if (!db) {
    return sendError(res, 503, getDbStatus().message);
  }
  const parsed = LoginSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, 400, 'Please enter both your email and password.');
  }

  const email = parsed.data.email.toLowerCase();
  const userDoc = await db.collection('users').findOne({ email });
  if (!userDoc || typeof userDoc.passwordHash !== 'string') {
    return sendError(res, 401, 'Invalid email or password.');
  }

  const valid = await verifyPassword(parsed.data.password, userDoc.passwordHash);
  if (!valid) {
    return sendError(res, 401, 'Invalid email or password.');
  }

  const userId = String(userDoc._id);
  const token = await createSession(db, userId);
  res.json({
    token,
    user: mapUserDoc(userDoc as Record<string, unknown>),
  });
});

app.post('/api/auth/logout', async (req: Request, res: Response) => {
  const db = await getDb();
  const token = extractBearerToken(req);
  if (db && token) {
    await db.collection('sessions').deleteOne({ tokenHash: hashSessionToken(token) });
  }
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  res.json({ user: req.user });
});

app.patch('/api/auth/profile', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = ProfilePatchSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, 400, 'Invalid profile settings.');
  }
  const db = await getDb();
  if (!db || !req.user) {
    return sendError(res, 503, getDbStatus().message);
  }
  const updateFields: Record<string, unknown> = { ...parsed.data };
  let filter: Record<string, unknown>;
  try {
    filter = { _id: new ObjectId(req.user.id) };
  } catch {
    filter = { _id: req.user.id };
  }
  await db.collection('users').updateOne(filter, { $set: updateFields });
  const updated = await db.collection('users').findOne(filter);
  res.json({ user: mapUserDoc(updated as Record<string, unknown>) });
});

// ---------------------------------------------------------------------------
// Lessons Routes
// ---------------------------------------------------------------------------
app.get('/api/lessons', async (req: Request, res: Response) => {
  const token = extractBearerToken(req);
  if (!token) {
    // Allow unauthenticated visitors to preview starter lessons cleanly
    return res.json({ lessons: STARTER_LESSONS, isPreview: true });
  }
  const resolved = await resolveUserByToken(token);
  const db = await getDb();
  if (!resolved || !db) {
    return res.json({ lessons: STARTER_LESSONS, isPreview: true });
  }

  const docs = await db
    .collection('lessons')
    .find({ userId: resolved.user.id })
    .sort({ createdAt: -1 })
    .limit(50)
    .toArray();

  const lessons = docs.map((d) => ({
    ...d,
    _id: undefined,
    createdAt: d.createdAt instanceof Date ? d.createdAt.toISOString() : String(d.createdAt || ''),
  }));
  res.json({ lessons, isPreview: false });
});

const GenerateLessonSchema = z.object({
  topic: z.string().trim().min(3).max(160),
  jlptLevel: z.enum(['N5', 'N4', 'N3', 'N2', 'N1']),
  track: z.enum(['daily-life', 'social-casual', 'workplace-keigo', 'business-fluency']),
  politeness: z.enum(['casual', 'polite', 'keigo']).default('polite'),
});

app.post('/api/lessons/generate', async (req: Request, res: Response) => {
  const parsed = GenerateLessonSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, 400, 'Please enter a lesson topic (at least 3 characters).');
  }
  const token = extractBearerToken(req);
  const resolved = token ? await resolveUserByToken(token) : null;
  const db = await getDb();

  try {
    const lesson = await generatePersonalizedLesson({
      topic: parsed.data.topic,
      jlptLevel: parsed.data.jlptLevel,
      track: parsed.data.track,
      politeness: parsed.data.politeness,
      userId: resolved?.user.id || 'guest',
    });

    if (resolved && db) {
      await db.collection('lessons').insertOne({
        ...lesson,
        createdAt: new Date(lesson.createdAt),
      });
    }
    res.status(201).json({ lesson, saved: Boolean(resolved && db) });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to generate lesson right now.';
    sendError(res, 502, msg);
  }
});

app.patch(
  '/api/lessons/:id/complete',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const lessonId = String(req.params.id || '');
    const completed = Boolean(req.body?.completed);
    const db = await getDb();
    if (!db || !req.user) {
      return sendError(res, 503, getDbStatus().message);
    }

    const result = await db
      .collection('lessons')
      .findOneAndUpdate(
        { id: lessonId, userId: req.user.id },
        { $set: { completed } },
        { returnDocument: 'after' }
      );
    if (!result) {
      return sendError(res, 404, 'Lesson not found.');
    }

    // Recompute completed count + update streak cleanly
    const completedCount = await db
      .collection('lessons')
      .countDocuments({ userId: req.user.id, completed: true });

    const today = getTodayIsoDate();
    const userUpdate: Record<string, unknown> = {
      completedLessonsCount: completedCount,
    };
    if (completed && req.user.lastStudyDate !== today) {
      const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
      userUpdate.streakDays =
        req.user.lastStudyDate === yesterday ? req.user.streakDays + 1 : Math.max(1, req.user.streakDays + 1);
      userUpdate.lastStudyDate = today;
    }

    let userFilter: Record<string, unknown>;
    try {
      userFilter = { _id: new ObjectId(req.user.id) };
    } catch {
      userFilter = { _id: req.user.id };
    }
    await db.collection('users').updateOne(userFilter, { $set: userUpdate });
    const updatedUserDoc = await db.collection('users').findOne(userFilter);

    res.json({
      lesson: { ...result, _id: undefined },
      user: mapUserDoc(updatedUserDoc as Record<string, unknown>),
    });
  }
);

// ---------------------------------------------------------------------------
// 4-Tier Dynamic 3D Object Engine (GLB Proxy + Curated + AI Blueprints)
// ---------------------------------------------------------------------------
app.get('/api/objects/glb/:slug', async (req: Request, res: Response) => {
  const slug = normalizeObjectSlug(String(req.params.slug || ''));
  if (!slug) {
    return sendError(res, 400, 'Invalid object key.');
  }
  const entry = await fetchAndCacheGlb(slug);
  if (!entry) {
    return sendError(res, 404, 'No verified open-license GLB cached for this object.');
  }
  res.setHeader('Content-Type', entry.contentType);
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.send(entry.buffer);
});

app.get('/api/objects/:slug', async (req: Request, res: Response) => {
  const rawSlug = String(req.params.slug || '');
  const slug = normalizeObjectSlug(rawSlug);
  const hintName = String(req.query.name || rawSlug).trim().slice(0, 80);

  if (!slug) {
    return sendError(res, 400, 'Invalid object identifier.');
  }

  // Tier 1 check: open-license CC0 GLB resolver (automatic, zero upload!)
  const curated = findCuratedObject(slug) || findCuratedObject(hintName);
  const glbCandidate = await resolveGlbCandidate(
    curated?.slug || slug,
    curated?.objectName || hintName
  );

  if (glbCandidate) {
    cacheGlbCandidate(curated?.slug || slug, glbCandidate);
  }

  // Tier 2: Instant hand-crafted multi-part Japanese cultural library
  if (curated) {
    const bp = curatedMetaToBlueprint(curated);
    if (glbCandidate) {
      bp.sourceTier = 'glb_cc0';
      bp.glbUrl = `/api/objects/glb/${curated.slug}`;
      bp.glbAuthor = glbCandidate.author;
      bp.glbLicense = glbCandidate.license;
      bp.glbSourceUrl = glbCandidate.sourceUrl;
    }
    return res.json({ object: bp });
  }

  // Tier 3A: Shared MongoDB `objects_3d` cache (~2–4 KB compact blueprints)
  const db = await getDb();
  if (db) {
    const cached = await db.collection('objects_3d').findOne({ slug });
    if (cached) {
      const check = SafeBlueprintSchema.safeParse(cached);
      if (check.success) {
        await db.collection('objects_3d').updateOne({ slug }, { $inc: { hits: 1 } }).catch(() => undefined);
        const bp: Object3DBlueprint = {
          slug,
          ...check.data,
          sourceTier: glbCandidate ? 'glb_cc0' : 'ai_synthesized',
          ...(glbCandidate
            ? {
                glbUrl: `/api/objects/glb/${slug}`,
                glbAuthor: glbCandidate.author,
                glbLicense: glbCandidate.license,
                glbSourceUrl: glbCandidate.sourceUrl,
              }
            : {}),
        };
        return res.json({ object: bp });
      }
    }
  }

  // Tier 3B: Live AI JSON Blueprint Synthesis via Gemini
  if (ENV.GEMINI_API_KEY) {
    try {
      const bp = await synthesizeObjectBlueprint(slug, hintName);
      if (glbCandidate) {
        bp.sourceTier = 'glb_cc0';
        bp.glbUrl = `/api/objects/glb/${slug}`;
        bp.glbAuthor = glbCandidate.author;
        bp.glbLicense = glbCandidate.license;
        bp.glbSourceUrl = glbCandidate.sourceUrl;
      }
      if (db) {
        await db
          .collection('objects_3d')
          .updateOne(
            { slug },
            {
              $setOnInsert: {
                ...bp,
                hits: 1,
                createdAt: new Date(),
              },
            },
            { upsert: true }
          )
          .catch(() => undefined);
      }
      return res.json({ object: bp });
    } catch {
      // Gracefully fall through to Tier 4 wooden ema plaque
    }
  }

  // Tier 4: Always-safe wooden Ema / Kanji plaque fallback
  const fallback: Object3DBlueprint = {
    slug,
    objectName: hintName,
    japaneseLabel: String(req.query.jp || hintName).slice(0, 30),
    reading: String(req.query.reading || '').slice(0, 40),
    romaji: String(req.query.romaji || '').slice(0, 50),
    meaning: String(req.query.meaning || hintName).slice(0, 140),
    culturalNote:
      'Practice naming this object aloud in natural polite Japanese before adding it to your notebook.',
    etiquetteTip: String(
      req.query.etiquette || 'Use 「これは〜ですか？」 to ask naturally about unfamiliar items.'
    ).slice(0, 260),
    sourceTier: glbCandidate ? 'glb_cc0' : 'plaque',
    ...(glbCandidate
      ? {
          glbUrl: `/api/objects/glb/${slug}`,
          glbAuthor: glbCandidate.author,
          glbLicense: glbCandidate.license,
          glbSourceUrl: glbCandidate.sourceUrl,
        }
      : {}),
    parts: [],
    hotspots: [],
  };
  return res.json({ object: fallback });
});

// ---------------------------------------------------------------------------
// Notebook Routes (Owner-Scoped MongoDB Atlas CRUD)
// ---------------------------------------------------------------------------
const NotebookCreateSchema = z.object({
  category: z.enum(['vocabulary', 'nuance', 'grammar', 'object', 'jlpt']),
  japanese: z.string().trim().min(1).max(200),
  reading: z.string().trim().max(200).default(''),
  romaji: z.string().trim().max(240).default(''),
  meaning: z.string().trim().min(1).max(500),
  register: z.enum(['casual', 'polite', 'keigo']).default('polite'),
  culturalTip: z.string().trim().max(800).default(''),
  exampleSentence: z.string().trim().max(400).optional(),
  objectSlug: z.string().trim().max(60).optional(),
  sourceLabel: z.string().trim().max(120).optional(),
});

app.get('/api/notebook', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const db = await getDb();
  if (!db || !req.user) return sendError(res, 503, getDbStatus().message);

  const docs = await db
    .collection('notebook_entries')
    .find({ userId: req.user.id })
    .sort({ updatedAt: -1 })
    .limit(120)
    .toArray();

  res.json({
    entries: docs.map((d) => ({
      ...d,
      _id: undefined,
      updatedAt: d.updatedAt instanceof Date ? d.updatedAt.toISOString() : String(d.updatedAt || ''),
    })),
  });
});

app.post('/api/notebook', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const db = await getDb();
  if (!db || !req.user) return sendError(res, 503, getDbStatus().message);

  const parsed = NotebookCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, 400, 'Please provide valid note details.');
  }

  const now = new Date();
  const entry = {
    id: `note_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    userId: req.user.id,
    ...parsed.data,
    mastery: 'learning' as const,
    updatedAt: now,
  };
  await db.collection('notebook_entries').insertOne(entry);
  res.status(201).json({ entry: { ...entry, updatedAt: now.toISOString() } });
});

app.patch(
  '/api/notebook/:id',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const db = await getDb();
    if (!db || !req.user) return sendError(res, 503, getDbStatus().message);

    const parsed = z
      .object({ mastery: z.enum(['learning', 'practiced', 'mastered']) })
      .safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'Invalid mastery status.');

    const updated = await db
      .collection('notebook_entries')
      .findOneAndUpdate(
        { id: String(req.params.id), userId: req.user.id },
        { $set: { mastery: parsed.data.mastery, updatedAt: new Date() } },
        { returnDocument: 'after' }
      );
    if (!updated) return sendError(res, 404, 'Notebook entry not found.');
    res.json({
      entry: {
        ...updated,
        _id: undefined,
        updatedAt:
          updated.updatedAt instanceof Date
            ? updated.updatedAt.toISOString()
            : String(updated.updatedAt || ''),
      },
    });
  }
);

app.delete(
  '/api/notebook/:id',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const db = await getDb();
    if (!db || !req.user) return sendError(res, 503, getDbStatus().message);

    const deleted = await db
      .collection('notebook_entries')
      .deleteOne({ id: String(req.params.id), userId: req.user.id });
    if (!deleted.deletedCount) return sendError(res, 404, 'Notebook entry not found.');
    res.json({ ok: true });
  }
);

// ---------------------------------------------------------------------------
// JLPT Live Web Search Routes (Google Search Grounding + Citations)
// ---------------------------------------------------------------------------
const JlptSearchSchema = z.object({
  question: z.string().trim().min(4).max(300),
  jlptLevel: z.enum(['all', 'N5', 'N4', 'N3', 'N2', 'N1']).default('all'),
  region: z.string().trim().max(80).default('Global'),
});

app.get('/api/jlpt/history', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const db = await getDb();
  if (!db || !req.user) return sendError(res, 503, getDbStatus().message);

  const docs = await db
    .collection('jlpt_queries')
    .find({ userId: req.user.id })
    .sort({ createdAt: -1 })
    .limit(20)
    .toArray();

  res.json({
    queries: docs.map((d) => ({
      ...d,
      _id: undefined,
      createdAt: d.createdAt instanceof Date ? d.createdAt.toISOString() : String(d.createdAt || ''),
    })),
  });
});

app.post('/api/jlpt/search', async (req: Request, res: Response) => {
  const parsed = JlptSearchSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, 400, 'Please enter a JLPT question (at least 4 characters).');
  }

  try {
    const { answer, sources } = await askJlptGuide(parsed.data);
    const now = new Date();
    const record = {
      id: `jlpt_${Date.now()}`,
      question: parsed.data.question,
      jlptLevel: parsed.data.jlptLevel,
      region: parsed.data.region,
      answer,
      sources,
      createdAt: now.toISOString(),
    };

    const token = extractBearerToken(req);
    const resolved = token ? await resolveUserByToken(token) : null;
    const db = await getDb();
    if (resolved && db) {
      await db.collection('jlpt_queries').insertOne({
        ...record,
        userId: resolved.user.id,
        createdAt: now,
      });
    }

    res.json({ result: record, saved: Boolean(resolved && db) });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to complete grounded JLPT search.';
    sendError(res, 502, msg);
  }
});

// ---------------------------------------------------------------------------
// Voice, Audio TTS & Speaking Practice Debrief Routes
// ---------------------------------------------------------------------------
app.post('/api/voice/tts', async (req: Request, res: Response) => {
  const parsed = z
    .object({
      text: z.string().trim().min(1).max(600),
      pace: z.enum(['slow', 'natural', 'native']).default('natural'),
      voice: z.enum(['Kore', 'Puck', 'Zephyr', 'Charon', 'Fenrir']).default('Kore'),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, 400, 'Please provide Japanese text to speak.');
  }
  try {
    const audio = await synthesizeSpeechWav(parsed.data);
    res.json(audio);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Audio synthesis failed.';
    sendError(res, 502, msg);
  }
});

app.post('/api/voice/dialogue-tts', async (req: Request, res: Response) => {
  const parsed = z
    .object({
      lines: z
        .array(
          z.object({
            speaker: z.enum(['Learner', 'Partner']),
            text: z.string().trim().min(1).max(240),
          })
        )
        .min(1)
        .max(6),
    })
    .safeParse(req.body);
  if (!parsed.success) return sendError(res, 400, 'Invalid dialogue lines.');
  try {
    const audio = await synthesizeDialogueSkitWav(parsed.data.lines);
    res.json(audio);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Dialogue synthesis failed.';
    sendError(res, 502, msg);
  }
});

app.post('/api/voice/turn', async (req: Request, res: Response) => {
  const parsed = z
    .object({
      audioBase64: z.string().min(10).max(10_000_000).optional(),
      mimeType: z.string().max(80).default('audio/webm'),
      textInput: z.string().trim().min(1).max(500).optional(),
      scenarioRole: z.string().trim().min(1).max(500),
      scenarioTitle: z.string().trim().min(1).max(120),
      jlptLevel: z.enum(['N5', 'N4', 'N3', 'N2', 'N1']).default('N5'),
      register: z.enum(['casual', 'polite', 'keigo']).default('polite'),
      pace: z.enum(['slow', 'natural', 'native']).default('natural'),
      history: z
        .array(
          z.object({
            role: z.enum(['user', 'sensei']),
            japanese: z.string().max(400),
          })
        )
        .max(12)
        .default([]),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    return sendError(res, 400, 'Please record your voice or type a response.');
  }

  try {
    let userTranscript = parsed.data.textInput || '';
    if (parsed.data.audioBase64) {
      userTranscript = await transcribeAudio(parsed.data.audioBase64, parsed.data.mimeType);
    }
    if (!userTranscript) {
      return sendError(res, 422, 'Could not hear any speech. Try speaking closer to the mic.');
    }

    const coaching = await coachTurnReply({
      userSpoken: userTranscript,
      scenarioRole: parsed.data.scenarioRole,
      scenarioTitle: parsed.data.scenarioTitle,
      jlptLevel: parsed.data.jlptLevel,
      targetRegister: parsed.data.register,
      pace: parsed.data.pace,
      history: parsed.data.history,
    });

    // Generate natural Japanese WAV reply
    let replyAudioBase64: string | undefined;
    let replyAudioMime: string | undefined;
    try {
      const tts = await synthesizeSpeechWav({
        text: coaching.replyJapanese,
        pace: parsed.data.pace,
        voice: 'Puck',
      });
      replyAudioBase64 = tts.data;
      replyAudioMime = tts.mimeType;
    } catch {
      // Return coaching text even if TTS briefly fails
    }

    res.json({
      userTranscript,
      coaching: {
        ...coaching,
        replyAudioBase64,
        replyAudioMime,
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to process speaking turn.';
    sendError(res, 502, msg);
  }
});

app.get('/api/practice', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const db = await getDb();
  if (!db || !req.user) return sendError(res, 503, getDbStatus().message);

  const docs = await db
    .collection('practice_sessions')
    .find({ userId: req.user.id })
    .sort({ createdAt: -1 })
    .limit(25)
    .toArray();

  res.json({
    sessions: docs.map((d) => ({
      ...d,
      _id: undefined,
      createdAt: d.createdAt instanceof Date ? d.createdAt.toISOString() : String(d.createdAt || ''),
    })),
  });
});

app.post('/api/practice/save', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const db = await getDb();
  if (!db || !req.user) return sendError(res, 503, getDbStatus().message);

  const parsed = z
    .object({
      mode: z.enum(['live', 'turn']),
      scenarioId: z.string().trim().max(80),
      scenarioTitle: z.string().trim().max(120),
      jlptLevel: z.enum(['N5', 'N4', 'N3', 'N2', 'N1']),
      durationSeconds: z.number().finite().min(0).max(7200).default(0),
      transcript: z
        .array(
          z.object({
            role: z.enum(['user', 'sensei']),
            japanese: z.string().max(500),
            romaji: z.string().max(500).optional(),
            english: z.string().max(500).optional(),
            timestamp: z.string().max(40),
          })
        )
        .min(1)
        .max(40),
    })
    .safeParse(req.body);

  if (!parsed.success) return sendError(res, 400, 'Invalid speaking session payload.');

  try {
    const summary = await generatePracticeDebrief({
      scenarioTitle: parsed.data.scenarioTitle,
      jlptLevel: parsed.data.jlptLevel,
      transcript: parsed.data.transcript.map((t) => ({ role: t.role, japanese: t.japanese })),
    });

    const now = new Date();
    const record = {
      id: `prac_${Date.now()}`,
      userId: req.user.id,
      ...parsed.data,
      summary,
      createdAt: now,
    };
    await db.collection('practice_sessions').insertOne(record);
    res.status(201).json({
      session: { ...record, createdAt: now.toISOString() },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to save session debrief.';
    sendError(res, 502, msg);
  }
});

// ---------------------------------------------------------------------------
// Beginner Guided Vocabulary Path & Spaced-Repetition Routes (MongoDB)
// ---------------------------------------------------------------------------
app.get('/api/vocab/curriculum', (_req: Request, res: Response) => {
  res.json({ chapters: BEGINNER_CHAPTERS, words: BEGINNER_WORDS });
});

app.get('/api/vocab/progress', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const db = await getDb();
  if (!db || !req.user) return sendError(res, 503, getDbStatus().message);

  const userId = req.user.id;
  const today = getTodayIsoDate();
  const now = new Date();

  let [chapterDocs, wordDocs, userDoc] = await Promise.all([
    db.collection('chapter_progress').find({ userId }).toArray(),
    db.collection('vocab_progress').find({ userId }).toArray(),
    db.collection('users').findOne(
      ((): Record<string, unknown> => {
        try {
          return { _id: new ObjectId(userId) };
        } catch {
          return { _id: userId };
        }
      })()
    ),
  ]);

  // Seed Chapter 1 as unlocked for brand-new accounts
  if (chapterDocs.length === 0) {
    const firstChapter = BEGINNER_CHAPTERS[0];
    const seedChapters = BEGINNER_CHAPTERS.map((ch, idx) => ({
      userId,
      chapterId: ch.id,
      completedSteps: [] as string[],
      bestQuizScore: 0,
      unlocked: idx === 0,
      completedAt: null as Date | null,
    }));
    await db.collection('chapter_progress').insertMany(seedChapters).catch(() => undefined);
    chapterDocs = await db.collection('chapter_progress').find({ userId }).toArray();

    // Seed Chapter 1 Step 1.1 words into Today's 5 queue so day-1 cards are ready
    if (firstChapter && firstChapter.steps[0] && wordDocs.length === 0) {
      const seedWords = firstChapter.steps[0].wordIds.map((wordId) => ({
        userId,
        wordId,
        chapterId: firstChapter.id,
        mastery: 'learning',
        intervalDays: 0,
        easeCount: 0,
        nextReviewAt: now,
        lastReviewedAt: now,
      }));
      await db.collection('vocab_progress').insertMany(seedWords).catch(() => undefined);
      wordDocs = await db.collection('vocab_progress').find({ userId }).toArray();
    }
  }

  const chapterMap = new Map(chapterDocs.map((d) => [String(d.chapterId), d]));
  const chapters = BEGINNER_CHAPTERS.map((ch, idx) => {
    const doc = chapterMap.get(ch.id);
    return {
      chapterId: ch.id,
      completedSteps: Array.isArray(doc?.completedSteps) ? doc.completedSteps : [],
      bestQuizScore: typeof doc?.bestQuizScore === 'number' ? doc.bestQuizScore : 0,
      unlocked: doc ? Boolean(doc.unlocked) : idx === 0,
      completedAt: doc?.completedAt instanceof Date ? doc.completedAt.toISOString() : null,
    };
  });

  const words = wordDocs.map((d) => ({
    wordId: String(d.wordId),
    chapterId: String(d.chapterId),
    mastery: (d.mastery as 'learning' | 'practiced' | 'mastered') || 'learning',
    intervalDays: Number(d.intervalDays || 0),
    easeCount: Number(d.easeCount || 0),
    nextReviewAt:
      d.nextReviewAt instanceof Date ? d.nextReviewAt.toISOString() : now.toISOString(),
    lastReviewedAt:
      d.lastReviewedAt instanceof Date ? d.lastReviewedAt.toISOString() : now.toISOString(),
  }));

  // Due words queue (up to 5 cards for calm daily focus)
  const dueWordIds = words
    .filter((w) => new Date(w.nextReviewAt).getTime() <= now.getTime())
    .sort((a, b) => new Date(a.nextReviewAt).getTime() - new Date(b.nextReviewAt).getTime())
    .map((w) => w.wordId);

  const todayReviewedCount =
    userDoc && userDoc.todayDate === today ? Number(userDoc.todayReviewedCount || 0) : 0;
  const dailyGoalCount = Number(userDoc?.dailyGoalCount || 5);

  res.json({
    chapters,
    words,
    dueWordIds,
    stats: {
      totalWordsLearned: words.length,
      totalWordsMastered: words.filter((w) => w.mastery === 'mastered').length,
      dueCount: dueWordIds.length,
      dailyGoalCount,
      todayReviewedCount,
      streakDays: Number(userDoc?.streakDays || req.user.streakDays || 1),
    },
  });
});

app.post(
  '/api/vocab/step-complete',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const db = await getDb();
    if (!db || !req.user) return sendError(res, 503, getDbStatus().message);

    const parsed = z
      .object({
        chapterId: z.string().trim().min(1).max(60),
        stepId: z.string().trim().min(1).max(60),
        quizScore: z.number().finite().min(0).max(100),
      })
      .safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'Invalid step completion details.');

    const chapterIdx = BEGINNER_CHAPTERS.findIndex((c) => c.id === parsed.data.chapterId);
    if (chapterIdx < 0) return sendError(res, 404, 'Chapter not found.');
    const chapter = BEGINNER_CHAPTERS[chapterIdx];
    const step = chapter.steps.find((s) => s.id === parsed.data.stepId);
    if (!step) return sendError(res, 404, 'Step not found.');

    const userId = req.user.id;
    const now = new Date();
    const today = getTodayIsoDate();

    // Update chapter progress
    const existing = await db
      .collection('chapter_progress')
      .findOne({ userId, chapterId: chapter.id });
    const prevSteps: string[] = Array.isArray(existing?.completedSteps)
      ? existing.completedSteps
      : [];
    const nextSteps = Array.from(new Set([...prevSteps, step.id]));
    const bestQuizScore = Math.max(Number(existing?.bestQuizScore || 0), Math.round(parsed.data.quizScore));
    const chapterDone = chapter.steps.every((s) => nextSteps.includes(s.id));

    await db.collection('chapter_progress').updateOne(
      { userId, chapterId: chapter.id },
      {
        $set: {
          completedSteps: nextSteps,
          bestQuizScore,
          unlocked: true,
          completedAt: chapterDone ? existing?.completedAt || now : null,
        },
      },
      { upsert: true }
    );

    // Unlock the next chapter when all steps in the current chapter are complete
    let unlockedChapterId: string | null = null;
    if (chapterDone && chapterIdx + 1 < BEGINNER_CHAPTERS.length) {
      const nextChapter = BEGINNER_CHAPTERS[chapterIdx + 1];
      unlockedChapterId = nextChapter.id;
      await db.collection('chapter_progress').updateOne(
        { userId, chapterId: nextChapter.id },
        {
          $setOnInsert: {
            completedSteps: [],
            bestQuizScore: 0,
            completedAt: null,
          },
          $set: { unlocked: true },
        },
        { upsert: true }
      );
    }

    // Seed all words from this step into vocab_progress (practiced after passing quiz)
    const nextReview = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    await Promise.all(
      step.wordIds.map((wordId) =>
        db.collection('vocab_progress').updateOne(
          { userId, wordId },
          {
            $setOnInsert: {
              chapterId: chapter.id,
              easeCount: 1,
              intervalDays: 1,
              nextReviewAt: nextReview,
            },
            $set: {
              mastery: parsed.data.quizScore >= 80 ? 'practiced' : 'learning',
              lastReviewedAt: now,
            },
          },
          { upsert: true }
        )
      )
    );

    // Update user streak & daily counter
    const userFilter: Record<string, unknown> = (() => {
      try {
        return { _id: new ObjectId(userId) };
      } catch {
        return { _id: userId };
      }
    })();
    const userDoc = await db.collection('users').findOne(userFilter);
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    let streakDays = Number(userDoc?.streakDays || 1);
    if (userDoc?.lastStudyDate !== today) {
      streakDays = userDoc?.lastStudyDate === yesterday ? streakDays + 1 : Math.max(1, streakDays);
    }
    const prevTodayCount =
      userDoc?.todayDate === today ? Number(userDoc?.todayReviewedCount || 0) : 0;

    await db.collection('users').updateOne(userFilter, {
      $set: {
        lastStudyDate: today,
        streakDays,
        todayDate: today,
        todayReviewedCount: prevTodayCount + step.wordIds.length,
        currentChapterId: unlockedChapterId || chapter.id,
      },
    });

    res.json({
      chapterId: chapter.id,
      stepId: step.id,
      chapterDone,
      unlockedChapterId,
      streakDays,
    });
  }
);

app.post('/api/vocab/review', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const db = await getDb();
  if (!db || !req.user) return sendError(res, 503, getDbStatus().message);

  const parsed = z
    .object({
      wordId: z.string().trim().min(1).max(60),
      rating: z.enum(['again', 'good', 'easy']),
    })
    .safeParse(req.body);
  if (!parsed.success) return sendError(res, 400, 'Invalid review rating.');

  const word = WORD_BY_ID[parsed.data.wordId];
  if (!word) return sendError(res, 404, 'Word not found.');

  const userId = req.user.id;
  const now = new Date();
  const today = getTodayIsoDate();
  const existing = await db.collection('vocab_progress').findOne({ userId, wordId: word.id });
  const prevInterval = Number(existing?.intervalDays || 0);
  const prevEase = Number(existing?.easeCount || 0);

  let intervalDays = 1;
  let easeCount = prevEase;
  let mastery: 'learning' | 'practiced' | 'mastered' = 'learning';
  let nextReviewAt = new Date(now.getTime() + 10 * 60 * 1000); // 10 min for "again"

  if (parsed.data.rating === 'again') {
    intervalDays = 0;
    easeCount = 0;
    mastery = 'learning';
    nextReviewAt = new Date(now.getTime() + 5 * 60 * 1000);
  } else if (parsed.data.rating === 'good') {
    intervalDays = prevInterval <= 0 ? 1 : Math.min(14, Math.max(3, prevInterval * 2));
    easeCount = prevEase + 1;
    mastery = easeCount >= 2 ? 'mastered' : 'practiced';
    nextReviewAt = new Date(now.getTime() + intervalDays * 86400000);
  } else {
    intervalDays = prevInterval <= 0 ? 3 : Math.min(30, Math.max(7, prevInterval * 3));
    easeCount = prevEase + 2;
    mastery = 'mastered';
    nextReviewAt = new Date(now.getTime() + intervalDays * 86400000);
  }

  await db.collection('vocab_progress').updateOne(
    { userId, wordId: word.id },
    {
      $set: {
        chapterId: word.chapterId,
        mastery,
        intervalDays,
        easeCount,
        nextReviewAt,
        lastReviewedAt: now,
      },
    },
    { upsert: true }
  );

  // Update daily counter & streak
  const userFilter: Record<string, unknown> = (() => {
    try {
      return { _id: new ObjectId(userId) };
    } catch {
      return { _id: userId };
    }
  })();
  const userDoc = await db.collection('users').findOne(userFilter);
  const prevTodayCount =
    userDoc?.todayDate === today ? Number(userDoc?.todayReviewedCount || 0) : 0;
  await db.collection('users').updateOne(userFilter, {
    $set: {
      todayDate: today,
      todayReviewedCount: prevTodayCount + 1,
      lastStudyDate: today,
    },
  });

  res.json({
    word: {
      wordId: word.id,
      chapterId: word.chapterId,
      mastery,
      intervalDays,
      easeCount,
      nextReviewAt: nextReviewAt.toISOString(),
      lastReviewedAt: now.toISOString(),
    },
    todayReviewedCount: prevTodayCount + 1,
  });
});

app.patch(
  '/api/vocab/word/:wordId/mastery',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const db = await getDb();
    if (!db || !req.user) return sendError(res, 503, getDbStatus().message);
    const wordId = String(req.params.wordId || '');
    const word = WORD_BY_ID[wordId];
    if (!word) return sendError(res, 404, 'Word not found.');

    const parsed = z
      .object({ mastery: z.enum(['learning', 'practiced', 'mastered']) })
      .safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'Invalid mastery value.');

    const now = new Date();
    const intervalDays =
      parsed.data.mastery === 'mastered' ? 7 : parsed.data.mastery === 'practiced' ? 1 : 0;
    const nextReviewAt = new Date(now.getTime() + intervalDays * 86400000);

    await db.collection('vocab_progress').updateOne(
      { userId: req.user.id, wordId },
      {
        $set: {
          chapterId: word.chapterId,
          mastery: parsed.data.mastery,
          intervalDays,
          nextReviewAt,
          lastReviewedAt: now,
        },
      },
      { upsert: true }
    );

    res.json({
      wordId,
      mastery: parsed.data.mastery,
      intervalDays,
      nextReviewAt: nextReviewAt.toISOString(),
    });
  }
);

// ---------------------------------------------------------------------------
// Frontend Hosting (Vite dev middleware in dev, dist static in production)
// ---------------------------------------------------------------------------
const server = http.createServer(app);
attachLiveVoiceWebSocket(server);

async function start(): Promise<void> {
  // Warm MongoDB connection silently on boot (won't block server start if URI not yet set)
  connectDb().catch(() => undefined);

  const distPath = path.resolve(process.cwd(), 'dist');
  if (ENV.NODE_ENV === 'production' && fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(ENV.PORT, '0.0.0.0', () => {
    console.log(`Nihongo Sensei server listening on http://localhost:${ENV.PORT}`);
  });
}

process.on('SIGTERM', async () => {
  await closeDb();
  server.close(() => process.exit(0));
});

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
