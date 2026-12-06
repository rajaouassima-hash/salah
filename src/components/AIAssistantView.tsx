import React, { useEffect, useState } from 'react';
import { CheckCircle2, Sparkles } from 'lucide-react';
import { api, type GeneratedProjectPlan, type GeneratedTaskBreakdown } from '../services/api';
import type { AppPage, WorkspaceData } from '../types/adhd';

interface AIAssistantViewProps {
  workspace: WorkspaceData;
  onRefresh: () => Promise<void>;
  onNavigate: (page: AppPage, options?: { projectId?: string; taskId?: string }) => void;
}

type ToolTab = 'plan-day' | 'plan-project' | 'break-task' | 'next-action' | 'weekly-review';

export const AIAssistantView: React.FC<AIAssistantViewProps> = ({
  workspace,
  onRefresh,
  onNavigate,
}) => {
  const [tab, setTab] = useState<ToolTab>('plan-day');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Tool 1: Plan My Day
  const [dayPlan, setDayPlan] = useState<{
    summary: string;
    overloadWarning: string;
    recommendations: Array<{
      taskId: string;
      taskTitle: string;
      suggestedRank: 1 | 2 | 3;
      reason: string;
    }>;
  } | null>(null);

  // Tool 2: Plan a Project
  const [projObjective, setProjObjective] = useState('');
  const [projGoalId, setProjGoalId] = useState('');
  const [projPlan, setProjPlan] = useState<GeneratedProjectPlan | null>(null);

  // Tool 3: Break a Task
  const [selectedTaskId, setSelectedTaskId] = useState(
    workspace.tasks.find((t) => t.status !== 'DONE')?.id || ''
  );
  const [breakdown, setBreakdown] = useState<GeneratedTaskBreakdown | null>(null);

  useEffect(() => {
    const activeTasks = workspace.tasks.filter((t) => t.status !== 'DONE');
    if (activeTasks.length === 0) {
      setSelectedTaskId('');
    } else if (!activeTasks.some((t) => t.id === selectedTaskId)) {
      setSelectedTaskId(activeTasks[0].id);
    }
  }, [workspace.tasks, selectedTaskId]);

  // Tool 4: What's My Next Action?
  const [nextActionRes, setNextActionRes] = useState<{
    taskId: string;
    taskTitle: string;
    nextPhysicalAction: string;
    estimatedMinutes: number;
    whyThisFirst: string;
    blockerNote: string;
  } | null>(null);

  // Tool 5: Weekly Review
  const [weeklyRes, setWeeklyRes] = useState<{
    factualSummary: string;
    blockersAndRisks: string[];
    recommendedImprovements: string[];
    suggestedNextWeekObjective: string;
  } | null>(null);

  const runPlanDay = async () => {
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const res = await api.aiPlanDay();
      setDayPlan(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI daily planning failed.');
    } finally {
      setLoading(false);
    }
  };

  const applyDailyPlan = async () => {
    if (!dayPlan) return;
    setLoading(true);
    setError('');
    try {
      const validRecs = dayPlan.recommendations
        .slice(0, 3)
        .filter((rec) => workspace.tasks.some((t) => t.id === rec.taskId && t.status !== 'DONE'));
      const recIds = new Set(validRecs.map((r) => r.taskId));

      for (const existing of workspace.tasks) {
        if (
          existing.status !== 'DONE' &&
          !recIds.has(existing.id) &&
          (existing.dailyPriorityRank !== null || existing.isMainExecution)
        ) {
          await api.updateTask(existing.id, {
            dailyPriorityRank: null,
            isMainExecution: false,
          });
        }
      }

      for (const rec of validRecs) {
        await api.updateTask(rec.taskId, {
          dailyPriorityRank: rec.suggestedRank,
          isMainExecution: rec.suggestedRank === 1,
        });
      }
      setNotice('Approved daily top 3 priorities and locked #1 as Main Execution.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not apply daily priorities.');
    } finally {
      setLoading(false);
    }
  };

  const runPlanProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projObjective.trim()) return;
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const g = workspace.goals.find((goal) => goal.id === projGoalId);
      const res = await api.aiPlanProject(
        projObjective.trim(),
        g ? `${g.name}: ${g.targetOutcome}` : ''
      );
      setProjPlan(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI project planning failed.');
    } finally {
      setLoading(false);
    }
  };

  const approveProjectPlan = async () => {
    if (!projPlan) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.aiApproveProjectPlan({
        goalId: projGoalId || null,
        makeMainActive: false,
        plan: projPlan,
      });
      setProjPlan(null);
      setProjObjective('');
      await onRefresh();
      onNavigate('project-details', { projectId: res.projectId });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save project plan.');
    } finally {
      setLoading(false);
    }
  };

  const runBreakTask = async () => {
    const task = workspace.tasks.find((t) => t.id === selectedTaskId);
    if (!task) return;
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const res = await api.aiBreakTask({
        taskId: task.id,
        taskTitle: task.title,
        taskDescription: task.description || task.outcome,
      });
      setBreakdown(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI task breakdown failed.');
    } finally {
      setLoading(false);
    }
  };

  const approveBreakdown = async () => {
    if (!breakdown || !selectedTaskId) return;
    setLoading(true);
    setError('');
    try {
      await api.batchPhysicalActions({
        taskId: selectedTaskId,
        subtasks: breakdown.subtasks,
        actions: breakdown.physicalActions,
      });
      setBreakdown(null);
      setNotice('Approved physical actions saved to task.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save breakdown.');
    } finally {
      setLoading(false);
    }
  };

  const runNextAction = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.aiNextAction(selectedTaskId || undefined);
      setNextActionRes(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Next action suggestion failed.');
    } finally {
      setLoading(false);
    }
  };

  const runWeeklyReview = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.aiWeeklyReview();
      setWeeklyRes(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Weekly AI review failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Human-in-the-Loop Execution Coach
          </p>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white mt-0.5">
            AI Execution Assistant
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Structured execution tools that propose concrete actions for your approval — never overwriting priorities silently.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('inbox')}
          className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline self-start sm:self-auto"
        >
          Open Stage 2 Inbox Clarifier →
        </button>
      </div>

      {/* Tool Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'plan-day', label: 'Plan My Day (Top 3)' },
          { id: 'plan-project', label: 'Plan a Project' },
          { id: 'break-task', label: 'Break Task Into Small Steps' },
          { id: 'next-action', label: "What's My Next Action?" },
          { id: 'weekly-review', label: 'Weekly Review' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTab(t.id as ToolTab);
              setError('');
              setNotice('');
            }}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors ${
              tab === t.id
                ? 'bg-slate-900 dark:bg-blue-600 text-white border-slate-900 dark:border-blue-600'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {notice && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
          <CheckCircle2 className="w-4 h-4" />
          <span>{notice}</span>
        </div>
      )}

      {/* Tab Content */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
        {tab === 'plan-day' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Plan My Day (Max 3 Priorities)
                </h2>
                <p className="text-xs text-slate-500">
                  Evaluates deadlines, active project alignment, and impact scores without exceeding 3 priorities.
                </p>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={runPlanDay}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{loading ? 'Planning...' : 'Recommend Top 3 Priorities'}</span>
              </button>
            </div>

            {dayPlan && (
              <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <p className="text-sm text-slate-800 dark:text-slate-200">{dayPlan.summary}</p>
                {dayPlan.overloadWarning && (
                  <p className="text-xs text-amber-700 dark:text-amber-400">
                    Overload note: {dayPlan.overloadWarning}
                  </p>
                )}
                <ul className="space-y-2">
                  {dayPlan.recommendations.map((rec) => (
                    <li
                      key={rec.taskId}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
                    >
                      <p className="font-semibold text-slate-900 dark:text-white">
                        #{rec.suggestedRank} · {rec.taskTitle}
                      </p>
                      <p className="text-slate-600 dark:text-slate-400 mt-0.5">{rec.reason}</p>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  disabled={loading}
                  onClick={applyDailyPlan}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium"
                >
                  Approve &amp; Apply Top 3 Priorities
                </button>
              </div>
            )}
          </div>
        )}

        {tab === 'plan-project' && (
          <div className="space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Plan a Project (Goal → Milestones → Tasks)
            </h2>
            <form onSubmit={runPlanProject} className="space-y-3">
              <select
                value={projGoalId}
                onChange={(e) => setProjGoalId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
              >
                <option value="">Optional: Link to Goal</option>
                {workspace.goals.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
              <textarea
                rows={3}
                required
                value={projObjective}
                onChange={(e) => setProjObjective(e.target.value)}
                placeholder="Describe the project objective and target deadline..."
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
              />
              <button
                type="submit"
                disabled={loading}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium"
              >
                {loading ? 'Drafting Plan...' : 'Generate Project Plan'}
              </button>
            </form>

            {projPlan && (
              <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <p className="text-sm font-semibold">{projPlan.name}</p>
                <p className="text-xs text-slate-600 dark:text-slate-400">{projPlan.objective}</p>
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {projPlan.milestones.map((m, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs space-y-1"
                    >
                      <p className="font-semibold text-slate-900 dark:text-white">
                        M{idx + 1}: {m.name} (Day +{m.deadlineOffsetDays})
                      </p>
                      <p className="text-slate-500">Deliverable: {m.deliverableSummary}</p>
                      <ul className="list-disc pl-4 text-slate-600 dark:text-slate-300">
                        {m.tasks.map((t, ti) => (
                          <li key={ti}>
                            {t.title} — <span className="italic">{t.nextPhysicalAction}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={loading}
                  onClick={approveProjectPlan}
                  className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-medium"
                >
                  Approve &amp; Save Project to Backlog
                </button>
              </div>
            )}
          </div>
        )}

        {(tab === 'break-task' || tab === 'next-action') && (
          <div className="space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {tab === 'break-task'
                ? 'Break Task Into Concrete 2–15 Min Physical Actions'
                : "What's My Next Physical Action?"}
            </h2>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <select
                value={selectedTaskId}
                onChange={(e) => setSelectedTaskId(e.target.value)}
                className="flex-1 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
              >
                {workspace.tasks
                  .filter((t) => t.status !== 'DONE')
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title} ({t.status})
                    </option>
                  ))}
              </select>
              <button
                type="button"
                disabled={loading || !selectedTaskId}
                onClick={tab === 'break-task' ? runBreakTask : runNextAction}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium"
              >
                {loading ? 'Working...' : tab === 'break-task' ? 'Generate Micro-Steps' : 'Find Next Step'}
              </button>
            </div>

            {tab === 'break-task' && breakdown && (
              <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <ul className="space-y-1.5 text-xs">
                  {breakdown.physicalActions.map((a, i) => (
                    <li
                      key={i}
                      className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                    >
                      {a.title} ({a.estimatedMinutes}m)
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={approveBreakdown}
                  className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-medium"
                >
                  Approve &amp; Save Physical Actions
                </button>
              </div>
            )}

            {tab === 'next-action' && nextActionRes && (
              <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 space-y-2">
                <p className="text-xs font-mono text-blue-700 dark:text-blue-300">
                  {nextActionRes.taskTitle} · ~{nextActionRes.estimatedMinutes}m
                </p>
                <p className="text-base font-semibold text-slate-900 dark:text-white">
                  {nextActionRes.nextPhysicalAction}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {nextActionRes.whyThisFirst}
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('focus', { taskId: nextActionRes.taskId })}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium"
                >
                  Start in Focus Mode
                </button>
              </div>
            )}
          </div>
        )}

        {tab === 'weekly-review' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                AI Weekly Review Summary
              </h2>
              <button
                type="button"
                disabled={loading}
                onClick={runWeeklyReview}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium"
              >
                {loading ? 'Analyzing...' : 'Generate Weekly Diagnostic'}
              </button>
            </div>
            {weeklyRes && (
              <div className="space-y-3 text-xs">
                <p className="text-sm text-slate-900 dark:text-white">{weeklyRes.factualSummary}</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <p className="font-semibold text-slate-500">Blockers &amp; Risks</p>
                    <ul className="list-disc pl-4 mt-1 space-y-0.5 text-slate-700 dark:text-slate-300">
                      {weeklyRes.blockersAndRisks.map((b, i) => (
                        <li key={i}>{b}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <p className="font-semibold text-slate-500">Recommended Improvements</p>
                    <ul className="list-disc pl-4 mt-1 space-y-0.5 text-slate-700 dark:text-slate-300">
                      {weeklyRes.recommendedImprovements.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>
                </div>
                <p className="font-semibold text-blue-600 dark:text-blue-400">
                  Suggested Next Week Objective: {weeklyRes.suggestedNextWeekObjective}
                </p>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
