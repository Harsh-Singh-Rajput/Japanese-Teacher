import { useState } from 'react';
import { ArrowRight, Box, CheckCircle2, RotateCcw, Volume2 } from 'lucide-react';
import { apiFetch, playBase64Audio } from '../lib/api';
import { WORD_BY_ID } from '../shared/beginnerPath';
import { findCuratedObject } from '../shared/objects3dManifest';
import type {
  AppView,
  LessonObjectTag,
  ReviewRating,
  VocabWord,
} from '../shared/types';

interface DailyReviewViewProps {
  dueWordIds: string[];
  todayReviewedCount: number;
  dailyGoalCount: number;
  defaultShowRomaji: boolean;
  onRateWord: (wordId: string, rating: ReviewRating) => Promise<void>;
  onOpenObject: (obj: LessonObjectTag) => void;
  onNavigate: (view: AppView) => void;
}

export function DailyReviewView({
  dueWordIds,
  todayReviewedCount,
  dailyGoalCount,
  defaultShowRomaji,
  onRateWord,
  onOpenObject,
  onNavigate,
}: DailyReviewViewProps) {
  // Show a calm batch of at most 5 words per session
  const [sessionIds] = useState<string[]>(() => dueWordIds.slice(0, 5));
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [showRomaji, setShowRomaji] = useState(defaultShowRomaji);
  const [playing, setPlaying] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const words = sessionIds.map((id) => WORD_BY_ID[id]).filter(Boolean);
  const current: VocabWord | undefined = words[index];
  const isDone = words.length === 0 || index >= words.length;

  async function speak(text: string) {
    setPlaying(true);
    try {
      const res = await apiFetch<{ data: string; mimeType: string }>('/api/voice/tts', {
        method: 'POST',
        body: JSON.stringify({ text, pace: 'natural', voice: 'Kore' }),
      });
      await playBase64Audio(res.data, res.mimeType);
    } catch {
      // Quiet audio failure
    } finally {
      setPlaying(false);
    }
  }

  function handleInspect3D(word: VocabWord) {
    if (!word.objectSlug) return;
    const curated = findCuratedObject(word.objectSlug);
    onOpenObject(
      curated
        ? {
            slug: curated.slug,
            labelJp: curated.japaneseLabel,
            reading: curated.reading,
            romaji: curated.romaji,
            meaning: curated.meaning,
            etiquetteTip: curated.etiquetteTip,
          }
        : {
            slug: word.objectSlug,
            labelJp: word.japanese,
            reading: word.reading,
            romaji: word.romaji,
            meaning: word.meaning,
            etiquetteTip: word.tip || '',
          }
    );
  }

  async function handleRate(rating: ReviewRating) {
    if (!current) return;
    setSubmitting(true);
    setError('');
    try {
      await onRateWord(current.id, rating);
      setFlipped(false);
      setIndex((i) => i + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save review.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-5 py-10 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E4DFD3] pb-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#5B6068]">
            Spaced Repetition · Daily Goal {Math.min(todayReviewedCount, dailyGoalCount)} /{' '}
            {dailyGoalCount}
          </p>
          <h1 className="mt-1 font-display text-[30px] font-medium tracking-[-0.02em] text-[#1F242B]">
            Today&rsquo;s 5 Words
          </h1>
        </div>

        <label className="flex cursor-pointer items-center gap-1.5 text-[13px] text-[#5B6068]">
          <input
            type="checkbox"
            checked={showRomaji}
            onChange={(e) => setShowRomaji(e.target.checked)}
            className="h-3.5 w-3.5 accent-[#2E4057]"
          />
          Romaji
        </label>
      </div>

      {error ? (
        <div className="rounded-md border border-[#B83B2D]/35 bg-[#F9EAE8] px-4 py-2.5 text-[13px] text-[#7D241A]">
          {error}
        </div>
      ) : null}

      {isDone ? (
        <div className="washi-sheet space-y-4 p-10 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-[#3B6E5C]" />
          <h2 className="font-display text-[26px] font-medium text-[#1F242B]">
            All caught up for today!
          </h2>
          <p className="mx-auto max-w-md text-[14.5px] leading-relaxed text-[#5B6068]">
            {words.length > 0
              ? 'Great job completing your 5 review cards. Your next review dates are saved in MongoDB.'
              : 'You have no words due right now. Start your next 5-word step on your path to add fresh vocabulary.'}
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => onNavigate('path')}
              className="inline-flex items-center gap-2 rounded-md bg-[#2E4057] px-5 py-2.5 text-[14px] font-medium text-white hover:bg-[#223144]"
            >
              Continue on My Path
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : current ? (
        <div className="washi-sheet space-y-6 p-7 md:p-10">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#5B6068]">
              Card {index + 1} of {words.length}
            </span>
            {current.objectSlug ? (
              <button
                type="button"
                onClick={() => handleInspect3D(current)}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#E4DFD3] bg-[#F9F7F2] px-3 py-1 text-[12.5px] font-medium text-[#2E4057] hover:border-[#2E4057]"
              >
                <Box className="h-3.5 w-3.5 text-[#B83B2D]" />
                Inspect in 3D
              </button>
            ) : null}
          </div>

          <div className="py-6 text-center">
            <p className="font-jp text-[46px] font-medium leading-tight text-[#1F242B]">
              {current.japanese}
            </p>
            {flipped && current.reading !== current.japanese ? (
              <p className="mt-1 font-jp text-[18px] text-[#5B6068]">{current.reading}</p>
            ) : null}
            {showRomaji ? (
              <p className="mt-1 font-mono text-[14px] text-[#5B6068]">{current.romaji}</p>
            ) : null}

            <button
              type="button"
              disabled={playing}
              onClick={() => speak(current.japanese)}
              className="mt-5 inline-flex items-center gap-2 rounded-md border border-[#E4DFD3] bg-[#F9F7F2] px-4 py-2 text-[13.5px] font-medium text-[#1F242B] hover:border-[#2E4057] disabled:opacity-60"
            >
              <Volume2 className="h-4 w-4 text-[#B83B2D]" />
              {playing ? 'Playing...' : 'Listen'}
            </button>

            {flipped ? (
              <div className="mt-7 space-y-2 border-t border-[#E4DFD3] pt-6">
                <p className="font-display text-[26px] font-medium text-[#2E4057]">
                  {current.meaning}
                </p>
                <p className="font-jp text-[16px] text-[#1F242B]">{current.exampleJp}</p>
                <p className="text-[13.5px] text-[#5B6068]">{current.exampleEn}</p>
                {current.tip ? (
                  <p className="pt-1 text-[12.5px] text-[#9A6B26]">Tip: {current.tip}</p>
                ) : null}
              </div>
            ) : null}
          </div>

          {!flipped ? (
            <button
              type="button"
              onClick={() => setFlipped(true)}
              className="flex w-full items-center justify-center gap-2 rounded-md bg-[#2E4057] py-3 text-[14.5px] font-medium text-white hover:bg-[#223144]"
            >
              <RotateCcw className="h-4 w-4" />
              Show Meaning
            </button>
          ) : (
            <div className="grid grid-cols-3 gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleRate('again')}
                className="rounded-md border border-[#B83B2D]/40 bg-[#F9EAE8] py-3 text-center transition-colors hover:border-[#B83B2D] disabled:opacity-60"
              >
                <p className="text-[14px] font-medium text-[#7D241A]">Again</p>
                <p className="font-mono text-[11px] text-[#7D241A]/80">In 5 min</p>
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleRate('good')}
                className="rounded-md border border-[#2E4057]/40 bg-[#EEF2F6] py-3 text-center transition-colors hover:border-[#2E4057] disabled:opacity-60"
              >
                <p className="text-[14px] font-medium text-[#2E4057]">Good</p>
                <p className="font-mono text-[11px] text-[#2E4057]/80">Soon</p>
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleRate('easy')}
                className="rounded-md border border-[#3B6E5C]/40 bg-[#EEF4F1] py-3 text-center transition-colors hover:border-[#3B6E5C] disabled:opacity-60"
              >
                <p className="text-[14px] font-medium text-[#275142]">Easy</p>
                <p className="font-mono text-[11px] text-[#275142]/80">Later</p>
              </button>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
