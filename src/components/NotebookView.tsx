import { useMemo, useState } from 'react';
import {
  Box,
  CheckCircle2,
  Trash2,
  Volume2,
} from 'lucide-react';
import { NotebookStackScene } from '../three/NotebookStackScene';
import { apiFetch, playBase64Audio } from '../lib/api';
import type {
  LessonObjectTag,
  MasteryStatus,
  NotebookCategory,
  NotebookEntry,
  PracticeSessionRecord,
} from '../shared/types';

interface NotebookViewProps {
  isAuthenticated: boolean;
  entries: NotebookEntry[];
  practiceSessions: PracticeSessionRecord[];
  onCycleMastery: (id: string, next: MasteryStatus) => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
  onOpenObject: (obj: LessonObjectTag) => void;
  onOpenAuth: () => void;
}

const CATEGORIES: Array<{ id: NotebookCategory | 'all' | 'practice'; label: string }> = [
  { id: 'all', label: 'All Saved' },
  { id: 'vocabulary', label: 'Vocabulary' },
  { id: 'nuance', label: 'Nuance' },
  { id: 'grammar', label: 'Grammar' },
  { id: 'object', label: '3D Objects' },
  { id: 'jlpt', label: 'JLPT Notes' },
  { id: 'practice', label: 'Speaking Logs' },
];

const NEXT_MASTERY: Record<MasteryStatus, MasteryStatus> = {
  learning: 'practiced',
  practiced: 'mastered',
  mastered: 'learning',
};

const MASTERY_LABEL: Record<MasteryStatus, string> = {
  learning: 'Learning',
  practiced: 'Practiced',
  mastered: 'Mastered',
};

export function NotebookView({
  isAuthenticated,
  entries,
  practiceSessions,
  onCycleMastery,
  onDeleteEntry,
  onOpenObject,
  onOpenAuth,
}: NotebookViewProps) {
  const [activeTab, setActiveTab] = useState<NotebookCategory | 'all' | 'practice'>('all');
  const [burstTrigger, setBurstTrigger] = useState(0);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const filteredEntries = useMemo(() => {
    if (activeTab === 'all') return entries;
    if (activeTab === 'practice') return [];
    return entries.filter((e) => e.category === activeTab);
  }, [entries, activeTab]);

  const masteredCount = entries.filter((e) => e.mastery === 'mastered').length;

  async function handleSpeak(entry: NotebookEntry) {
    setSpeakingId(entry.id);
    try {
      const res = await apiFetch<{ data: string; mimeType: string }>('/api/voice/tts', {
        method: 'POST',
        body: JSON.stringify({ text: entry.japanese, pace: 'natural', voice: 'Kore' }),
      });
      await playBase64Audio(res.data, res.mimeType);
    } catch {
      // Quiet audio failure
    } finally {
      setSpeakingId(null);
    }
  }

  async function handleMasteryClick(entry: NotebookEntry) {
    const next = NEXT_MASTERY[entry.mastery];
    setError('');
    try {
      await onCycleMastery(entry.id, next);
      if (next === 'mastered') {
        setBurstTrigger((v) => v + 1);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update mastery.');
    }
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-8 px-5 py-8 md:px-8">
      {/* Header with 3D Stacked Index Cards */}
      <section className="grid grid-cols-1 items-center gap-8 border-b border-[#E4DFD3] pb-7 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#5B6068]">
            Personal Archive · {entries.length} entries · {masteredCount} mastered
          </p>
          <h1 className="mt-2 font-display text-[34px] font-medium tracking-[-0.02em] text-[#1F242B]">
            Your Japanese Notebook
          </h1>
          <p className="mt-2 max-w-[54ch] text-[14.5px] leading-relaxed text-[#5B6068]">
            Every saved phrase, cultural nuance, JLPT citation, 3D object, and speaking debrief stays organized here in MongoDB. Mark an item mastered to celebrate with a blossom burst.
          </p>

          <div className="mt-6 flex flex-wrap gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveTab(cat.id)}
                className={`rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors ${
                  activeTab === cat.id
                    ? 'bg-[#2E4057] text-white'
                    : 'text-[#5B6068] hover:bg-[#E4DFD3]/45 hover:text-[#1F242B]'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-hidden rounded-lg border border-[#E4DFD3] bg-[#F2EEE4] lg:col-span-5">
          <div className="h-[220px] w-full">
            <NotebookStackScene
              activeCategory={activeTab === 'practice' ? 'jlpt' : activeTab}
              masteryBurstTrigger={burstTrigger}
            />
          </div>
        </div>
      </section>

      {error ? (
        <div className="rounded-md border border-[#B83B2D]/35 bg-[#F9EAE8] px-4 py-2.5 text-[13px] text-[#7D241A]">
          {error}
        </div>
      ) : null}

      {!isAuthenticated ? (
        <div className="washi-sheet p-10 text-center">
          <h2 className="font-display text-[22px] font-medium text-[#1F242B]">
            Sign in to sync your personal notebook
          </h2>
          <p className="mx-auto mt-2 max-w-md text-[14px] text-[#5B6068]">
            Create a free email and password account to save phrases, 3D objects, JLPT searches, and speaking session debriefs to MongoDB.
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="mt-5 rounded-md bg-[#2E4057] px-5 py-2.5 text-[13.5px] font-medium text-white hover:bg-[#223144]"
          >
            Sign In / Create Account
          </button>
        </div>
      ) : activeTab === 'practice' ? (
        <div className="space-y-4">
          {practiceSessions.length === 0 ? (
            <div className="washi-sheet p-10 text-center text-[14px] text-[#5B6068]">
              No saved speaking sessions yet. Finish a conversation in Speaking Studio and click &ldquo;End &amp; Save Debrief&rdquo;.
            </div>
          ) : (
            practiceSessions.map((session) => (
              <div key={session.id} className="washi-sheet space-y-3 p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4DFD3] pb-3">
                  <div>
                    <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#5B6068]">
                      {session.mode === 'live' ? 'Live Voice' : 'Turn-by-Turn'} · {session.jlptLevel} ·{' '}
                      {Math.max(1, Math.round(session.durationSeconds / 60))} min
                    </p>
                    <h2 className="mt-1 font-display text-[20px] font-medium text-[#1F242B]">
                      {session.scenarioTitle}
                    </h2>
                  </div>
                  <span className="font-mono text-[11.5px] text-[#5B6068]">
                    {session.createdAt.slice(0, 10)}
                  </span>
                </div>
                <p className="text-[14px] leading-relaxed text-[#1F242B]">
                  {session.summary.overallNote}
                </p>
                <div className="grid grid-cols-1 gap-4 pt-1 text-[13px] md:grid-cols-2">
                  <div>
                    <p className="font-medium text-[#3B6E5C]">Strengths</p>
                    <ul className="mt-1 space-y-1 text-[#1F242B]">
                      {session.summary.strengths.map((s, i) => (
                        <li key={i}>• {s}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="font-medium text-[#B83B2D]">Upgrades</p>
                    <ul className="mt-1 space-y-1 text-[#1F242B]">
                      {session.summary.upgrades.map((u, i) => (
                        <li key={i}>• {u}</li>
                      ))}
                    </ul>
                  </div>
                </div>
                <p className="border-t border-[#E4DFD3] pt-2.5 text-[13px] text-[#9A6B26]">
                  {session.summary.culturalTakeaway}
                </p>
              </div>
            ))
          )}
        </div>
      ) : filteredEntries.length === 0 ? (
        <div className="washi-sheet p-10 text-center text-[14px] text-[#5B6068]">
          No saved items in this category yet. Save vocabulary from Lessons, phrases from Speaking Studio, or cultural objects from the 3D inspector.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredEntries.map((entry) => (
            <article key={entry.id} className="washi-sheet flex flex-col justify-between p-5">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-[#5B6068]">
                    {entry.category} · {entry.register}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleMasteryClick(entry)}
                    className={`inline-flex items-center gap-1 font-mono text-[11px] font-medium transition-colors ${
                      entry.mastery === 'mastered'
                        ? 'text-[#3B6E5C]'
                        : entry.mastery === 'practiced'
                        ? 'text-[#9A6B26]'
                        : 'text-[#5B6068] hover:text-[#1F242B]'
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {MASTERY_LABEL[entry.mastery]}
                  </button>
                </div>

                <p className="mt-2 font-jp text-[22px] font-medium text-[#1F242B]">
                  {entry.japanese}
                </p>
                {entry.reading || entry.romaji ? (
                  <p className="mt-0.5 font-mono text-[11.5px] text-[#5B6068]">
                    {[entry.reading, entry.romaji].filter(Boolean).join(' · ')}
                  </p>
                ) : null}
                <p className="mt-2 text-[14px] font-medium text-[#1F242B]">{entry.meaning}</p>
                {entry.culturalTip ? (
                  <p className="mt-2 line-clamp-4 text-[12.5px] leading-relaxed text-[#5B6068]">
                    {entry.culturalTip}
                  </p>
                ) : null}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[#E4DFD3] pt-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSpeak(entry)}
                    aria-label={`Pronounce ${entry.japanese}`}
                    className={`flex h-8 w-8 items-center justify-center rounded-md border border-[#E4DFD3] transition-colors ${
                      speakingId === entry.id
                        ? 'border-[#B83B2D] text-[#B83B2D]'
                        : 'text-[#2E4057] hover:border-[#2E4057]'
                    }`}
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                  </button>
                  {entry.objectSlug ? (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenObject({
                          slug: entry.objectSlug!,
                          labelJp: entry.japanese,
                          reading: entry.reading,
                          romaji: entry.romaji,
                          meaning: entry.meaning,
                          etiquetteTip: entry.culturalTip,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-[#E4DFD3] px-2.5 py-1.5 text-[12px] font-medium text-[#2E4057] hover:border-[#2E4057]"
                    >
                      <Box className="h-3.5 w-3.5" />
                      View 3D
                    </button>
                  ) : null}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onDeleteEntry(entry.id).catch((err) =>
                      setError(err instanceof Error ? err.message : 'Unable to delete entry.')
                    )
                  }
                  aria-label="Delete notebook entry"
                  className="rounded-md p-1.5 text-[#5B6068] hover:bg-[#F9EAE8] hover:text-[#B83B2D]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
