import { useEffect, useState } from 'react';
import {
  BookmarkPlus,
  BookOpen,
  ExternalLink,
  Search,
} from 'lucide-react';
import { JlptOrbitScene } from '../three/JlptOrbitScene';
import { apiFetch, isSafeHttpUrl } from '../lib/api';
import { JLPT_LEVELS } from '../shared/curriculum';
import type {
  JlptLevel,
  JlptQueryRecord,
  NotebookCategory,
  RegisterKey,
} from '../shared/types';

interface JlptGuideViewProps {
  initialPrompt?: { question: string; level: JlptLevel } | null;
  onClearInitialPrompt: () => void;
  history: JlptQueryRecord[];
  onQueryAdded: (record: JlptQueryRecord, saved: boolean) => void;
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
  onBuildLessonFromTopic: (topic: string, level: JlptLevel) => Promise<void>;
}

const STARTER_PROMPTS: Array<{ label: string; question: string; level: JlptLevel | 'all' }> = [
  {
    label: 'Next JLPT exam dates',
    question: 'What are the upcoming JLPT exam dates and registration deadlines worldwide?',
    level: 'all',
  },
  {
    label: 'N3 passing scores',
    question: 'What are the section and total passing scores for JLPT N3 and how does scaled scoring work?',
    level: 'N3',
  },
  {
    label: 'N2 vs N1 study hours',
    question: 'How many study hours and vocabulary items separate JLPT N2 from JLPT N1?',
    level: 'N2',
  },
  {
    label: 'JLPT fees & formats',
    question: 'What is the current JLPT test format, timing per section, and typical exam fee?',
    level: 'all',
  },
];

function renderSafeAnswerLines(text: string) {
  const lines = text.split('\n');
  return lines.map((raw, i) => {
    const trimmed = raw.trim();
    if (!trimmed) return <div key={i} className="h-2.5" />;
    const cleaned = trimmed.replace(/\*\*/g, '');
    if (cleaned.startsWith('### ') || cleaned.startsWith('## ')) {
      return (
        <h3
          key={i}
          className="mt-4 font-display text-[18px] font-medium text-[#1F242B]"
        >
          {cleaned.replace(/^#{2,3}\s+/, '')}
        </h3>
      );
    }
    if (cleaned.startsWith('- ') || cleaned.startsWith('* ')) {
      return (
        <li key={i} className="ml-5 list-disc text-[14.5px] leading-relaxed text-[#1F242B]">
          {cleaned.slice(2)}
        </li>
      );
    }
    return (
      <p key={i} className="text-[14.5px] leading-[1.7] text-[#1F242B]">
        {cleaned}
      </p>
    );
  });
}

export function JlptGuideView({
  initialPrompt,
  onClearInitialPrompt,
  history,
  onQueryAdded,
  onSaveNotebook,
  onBuildLessonFromTopic,
}: JlptGuideViewProps) {
  const [question, setQuestion] = useState('');
  const [level, setLevel] = useState<JlptLevel | 'all'>('all');
  const [region, setRegion] = useState('Global');
  const [searching, setSearching] = useState(false);
  const [currentResult, setCurrentResult] = useState<JlptQueryRecord | null>(
    history[0] || null
  );
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [buildingLesson, setBuildingLesson] = useState(false);

  useEffect(() => {
    if (!initialPrompt) return;
    setQuestion(initialPrompt.question);
    setLevel(initialPrompt.level);
    onClearInitialPrompt();
    runSearch(initialPrompt.question, initialPrompt.level, region);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPrompt]);

  function flashNotice(msg: string) {
    setNotice(msg);
    window.setTimeout(() => setNotice((c) => (c === msg ? '' : c)), 3000);
  }

  async function runSearch(q: string, lvl: JlptLevel | 'all', reg: string) {
    const trimmed = q.trim();
    if (trimmed.length < 4) {
      setError('Enter a JLPT question of at least 4 characters.');
      return;
    }
    setError('');
    setSearching(true);
    try {
      const res = await apiFetch<{ result: JlptQueryRecord; saved: boolean }>(
        '/api/jlpt/search',
        {
          method: 'POST',
          body: JSON.stringify({
            question: trimmed,
            jlptLevel: lvl,
            region: reg.trim() || 'Global',
          }),
        }
      );
      setCurrentResult(res.result);
      onQueryAdded(res.result, res.saved);
      if (res.saved) flashNotice('Saved search to your JLPT history.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Live web search failed.');
    } finally {
      setSearching(false);
    }
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-8 px-5 py-8 md:px-8">
      {/* Upper Split: Search Form + 3D Daruma Orbit */}
      <section className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
        <div className="flex flex-col justify-between lg:col-span-7">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#5B6068]">
              Live Web Search · Official Exam Guidance
            </p>
            <h1 className="mt-2 font-display text-[34px] font-medium leading-[1.14] tracking-[-0.02em] text-[#1F242B]">
              JLPT Guide & Verified Updates
            </h1>
            <p className="mt-2.5 max-w-[56ch] text-[14.5px] leading-relaxed text-[#5B6068]">
              Ask about current test dates, registration windows, local exam centers, fees, passing thresholds, or N5–N1 grammar expectations. Answers pull live web results with clickable sources.
            </p>

            {/* Search Card */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runSearch(question, level, region);
              }}
              className="washi-sheet mt-6 space-y-4 p-5"
            >
              <div>
                <label
                  htmlFor="jlpt-question"
                  className="block font-mono text-[11px] uppercase tracking-[0.06em] text-[#5B6068]"
                >
                  Ask anything about JLPT
                </label>
                <div className="mt-1.5 flex gap-2">
                  <input
                    id="jlpt-question"
                    type="text"
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    placeholder="e.g., When does JLPT registration open in India for December?"
                    className="min-w-0 flex-1 rounded-md border border-[#E4DFD3] bg-[#F9F7F2] px-3.5 py-2.5 text-[14px] text-[#1F242B] outline-none focus:border-[#2E4057]"
                  />
                  <button
                    type="submit"
                    disabled={searching}
                    className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-[#2E4057] px-4 py-2.5 text-[13.5px] font-medium text-white hover:bg-[#223144] disabled:opacity-60"
                  >
                    <Search className="h-4 w-4" />
                    {searching ? 'Searching...' : 'Search'}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#E4DFD3] pt-3.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['all', ...JLPT_LEVELS] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setLevel(lvl)}
                      className={`rounded-md px-2.5 py-1 font-mono text-[12px] transition-colors ${
                        level === lvl
                          ? 'bg-[#B83B2D] text-white'
                          : 'text-[#5B6068] hover:bg-[#E4DFD3]/45 hover:text-[#1F242B]'
                      }`}
                    >
                      {lvl === 'all' ? 'All Levels' : lvl}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <label
                    htmlFor="jlpt-region"
                    className="font-mono text-[11px] uppercase text-[#5B6068]"
                  >
                    Region
                  </label>
                  <input
                    id="jlpt-region"
                    type="text"
                    value={region}
                    onChange={(e) => setRegion(e.target.value)}
                    placeholder="Global, Japan, US..."
                    className="w-36 rounded-md border border-[#E4DFD3] bg-[#F9F7F2] px-2.5 py-1 text-[13px] text-[#1F242B] outline-none focus:border-[#2E4057]"
                  />
                </div>
              </div>
            </form>

            {/* Starter Prompts */}
            <div className="mt-4 flex flex-wrap gap-2">
              {STARTER_PROMPTS.map((sp) => (
                <button
                  key={sp.label}
                  type="button"
                  onClick={() => {
                    setQuestion(sp.question);
                    setLevel(sp.level);
                    runSearch(sp.question, sp.level, region);
                  }}
                  className="rounded-md border border-[#E4DFD3] bg-white px-3 py-1.5 text-[12.5px] text-[#1F242B] transition-colors hover:border-[#2E4057]"
                >
                  {sp.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 3D Daruma & Orbiting JLPT Medallions */}
        <div className="overflow-hidden rounded-lg border border-[#E4DFD3] bg-[#F2EEE4] lg:col-span-5">
          <div className="h-[320px] w-full lg:h-full lg:min-h-[340px]">
            <JlptOrbitScene activeLevel={level} searching={searching} />
          </div>
        </div>
      </section>

      {error ? (
        <div className="rounded-md border border-[#B83B2D]/35 bg-[#F9EAE8] px-4 py-2.5 text-[13px] text-[#7D241A]">
          {error}
        </div>
      ) : null}
      {notice ? (
        <div className="rounded-md border border-[#3B6E5C]/30 bg-[#EEF4F1] px-4 py-2.5 text-[13px] text-[#275142]">
          {notice}
        </div>
      ) : null}

      {/* Result + History */}
      <section className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        <div className="lg:col-span-8">
          {currentResult ? (
            <div className="washi-sheet space-y-5 p-6 md:p-7">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E4DFD3] pb-4">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#5B6068]">
                    {currentResult.jlptLevel === 'all' ? 'All Levels' : currentResult.jlptLevel} ·{' '}
                    {currentResult.region}
                  </p>
                  <h2 className="mt-1 font-display text-[22px] font-medium text-[#1F242B]">
                    {currentResult.question}
                  </h2>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onSaveNotebook({
                        category: 'jlpt',
                        japanese: `JLPT ${currentResult.jlptLevel === 'all' ? 'Info' : currentResult.jlptLevel}`,
                        reading: currentResult.region,
                        romaji: 'JLPT Guide',
                        meaning: currentResult.question,
                        register: 'polite',
                        culturalTip: currentResult.answer.slice(0, 500),
                        sourceLabel: 'JLPT Live Search',
                      })
                        .then(() => flashNotice('Saved note to Notebook.'))
                        .catch((err) =>
                          setError(err instanceof Error ? err.message : 'Sign in to save notes.')
                        )
                    }
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#E4DFD3] bg-[#F9F7F2] px-3 py-1.5 text-[12.5px] font-medium text-[#1F242B] hover:border-[#2E4057]"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" />
                    Save Note
                  </button>
                  <button
                    type="button"
                    disabled={buildingLesson}
                    onClick={async () => {
                      setBuildingLesson(true);
                      try {
                        await onBuildLessonFromTopic(
                          currentResult.question,
                          currentResult.jlptLevel === 'all' ? 'N3' : currentResult.jlptLevel
                        );
                      } catch (err) {
                        setError(
                          err instanceof Error ? err.message : 'Could not build lesson.'
                        );
                      } finally {
                        setBuildingLesson(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#2E4057] px-3 py-1.5 text-[12.5px] font-medium text-white hover:bg-[#223144] disabled:opacity-60"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    {buildingLesson ? 'Building...' : 'Build Lesson'}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">{renderSafeAnswerLines(currentResult.answer)}</div>

              {/* Verified Web Sources */}
              {currentResult.sources.length > 0 ? (
                <div className="border-t border-[#E4DFD3] pt-4">
                  <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#5B6068]">
                    Verified Web Sources
                  </p>
                  <ul className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {currentResult.sources
                      .filter((src) => isSafeHttpUrl(src.url))
                      .map((src, i) => (
                        <li key={`${src.url}-${i}`}>
                          <a
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-start justify-between gap-2 rounded-md border border-[#E4DFD3] bg-[#F9F7F2] p-2.5 text-[12.5px] transition-colors hover:border-[#2E4057]"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-medium text-[#1F242B]">
                                {src.title}
                              </p>
                              <p className="truncate font-mono text-[11px] text-[#5B6068]">
                                {src.domain}
                              </p>
                            </div>
                            <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#5B6068]" />
                          </a>
                        </li>
                      ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="washi-sheet p-10 text-center">
              <p className="font-display text-[20px] text-[#1F242B]">
                Ask a live JLPT question above
              </p>
              <p className="mt-1.5 text-[14px] text-[#5B6068]">
                Every answer checks current web sources so dates, fees, and scoring rules stay up to date.
              </p>
            </div>
          )}
        </div>

        {/* Saved Query History */}
        <aside className="lg:col-span-4">
          <div className="washi-sheet p-5">
            <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#5B6068]">
              Recent Lookups
            </p>
            {history.length === 0 ? (
              <p className="mt-3 text-[13.5px] text-[#5B6068]">
                Your grounded JLPT searches appear here once you ask a question.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-[#E4DFD3]">
                {history.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => setCurrentResult(item)}
                      className="w-full py-3 text-left transition-colors hover:text-[#B83B2D]"
                    >
                      <p className="font-mono text-[10.5px] text-[#5B6068]">
                        {item.jlptLevel === 'all' ? 'All Levels' : item.jlptLevel} · {item.region}
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-[13.5px] font-medium text-[#1F242B]">
                        {item.question}
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </section>
    </div>
  );
}
