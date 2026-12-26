import { useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  Compass,
  LogOut,
  Menu,
  Mic,
  NotebookPen,
  Settings2,
  X,
} from 'lucide-react';
import type { AppView, UserProfile } from '../shared/types';

interface TopBarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  user: UserProfile;
  dueCount: number;
  onOpenPreferences: () => void;
  onLogout: () => void;
}

const PRIMARY_NAV: Array<{ id: AppView; label: string }> = [
  { id: 'path', label: 'Path' },
  { id: 'review', label: "Today's 5" },
  { id: 'words', label: 'My Words' },
];

const STUDIO_TOOLS: Array<{
  id: AppView;
  label: string;
  desc: string;
  icon: typeof BookOpen;
}> = [
  {
    id: 'lessons',
    label: 'Lessons & Register Lab',
    desc: 'Deep dialogues, casual / polite / keigo',
    icon: BookOpen,
  },
  {
    id: 'speaking',
    label: 'Speaking Studio',
    desc: 'Live voice & turn-by-turn coaching',
    icon: Mic,
  },
  {
    id: 'jlpt',
    label: 'JLPT Guide',
    desc: 'Live web search for exam dates & scores',
    icon: Compass,
  },
  {
    id: 'notebook',
    label: 'Notebook Archive',
    desc: 'Saved phrases, notes & speaking logs',
    icon: NotebookPen,
  },
];

export function TopBar({
  activeView,
  onNavigate,
  user,
  dueCount,
  onOpenPreferences,
  onLogout,
}: TopBarProps) {
  const [toolsOpen, setToolsOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const inStudioTool = STUDIO_TOOLS.some((t) => t.id === activeView);

  return (
    <header className="sticky top-0 z-40 h-16 border-b border-[#E4DFD3] bg-[#F9F7F2]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-full max-w-[1160px] items-center justify-between gap-4 px-5 md:px-8">
        {/* Left: Calm Brand Wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('path')}
          className="flex shrink-0 items-center gap-2.5 whitespace-nowrap text-left transition-opacity hover:opacity-80"
        >
          <span
            aria-hidden="true"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#B83B2D] font-jp text-[13px] font-medium text-[#B83B2D]"
          >
            漢
          </span>
          <span className="font-display text-[19px] font-medium tracking-[-0.02em] text-[#1F242B]">
            Nihongo Sensei
          </span>
        </button>

        {/* Center: 3 Calm Beginner-First Tabs */}
        <nav aria-label="Main navigation" className="hidden items-center gap-2 md:flex">
          {PRIMARY_NAV.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative shrink-0 whitespace-nowrap rounded-md px-4 py-2 text-[14px] font-medium transition-colors ${
                  active ? 'text-[#1F242B]' : 'text-[#5B6068] hover:text-[#1F242B]'
                }`}
              >
                {item.label}
                {item.id === 'review' && dueCount > 0 ? (
                  <span className="ml-1.5 font-mono text-[11px] tabular-nums text-[#B83B2D]">
                    {Math.min(5, dueCount)}
                  </span>
                ) : null}
                {active ? (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-4 bottom-0.5 h-[2px] rounded-full bg-[#B83B2D]"
                  />
                ) : null}
              </button>
            );
          })}
        </nav>

        {/* Right: Quiet Studio Tools Dropdown + User Menu */}
        <div className="flex shrink-0 items-center gap-2">
          <div className="relative hidden md:block">
            <button
              type="button"
              onClick={() => {
                setToolsOpen((v) => !v);
                setUserOpen(false);
              }}
              className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors ${
                inStudioTool
                  ? 'bg-[#2E4057] text-white'
                  : 'text-[#5B6068] hover:bg-[#E4DFD3]/45 hover:text-[#1F242B]'
              }`}
            >
              Studio Tools
              <ChevronDown className="h-3.5 w-3.5" />
            </button>

            {toolsOpen ? (
              <div
                className="absolute right-0 mt-2 w-72 rounded-lg border border-[#E4DFD3] bg-white p-2 shadow-sm"
                onMouseLeave={() => setToolsOpen(false)}
              >
                <p className="px-2.5 pb-1.5 pt-1 font-mono text-[10.5px] uppercase tracking-[0.06em] text-[#5B6068]">
                  Explore deeper anytime
                </p>
                {STUDIO_TOOLS.map((tool) => {
                  const Icon = tool.icon;
                  const active = activeView === tool.id;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => {
                        setToolsOpen(false);
                        onNavigate(tool.id);
                      }}
                      className={`flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors ${
                        active ? 'bg-[#F9F7F2]' : 'hover:bg-[#F9F7F2]'
                      }`}
                    >
                      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#2E4057]" />
                      <div>
                        <p className="text-[13px] font-medium text-[#1F242B]">{tool.label}</p>
                        <p className="text-[11.5px] text-[#5B6068]">{tool.desc}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setUserOpen((v) => !v);
                setToolsOpen(false);
              }}
              className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-md border border-[#E4DFD3] bg-white px-3 py-1.5 text-[13px] font-medium text-[#1F242B] transition-colors hover:border-[#2E4057]"
            >
              <span className="max-w-[100px] truncate">{user.displayName}</span>
            </button>

            {userOpen ? (
              <div
                className="absolute right-0 mt-2 w-56 rounded-lg border border-[#E4DFD3] bg-white p-2 shadow-sm"
                onMouseLeave={() => setUserOpen(false)}
              >
                <div className="border-b border-[#E4DFD3] px-2.5 pb-2 pt-1">
                  <p className="truncate text-[13px] font-medium text-[#1F242B]">
                    {user.displayName}
                  </p>
                  <p className="truncate text-[12px] text-[#5B6068]">{user.email}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setUserOpen(false);
                    onOpenPreferences();
                  }}
                  className="mt-1 flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-[13px] text-[#1F242B] hover:bg-[#F9F7F2]"
                >
                  <Settings2 className="h-4 w-4 text-[#5B6068]" />
                  Display Preferences
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUserOpen(false);
                    onLogout();
                  }}
                  className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-[13px] text-[#B83B2D] hover:bg-[#F9F7F2]"
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </button>
              </div>
            ) : null}
          </div>

          <button
            type="button"
            aria-label="Toggle menu"
            onClick={() => setMobileOpen((v) => !v)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#E4DFD3] bg-white text-[#1F242B] md:hidden"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen ? (
        <div className="border-b border-[#E4DFD3] bg-[#F9F7F2] px-5 py-4 md:hidden">
          <div className="flex flex-col gap-1">
            {PRIMARY_NAV.map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onNavigate(item.id);
                    setMobileOpen(false);
                  }}
                  className={`rounded-md px-3 py-2 text-left text-[14px] font-medium ${
                    active ? 'bg-white text-[#B83B2D]' : 'text-[#1F242B]'
                  }`}
                >
                  {item.label}
                  {item.id === 'review' && dueCount > 0 ? ` (${Math.min(5, dueCount)})` : ''}
                </button>
              );
            })}
            <p className="mt-3 px-3 font-mono text-[10.5px] uppercase tracking-[0.06em] text-[#5B6068]">
              Studio Tools
            </p>
            {STUDIO_TOOLS.map((tool) => (
              <button
                key={tool.id}
                type="button"
                onClick={() => {
                  onNavigate(tool.id);
                  setMobileOpen(false);
                }}
                className="rounded-md px-3 py-2 text-left text-[13.5px] text-[#5B6068] hover:bg-white hover:text-[#1F242B]"
              >
                {tool.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </header>
  );
}
