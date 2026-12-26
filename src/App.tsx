import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { TopBar } from './components/TopBar';
import { AccountGateView } from './components/AccountGateView';
import { GuidedPathView } from './components/GuidedPathView';
import { StepRunnerModal } from './components/StepRunnerModal';
import { DailyReviewView } from './components/DailyReviewView';
import { MyWordsView } from './components/MyWordsView';
import { LessonsView } from './components/LessonsView';
import { SpeakingView } from './components/SpeakingView';
import { JlptGuideView } from './components/JlptGuideView';
import { NotebookView } from './components/NotebookView';
import { AuthModal } from './components/AuthModal';
import { ObjectInspectorModal } from './three/ObjectInspectorModal';
import { apiFetch, setAuthToken } from './lib/api';
import { BEGINNER_CHAPTERS } from './shared/beginnerPath';
import { STARTER_LESSONS } from './shared/curriculum';
import type {
  AppView,
  HealthStatus,
  JlptLevel,
  JlptQueryRecord,
  LessonObjectTag,
  LessonRecord,
  MasteryStatus,
  NotebookCategory,
  NotebookEntry,
  Object3DBlueprint,
  PracticeSessionRecord,
  RegisterKey,
  ReviewRating,
  UserProfile,
  VocabChapter,
  VocabDashboardPayload,
  VocabStep,
} from './shared/types';

const STUDIO_TOOL_VIEWS: AppView[] = ['lessons', 'speaking', 'jlpt', 'notebook'];

function createEmptyDashboard(streakDays = 1): VocabDashboardPayload {
  return {
    chapters: BEGINNER_CHAPTERS.map((ch, idx) => ({
      chapterId: ch.id,
      completedSteps: [],
      bestQuizScore: 0,
      unlocked: idx === 0,
      completedAt: null,
    })),
    words: [],
    dueWordIds: BEGINNER_CHAPTERS[0]?.steps[0]?.wordIds || [],
    stats: {
      totalWordsLearned: 0,
      totalWordsMastered: 0,
      dueCount: 5,
      dailyGoalCount: 5,
      todayReviewedCount: 0,
      streakDays,
    },
  };
}

export function App() {
  const [activeView, setActiveView] = useState<AppView>('path');
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [prefsOpen, setPrefsOpen] = useState(false);

  const [dashboard, setDashboard] = useState<VocabDashboardPayload>(createEmptyDashboard());
  const [activeStep, setActiveStep] = useState<{
    chapter: VocabChapter;
    step: VocabStep;
  } | null>(null);

  const [lessons, setLessons] = useState<LessonRecord[]>(STARTER_LESSONS);
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(
    STARTER_LESSONS[0]?.id || null
  );
  const [notebookEntries, setNotebookEntries] = useState<NotebookEntry[]>([]);
  const [jlptHistory, setJlptHistory] = useState<JlptQueryRecord[]>([]);
  const [practiceSessions, setPracticeSessions] = useState<PracticeSessionRecord[]>([]);

  const [stampTrigger, setStampTrigger] = useState(0);
  const [inspectedObject, setInspectedObject] = useState<LessonObjectTag | null>(null);
  const [pendingJlptPrompt, setPendingJlptPrompt] = useState<{
    question: string;
    level: JlptLevel;
  } | null>(null);

  const refreshHealth = useCallback(async () => {
    try {
      const res = await apiFetch<HealthStatus>('/api/health');
      setHealth(res);
    } catch {
      setHealth({
        ok: false,
        dbConnected: false,
        dbMessage: 'Unable to reach server.',
        geminiConfigured: false,
        polyPizzaConfigured: false,
      });
    }
  }, []);

  useEffect(() => {
    refreshHealth();
  }, [refreshHealth]);

  const loadAccountData = useCallback(async () => {
    try {
      const [vocabRes, lesRes, nbRes, jlptRes, pracRes] = await Promise.all([
        apiFetch<VocabDashboardPayload>('/api/vocab/progress'),
        apiFetch<{ lessons: LessonRecord[] }>('/api/lessons'),
        apiFetch<{ entries: NotebookEntry[] }>('/api/notebook'),
        apiFetch<{ queries: JlptQueryRecord[] }>('/api/jlpt/history'),
        apiFetch<{ sessions: PracticeSessionRecord[] }>('/api/practice'),
      ]);
      setDashboard(vocabRes);
      if (lesRes.lessons.length > 0) {
        setLessons(lesRes.lessons);
        setSelectedLessonId(lesRes.lessons[0].id);
      }
      setNotebookEntries(nbRes.entries);
      setJlptHistory(jlptRes.queries);
      setPracticeSessions(pracRes.sessions);
    } catch {
      // Partial failures keep UI calm and interactive
    }
  }, []);

  const refreshVocabProgress = useCallback(async () => {
    try {
      const vocabRes = await apiFetch<VocabDashboardPayload>('/api/vocab/progress');
      setDashboard(vocabRes);
    } catch {
      // Ignore transient refresh failure
    }
  }, []);

  function handleAuthenticated(loggedInUser: UserProfile) {
    setUser(loggedInUser);
    setActiveView('path');
    setDashboard(createEmptyDashboard(loggedInUser.streakDays));
    loadAccountData();
  }

  async function handleLogout() {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    setAuthToken(null);
    setUser(null);
    setActiveStep(null);
    setActiveView('path');
    setDashboard(createEmptyDashboard());
    setLessons(STARTER_LESSONS);
    setSelectedLessonId(STARTER_LESSONS[0]?.id || null);
    setNotebookEntries([]);
    setPracticeSessions([]);
    setJlptHistory([]);
  }

  async function handleStepComplete(chapterId: string, stepId: string, quizScore: number) {
    const res = await apiFetch<{
      chapterId: string;
      stepId: string;
      chapterDone: boolean;
      unlockedChapterId: string | null;
      streakDays: number;
    }>('/api/vocab/step-complete', {
      method: 'POST',
      body: JSON.stringify({ chapterId, stepId, quizScore }),
    });
    setStampTrigger((v) => v + 1);
    await refreshVocabProgress();
    return {
      chapterDone: res.chapterDone,
      unlockedChapterId: res.unlockedChapterId,
    };
  }

  async function handleRateWord(wordId: string, rating: ReviewRating) {
    await apiFetch('/api/vocab/review', {
      method: 'POST',
      body: JSON.stringify({ wordId, rating }),
    });
    await refreshVocabProgress();
  }

  async function handleToggleWordMastery(wordId: string, next: MasteryStatus) {
    await apiFetch(`/api/vocab/word/${encodeURIComponent(wordId)}/mastery`, {
      method: 'PATCH',
      body: JSON.stringify({ mastery: next }),
    });
    if (next === 'mastered') {
      setStampTrigger((v) => v + 1);
    }
    await refreshVocabProgress();
  }

  async function handleSaveNotebook(payload: {
    category: NotebookCategory;
    japanese: string;
    reading: string;
    romaji: string;
    meaning: string;
    register: RegisterKey;
    culturalTip: string;
    objectSlug?: string;
    sourceLabel?: string;
  }) {
    const res = await apiFetch<{ entry: NotebookEntry }>('/api/notebook', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setNotebookEntries((prev) => [res.entry, ...prev]);
  }

  async function handleSaveObjectToNotebook(bp: Object3DBlueprint) {
    await handleSaveNotebook({
      category: 'object',
      japanese: bp.japaneseLabel,
      reading: bp.reading,
      romaji: bp.romaji,
      meaning: bp.meaning,
      register: 'polite',
      culturalTip: bp.etiquetteTip || bp.culturalNote,
      objectSlug: bp.slug,
      sourceLabel: '3D Cultural Desk',
    });
  }

  async function handleToggleLessonComplete(lessonId: string, completed: boolean) {
    const res = await apiFetch<{ lesson: LessonRecord; user: UserProfile }>(
      `/api/lessons/${encodeURIComponent(lessonId)}/complete`,
      {
        method: 'PATCH',
        body: JSON.stringify({ completed }),
      }
    );
    setLessons((prev) => prev.map((l) => (l.id === lessonId ? res.lesson : l)));
    setUser(res.user);
    if (completed) {
      setStampTrigger((v) => v + 1);
    }
  }

  async function handleCycleNotebookMastery(id: string, next: MasteryStatus) {
    const res = await apiFetch<{ entry: NotebookEntry }>(
      `/api/notebook/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ mastery: next }),
      }
    );
    setNotebookEntries((prev) => prev.map((e) => (e.id === id ? res.entry : e)));
  }

  async function handleDeleteNotebook(id: string) {
    await apiFetch(`/api/notebook/${encodeURIComponent(id)}`, { method: 'DELETE' });
    setNotebookEntries((prev) => prev.filter((e) => e.id !== id));
  }

  async function handleBuildLessonFromTopic(topic: string, level: JlptLevel) {
    const res = await apiFetch<{ lesson: LessonRecord; saved: boolean }>(
      '/api/lessons/generate',
      {
        method: 'POST',
        body: JSON.stringify({
          topic,
          jlptLevel: level,
          track: user?.track || 'daily-life',
          politeness: user?.politenessDefault || 'polite',
        }),
      }
    );
    setLessons((prev) => [res.lesson, ...prev]);
    setSelectedLessonId(res.lesson.id);
    setActiveView('lessons');
  }

  // Strict MongoDB account gate before starting the guided path
  if (!user) {
    return (
      <AccountGateView
        health={health}
        onRetryHealth={refreshHealth}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  const inStudioTool = STUDIO_TOOL_VIEWS.includes(activeView);

  return (
    <div className="flex min-h-screen flex-col bg-[#F9F7F2] text-[#1F242B]">
      <TopBar
        activeView={activeView}
        onNavigate={setActiveView}
        user={user}
        dueCount={dashboard.stats.dueCount}
        onOpenPreferences={() => setPrefsOpen(true)}
        onLogout={handleLogout}
      />

      {inStudioTool ? (
        <div className="border-b border-[#E4DFD3] bg-[#FBF9F4]">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between px-5 py-2.5 md:px-8">
            <button
              type="button"
              onClick={() => setActiveView('path')}
              className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#2E4057] hover:text-[#B83B2D]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Guided Path
            </button>
            <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#5B6068]">
              Studio Tool
            </span>
          </div>
        </div>
      ) : null}

      <main className="flex-1">
        {activeView === 'path' ? (
          <GuidedPathView
            user={user}
            dashboard={dashboard}
            stampTrigger={stampTrigger}
            onStampDesk={() => setStampTrigger((v) => v + 1)}
            onStartStep={(chapter, step) => setActiveStep({ chapter, step })}
            onOpenObject={setInspectedObject}
            onNavigate={setActiveView}
          />
        ) : null}

        {activeView === 'review' ? (
          <DailyReviewView
            dueWordIds={dashboard.dueWordIds}
            todayReviewedCount={dashboard.stats.todayReviewedCount}
            dailyGoalCount={dashboard.stats.dailyGoalCount}
            defaultShowRomaji={user.showRomaji}
            onRateWord={handleRateWord}
            onOpenObject={setInspectedObject}
            onNavigate={setActiveView}
          />
        ) : null}

        {activeView === 'words' ? (
          <MyWordsView
            wordProgress={dashboard.words}
            defaultShowRomaji={user.showRomaji}
            onToggleMastery={handleToggleWordMastery}
            onOpenObject={setInspectedObject}
            onNavigate={setActiveView}
          />
        ) : null}

        {activeView === 'lessons' ? (
          <LessonsView
            user={user}
            lessons={lessons}
            selectedLessonId={selectedLessonId}
            onSelectLesson={setSelectedLessonId}
            onLessonCreated={(lesson) => {
              setLessons((prev) => [lesson, ...prev]);
              setSelectedLessonId(lesson.id);
            }}
            onToggleComplete={handleToggleLessonComplete}
            onSaveNotebook={handleSaveNotebook}
            onOpenObject={setInspectedObject}
            onJumpToJlpt={(question, level) => {
              setPendingJlptPrompt({ question, level });
              setActiveView('jlpt');
            }}
          />
        ) : null}

        {activeView === 'speaking' ? (
          <SpeakingView
            user={user}
            onSaveNotebook={handleSaveNotebook}
            onOpenObject={setInspectedObject}
            onSessionSaved={(session) =>
              setPracticeSessions((prev) => [session, ...prev])
            }
          />
        ) : null}

        {activeView === 'jlpt' ? (
          <JlptGuideView
            initialPrompt={pendingJlptPrompt}
            onClearInitialPrompt={() => setPendingJlptPrompt(null)}
            history={jlptHistory}
            onQueryAdded={(record) => setJlptHistory((prev) => [record, ...prev])}
            onSaveNotebook={handleSaveNotebook}
            onBuildLessonFromTopic={handleBuildLessonFromTopic}
          />
        ) : null}

        {activeView === 'notebook' ? (
          <NotebookView
            isAuthenticated={Boolean(user)}
            entries={notebookEntries}
            practiceSessions={practiceSessions}
            onCycleMastery={handleCycleNotebookMastery}
            onDeleteEntry={handleDeleteNotebook}
            onOpenObject={setInspectedObject}
            onOpenAuth={() => setPrefsOpen(true)}
          />
        ) : null}
      </main>

      <footer className="mt-12 border-t border-[#E4DFD3] bg-[#F9F7F2]">
        <div className="mx-auto flex max-w-[1160px] flex-wrap items-center justify-between gap-3 px-5 py-5 text-[12.5px] text-[#5B6068] md:px-8">
          <span className="font-display text-[14px] text-[#1F242B]">Nihongo Sensei</span>
          <span>Step-by-step Japanese vocabulary · 5 words a day</span>
        </div>
      </footer>

      {activeStep ? (
        <StepRunnerModal
          chapter={activeStep.chapter}
          step={activeStep.step}
          defaultShowRomaji={user.showRomaji}
          onClose={() => setActiveStep(null)}
          onOpenObject={setInspectedObject}
          onStepComplete={handleStepComplete}
        />
      ) : null}

      <AuthModal
        open={prefsOpen}
        initialMode="onboarding"
        health={health}
        currentUser={user}
        onClose={() => setPrefsOpen(false)}
        onAuthenticated={(u) => setUser(u)}
        onProfileUpdated={(updated) => setUser(updated)}
        onRetryHealth={refreshHealth}
      />

      <ObjectInspectorModal
        target={inspectedObject}
        onClose={() => setInspectedObject(null)}
        onSaveToNotebook={handleSaveObjectToNotebook}
        isAuthenticated={Boolean(user)}
      />
    </div>
  );
}

export default App;
