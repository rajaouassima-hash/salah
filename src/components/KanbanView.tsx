import React, { useState } from 'react';
import { History, Play, Trash2, X } from 'lucide-react';
import { api } from '../services/api';
import type { AppPage, Task, TaskStatus, WorkspaceData } from '../types/adhd';
import { KANBAN_STATUSES, validateTaskStatusTransition } from '../utils/adhdLogic';

interface KanbanViewProps {
  workspace: WorkspaceData;
  onRefresh: () => Promise<void>;
  onNavigate: (page: AppPage, options?: { taskId?: string }) => void;
}

export const KanbanView: React.FC<KanbanViewProps> = ({
  workspace,
  onRefresh,
  onNavigate,
}) => {
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [projectFilter, setProjectFilter] = useState<string>('all');

  // Transition enforcement modal state (WAITING or DONE)
  const [transitionModal, setTransitionModal] = useState<{
    task: Task;
    targetStatus: TaskStatus;
  } | null>(null);
  const [waitingReason, setWaitingReason] = useState('');
  const [waitingForPerson, setWaitingForPerson] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [completionCriteria, setCompletionCriteria] = useState('');
  const [completionVerified, setCompletionVerified] = useState(false);
  const [transitionError, setTransitionError] = useState('');

  // Task History & Detail modal
  const [inspectTask, setInspectTask] = useState<Task | null>(null);
  const [boardError, setBoardError] = useState('');

  const attemptMove = async (task: Task, targetStatus: TaskStatus) => {
    if (task.status === targetStatus) return;
    setBoardError('');

    const check = validateTaskStatusTransition(task, targetStatus);
    if (!check.ok || targetStatus === 'WAITING' || targetStatus === 'DONE') {
      // Prompt explicitly when entering WAITING or DONE if required fields need confirmation
      if (targetStatus === 'WAITING' || targetStatus === 'DONE' || !check.ok) {
        setTransitionModal({ task, targetStatus });
        setWaitingReason(task.waitingReason);
        setWaitingForPerson(task.waitingForPerson);
        setFollowUpDate(task.followUpDate);
        setCompletionCriteria(task.completionCriteria);
        setCompletionVerified(targetStatus === 'DONE' ? false : task.completionVerified);
        setTransitionError('');
        return;
      }
    }

    try {
      await api.updateTask(task.id, {
        status: targetStatus,
        transitionReason: `Moved on Kanban to ${targetStatus}`,
      });
      await onRefresh();
    } catch (err) {
      setBoardError(err instanceof Error ? err.message : 'Unable to move task.');
    }
  };

  const handleConfirmTransition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transitionModal) return;
    const { task, targetStatus } = transitionModal;

    const overrides = {
      waitingReason,
      waitingForPerson,
      followUpDate,
      completionCriteria,
      completionVerified,
    };
    const check = validateTaskStatusTransition(task, targetStatus, overrides);
    if (!check.ok) {
      setTransitionError(check.error || 'Please fill required fields.');
      return;
    }

    try {
      await api.updateTask(task.id, {
        status: targetStatus,
        ...overrides,
        transitionReason:
          targetStatus === 'WAITING'
            ? `Waiting on ${waitingForPerson}: ${waitingReason}`
            : `Verified completion criteria for DONE`,
      });
      setTransitionModal(null);
      await onRefresh();
    } catch (err) {
      setTransitionError(err instanceof Error ? err.message : 'Status update failed.');
    }
  };

  const visibleTasks = workspace.tasks.filter(
    (t) => projectFilter === 'all' || t.projectId === projectFilter
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Stage 6 · Enforced Workflow Gates
          </p>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white mt-0.5">
            Kanban Execution Board
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            WAITING requires owner &amp; follow-up date. DONE requires verified completion criteria.
          </p>
        </div>

        <select
          aria-label="Filter Kanban by project"
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
          className="px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-medium self-start sm:self-auto"
        >
          <option value="all">All Projects</option>
          {workspace.projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      {boardError && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300"
        >
          {boardError}
        </div>
      )}

      {/* 6-Column Board */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-6 gap-3.5 items-start">
        {KANBAN_STATUSES.map((status) => {
          const columnTasks = visibleTasks.filter((t) => t.status === status);
          return (
            <section
              key={status}
              onDragOver={(e) => e.preventDefault()}
              onDrop={async () => {
                if (!draggedTaskId) return;
                const task = workspace.tasks.find((t) => t.id === draggedTaskId);
                setDraggedTaskId(null);
                if (task) await attemptMove(task, status);
              }}
              className="bg-slate-100/70 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 space-y-3 min-h-[260px]"
            >
              <div className="flex items-center justify-between px-1">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  {status}
                </h2>
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {columnTasks.length}
                </span>
              </div>

              <div className="space-y-2.5">
                {columnTasks.map((task) => {
                  const proj = workspace.projects.find((p) => p.id === task.projectId);
                  return (
                    <article
                      key={task.id}
                      draggable
                      onDragStart={() => setDraggedTaskId(task.id)}
                      className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3 space-y-2 shadow-xs cursor-grab active:cursor-grabbing"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setInspectTask(task)}
                          className="text-left text-xs font-medium text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400 leading-snug"
                        >
                          {task.title}
                        </button>
                      </div>

                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {proj ? proj.name : task.kind} · {task.priority}
                        {task.deadline ? ` · ${task.deadline}` : ''}
                      </p>

                      {task.status === 'WAITING' && task.waitingForPerson && (
                        <p className="text-[11px] text-amber-700 dark:text-amber-400 font-mono">
                          Waiting: {task.waitingForPerson} ({task.followUpDate})
                        </p>
                      )}

                      <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                        <select
                          aria-label={`Change status of ${task.title}`}
                          value={task.status}
                          onChange={(e) => attemptMove(task, e.target.value as TaskStatus)}
                          className="text-[11px] px-1.5 py-1 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 max-w-[115px]"
                        >
                          {KANBAN_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                        {task.status !== 'DONE' && (
                          <button
                            type="button"
                            onClick={() => onNavigate('focus', { taskId: task.id })}
                            aria-label={`Focus ${task.title}`}
                            className="p-1 rounded text-slate-500 hover:text-blue-600 dark:hover:text-blue-400"
                          >
                            <Play className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {/* WAITING / DONE Gate Modal */}
      {transitionModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setTransitionModal(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="kanban-gate-title"
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h2
                id="kanban-gate-title"
                className="font-display text-sm font-semibold text-slate-900 dark:text-white"
              >
                Move to {transitionModal.targetStatus}: {transitionModal.task.title}
              </h2>
              <button
                type="button"
                onClick={() => setTransitionModal(null)}
                aria-label="Close transition dialog"
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmTransition} className="p-5 space-y-3">
              {transitionError && (
                <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                  {transitionError}
                </div>
              )}

              {transitionModal.targetStatus === 'WAITING' && (
                <>
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      Who or what are you waiting for? *
                    </label>
                    <input
                      type="text"
                      required
                      value={waitingForPerson}
                      onChange={(e) => setWaitingForPerson(e.target.value)}
                      placeholder="e.g., Sarah (Client)"
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Waiting Reason *</label>
                    <input
                      type="text"
                      required
                      value={waitingReason}
                      onChange={(e) => setWaitingReason(e.target.value)}
                      placeholder="e.g., Awaiting approval on copy v2"
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Follow-Up Date *</label>
                    <input
                      type="date"
                      required
                      value={followUpDate}
                      onChange={(e) => setFollowUpDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-mono"
                    />
                  </div>
                </>
              )}

              {transitionModal.targetStatus === 'DONE' && (
                <>
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      Completion Criteria *
                    </label>
                    <textarea
                      rows={2}
                      required
                      value={completionCriteria}
                      onChange={(e) => setCompletionCriteria(e.target.value)}
                      placeholder="State what proves this task is 100% done..."
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                    />
                  </div>
                  <label className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={completionVerified}
                      onChange={(e) => setCompletionVerified(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      I explicitly verify this task meets its completion criteria and can be closed.
                    </span>
                  </label>
                </>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTransitionModal(null)}
                  className="px-3.5 py-2 rounded-lg text-xs text-slate-600 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium"
                >
                  Confirm {transitionModal.targetStatus}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Task Details & Status History Modal */}
      {inspectTask && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setInspectTask(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {inspectTask.title}
              </h2>
              <button
                type="button"
                onClick={() => setInspectTask(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <div className="space-y-1">
                <p className="font-mono text-slate-500">
                  {inspectTask.status} · {inspectTask.priority} · Responsible:{' '}
                  {inspectTask.responsiblePerson}
                </p>
                {inspectTask.nextPhysicalAction && (
                  <p className="text-slate-800 dark:text-slate-200">
                    <strong>Next Physical Action:</strong> {inspectTask.nextPhysicalAction}
                  </p>
                )}
                {inspectTask.completionCriteria && (
                  <p className="text-slate-600 dark:text-slate-400">
                    <strong>Completion Criteria:</strong> {inspectTask.completionCriteria}
                  </p>
                )}
              </div>

              <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3">
                <p className="font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5" />
                  <span>Status History</span>
                </p>
                <ul className="space-y-1.5 max-h-48 overflow-y-auto">
                  {workspace.statusHistory
                    .filter((sh) => sh.taskId === inspectTask.id)
                    .map((sh) => (
                      <li
                        key={sh.id}
                        className="p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono"
                      >
                        {sh.fromStatus} → {sh.toStatus} · {sh.changedAt.slice(0, 16).replace('T', ' ')}
                        {sh.reason ? ` (${sh.reason})` : ''}
                      </li>
                    ))}
                </ul>
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={async () => {
                    setBoardError('');
                    try {
                      await api.deleteTask(inspectTask.id);
                      setInspectTask(null);
                      await onRefresh();
                    } catch (err) {
                      setBoardError(err instanceof Error ? err.message : 'Unable to delete task.');
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 font-medium flex items-center gap-1 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Task</span>
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const id = inspectTask.id;
                      setInspectTask(null);
                      onNavigate('my-tasks', { taskId: id });
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-medium"
                  >
                    Open in My Tasks
                  </button>
                  {inspectTask.status !== 'DONE' && (
                    <button
                      type="button"
                      onClick={() => {
                        const id = inspectTask.id;
                        setInspectTask(null);
                        onNavigate('focus', { taskId: id });
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white font-medium flex items-center gap-1"
                    >
                      <Play className="w-3 h-3" />
                      <span>Focus</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
