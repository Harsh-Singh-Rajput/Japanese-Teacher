import { useMemo, useState } from 'react';
import {
  BookmarkPlus,
  Box,
  CheckCircle2,
  Compass,
  Play,
  Plus,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { RegisterFanScene } from '../three/RegisterFanScene';
import { JapaneseText } from './JapaneseText';
import { apiFetch, playBase64Audio, stopActiveAudio } from '../lib/api';
import { JLPT_LEVELS, TRACK_META } from '../shared/curriculum';
import type {
  CulturalTrack,
  JlptLevel,
  LessonObjectTag,
  LessonRecord,
  NotebookCategory,
  RegisterKey,
  UserProfile,
} from '../shared/types';

interface LessonsViewProps {
  user: UserProfile | null;
  lessons: LessonRecord[];
  selectedLessonId: string | null;
  onSelectLesson: (id: string) => void;
  onLessonCreated: (lesson: LessonRecord, saved: boolean) => void;
  onToggleComplete: (lessonId: string, completed: boolean) => Promise<void>;
  onSaveNotebook: (payload: {
    category: NotebookCategory;
    japanese: string;
    reading: string;
    romaji: string;
    meaning: string;
    register: RegisterKey;
    culturalTip: string;
    sourceLabel?: string;
  }) => Promise<void>;
  onOpenObject: (obj: LessonObjectTag) => void;
  onJumpToJlpt: (question: string, level: JlptLevel) => void;
}

const REGISTER_LABELS: Record<RegisterKey, { title: string; subtitle: string }> = {
  casual: { title: 'Casual', subtitle: 'タメ口 · Close friends' },
  polite: { title: 'Polite', subtitle: 'です/ます · Everyday' },
  keigo: { title: 'Keigo', subtitle: '敬語 · Workplace' },
};

export function LessonsView({
  user,
  lessons,
  selectedLessonId,
  onSelectLesson,
  onLessonCreated,
  onToggleComplete,
  onSaveNotebook,
  onOpenObject,
  onJumpToJlpt,
}: LessonsViewProps) {
  const [trackFilter, setTrackFilter] = useState<CulturalTrack | 'all'>('all');
  const [levelFilter, setLevelFilter] = useState<JlptLevel | 'all'>('all');
  const [showFurigana, setShowFurigana] = useState(user?.showFurigana ?? true);
  const [showRomaji, setShowRomaji] = useState(user?.showRomaji ?? true);
  const [activeRegister, setActiveRegister] = useState<RegisterKey>(
    user?.politenessDefault || 'polite'
  );
  const [speakingLineId, setSpeakingLineId] = useState<string | null>(null);
  const [playingSkit, setPlayingSkit] = useState(false);
  const [busyComplete, setBusyComplete] = useState(false);
  const [toast, setToast] = useState('');

  // Generate Custom Lesson Modal state
  const [genOpen, setGenOpen] = useState(false);
  const [genTopic, setGenTopic] = useState('');
  const [genLevel, setGenLevel] = useState<JlptLevel>(user?.jlptLevel || 'N5');
  const [genTrack, setGenTrack] = useState<CulturalTrack>(user?.track || 'daily-life');
  const [genPoliteness, setGenPoliteness] = useState<RegisterKey>(
    user?.politenessDefault || 'polite'
  );
  const [genBusy, setGenBusy] = useState(false);
  const [genError, setGenError] = useState('');

  const filteredLessons = useMemo(() => {
    return lessons.filter((l) => {
      if (trackFilter !== 'all' && l.track !== trackFilter) return false;
      if (levelFilter !== 'all' && l.jlptLevel !== levelFilter) return false;
      return true;
    });
  }, [lessons, trackFilter, levelFilter]);

  const activeLesson = useMemo(() => {
    const byId = lessons.find((l) => l.id === selectedLessonId);
    if (byId) return byId;
    return filteredLessons[0] || lessons[0] || null;
  }, [lessons, filteredLessons, selectedLessonId]);

  function notify(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 2800);
  }

  async function handleSpeakLine(id: string, text: string, voice: 'Kore' | 'Puck' = 'Kore') {
    if (speakingLineId === id) {
      stopActiveAudio();
      setSpeakingLineId(null);
      return;
    }
    setPlayingSkit(false);
    setSpeakingLineId(id);
    try {
      const res = await apiFetch<{ data: string; mimeType: string }>('/api/voice/tts', {
        method: 'POST',
        body: JSON.stringify({ text, pace: 'natural', voice }),
      });
      await playBase64Audio(res.data, res.mimeType);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to play audio.');
    } finally {
      setSpeakingLineId(null);
    }
  }

  async function handlePlaySkit() {
    if (!activeLesson) return;
    if (playingSkit) {
      stopActiveAudio();
      setPlayingSkit(false);
      return;
    }
    setSpeakingLineId(null);
    setPlayingSkit(true);
    try {
      const res = await apiFetch<{ data: string; mimeType: string }>(
        '/api/voice/dialogue-tts',
        {
          method: 'POST',
          body: JSON.stringify({
            lines: activeLesson.dialogue.slice(0, 6).map((line) => ({
              speaker: line.speaker,
              text: line.japanese,
            })),
          }),
        }
      );
      await playBase64Audio(res.data, res.mimeType);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not play full dialogue.');
    } finally {
      setPlayingSkit(false);
    }
  }

  async function handleGenerateLesson(e: React.FormEvent) {
    e.preventDefault();
    setGenError('');
    setGenBusy(true);
    try {
      const res = await apiFetch<{ lesson: LessonRecord; saved: boolean }>(
        '/api/lessons/generate',
        {
          method: 'POST',
          body: JSON.stringify({
            topic: genTopic,
            jlptLevel: genLevel,
            track: genTrack,
            politeness: genPoliteness,
          }),
        }
      );
      onLessonCreated(res.lesson, res.saved);
      setGenTopic('');
      setGenOpen(false);
      notify(res.saved ? 'Custom lesson saved to your desk.' : 'Preview lesson generated.');
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Could not generate lesson.');
    } finally {
      setGenBusy(false);
    }
  }

  async function handleComplete() {
    if (!activeLesson) return;
    setBusyComplete(true);
    try {
      await onToggleComplete(activeLesson.id, !activeLesson.completed);
      notify(!activeLesson.completed ? 'Marked complete — hanko stamped!' : 'Moved back to active.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Sign in to track lesson completion.');
    } finally {
      setBusyComplete(false);
    }
  }

  const regView = activeLesson?.registers?.[activeRegister];

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 px-5 py-8 md:px-8">
      {/* Header & Actions */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E4DFD3] pb-5">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#5B6068]">
            Personalized Curriculum · Daily Life to Business
          </p>
          <h1 className="mt-1 font-display text-[32px] font-medium tracking-[-0.02em] text-[#1F242B]">
            Lessons & Cultural Nuance
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex cursor-pointer items-center gap-1.5 text-[13px] text-[#5B6068]">
            <input
              type="checkbox"
              checked={showFurigana}
              onChange={(e) => setShowFurigana(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#2E4057]"
            />
            Furigana
          </label>
          <label className="flex cursor-pointer items-center gap-1.5 text-[13px] text-[#5B6068]">
            <input
              type="checkbox"
              checked={showRomaji}
              onChange={(e) => setShowRomaji(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#2E4057]"
            />
            Romaji
          </label>
          <button
            type="button"
            onClick={() => setGenOpen(true)}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-[#2E4057] px-4 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#223144]"
          >
            <Plus className="h-4 w-4" />
            New Custom Lesson
          </button>
        </div>
      </div>

      {/* Filter Bar + Horizontal Lesson Selector */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'daily-life', 'social-casual', 'workplace-keigo', 'business-fluency'] as const).map(
            (t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTrackFilter(t)}
                className={`rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors ${
                  trackFilter === t
                    ? 'bg-[#1F242B] text-white'
                    : 'text-[#5B6068] hover:bg-[#E4DFD3]/45 hover:text-[#1F242B]'
                }`}
              >
                {t === 'all' ? 'All Tracks' : TRACK_META[t].shortLabel}
              </button>
            )
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', ...JLPT_LEVELS] as const).map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setLevelFilter(lvl)}
              className={`rounded-md px-2.5 py-1 font-mono text-[12px] transition-colors ${
                levelFilter === lvl
                  ? 'bg-white text-[#B83B2D] ring-1 ring-[#B83B2D]/40'
                  : 'text-[#5B6068] hover:text-[#1F242B]'
              }`}
            >
              {lvl === 'all' ? 'All' : lvl}
            </button>
          ))}
        </div>
      </div>

      {/* Lesson Strip */}
      <div className="flex gap-3 overflow-x-auto pb-2">
        {filteredLessons.map((lesson) => {
          const active = activeLesson?.id === lesson.id;
          return (
            <button
              key={lesson.id}
              type="button"
              onClick={() => onSelectLesson(lesson.id)}
              className={`min-w-[230px] max-w-[270px] shrink-0 rounded-lg border p-3.5 text-left transition-colors ${
                active
                  ? 'border-[#2E4057] bg-white'
                  : 'border-[#E4DFD3] bg-[#FBF9F4] hover:border-[#2E4057]/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-[#5B6068]">
                <span>
                  {lesson.jlptLevel} · {TRACK_META[lesson.track].shortLabel}
                </span>
                {lesson.completed ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#3B6E5C]" />
                ) : null}
              </div>
              <p className="mt-1.5 line-clamp-1 text-[14px] font-medium text-[#1F242B]">
                {lesson.title}
              </p>
              <p className="mt-0.5 line-clamp-1 text-[12px] text-[#5B6068]">
                {lesson.subtitle}
              </p>
            </button>
          );
        })}
      </div>

      {toast ? (
        <div className="rounded-md border border-[#3B6E5C]/30 bg-[#EEF4F1] px-4 py-2 text-[13px] text-[#275142]">
          {toast}
        </div>
      ) : null}

      {/* Main Split Lesson Stage */}
      {activeLesson ? (
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
          {/* Left: Dialogue Sheet + 3D Register Fan */}
          <div className="space-y-6 lg:col-span-7">
            <div className="washi-sheet p-6 md:p-7">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E4DFD3] pb-5">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#5B6068]">
                    {activeLesson.jlptLevel} · {TRACK_META[activeLesson.track].label} · {activeLesson.estimatedMinutes} min
                  </p>
                  <h2 className="mt-1.5 font-display text-[26px] font-medium tracking-[-0.02em] text-[#1F242B]">
                    {activeLesson.title}
                  </h2>
                  <p className="mt-1 text-[14px] leading-relaxed text-[#5B6068]">
                    {activeLesson.scenarioSummary}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handlePlaySkit}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#E4DFD3] bg-[#F9F7F2] px-3 py-1.5 text-[13px] font-medium text-[#1F242B] hover:border-[#2E4057]"
                  >
                    {playingSkit ? (
                      <>
                        <Square className="h-3.5 w-3.5 text-[#B83B2D]" />
                        Stop Skit
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5 text-[#2E4057]" />
                        Play Dialogue
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={busyComplete}
                    onClick={handleComplete}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors ${
                      activeLesson.completed
                        ? 'border border-[#3B6E5C]/40 bg-[#EEF4F1] text-[#275142]'
                        : 'bg-[#B83B2D] text-white hover:bg-[#9E3125]'
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {activeLesson.completed ? 'Completed' : 'Mark Complete'}
                  </button>
                </div>
              </div>

              {/* Dialogue Rows */}
              <div className="divide-y divide-[#E4DFD3]">
                {activeLesson.dialogue.map((line) => {
                  const isPlaying = speakingLineId === line.id;
                  return (
                    <div key={line.id} className="flex items-start justify-between gap-4 py-4">
                      <div className="min-w-0 flex-1">
                        <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#5B6068]">
                          {line.speakerName}
                          {line.speaker === 'Learner' ? ' · You' : ''}
                        </p>
                        <div className="mt-1">
                          <JapaneseText
                            segments={line.segments}
                            fallbackText={line.japanese}
                            showFurigana={showFurigana}
                            romaji={line.romaji}
                            showRomaji={showRomaji}
                            className="text-[19px]"
                          />
                        </div>
                        <p className="mt-1.5 text-[13.5px] text-[#5B6068]">{line.english}</p>
                        {line.nuanceHint ? (
                          <p className="mt-1.5 text-[12.5px] text-[#9A6B26]">
                            Note: {line.nuanceHint}
                          </p>
                        ) : null}
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          handleSpeakLine(
                            line.id,
                            line.japanese,
                            line.speaker === 'Learner' ? 'Kore' : 'Puck'
                          )
                        }
                        aria-label={`Listen to ${line.speakerName}`}
                        className={`mt-5 flex h-9 w-9 shrink-0 items-center justify-center rounded-md border transition-colors ${
                          isPlaying
                            ? 'border-[#B83B2D] bg-[#F9EAE8] text-[#B83B2D]'
                            : 'border-[#E4DFD3] bg-[#F9F7F2] text-[#2E4057] hover:border-[#2E4057]'
                        }`}
                      >
                        <Volume2 className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 3D Articulated Register Switcher (Sensu Folding Fan) */}
            <div className="washi-sheet overflow-hidden">
              <div className="grid grid-cols-1 md:grid-cols-12">
                <div className="border-b border-[#E4DFD3] bg-[#F2EEE4] md:col-span-5 md:border-b-0 md:border-r">
                  <div className="h-[230px] w-full">
                    <RegisterFanScene
                      register={activeRegister}
                      speakingActive={Boolean(speakingLineId) || playingSkit}
                    />
                  </div>
                </div>

                <div className="flex flex-col justify-between p-5 md:col-span-7">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#5B6068]">
                        Register Comparison
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          onJumpToJlpt(
                            `What grammar and keigo patterns appear in JLPT ${activeLesson.jlptLevel} for ${activeLesson.title}?`,
                            activeLesson.jlptLevel
                          )
                        }
                        className="inline-flex items-center gap-1 text-[12px] font-medium text-[#2E4057] hover:text-[#B83B2D]"
                      >
                        <Compass className="h-3.5 w-3.5" />
                        Verify JLPT info
                      </button>
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-2">
                      {(['casual', 'polite', 'keigo'] as RegisterKey[]).map((key) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setActiveRegister(key)}
                          className={`rounded-md border px-2.5 py-2 text-left transition-colors ${
                            activeRegister === key
                              ? 'border-[#2E4057] bg-[#F9F7F2]'
                              : 'border-[#E4DFD3] bg-white hover:border-[#2E4057]/40'
                          }`}
                        >
                          <p className="text-[13px] font-medium text-[#1F242B]">
                            {REGISTER_LABELS[key].title}
                          </p>
                          <p className="truncate font-jp text-[10.5px] text-[#5B6068]">
                            {REGISTER_LABELS[key].subtitle}
                          </p>
                        </button>
                      ))}
                    </div>

                    {regView ? (
                      <div className="mt-4">
                        <div className="flex items-start justify-between gap-3">
                          <JapaneseText
                            segments={regView.segments}
                            fallbackText={regView.japanese}
                            showFurigana={showFurigana}
                            romaji={regView.romaji}
                            showRomaji={showRomaji}
                            className="text-[19px]"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              handleSpeakLine(`reg-${activeRegister}`, regView.japanese, 'Kore')
                            }
                            aria-label="Play register comparison"
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#E4DFD3] text-[#2E4057] hover:border-[#2E4057]"
                          >
                            <Volume2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <p className="mt-1.5 text-[13.5px] text-[#1F242B]">{regView.english}</p>
                        <p className="mt-2 text-[12.5px] leading-relaxed text-[#5B6068]">
                          {regView.whenToUse}
                        </p>
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Margin: Cultural Notes, Traps, Vocabulary, 3D Objects */}
          <aside className="space-y-6 lg:col-span-5">
            {/* Objects in This Lesson (Dynamic 4-Tier 3D Inspector) */}
            {activeLesson.objects.length > 0 ? (
              <div className="washi-sheet p-5">
                <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#5B6068]">
                  Objects in This Lesson · Interactive 3D
                </p>
                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {activeLesson.objects.map((obj) => (
                    <button
                      key={obj.slug}
                      type="button"
                      onClick={() => onOpenObject(obj)}
                      className="flex items-start justify-between gap-2 rounded-md border border-[#E4DFD3] bg-[#F9F7F2] p-3 text-left transition-colors hover:border-[#2E4057]"
                    >
                      <div className="min-w-0">
                        <p className="font-jp text-[16px] font-medium text-[#1F242B]">
                          {obj.labelJp}
                        </p>
                        <p className="truncate font-mono text-[11px] text-[#5B6068]">
                          {obj.romaji}
                        </p>
                        <p className="truncate text-[12.5px] text-[#1F242B]">{obj.meaning}</p>
                      </div>
                      <Box className="mt-0.5 h-4 w-4 shrink-0 text-[#B83B2D]" />
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Cultural Notes */}
            <div className="washi-sheet p-5">
              <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#9A6B26]">
                Cultural Notes
              </p>
              <ul className="mt-3 space-y-2.5">
                {activeLesson.culturalNotes.map((note, idx) => (
                  <li
                    key={idx}
                    className="border-b border-[#E4DFD3]/70 pb-2.5 text-[13.5px] leading-relaxed text-[#1F242B] last:border-b-0 last:pb-0"
                  >
                    {note}
                  </li>
                ))}
              </ul>
            </div>

            {/* Textbook Traps */}
            {activeLesson.textbookTraps.length > 0 ? (
              <div className="washi-sheet p-5">
                <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#5B6068]">
                  Textbook vs. Real Japan
                </p>
                <div className="mt-3 space-y-3.5">
                  {activeLesson.textbookTraps.map((trap, idx) => (
                    <div key={idx} className="rounded-md bg-[#F9F7F2] p-3.5 text-[13px]">
                      <p className="text-[#5B6068]">
                        <span className="font-mono text-[11px] uppercase">Textbook: </span>
                        <span className="font-jp line-through">{trap.textbook}</span>
                      </p>
                      <p className="mt-1 text-[#1F242B]">
                        <span className="font-mono text-[11px] uppercase text-[#3B6E5C]">
                          Natural:{' '}
                        </span>
                        <span className="font-jp font-medium">{trap.natural}</span>
                      </p>
                      <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#5B6068]">
                        {trap.why}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Vocabulary */}
            <div className="washi-sheet p-5">
              <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#5B6068]">
                Key Vocabulary
              </p>
              <div className="mt-3 divide-y divide-[#E4DFD3]">
                {activeLesson.vocabulary.map((vocab, idx) => (
                  <div key={idx} className="flex items-start justify-between gap-3 py-3">
                    <div>
                      <p className="font-jp text-[16px] font-medium text-[#1F242B]">
                        {vocab.word}{' '}
                        <span className="font-mono text-[11.5px] font-normal text-[#5B6068]">
                          {vocab.reading} · {vocab.romaji}
                        </span>
                      </p>
                      <p className="mt-0.5 text-[13px] text-[#1F242B]">{vocab.meaning}</p>
                      <p className="mt-0.5 text-[12px] text-[#5B6068]">{vocab.note}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onSaveNotebook({
                          category: 'vocabulary',
                          japanese: vocab.word,
                          reading: vocab.reading,
                          romaji: vocab.romaji,
                          meaning: vocab.meaning,
                          register: vocab.register,
                          culturalTip: vocab.note,
                          sourceLabel: activeLesson.title,
                        })
                          .then(() => notify(`Saved「${vocab.word}」to Notebook.`))
                          .catch((err) =>
                            notify(err instanceof Error ? err.message : 'Sign in to save notes.')
                          )
                      }
                      aria-label={`Save ${vocab.word} to notebook`}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#E4DFD3] text-[#2E4057] hover:border-[#2E4057]"
                    >
                      <BookmarkPlus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </div>
      ) : null}

      {/* Custom Lesson Generator Modal */}
      {genOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F242B]/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleGenerateLesson}
            className="relative w-full max-w-lg space-y-4 rounded-lg border border-[#E4DFD3] bg-[#F9F7F2] p-6 shadow-xl"
          >
            <button
              type="button"
              onClick={() => setGenOpen(false)}
              aria-label="Close modal"
              className="absolute right-4 top-4 rounded-md p-1.5 text-[#5B6068] hover:text-[#1F242B]"
            >
              <X className="h-4 w-4" />
            </button>
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#5B6068]">
                Custom Scenario
              </p>
              <h2 className="mt-1 font-display text-[24px] font-medium text-[#1F242B]">
                Build a tailored lesson
              </h2>
            </div>

            <div>
              <label htmlFor="gen-topic" className="block text-[13px] font-medium text-[#1F242B]">
                Real-life situation or goal
              </label>
              <input
                id="gen-topic"
                type="text"
                required
                minLength={3}
                value={genTopic}
                onChange={(e) => setGenTopic(e.target.value)}
                placeholder="e.g., Buying a Shinkansen ticket in Tokyo, apologizing for a late report..."
                className="mt-1.5 w-full rounded-md border border-[#E4DFD3] bg-white px-3 py-2 text-[14px] text-[#1F242B] outline-none focus:border-[#2E4057]"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-[12px] font-medium text-[#5B6068]">Level</label>
                <select
                  value={genLevel}
                  onChange={(e) => setGenLevel(e.target.value as JlptLevel)}
                  className="mt-1 w-full rounded-md border border-[#E4DFD3] bg-white px-2.5 py-2 font-mono text-[13px] text-[#1F242B]"
                >
                  {JLPT_LEVELS.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#5B6068]">Track</label>
                <select
                  value={genTrack}
                  onChange={(e) => setGenTrack(e.target.value as CulturalTrack)}
                  className="mt-1 w-full rounded-md border border-[#E4DFD3] bg-white px-2.5 py-2 text-[13px] text-[#1F242B]"
                >
                  {(Object.keys(TRACK_META) as CulturalTrack[]).map((t) => (
                    <option key={t} value={t}>
                      {TRACK_META[t].shortLabel}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#5B6068]">Register</label>
                <select
                  value={genPoliteness}
                  onChange={(e) => setGenPoliteness(e.target.value as RegisterKey)}
                  className="mt-1 w-full rounded-md border border-[#E4DFD3] bg-white px-2.5 py-2 text-[13px] text-[#1F242B]"
                >
                  <option value="casual">Casual</option>
                  <option value="polite">Polite</option>
                  <option value="keigo">Keigo</option>
                </select>
              </div>
            </div>

            {genError ? <p className="text-[13px] text-[#B83B2D]">{genError}</p> : null}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setGenOpen(false)}
                className="rounded-md border border-[#E4DFD3] bg-white px-4 py-2 text-[13px] font-medium text-[#5B6068]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={genBusy}
                className="rounded-md bg-[#2E4057] px-5 py-2 text-[13px] font-medium text-white hover:bg-[#223144] disabled:opacity-60"
              >
                {genBusy ? 'Generating...' : 'Generate Lesson'}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
