import React, { useState } from 'react';
import { FolderKanban, Plus, Target, Trash2, Edit3, X } from 'lucide-react';
import { api } from '../services/api';
import type {
  AppPage,
  Goal,
  GoalCategory,
  GoalStatus,
  WorkspaceData,
} from '../types/adhd';
import { calculateGoalProgress, getLocalTodayIso } from '../utils/adhdLogic';

interface GoalsViewProps {
  workspace: WorkspaceData;
  onRefresh: () => Promise<void>;
  onNavigate: (page: AppPage, options?: { projectId?: string }) => void;
}

const CATEGORIES: GoalCategory[] = [
  'Business',
  'Career',
  'Financial',
  'Personal',
  'Learning',
  'Health & Lifestyle',
];

const STATUSES: GoalStatus[] = ['Active', 'Paused', 'Completed', 'Archived'];

export const GoalsView: React.FC<GoalsViewProps> = ({
  workspace,
  onRefresh,
  onNavigate,
}) => {
  const [filterCat, setFilterCat] = useState<string>('All');
  const [showForm, setShowForm] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<GoalCategory>('Business');
  const [strategicImportance, setStrategicImportance] = useState(4);
  const [targetOutcome, setTargetOutcome] = useState('');
  const [measurementMethod, setMeasurementMethod] = useState('');
  const [targetValue, setTargetValue] = useState(100);
  const [currentValue, setCurrentValue] = useState(0);
  const [startDate, setStartDate] = useState(getLocalTodayIso());
  const [targetDate, setTargetDate] = useState('');
  const [status, setStatus] = useState<GoalStatus>('Active');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const openCreate = () => {
    setEditingGoal(null);
    setName('');
    setDescription('');
    setCategory('Business');
    setStrategicImportance(4);
    setTargetOutcome('');
    setMeasurementMethod('');
    setTargetValue(100);
    setCurrentValue(0);
    setStartDate(getLocalTodayIso());
    setTargetDate('');
    setStatus('Active');
    setError('');
    setShowForm(true);
  };

  const openEdit = (g: Goal) => {
    setEditingGoal(g);
    setName(g.name);
    setDescription(g.description);
    setCategory(g.category);
    setStrategicImportance(g.strategicImportance);
    setTargetOutcome(g.targetOutcome);
    setMeasurementMethod(g.measurementMethod);
    setTargetValue(g.targetValue);
    setCurrentValue(g.currentValue);
    setStartDate(g.startDate);
    setTargetDate(g.targetDate);
    setStatus(g.status);
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setError('');
    try {
      const payload = {
        name: name.trim(),
        description: description.trim(),
        category,
        strategicImportance,
        targetOutcome: targetOutcome.trim(),
        measurementMethod: measurementMethod.trim(),
        targetValue: Number(targetValue) || 0,
        currentValue: Number(currentValue) || 0,
        startDate,
        targetDate,
        status,
      };
      if (editingGoal) {
        await api.updateGoal(editingGoal.id, payload);
      } else {
        await api.createGoal(payload);
      }
      setShowForm(false);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save goal.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setError('');
    try {
      await api.deleteGoal(id);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete goal.');
    }
  };

  const filteredGoals = workspace.goals.filter(
    (g) => filterCat === 'All' || g.category === filterCat
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Stage 3 · Long-Term Direction
          </p>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white mt-0.5">
            Goals & Outcomes ({workspace.goals.length})
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Every project and daily priority should trace back to a measurable goal.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium hover:bg-slate-800 dark:hover:bg-blue-500 flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Goal</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      {/* Category Filter */}
      <div className="flex flex-wrap gap-2">
        {['All', ...CATEGORIES].map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setFilterCat(cat)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
              filterCat === cat
                ? 'bg-slate-900 dark:bg-blue-600 text-white border-slate-900 dark:border-blue-600'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Create / Edit Modal */}
      {showForm && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-start justify-center p-4 sm:pt-12 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowForm(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="goal-modal-title"
            className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h2
                id="goal-modal-title"
                className="font-display text-base font-semibold text-slate-900 dark:text-white"
              >
                {editingGoal ? 'Edit Goal' : 'Create Measurable Goal'}
              </h2>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                aria-label="Close goal modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Goal Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Reach $15k MRR with focused productized service"
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as GoalCategory)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as GoalStatus)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Description / Why It Matters
                  </label>
                  <textarea
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Target Outcome
                  </label>
                  <input
                    type="text"
                    value={targetOutcome}
                    onChange={(e) => setTargetOutcome(e.target.value)}
                    placeholder="Specific observable outcome"
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Success Metric / Measurement Method
                  </label>
                  <input
                    type="text"
                    value={measurementMethod}
                    onChange={(e) => setMeasurementMethod(e.target.value)}
                    placeholder="e.g., Monthly recurring revenue ($)"
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Current Value
                  </label>
                  <input
                    type="number"
                    value={currentValue}
                    onChange={(e) => setCurrentValue(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Target Value
                  </label>
                  <input
                    type="number"
                    value={targetValue}
                    onChange={(e) => setTargetValue(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Strategic Importance (1–5)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={strategicImportance}
                    onChange={(e) => setStrategicImportance(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Target Date
                  </label>
                  <input
                    type="date"
                    value={targetDate}
                    onChange={(e) => setTargetDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-mono"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="px-4 py-2 rounded-lg text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium hover:bg-slate-800 dark:hover:bg-blue-500"
                >
                  {saving ? 'Saving...' : editingGoal ? 'Save Changes' : 'Create Goal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Goals Grid */}
      {filteredGoals.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-2">
          <Target className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto" />
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            No goals in this view yet
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Define a clear goal with a measurable target outcome to anchor your projects.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredGoals.map((goal) => {
            const pct = calculateGoalProgress(
              goal,
              workspace.projects,
              workspace.tasks,
              workspace.milestones,
              workspace.deliverables
            );
            const linkedProjects = workspace.projects.filter((p) => p.goalId === goal.id);
            return (
              <article
                key={goal.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                        {goal.category} · {goal.status} · Importance {goal.strategicImportance}/5
                      </p>
                      <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
                        {goal.name}
                      </h2>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEdit(goal)}
                        aria-label={`Edit goal ${goal.name}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(goal.id)}
                        aria-label={`Delete goal ${goal.name}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {goal.description && (
                    <p className="text-xs text-slate-600 dark:text-slate-400">{goal.description}</p>
                  )}

                  <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 dark:bg-slate-950 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                    <div>
                      <p className="text-slate-500 dark:text-slate-400">Target Outcome</p>
                      <p className="font-medium text-slate-900 dark:text-slate-100 mt-0.5">
                        {goal.targetOutcome || 'Not specified'}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500 dark:text-slate-400">Metric / Target Date</p>
                      <p className="font-medium text-slate-900 dark:text-slate-100 mt-0.5 font-mono tabular-nums">
                        {goal.currentValue}/{goal.targetValue}{' '}
                        {goal.targetDate ? `· ${goal.targetDate}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                      <span className="text-slate-500 dark:text-slate-400">
                        {goal.measurementMethod || 'Completion progress'}
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-white">{pct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-emerald-600 dark:bg-emerald-500 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                    Associated Projects ({linkedProjects.length})
                  </p>
                  {linkedProjects.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {linkedProjects.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => onNavigate('project-details', { projectId: p.id })}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                        >
                          <FolderKanban className="w-3.5 h-3.5" />
                          <span>
                            {p.name} ({p.isMainActive ? 'Main Active' : p.status})
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onNavigate('projects')}
                      className="text-xs text-slate-500 hover:text-blue-600 dark:hover:text-blue-400"
                    >
                      + Link a project on Projects page
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
