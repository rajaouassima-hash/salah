import React, { useState } from 'react';
import { ArrowRight, Edit3, Hourglass } from 'lucide-react';
import { api } from '../services/api';
import type { Task, WorkspaceData } from '../types/adhd';
import { getLocalTodayIso } from '../utils/adhdLogic';

interface WaitingViewProps {
  workspace: WorkspaceData;
  onRefresh: () => Promise<void>;
}

export const WaitingView: React.FC<WaitingViewProps> = ({ workspace, onRefresh }) => {
  const todayIso = getLocalTodayIso();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [newWaitingPerson, setNewWaitingPerson] = useState('');
  const [newWaitingReason, setNewWaitingReason] = useState('');
  const [newFollowUpDate, setNewFollowUpDate] = useState('');
  const [error, setError] = useState('');

  const waitingTasks = workspace.tasks
    .filter((t) => t.status === 'WAITING')
    .sort((a, b) => (a.followUpDate || '9999').localeCompare(b.followUpDate || '9999'));

  const waitingCommitments = workspace.commitments.filter((c) => c.status === 'Waiting');

  const handleSaveFollowUp = async (task: Task) => {
    if (!newFollowUpDate || !newWaitingPerson.trim() || !newWaitingReason.trim()) {
      setError('Person, waiting reason, and follow-up date are required.');
      return;
    }
    setError('');
    try {
      await api.updateTask(task.id, {
        waitingForPerson: newWaitingPerson.trim(),
        waitingReason: newWaitingReason.trim(),
        followUpDate: newFollowUpDate,
        transitionReason: `Follow-up updated (${newFollowUpDate})`,
      });
      setEditingId(null);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update waiting task.');
    }
  };

  const handleUnblockToTodo = async (task: Task) => {
    setError('');
    try {
      await api.updateTask(task.id, {
        status: 'TO DO',
        transitionReason: 'Dependency received — unblocked to TO DO',
      });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to unblock task.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Stage 6 · External Dependencies
        </p>
        <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white mt-0.5">
          Waiting &amp; Follow-Ups ({waitingTasks.length + waitingCommitments.length})
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Nothing falls through the cracks. Every waiting item tracks who you are waiting on and when to nudge.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800">
        {waitingTasks.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <Hourglass className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto" />
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No tasks are currently blocked or waiting on external input.
            </p>
          </div>
        ) : (
          waitingTasks.map((t) => {
            const isFollowUpDue = Boolean(t.followUpDate) && t.followUpDate <= todayIso;
            const proj = workspace.projects.find((p) => p.id === t.projectId);
            return (
              <div
                key={t.id}
                className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    Waiting on: <strong className="text-slate-800 dark:text-slate-200">{t.waitingForPerson}</strong>
                    {proj ? ` · ${proj.name}` : ''}
                    {isFollowUpDue ? ' · FOLLOW-UP DUE' : ''}
                  </p>
                  <h2 className="text-sm font-medium text-slate-900 dark:text-white">{t.title}</h2>
                  {editingId === t.id ? (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2">
                      <input
                        type="text"
                        aria-label="Waiting for person"
                        value={newWaitingPerson}
                        onChange={(e) => setNewWaitingPerson(e.target.value)}
                        placeholder="Waiting on *"
                        className="px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
                      />
                      <input
                        type="text"
                        aria-label="Waiting reason"
                        value={newWaitingReason}
                        onChange={(e) => setNewWaitingReason(e.target.value)}
                        placeholder="Reason *"
                        className="px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
                      />
                      <input
                        type="date"
                        aria-label="Follow-up date"
                        value={newFollowUpDate}
                        onChange={(e) => setNewFollowUpDate(e.target.value)}
                        className="px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono"
                      />
                    </div>
                  ) : (
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Reason: {t.waitingReason} · Follow-up:{' '}
                      <span
                        className={`font-mono ${
                          isFollowUpDue ? 'text-rose-600 dark:text-rose-400 font-semibold' : ''
                        }`}
                      >
                        {t.followUpDate || 'Unscheduled'}
                      </span>
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {editingId === t.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleSaveFollowUp(t)}
                        className="px-3 py-1.5 rounded bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 text-xs"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(t.id);
                        setNewWaitingPerson(t.waitingForPerson);
                        setNewWaitingReason(t.waitingReason);
                        setNewFollowUpDate(t.followUpDate || todayIso);
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit / Reschedule</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleUnblockToTodo(t)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium flex items-center gap-1"
                  >
                    <span>Received · Move to TO DO</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </section>

      {waitingCommitments.length > 0 && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Waiting Commitments ({waitingCommitments.length})
          </h2>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {waitingCommitments.map((c) => (
              <li key={c.id} className="py-2.5 flex items-center justify-between gap-3">
                <div>
                  <p className="font-medium text-slate-900 dark:text-slate-100">{c.description}</p>
                  <p className="text-slate-500">
                    Waiting on {c.personInvolved} · Follow-up {c.followUpDate}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    setError('');
                    try {
                      await api.updateCommitment(c.id, { status: 'Fulfilled' });
                      await onRefresh();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Unable to update commitment.');
                    }
                  }}
                  className="px-2.5 py-1 rounded bg-emerald-600 text-white font-medium"
                >
                  Mark Fulfilled
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};
