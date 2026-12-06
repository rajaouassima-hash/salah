import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  CheckCircle2,
  Edit3,
  Play,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { api, type GeneratedTaskBreakdown } from '../services/api';
import type {
  AppPage,
  DeliverableStatus,
  MilestoneStatus,
  PhysicalAction,
  Task,
  WorkspaceData,
} from '../types/adhd';
import { calculateProjectProgress } from '../utils/adhdLogic';

interface ProjectDetailsViewProps {
  workspace: WorkspaceData;
  projectId: string | null;
  onRefresh: () => Promise<void>;
  onNavigate: (page: AppPage, options?: { projectId?: string; taskId?: string }) => void;
}

export const ProjectDetailsView: React.FC<ProjectDetailsViewProps> = ({
  workspace,
  projectId,
  onRefresh,
  onNavigate,
}) => {
  const project =
    workspace.projects.find((p) => p.id === projectId) ??
    workspace.projects.find((p) => p.isMainActive) ??
    workspace.projects[0] ??
    null;

  const [selectedTaskId, setSelectedTaskId] = useState<string>('');
  const [showTemplateDetails, setShowTemplateDetails] = useState(false);
  const [actionError, setActionError] = useState('');

  // Add Milestone form
  const [msName, setMsName] = useState('');
  const [msDeliverable, setMsDeliverable] = useState('');
  const [msDeadline, setMsDeadline] = useState('');

  // Inline edit Milestone / Deliverable
  const [editingMsId, setEditingMsId] = useState<string | null>(null);
  const [editingMsName, setEditingMsName] = useState('');
  const [editingMsDeadline, setEditingMsDeadline] = useState('');
  const [editingDelId, setEditingDelId] = useState<string | null>(null);
  const [editingDelTitle, setEditingDelTitle] = useState('');

  // Add Deliverable form
  const [delTitle, setDelTitle] = useState('');
  const [delCriteria, setDelCriteria] = useState('');
  const [delMilestoneId, setDelMilestoneId] = useState('');

  // Add Task form
  const [taskTitle, setTaskTitle] = useState('');
  const [taskMilestoneId, setTaskMilestoneId] = useState('');
  const [taskNextAction, setTaskNextAction] = useState('');
  const [taskCriteria, setTaskCriteria] = useState('');
  const [taskEstimated, setTaskEstimated] = useState(25);

  // Add Subtask / Physical Action form
  const [subtaskTitle, setSubtaskTitle] = useState('');
  const [actionTitle, setActionTitle] = useState('');
  const [actionCondition, setActionCondition] = useState('');
  const [actionMinutes, setActionMinutes] = useState(5);

  // Inline editing physical action
  const [editingActionId, setEditingActionId] = useState<string | null>(null);
  const [editingActionTitle, setEditingActionTitle] = useState('');

  // AI Breakdown preview
  const [aiBreakdown, setAiBreakdown] = useState<GeneratedTaskBreakdown | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiNextSuggestion, setAiNextSuggestion] = useState<{
    nextPhysicalAction: string;
    whyThisFirst: string;
    estimatedMinutes: number;
  } | null>(null);

  useEffect(() => {
    setSelectedTaskId('');
    setAiBreakdown(null);
    setAiNextSuggestion(null);
    setAiError('');
    setActionError('');
  }, [project?.id]);

  const projectMilestones = useMemo(
    () =>
      project
        ? workspace.milestones
            .filter((m) => m.projectId === project.id)
            .sort((a, b) => a.sortOrder - b.sortOrder)
        : [],
    [project, workspace.milestones]
  );

  const projectDeliverables = useMemo(
    () =>
      project ? workspace.deliverables.filter((d) => d.projectId === project.id) : [],
    [project, workspace.deliverables]
  );

  const projectTasks = useMemo(
    () => (project ? workspace.tasks.filter((t) => t.projectId === project.id) : []),
    [project, workspace.tasks]
  );

  const activeTask: Task | null =
    projectTasks.find((t) => t.id === selectedTaskId) ?? projectTasks[0] ?? null;

  const taskSubtasks = useMemo(
    () =>
      activeTask
        ? workspace.subtasks
            .filter((s) => s.taskId === activeTask.id)
            .sort((a, b) => a.sortOrder - b.sortOrder)
        : [],
    [activeTask, workspace.subtasks]
  );

  const taskActions = useMemo(
    () =>
      activeTask
        ? workspace.physicalActions
            .filter((a) => a.taskId === activeTask.id)
            .sort((a, b) => a.sortOrder - b.sortOrder)
        : [],
    [activeTask, workspace.physicalActions]
  );

  if (!project) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-3">
        <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
          No projects created yet.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('projects')}
          className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium"
        >
          Create First Project
        </button>
      </div>
    );
  }

  const prog = calculateProjectProgress(
    project.id,
    workspace.tasks,
    workspace.milestones,
    workspace.deliverables
  );
  const goal = workspace.goals.find((g) => g.id === project.goalId);

  const handleAddMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msName.trim()) return;
    setActionError('');
    try {
      await api.createMilestone({
        projectId: project.id,
        name: msName.trim(),
        deliverableSummary: msDeliverable.trim(),
        deadline: msDeadline,
        responsiblePerson: project.ownerName,
        sortOrder: projectMilestones.length + 1,
      });
      setMsName('');
      setMsDeliverable('');
      setMsDeadline('');
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to add milestone.');
    }
  };

  const handleSaveMilestoneEdit = async (id: string) => {
    if (!editingMsName.trim()) return;
    setActionError('');
    try {
      await api.updateMilestone(id, {
        name: editingMsName.trim(),
        deadline: editingMsDeadline,
      });
      setEditingMsId(null);
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update milestone.');
    }
  };

  const handleAddDeliverable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!delTitle.trim()) return;
    setActionError('');
    try {
      await api.createDeliverable({
        projectId: project.id,
        milestoneId: delMilestoneId || null,
        title: delTitle.trim(),
        completionCriteria: delCriteria.trim(),
      });
      setDelTitle('');
      setDelCriteria('');
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to add deliverable.');
    }
  };

  const handleSaveDeliverableEdit = async (id: string) => {
    if (!editingDelTitle.trim()) return;
    setActionError('');
    try {
      await api.updateDeliverable(id, { title: editingDelTitle.trim() });
      setEditingDelId(null);
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update deliverable.');
    }
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    setActionError('');
    try {
      const res = await api.createTask({
        projectId: project.id,
        goalId: project.goalId,
        milestoneId: taskMilestoneId || null,
        title: taskTitle.trim(),
        nextPhysicalAction: taskNextAction.trim(),
        completionCriteria: taskCriteria.trim() || 'Reviewed and verified.',
        estimatedMinutes: Number(taskEstimated) || 25,
        status: 'TO DO',
        responsiblePerson: project.ownerName,
      });
      setTaskTitle('');
      setTaskNextAction('');
      setTaskCriteria('');
      setSelectedTaskId(res.id);
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to add project task.');
    }
  };

  const handleAddSubtask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTask || !subtaskTitle.trim()) return;
    setActionError('');
    try {
      await api.createSubtask({
        taskId: activeTask.id,
        title: subtaskTitle.trim(),
        sortOrder: taskSubtasks.length + 1,
      });
      setSubtaskTitle('');
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to add subtask.');
    }
  };

  const handleAddPhysicalAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTask || !actionTitle.trim()) return;
    setActionError('');
    try {
      await api.createPhysicalAction({
        taskId: activeTask.id,
        title: actionTitle.trim(),
        completionCondition: actionCondition.trim(),
        estimatedMinutes: Number(actionMinutes) || 5,
      });
      setActionTitle('');
      setActionCondition('');
      setActionMinutes(5);
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to add physical action.');
    }
  };

  const handleToggleAction = async (act: PhysicalAction) => {
    setActionError('');
    try {
      await api.updatePhysicalAction(act.id, { isCompleted: !act.isCompleted });
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to toggle physical action.');
    }
  };

  const handleSaveActionEdit = async (id: string) => {
    if (!editingActionTitle.trim()) return;
    setActionError('');
    try {
      await api.updatePhysicalAction(id, { title: editingActionTitle.trim() });
      setEditingActionId(null);
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update physical action.');
    }
  };

  const handleMoveAction = async (idx: number, dir: -1 | 1) => {
    const swapIdx = idx + dir;
    if (swapIdx < 0 || swapIdx >= taskActions.length) return;
    const nextOrder = [...taskActions];
    const [moved] = nextOrder.splice(idx, 1);
    nextOrder.splice(swapIdx, 0, moved);
    setActionError('');
    try {
      await api.reorderPhysicalActions(nextOrder.map((a) => a.id));
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to reorder physical actions.');
    }
  };

  const handleAiBreakTask = async () => {
    if (!activeTask) return;
    setAiLoading(true);
    setAiError('');
    setAiNextSuggestion(null);
    try {
      const res = await api.aiBreakTask({
        taskId: activeTask.id,
        taskTitle: activeTask.title,
        taskDescription: activeTask.description || activeTask.outcome,
        projectContext: `${project.name}: ${project.objective}`,
      });
      setAiBreakdown(res);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to generate breakdown.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleApproveAiBreakdown = async () => {
    if (!activeTask || !aiBreakdown) return;
    setActionError('');
    try {
      await api.batchPhysicalActions({
        taskId: activeTask.id,
        subtasks: aiBreakdown.subtasks,
        actions: aiBreakdown.physicalActions,
      });
      setAiBreakdown(null);
      await onRefresh();
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to save breakdown.');
    }
  };

  const handleAiNextAction = async () => {
    if (!activeTask) return;
    setAiLoading(true);
    setAiError('');
    try {
      const res = await api.aiNextAction(activeTask.id);
      setAiNextSuggestion({
        nextPhysicalAction: res.nextPhysicalAction,
        whyThisFirst: res.whyThisFirst,
        estimatedMinutes: res.estimatedMinutes,
      });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to suggest next action.');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => onNavigate('projects')}
            className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Projects</span>
          </button>
          <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
            {goal ? `Goal: ${goal.name}` : 'Standalone Project'} ·{' '}
            {project.isMainActive ? 'MAIN ACTIVE' : project.status.toUpperCase()} ·{' '}
            {prog.percent}% Complete
          </p>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            {project.name}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowTemplateDetails((v) => !v)}
            className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium"
          >
            {showTemplateDetails ? 'Hide Project Charter' : 'View Project Charter'}
          </button>
          {activeTask && (
            <button
              type="button"
              onClick={() => onNavigate('focus', { taskId: activeTask.id })}
              className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Focus Selected Task</span>
            </button>
          )}
        </div>
      </div>

      {actionError && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300"
        >
          {actionError}
        </div>
      )}

      {/* Expandable Charter (16-field project template summary) */}
      {showTemplateDetails && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div>
            <p className="font-semibold text-slate-500">Objective & Reason</p>
            <p className="mt-1 text-slate-800 dark:text-slate-200">{project.objective || '—'}</p>
            <p className="mt-1 text-slate-500">{project.businessReason}</p>
          </div>
          <div>
            <p className="font-semibold text-slate-500">Scope & Out of Scope</p>
            <p className="mt-1 text-slate-800 dark:text-slate-200">In: {project.scope || '—'}</p>
            <p className="mt-1 text-slate-500">Out: {project.outOfScope || '—'}</p>
          </div>
          <div>
            <p className="font-semibold text-slate-500">Metrics, Budget & Criteria</p>
            <p className="mt-1 text-slate-800 dark:text-slate-200">
              {project.successMetrics || '—'}
            </p>
            <p className="mt-1 font-mono text-slate-500">
              Budget ${project.budget} · Spend ${project.actualSpend}
            </p>
            <p className="mt-1 text-slate-500">Done: {project.completionCriteria || '—'}</p>
          </div>
        </section>
      )}

      {/* Milestones & Deliverables Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Milestones */}
        <section className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Milestones ({projectMilestones.length})
          </h2>
          <div className="space-y-2.5">
            {projectMilestones.map((m, idx) => (
              <div
                key={m.id}
                className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3"
              >
                <div className="space-y-0.5 min-w-0 flex-1">
                  <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    M{idx + 1} · {m.deadline || 'No date'} · {m.responsiblePerson}
                  </p>
                  {editingMsId === m.id ? (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <input
                        type="text"
                        value={editingMsName}
                        onChange={(e) => setEditingMsName(e.target.value)}
                        className="flex-1 px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs"
                      />
                      <input
                        type="date"
                        value={editingMsDeadline}
                        onChange={(e) => setEditingMsDeadline(e.target.value)}
                        className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveMilestoneEdit(m.id)}
                        className="px-2 py-1 rounded bg-emerald-600 text-white text-xs"
                      >
                        <Check className="w-3 h-3" />
                      </button>
                    </div>
                  ) : (
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {m.name}
                    </p>
                  )}
                  {m.deliverableSummary && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Deliverable: {m.deliverableSummary}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <select
                    aria-label={`Status for milestone ${m.name}`}
                    value={m.status}
                    onChange={async (e) => {
                      setActionError('');
                      try {
                        await api.updateMilestone(m.id, {
                          status: e.target.value as MilestoneStatus,
                        });
                        await onRefresh();
                      } catch (err) {
                        setActionError(err instanceof Error ? err.message : 'Unable to update milestone.');
                      }
                    }}
                    className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs"
                  >
                    <option value="Planned">Planned</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Completed">Completed</option>
                    <option value="Blocked">Blocked</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingMsId(m.id);
                      setEditingMsName(m.name);
                      setEditingMsDeadline(m.deadline);
                    }}
                    aria-label={`Edit milestone ${m.name}`}
                    className="p-1 text-slate-400 hover:text-slate-700"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      setActionError('');
                      try {
                        await api.deleteMilestone(m.id);
                        await onRefresh();
                      } catch (err) {
                        setActionError(err instanceof Error ? err.message : 'Unable to delete milestone.');
                      }
                    }}
                    aria-label={`Delete milestone ${m.name}`}
                    className="p-1 text-slate-400 hover:text-rose-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddMilestone} className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                required
                value={msName}
                onChange={(e) => setMsName(e.target.value)}
                placeholder="New milestone name..."
                className="sm:col-span-2 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
              />
              <input
                type="date"
                value={msDeadline}
                onChange={(e) => setMsDeadline(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono"
              />
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={msDeliverable}
                onChange={(e) => setMsDeliverable(e.target.value)}
                placeholder="Deliverable summary (optional)"
                className="flex-1 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Milestone</span>
              </button>
            </div>
          </form>
        </section>

        {/* Deliverables */}
        <section className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Measurable Deliverables ({projectDeliverables.length})
          </h2>
          <div className="space-y-2.5">
            {projectDeliverables.map((d) => (
              <div
                key={d.id}
                className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3"
              >
                <div className="space-y-0.5 min-w-0 flex-1">
                  {editingDelId === d.id ? (
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={editingDelTitle}
                        onChange={(e) => setEditingDelTitle(e.target.value)}
                        className="flex-1 px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveDeliverableEdit(d.id)}
                        className="px-2 py-1 rounded bg-emerald-600 text-white text-xs"
                      >
                        <Check className="w-3 h-3" />
                      </button>
                    </div>
                  ) : (
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{d.title}</p>
                  )}
                  {d.completionCriteria && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Criteria: {d.completionCriteria}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <select
                    aria-label={`Status for deliverable ${d.title}`}
                    value={d.status}
                    onChange={async (e) => {
                      setActionError('');
                      try {
                        await api.updateDeliverable(d.id, {
                          status: e.target.value as DeliverableStatus,
                        });
                        await onRefresh();
                      } catch (err) {
                        setActionError(err instanceof Error ? err.message : 'Unable to update deliverable.');
                      }
                    }}
                    className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs"
                  >
                    <option value="Pending">Pending</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Verified">Verified</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingDelId(d.id);
                      setEditingDelTitle(d.title);
                    }}
                    aria-label={`Edit deliverable ${d.title}`}
                    className="p-1 text-slate-400 hover:text-slate-700"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      setActionError('');
                      try {
                        await api.deleteDeliverable(d.id);
                        await onRefresh();
                      } catch (err) {
                        setActionError(err instanceof Error ? err.message : 'Unable to delete deliverable.');
                      }
                    }}
                    aria-label={`Delete deliverable ${d.title}`}
                    className="p-1 text-slate-400 hover:text-rose-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddDeliverable} className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={delTitle}
                onChange={(e) => setDelTitle(e.target.value)}
                placeholder="Deliverable title..."
                className="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
              />
              <select
                value={delMilestoneId}
                onChange={(e) => setDelMilestoneId(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
              >
                <option value="">Any milestone</option>
                {projectMilestones.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={delCriteria}
                onChange={(e) => setDelCriteria(e.target.value)}
                placeholder="Verification criteria..."
                className="flex-1 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Deliverable</span>
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* Tasks -> Subtasks -> Physical Actions Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Project Tasks List */}
        <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Project Tasks ({projectTasks.length})
          </h2>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {projectTasks.map((t) => {
              const selected = activeTask?.id === t.id;
              const actionsCount = workspace.physicalActions.filter((a) => a.taskId === t.id).length;
              const doneActionsCount = workspace.physicalActions.filter(
                (a) => a.taskId === t.id && a.isCompleted
              ).length;
              return (
                <div
                  key={t.id}
                  className={`flex items-center justify-between gap-2 rounded-xl transition-colors ${
                    selected
                      ? 'bg-blue-50/70 dark:bg-blue-950/40'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTaskId(t.id);
                      setAiBreakdown(null);
                      setAiNextSuggestion(null);
                    }}
                    className="flex-1 text-left py-3 px-3 min-w-0"
                  >
                    <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {t.status} · {doneActionsCount}/{actionsCount} steps · {t.estimatedMinutes}m
                    </p>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 mt-0.5 truncate">
                      {t.title}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      setActionError('');
                      try {
                        await api.deleteTask(t.id);
                        if (selectedTaskId === t.id) setSelectedTaskId('');
                        await onRefresh();
                      } catch (err) {
                        setActionError(err instanceof Error ? err.message : 'Unable to delete task.');
                      }
                    }}
                    aria-label={`Delete task ${t.title}`}
                    className="p-2 mr-1 text-slate-400 hover:text-rose-500 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>

          <form onSubmit={handleAddTask} className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <input
              type="text"
              required
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="Add project task..."
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={taskMilestoneId}
                onChange={(e) => setTaskMilestoneId(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
              >
                <option value="">No milestone</option>
                {projectMilestones.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={5}
                value={taskEstimated}
                onChange={(e) => setTaskEstimated(Number(e.target.value))}
                placeholder="Est. min"
                className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono"
              />
            </div>
            <input
              type="text"
              value={taskNextAction}
              onChange={(e) => setTaskNextAction(e.target.value)}
              placeholder="First physical action..."
              className="w-full px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
            />
            <input
              type="text"
              value={taskCriteria}
              onChange={(e) => setTaskCriteria(e.target.value)}
              placeholder="Completion criteria..."
              className="w-full px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
            />
            <button
              type="submit"
              className="w-full py-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium flex items-center justify-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Task to Project</span>
            </button>
          </form>
        </section>

        {/* Right: Subtasks & Micro Physical Actions Engine */}
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
          {!activeTask ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Select or add a task to break it down into concrete 2–15 minute physical actions.
            </p>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                <div>
                  <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    {activeTask.status} · Criteria: {activeTask.completionCriteria || 'Not set'}
                  </p>
                  <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
                    {activeTask.title}
                  </h2>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={handleAiBreakTask}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium flex items-center gap-1.5 hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-60"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Break This Task Into Small Steps</span>
                  </button>
                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={handleAiNextAction}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    What&apos;s My Next Action?
                  </button>
                </div>
              </div>

              {aiError && (
                <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                  {aiError}
                </div>
              )}

              {aiNextSuggestion && (
                <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 space-y-1">
                  <p className="text-xs font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-300">
                    Recommended Next Physical Action ({aiNextSuggestion.estimatedMinutes} min)
                  </p>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    {aiNextSuggestion.nextPhysicalAction}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {aiNextSuggestion.whyThisFirst}
                  </p>
                </div>
              )}

              {/* AI Breakdown Review-and-Approve Panel */}
              {aiBreakdown && (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-blue-200 dark:border-blue-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                      Review & Edit Proposed Physical Actions
                    </p>
                    <button
                      type="button"
                      onClick={() => setAiBreakdown(null)}
                      className="text-xs text-slate-500 hover:text-slate-800"
                    >
                      Cancel
                    </button>
                  </div>
                  <div className="space-y-2">
                    {aiBreakdown.physicalActions.map((step, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={step.title}
                          onChange={(e) => {
                            const updated = [...aiBreakdown.physicalActions];
                            updated[idx] = { ...step, title: e.target.value };
                            setAiBreakdown({ ...aiBreakdown, physicalActions: updated });
                          }}
                          className="flex-1 px-2.5 py-1.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs"
                        />
                        <input
                          type="number"
                          min={2}
                          max={20}
                          value={step.estimatedMinutes}
                          onChange={(e) => {
                            const updated = [...aiBreakdown.physicalActions];
                            updated[idx] = {
                              ...step,
                              estimatedMinutes: Number(e.target.value) || 5,
                            };
                            setAiBreakdown({ ...aiBreakdown, physicalActions: updated });
                          }}
                          className="w-16 px-2 py-1.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-mono"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setAiBreakdown({
                              ...aiBreakdown,
                              physicalActions: aiBreakdown.physicalActions.filter(
                                (_, i) => i !== idx
                              ),
                            })
                          }
                          aria-label="Remove proposed action"
                          className="p-1 text-slate-400 hover:text-rose-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={handleApproveAiBreakdown}
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Approve & Save Physical Actions</span>
                  </button>
                </div>
              )}

              {/* Subtasks */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Subtasks ({taskSubtasks.length})
                </h3>
                {taskSubtasks.length > 0 && (
                  <ul className="space-y-1.5">
                    {taskSubtasks.map((st) => (
                      <li
                        key={st.id}
                        className="flex items-center justify-between gap-2 text-xs px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                      >
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={st.isCompleted}
                            onChange={async () => {
                              await api.updateSubtask(st.id, { isCompleted: !st.isCompleted });
                              await onRefresh();
                            }}
                          />
                          <span className={st.isCompleted ? 'line-through text-slate-400' : ''}>
                            {st.title}
                          </span>
                        </label>
                        <button
                          type="button"
                          onClick={async () => {
                            await api.deleteSubtask(st.id);
                            await onRefresh();
                          }}
                          className="text-slate-400 hover:text-rose-500"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <form onSubmit={handleAddSubtask} className="flex gap-2">
                  <input
                    type="text"
                    value={subtaskTitle}
                    onChange={(e) => setSubtaskTitle(e.target.value)}
                    placeholder="Add subtask..."
                    className="flex-1 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
                  >
                    + Subtask
                  </button>
                </form>
              </div>

              {/* Physical Actions */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Physical Actions — 2 to 15 min Concrete Steps ({taskActions.length})
                </h3>
                <ul className="space-y-2">
                  {taskActions.map((act, idx) => (
                    <li
                      key={act.id}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-2"
                    >
                      <div className="flex items-start gap-2.5 flex-1 min-w-0">
                        <input
                          type="checkbox"
                          checked={act.isCompleted}
                          onChange={() => handleToggleAction(act)}
                          className="mt-1"
                        />
                        {editingActionId === act.id ? (
                          <div className="flex-1 flex gap-1.5">
                            <input
                              type="text"
                              value={editingActionTitle}
                              onChange={(e) => setEditingActionTitle(e.target.value)}
                              className="flex-1 px-2.5 py-1 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveActionEdit(act.id)}
                              className="px-2 py-1 rounded bg-emerald-600 text-white text-xs"
                            >
                              <Check className="w-3 h-3" />
                            </button>
                          </div>
                        ) : (
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingActionId(act.id);
                                setEditingActionTitle(act.title);
                              }}
                              className={`text-left text-sm font-medium ${
                                act.isCompleted
                                  ? 'line-through text-slate-400'
                                  : 'text-slate-900 dark:text-slate-100'
                              }`}
                            >
                              {act.title}
                            </button>
                            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                              {act.estimatedMinutes}m
                              {act.completionCondition ? ` · Done when: ${act.completionCondition}` : ''}
                            </p>
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMoveAction(idx, -1)}
                          aria-label="Move action up"
                          className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === taskActions.length - 1}
                          onClick={() => handleMoveAction(idx, 1)}
                          aria-label="Move action down"
                          className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await api.deletePhysicalAction(act.id);
                            await onRefresh();
                          }}
                          aria-label="Delete physical action"
                          className="p-1 text-slate-400 hover:text-rose-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>

                <form onSubmit={handleAddPhysicalAction} className="pt-2 space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <input
                      type="text"
                      required
                      value={actionTitle}
                      onChange={(e) => setActionTitle(e.target.value)}
                      placeholder="Physical verb-first step (e.g., Open Figma and...) "
                      className="sm:col-span-3 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
                    />
                    <input
                      type="number"
                      min={2}
                      max={30}
                      value={actionMinutes}
                      onChange={(e) => setActionMinutes(Number(e.target.value))}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono"
                    />
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={actionCondition}
                      onChange={(e) => setActionCondition(e.target.value)}
                      placeholder="Completion condition (optional)"
                      className="flex-1 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium"
                    >
                      + Physical Action
                    </button>
                  </div>
                </form>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
};
