import { useState } from 'react';
import { Box, Search } from 'lucide-react';
import { apiFetch } from './lib/api';
import { StudyDeskR3F } from './scenes/StudyDeskR3F';
import { RegisterFanR3F } from './scenes/RegisterFanR3F';
import { JlptOrbitR3F } from './scenes/JlptOrbitR3F';
import { SpeakingStageR3F } from './scenes/SpeakingStageR3F';
import { ObjectViewerR3F, type BlueprintData } from './scenes/ObjectViewerR3F';

export default function App() {
  const [stampPulse, setStampPulse] = useState(0);
  const [register, setRegister] = useState<'casual' | 'polite' | 'keigo'>('polite');
  const [jlptLevel, setJlptLevel] = useState('N3');
  const [jlptQuery, setJlptQuery] = useState('');
  const [jlptAnswer, setJlptAnswer] = useState('');
  const [jlptSources, setJlptSources] = useState<Array<{ title: string; url: string }>>([]);
  const [searching, setSearching] = useState(false);

  const [objectSlug, setObjectSlug] = useState('ramen');
  const [blueprint, setBlueprint] = useState<BlueprintData | null>(null);
  const [loadingObj, setLoadingObj] = useState(false);

  async function runJlptSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!jlptQuery.trim()) return;
    setSearching(true);
    try {
      const res = await apiFetch<{
        result: { answer: string; sources: Array<{ title: string; url: string }> };
      }>('/api/jlpt/search', {
        method: 'POST',
        body: JSON.stringify({ question: jlptQuery, jlptLevel, region: 'Global' }),
      });
      setJlptAnswer(res.result.answer);
      setJlptSources(res.result.sources || []);
    } catch (err) {
      setJlptAnswer(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setSearching(false);
    }
  }

  async function loadObject(slug: string) {
    setObjectSlug(slug);
    setLoadingObj(true);
    try {
      const res = await apiFetch<{ object: BlueprintData }>(
        `/api/objects/${encodeURIComponent(slug)}?name=${encodeURIComponent(slug)}`
      );
      setBlueprint(res.object);
    } catch {
      setBlueprint({
        slug,
        objectName: slug,
        japaneseLabel: slug,
        romaji: slug,
        meaning: slug,
        etiquetteTip: 'Start the FastAPI backend to load live 3D blueprints and CC0 GLB models.',
        sourceTier: 'plaque',
        parts: [],
      });
    } finally {
      setLoadingObj(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F9F7F2] px-6 py-8 text-[#1F242B]">
      <div className="mx-auto max-w-6xl space-y-10">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4DFD3] pb-5">
          <div>
            <h1 className="font-display text-3xl font-medium">Nihongo Sensei</h1>
            <p className="font-mono text-xs text-[#5B6068]">
              Standalone React Three Fiber + FastAPI + MongoDB Companion Edition
            </p>
          </div>
          <button
            type="button"
            onClick={() => setStampPulse((v) => v + 1)}
            className="rounded-md bg-[#B83B2D] px-4 py-2 text-sm font-medium text-white"
          >
            Stamp Hanko
          </button>
        </header>

        <section className="grid gap-6 md:grid-cols-2">
          <div className="overflow-hidden rounded-lg border border-[#E4DFD3] bg-[#F2EEE4]">
            <div className="h-[320px]">
              <StudyDeskR3F stampPulse={stampPulse} />
            </div>
            <div className="bg-white p-4 text-sm text-[#5B6068]">
              Interactive R3F Study Desk with orbiting controls and animated hanko seal.
            </div>
          </div>

          <div className="overflow-hidden rounded-lg border border-[#E4DFD3] bg-[#F2EEE4]">
            <div className="h-[260px]">
              <RegisterFanR3F register={register} />
            </div>
            <div className="flex items-center justify-between gap-2 bg-white p-4">
              {(['casual', 'polite', 'keigo'] as const).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setRegister(key)}
                  className={`flex-1 rounded-md border px-3 py-1.5 text-sm font-medium ${
                    register === key
                      ? 'border-[#2E4057] bg-[#F9F7F2] text-[#1F242B]'
                      : 'border-[#E4DFD3] text-[#5B6068]'
                  }`}
                >
                  {key}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="grid gap-6 md:grid-cols-2">
          <div className="space-y-4 rounded-lg border border-[#E4DFD3] bg-white p-5">
            <div className="h-[220px] overflow-hidden rounded-md bg-[#F2EEE4]">
              <JlptOrbitR3F activeLevel={jlptLevel} searching={searching} />
            </div>
            <form onSubmit={runJlptSearch} className="flex gap-2">
              <select
                value={jlptLevel}
                onChange={(e) => setJlptLevel(e.target.value)}
                className="rounded-md border border-[#E4DFD3] px-2 font-mono text-sm"
              >
                {['N5', 'N4', 'N3', 'N2', 'N1'].map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
              <input
                value={jlptQuery}
                onChange={(e) => setJlptQuery(e.target.value)}
                placeholder="Ask live JLPT question..."
                className="flex-1 rounded-md border border-[#E4DFD3] px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-md bg-[#2E4057] px-3.5 py-2 text-sm text-white"
              >
                <Search className="h-4 w-4" />
                Ask
              </button>
            </form>
            {jlptAnswer ? <p className="whitespace-pre-wrap text-sm leading-relaxed">{jlptAnswer}</p> : null}
            {jlptSources.length > 0 ? (
              <ul className="space-y-1 text-xs text-[#2E4057]">
                {jlptSources.map((s, i) => (
                  <li key={i}>
                    <a href={s.url} target="_blank" rel="noopener noreferrer" className="underline">
                      {s.title}
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          <div className="space-y-4 rounded-lg border border-[#E4DFD3] bg-white p-5">
            <div className="h-[220px] overflow-hidden rounded-md bg-[#F2EEE4]">
              {blueprint ? (
                <ObjectViewerR3F blueprint={blueprint} />
              ) : (
                <SpeakingStageR3F amplitude={0.18} />
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {['ramen', 'meishi', 'hanko', 'daruma', 'sensu'].map((slug) => (
                <button
                  key={slug}
                  type="button"
                  onClick={() => loadObject(slug)}
                  className={`inline-flex items-center gap-1 rounded-md border px-3 py-1.5 text-sm ${
                    objectSlug === slug ? 'border-[#2E4057] bg-[#F9F7F2]' : 'border-[#E4DFD3]'
                  }`}
                >
                  <Box className="h-3.5 w-3.5" />
                  {slug}
                </button>
              ))}
            </div>
            {loadingObj ? <p className="text-xs text-[#5B6068]">Resolving 3D model...</p> : null}
            {blueprint ? (
              <div className="text-sm">
                <p className="font-medium">
                  {blueprint.japaneseLabel} · {blueprint.meaning} ({blueprint.sourceTier})
                </p>
                <p className="mt-1 text-[#5B6068]">{blueprint.etiquetteTip}</p>
              </div>
            ) : null}
          </div>
        </section>
      </div>
    </div>
  );
}
