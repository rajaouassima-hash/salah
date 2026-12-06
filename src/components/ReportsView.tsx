import React from 'react';
import { BarChart3 } from 'lucide-react';
import type { AppPage, WorkspaceData } from '../types/adhd';
import {
  KANBAN_STATUSES,
  calculateGoalProgress,
  calculateProjectProgress,
  formatMinutes,
  getLocalTodayIso,
} from '../utils/adhdLogic';

interface ReportsViewProps {
  workspace: WorkspaceData;
  onNavigate: (page: AppPage, options?: { projectId?: string }) => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({ workspace, onNavigate }) => {
  const todayIso = getLocalTodayIso();
  const totalBudget = workspace.projects.reduce((s, p) => s + p.budget, 0);
  const totalSpend = workspace.projects.reduce((s, p) => s + p.actualSpend, 0);
  const totalFocusMins = workspace.focusSessions
    .filter((s) => s.sessionType === 'work')
    .reduce((s, fs) => s + fs.actualMinutes, 0);
  const verifiedDeliverables = workspace.deliverables.filter(
    (d) => d.status === 'Verified'
  ).length;

  const fulfilledCommitments = workspace.commitments.filter((c) => c.status === 'Fulfilled').length;
  const missedCommitments = workspace.commitments.filter((c) => c.status === 'Missed').length;
  const overdueCommitments = workspace.commitments.filter(
    (c) =>
      c.status !== 'Fulfilled' &&
      c.status !== 'Missed' &&
      Boolean(c.deadline) &&
      c.deadline < todayIso
  ).length;
  const activeCommitments = workspace.commitments.filter(
    (c) => c.status !== 'Fulfilled' && c.status !== 'Missed'
  ).length;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Execution Telemetry
        </p>
        <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white mt-0.5">
          Reports &amp; Portfolio Health
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Objective progress across goals, projects, verified deliverables, budget vs actual spend, and focus time.
        </p>
      </div>

      {/* Top Portfolio Metrics */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <p className="text-xs text-slate-500">Total Focus Time Logged</p>
          <p className="font-display text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {formatMinutes(totalFocusMins)}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <p className="text-xs text-slate-500">Deliverables Verified</p>
          <p className="font-display text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {verifiedDeliverables} / {workspace.deliverables.length}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <p className="text-xs text-slate-500">Portfolio Spend vs Budget (USD)</p>
          <p className="font-display text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            ${totalSpend.toLocaleString()} / ${totalBudget.toLocaleString()}
          </p>
          <p className="text-[11px] font-mono text-slate-500 mt-1">
            Remaining: ${(totalBudget - totalSpend).toLocaleString()}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <p className="text-xs text-slate-500">Task Completion Rate</p>
          <p className="font-display text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {workspace.tasks.length > 0
              ? Math.round(
                  (workspace.tasks.filter((t) => t.status === 'DONE').length /
                    workspace.tasks.length) *
                    100
                )
              : 0}
            %
          </p>
        </div>
      </section>

      {/* Task Stage & Commitment Breakdown */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Task Pipeline Distribution ({workspace.tasks.length} total)
          </h2>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
            {KANBAN_STATUSES.map((st) => (
              <div
                key={st}
                className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
              >
                <p className="text-[10px] font-semibold uppercase text-slate-500">{st}</p>
                <p className="font-mono text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
                  {workspace.tasks.filter((t) => t.status === st).length}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Commitments Reliability ({workspace.commitments.length} total)
          </h2>
          <div className="grid grid-cols-4 gap-2 text-center">
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <p className="text-[10px] font-semibold uppercase text-slate-500">Active</p>
              <p className="font-mono text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
                {activeCommitments}
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <p className="text-[10px] font-semibold uppercase text-slate-500">Fulfilled</p>
              <p className="font-mono text-lg font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5">
                {fulfilledCommitments}
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <p className="text-[10px] font-semibold uppercase text-slate-500">Overdue</p>
              <p className="font-mono text-lg font-semibold text-amber-600 dark:text-amber-400 mt-0.5">
                {overdueCommitments}
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <p className="text-[10px] font-semibold uppercase text-slate-500">Missed</p>
              <p className="font-mono text-lg font-semibold text-rose-600 dark:text-rose-400 mt-0.5">
                {missedCommitments}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Project Performance & Decision Table */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Project Performance &amp; Continue / Pause Recommendations
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider">
              <tr>
                <th className="px-5 py-3">Project</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Tasks</th>
                <th className="px-4 py-3">Milestones</th>
                <th className="px-4 py-3">Spend / Budget (USD)</th>
                <th className="px-4 py-3">Focus Time</th>
                <th className="px-5 py-3">Recommendation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {workspace.projects.map((p) => {
                const prog = calculateProjectProgress(
                  p.id,
                  workspace.tasks,
                  workspace.milestones,
                  workspace.deliverables
                );
                const projectTaskIds = new Set(
                  workspace.tasks.filter((t) => t.projectId === p.id).map((t) => t.id)
                );
                const focusMins = workspace.focusSessions
                  .filter(
                    (s) =>
                      s.sessionType === 'work' &&
                      s.taskId !== null &&
                      projectTaskIds.has(s.taskId)
                  )
                  .reduce((sum, s) => sum + s.actualMinutes, 0);

                const recommendation = p.isMainActive
                  ? 'Continue (Main Focus)'
                  : p.status === 'Backlog'
                    ? 'Hold in Backlog until Main completes'
                    : p.status === 'Completed'
                      ? 'Completed — Archive'
                      : 'Review scope or pause';

                return (
                  <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="px-5 py-3.5 font-medium text-slate-900 dark:text-white">
                      <button
                        type="button"
                        onClick={() => onNavigate('project-details', { projectId: p.id })}
                        className="hover:text-blue-600 dark:hover:text-blue-400 text-left"
                      >
                        {p.name}
                      </button>
                    </td>
                    <td className="px-4 py-3.5 font-mono">
                      {p.isMainActive ? 'MAIN ACTIVE' : p.status}
                    </td>
                    <td className="px-4 py-3.5 font-mono tabular-nums">
                      {prog.doneTasks}/{prog.totalTasks} ({prog.percent}%)
                    </td>
                    <td className="px-4 py-3.5 font-mono tabular-nums">
                      {prog.completedMilestones}/{prog.totalMilestones}
                    </td>
                    <td className="px-4 py-3.5 font-mono tabular-nums">
                      ${p.actualSpend.toLocaleString()} / ${p.budget.toLocaleString()}
                    </td>
                    <td className="px-4 py-3.5 font-mono tabular-nums">
                      {formatMinutes(focusMins)}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600 dark:text-slate-300">
                      {recommendation}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Goal Progress Summary */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
        <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
          Goal Achievement vs Target
        </h2>
        <div className="space-y-3">
          {workspace.goals.map((g) => {
            const pct = calculateGoalProgress(
              g,
              workspace.projects,
              workspace.tasks,
              workspace.milestones,
              workspace.deliverables
            );
            return (
              <div key={g.id} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {g.name} · {g.category}
                  </span>
                  <span className="font-mono tabular-nums text-slate-500">
                    {pct}% (Target: {g.targetDate || 'Ongoing'})
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-blue-600 dark:bg-blue-500"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
