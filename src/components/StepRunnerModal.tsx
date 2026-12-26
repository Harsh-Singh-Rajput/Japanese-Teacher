import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Box,
  CheckCircle2,
  Headphones,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import { apiFetch, playBase64Audio } from '../lib/api';
import { getDistractors, getWordsForStep } from '../shared/beginnerPath';
import { findCuratedObject } from '../shared/objects3dManifest';
import type {
  LessonObjectTag,
  VocabChapter,
  VocabStep,
  VocabWord,
} from '../shared/types';

interface StepRunnerModalProps {
  chapter: VocabChapter;
  step: VocabStep;
  defaultShowRomaji: boolean;
  onClose: () => void;
  onOpenObject: (obj: LessonObjectTag) => void;
  onStepComplete: (chapterId: string, stepId: string, quizScore: number) => Promise<{
    chapterDone: boolean;
    unlockedChapterId: string | null;
  }>;
}

interface QuizQuestion {
  id: string;
  kind: 'meaning' | 'listening';
  target: VocabWord;
  options: VocabWord[];
}

function buildQuizQuestions(words: VocabWord[]): QuizQuestion[] {
  const meaningQs: QuizQuestion[] = words.slice(0, 3).map((target, idx) => {
    const dist = getDistractors(target, 3);
    const merged = [target, ...dist].sort((a, b) =>
      ((a.id.charCodeAt(2) + idx) % 11) - ((b.id.charCodeAt(2) + idx) % 11)
    );
    return { id: `m_${target.id}`, kind: 'meaning', target, options: merged };
  });

  const listenQs: QuizQuestion[] = words.slice(3, 5).map((target, idx) => {
    const dist = getDistractors(target, 3);
    const merged = [target, ...dist].sort((a, b) =>
      ((a.id.charCodeAt(3) + idx) % 9) - ((b.id.charCodeAt(3) + idx) % 9)
    );
    return { id: `l_${target.id}`, kind: 'listening', target, options: merged };
  });

  return [...meaningQs, ...listenQs];
}

export function StepRunnerModal({
  chapter,
  step,
  defaultShowRomaji,
  onClose,
  onOpenObject,
  onStepComplete,
}: StepRunnerModalProps) {
  const words = useMemo(() => getWordsForStep(step.id), [step.id]);
  const questions = useMemo(() => buildQuizQuestions(words), [words]);

  const [phase, setPhase] = useState<'learn' | 'quiz' | 'done'>('learn');
  const [cardIdx, setCardIdx] = useState(0);
  const [quizIdx, setQuizIdx] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [showRomaji, setShowRomaji] = useState(defaultShowRomaji);
  const [playingAudio, setPlayingAudio] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [unlockedNext, setUnlockedNext] = useState(false);

  const totalItems = words.length + questions.length;
  const completedItems = phase === 'learn' ? cardIdx : phase === 'quiz' ? words.length + quizIdx : totalItems;
  const progressPct = Math.round((completedItems / Math.max(1, totalItems)) * 100);

  async function speak(text: string) {
    setPlayingAudio(true);
    try {
      const res = await apiFetch<{ data: string; mimeType: string }>('/api/voice/tts', {
        method: 'POST',
        body: JSON.stringify({ text, pace: 'slow', voice: 'Kore' }),
      });
      await playBase64Audio(res.data, res.mimeType);
    } catch {
      // Quiet fallback so learner can continue smoothly
    } finally {
      setPlayingAudio(false);
    }
  }

  function openLinkedObject(word: VocabWord) {
    if (!word.objectSlug) return;
    const curated = findCuratedObject(word.objectSlug);
    if (curated) {
      onOpenObject({
        slug: curated.slug,
        labelJp: curated.japaneseLabel,
        reading: curated.reading,
        romaji: curated.romaji,
        meaning: curated.meaning,
        etiquetteTip: curated.etiquetteTip,
      });
    } else {
      onOpenObject({
        slug: word.objectSlug,
        labelJp: word.japanese,
        reading: word.reading,
        romaji: word.romaji,
        meaning: word.meaning,
        etiquetteTip: word.tip || '',
      });
    }
  }

  async function finishStep(finalCorrect: number) {
    const score = Math.round((finalCorrect / Math.max(1, questions.length)) * 100);
    setSaving(true);
    setSaveError('');
    try {
      const res = await onStepComplete(chapter.id, step.id, score);
      setUnlockedNext(Boolean(res.unlockedChapterId));
      setPhase('done');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not save progress to MongoDB.');
      setPhase('done');
    } finally {
      setSaving(false);
    }
  }

  const currentWord = words[cardIdx];
  const currentQ = questions[quizIdx];

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#F9F7F2]"
      role="dialog"
      aria-modal="true"
      aria-label={`${step.title} lesson runner`}
    >
      {/* Calm Top Progress Bar */}
      <div className="mx-auto flex h-16 w-full max-w-3xl items-center gap-4 px-5">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close lesson"
          className="rounded-md p-2 text-[#5B6068] hover:bg-[#E4DFD3]/50 hover:text-[#1F242B]"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#E4DFD3]">
          <div
            className="h-full rounded-full bg-[#B83B2D] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <label className="flex shrink-0 cursor-pointer items-center gap-1.5 text-[12.5px] text-[#5B6068]">
          <input
            type="checkbox"
            checked={showRomaji}
            onChange={(e) => setShowRomaji(e.target.checked)}
            className="h-3.5 w-3.5 accent-[#2E4057]"
          />
          Romaji
        </label>
      </div>

      {/* Single Centered Learning Card */}
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-5 pb-10">
        {phase === 'learn' && currentWord ? (
          <div className="washi-sheet space-y-6 p-7 md:p-10">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#5B6068]">
                Learn · Word {cardIdx + 1} of {words.length} · {currentWord.partOfSpeech}
              </span>
              {currentWord.objectSlug ? (
                <button
                  type="button"
                  onClick={() => openLinkedObject(currentWord)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#E4DFD3] bg-[#F9F7F2] px-3 py-1 text-[12.5px] font-medium text-[#2E4057] hover:border-[#2E4057]"
                >
                  <Box className="h-3.5 w-3.5 text-[#B83B2D]" />
                  Inspect in 3D
                </button>
              ) : null}
            </div>

            {/* Optional Hiragana primer on the very first card */}
            {cardIdx === 0 && step.kanaTip ? (
              <div className="rounded-md bg-[#FBF4E6] px-4 py-3 text-[13px] text-[#5C4115]">
                <span className="font-jp text-[16px] font-medium tracking-[0.15em]">
                  {step.kanaTip.chars}
                </span>
                <p className="mt-1 leading-relaxed">{step.kanaTip.note}</p>
              </div>
            ) : null}

            <div className="py-3 text-center">
              <p className="font-jp text-[44px] font-medium leading-tight text-[#1F242B] md:text-[52px]">
                {currentWord.japanese}
              </p>
              {currentWord.reading !== currentWord.japanese ? (
                <p className="mt-1 font-jp text-[18px] text-[#5B6068]">{currentWord.reading}</p>
              ) : null}
              {showRomaji ? (
                <p className="mt-1 font-mono text-[14px] text-[#5B6068]">{currentWord.romaji}</p>
              ) : null}
              <p className="mt-4 font-display text-[26px] font-medium text-[#2E4057]">
                {currentWord.meaning}
              </p>

              <button
                type="button"
                disabled={playingAudio}
                onClick={() => speak(currentWord.japanese)}
                className="mt-5 inline-flex items-center gap-2 rounded-md border border-[#E4DFD3] bg-[#F9F7F2] px-4 py-2 text-[13.5px] font-medium text-[#1F242B] hover:border-[#2E4057] disabled:opacity-60"
              >
                <Volume2 className="h-4 w-4 text-[#B83B2D]" />
                {playingAudio ? 'Playing...' : 'Hear pronunciation'}
              </button>
            </div>

            <div className="border-t border-[#E4DFD3] pt-4 text-center">
              <p className="font-jp text-[16px] text-[#1F242B]">{currentWord.exampleJp}</p>
              {showRomaji ? (
                <p className="mt-0.5 font-mono text-[12px] text-[#5B6068]">
                  {currentWord.exampleRomaji}
                </p>
              ) : null}
              <p className="mt-1 text-[13.5px] text-[#5B6068]">{currentWord.exampleEn}</p>
              {currentWord.tip ? (
                <p className="mt-2.5 text-[12.5px] text-[#9A6B26]">Tip: {currentWord.tip}</p>
              ) : null}
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                disabled={cardIdx === 0}
                onClick={() => setCardIdx((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-[13.5px] text-[#5B6068] hover:text-[#1F242B] disabled:opacity-35"
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>

              <button
                type="button"
                onClick={() => {
                  if (cardIdx + 1 < words.length) {
                    setCardIdx((i) => i + 1);
                  } else {
                    setPhase('quiz');
                    setQuizIdx(0);
                    setSelectedId(null);
                  }
                }}
                className="inline-flex items-center gap-2 rounded-md bg-[#2E4057] px-6 py-2.5 text-[14px] font-medium text-white hover:bg-[#223144]"
              >
                {cardIdx + 1 < words.length ? 'Next word' : 'Start quick quiz'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : null}

        {phase === 'quiz' && currentQ ? (
          <div className="washi-sheet space-y-6 p-7 md:p-10">
            <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#5B6068]">
              Quick Check · {quizIdx + 1} of {questions.length} ·{' '}
              {currentQ.kind === 'listening' ? 'Listening' : 'Meaning'}
            </p>

            {currentQ.kind === 'listening' ? (
              <div className="py-4 text-center">
                <p className="font-display text-[22px] font-medium text-[#1F242B]">
                  Which word did you hear?
                </p>
                <button
                  type="button"
                  disabled={playingAudio}
                  onClick={() => speak(currentQ.target.japanese)}
                  className="mt-4 inline-flex items-center gap-2 rounded-md bg-[#2E4057] px-6 py-3 text-[14px] font-medium text-white hover:bg-[#223144] disabled:opacity-60"
                >
                  <Headphones className="h-4 w-4" />
                  {playingAudio ? 'Playing...' : 'Play audio'}
                </button>
              </div>
            ) : (
              <div className="py-2 text-center">
                <p className="text-[13.5px] text-[#5B6068]">What does this mean?</p>
                <p className="mt-2 font-jp text-[40px] font-medium text-[#1F242B]">
                  {currentQ.target.japanese}
                </p>
                {showRomaji ? (
                  <p className="mt-1 font-mono text-[13.5px] text-[#5B6068]">
                    {currentQ.target.romaji}
                  </p>
                ) : null}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {currentQ.options.map((opt) => {
                const chosen = selectedId === opt.id;
                const isCorrect = opt.id === currentQ.target.id;
                const revealed = selectedId !== null;
                let style =
                  'border-[#E4DFD3] bg-[#F9F7F2] text-[#1F242B] hover:border-[#2E4057]';
                if (revealed) {
                  if (isCorrect) style = 'border-[#3B6E5C] bg-[#EEF4F1] text-[#275142]';
                  else if (chosen) style = 'border-[#B83B2D] bg-[#F9EAE8] text-[#7D241A]';
                  else style = 'border-[#E4DFD3] bg-white opacity-60';
                }

                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={revealed}
                    onClick={() => {
                      setSelectedId(opt.id);
                      if (isCorrect) {
                        setCorrectCount((c) => c + 1);
                        speak(currentQ.target.japanese);
                      }
                    }}
                    className={`flex items-center justify-between gap-3 rounded-md border px-4 py-3.5 text-left text-[15px] font-medium transition-colors ${style}`}
                  >
                    <span className={currentQ.kind === 'listening' ? 'font-jp text-[18px]' : ''}>
                      {currentQ.kind === 'listening' ? opt.japanese : opt.meaning}
                    </span>
                    {revealed && isCorrect ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[#3B6E5C]" />
                    ) : null}
                    {revealed && chosen && !isCorrect ? (
                      <XCircle className="h-4 w-4 shrink-0 text-[#B83B2D]" />
                    ) : null}
                  </button>
                );
              })}
            </div>

            {selectedId !== null ? (
              <div className="flex items-center justify-between border-t border-[#E4DFD3] pt-4">
                <p className="text-[13.5px] font-medium text-[#1F242B]">
                  {selectedId === currentQ.target.id
                    ? `Nice! ${currentQ.target.japanese} = ${currentQ.target.meaning}`
                    : `Answer: ${currentQ.target.japanese} (${currentQ.target.meaning})`}
                </p>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    if (quizIdx + 1 < questions.length) {
                      setQuizIdx((i) => i + 1);
                      setSelectedId(null);
                    } else {
                      finishStep(correctCount);
                    }
                  }}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-[#2E4057] px-5 py-2 text-[13.5px] font-medium text-white hover:bg-[#223144] disabled:opacity-60"
                >
                  {saving
                    ? 'Saving...'
                    : quizIdx + 1 < questions.length
                    ? 'Continue'
                    : 'Finish Step'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            ) : null}
          </div>
        ) : null}

        {phase === 'done' ? (
          <div className="washi-sheet space-y-5 p-8 text-center md:p-10">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-md border-2 border-[#B83B2D] font-jp text-[26px] font-medium text-[#B83B2D]">
              済
            </div>
            <h2 className="font-display text-[30px] font-medium text-[#1F242B]">
              Step complete!
            </h2>
            <p className="text-[15px] text-[#5B6068]">
              You learned {words.length} new words and scored{' '}
              <span className="font-mono font-medium text-[#1F242B]">
                {correctCount} / {questions.length}
              </span>{' '}
              on the recall check.
            </p>
            {unlockedNext ? (
              <p className="text-[13.5px] font-medium text-[#3B6E5C]">
                The next chapter on your path is now unlocked.
              </p>
            ) : null}
            {saveError ? <p className="text-[13px] text-[#B83B2D]">{saveError}</p> : null}
            <p className="text-[13px] text-[#5B6068]">
              These words have been added to <strong>Today&rsquo;s 5</strong> for gentle future review.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-2 inline-flex items-center gap-2 rounded-md bg-[#2E4057] px-6 py-2.5 text-[14px] font-medium text-white hover:bg-[#223144]"
            >
              Back to My Path
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
