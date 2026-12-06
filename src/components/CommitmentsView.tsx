import React, { useState } from 'react';
import { CheckCircle2, Edit3, Plus, Trash2, Users } from 'lucide-react';
import { api } from '../services/api';
import type { Commitment, CommitmentStatus, WorkspaceData } from '../types/adhd';
import { getLocalTodayIso } from '../utils/adhdLogic';

interface CommitmentsViewProps {
  workspace: WorkspaceData;
  onRefresh: () => Promise<void>;
}

const TYPES = ['Promise', 'Client', 'Meeting', 'Deliverable', 'Delegated'] as const;
const STATUSES: CommitmentStatus[] = ['Open', 'In Progress', 'Waiting', 'Fulfilled', 'Missed'];

export const CommitmentsView: React.FC<CommitmentsViewProps> = ({
  workspace,
  onRefresh,
}) => {
  const [description, setDescription] = useState('');
  const [personInvolved, setPersonInvolved] = useState('');
  const [ownerName, setOwnerName] = useState(workspace.user.name);
  const [accountabilityPartner, setAccountabilityPartner] = useState('');
  const [commitmentType, setCommitmentType] = useState<(typeof TYPES)[number]>('Promise');
  const [deadline, setDeadline] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [projectId, setProjectId] = useState('');
  const [nextAction, setNextAction] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [filterTab, setFilterTab] = useState<'all' | 'active' | 'overdue' | 'fulfilled' | 'missed'>('all');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDesc, setEditDesc] = useState('');
  const [editPerson, setEditPerson] = useState('');
  const [editDeadline, setEditDeadline] = useState('');
  const [editFollowUp, setEditFollowUp] = useState('');
  const [editNextAction, setEditNextAction] = useState('');

  const todayIso = getLocalTodayIso();

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim() || !personInvolved.trim()) return;
    setSaving(true);
    setError('');
    try {
      await api.createCommitment({
        description: description.trim(),
        personInvolved: personInvolved.trim(),
        ownerName: ownerName.trim() || workspace.user.name,
        accountabilityPartner: accountabilityPartner.trim(),
        commitmentType,
        deadline,
        followUpDate: followUpDate || deadline,
        projectId: projectId || null,
        nextAction: nextAction.trim(),
      });
      setDescription('');
      setPersonInvolved('');
      setAccountabilityPartner('');
      setDeadline('');
      setFollowUpDate('');
      setNextAction('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save commitment.');
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (c: Commitment) => {
    setEditingId(c.id);
    setEditDesc(c.description);
    setEditPerson(c.personInvolved);
    setEditDeadline(c.deadline);
    setEditFollowUp(c.followUpDate);
    setEditNextAction(c.nextAction);
    setError('');
  };

  const handleSaveEdit = async (id: string) => {
    if (!editDesc.trim() || !editPerson.trim()) {
      setError('Description and person involved are required.');
      return;
    }
    setError('');
    try {
      await api.updateCommitment(id, {
        description: editDesc.trim(),
        personInvolved: editPerson.trim(),
        deadline: editDeadline,
        followUpDate: editFollowUp || editDeadline,
        nextAction: editNextAction.trim(),
      });
      setEditingId(null);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update commitment.');
    }
  };

  const filteredCommitments = workspace.commitments.filter((c) => {
    const isOverdue =
      c.status !== 'Fulfilled' && c.status !== 'Missed' && Boolean(c.deadline) && c.deadline < todayIso;
    if (filterTab === 'active') return c.status !== 'Fulfilled' && c.status !== 'Missed';
    if (filterTab === 'overdue') return isOverdue;
    if (filterTab === 'fulfilled') return c.status === 'Fulfilled';
    if (filterTab === 'missed') return c.status === 'Missed';
    return true;
  });

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Accountability &amp; Promises
        </p>
        <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white mt-0.5">
          Commitments ({workspace.commitments.length})
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Every promise, client deliverable, and delegated item has an owner, deadline, and follow-up date.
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

      {/* Add Commitment Form */}
      <form
        onSubmit={handleCreate}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3"
      >
        <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
          Log New Commitment
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium mb-1">Commitment Description *</label>
            <input
              type="text"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g., Send signed onboarding scope to Maya"
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Person Involved *</label>
            <input
              type="text"
              required
              value={personInvolved}
              onChange={(e) => setPersonInvolved(e.target.value)}
              placeholder="Client / Colleague"
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Type</label>
            <select
              value={commitmentType}
              onChange={(e) => setCommitmentType(e.target.value as (typeof TYPES)[number])}
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
            >
              {TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Owner</label>
            <input
              type="text"
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Accountability Partner</label>
            <input
              type="text"
              value={accountabilityPartner}
              onChange={(e) => setAccountabilityPartner(e.target.value)}
              placeholder="Optional"
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Deadline</label>
            <input
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Follow-Up Date</label>
            <input
              type="date"
              value={followUpDate}
              onChange={(e) => setFollowUpDate(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-mono"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium mb-1">Next Physical Action</label>
            <input
              type="text"
              value={nextAction}
              onChange={(e) => setNextAction(e.target.value)}
              placeholder="Immediate next step..."
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Linked Project</label>
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
            >
              <option value="">None</option>
              {workspace.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={saving}
              className="w-full py-2 px-4 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium flex items-center justify-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : 'Add Commitment'}</span>
            </button>
          </div>
        </div>
      </form>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'all', label: 'All' },
          { id: 'active', label: 'Active' },
          { id: 'overdue', label: 'Overdue' },
          { id: 'fulfilled', label: 'Fulfilled' },
          { id: 'missed', label: 'Missed' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilterTab(tab.id as typeof filterTab)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
              filterTab === tab.id
                ? 'bg-slate-900 dark:bg-blue-600 text-white border-slate-900 dark:border-blue-600'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Commitments List */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800">
        {filteredCommitments.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <Users className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto" />
            <p className="text-xs text-slate-500">No commitments match this filter.</p>
          </div>
        ) : (
          filteredCommitments.map((c) => {
            const isOverdue =
              c.status !== 'Fulfilled' &&
              c.status !== 'Missed' &&
              Boolean(c.deadline) &&
              c.deadline < todayIso;
            const proj = workspace.projects.find((p) => p.id === c.projectId);
            return (
              <div
                key={c.id}
                className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    {c.commitmentType} · With {c.personInvolved} · Owner {c.ownerName}
                    {proj ? ` · ${proj.name}` : ''}
                    {isOverdue ? ' · OVERDUE' : ''}
                  </p>
                  {editingId === c.id ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                      <input
                        type="text"
                        aria-label="Edit commitment description"
                        value={editDesc}
                        onChange={(e) => setEditDesc(e.target.value)}
                        className="sm:col-span-2 px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
                      />
                      <input
                        type="text"
                        aria-label="Edit person involved"
                        value={editPerson}
                        onChange={(e) => setEditPerson(e.target.value)}
                        className="px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
                      />
                      <input
                        type="text"
                        aria-label="Edit next action"
                        value={editNextAction}
                        onChange={(e) => setEditNextAction(e.target.value)}
                        placeholder="Next action..."
                        className="px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
                      />
                      <input
                        type="date"
                        aria-label="Edit deadline"
                        value={editDeadline}
                        onChange={(e) => setEditDeadline(e.target.value)}
                        className="px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono"
                      />
                      <input
                        type="date"
                        aria-label="Edit follow-up date"
                        value={editFollowUp}
                        onChange={(e) => setEditFollowUp(e.target.value)}
                        className="px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono"
                      />
                    </div>
                  ) : (
                    <>
                      <h2 className="text-sm font-medium text-slate-900 dark:text-white">
                        {c.description}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Deadline: <span className="font-mono">{c.deadline || 'TBD'}</span> · Follow-up:{' '}
                        <span className="font-mono">{c.followUpDate || 'TBD'}</span>
                        {c.nextAction ? ` · Next: ${c.nextAction}` : ''}
                      </p>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {editingId === c.id ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleSaveEdit(c.id)}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openEdit(c)}
                      aria-label={`Edit commitment ${c.description}`}
                      className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <select
                    aria-label={`Status for commitment ${c.description}`}
                    value={c.status}
                    onChange={async (e) => {
                      setError('');
                      try {
                        await api.updateCommitment(c.id, {
                          status: e.target.value as CommitmentStatus,
                        });
                        await onRefresh();
                      } catch (err) {
                        setError(err instanceof Error ? err.message : 'Unable to update status.');
                      }
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                  {c.status !== 'Fulfilled' && (
                    <button
                      type="button"
                      onClick={async () => {
                        setError('');
                        try {
                          await api.updateCommitment(c.id, {
                            status: 'Fulfilled',
                            proofOfCompletion: `Confirmed fulfilled on ${todayIso}`,
                          });
                          await onRefresh();
                        } catch (err) {
                          setError(err instanceof Error ? err.message : 'Unable to mark fulfilled.');
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Fulfill</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      setError('');
                      try {
                        await api.deleteCommitment(c.id);
                        await onRefresh();
                      } catch (err) {
                        setError(err instanceof Error ? err.message : 'Unable to delete commitment.');
                      }
                    }}
                    aria-label={`Delete commitment ${c.description}`}
                    className="p-1.5 text-slate-400 hover:text-rose-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
