import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { ENV } from './env';
import type {
  CitationSource,
  CulturalTrack,
  JlptLevel,
  LessonRecord,
  Object3DBlueprint,
  RegisterKey,
  SpeechPace,
  TurnCoaching,
} from '../src/shared/types';
import { normalizeObjectSlug } from '../src/shared/objects3dManifest';

export const ai = new GoogleGenAI({
  apiKey: ENV.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// Audio transcription and TTS require v1beta (SDK 3.0+ defaults to v1).
export const audioAi = new GoogleGenAI({
  apiKey: ENV.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// Live API (BidiGenerateContent) requires v1beta.
export const liveAi = new GoogleGenAI({
  apiKey: ENV.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

export function ensureGeminiConfigured(): void {
  if (!ENV.GEMINI_API_KEY) {
    throw new Error(
      'GEMINI_API_KEY is not configured yet. Please check Settings > Secrets.'
    );
  }
}

export function sanitizeCitationUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function formatDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'source';
  }
}

const BlueprintPartSchema = z.object({
  id: z.string().min(1).max(40),
  name: z.string().min(1).max(60),
  geometry: z.enum([
    'box',
    'roundedBox',
    'cylinder',
    'sphere',
    'cone',
    'torus',
    'capsule',
    'ring',
    'lathe',
    'tube',
    'extrudePoly',
  ]),
  dimensions: z.array(z.number().finite().min(-5).max(5)).min(1).max(8),
  profilePoints: z
    .array(z.tuple([z.number().finite().min(-2).max(2), z.number().finite().min(-2).max(2)]))
    .max(18)
    .optional(),
  position: z.tuple([
    z.number().finite().min(-3).max(3),
    z.number().finite().min(-3).max(3),
    z.number().finite().min(-3).max(3),
  ]),
  rotation: z.tuple([
    z.number().finite().min(-6.3).max(6.3),
    z.number().finite().min(-6.3).max(6.3),
    z.number().finite().min(-6.3).max(6.3),
  ]),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  roughness: z.number().finite().min(0.05).max(1),
  metalness: z.number().finite().min(0).max(1),
  opacity: z.number().finite().min(0.1).max(1).optional(),
  emissive: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  emissiveIntensity: z.number().finite().min(0).max(2).optional(),
  labelText: z.string().max(16).optional(),
  explodeOffset: z
    .tuple([
      z.number().finite().min(-1.5).max(1.5),
      z.number().finite().min(-1.5).max(1.5),
      z.number().finite().min(-1.5).max(1.5),
    ])
    .optional(),
  motion: z.enum(['none', 'float', 'spin', 'bob', 'sway', 'steam']).optional(),
});

export const SafeBlueprintSchema = z.object({
  objectName: z.string().min(1).max(80),
  japaneseLabel: z.string().min(1).max(40),
  reading: z.string().min(1).max(60),
  romaji: z.string().min(1).max(80),
  meaning: z.string().min(1).max(180),
  culturalNote: z.string().min(1).max(500),
  etiquetteTip: z.string().min(1).max(400),
  parts: z.array(BlueprintPartSchema).min(3).max(14),
  hotspots: z
    .array(
      z.object({
        id: z.string().min(1).max(40),
        labelJp: z.string().min(1).max(30),
        reading: z.string().min(1).max(50),
        romaji: z.string().min(1).max(60),
        meaning: z.string().min(1).max(120),
        tip: z.string().min(1).max(240),
        position: z.tuple([
          z.number().finite().min(-2).max(2),
          z.number().finite().min(-2).max(2),
          z.number().finite().min(-2).max(2),
        ]),
      })
    )
    .max(5),
});

export async function askJlptGuide(params: {
  question: string;
  jlptLevel: JlptLevel | 'all';
  region?: string;
}): Promise<{ answer: string; sources: CitationSource[] }> {
  ensureGeminiConfigured();

  const levelContext =
    params.jlptLevel === 'all' ? 'all JLPT levels (N5–N1)' : `JLPT ${params.jlptLevel}`;
  const regionContext = params.region?.trim()
    ? `Region/country focus: ${params.region.trim()}.`
    : 'Include official Japan & global guidance where relevant.';

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction: [
      'You are Nihongo Sensei, an expert Japanese language teacher and JLPT advisor.',
      'Use Google Search to retrieve current, accurate information on JLPT exam dates, registration windows, fees, test centers, score thresholds, CEFR equivalence, and official format updates.',
      'Be honest about regional differences and mention if local host institutions publish final deadlines separately.',
      'Structure your response cleanly in concise plain paragraphs and short bullet points (avoid heavy markdown tables or raw HTML).',
      'Always end with one short practical study takeaway for the learner.',
    ].join(' '),
    input: `Focus: ${levelContext}. ${regionContext}\n\nQuestion: ${params.question}`,
    tools: [{ type: 'google_search' }],
    store: false,
  });

  const answer = (interaction.output_text || '').trim();
  const seen = new Set<string>();
  const sources: CitationSource[] = [];

  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block.type === 'text' && Array.isArray(block.annotations)) {
          for (const ann of block.annotations) {
            if (ann.type === 'url_citation' && ann.url) {
              const cleanUrl = sanitizeCitationUrl(ann.url);
              if (cleanUrl && !seen.has(cleanUrl)) {
                seen.add(cleanUrl);
                sources.push({
                  title: ann.title?.trim() || formatDomain(cleanUrl),
                  url: cleanUrl,
                  domain: formatDomain(cleanUrl),
                });
              }
            }
          }
        }
      }
    }
  }

  return { answer, sources };
}

export async function generatePersonalizedLesson(params: {
  topic: string;
  jlptLevel: JlptLevel;
  track: CulturalTrack;
  politeness: RegisterKey;
  userId: string;
}): Promise<LessonRecord> {
  ensureGeminiConfigured();

  const rubySegmentSchema = {
    type: 'object',
    properties: {
      text: { type: 'string' },
      reading: { type: 'string' },
    },
    required: ['text'],
  };

  const registerSchema = {
    type: 'object',
    properties: {
      japanese: { type: 'string' },
      segments: { type: 'array', items: rubySegmentSchema },
      romaji: { type: 'string' },
      english: { type: 'string' },
      whenToUse: { type: 'string' },
    },
    required: ['japanese', 'segments', 'romaji', 'english', 'whenToUse'],
  };

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction: [
      'You are Nihongo Sensei creating a deeply authentic, real-world Japanese lesson.',
      'Teach how Japanese people actually speak today—not stiff literal textbook lines.',
      'Always provide accurate ruby furigana segments (omit reading for hiragana/katakana/punctuation; include hiragana reading for kanji compounds).',
      'Always compare Casual (tameguchi), Polite (desu/masu), and Business (keigo) registers cleanly.',
      'Include 2 to 3 real physical objects mentioned in the scenario inside objects[] so the learner can inspect them in 3D.',
    ].join(' '),
    input: `Create a personalized Japanese lesson on the topic: "${params.topic}". Target level: JLPT ${params.jlptLevel}. Cultural track: ${params.track}. Default preferred register: ${params.politeness}. Include 4 realistic dialogue turns, 2–3 cultural notes, 1–2 common textbook traps, 3–5 vocabulary items, and 2–3 physical objects.`,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          subtitle: { type: 'string' },
          estimatedMinutes: { type: 'integer' },
          scenarioSummary: { type: 'string' },
          dialogue: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                speaker: { type: 'string', enum: ['Learner', 'Partner'] },
                speakerName: { type: 'string' },
                segments: { type: 'array', items: rubySegmentSchema },
                japanese: { type: 'string' },
                romaji: { type: 'string' },
                english: { type: 'string' },
                nuanceHint: { type: 'string' },
              },
              required: ['id', 'speaker', 'speakerName', 'segments', 'japanese', 'romaji', 'english'],
            },
          },
          registers: {
            type: 'object',
            properties: {
              casual: registerSchema,
              polite: registerSchema,
              keigo: registerSchema,
            },
            required: ['casual', 'polite', 'keigo'],
          },
          culturalNotes: { type: 'array', items: { type: 'string' } },
          textbookTraps: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                textbook: { type: 'string' },
                natural: { type: 'string' },
                why: { type: 'string' },
              },
              required: ['textbook', 'natural', 'why'],
            },
          },
          vocabulary: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                word: { type: 'string' },
                reading: { type: 'string' },
                romaji: { type: 'string' },
                meaning: { type: 'string' },
                register: { type: 'string', enum: ['casual', 'polite', 'keigo'] },
                note: { type: 'string' },
              },
              required: ['word', 'reading', 'romaji', 'meaning', 'register', 'note'],
            },
          },
          objects: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                slug: { type: 'string' },
                labelJp: { type: 'string' },
                reading: { type: 'string' },
                romaji: { type: 'string' },
                meaning: { type: 'string' },
                etiquetteTip: { type: 'string' },
              },
              required: ['slug', 'labelJp', 'reading', 'romaji', 'meaning', 'etiquetteTip'],
            },
          },
        },
        required: [
          'title',
          'subtitle',
          'estimatedMinutes',
          'scenarioSummary',
          'dialogue',
          'registers',
          'culturalNotes',
          'textbookTraps',
          'vocabulary',
          'objects',
        ],
      },
    },
  });

  const rawText = (interaction.output_text || '').trim();
  const parsed = JSON.parse(rawText) as Omit<
    LessonRecord,
    'id' | 'userId' | 'jlptLevel' | 'track' | 'scenarioId' | 'completed' | 'createdAt'
  >;

  const scenarioId =
    params.track === 'social-casual'
      ? 'izakaya_friends'
      : params.track === 'workplace-keigo'
        ? 'meishi_meeting'
        : params.track === 'business-fluency'
          ? 'soft_decline'
          : 'cafe_konbini';

  return {
    id: `lesson_${Date.now()}`,
    userId: params.userId,
    title: parsed.title,
    subtitle: parsed.subtitle,
    jlptLevel: params.jlptLevel,
    track: params.track,
    estimatedMinutes: Math.min(25, Math.max(4, Number(parsed.estimatedMinutes || 7))),
    scenarioSummary: parsed.scenarioSummary,
    scenarioId,
    dialogue: parsed.dialogue.slice(0, 8),
    registers: parsed.registers,
    culturalNotes: parsed.culturalNotes.slice(0, 5),
    textbookTraps: parsed.textbookTraps.slice(0, 3),
    vocabulary: parsed.vocabulary.slice(0, 8),
    objects: parsed.objects.slice(0, 4).map((obj) => ({
      ...obj,
      slug: normalizeObjectSlug(obj.slug || obj.meaning || obj.labelJp) || 'notebook',
    })),
    completed: false,
    createdAt: new Date().toISOString(),
  };
}

export async function synthesizeObjectBlueprint(
  slug: string,
  hintName: string
): Promise<Object3DBlueprint> {
  ensureGeminiConfigured();

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction: [
      'You are a 3D product designer and Japanese culture tutor.',
      'Compose a clean, visually recognizable, multi-part 3D sculpture recipe for the requested physical object using ONLY safe geometric primitives.',
      'Place the object centered near X=0, Z=0 resting cleanly above Y=0 (total bounding size roughly 1.0 to 1.6 units).',
      'Use warm, harmonious PBR materials with varied roughness (0.15 to 0.9) and subtle metalness contrasts.',
      'Allowed geometry values: box, roundedBox, cylinder, sphere, cone, torus, capsule, ring, lathe, tube, extrudePoly.',
      'For dimensions: box/roundedBox=[w,h,d], cylinder=[rTop,rBot,h], sphere=[r], cone=[r,h], torus=[r,tube], capsule=[r,len], ring=[innerR,outerR].',
      'Include 2 to 4 clickable Japanese hotspots pointing to key parts with readings, romaji, and practical Japanese cultural etiquette.',
    ].join(' '),
    input: `Design a recognizable 3D blueprint for: "${hintName}" (slug: ${slug}). Return 5 to 12 composed parts with tasteful explodeOffset vectors and 2 to 4 Japanese vocabulary hotspots.`,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          objectName: { type: 'string' },
          japaneseLabel: { type: 'string' },
          reading: { type: 'string' },
          romaji: { type: 'string' },
          meaning: { type: 'string' },
          culturalNote: { type: 'string' },
          etiquetteTip: { type: 'string' },
          parts: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                name: { type: 'string' },
                geometry: {
                  type: 'string',
                  enum: [
                    'box',
                    'roundedBox',
                    'cylinder',
                    'sphere',
                    'cone',
                    'torus',
                    'capsule',
                    'ring',
                    'lathe',
                    'tube',
                    'extrudePoly',
                  ],
                },
                dimensions: { type: 'array', items: { type: 'number' } },
                position: { type: 'array', items: { type: 'number' } },
                rotation: { type: 'array', items: { type: 'number' } },
                color: { type: 'string' },
                roughness: { type: 'number' },
                metalness: { type: 'number' },
                opacity: { type: 'number' },
                explodeOffset: { type: 'array', items: { type: 'number' } },
                motion: {
                  type: 'string',
                  enum: ['none', 'float', 'spin', 'bob', 'sway', 'steam'],
                },
              },
              required: [
                'id',
                'name',
                'geometry',
                'dimensions',
                'position',
                'rotation',
                'color',
                'roughness',
                'metalness',
              ],
            },
          },
          hotspots: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                labelJp: { type: 'string' },
                reading: { type: 'string' },
                romaji: { type: 'string' },
                meaning: { type: 'string' },
                tip: { type: 'string' },
                position: { type: 'array', items: { type: 'number' } },
              },
              required: ['id', 'labelJp', 'reading', 'romaji', 'meaning', 'tip', 'position'],
            },
          },
        },
        required: [
          'objectName',
          'japaneseLabel',
          'reading',
          'romaji',
          'meaning',
          'culturalNote',
          'etiquetteTip',
          'parts',
          'hotspots',
        ],
      },
    },
  });

  const parsed = SafeBlueprintSchema.parse(JSON.parse((interaction.output_text || '').trim()));
  return {
    slug,
    objectName: parsed.objectName,
    japaneseLabel: parsed.japaneseLabel,
    reading: parsed.reading,
    romaji: parsed.romaji,
    meaning: parsed.meaning,
    culturalNote: parsed.culturalNote,
    etiquetteTip: parsed.etiquetteTip,
    sourceTier: 'ai_synthesized',
    parts: parsed.parts,
    hotspots: parsed.hotspots,
  };
}

export async function transcribeAudio(
  base64Audio: string,
  mimeType: string
): Promise<string> {
  ensureGeminiConfigured();

  const interaction = await audioAi.interactions.create({
    model: 'gemini-3.5-transcribe',
    input: [
      {
        type: 'audio',
        data: base64Audio,
        mime_type: mimeType || 'audio/webm',
      },
      {
        type: 'text',
        text: 'Transcribe this Japanese or mixed Japanese/English speech accurately using natural Japanese kanji and kana. Output only the spoken transcript.',
      },
    ],
    store: false,
  });

  return (interaction.output_text || '').trim();
}

export async function coachTurnReply(params: {
  userSpoken: string;
  scenarioRole: string;
  scenarioTitle: string;
  jlptLevel: JlptLevel;
  targetRegister: RegisterKey;
  pace: SpeechPace;
  history: Array<{ role: 'user' | 'sensei'; japanese: string }>;
}): Promise<TurnCoaching> {
  ensureGeminiConfigured();

  const historyText = params.history
    .slice(-8)
    .map((h) => `${h.role === 'user' ? 'Learner' : 'Partner'}: ${h.japanese}`)
    .join('\n');

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction: [
      params.scenarioRole,
      `Target learner level: JLPT ${params.jlptLevel}. Desired register: ${params.targetRegister}.`,
      'Respond in character with 1 to 2 natural spoken Japanese sentences, then provide warm, specific coaching in English covering grammar, politeness match, natural phrasing upgrade, real-world cultural nuance, and an aizuchi cue.',
    ].join(' '),
    input: `Scenario: ${params.scenarioTitle}\nConversation so far:\n${historyText || '(start)'}\n\nLearner just said: "${params.userSpoken}"`,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          replyJapanese: { type: 'string' },
          replyRomaji: { type: 'string' },
          replyEnglish: { type: 'string' },
          naturalUpgrade: { type: 'string' },
          politenessCheck: { type: 'string' },
          grammarNote: { type: 'string' },
          culturalTip: { type: 'string' },
          aizuchiSuggestion: { type: 'string' },
        },
        required: [
          'replyJapanese',
          'replyRomaji',
          'replyEnglish',
          'politenessCheck',
          'grammarNote',
          'culturalTip',
        ],
      },
    },
  });

  return JSON.parse((interaction.output_text || '').trim()) as TurnCoaching;
}

export async function synthesizeSpeechWav(params: {
  text: string;
  pace?: SpeechPace;
  voice?: 'Kore' | 'Puck' | 'Zephyr' | 'Charon' | 'Fenrir';
}): Promise<{ data: string; mimeType: string }> {
  ensureGeminiConfigured();

  const styleMap: Record<SpeechPace, string> = {
    slow: 'Warm, patient Japanese language teacher speaking clearly and slowly with gentle pauses',
    natural: 'Natural, warm native Japanese speaker at relaxed everyday conversation speed',
    native: 'Natural native Tokyo speaker at authentic brisk conversational rhythm',
  };

  const interaction = await audioAi.interactions.create({
    model: 'gemini-3.8-flash-lite-tts',
    input: [
      {
        type: 'text',
        text: params.text,
        annotations: [
          {
            type: 'speech_metadata',
            style: styleMap[params.pace || 'natural'],
          },
        ],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [
        {
          language: 'ja-JP',
          voice: params.voice || 'Kore',
        },
      ],
    },
    store: false,
  });

  const audio = interaction.output_audio;
  if (!audio?.data) {
    throw new Error('Speech synthesis did not return audio data.');
  }
  return {
    data: audio.data,
    mimeType: audio.mime_type || 'audio/wav',
  };
}

export async function synthesizeDialogueSkitWav(
  lines: Array<{ speaker: 'Learner' | 'Partner'; text: string }>
): Promise<{ data: string; mimeType: string }> {
  ensureGeminiConfigured();

  const trimmed = lines.slice(0, 6);
  const interaction = await audioAi.interactions.create({
    model: 'gemini-3.8-flash-tts',
    input: trimmed.map((line) => ({
      type: 'text' as const,
      text: `${line.speaker === 'Partner' ? 'Partner' : 'Learner'}: ${line.text}`,
      annotations: [
        {
          type: 'speech_metadata' as const,
          speaker: line.speaker === 'Partner' ? 'Partner' : 'Learner',
          style:
            line.speaker === 'Partner'
              ? 'Warm native Japanese host or colleague speaking naturally'
              : 'Polite, expressive Japanese speaker practicing real-world dialogue',
        },
      ],
    })),
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: {
        speakers: [
          { speaker: 'Partner', voice: 'Puck' },
          { speaker: 'Learner', voice: 'Kore' },
        ],
      },
    },
    store: false,
  });

  const audio = interaction.output_audio;
  if (!audio?.data) {
    throw new Error('Dialogue audio synthesis did not return audio data.');
  }
  return {
    data: audio.data,
    mimeType: audio.mime_type || 'audio/wav',
  };
}

export async function generatePracticeDebrief(params: {
  scenarioTitle: string;
  jlptLevel: JlptLevel;
  transcript: Array<{ role: 'user' | 'sensei'; japanese: string }>;
}): Promise<{
  overallNote: string;
  strengths: string[];
  upgrades: string[];
  culturalTakeaway: string;
}> {
  ensureGeminiConfigured();

  const transcriptText = params.transcript
    .slice(-16)
    .map((t) => `${t.role === 'user' ? 'Learner' : 'Sensei'}: ${t.japanese}`)
    .join('\n');

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction:
      'You are Nihongo Sensei reviewing a completed speaking practice session. Give encouraging, specific feedback in English with concrete natural Japanese upgrades.',
    input: `Scenario: ${params.scenarioTitle}\nLevel: JLPT ${params.jlptLevel}\nTranscript:\n${transcriptText}`,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          overallNote: { type: 'string' },
          strengths: { type: 'array', items: { type: 'string' } },
          upgrades: { type: 'array', items: { type: 'string' } },
          culturalTakeaway: { type: 'string' },
        },
        required: ['overallNote', 'strengths', 'upgrades', 'culturalTakeaway'],
      },
    },
  });

  return JSON.parse((interaction.output_text || '').trim());
}
