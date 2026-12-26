import { ArrowRight, BookOpen, Compass, Mic, Box } from 'lucide-react';
import { StudyDeskScene } from '../three/StudyDeskScene';
import { TRACK_META } from '../shared/curriculum';
import type {
  AppView,
  LessonObjectTag,
  LessonRecord,
  UserProfile,
} from '../shared/types';

interface StudyDeskViewProps {
  user: UserProfile | null;
  lessons: LessonRecord[];
  notebookCount: number;
  stampTrigger: number;
  onStampDesk: () => void;
  onNavigate: (view: AppView) => void;
  onSelectLesson: (lessonId: string) => void;
  onOpenObject: (obj: LessonObjectTag) => void;
  onOpenAuth: () => void;
}

const DAILY_OBJECTS: LessonObjectTag[] = [
  {
    slug: 'ramen',
    labelJp: 'ラーメン',
    reading: 'らーめん',
    romaji: 'rāmen',
    meaning: 'Ramen bowl',
    etiquetteTip: 'Slurping cools the broth and signals appreciation to the chef.',
  },
  {
    slug: 'meishi',
    labelJp: '名刺',
    reading: 'めいし',
    romaji: 'meishi',
    meaning: 'Business card',
    etiquetteTip: 'Present and receive with both hands, facing the recipient.',
  },
  {
    slug: 'hanko',
    labelJp: '判子',
    reading: 'はんこ',
    romaji: 'hanko',
    meaning: 'Personal seal',
    etiquetteTip: 'Press squarely with a slight clockwise tilt for a crisp impression.',
  },
  {
    slug: 'sensu',
    labelJp: '扇子',
    reading: 'せんす',
    romaji: 'sensu',
    meaning: 'Folding fan',
    etiquetteTip: 'Close smoothly when speaking formally to a client or elder.',
  },
  {
    slug: 'daruma',
    labelJp: '達磨',
    reading: 'だるま',
    romaji: 'daruma',
    meaning: 'Goal doll',
    etiquetteTip: 'Paint the left eye when setting your JLPT target, the right when you pass.',
  },
];

export function StudyDeskView({
  user,
  lessons,
  notebookCount,
  stampTrigger,
  onStampDesk,
  onNavigate,
  onSelectLesson,
  onOpenObject,
  onOpenAuth,
}: StudyDeskViewProps) {
  const recommendedLesson =
    lessons.find((l) => !l.completed) || lessons[0] || null;
  const completedCount = lessons.filter((l) => l.completed).length;
  const streakDays = user?.streakDays ?? 0;
  const activeTrack = user?.track || 'daily-life';

  return (
    <div className="mx-auto max-w-[1440px] space-y-10 px-5 py-8 md:px-8 md:py-10">
      {/* Upper Split: Living 3D Desk + Quiet Editorial Welcome */}
      <section className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
        <div className="flex flex-col justify-between lg:col-span-5">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#5B6068]">
              {user ? `${TRACK_META[activeTrack].shortLabel} · ${user.jlptLevel}` : 'N5 – N1 Curriculum · Cultural Fluency'}
            </p>
            <h1 className="mt-3 font-display text-[36px] font-medium leading-[1.12] tracking-[-0.025em] text-[#1F242B] [text-wrap:balance] md:text-[44px]">
              {user
                ? `Welcome back, ${user.displayName}.`
                : 'Japanese that sounds natural in the room.'}
            </h1>
            <p className="mt-4 max-w-[46ch] text-[15px] leading-[1.65] text-[#5B6068]">
              Move from everyday polite errands to casual izakaya rhythm and executive keigo. Practice aloud with live voice coaching, verify current JLPT dates via web search, and inspect every cultural object in interactive 3D.
            </p>

            {/* Primary Actions */}
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  if (recommendedLesson) onSelectLesson(recommendedLesson.id);
                  else onNavigate('lessons');
                }}
                className="inline-flex items-center gap-2 rounded-md bg-[#2E4057] px-5 py-2.5 text-[14px] font-medium text-white transition-colors hover:bg-[#223144]"
              >
                {recommendedLesson ? 'Continue Lesson' : 'Open Lessons'}
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('speaking')}
                className="inline-flex items-center gap-2 rounded-md border border-[#E4DFD3] bg-white px-4 py-2.5 text-[14px] font-medium text-[#1F242B] transition-colors hover:border-[#2E4057]"
              >
                <Mic className="h-4 w-4 text-[#B83B2D]" />
                Speaking Studio
              </button>
              {!user ? (
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="px-2 py-2 text-[13.5px] font-medium text-[#5B6068] underline decoration-[#E4DFD3] underline-offset-4 hover:text-[#1F242B]"
                >
                  Save progress
                </button>
              ) : null}
            </div>
          </div>

          {/* Quiet Ledger Metrics (Zero card boxes) */}
          <div className="mt-10 grid grid-cols-3 gap-6 border-t border-[#E4DFD3] pt-6">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#5B6068]">
                Streak
              </p>
              <p className="mt-1 font-display text-[28px] font-medium tabular-nums text-[#1F242B]">
                {streakDays}
                <span className="ml-1 font-sans text-[13px] font-normal text-[#5B6068]">
                  days
                </span>
              </p>
            </div>
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#5B6068]">
                Lessons
              </p>
              <p className="mt-1 font-display text-[28px] font-medium tabular-nums text-[#1F242B]">
                {completedCount}
                <span className="ml-1 font-sans text-[13px] font-normal text-[#5B6068]">
                  / {lessons.length}
                </span>
              </p>
            </div>
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#5B6068]">
                Notebook
              </p>
              <p className="mt-1 font-display text-[28px] font-medium tabular-nums text-[#1F242B]">
                {notebookCount}
                <span className="ml-1 font-sans text-[13px] font-normal text-[#5B6068]">
                  saved
                </span>
              </p>
            </div>
          </div>
        </div>

        {/* Interactive 3D Japanese Study Desk */}
        <div className="relative overflow-hidden rounded-lg border border-[#E4DFD3] bg-[#F2EEE4] lg:col-span-7">
          <div className="h-[360px] w-full md:h-[430px]">
            <StudyDeskScene
              streakDays={Math.max(1, streakDays)}
              stampTrigger={stampTrigger}
              onStampClick={onStampDesk}
            />
          </div>
        </div>
      </section>

      {/* Recommended Next Step & Quick Paths */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {recommendedLesson ? (
          <div className="washi-sheet flex flex-col justify-between p-6 lg:col-span-7">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#5B6068]">
                Next Lesson · {recommendedLesson.jlptLevel} · {TRACK_META[recommendedLesson.track].shortLabel} · {recommendedLesson.estimatedMinutes} min
              </p>
              <h2 className="mt-2 font-display text-[24px] font-medium tracking-[-0.02em] text-[#1F242B]">
                {recommendedLesson.title}
              </h2>
              <p className="mt-1.5 text-[14.5px] leading-relaxed text-[#5B6068]">
                {recommendedLesson.scenarioSummary}
              </p>
              {recommendedLesson.culturalNotes[0] ? (
                <div className="mt-5 border-t border-[#E4DFD3] pt-4">
                  <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#9A6B26]">
                    Cultural Nuance Preview
                  </p>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#1F242B]">
                    {recommendedLesson.culturalNotes[0]}
                  </p>
                </div>
              ) : null}
            </div>
            <div className="mt-6 flex items-center justify-between border-t border-[#E4DFD3] pt-4">
              <span className="font-mono text-[12px] text-[#5B6068]">
                {recommendedLesson.dialogue.length} dialogue lines · {recommendedLesson.objects.length} 3D objects
              </span>
              <button
                type="button"
                onClick={() => onSelectLesson(recommendedLesson.id)}
                className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-[#2E4057] hover:text-[#B83B2D]"
              >
                Open lesson
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ) : null}

        <div className="flex flex-col gap-4 lg:col-span-5">
          <button
            type="button"
            onClick={() => onNavigate('jlpt')}
            className="washi-sheet flex items-start justify-between gap-4 p-5 text-left transition-colors hover:border-[#2E4057]"
          >
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#5B6068]">
                Live Web Search
              </p>
              <h3 className="mt-1 font-display text-[19px] font-medium text-[#1F242B]">
                JLPT Guide & Exam Dates
              </h3>
              <p className="mt-1 text-[13.5px] leading-relaxed text-[#5B6068]">
                Check registration windows, test fees, passing scores, and official study updates with cited sources.
              </p>
            </div>
            <Compass className="mt-1 h-5 w-5 shrink-0 text-[#2E4057]" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('notebook')}
            className="washi-sheet flex items-start justify-between gap-4 p-5 text-left transition-colors hover:border-[#2E4057]"
          >
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#5B6068]">
                Personal Archive
              </p>
              <h3 className="mt-1 font-display text-[19px] font-medium text-[#1F242B]">
                Review Your Notebook
              </h3>
              <p className="mt-1 text-[13.5px] leading-relaxed text-[#5B6068]">
                Replay audio, inspect saved 3D cultural props, and mark phrases mastered to trigger a blossom burst.
              </p>
            </div>
            <BookOpen className="mt-1 h-5 w-5 shrink-0 text-[#3B6E5C]" />
          </button>
        </div>
      </section>

      {/* Interactive Cultural 3D Object Shelf */}
      <section className="border-t border-[#E4DFD3] pt-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#5B6068]">
              Interactive 3D Cultural Desk
            </p>
            <h2 className="mt-1 font-display text-[22px] font-medium tracking-[-0.02em] text-[#1F242B]">
              Inspect everyday objects in 3D
            </h2>
          </div>
          <p className="text-[13px] text-[#5B6068]">
            Auto-loaded from open-license 3D models & Japanese craft scenes—no uploads needed.
          </p>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {DAILY_OBJECTS.map((obj) => (
            <button
              key={obj.slug}
              type="button"
              onClick={() => onOpenObject(obj)}
              className="washi-sheet group flex flex-col justify-between p-4 text-left transition-colors hover:border-[#2E4057]"
            >
              <div className="flex items-start justify-between">
                <span className="font-jp text-[22px] font-medium text-[#1F242B]">
                  {obj.labelJp}
                </span>
                <Box className="h-4 w-4 text-[#5B6068] transition-colors group-hover:text-[#B83B2D]" />
              </div>
              <div className="mt-3">
                <p className="font-mono text-[11px] text-[#5B6068]">{obj.romaji}</p>
                <p className="mt-0.5 text-[13px] font-medium text-[#1F242B]">{obj.meaning}</p>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
