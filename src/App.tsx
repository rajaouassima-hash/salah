import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Calendar,
  CheckSquare,
  ClipboardCheck,
  Columns3,
  FolderKanban,
  Handshake,
  Hourglass,
  Inbox,
  LayoutDashboard,
  Layers,
  Menu,
  Moon,
  Play,
  Plus,
  Settings,
  Sparkles,
  Sun,
  Target,
  X,
} from 'lucide-react';
import { api } from './services/api';
import type { AppPage, UserProfile, WorkspaceData } from './types/adhd';
import { AuthView } from './components/AuthView';
import { QuickCaptureModal } from './components/QuickCaptureModal';
import { DashboardView } from './components/DashboardView';
import { InboxView } from './components/InboxView';
import { GoalsView } from './components/GoalsView';
import { ProjectsView } from './components/ProjectsView';
import { ProjectDetailsView } from './components/ProjectDetailsView';
import { MyTasksView } from './components/MyTasksView';
import { KanbanView } from './components/KanbanView';
import { FocusModeView } from './components/FocusModeView';
import { CalendarView } from './components/CalendarView';
import { WaitingView } from './components/WaitingView';
import { CommitmentsView } from './components/CommitmentsView';
import { ReviewsView } from './components/ReviewsView';
import { ReportsView } from './components/ReportsView';
import { AIAssistantView } from './components/AIAssistantView';
import { SettingsView } from './components/SettingsView';

interface NavItem {
  id: AppPage;
  label: string;
  icon: React.FC<{ className?: string }>;
}

const NAV_GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: 'Execution',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'inbox', label: 'Inbox', icon: Inbox },
      { id: 'focus', label: 'Focus Mode', icon: Play },
      { id: 'my-tasks', label: 'My Tasks', icon: CheckSquare },
      { id: 'kanban', label: 'Kanban Board', icon: Columns3 },
    ],
  },
  {
    title: 'Strategy & Breakdown',
    items: [
      { id: 'goals', label: 'Goals', icon: Target },
      { id: 'projects', label: 'Projects', icon: FolderKanban },
      { id: 'project-details', label: 'Project Plan', icon: Layers },
      { id: 'ai-assistant', label: 'AI Assistant', icon: Sparkles },
    ],
  },
  {
    title: 'Accountability',
    items: [
      { id: 'waiting', label: 'Waiting', icon: Hourglass },
      { id: 'commitments', label: 'Commitments', icon: Handshake },
      { id: 'calendar', label: 'Calendar', icon: Calendar },
      { id: 'reviews', label: 'Reviews', icon: ClipboardCheck },
      { id: 'reports', label: 'Reports', icon: BarChart3 },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },
];

export default function App() {
  const [checkingSession, setCheckingSession] = useState(true);
  const [workspace, setWorkspace] = useState<WorkspaceData | null>(null);
  const [activePage, setActivePage] = useState<AppPage>('dashboard');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [quickCaptureOpen, setQuickCaptureOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window !== 'undefined' && localStorage.getItem('focusos_theme') === 'dark') {
      return 'dark';
    }
    return 'light';
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('focusos_theme', theme);
  }, [theme]);

  const loadWorkspace = useCallback(async () => {
    const data = await api.getWorkspace();
    setWorkspace(data);
    if (data.user.theme === 'dark' || data.user.theme === 'light') {
      setTheme(data.user.theme);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const session = await api.getSession();
        if (session.user && active) {
          await loadWorkspace();
        }
      } catch {
        // Stay on auth view
      } finally {
        if (active) setCheckingSession(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [loadWorkspace]);

  const handleNavigate = useCallback(
    (page: AppPage, options?: { projectId?: string; taskId?: string }) => {
      if (options?.projectId) setSelectedProjectId(options.projectId);
      if (options?.taskId) setSelectedTaskId(options.taskId);
      setActivePage(page);
      setMobileNavOpen(false);
    },
    []
  );

  // Global keyboard shortcuts (when not typing in inputs/textareas/selects)
  useEffect(() => {
    if (!workspace) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'c') {
        e.preventDefault();
        setQuickCaptureOpen(true);
      } else if (e.key === 'f') {
        e.preventDefault();
        handleNavigate('focus');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [workspace, handleNavigate]);

  const handleThemeToggle = async () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (workspace) {
      await api.updateProfile({ theme: next }).catch(() => {});
    }
  };

  const handleThemeSet = async (next: 'light' | 'dark') => {
    setTheme(next);
    if (workspace) {
      await api.updateProfile({ theme: next });
      await loadWorkspace();
    }
  };

  const handleAuthenticated = async (_user: UserProfile) => {
    setSelectedProjectId(null);
    setSelectedTaskId(null);
    await loadWorkspace();
    setActivePage('dashboard');
  };

  const handleLogout = async () => {
    await api.logout();
    setSelectedProjectId(null);
    setSelectedTaskId(null);
    setWorkspace(null);
    setActivePage('dashboard');
  };

  if (checkingSession) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center text-sm text-slate-500">
        Loading FocusOS workspace...
      </div>
    );
  }

  if (!workspace) {
    return (
      <AuthView
        onAuthenticated={handleAuthenticated}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
      />
    );
  }

  const inboxCount = workspace.tasks.filter((t) => t.status === 'INBOX').length;
  const waitingCount = workspace.tasks.filter((t) => t.status === 'WAITING').length;
  const mainProject = workspace.projects.find((p) => p.isMainActive);

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full justify-between p-4">
      <div className="space-y-6">
        <div className="flex items-center justify-between px-2">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-slate-900 dark:bg-blue-600 text-white flex items-center justify-center font-display font-bold text-xs">
              F
            </div>
            <div>
              <span className="font-display font-semibold text-sm text-slate-900 dark:text-white block leading-none">
                FocusOS
              </span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400">
                ADHD Execution OS
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden p-1 text-slate-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setQuickCaptureOpen(true);
            setMobileNavOpen(false);
          }}
          className="w-full py-2 px-3 rounded-xl bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 text-white text-xs font-medium flex items-center justify-between transition-colors"
        >
          <span className="flex items-center gap-1.5">
            <Plus className="w-3.5 h-3.5" />
            <span>Quick Capture</span>
          </span>
          <kbd className="text-[10px] font-mono opacity-80">C</kbd>
        </button>

        <nav aria-label="Workspace navigation" className="space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.title} className="space-y-1">
              <p className="px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {group.title}
              </p>
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activePage === item.id;
                const count =
                  item.id === 'inbox'
                    ? inboxCount
                    : item.id === 'waiting'
                      ? waitingCount
                      : null;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`w-full px-2.5 py-2 rounded-lg text-xs font-medium flex items-center justify-between transition-colors ${
                      isActive
                        ? 'bg-slate-900/5 dark:bg-slate-800 text-slate-900 dark:text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100/70 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {count !== null && count > 0 && (
                      <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
      </div>

      <div className="pt-4 border-t border-slate-200 dark:border-slate-800 px-2 space-y-1">
        <p className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
          {workspace.user.name}
        </p>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
          {workspace.user.email}
        </p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 sticky top-0 h-screen overflow-y-auto">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 lg:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileNavOpen(false);
          }}
        >
          <aside className="w-64 h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 overflow-y-auto">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-14 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-sm px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {mainProject ? `Main Project: ${mainProject.name}` : 'No Active Project'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setQuickCaptureOpen(true)}
              className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 text-white text-xs font-medium flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Capture</span>
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('focus')}
              className="hidden sm:flex px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 items-center gap-1"
            >
              <Play className="w-3 h-3" />
              <span>Focus</span>
            </button>
            <button
              type="button"
              onClick={handleThemeToggle}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Active Page Body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {activePage === 'dashboard' && (
            <DashboardView
              workspace={workspace}
              onNavigate={handleNavigate}
              onOpenQuickCapture={() => setQuickCaptureOpen(true)}
            />
          )}
          {activePage === 'inbox' && (
            <InboxView
              workspace={workspace}
              onRefresh={loadWorkspace}
              onOpenQuickCapture={() => setQuickCaptureOpen(true)}
            />
          )}
          {activePage === 'goals' && (
            <GoalsView
              workspace={workspace}
              onRefresh={loadWorkspace}
              onNavigate={handleNavigate}
            />
          )}
          {activePage === 'projects' && (
            <ProjectsView
              workspace={workspace}
              onRefresh={loadWorkspace}
              onNavigate={handleNavigate}
            />
          )}
          {activePage === 'project-details' && (
            <ProjectDetailsView
              workspace={workspace}
              projectId={selectedProjectId}
              onRefresh={loadWorkspace}
              onNavigate={handleNavigate}
            />
          )}
          {activePage === 'my-tasks' && (
            <MyTasksView
              workspace={workspace}
              initialTaskId={selectedTaskId}
              onRefresh={loadWorkspace}
              onNavigate={handleNavigate}
            />
          )}
          {activePage === 'kanban' && (
            <KanbanView
              workspace={workspace}
              onRefresh={loadWorkspace}
              onNavigate={handleNavigate}
            />
          )}
          {activePage === 'focus' && (
            <FocusModeView
              workspace={workspace}
              initialTaskId={selectedTaskId}
              onRefresh={loadWorkspace}
              onNavigate={handleNavigate}
            />
          )}
          {activePage === 'calendar' && (
            <CalendarView workspace={workspace} onNavigate={handleNavigate} />
          )}
          {activePage === 'waiting' && (
            <WaitingView workspace={workspace} onRefresh={loadWorkspace} />
          )}
          {activePage === 'commitments' && (
            <CommitmentsView workspace={workspace} onRefresh={loadWorkspace} />
          )}
          {activePage === 'reviews' && (
            <ReviewsView workspace={workspace} onRefresh={loadWorkspace} />
          )}
          {activePage === 'reports' && (
            <ReportsView workspace={workspace} onNavigate={handleNavigate} />
          )}
          {activePage === 'ai-assistant' && (
            <AIAssistantView
              workspace={workspace}
              onRefresh={loadWorkspace}
              onNavigate={handleNavigate}
            />
          )}
          {activePage === 'settings' && (
            <SettingsView
              user={workspace.user}
              theme={theme}
              onThemeChange={handleThemeSet}
              onProfileUpdated={loadWorkspace}
              onLogout={handleLogout}
            />
          )}
        </main>
      </div>

      {/* Universal Quick Capture Modal */}
      <QuickCaptureModal
        open={quickCaptureOpen}
        onClose={() => setQuickCaptureOpen(false)}
        projects={workspace.projects}
        defaultResponsible={workspace.user.name}
        onCaptured={loadWorkspace}
      />
    </div>
  );
}
