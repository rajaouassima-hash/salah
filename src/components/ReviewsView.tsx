import React, { useState } from 'react';
import { CheckCircle2, ClipboardCheck, Sparkles } from 'lucide-react';
import { api } from '../services/api';
import type { ReviewType, WorkspaceData } from '../types/adhd';
import { buildReviewMetrics, formatMinutes, getLocalTodayIso } from '../utils/adhdLogic';

interface ReviewsViewProps {
  workspace: WorkspaceData;
  onRefresh: () => Promise<void>;
}

export const ReviewsView: React.FC<ReviewsViewProps> = ({ workspace, onRefresh }) => {
  const [reviewType, setReviewType] = useState<ReviewType>('daily');
  const todayIso = getLocalTodayIso();

  const [distractions, setDistractions] = useState('');
  const [stopAction, setStopAction] = useState('');
  const [startAction, setStartAction] = useState('');
  const [continueAction, setContinueAction] = useState('');
  const [nextObjective, setNextObjective] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState('');
  const [saveError, setSaveError] = useState('');

  // AI Weekly Review
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiInsight, setAiInsight] = useState<{
    factualSummary: string;
    blockersAndRisks: string[];
    recommendedImprovements: string[];
    suggestedNextWeekObjective: string;
  } | null>(null);

  const totalFocusMinutes = workspace.focusSessions
    .filter((s) => s.sessionType === 'work')
    .reduce((sum, s) => sum + s.actualMinutes, 0);

  const metrics = buildReviewMetrics(
    workspace.tasks,
    workspace.projects,
    workspace.milestones,
    workspace.deliverables,
    workspace.goals,
    workspace.commitments,
    totalFocusMinutes,
    todayIso
  );

  const periodKey =
    reviewType === 'daily'
      ? todayIso
      : reviewType === 'weekly'
        ? `W-${todayIso}`
        : todayIso.slice(0, 7);

  const handleSaveReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedBanner('');
    setSaveError('');
    try {
      await api.saveReview({
        reviewType,
        periodKey,
        metricsSnapshot: metrics,
        distractions,
        stopAction,
        startAction,
        continueAction,
        nextObjective,
        notes,
      });
      setDistractions('');
      setStopAction('');
      setStartAction('');
      setContinueAction('');
      setNextObjective('');
      setNotes('');
      setSavedBanner(`Saved ${reviewType} review for ${periodKey}.`);
      await onRefresh();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to save review.');
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateAiWeekly = async () => {
    setAiLoading(true);
    setAiError('');
    try {
      const res = await api.aiWeeklyReview();
      setAiInsight(res);
      if (!nextObjective) setNextObjective(res.suggestedNextWeekObjective);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to generate AI review.');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Stage 7 · Real Data Feedback Loop
          </p>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white mt-0.5">
            Daily, Weekly &amp; Monthly Reviews
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Every metric below is calculated directly from your saved tasks, focus logs, milestones, and commitments.
          </p>
        </div>

        <div className="flex gap-1.5">
          {(['daily', 'weekly', 'monthly'] as const).map((rt) => (
            <button
              key={rt}
              type="button"
              onClick={() => setReviewType(rt)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium capitalize border ${
                reviewType === rt
                  ? 'bg-slate-900 dark:bg-blue-600 text-white border-slate-900 dark:border-blue-600'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
              }`}
            >
              {rt} Review
            </button>
          ))}
        </div>
      </div>

      {/* Real Database Metrics Snapshot */}
      <section className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-500">Completed Tasks</p>
          <p className="text-2xl font-semibold font-mono tabular-nums mt-1 text-slate-900 dark:text-white">
            {metrics.completedCount}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-500">Unfinished Active</p>
          <p className="text-2xl font-semibold font-mono tabular-nums mt-1 text-slate-900 dark:text-white">
            {metrics.unfinishedCount}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-500">Waiting Items</p>
          <p className="text-2xl font-semibold font-mono tabular-nums mt-1 text-slate-900 dark:text-white">
            {metrics.waitingCount}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-500">Overdue Promises</p>
          <p className="text-2xl font-semibold font-mono tabular-nums mt-1 text-amber-600 dark:text-amber-400">
            {metrics.overdueCommitmentsCount}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-500">Missed Commitments</p>
          <p className="text-2xl font-semibold font-mono tabular-nums mt-1 text-rose-600 dark:text-rose-400">
            {metrics.missedCommitmentsCount}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-500">Focus Time</p>
          <p className="text-2xl font-semibold font-mono tabular-nums mt-1 text-slate-900 dark:text-white">
            {formatMinutes(metrics.focusMinutesTotal)}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-500">Avg Goal Progress</p>
          <p className="text-2xl font-semibold font-mono tabular-nums mt-1 text-emerald-600 dark:text-emerald-400">
            {metrics.avgGoalProgress}%
          </p>
        </div>
      </section>

      {/* AI Weekly Diagnostics */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              AI Execution Review Insights
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Analyzes your actual completed tasks, waiting blockers, and active project progress.
            </p>
          </div>
          <button
            type="button"
            disabled={aiLoading}
            onClick={handleGenerateAiWeekly}
            className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>{aiLoading ? 'Analyzing Workspace...' : 'Generate AI Weekly Insights'}</span>
          </button>
        </div>

        {aiError && (
          <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
            {aiError}
          </div>
        )}

        {aiInsight && (
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
            <p className="text-sm text-slate-900 dark:text-white font-medium">
              {aiInsight.factualSummary}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
              <div>
                <p className="font-semibold text-slate-500">Blockers &amp; Risks</p>
                <ul className="list-disc pl-4 mt-1 space-y-0.5 text-slate-700 dark:text-slate-300">
                  {aiInsight.blockersAndRisks.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="font-semibold text-slate-500">Recommended Adjustments</p>
                <ul className="list-disc pl-4 mt-1 space-y-0.5 text-slate-700 dark:text-slate-300">
                  {aiInsight.recommendedImprovements.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Review Reflection Form */}
      <form
        onSubmit={handleSaveReview}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white capitalize">
            Record {reviewType} Review ({periodKey})
          </h2>
          <span className="text-xs font-mono text-slate-500">
            Main Project: {metrics.mainProjectName}
          </span>
        </div>

        {saveError && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300"
          >
            {saveError}
          </div>
        )}

        {savedBanner && (
          <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" />
            <span>{savedBanner}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">
              Main Distractions / Friction Points
            </label>
            <input
              type="text"
              value={distractions}
              onChange={(e) => setDistractions(e.target.value)}
              placeholder="What pulled focus away?"
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">
              {reviewType === 'daily'
                ? 'Tomorrow Top Priority Objective'
                : reviewType === 'weekly'
                  ? 'Next Week Main Objective'
                  : 'Next Month Strategic Shift'}
            </label>
            <input
              type="text"
              value={nextObjective}
              onChange={(e) => setNextObjective(e.target.value)}
              placeholder="Single clearest outcome for the next period..."
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">What to STOP</label>
            <input
              type="text"
              value={stopAction}
              onChange={(e) => setStopAction(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">What to START</label>
            <input
              type="text"
              value={startAction}
              onChange={(e) => setStartAction(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">What to CONTINUE</label>
            <input
              type="text"
              value={continueAction}
              onChange={(e) => setContinueAction(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium flex items-center gap-1.5"
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : `Save ${reviewType} Review`}</span>
          </button>
        </div>
      </form>

      {/* Saved Review History */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
        <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
          Saved Review History ({workspace.reviews.length})
        </h2>
        {workspace.reviews.length === 0 ? (
          <p className="text-xs text-slate-500">No reviews saved yet.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {workspace.reviews.map((rev) => (
              <div key={rev.id} className="py-3 space-y-1 text-xs">
                <p className="font-mono text-slate-500 dark:text-slate-400">
                  {rev.reviewType.toUpperCase()} · {rev.periodKey} · Recorded {rev.createdAt.slice(0, 10)}
                </p>
                {rev.nextObjective && (
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    Next Objective: {rev.nextObjective}
                  </p>
                )}
                <p className="text-slate-600 dark:text-slate-400">
                  Stop: {rev.stopAction || '—'} · Start: {rev.startAction || '—'} · Continue:{' '}
                  {rev.continueAction || '—'}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
