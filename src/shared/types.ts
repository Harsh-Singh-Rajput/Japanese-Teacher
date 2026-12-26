export type JlptLevel = 'N5' | 'N4' | 'N3' | 'N2' | 'N1';

export type CulturalTrack =
  | 'daily-life'
  | 'social-casual'
  | 'workplace-keigo'
  | 'business-fluency';

export type RegisterKey = 'casual' | 'polite' | 'keigo';

export type MasteryStatus = 'learning' | 'practiced' | 'mastered';

export type NotebookCategory = 'vocabulary' | 'nuance' | 'grammar' | 'object' | 'jlpt';

export type SpeakingMode = 'live' | 'turn';

export type SpeechPace = 'slow' | 'natural' | 'native';

export type AppView =
  | 'path'
  | 'review'
  | 'words'
  | 'lessons'
  | 'speaking'
  | 'jlpt'
  | 'notebook';

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  jlptLevel: JlptLevel;
  track: CulturalTrack;
  politenessDefault: RegisterKey;
  showFurigana: boolean;
  showRomaji: boolean;
  onboardingComplete: boolean;
  streakDays: number;
  lastStudyDate: string | null;
  completedLessonsCount: number;
  createdAt: string;
}

export interface RubySegment {
  text: string;
  reading?: string;
}

export interface LessonObjectTag {
  slug: string;
  labelJp: string;
  reading: string;
  romaji: string;
  meaning: string;
  etiquetteTip: string;
}

export interface DialogueLine {
  id: string;
  speaker: 'Learner' | 'Partner';
  speakerName: string;
  segments: RubySegment[];
  japanese: string;
  romaji: string;
  english: string;
  nuanceHint?: string;
}

export interface RegisterComparison {
  japanese: string;
  segments: RubySegment[];
  romaji: string;
  english: string;
  whenToUse: string;
}

export interface LessonVocabulary {
  word: string;
  reading: string;
  romaji: string;
  meaning: string;
  register: RegisterKey;
  note: string;
}

export interface LessonRecord {
  id: string;
  userId?: string;
  title: string;
  subtitle: string;
  jlptLevel: JlptLevel;
  track: CulturalTrack;
  estimatedMinutes: number;
  scenarioSummary: string;
  scenarioId: string;
  dialogue: DialogueLine[];
  registers: Record<RegisterKey, RegisterComparison>;
  culturalNotes: string[];
  textbookTraps: Array<{
    textbook: string;
    natural: string;
    why: string;
  }>;
  vocabulary: LessonVocabulary[];
  objects: LessonObjectTag[];
  completed: boolean;
  isStarter?: boolean;
  createdAt: string;
}

export interface NotebookEntry {
  id: string;
  userId?: string;
  category: NotebookCategory;
  japanese: string;
  reading: string;
  romaji: string;
  meaning: string;
  register: RegisterKey;
  culturalTip: string;
  exampleSentence?: string;
  objectSlug?: string;
  sourceLabel?: string;
  mastery: MasteryStatus;
  updatedAt: string;
}

export interface PracticeTurn {
  role: 'user' | 'sensei';
  japanese: string;
  romaji?: string;
  english?: string;
  timestamp: string;
}

export interface TurnCoaching {
  replyJapanese: string;
  replyRomaji: string;
  replyEnglish: string;
  naturalUpgrade?: string;
  politenessCheck: string;
  grammarNote: string;
  culturalTip: string;
  aizuchiSuggestion?: string;
  replyAudioBase64?: string;
  replyAudioMime?: string;
}

export interface PracticeSessionRecord {
  id: string;
  mode: SpeakingMode;
  scenarioId: string;
  scenarioTitle: string;
  jlptLevel: JlptLevel;
  transcript: PracticeTurn[];
  summary: {
    overallNote: string;
    strengths: string[];
    upgrades: string[];
    culturalTakeaway: string;
  };
  durationSeconds: number;
  createdAt: string;
}

export interface CitationSource {
  title: string;
  url: string;
  domain: string;
}

export interface JlptQueryRecord {
  id: string;
  question: string;
  jlptLevel: JlptLevel | 'all';
  region: string;
  answer: string;
  sources: CitationSource[];
  createdAt: string;
}

export interface Object3DHotspot {
  id: string;
  labelJp: string;
  reading: string;
  romaji: string;
  meaning: string;
  tip: string;
  position: [number, number, number];
}

export type SafeGeometryType =
  | 'box'
  | 'roundedBox'
  | 'cylinder'
  | 'sphere'
  | 'cone'
  | 'torus'
  | 'capsule'
  | 'ring'
  | 'lathe'
  | 'tube'
  | 'extrudePoly';

export type SafePartMotion = 'none' | 'float' | 'spin' | 'bob' | 'sway' | 'steam';

export interface Object3DPart {
  id: string;
  name: string;
  geometry: SafeGeometryType;
  dimensions: number[];
  profilePoints?: Array<[number, number]>;
  position: [number, number, number];
  rotation: [number, number, number];
  color: string;
  roughness: number;
  metalness: number;
  opacity?: number;
  emissive?: string;
  emissiveIntensity?: number;
  labelText?: string;
  explodeOffset?: [number, number, number];
  motion?: SafePartMotion;
}

export interface Object3DBlueprint {
  slug: string;
  objectName: string;
  japaneseLabel: string;
  reading: string;
  romaji: string;
  meaning: string;
  culturalNote: string;
  etiquetteTip: string;
  sourceTier: 'glb_cc0' | 'curated' | 'ai_synthesized' | 'plaque';
  glbUrl?: string;
  glbLicense?: string;
  glbAuthor?: string;
  glbSourceUrl?: string;
  parts: Object3DPart[];
  hotspots: Object3DHotspot[];
}

export interface ScenarioDefinition {
  id: string;
  title: string;
  subtitle: string;
  track: CulturalTrack;
  levelRange: string;
  defaultRegister: RegisterKey;
  theme: 'cafe' | 'izakaya' | 'office';
  keyObjectSlug: string;
  openingJapanese: string;
  openingRomaji: string;
  openingEnglish: string;
  hints: string[];
  systemRole: string;
}

export interface HealthStatus {
  ok: boolean;
  dbConnected: boolean;
  dbMessage: string;
  geminiConfigured: boolean;
  polyPizzaConfigured: boolean;
}

export type ReviewRating = 'again' | 'good' | 'easy';

export interface VocabWord {
  id: string;
  chapterId: string;
  stepId: string;
  japanese: string;
  reading: string;
  romaji: string;
  meaning: string;
  partOfSpeech: string;
  exampleJp: string;
  exampleRomaji: string;
  exampleEn: string;
  tip?: string;
  objectSlug?: string;
  register: RegisterKey;
}

export interface VocabStep {
  id: string;
  title: string;
  subtitle: string;
  estimatedMinutes: number;
  wordIds: string[];
  kanaTip?: {
    chars: string;
    note: string;
  };
}

export interface VocabChapter {
  id: string;
  order: number;
  title: string;
  subtitle: string;
  sceneName: string;
  jlptTag: JlptLevel;
  description: string;
  sceneObjects: LessonObjectTag[];
  steps: VocabStep[];
}

export interface VocabProgressRecord {
  wordId: string;
  chapterId: string;
  mastery: MasteryStatus;
  intervalDays: number;
  easeCount: number;
  nextReviewAt: string;
  lastReviewedAt: string;
}

export interface ChapterProgressRecord {
  chapterId: string;
  completedSteps: string[];
  bestQuizScore: number;
  unlocked: boolean;
  completedAt: string | null;
}

export interface VocabDashboardPayload {
  chapters: ChapterProgressRecord[];
  words: VocabProgressRecord[];
  dueWordIds: string[];
  stats: {
    totalWordsLearned: number;
    totalWordsMastered: number;
    dueCount: number;
    dailyGoalCount: number;
    todayReviewedCount: number;
    streakDays: number;
  };
}
