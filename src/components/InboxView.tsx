import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  Inbox,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { api, type ClarifiedInboxProposal } from '../services/api';
import type { InboxItemKind, PriorityLevel, Task, TaskStatus, WorkspaceData } from '../types/adhd';

interface InboxViewProps {
  workspace: WorkspaceData;
  onRefresh: () => Promise<void>;
  onOpenQuickCapture: () => void;
}

export const InboxView: React.FC<InboxViewProps> = ({
  workspace,
  onRefresh,
  onOpenQuickCapture,
}) => {
  const [quickTitle, setQuickTitle] = useState('');
  const [quickKind, setQuickKind] = useState<InboxItemKind>('Idea');
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');

  // Stage 2 AI Clarifier state
  const [clarifyingTask, setClarifyingTask] = useState<Task | null>(null);
  const [proposal, setProposal] = useState<ClarifiedInboxProposal | null>(null);
  const [userAnswer, setUserAnswer] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  // Editable approval fields
  const [editTitle, setEditTitle] = useState('');
  const [editKind, setEditKind] = useState<InboxItemKind>('Task');
  const [editStatus, setEditStatus] = useState<TaskStatus>('TO DO');
  const [editOutcome, setEditOutcome] = useState('');
  const [editNextAction, setEditNextAction] = useState('');
  const [editCriteria, setEditCriteria] = useState('');
  const [editProjectId, setEditProjectId] = useState('');
  const [editDeadline, setEditDeadline] = useState('');
  const [editResponsible, setEditResponsible] = useState('');
  const [editEstimated, setEditEstimated] = useState(25);
  const [editPriority, setEditPriority] = useState<PriorityLevel>('Medium');
  const [editWaitingReason, setEditWaitingReason] = useState('');
  const [editWaitingPerson, setEditWaitingPerson] = useState('');
  const [editFollowUpDate, setEditFollowUpDate] = useState('');
  const [savingApproval, setSavingApproval] = useState(false);

  const inboxItems = workspace.tasks.filter((t) => t.status === 'INBOX');

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    setAdding(true);
    setError('');
    try {
      await api.createTask({
        title: quickTitle.trim(),
        kind: quickKind,
        status: 'INBOX',
        responsiblePerson: workspace.user.name,
      });
      setQuickTitle('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save inbox item.');
    } finally {
      setAdding(false);
    }
  };

  const applyProposalToForm = (task: Task, prop: ClarifiedInboxProposal) => {
    setProposal(prop);
    setEditTitle(prop.title || task.title);
    setEditKind(
      (['Task', 'Project', 'Idea', 'Commitment', 'Note', 'Follow-up'].includes(
        prop.classification
      )
        ? prop.classification
        : 'Task') as InboxItemKind
    );
    setEditStatus(prop.recommendedStatus || 'TO DO');
    setEditOutcome(prop.outcome || '');
    setEditNextAction(prop.nextPhysicalAction || '');
    setEditCriteria(prop.completionCriteria || 'Deliverable reviewed and confirmed complete.');
    setEditProjectId(task.projectId || '');
    setEditDeadline(prop.suggestedDeadline || task.deadline || '');
    setEditResponsible(prop.suggestedResponsiblePerson || task.responsiblePerson || workspace.user.name);
    setEditEstimated(prop.estimatedMinutes || 20);
    setEditPriority(task.priority);
  };

  const openClarifier = async (task: Task) => {
    setClarifyingTask(task);
    setProposal(null);
    setUserAnswer('');
    setAiError('');
    setEditTitle(task.title);
    setEditKind(task.kind);
    setEditStatus('TO DO');
    setEditOutcome(task.outcome);
    setEditNextAction(task.nextPhysicalAction);
    setEditCriteria(task.completionCriteria);
    setEditProjectId(task.projectId || '');
    setEditDeadline(task.deadline);
    setEditResponsible(task.responsiblePerson || workspace.user.name);
    setEditEstimated(task.estimatedMinutes || 25);
    setEditPriority(task.priority);
    setEditWaitingReason(task.waitingReason);
    setEditWaitingPerson(task.waitingForPerson);
    setEditFollowUpDate(task.followUpDate);

    setAiLoading(true);
    try {
      const prop = await api.aiClarifyInbox(task.id);
      applyProposalToForm(task, prop);
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : 'AI clarifier unavailable — you can still clarify and organize manually below.'
      );
    } finally {
      setAiLoading(false);
    }
  };

  const submitClarifyingAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clarifyingTask || !userAnswer.trim()) return;
    setAiLoading(true);
    setAiError('');
    try {
      const prop = await api.aiClarifyInbox(clarifyingTask.id, userAnswer.trim());
      applyProposalToForm(clarifyingTask, prop);
      setUserAnswer('');
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to refine clarification.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleApproveAndSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clarifyingTask) return;
    setSavingApproval(true);
    setAiError('');
    try {
      await api.updateTask(clarifyingTask.id, {
        title: editTitle.trim(),
        kind: editKind,
        status: editStatus,
        outcome: editOutcome.trim(),
        nextPhysicalAction: editNextAction.trim(),
        completionCriteria: editCriteria.trim(),
        projectId: editProjectId || null,
        deadline: editDeadline,
        responsiblePerson: editResponsible.trim(),
        estimatedMinutes: Number(editEstimated) || 20,
        priority: editPriority,
        waitingReason: editStatus === 'WAITING' ? editWaitingReason : '',
        waitingForPerson: editStatus === 'WAITING' ? editWaitingPerson : '',
        followUpDate: editStatus === 'WAITING' ? editFollowUpDate : '',
        transitionReason: 'Clarified from Inbox',
      });
      setClarifyingTask(null);
      setProposal(null);
      await onRefresh();
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Failed to save clarified item.');
    } finally {
      setSavingApproval(false);
    }
  };

  const handleDiscard = async (id: string) => {
    setError('');
    try {
      await api.deleteTask(id);
      if (clarifyingTask?.id === id) setClarifyingTask(null);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to discard inbox item.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Stage 1 & Stage 2 · External Brain
          </p>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white mt-0.5">
            Universal Inbox ({inboxItems.length})
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Capture anything in seconds without organizing. Clarify into concrete physical actions before scheduling.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenQuickCapture}
          className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium hover:bg-slate-800 dark:hover:bg-blue-500 flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Full Capture Form</span>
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

      {/* Inline Instant Capture Bar */}
      <form
        onSubmit={handleQuickAdd}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-col sm:flex-row gap-2.5"
      >
        <select
          aria-label="Capture item type"
          value={quickKind}
          onChange={(e) => setQuickKind(e.target.value as InboxItemKind)}
          className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-medium"
        >
          {['Idea', 'Task', 'Project', 'Request', 'Commitment', 'Reminder', 'Problem', 'Follow-up', 'Note'].map(
            (k) => (
              <option key={k} value={k}>
                {k}
              </option>
            )
          )}
        </select>
        <input
          type="text"
          value={quickTitle}
          onChange={(e) => setQuickTitle(e.target.value)}
          placeholder="Dump a vague idea, request, commitment, or reminder here..."
          className="flex-1 px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <button
          type="submit"
          disabled={adding}
          className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-60"
        >
          {adding ? 'Saving...' : 'Capture'}
        </button>
      </form>

      {/* Main Split: Inbox List + Clarifier Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800">
          {inboxItems.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <Inbox className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Inbox Zero
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Everything captured has been clarified or scheduled.
              </p>
            </div>
          ) : (
            inboxItems.map((item) => {
              const projName = item.projectId
                ? workspace.projects.find((p) => p.id === item.projectId)?.name
                : null;
              const isSelected = clarifyingTask?.id === item.id;
              return (
                <div
                  key={item.id}
                  className={`p-4 space-y-2 transition-colors ${
                    isSelected ? 'bg-blue-50/60 dark:bg-blue-950/30' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                        {item.kind} · {item.priority} · {item.createdDate}
                        {projName ? ` · ${projName}` : ''}
                      </p>
                      <h2 className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        {item.title}
                      </h2>
                      {item.description && (
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          {item.description}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openClarifier(item)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium hover:bg-slate-800 dark:hover:bg-blue-500 flex items-center gap-1"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>Clarify</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDiscard(item.id)}
                        aria-label={`Discard ${item.title}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Stage 2 AI Clarify & Edit-Before-Save Panel */}
        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
          {!clarifyingTask ? (
            <div className="py-10 text-center space-y-2">
              <Sparkles className="w-7 h-7 text-blue-500 mx-auto" />
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Stage 2 · AI Clarify Assistant
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                Click &ldquo;Clarify&rdquo; on any Inbox item. AI identifies the expected result, asks one focused question if details are missing, and lets you edit before saving.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                    Clarifying Item
                  </p>
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    {clarifyingTask.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setClarifyingTask(null)}
                  className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  Close
                </button>
              </div>

              {aiLoading && (
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
                  Analyzing item for expected result, missing facts, and next physical action...
                </div>
              )}

              {aiError && (
                <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
                  {aiError}
                </div>
              )}

              {proposal?.needsClarification && proposal.clarifyingQuestion && (
                <form
                  onSubmit={submitClarifyingAnswer}
                  className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 space-y-2.5"
                >
                  <p className="text-xs font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-300">
                    Clarifying Question (1 at a time)
                  </p>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    {proposal.clarifyingQuestion}
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={userAnswer}
                      onChange={(e) => setUserAnswer(e.target.value)}
                      placeholder="Your answer..."
                      className="flex-1 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 text-sm"
                    />
                    <button
                      type="submit"
                      disabled={aiLoading}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-500 flex items-center gap-1"
                    >
                      <span>Refine</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </form>
              )}

              {proposal?.whyItMatters && (
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Why it matters:</span>{' '}
                  {proposal.whyItMatters}
                </p>
              )}

              <form onSubmit={handleApproveAndSave} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Actionable Title
                  </label>
                  <input
                    type="text"
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Classification
                    </label>
                    <select
                      value={editKind}
                      onChange={(e) => setEditKind(e.target.value as InboxItemKind)}
                      className="w-full px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
                    >
                      {['Task', 'Project', 'Idea', 'Commitment', 'Follow-up', 'Note'].map((k) => (
                        <option key={k} value={k}>
                          {k}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Move To Status
                    </label>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as TaskStatus)}
                      className="w-full px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
                    >
                      <option value="TO DO">TO DO</option>
                      <option value="IN PROGRESS">IN PROGRESS</option>
                      <option value="WAITING">WAITING</option>
                      <option value="INBOX">Keep in INBOX</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Priority
                    </label>
                    <select
                      value={editPriority}
                      onChange={(e) => setEditPriority(e.target.value as PriorityLevel)}
                      className="w-full px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
                    >
                      <option value="High">High</option>
                      <option value="Medium">Medium</option>
                      <option value="Low">Low</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Expected Result / Outcome
                  </label>
                  <input
                    type="text"
                    value={editOutcome}
                    onChange={(e) => setEditOutcome(e.target.value)}
                    placeholder="What observable result proves this is done?"
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Next Physical Action (2–15 min verb-first step)
                  </label>
                  <input
                    type="text"
                    value={editNextAction}
                    onChange={(e) => setEditNextAction(e.target.value)}
                    placeholder="e.g., Open Google Doc and write 3 bullet points..."
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Completion Criteria
                  </label>
                  <input
                    type="text"
                    value={editCriteria}
                    onChange={(e) => setEditCriteria(e.target.value)}
                    placeholder="Exact condition required to mark DONE"
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Project
                    </label>
                    <select
                      value={editProjectId}
                      onChange={(e) => setEditProjectId(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
                    >
                      <option value="">Standalone</option>
                      {workspace.projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Deadline
                    </label>
                    <input
                      type="date"
                      value={editDeadline}
                      onChange={(e) => setEditDeadline(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Owner / Est. Min
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={editResponsible}
                        onChange={(e) => setEditResponsible(e.target.value)}
                        className="w-2/3 px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
                      />
                      <input
                        type="number"
                        min={2}
                        max={240}
                        value={editEstimated}
                        onChange={(e) => setEditEstimated(Number(e.target.value))}
                        className="w-1/3 px-2 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono"
                      />
                    </div>
                  </div>
                </div>

                {editStatus === 'WAITING' && (
                  <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      required
                      value={editWaitingReason}
                      onChange={(e) => setEditWaitingReason(e.target.value)}
                      placeholder="Waiting reason *"
                      className="px-2.5 py-1.5 rounded bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-xs"
                    />
                    <input
                      type="text"
                      required
                      value={editWaitingPerson}
                      onChange={(e) => setEditWaitingPerson(e.target.value)}
                      placeholder="Waiting on person *"
                      className="px-2.5 py-1.5 rounded bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-xs"
                    />
                    <input
                      type="date"
                      required
                      value={editFollowUpDate}
                      onChange={(e) => setEditFollowUpDate(e.target.value)}
                      className="px-2.5 py-1.5 rounded bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-xs font-mono"
                    />
                  </div>
                )}

                <div className="pt-2 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setClarifyingTask(null)}
                    className="px-3.5 py-2 rounded-lg text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingApproval}
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium flex items-center gap-1.5"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{savingApproval ? 'Saving...' : 'Approve & Save Structure'}</span>
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
