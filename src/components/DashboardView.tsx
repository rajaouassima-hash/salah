import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FolderKanban,
  Inbox,
  Play,
  Sparkles,
  Target,
} from 'lucide-react';
import type { AppPage, WorkspaceData } from '../types/adhd';
import {
  KANBAN_STATUSES,
  buildOperationalAlerts,
  calculateGoalProgress,
  calculateProjectProgress,
  formatMinutes,
  getLocalTodayIso,
  getNextPhysicalActionForTask,
  timestampToLocalDateIso,
  toLocalDateIso,
} from '../utils/adhdLogic';

interface DashboardViewProps {
  workspace: WorkspaceData;
  onNavigate: (page: AppPage, options?: { projectId?: string; taskId?: string }) => void;
  onOpenQuickCapture: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  workspace,
  onNavigate,
  onOpenQuickCapture,
}) => {
  const todayIso = getLocalTodayIso();
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
  const weekStartIso = toLocalDateIso(sevenDaysAgo);
  const formattedToday = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const mainProject = workspace.projects.find((p) => p.isMainActive) ?? null;
  const mainGoal = mainProject?.goalId
    ? workspace.goals.find((g) => g.id === mainProject.goalId) ?? null
    : workspace.goals.find((g) => g.status === 'Active') ?? null;

  const mainProjectProgress = mainProject
    ? calculateProjectProgress(
        mainProject.id,
        workspace.tasks,
        workspace.milestones,
        workspace.deliverables
      )
    : null;

  const mainTask =
    workspace.tasks.find((t) => t.isMainExecution && t.status !== 'DONE') ??
    workspace.tasks.find((t) => t.dailyPriorityRank === 1 && t.status !== 'DONE') ??
    workspace.tasks.find((t) => t.status === 'IN PROGRESS') ??
    null;

  const nextAction = mainTask
    ? getNextPhysicalActionForTask(mainTask, workspace.physicalActions)
    : null;

  const secondaryPriorities = workspace.tasks
    .filter(
      (t) =>
        t.status !== 'DONE' &&
        t.id !== mainTask?.id &&
        (t.dailyPriorityRank === 2 || t.dailyPriorityRank === 3 || t.dailyPriorityRank === 1)
    )
    .sort((a, b) => (a.dailyPriorityRank ?? 9) - (b.dailyPriorityRank ?? 9))
    .slice(0, 2);

  const dueTodayTasks = workspace.tasks.filter(
    (t) => t.status !== 'DONE' && t.deadline && t.deadline <= todayIso
  );
  const waitingTasks = workspace.tasks.filter((t) => t.status === 'WAITING');
  const overdueCommitments = workspace.commitments.filter(
    (c) =>
      c.status !== 'Fulfilled' &&
      c.status !== 'Missed' &&
      Boolean(c.deadline) &&
      c.deadline < todayIso
  );

  const alerts = buildOperationalAlerts(
    workspace.tasks,
    workspace.commitments,
    workspace.physicalActions,
    todayIso
  );

  const totalFocusMinutesToday = workspace.focusSessions
    .filter(
      (s) =>
        s.sessionType === 'work' &&
        timestampToLocalDateIso(s.startedAt) === todayIso
    )
    .reduce((sum, s) => sum + s.actualMinutes, 0);

  const totalFocusMinutesWeek = workspace.focusSessions
    .filter(
      (s) =>
        s.sessionType === 'work' &&
        timestampToLocalDateIso(s.startedAt) >= weekStartIso
    )
    .reduce((sum, s) => sum + s.actualMinutes, 0);

  const inboxCount = workspace.tasks.filter((t) => t.status === 'INBOX').length;

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {formattedToday}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white mt-0.5">
            Daily Execution Center
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenQuickCapture}
            className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            + Capture Idea
          </button>
          <button
            type="button"
            onClick={() => onNavigate('ai-assistant')}
            className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>Plan My Day</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('focus', mainTask ? { taskId: mainTask.id } : undefined)}
            className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 text-white text-xs font-medium flex items-center gap-1.5 transition-colors"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Enter Focus Mode</span>
          </button>
        </div>
      </div>

      {/* Top Row: Active Project & Focus Hero */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Main Task Execution Card */}
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                Single Active Execution Task
              </span>
              {mainProject && (
                <button
                  type="button"
                  onClick={() => onNavigate('project-details', { projectId: mainProject.id })}
                  className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white truncate max-w-[260px]"
                >
                  {mainProject.name}
                </button>
              )}
            </div>

            {mainTask ? (
              <div className="space-y-3">
                <h2 className="font-display text-xl sm:text-2xl font-semibold text-slate-900 dark:text-white leading-snug">
                  {mainTask.title}
                </h2>
                {mainTask.outcome && (
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    Outcome: {mainTask.outcome}
                  </p>
                )}

                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                      Next Physical Action
                    </span>
                    <span className="font-mono tabular-nums">
                      ~{nextAction ? nextAction.estimatedMinutes : mainTask.estimatedMinutes} min
                    </span>
                  </div>
                  <p className="text-base font-medium text-slate-900 dark:text-slate-100">
                    {nextAction
                      ? nextAction.title
                      : mainTask.nextPhysicalAction || 'Break this task into a 5-minute physical step.'}
                  </p>
                  {nextAction?.completionCondition && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Done when: {nextAction.completionCondition}
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="py-6 space-y-2">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  No main task is locked for execution right now.
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Pick one priority from My Tasks or let Plan My Day suggest your top action.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('my-tasks')}
                  className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                >
                  <span>Select main execution task</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              Focus logged today: {formatMinutes(totalFocusMinutesToday)} · Weekly total:{' '}
              {formatMinutes(totalFocusMinutesWeek)}
            </div>
            {mainTask && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate('my-tasks', { taskId: mainTask.id })}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Inspect Steps
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('focus', { taskId: mainTask.id })}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium hover:bg-slate-800 dark:hover:bg-blue-500 flex items-center gap-1.5"
                >
                  <Play className="w-3 h-3" />
                  <span>Start Focus Timer</span>
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Main Active Project + Max 3 Daily Priorities */}
        <section className="lg:col-span-5 flex flex-col gap-5">
          {/* Main Project & Goal */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <FolderKanban className="w-3.5 h-3.5" />
                <span>Main Active Project (1 Max)</span>
              </span>
              {mainProject && (
                <button
                  type="button"
                  onClick={() => onNavigate('project-details', { projectId: mainProject.id })}
                  className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Open Plan
                </button>
              )}
            </div>

            {mainProject && mainProjectProgress ? (
              <div className="space-y-2.5">
                <div>
                  <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                    {mainProject.name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {mainGoal ? `Goal: ${mainGoal.name}` : 'No linked goal'} · Due{' '}
                    <span className="font-mono tabular-nums">
                      {mainProject.deadline || 'Unscheduled'}
                    </span>
                  </p>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    <span>
                      {mainProjectProgress.doneTasks}/{mainProjectProgress.totalTasks} tasks ·{' '}
                      {mainProjectProgress.completedMilestones}/
                      {mainProjectProgress.totalMilestones} milestones
                    </span>
                    <span className="font-semibold">{mainProjectProgress.percent}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-blue-600 dark:bg-blue-500 transition-all"
                      style={{ width: `${mainProjectProgress.percent}%` }}
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-xs text-slate-500 dark:text-slate-400 space-y-2">
                <p>No active project selected. Choose one main project to avoid overload.</p>
                <button
                  type="button"
                  onClick={() => onNavigate('projects')}
                  className="font-medium text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Choose active project →
                </button>
              </div>
            )}
          </div>

          {/* Secondary Priorities (Max 3 Total) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3 flex-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Secondary Daily Priorities (Up to 2)
              </span>
              <button
                type="button"
                onClick={() => onNavigate('my-tasks')}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                Manage 3 Slots
              </button>
            </div>
            {secondaryPriorities.length > 0 ? (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {secondaryPriorities.map((t) => (
                  <li key={t.id} className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onNavigate('my-tasks', { taskId: t.id })}
                        className="text-sm font-medium text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400 text-left truncate block w-full"
                      >
                        #{t.dailyPriorityRank ?? '—'} · {t.title}
                      </button>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {t.nextPhysicalAction || t.status}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('focus', { taskId: t.id })}
                      className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 shrink-0"
                    >
                      Focus
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No secondary priorities queued. Keep the day light or assign up to two backup tasks.
              </p>
            )}
          </div>
        </section>
      </div>

      {/* Workflow Strip: 6 Kanban Statuses + Inbox */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {KANBAN_STATUSES.map((status) => {
          const count = workspace.tasks.filter((t) => t.status === status).length;
          return (
            <button
              key={status}
              type="button"
              onClick={() => onNavigate(status === 'INBOX' ? 'inbox' : status === 'WAITING' ? 'waiting' : 'kanban')}
              className="text-left p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
            >
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {status}
              </p>
              <p className="font-display text-2xl font-semibold text-slate-900 dark:text-white mt-1 font-mono tabular-nums">
                {count}
              </p>
            </button>
          );
        })}
      </section>

      {/* Bottom Row: Operational Alerts + Deadlines/Waiting + Goal Progress */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Operational Alerts */}
        <section className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              <span>Operational Attention ({alerts.length})</span>
            </h3>
            {inboxCount > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('inbox')}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
              >
                <Inbox className="w-3.5 h-3.5" />
                <span>{inboxCount} in Inbox to clarify</span>
              </button>
            )}
          </div>

          {alerts.length > 0 ? (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
              {alerts.slice(0, 8).map((alert) => (
                <li key={alert.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {alert.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{alert.detail}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate(
                        alert.entityType === 'commitment'
                          ? 'commitments'
                          : alert.kind === 'follow_up_due'
                            ? 'waiting'
                            : 'my-tasks',
                        alert.entityType === 'task' ? { taskId: alert.entityId } : undefined
                      )
                    }
                    className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline shrink-0"
                  >
                    Resolve
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="py-6 flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4" />
              <span>All clear — no overdue tasks, stalled items, or missed commitments.</span>
            </div>
          )}
        </section>

        {/* Deadlines, Waiting & Active Goals */}
        <section className="lg:col-span-6 space-y-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-slate-500" />
              <span>Today&apos;s Deadlines, Waiting & Overdue Commitments</span>
            </h3>
            <div className="grid grid-cols-3 gap-3 text-center">
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
              >
                <p className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                  {dueTodayTasks.length}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Due / Overdue
                </p>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('waiting')}
                className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
              >
                <p className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                  {waitingTasks.length}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Waiting Items
                </p>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('commitments')}
                className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
              >
                <p className="text-xl font-semibold font-mono tabular-nums text-rose-600 dark:text-rose-400">
                  {overdueCommitments.length}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Overdue Promises
                </p>
              </button>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Target className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Active Goals Progress</span>
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('goals')}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                All Goals
              </button>
            </div>
            {workspace.goals.length > 0 ? (
              <div className="space-y-3">
                {workspace.goals.slice(0, 3).map((goal) => {
                  const pct = calculateGoalProgress(
                    goal,
                    workspace.projects,
                    workspace.tasks,
                    workspace.milestones,
                    workspace.deliverables
                  );
                  return (
                    <div key={goal.id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-800 dark:text-slate-200 truncate pr-3">
                          {goal.name} ·{' '}
                          <span className="text-slate-500 dark:text-slate-400 font-normal">
                            {goal.category}
                          </span>
                        </span>
                        <span className="font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-300">
                          {pct}%
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-emerald-600 dark:bg-emerald-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Create a measurable goal to connect daily tasks to long-term outcomes.
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
