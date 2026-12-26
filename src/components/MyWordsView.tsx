import { useMemo, useState } from 'react';
import { Box, CheckCircle2, Search, Volume2 } from 'lucide-react';
import { apiFetch, playBase64Audio } from '../lib/api';
import { WORD_BY_ID } from '../shared/beginnerPath';
import { findCuratedObject } from '../shared/objects3dManifest';
import type {
  AppView,
  LessonObjectTag,
  MasteryStatus,
  VocabProgressRecord,
  VocabWord,
} from '../shared/types';

interface MyWordsViewProps {
  wordProgress: VocabProgressRecord[];
  defaultShowRomaji: boolean;
  onToggleMastery: (wordId: string, next: MasteryStatus) => Promise<void>;
  onOpenObject: (obj: LessonObjectTag) => void;
  onNavigate: (view: AppView) => void;
}

const NEXT_STATUS: Record<MasteryStatus, MasteryStatus> = {
  learning: 'practiced',
  practiced: 'mastered',
  mastered: 'learning',
};

const LABEL_MAP: Record<MasteryStatus, string> = {
  learning: 'Learning',
  practiced: 'Practiced',
  mastered: 'Mastered',
};

export function MyWordsView({
  wordProgress,
  defaultShowRomaji,
  onToggleMastery,
  onOpenObject,
  onNavigate,
}: MyWordsViewProps) {
  const [filter, setFilter] = useState<'all' | MasteryStatus>('all');
  const [query, setQuery] = useState('');
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return wordProgress
      .map((prog) => ({ prog, word: WORD_BY_ID[prog.wordId] }))
      .filter((entry): entry is { prog: VocabProgressRecord; word: VocabWord } =>
        Boolean(entry.word)
      )
      .filter(({ prog }) => (filter === 'all' ? true : prog.mastery === filter))
      .filter(({ word }) => {
        if (!q) return true;
        return (
          word.japanese.toLowerCase().includes(q) ||
          word.reading.toLowerCase().includes(q) ||
          word.romaji.toLowerCase().includes(q) ||
          word.meaning.toLowerCase().includes(q)
        );
      });
  }, [wordProgress, filter, query]);

  const masteredCount = wordProgress.filter((w) => w.mastery === 'mastered').length;

  async function speak(word: VocabWord) {
    setSpeakingId(word.id);
    try {
      const res = await apiFetch<{ data: string; mimeType: string }>('/api/voice/tts', {
        method: 'POST',
        body: JSON.stringify({ text: word.japanese, pace: 'natural', voice: 'Kore' }),
      });
      await playBase64Audio(res.data, res.mimeType);
    } catch {
      // Quiet fallback
    } finally {
      setSpeakingId(null);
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

  return (
    <div className="mx-auto max-w-[1160px] space-y-6 px-5 py-8 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E4DFD3] pb-5">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#5B6068]">
            {wordProgress.length} started · {masteredCount} mastered
          </p>
          <h1 className="mt-1 font-display text-[32px] font-medium tracking-[-0.02em] text-[#1F242B]">
            My Words
          </h1>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#5B6068]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search word or meaning..."
            className="w-full rounded-md border border-[#E4DFD3] bg-white py-2 pl-9 pr-3 text-[13.5px] text-[#1F242B] outline-none focus:border-[#2E4057]"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(['all', 'learning', 'practiced', 'mastered'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setFilter(status)}
              className={`rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors ${
                filter === status
                  ? 'bg-[#2E4057] text-white'
                  : 'text-[#5B6068] hover:bg-[#E4DFD3]/45 hover:text-[#1F242B]'
              }`}
            >
              {status === 'all' ? 'All' : LABEL_MAP[status]}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => onNavigate('notebook')}
          className="text-[13px] font-medium text-[#5B6068] underline decoration-[#E4DFD3] underline-offset-4 hover:text-[#1F242B]"
        >
          Open Studio Notebook Archive
        </button>
      </div>

      {items.length === 0 ? (
        <div className="washi-sheet p-10 text-center">
          <p className="text-[14.5px] text-[#5B6068]">
            {wordProgress.length === 0
              ? 'Finish your first 5-word step on your path to see words collected here.'
              : 'No words match your current filter.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {items.map(({ prog, word }) => (
            <article key={word.id} className="washi-sheet flex flex-col justify-between p-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-[#5B6068]">
                    {word.partOfSpeech}
                  </span>
                  <button
                    type="button"
                    onClick={() => onToggleMastery(word.id, NEXT_STATUS[prog.mastery])}
                    className={`inline-flex items-center gap-1 font-mono text-[11px] font-medium transition-colors ${
                      prog.mastery === 'mastered'
                        ? 'text-[#3B6E5C]'
                        : prog.mastery === 'practiced'
                        ? 'text-[#9A6B26]'
                        : 'text-[#5B6068] hover:text-[#1F242B]'
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {LABEL_MAP[prog.mastery]}
                  </button>
                </div>

                <p className="mt-2 font-jp text-[26px] font-medium text-[#1F242B]">
                  {word.japanese}
                </p>
                {defaultShowRomaji ? (
                  <p className="mt-0.5 font-mono text-[11.5px] text-[#5B6068]">{word.romaji}</p>
                ) : null}
                <p className="mt-1.5 text-[14.5px] font-medium text-[#2E4057]">{word.meaning}</p>
              </div>

              <div className="mt-4 flex items-center gap-2 border-t border-[#E4DFD3] pt-3">
                <button
                  type="button"
                  onClick={() => speak(word)}
                  aria-label={`Hear ${word.japanese}`}
                  className={`flex h-8 w-8 items-center justify-center rounded-md border border-[#E4DFD3] transition-colors ${
                    speakingId === word.id
                      ? 'border-[#B83B2D] text-[#B83B2D]'
                      : 'text-[#2E4057] hover:border-[#2E4057]'
                  }`}
                >
                  <Volume2 className="h-3.5 w-3.5" />
                </button>
                {word.objectSlug ? (
                  <button
                    type="button"
                    onClick={() => handleInspect3D(word)}
                    className="inline-flex items-center gap-1 rounded-md border border-[#E4DFD3] px-2.5 py-1.5 text-[12px] font-medium text-[#2E4057] hover:border-[#2E4057]"
                  >
                    <Box className="h-3.5 w-3.5 text-[#B83B2D]" />
                    View 3D
                  </button>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
