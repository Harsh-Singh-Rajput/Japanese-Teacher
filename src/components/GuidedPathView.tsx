import { ArrowRight, Box, CheckCircle2, Lock, RotateCcw } from 'lucide-react';
import { StudyDeskScene } from '../three/StudyDeskScene';
import { BEGINNER_CHAPTERS } from '../shared/beginnerPath';
import type {
  AppView,
  ChapterProgressRecord,
  LessonObjectTag,
  UserProfile,
  VocabChapter,
  VocabDashboardPayload,
  VocabStep,
} from '../shared/types';

interface GuidedPathViewProps {
  user: UserProfile;
  dashboard: VocabDashboardPayload;
  stampTrigger: number;
  onStampDesk: () => void;
  onStartStep: (chapter: VocabChapter, step: VocabStep) => void;
  onOpenObject: (obj: LessonObjectTag) => void;
  onNavigate: (view: AppView) => void;
}

export function GuidedPathView({
  user,
  dashboard,
  stampTrigger,
  onStampDesk,
  onStartStep,
  onOpenObject,
  onNavigate,
}: GuidedPathViewProps) {
  const chapterProgressMap = new Map<string, ChapterProgressRecord>(
    dashboard.chapters.map((c) => [c.chapterId, c])
  );

  // Pick the very next incomplete step in an unlocked chapter
  let nextTarget: { chapter: VocabChapter; step: VocabStep } | null = null;
  for (const ch of BEGINNER_CHAPTERS) {
    const prog = chapterProgressMap.get(ch.id);
    const unlocked = prog ? prog.unlocked : ch.order === 1;
    if (!unlocked) continue;
    const completed = prog?.completedSteps || [];
    const incompleteStep = ch.steps.find((s) => !completed.includes(s.id));
    if (incompleteStep) {
      nextTarget = { chapter: ch, step: incompleteStep };
      break;
    }
  }
  if (!nextTarget) {
    nextTarget = { chapter: BEGINNER_CHAPTERS[0], step: BEGINNER_CHAPTERS[0].steps[0] };
  }

  const { stats } = dashboard;
  const dailyDone = Math.min(stats.todayReviewedCount, stats.dailyGoalCount);

  return (
    <div className="mx-auto max-w-[1160px] space-y-10 px-5 py-8 md:px-8 md:py-10">
      {/* Focused Hero: One Clear Next Step + Compact 3D Desk */}
      <section className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
        <div className="flex flex-col justify-between lg:col-span-6">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#B83B2D]">
              Next Step · Chapter {nextTarget.chapter.order}
            </p>
            <h1 className="mt-2.5 font-display text-[34px] font-medium leading-[1.14] tracking-[-0.025em] text-[#1F242B] [text-wrap:balance] md:text-[42px]">
              {nextTarget.step.title}
            </h1>
            <p className="mt-2.5 max-w-[44ch] text-[15px] leading-[1.6] text-[#5B6068]">
              {nextTarget.step.subtitle} — takes about {nextTarget.step.estimatedMinutes} minutes with audio and a quick recall check.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onStartStep(nextTarget!.chapter, nextTarget!.step)}
                className="inline-flex items-center gap-2 rounded-md bg-[#2E4057] px-6 py-3 text-[14.5px] font-medium text-white transition-colors hover:bg-[#223144]"
              >
                Start 5 Words
                <ArrowRight className="h-4 w-4" />
              </button>

              {stats.dueCount > 0 ? (
                <button
                  type="button"
                  onClick={() => onNavigate('review')}
                  className="inline-flex items-center gap-2 rounded-md border border-[#E4DFD3] bg-white px-4 py-3 text-[14px] font-medium text-[#1F242B] transition-colors hover:border-[#2E4057]"
                >
                  <RotateCcw className="h-4 w-4 text-[#B83B2D]" />
                  Review {Math.min(5, stats.dueCount)} due
                </button>
              ) : null}
            </div>
          </div>

          {/* Quiet Ledger Progress Summary */}
          <div className="mt-10 grid grid-cols-3 gap-6 border-t border-[#E4DFD3] pt-6">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#5B6068]">
                Today
              </p>
              <p className="mt-1 font-display text-[26px] font-medium tabular-nums text-[#1F242B]">
                {dailyDone}
                <span className="ml-1 font-sans text-[13px] font-normal text-[#5B6068]">
                  / {stats.dailyGoalCount}
                </span>
              </p>
            </div>
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#5B6068]">
                Words
              </p>
              <p className="mt-1 font-display text-[26px] font-medium tabular-nums text-[#1F242B]">
                {stats.totalWordsLearned}
                <span className="ml-1 font-sans text-[13px] font-normal text-[#5B6068]">
                  started
                </span>
              </p>
            </div>
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#5B6068]">
                Streak
              </p>
              <p className="mt-1 font-display text-[26px] font-medium tabular-nums text-[#1F242B]">
                {stats.streakDays}
                <span className="ml-1 font-sans text-[13px] font-normal text-[#5B6068]">
                  {stats.streakDays === 1 ? 'day' : 'days'}
                </span>
              </p>
            </div>
          </div>
        </div>

        {/* Calm Living 3D Desk */}
        <div className="overflow-hidden rounded-lg border border-[#E4DFD3] bg-[#F2EEE4] lg:col-span-6">
          <div className="h-[310px] w-full md:h-[360px]">
            <StudyDeskScene
              streakDays={Math.max(1, stats.streakDays)}
              stampTrigger={stampTrigger}
              onStampClick={onStampDesk}
            />
          </div>
        </div>
      </section>

      {/* Step-by-Step 6-Chapter Path */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2 border-b border-[#E4DFD3] pb-3">
          <h2 className="font-display text-[24px] font-medium tracking-[-0.02em] text-[#1F242B]">
            Your Path, {user.displayName}
          </h2>
          <p className="text-[13px] text-[#5B6068]">
            Finish both 5-word steps in a chapter to unlock the next.
          </p>
        </div>

        <div className="space-y-4">
          {BEGINNER_CHAPTERS.map((chapter) => {
            const prog = chapterProgressMap.get(chapter.id);
            const unlocked = prog ? prog.unlocked : chapter.order === 1;
            const completedSteps = prog?.completedSteps || [];
            const isComplete = chapter.steps.every((s) => completedSteps.includes(s.id));

            return (
              <article
                key={chapter.id}
                className={`washi-sheet p-5 md:p-6 ${unlocked ? '' : 'opacity-70'}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-start gap-4">
                    <span
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-md border font-mono text-[13px] font-medium tabular-nums ${
                        isComplete
                          ? 'border-[#3B6E5C]/40 bg-[#EEF4F1] text-[#3B6E5C]'
                          : unlocked
                          ? 'border-[#B83B2D]/40 bg-[#F9EAE8] text-[#B83B2D]'
                          : 'border-[#E4DFD3] bg-[#F9F7F2] text-[#5B6068]'
                      }`}
                    >
                      {isComplete ? (
                        <CheckCircle2 className="h-4 w-4" />
                      ) : unlocked ? (
                        `0${chapter.order}`
                      ) : (
                        <Lock className="h-4 w-4" />
                      )}
                    </span>

                    <div>
                      <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#5B6068]">
                        {chapter.jlptTag} · {chapter.sceneName} · {completedSteps.length} /{' '}
                        {chapter.steps.length} steps
                      </p>
                      <h3 className="mt-1 font-display text-[21px] font-medium text-[#1F242B]">
                        {chapter.title}
                      </h3>
                      <p className="mt-1 max-w-[54ch] text-[13.5px] text-[#5B6068]">
                        {chapter.description}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Two bite-sized 5-word steps */}
                <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {chapter.steps.map((step) => {
                    const done = completedSteps.includes(step.id);
                    return (
                      <button
                        key={step.id}
                        type="button"
                        disabled={!unlocked}
                        onClick={() => onStartStep(chapter, step)}
                        className={`flex items-center justify-between gap-3 rounded-md border p-4 text-left transition-colors ${
                          unlocked
                            ? done
                              ? 'border-[#3B6E5C]/30 bg-[#F4F8F6] hover:border-[#3B6E5C]'
                              : 'border-[#E4DFD3] bg-[#F9F7F2] hover:border-[#2E4057]'
                            : 'cursor-not-allowed border-[#E4DFD3] bg-[#F9F7F2]/60'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-[14px] font-medium text-[#1F242B]">{step.title}</p>
                          <p className="mt-0.5 truncate text-[12.5px] text-[#5B6068]">
                            {step.wordIds.length} words · {step.estimatedMinutes} min
                          </p>
                        </div>
                        {done ? (
                          <span className="shrink-0 font-mono text-[11px] text-[#3B6E5C]">
                            Done
                          </span>
                        ) : unlocked ? (
                          <ArrowRight className="h-4 w-4 shrink-0 text-[#2E4057]" />
                        ) : (
                          <Lock className="h-3.5 w-3.5 shrink-0 text-[#5B6068]" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Visual 3D Scene Pack */}
                {chapter.sceneObjects.length > 0 ? (
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#E4DFD3] pt-3.5">
                    <span className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-[#5B6068]">
                      3D Scene Pack
                    </span>
                    {chapter.sceneObjects.map((obj) => (
                      <button
                        key={obj.slug}
                        type="button"
                        onClick={() => onOpenObject(obj)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#E4DFD3] bg-white px-2.5 py-1 text-[12.5px] text-[#1F242B] transition-colors hover:border-[#2E4057]"
                      >
                        <Box className="h-3 w-3 text-[#B83B2D]" />
                        <span className="font-jp">{obj.labelJp}</span>
                        <span className="text-[#5B6068]">{obj.meaning}</span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
