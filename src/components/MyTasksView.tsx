import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Link2,
  Play,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { api } from '../services/api';
import type { AppPage, PriorityLevel, Task, WorkspaceData } from '../types/adhd';
import {
  getNextPhysicalActionForTask,
  scoreTaskPriority,
  validateDailyPriorityAssignment,
  validateTaskStatusTransition,
} from '../utils/adhdLogic';

interface MyTasksViewProps {
  workspace: WorkspaceData;
  initialTaskId?: string | null;
  onRefresh: () => Promise<void>;
  onNavigate: (page: AppPage, options?: { taskId?: string; projectId?: string }) => void;
}

export const MyTasksView: React.FC<MyTasksViewProps> = ({
  workspace,
  initialTaskId,
  onRefresh,
  onNavigate,
}) => {
  const [filter, setFilter] = useState<'active' | 'priorities' | 'all' | 'done'>('active');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>(initialTaskId || '');
  const [error, setError] = useState('');

  useEffect(() => {
    if (initialTaskId) setSelectedId(initialTaskId);
  }, [initialTaskId]);

  // Quick create standalone task
  const [newTitle, setNewTitle] = useState('');
  const [newNextAction, setNewNextAction] = useState('');
  const [newPriority, setNewPriority] = useState<PriorityLevel>('Medium');

  // Inline Task Edit state
  const [editingTask, setEditingTask] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editNextAction, setEditNextAction] = useState('');
  const [editCriteria, setEditCriteria] = useState('');
  const [editDeadline, setEditDeadline] = useState('');
  const [editPriority, setEditPriority] = useState<PriorityLevel>('Medium');
  const [editEstimated, setEditEstimated] = useState(25);
  const [editResponsible, setEditResponsible] = useState('');

  // Dependencies add
  const [depTargetId, setDepTargetId] = useState('');
  const [aiBusy, setAiBusy] = useState(false);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workspace.tasks
      .filter((t) => {
        if (filter === 'active' && (t.status === 'DONE' || t.status === 'INBOX')) return false;
        if (filter === 'priorities' && (t.dailyPriorityRank === null || t.status === 'DONE')) {
          return false;
        }
        if (filter === 'done' && t.status !== 'DONE') return false;
        if (q) {
          return (
            t.title.toLowerCase().includes(q) ||
            t.nextPhysicalAction.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => scoreTaskPriority(b) - scoreTaskPriority(a));
  }, [workspace.tasks, filter, search]);

  const selectedTask: Task | null =
    workspace.tasks.find((t) => t.id === selectedId) ?? filteredTasks[0] ?? null;

  const dailySlots = workspace.tasks
    .filter((t) => t.dailyPriorityRank !== null && t.status !== 'DONE')
    .sort((a, b) => (a.dailyPriorityRank ?? 9) - (b.dailyPriorityRank ?? 9));

  const handleAssignRank = async (taskId: string, rank: 1 | 2 | 3 | null) => {
    setError('');
    const check = validateDailyPriorityAssignment(workspace.tasks, taskId, rank);
    if (!check.ok) {
      setError(check.error || 'Cannot assign daily priority.');
      return;
    }
    try {
      await api.updateTask(taskId, {
        dailyPriorityRank: rank,
        ...(rank === 1 ? { isMainExecution: true } : {}),
      });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update priority.');
    }
  };

  const handleSetMainExecution = async (taskId: string) => {
    setError('');
    try {
      await api.updateTask(taskId, { isMainExecution: true, status: 'IN PROGRESS' });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to lock main execution task.');
    }
  };

  const handleUpdateScore = async (
    task: Task,
    field: 'importance' | 'urgency' | 'businessImpact',
    value: number
  ) => {
    setError('');
    try {
      await api.updateTask(task.id, { [field]: value });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update task score.');
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setError('');
    try {
      const res = await api.createTask({
        title: newTitle.trim(),
        nextPhysicalAction: newNextAction.trim(),
        completionCriteria: 'Reviewed and verified.',
        priority: newPriority,
        status: 'TO DO',
        responsiblePerson: workspace.user.name,
      });
      setNewTitle('');
      setNewNextAction('');
      setSelectedId(res.id);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create task.');
    }
  };

  const openEditTask = (task: Task) => {
    setEditTitle(task.title);
    setEditNextAction(task.nextPhysicalAction);
    setEditCriteria(task.completionCriteria);
    setEditDeadline(task.deadline);
    setEditPriority(task.priority);
    setEditEstimated(task.estimatedMinutes);
    setEditResponsible(task.responsiblePerson);
    setEditingTask(true);
    setError('');
  };

  const handleSaveTaskEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTask || !editTitle.trim()) return;
    setError('');
    try {
      await api.updateTask(selectedTask.id, {
        title: editTitle.trim(),
        nextPhysicalAction: editNextAction.trim(),
        completionCriteria: editCriteria.trim(),
        deadline: editDeadline,
        priority: editPriority,
        estimatedMinutes: Number(editEstimated) || 25,
        responsiblePerson: editResponsible.trim() || workspace.user.name,
      });
      setEditingTask(false);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save task changes.');
    }
  };

  const handleCompleteTask = async (task: Task) => {
    setError('');
    const check = validateTaskStatusTransition(task, 'DONE', { completionVerified: true });
    if (!check.ok) {
      setError(check.error || 'Add completion criteria before marking DONE.');
      return;
    }
    try {
      await api.updateTask(task.id, {
        status: 'DONE',
        completionVerified: true,
        transitionReason: 'Completed from My Tasks inspector',
      });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete task.');
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    setError('');
    try {
      await api.deleteTask(taskId);
      setEditingTask(false);
      if (selectedId === taskId) setSelectedId('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete task.');
    }
  };

  const handleAddDependency = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTask || !depTargetId) return;
    setError('');
    try {
      await api.createDependency(selectedTask.id, depTargetId);
      setDepTargetId('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to link dependency.');
    }
  };

  const handleQuickAiBreak = async () => {
    if (!selectedTask) return;
    setAiBusy(true);
    setError('');
    try {
      const breakdown = await api.aiBreakTask({
        taskId: selectedTask.id,
        taskTitle: selectedTask.title,
        taskDescription: selectedTask.description || selectedTask.outcome,
      });
      await api.batchPhysicalActions({
        taskId: selectedTask.id,
        subtasks: breakdown.subtasks,
        actions: breakdown.physicalActions,
      });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI breakdown failed.');
    } finally {
      setAiBusy(false);
    }
  };

  const selectedActions = selectedTask
    ? workspace.physicalActions
        .filter((a) => a.taskId === selectedTask.id)
        .sort((a, b) => a.sortOrder - b.sortOrder)
    : [];

  const selectedDependencies = selectedTask
    ? workspace.taskDependencies.filter((d) => d.taskId === selectedTask.id)
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Stage 3 · Max 3 Daily Priorities & Impact Matrix
          </p>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white mt-0.5">
            My Tasks & Daily Priorities
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Score tasks by Importance, Urgency, and Impact. Lock at most 3 daily priorities and 1 active execution task.
          </p>
        </div>
        <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3 py-2 rounded-lg">
          Daily Priorities Used: {dailySlots.length}/3
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      {/* Quick Add Task */}
      <form
        onSubmit={handleCreateTask}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 grid grid-cols-1 md:grid-cols-12 gap-2.5"
      >
        <input
          type="text"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder="New TO DO task title..."
          className="md:col-span-5 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
        />
        <input
          type="text"
          value={newNextAction}
          onChange={(e) => setNewNextAction(e.target.value)}
          placeholder="First 5-min physical action..."
          className="md:col-span-4 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
        />
        <select
          aria-label="Priority level"
          value={newPriority}
          onChange={(e) => setNewPriority(e.target.value as PriorityLevel)}
          className="md:col-span-1 px-2 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
        >
          <option value="High">High</option>
          <option value="Medium">Med</option>
          <option value="Low">Low</option>
        </select>
        <button
          type="submit"
          className="md:col-span-2 px-3 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium flex items-center justify-center gap-1"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Task</span>
        </button>
      </form>

      {/* Filters & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'active', label: 'Active Queue' },
            { id: 'priorities', label: `Today's Top 3 (${dailySlots.length})` },
            { id: 'all', label: 'All Tasks' },
            { id: 'done', label: 'Completed' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id as typeof filter)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                filter === tab.id
                  ? 'bg-slate-900 dark:bg-blue-600 text-white border-slate-900 dark:border-blue-600'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter tasks..."
          className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs w-full sm:w-64"
        />
      </div>

      {/* Main Split: Task List + Detail Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800">
          {filteredTasks.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No tasks match this filter.
            </div>
          ) : (
            filteredTasks.map((task) => {
              const proj = workspace.projects.find((p) => p.id === task.projectId);
              const nextAct = getNextPhysicalActionForTask(task, workspace.physicalActions);
              const isSelected = selectedTask?.id === task.id;
              return (
                <div
                  key={task.id}
                  onClick={() => {
                    setSelectedId(task.id);
                    setEditingTask(false);
                  }}
                  className={`p-4 cursor-pointer transition-colors space-y-2 ${
                    isSelected
                      ? 'bg-blue-50/60 dark:bg-blue-950/30'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        {task.isMainExecution ? 'MAIN EXECUTION · ' : ''}
                        {task.dailyPriorityRank ? `PRIORITY #${task.dailyPriorityRank} · ` : ''}
                        {task.status} · Score {scoreTaskPriority(task)}
                        {proj ? ` · ${proj.name}` : ''}
                      </p>
                      <h2 className="text-sm font-medium text-slate-900 dark:text-white">
                        {task.title}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        Next: {nextAct ? nextAct.title : task.nextPhysicalAction || 'Needs physical step'}
                      </p>
                    </div>

                    <div
                      className="flex items-center gap-1.5 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <select
                        aria-label={`Daily priority rank for ${task.title}`}
                        value={task.dailyPriorityRank ?? ''}
                        onChange={(e) =>
                          handleAssignRank(
                            task.id,
                            e.target.value ? (Number(e.target.value) as 1 | 2 | 3) : null
                          )
                        }
                        className="px-2 py-1 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
                      >
                        <option value="">No Rank</option>
                        <option value="1">Priority #1</option>
                        <option value="2">Priority #2</option>
                        <option value="3">Priority #3</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => onNavigate('focus', { taskId: task.id })}
                        aria-label={`Focus on ${task.title}`}
                        className="px-2.5 py-1 rounded bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium flex items-center gap-1"
                      >
                        <Play className="w-3 h-3" />
                        <span>Focus</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Inspector Panel */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-5">
          {!selectedTask ? (
            <p className="text-xs text-slate-500">Select a task to inspect scoring, dependencies, and actions.</p>
          ) : (
            <>
              <div className="space-y-1 border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    {selectedTask.status} · {selectedTask.priority} · Due{' '}
                    {selectedTask.deadline || 'Unscheduled'}
                  </p>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => (editingTask ? setEditingTask(false) : openEditTask(selectedTask))}
                      aria-label={`Edit task ${selectedTask.title}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteTask(selectedTask.id)}
                      aria-label={`Delete task ${selectedTask.title}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  {selectedTask.title}
                </h3>
                {selectedTask.completionCriteria && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Completion criteria: {selectedTask.completionCriteria}
                  </p>
                )}
              </div>

              {editingTask && (
                <form
                  onSubmit={handleSaveTaskEdit}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2.5 text-xs"
                >
                  <div>
                    <label className="block font-medium mb-1">Task Title *</label>
                    <input
                      type="text"
                      required
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Next Physical Action</label>
                    <input
                      type="text"
                      value={editNextAction}
                      onChange={(e) => setEditNextAction(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Completion Criteria</label>
                    <input
                      type="text"
                      value={editCriteria}
                      onChange={(e) => setEditCriteria(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-medium mb-1">Deadline</label>
                      <input
                        type="date"
                        value={editDeadline}
                        onChange={(e) => setEditDeadline(e.target.value)}
                        className="w-full px-2 py-1.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Priority</label>
                      <select
                        value={editPriority}
                        onChange={(e) => setEditPriority(e.target.value as PriorityLevel)}
                        className="w-full px-2 py-1.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                      >
                        <option value="High">High</option>
                        <option value="Medium">Medium</option>
                        <option value="Low">Low</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Est. Minutes</label>
                      <input
                        type="number"
                        min={1}
                        max={480}
                        value={editEstimated}
                        onChange={(e) => setEditEstimated(Number(e.target.value) || 25)}
                        className="w-full px-2 py-1.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Owner</label>
                      <input
                        type="text"
                        value={editResponsible}
                        onChange={(e) => setEditResponsible(e.target.value)}
                        className="w-full px-2 py-1.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingTask(false)}
                      className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-3 py-1 rounded bg-slate-900 dark:bg-blue-600 text-white font-medium"
                    >
                      Save Changes
                    </button>
                  </div>
                </form>
              )}

              <div className="flex flex-wrap gap-2">
                {!selectedTask.isMainExecution && selectedTask.status !== 'DONE' && (
                  <button
                    type="button"
                    onClick={() => handleSetMainExecution(selectedTask.id)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Set as Single Main Execution</span>
                  </button>
                )}
                {selectedTask.status !== 'DONE' && (
                  <button
                    type="button"
                    onClick={() => handleCompleteTask(selectedTask)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium flex items-center gap-1"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Complete Task</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={aiBusy}
                  onClick={handleQuickAiBreak}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1"
                >
                  <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>{aiBusy ? 'Breaking down...' : 'AI Break Into Steps'}</span>
                </button>
              </div>

              {/* Prioritization Matrix Scores */}
              <div className="grid grid-cols-3 gap-2.5">
                {(
                  [
                    { key: 'importance', label: 'Importance' },
                    { key: 'urgency', label: 'Urgency' },
                    { key: 'businessImpact', label: 'Impact' },
                  ] as const
                ).map((item) => (
                  <div
                    key={item.key}
                    className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                  >
                    <label className="block text-[11px] text-slate-500 dark:text-slate-400">
                      {item.label} (1–5)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={5}
                      value={selectedTask[item.key]}
                      onChange={(e) =>
                        handleUpdateScore(
                          selectedTask,
                          item.key,
                          Math.min(5, Math.max(1, Number(e.target.value) || 1))
                        )
                      }
                      className="mt-1 w-full bg-transparent text-sm font-semibold font-mono focus:outline-none"
                    />
                  </div>
                ))}
              </div>

              {/* Physical Actions List */}
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Physical Actions ({selectedActions.length})
                </p>
                {selectedActions.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Next step: {selectedTask.nextPhysicalAction || 'None yet — click AI Break Into Steps.'}
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {selectedActions.map((act) => (
                      <li
                        key={act.id}
                        className="flex items-center justify-between gap-2 text-xs p-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                      >
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={act.isCompleted}
                            onChange={async () => {
                              setError('');
                              try {
                                await api.updatePhysicalAction(act.id, {
                                  isCompleted: !act.isCompleted,
                                });
                                await onRefresh();
                              } catch (err) {
                                setError(err instanceof Error ? err.message : 'Failed to toggle physical action.');
                              }
                            }}
                          />
                          <span className={act.isCompleted ? 'line-through text-slate-400' : ''}>
                            {act.title}
                          </span>
                        </label>
                        <span className="font-mono text-slate-400">{act.estimatedMinutes}m</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Dependencies */}
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Link2 className="w-3.5 h-3.5" />
                  <span>Blocked By / Dependencies ({selectedDependencies.length})</span>
                </p>
                {selectedDependencies.map((dep) => {
                  const blocker = workspace.tasks.find((t) => t.id === dep.dependsOnTaskId);
                  return (
                    <div
                      key={dep.id}
                      className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                    >
                      <span>
                        {blocker ? `${blocker.title} (${blocker.status})` : dep.dependsOnTaskId}
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove dependency ${blocker?.title || dep.dependsOnTaskId}`}
                        onClick={async () => {
                          setError('');
                          try {
                            await api.deleteDependency(dep.id);
                            await onRefresh();
                          } catch (err) {
                            setError(err instanceof Error ? err.message : 'Unable to remove dependency.');
                          }
                        }}
                        className="text-slate-400 hover:text-rose-500"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
                <form onSubmit={handleAddDependency} className="flex gap-2">
                  <select
                    aria-label="Select blocking task"
                    value={depTargetId}
                    onChange={(e) => setDepTargetId(e.target.value)}
                    className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
                  >
                    <option value="">Link blocking task...</option>
                    {workspace.tasks
                      .filter(
                        (t) =>
                          t.id !== selectedTask.id &&
                          !selectedDependencies.some((d) => d.dependsOnTaskId === t.id)
                      )
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title} ({t.status})
                        </option>
                      ))}
                  </select>
                  <button
                    type="submit"
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
                  >
                    Link
                  </button>
                </form>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
